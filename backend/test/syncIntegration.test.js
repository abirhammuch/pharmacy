import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import mongoose from "mongoose";
import { after, before, test } from "node:test";
import { applySyncedInventory, applySyncedSale, getSyncCatalog } from "../controllers/syncController.js";
import { createMedicine } from "../controllers/medicineController.js";
import { createSale } from "../controllers/saleController.js";
import {
  authorizeOfflineUsers,
  desktopOnlineLogin,
  loginUser,
} from "../controllers/userController.js";
import Medicine from "../models/Medicine.js";
import Sale from "../models/Sale.js";
import StockMovement from "../models/StockMovement.js";
import SyncOperation from "../models/SyncOperation.js";
import SyncState from "../models/SyncState.js";
import User from "../models/User.js";
import { createDesktopSyncWorker } from "../services/desktopSyncWorker.js";

const configuredMongoUri = process.env.MONGODB_TEST_URI;
let isolatedMongoUri;

if (configuredMongoUri) {
  const uri = new URL(configuredMongoUri);
  if (!["localhost", "127.0.0.1", "::1"].includes(uri.hostname)) {
    throw new Error("Sync integration tests only accept a local MongoDB URI");
  }
  uri.pathname = `/pharmacy_sync_test_${randomUUID().replaceAll("-", "")}`;
  isolatedMongoUri = uri.toString();
}

function createResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

async function callController(controller, request) {
  const response = createResponse();
  await controller(request, response, (error) => {
    throw error;
  });
  return response;
}

