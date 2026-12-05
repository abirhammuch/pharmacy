import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import mongoose from "mongoose";
import { after, before, test } from "node:test";
import {
  applySyncedExpense,
  applySyncedInventory,
  applySyncedSale,
  getSyncCatalog,
  getSyncSales,
  retryLocalSyncOperation,
} from "../controllers/syncController.js";
import {
  createExpense,
  deleteExpense,
  updateExpense,
} from "../controllers/expenseController.js";
import { createMedicine } from "../controllers/medicineController.js";
import { createSale } from "../controllers/saleController.js";
import { createApp } from "../server.js";
import Expense from "../models/Expense.js";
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
  const onlineSales = [];
  const inventory = [];
  const expenses = [];
  const expenseVersions = new Map();
  const appliedExpenses = new Map();
  const movements = [];
  let failNextSale = false;
  let failNextExpense = false;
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
        expenses: [],
        users: [],
      });
    }
    if (route === "/api/sync/sales") {
      if (request.method === "GET") {
        const query = new URL(request.url, "http://127.0.0.1").searchParams;
        const since = new Date(query.get("since") || 0);
        const cursorId = query.get("cursorId") || "";
        const changes = [...sales, ...onlineSales]
          .filter((sale) => {
            const createdAt = new Date(sale.createdAt);
            return (
              createdAt > since ||
              (createdAt.getTime() === since.getTime() &&
                sale._id > cursorId)
            );
          })
          .sort((left, right) =>
            new Date(left.createdAt) - new Date(right.createdAt) ||
            left._id.localeCompare(right._id),
          );
        return send(200, {
          serverTime: new Date(),
          sales: changes,
          hasMore: false,
        });
      }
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
    if (route === "/api/sync/expenses") {
      if (failNextExpense) {
        failNextExpense = false;
        return send(503, { message: "Temporary expense sync outage" });
      }
      const operation = body.operation;
      const previous = appliedExpenses.get(operation.operationId);
      if (previous) return send(200, previous);
      const currentVersion = expenseVersions.get(operation.expenseId) || 0;
      if (operation.baseVersion !== currentVersion) {
        return send(409, {
          code: "EXPENSE_CONFLICT",
          message: "Expense version conflict",
          currentVersion,
        });
      }
      const result = {
        operationId: operation.operationId,
        accepted: true,
        cloudVersion: currentVersion + 1,
      };
      expenseVersions.set(operation.expenseId, result.cloudVersion);
      appliedExpenses.set(operation.operationId, result);
      expenses.push(operation);
      return send(201, result);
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
    expenses,
    expenseVersions,
    movements,
    failNextSale() {
      failNextSale = true;
    },
    seedSale(sale) {
      onlineSales.push(sale);
    },
    failNextExpense() {
      failNextExpense = true;
    },
    seedExpenseVersion(expenseId, version) {
      expenseVersions.set(expenseId, version);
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
  "cloud sale sync includes legacy sales without a status field",
  { skip: !isolatedMongoUri },
  async () => {
    const idempotencyKey = randomUUID();
    const saleId = `SL-${randomUUID().toUpperCase()}`;
    await Sale.collection.insertOne({
      idempotencyKey,
      saleId,
      date: new Date("2020-01-01"),
      paymentMethod: "Cash",
      amountReceived: 10,
      balanceDue: 0,
      items: [{ name: "Legacy medicine", quantity: 1, price: 10, subtotal: 10 }],
      total: 10,
      createdAt: new Date("2020-01-01"),
      updatedAt: new Date("2020-01-01"),
    });

    const response = await callController(getSyncSales, {
      query: { since: new Date(0).toISOString() },
    });
    assert.equal(response.statusCode, 200);
    assert.ok(
      response.body.sales.some((sale) => sale.idempotencyKey === idempotencyKey),
    );
  },
);

test(
  "desktop offline login, local writes, cloud login, and sync remain independent and idempotent",
  { skip: !isolatedMongoUri },
  async () => {
    const user = await User.create({
      name: "Sync Test Admin",
      email: "sync-test@example.invalid",
      password: "sync-test-password",
      role: "admin",
    });
    let cloudLoginData;
    const cloudLoginServer = createApp({ connectToMongo: true }).listen(
      0,
      "127.0.0.1",
    );
    try {
      const cloudLoginUrl = await new Promise((resolve) => {
        cloudLoginServer.once("listening", () => {
          resolve(`http://127.0.0.1:${cloudLoginServer.address().port}`);
        });
      });
      const cloudLoginResponse = await fetch(
        `${cloudLoginUrl}/api/users/admin`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: "sync-test@example.invalid",
            password: "sync-test-password",
          }),
        },
      );
      assert.equal(cloudLoginResponse.status, 200);
      cloudLoginData = await cloudLoginResponse.json();
      assert.equal(cloudLoginData.user.role, "admin");
    } finally {
      await new Promise((resolve, reject) => {
        cloudLoginServer.close((error) =>
          error ? reject(error) : resolve(),
        );
      });
    }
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
    const offlineLoginServer = createApp({ syncMode: "desktop" }).listen(
      0,
      "127.0.0.1",
    );
    try {
      const offlineLoginUrl = await new Promise((resolve) => {
        offlineLoginServer.once("listening", () => {
          resolve(`http://127.0.0.1:${offlineLoginServer.address().port}`);
        });
      });
      const offlineLoginResponse = await fetch(
        `${offlineLoginUrl}/api/users/login`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: sellerEmail,
            password: sellerPassword,
          }),
        },
      );
      assert.equal(offlineLoginResponse.status, 200);
      assert.equal((await offlineLoginResponse.json()).user.role, "seller");
    } finally {
      await new Promise((resolve, reject) => {
        offlineLoginServer.close((error) =>
          error ? reject(error) : resolve(),
        );
      });
    }
    const mobileSellerServer = createApp({ connectToMongo: true }).listen(
      0,
      "127.0.0.1",
    );
    try {
      const mobileSellerUrl = await new Promise((resolve) => {
        mobileSellerServer.once("listening", () => {
          resolve(`http://127.0.0.1:${mobileSellerServer.address().port}`);
        });
      });
      const mobileLoginResponse = await fetch(
        `${mobileSellerUrl}/api/users/login`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: sellerEmail,
            password: sellerPassword,
          }),
        },
      );
      assert.equal(mobileLoginResponse.status, 200);
      const mobileLoginData = await mobileLoginResponse.json();
      assert.equal(mobileLoginData.user.role, "seller");
      const mobileSalesResponse = await fetch(
        `${mobileSellerUrl}/api/sales`,
        {
          headers: {
            Authorization: `Bearer ${mobileLoginData.token}`,
          },
        },
      );
      assert.equal(mobileSalesResponse.status, 200);
      const mobileExpensesResponse = await fetch(
        `${mobileSellerUrl}/api/expenses`,
        {
          headers: {
            Authorization: `Bearer ${mobileLoginData.token}`,
          },
        },
      );
      assert.equal(mobileExpensesResponse.status, 403);
    } finally {
      await new Promise((resolve, reject) => {
        mobileSellerServer.close((error) =>
          error ? reject(error) : resolve(),
        );
      });
    }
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
    const secondLocalMedicine = await Medicine.create(
      medicineInput({
        name: "Second Sync Test Medicine",
        batchNumber: randomUUID(),
      }),
    );
    const localSaleKey = randomUUID();

    const localSaleRequest = {
      app: { locals: { syncMode: "desktop" } },
      auth: { sub: user._id.toString(), role: "admin" },
      body: {
        paymentMethod: "Cash",
        items: [
          { medicineId: localMedicine._id.toString(), quantity: 2 },
          {
            medicineId: secondLocalMedicine._id.toString(),
            quantity: 1,
          },
        ],
      },
      get: () => localSaleKey,
    };
    const localSaleResponse = await callController(createSale, localSaleRequest);
    assert.equal(localSaleResponse.statusCode, 201);
    assert.equal(localSaleResponse.body.total, 37.5);
    assert.equal(
      (await Medicine.findById(localMedicine._id)).quantity,
      8,
    );
    assert.equal(
      (await Medicine.findById(secondLocalMedicine._id)).quantity,
      9,
    );
    const outboxSale = await SyncOperation.findOne({
      operationId: localSaleKey,
    }).lean();
    assert.equal(outboxSale.status, "pending");
    assert.equal(outboxSale.payload.sale.items.length, 2);
    assert.equal(outboxSale.payload.sale.items[0].price, 12.5);

    const replayedLocalSale = await callController(createSale, localSaleRequest);
    assert.equal(replayedLocalSale.statusCode, 200);
    assert.equal(
      await StockMovement.countDocuments({ operationId: localSaleKey }),
      2,
    );
    await SyncOperation.updateOne(
      { operationId: localSaleKey },
      { $set: { status: "synced" } },
    );

    const cloudMedicine = await Medicine.create(medicineInput({
      name: "Cloud Sync Medicine",
      batchNumber: randomUUID(),
    }));
    const cloudExpenseId = new mongoose.Types.ObjectId().toString();
    const cloudExpenseOperation = {
      operationId: randomUUID(),
      action: "upsert",
      expenseId: cloudExpenseId,
      baseVersion: 0,
      expense: {
        _id: cloudExpenseId,
        title: "Cloud rent",
        category: "Rent",
        amount: 1500,
        date: new Date().toISOString(),
        vendor: "Cloud landlord",
        note: "",
      },
    };
    const firstCloudExpense = await callController(applySyncedExpense, {
      syncDevice: { owner: user._id },
      body: { operation: cloudExpenseOperation },
    });
    assert.equal(firstCloudExpense.statusCode, 201);
    assert.equal(firstCloudExpense.body.cloudVersion, 1);
    const mobileApiServer = createApp({ connectToMongo: true }).listen(
      0,
      "127.0.0.1",
    );
    try {
      const mobileApiUrl = await new Promise((resolve) => {
        mobileApiServer.once("listening", () => {
          resolve(`http://127.0.0.1:${mobileApiServer.address().port}`);
        });
      });
      const mobileExpensesResponse = await fetch(
        `${mobileApiUrl}/api/expenses`,
        {
          headers: { Authorization: `Bearer ${cloudLoginData.token}` },
        },
      );
      assert.equal(mobileExpensesResponse.status, 200);
      assert.equal(
        (await mobileExpensesResponse.json())[0]._id,
        cloudExpenseId,
      );
    } finally {
      await new Promise((resolve, reject) => {
        mobileApiServer.close((error) =>
          error ? reject(error) : resolve(),
        );
      });
    }
    const duplicateCloudExpense = await callController(applySyncedExpense, {
      syncDevice: { owner: user._id },
      body: { operation: cloudExpenseOperation },
    });
    assert.equal(duplicateCloudExpense.statusCode, 200);
    assert.equal(await Expense.countDocuments({ _id: cloudExpenseId }), 1);
    const staleCloudExpense = await callController(applySyncedExpense, {
      syncDevice: { owner: user._id },
      body: {
        operation: {
          ...cloudExpenseOperation,
          operationId: randomUUID(),
          expense: {
            ...cloudExpenseOperation.expense,
            title: "Stale rent edit",
          },
        },
      },
    });
    assert.equal(staleCloudExpense.statusCode, 409);
    assert.equal(staleCloudExpense.body.currentVersion, 1);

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
          const legacySaleCreatedAt = new Date("2020-01-01");
          const legacySaleKey = randomUUID();
          cloud.seedSale({
            _id: new mongoose.Types.ObjectId().toString(),
            idempotencyKey: legacySaleKey,
            saleId: `SL-${randomUUID().toUpperCase()}`,
            date: legacySaleCreatedAt,
            createdAt: legacySaleCreatedAt,
            updatedAt: legacySaleCreatedAt,
            soldByEmail: user.email,
            customer: "Legacy online customer",
            paymentMethod: "Cash",
            amountReceived: 25,
            balanceDue: 0,
            items: [{
              medicine: medicine._id.toString(),
              medicineId: medicine._id.toString(),
              cloudMedicineId: medicine._id.toString(),
              name: medicine.name,
              quantity: 1,
              price: 25,
              subtotal: 25,
            }],
            total: 25,
          });
          await SyncState.create({
            key: "desktop",
            cursorSaleAt: new Date(),
            cursorSaleId: new mongoose.Types.ObjectId().toString(),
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

          await worker.networkAvailable();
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
          assert.ok(await Sale.exists({ idempotencyKey: legacySaleKey }));

          const onlineSaleCreatedAt = new Date(Date.now() + 10);
          const onlineSaleId = new mongoose.Types.ObjectId().toString();
          const onlineSaleKey = randomUUID();
          const onlineSaleNumber = `SL-${randomUUID().toUpperCase()}`;
          cloud.seedSale({
            _id: onlineSaleId,
            idempotencyKey: onlineSaleKey,
            saleId: onlineSaleNumber,
            date: onlineSaleCreatedAt,
            createdAt: onlineSaleCreatedAt,
            updatedAt: onlineSaleCreatedAt,
            soldByEmail: user.email,
            customer: "Online customer",
            paymentMethod: "Cash",
            amountReceived: 25,
            balanceDue: 0,
            items: [{
              medicine: medicine._id.toString(),
              medicineId: medicine._id.toString(),
              cloudMedicineId: medicine._id.toString(),
              name: medicine.name,
              quantity: 1,
              price: 25,
              subtotal: 25,
            }],
            total: 25,
            status: "completed",
          });
          await worker.runOnce();
          const downloadedSale = await Sale.findOne({
            idempotencyKey: onlineSaleKey,
          }).lean();
          assert.ok(downloadedSale);
          assert.equal(downloadedSale.saleId, onlineSaleNumber);
          assert.equal(downloadedSale.soldBy.toString(), user._id.toString());
          assert.equal(downloadedSale.items[0].medicine.toString(), medicine._id.toString());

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

          const expenseResponse = await callController(createExpense, {
            app: { locals: { syncMode: "desktop" } },
            auth: { sub: user._id.toString(), role: "admin" },
            body: {
              description: "Offline rent",
              category: "Rent",
              amount: 1200,
            },
          });
          assert.equal(expenseResponse.statusCode, 201);
          const expenseId = expenseResponse.body._id.toString();
          const localExpense = await Expense.findById(expenseId);
          assert.equal(localExpense.cloudVersion, 0);
          const expenseCreateOperation = await SyncOperation.findOne({
            operationType: "expense",
            "payload.expenseId": expenseId,
          }).lean();
          assert.equal(expenseCreateOperation.status, "pending");

          const expenseUpdateResponse = await callController(updateExpense, {
            app: { locals: { syncMode: "desktop" } },
            auth: { sub: user._id.toString(), role: "admin" },
            params: { id: expenseId },
            body: {
              description: "Updated offline rent",
              category: "Rent",
              amount: 1250,
            },
          });
          assert.equal(expenseUpdateResponse.statusCode, 200);
          const expenseDeleteResponse = await callController(deleteExpense, {
            app: { locals: { syncMode: "desktop" } },
            auth: { sub: user._id.toString(), role: "admin" },
            params: { id: expenseId },
          });
          assert.equal(expenseDeleteResponse.statusCode, 200);
          assert.ok((await Expense.findById(expenseId)).deletedAt);
          assert.equal(cloud.expenses.length, 0);

          cloud.failNextExpense();
          await worker.runOnce();
          let queuedExpenseOperations = await SyncOperation.find({
            operationType: "expense",
            "payload.expenseId": expenseId,
          })
            .sort({ createdAt: 1, _id: 1 })
            .lean();
          assert.equal(queuedExpenseOperations[0].status, "failed");
          assert.match(
            queuedExpenseOperations[0].lastError,
            /Temporary expense sync outage/,
          );
          await SyncOperation.updateOne(
            { _id: queuedExpenseOperations[0]._id },
            { $set: { nextAttemptAt: new Date(0) } },
          );
          await worker.runOnce();
          queuedExpenseOperations = await SyncOperation.find({
            operationType: "expense",
            "payload.expenseId": expenseId,
          })
            .sort({ createdAt: 1, _id: 1 })
            .lean();
          assert.deepEqual(
            queuedExpenseOperations.map(({ status }) => status),
            ["synced", "synced", "synced"],
          );
          assert.deepEqual(
            cloud.expenses.map(({ action }) => action),
            ["upsert", "upsert", "delete"],
          );
          assert.equal(cloud.expenseVersions.get(expenseId), 3);
          assert.equal((await Expense.findById(expenseId)).cloudVersion, 3);
          assert.equal(
            (await SyncState.findOne({ key: "desktop" })).lastResult
              .uploadedExpenses,
            3,
          );

          const conflictExpenseResponse = await callController(createExpense, {
            app: { locals: { syncMode: "desktop" } },
            auth: { sub: user._id.toString(), role: "admin" },
            body: {
              description: "Expense requiring review",
              category: "Supplies",
              amount: 75,
            },
          });
          const conflictExpenseId =
            conflictExpenseResponse.body._id.toString();
          cloud.seedExpenseVersion(conflictExpenseId, 2);
          await worker.runOnce();
          const expenseConflict = await SyncOperation.findOne({
            operationType: "expense",
            "payload.expenseId": conflictExpenseId,
          }).lean();
          assert.equal(expenseConflict.status, "conflict");
          assert.equal(expenseConflict.result.currentVersion, 2);

          const retryResponse = await callController(
            retryLocalSyncOperation,
            {
              app: { locals: { syncMode: "desktop" } },
              auth: { role: "admin" },
              params: { operationId: expenseConflict.operationId },
              body: { confirmLocalDataWins: true },
            },
          );
          assert.equal(retryResponse.statusCode, 200);
          await worker.runOnce();
          const retriedExpense = await SyncOperation.findOne({
            operationId: expenseConflict.operationId,
          }).lean();
          assert.equal(retriedExpense.status, "synced");
          assert.equal(retriedExpense.payload.baseVersion, 2);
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