async function startFakeCloud() {
  const sales = [];
  const inventory = [];
  const movements = [];
  let failNextSale = false;
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = chunks.length
      ? JSON.parse(Buffer.concat(chunks).toString("utf8"))
      : {};
    const route = new URL(request.url, "http://127.0.0.1").pathname;
    const send = (status, data) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(data));
    };

    if (route === "/api/sync/catalog") {
      return send(200, {
        serverTime: new Date(),
        watermark: { createdAt: new Date(0), movementId: "" },
        medicines: [],
        users: [],
      });
    }
    if (route === "/api/sync/sales") {
      if (failNextSale) {
        failNextSale = false;
        return send(503, { message: "Temporary test outage" });
      }
      sales.push(body.sale);
      return send(200, { accepted: true, saleId: body.sale.saleId });
    }
    if (route === "/api/sync/inventory") {
      inventory.push(body.operation);
      return send(201, {
        accepted: true,
        catalogVersion: inventory.length,
      });
    }
    if (route === "/api/sync/changes") {
      const query = new URL(request.url, "http://127.0.0.1").searchParams;
      const since = new Date(query.get("since") || 0);
      const movementId = query.get("movementId") || "";
      const changes = movements.filter((movement) => {
        const createdAt = new Date(movement.createdAt);
        return (
          createdAt > since ||
          (createdAt.getTime() === since.getTime() &&
            movement._id > movementId)
        );
      });
      return send(200, { serverTime: new Date(), movements: changes, hasMore: false });
    }
    return send(404, { message: "Unknown fake cloud route" });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/api`;
  return {
    baseUrl,
    sales,
    inventory,
    movements,
    failNextSale() {
      failNextSale = true;
    },
    close() {
      return new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

function medicineInput(overrides = {}) {
  return {
    name: "Sync Test Medicine",
    genericName: "sync-test",
    category: "Antibiotic",
    type: "Tablet",
    strength: "250 mg",
    manufacturer: "Test Manufacturer",
    batchNumber: randomUUID(),
    purchasePrice: 5,
    sellingPrice: 12.5,
    quantity: 10,
    unit: "Tablet",
    minStock: 1,
    expiryDate: new Date("2030-01-01"),
    ...overrides,
  };
}

before(async () => {
  if (!isolatedMongoUri) return;
  process.env.JWT_SECRET = "sync-integration-test-secret";
  await mongoose.connect(isolatedMongoUri, { serverSelectionTimeoutMS: 10000 });
  await Promise.all([
    Medicine.init(),
    Sale.init(),
    StockMovement.init(),
    SyncOperation.init(),
    User.init(),
  ]);
});

after(async () => {
  if (mongoose.connection.readyState !== 1) return;
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

test(
  "transactions persist local outbox and apply cloud sales/inventory idempotently",
  { skip: !isolatedMongoUri },
  async () => {
    const user = await User.create({
      name: "Sync Test Admin",
      email: "sync-test@example.invalid",
      password: "sync-test-password",
      role: "admin",
    });
    const sellerEmail = "offline-seller@example.invalid";
    const sellerPassword = "offline-seller-password";
    const provisionedSeller = await callController(desktopOnlineLogin, {
      app: { locals: { syncMode: "desktop" } },
      body: {
        email: sellerEmail,
        password: sellerPassword,
        cloudUser: {
          name: "Offline Seller",
          email: sellerEmail,
          role: "seller",
        },
      },
    });
    assert.equal(provisionedSeller.statusCode, 200);
    const localSeller = await User.findOne({ email: sellerEmail }).select(
      "+password",
    );
    assert.notEqual(localSeller.password, sellerPassword);
    assert.ok(
      localSeller.offlineAuthorizedUntil.getTime() >
        Date.now() + 71 * 60 * 60 * 1000,
    );
    const offlineSellerLogin = await callController(loginUser, {
      app: { locals: { syncMode: "desktop" } },
      body: { email: sellerEmail, password: sellerPassword },
    });
    assert.equal(offlineSellerLogin.statusCode, 200);
    localSeller.offlineAuthorizedUntil = new Date(Date.now() - 1000);
    await localSeller.save();
    const expiredSellerLogin = await callController(loginUser, {
      app: { locals: { syncMode: "desktop" } },
      body: { email: sellerEmail, password: sellerPassword },
    });
    assert.equal(expiredSellerLogin.statusCode, 403);
    const refreshedGrant = await callController(authorizeOfflineUsers, {
      app: { locals: { syncMode: "desktop" } },
      auth: { role: "admin", sub: user._id.toString() },
      body: { accounts: [{ email: sellerEmail, role: "seller" }] },
    });
    assert.equal(refreshedGrant.statusCode, 200);
    assert.ok(
      (await User.findOne({ email: sellerEmail })).offlineAuthorizedUntil >
        new Date(Date.now() + 71 * 60 * 60 * 1000),
    );

    const localMedicine = await Medicine.create(medicineInput());
    const localSaleKey = randomUUID();

    const localSaleRequest = {
      app: { locals: { syncMode: "desktop" } },
      auth: { sub: user._id.toString(), role: "admin" },
      body: {
        paymentMethod: "Cash",
        items: [{ medicineId: localMedicine._id.toString(), quantity: 2 }],
      },
      get: () => localSaleKey,
    };
    const localSaleResponse = await callController(createSale, localSaleRequest);
    assert.equal(localSaleResponse.statusCode, 201);
    assert.equal(localSaleResponse.body.total, 25);
    assert.equal(
      (await Medicine.findById(localMedicine._id)).quantity,
      8,
    );
    const outboxSale = await SyncOperation.findOne({
      operationId: localSaleKey,
    }).lean();
    assert.equal(outboxSale.status, "pending");
    assert.equal(outboxSale.payload.sale.items[0].price, 12.5);

    const replayedLocalSale = await callController(createSale, localSaleRequest);
    assert.equal(replayedLocalSale.statusCode, 200);
    assert.equal(
      await StockMovement.countDocuments({ operationId: localSaleKey }),
      1,
    );
    await SyncOperation.updateOne(
      { operationId: localSaleKey },
      { $set: { status: "synced" } },
    );

    const cloudMedicine = await Medicine.create(medicineInput({
      name: "Cloud Sync Medicine",
      batchNumber: randomUUID(),
    }));
    const cloudSaleKey = randomUUID();
    const cloudSale = {
      idempotencyKey: cloudSaleKey,
      saleId: `SL-${randomUUID().toUpperCase()}`,
      date: new Date().toISOString(),
      soldByEmail: user.email,
      paymentMethod: "Cash",
      total: 25,
      items: [{
        medicineId: cloudMedicine._id.toString(),
        quantity: 2,
        price: 12.5,
        subtotal: 25,
      }],
    };
    const cloudSaleRequest = { body: { sale: cloudSale } };
    const cloudSaleResponse = await callController(
      applySyncedSale,
      cloudSaleRequest,
    );
    assert.equal(cloudSaleResponse.statusCode, 200);
    assert.equal(
      (await Medicine.findById(cloudMedicine._id)).quantity,
      8,
    );
    const replayedCloudSale = await callController(
      applySyncedSale,
      cloudSaleRequest,
    );
    assert.equal(replayedCloudSale.statusCode, 200);
    assert.equal(
      await StockMovement.countDocuments({ operationId: cloudSaleKey }),
      1,
    );
    const changedPriceSale = {
      ...cloudSale,
      idempotencyKey: randomUUID(),
      saleId: `SL-${randomUUID().toUpperCase()}`,
      total: 26,
      items: [{
        ...cloudSale.items[0],
        price: 13,
        subtotal: 26,
      }],
    };
    const changedPriceResponse = await callController(applySyncedSale, {
      body: { sale: changedPriceSale },
    });
    assert.equal(changedPriceResponse.statusCode, 409);
    assert.equal(
      (await Medicine.findById(cloudMedicine._id)).quantity,
      8,
    );
    const insufficientStockSale = {
      ...cloudSale,
      idempotencyKey: randomUUID(),
      saleId: `SL-${randomUUID().toUpperCase()}`,
      total: 1250,
      items: [{
        ...cloudSale.items[0],
        quantity: 100,
        subtotal: 1250,
      }],
    };
    const insufficientStockResponse = await callController(applySyncedSale, {
      body: { sale: insufficientStockSale },
    });
    assert.equal(insufficientStockResponse.statusCode, 409);
    assert.equal(
      (await Medicine.findById(cloudMedicine._id)).quantity,
      8,
    );

    const inventoryOperationId = randomUUID();
    const inventoryMedicineId = new mongoose.Types.ObjectId().toString();
    const inventoryOperation = {
      operationId: inventoryOperationId,
      medicine: {
        ...medicineInput({
          name: "Cloud Inventory Medicine",
          batchNumber: randomUUID(),
          quantity: 3,
        }),
        _id: inventoryMedicineId,
      },
      movement: {
        movementId: randomUUID(),
        operationId: inventoryOperationId,
        medicine: inventoryMedicineId,
        medicineId: inventoryMedicineId,
        movementType: "purchase",
        quantityBefore: 0,
        quantityChange: 3,
        quantityAfter: 3,
      },
    };
    const inventoryResponse = await callController(applySyncedInventory, {
      app: { locals: { syncMode: "cloud" } },
      syncDevice: { owner: user._id },
      body: { operation: inventoryOperation },
    });
    assert.equal(inventoryResponse.statusCode, 201);

    const retriedInventoryResponse = await callController(applySyncedInventory, {
      app: { locals: { syncMode: "cloud" } },
      syncDevice: { owner: user._id },
      body: {
        operation: {
          ...inventoryOperation,
          baseCatalogVersion: 999,
        },
      },
    });
    assert.equal(retriedInventoryResponse.statusCode, 200);
    assert.equal(
      (await Medicine.findById(inventoryMedicineId)).quantity,
      3,
    );
    const changedInventoryResponse = await callController(
      applySyncedInventory,
      {
        app: { locals: { syncMode: "cloud" } },
        syncDevice: { owner: user._id },
        body: {
          operation: {
            ...inventoryOperation,
            medicine: {
              ...inventoryOperation.medicine,
              sellingPrice: 14,
            },
          },
        },
      },
    );

    await (async () => {
        const user = await User.create({
          name: "Worker Test Admin",
          email: "worker-test@example.invalid",
          password: "worker-test-password",
          role: "admin",
        });
        const medicine = await Medicine.create(medicineInput({
          name: "Worker Test Medicine",
          batchNumber: randomUUID(),
        }));
        const saleKey = randomUUID();
        const saleResponse = await callController(createSale, {
          app: { locals: { syncMode: "desktop" } },
          auth: { sub: user._id.toString(), role: "admin" },
          body: {
            paymentMethod: "Cash",
            items: [{ medicineId: medicine._id.toString(), quantity: 2 }],
          },
          get: () => saleKey,
        });
        assert.equal(saleResponse.statusCode, 201);

        const cloud = await startFakeCloud();
        try {
          const worker = createDesktopSyncWorker({
            getCredentials: () => ({
              baseUrl: cloud.baseUrl,
              token: "test-device-token",
            }),
          });
          cloud.failNextSale();
          await worker.runOnce();
          let outboxSale = await SyncOperation.findOne({
            operationId: saleKey,
          }).lean();
          assert.equal(
            outboxSale.status,
            "failed",
            JSON.stringify({
              syncStatus: await worker.getStatus(),
              lastError: outboxSale.lastError,
            }),
          );
          assert.match(outboxSale.lastError, /Temporary test outage/);

          await SyncOperation.updateOne(
            { operationId: saleKey },
            { $set: { nextAttemptAt: new Date(0) } },
          );
          await worker.runOnce();
          outboxSale = await SyncOperation.findOne({
            operationId: saleKey,
          }).lean();
          assert.equal(outboxSale.status, "synced");
          assert.equal(outboxSale.attempts, 2);
          assert.equal(cloud.sales.length, 1);
          assert.equal(
            cloud.sales[0].items[0].medicineId,
            medicine._id.toString(),
          );

          const movementId = new mongoose.Types.ObjectId().toString();
          cloud.movements.push({
            _id: movementId,
            movementId: randomUUID(),
            operationId: randomUUID(),
            medicine: medicine._id.toString(),
            medicineId: medicine._id.toString(),
            movementType: "sale",
            quantityBefore: 8,
            quantityChange: -1,
            quantityAfter: 7,
            saleId: `SL-${randomUUID().toUpperCase()}`,
            performedBy: user._id.toString(),
            createdAt: new Date(),
          });
          await worker.runOnce();
          assert.equal((await Medicine.findById(medicine._id)).quantity, 7);
          assert.equal(await StockMovement.countDocuments({ movementId: cloud.movements[0].movementId }), 1);
          assert.equal((await worker.getStatus()).status, "idle");

          const inventoryResponse = await callController(createMedicine, {
            app: { locals: { syncMode: "desktop" } },
            auth: { sub: user._id.toString(), role: "admin" },
            body: medicineInput({
              name: "Worker Inventory Medicine",
              batchNumber: randomUUID(),
              quantity: 3,
            }),
          });
          assert.equal(inventoryResponse.statusCode, 201);
          const inventoryOperation = await SyncOperation.findOne({
            operationType: "inventory",
            "payload.medicine.name": "Worker Inventory Medicine",
          }).lean();
          await worker.runOnce();
          const uploadedInventory = cloud.inventory.find(
            (operation) =>
              operation.operationId === inventoryOperation.operationId,
          );
          assert.ok(uploadedInventory);
          assert.equal(
            uploadedInventory.movement.medicineId,
            inventoryResponse.body._id.toString(),
          );
          assert.equal(
            (await Medicine.findById(inventoryResponse.body._id)).cloudCatalogVersion,
            1,
          );
          assert.equal((await SyncState.findOne({ key: "desktop" })).status, "idle");
        } finally {
          await cloud.close();
        }
    })();
    assert.equal(changedInventoryResponse.statusCode, 409);

    const catalogResponse = await callController(getSyncCatalog, {
      app: { locals: { syncMode: "cloud" } },
    });
    assert.equal(catalogResponse.statusCode, 200);
    assert.ok(
      catalogResponse.body.medicines.some(
        ({ _id }) => String(_id) === inventoryMedicineId,
      ),
    );
  },
);
