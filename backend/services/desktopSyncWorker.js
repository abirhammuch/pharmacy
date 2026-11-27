import mongoose from "mongoose";
import Medicine from "../models/Medicine.js";
import SyncOperation from "../models/SyncOperation.js";
import SyncState from "../models/SyncState.js";
import StockMovement from "../models/StockMovement.js";

const catalogFields = [
  "name",
  "genericName",
  "brandName",
  "category",
  "type",
  "strength",
  "manufacturer",
  "batchNumber",
  "purchasePrice",
  "purchasePaymentType",
  "sellingPrice",
  "unit",
  "minStock",
  "manufactureDate",
  "expiryDate",
  "supplier",
];

async function requestJson(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers,
    },
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Sync server returned an invalid response (${response.status})`);
  }
  if (!response.ok) {
    const error = new Error(data.message || `Sync request failed (${response.status})`);
    error.status = response.status;
    error.code = data.code;
    throw error;
  }
  return data;
}

function getUrl(baseUrl, path) {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

function makeSyncConflict(message, code) {
  const error = new Error(message);
  error.status = 409;
  error.code = code;
  return error;
}

async function updateStockFromMovement(movement) {
  if (
    !mongoose.isValidObjectId(movement.medicineId) ||
    !mongoose.isValidObjectId(movement.performedBy)
  ) {
    throw new Error(`Invalid references in stock movement ${movement.movementId}`);
  }
  const session = await mongoose.startSession();
  let applied = false;
  try {
    await session.withTransaction(async () => {
      if (
        await StockMovement.exists({ movementId: movement.movementId }).session(
          session,
        )
      ) {
        return;
      }
      const medicine =
        (await Medicine.findOne({
          cloudMedicineId: movement.medicineId,
        }).session(session)) ||
        (await Medicine.findById(movement.medicineId).session(session));
      if (!medicine) {
        throw new Error(
          `Medicine ${movement.medicineId} is not available locally`,
        );
      }
      if (medicine.quantity !== movement.quantityBefore) {
        throw new Error(
          `Stock conflict for ${medicine.name}: local quantity ${medicine.quantity}, cloud movement expects ${movement.quantityBefore}`,
        );
      }
      const updated = await Medicine.findOneAndUpdate(
        {
          _id: medicine._id,
          quantity: { $gte: Math.max(0, -movement.quantityChange) },
        },
        { $inc: { quantity: movement.quantityChange } },
        { returnDocument: "after", runValidators: true, session },
      );
      if (!updated) {
        throw new Error(
          `Stock movement ${movement.movementId} would make stock invalid`,
        );
      }
      updated.status =
        updated.quantity === 0
          ? "Out of Stock"
          : updated.quantity <= updated.minStock
            ? "Low Stock"
            : "In Stock";
      await updated.save({ session });
      await StockMovement.create(
        [
          {
            movementId: movement.movementId,
            operationId: movement.operationId,
            medicine: updated._id,
            medicineId: updated._id.toString(),
            movementType: movement.movementType,
            quantityChange: movement.quantityChange,
            quantityBefore: movement.quantityBefore,
            quantityAfter: movement.quantityAfter,
            saleId: movement.saleId,
            performedBy: movement.performedBy,
          },
        ],
        { session },
      );
      applied = true;
    });
  } finally {
    await session.endSession();
  }
  return applied;
}

async function syncCatalog(baseUrl, token, cursorAt, bootstrap) {
  const catalog = await requestJson(getUrl(baseUrl, "/sync/catalog"), token);
  if (!Array.isArray(catalog.medicines) || !catalog.serverTime) {
    throw new Error("Sync catalog response is incomplete");
  }

  const baselineIds = new Set();
  const watermarkAt = new Date(catalog.watermark?.createdAt || 0);
  const watermarkMovementId = catalog.watermark?.movementId || "";
  const pendingInventoryOperations = await SyncOperation.find({
    operationType: "inventory",
    status: { $in: ["pending", "syncing", "failed", "conflict"] },
  })
    .select("payload")
    .lean();
  const pendingMedicineIds = new Set(
    pendingInventoryOperations
      .map(
        ({ payload }) =>
          payload?.localMedicineId ||
          payload?.medicine?.localMedicineId ||
          payload?.medicine?._id,
      )
      .filter(Boolean)
      .map(String),
  );

  for (const remote of catalog.medicines) {
    if (!mongoose.isValidObjectId(remote._id)) continue;
    const cloudMedicineId = String(remote._id);
    let local = await Medicine.findOne({ cloudMedicineId });
    if (!local) {
      const sameId = await Medicine.findById(remote._id);
      if (!sameId || !sameId.cloudMedicineId || sameId.cloudMedicineId === cloudMedicineId) {
        local = sameId;
      }
    }
    if (!local && remote.legacyId) {
      const matches = await Medicine.find({
        legacyId: remote.legacyId,
        $or: [
          { cloudMedicineId: "" },
          { cloudMedicineId: null },
          { cloudMedicineId },
        ],
      }).limit(2);
      if (matches.length === 1) local = matches[0];
    }
    if (!local && remote.name && remote.genericName && remote.batchNumber) {
      const identity = {
        name: remote.name,
        genericName: remote.genericName,
        batchNumber: remote.batchNumber,
        strength: remote.strength,
        manufacturer: remote.manufacturer,
        unit: remote.unit,
        $or: [
          { cloudMedicineId: "" },
          { cloudMedicineId: null },
          { cloudMedicineId },
        ],
      };
      const matches = await Medicine.find(identity).limit(2);
      if (matches.length === 1) local = matches[0];
    }
    if (!local) {
      const createdAt = new Date(remote.createdAt || 0);
      const hasHistory = createdAt > cursorAt;
      const values = Object.fromEntries(
        catalogFields.map((field) => [field, remote[field]]),
      );
      local = new Medicine({
        ...values,
        ...(await Medicine.exists({ _id: remote._id })
          ? {}
          : { _id: remote._id }),
        legacyId: remote.legacyId,
        cloudMedicineId,
        quantity: bootstrap || !hasHistory ? remote.quantity : 0,
        archivedAt: remote.archivedAt || null,
        catalogVersion: remote.catalogVersion || 1,
        cloudCatalogVersion: remote.catalogVersion || 1,
        status:
          bootstrap || !hasHistory
            ? remote.status
            : "Out of Stock",
      });
      await local.save();
      if (bootstrap || !hasHistory) baselineIds.add(cloudMedicineId);
      continue;
    }

    const hasPendingInventoryChanges = pendingMedicineIds.has(
      local._id.toString(),
    );
    if (!hasPendingInventoryChanges) {
      for (const field of catalogFields) {
        if (remote[field] !== undefined) local[field] = remote[field];
      }
      if (remote.legacyId !== undefined) local.legacyId = remote.legacyId;
      local.archivedAt = remote.archivedAt || null;
    }
    local.cloudMedicineId = cloudMedicineId;
    if (!hasPendingInventoryChanges) {
      local.catalogVersion = remote.catalogVersion || 1;
    }
    local.cloudCatalogVersion =
      remote.catalogVersion || local.cloudCatalogVersion || 1;
    await local.save();
    if (bootstrap) baselineIds.add(cloudMedicineId);
  }
  return {
    watermarkAt,
    watermarkMovementId,
    baselineIds,
    bootstrap,
  };
}

async function prepareInventoryPayload(payload) {
  const medicineInput = payload?.medicine;
  const localMedicineId = String(
    payload?.localMedicineId ||
      medicineInput?.localMedicineId ||
      medicineInput?._id ||
      "",
  );
  const localMedicine = mongoose.isValidObjectId(localMedicineId)
    ? await Medicine.findById(localMedicineId)
    : null;
  if (!localMedicine || !medicineInput) {
    throw makeSyncConflict(
      "Inventory operation is missing its local medicine",
      "MEDICINE_MAPPING_REQUIRED",
    );
  }

  const cloudMedicineId =
    localMedicine.cloudMedicineId || localMedicine._id.toString();
  payload.localMedicineId = localMedicine._id.toString();
  medicineInput._id = cloudMedicineId;
  medicineInput.localMedicineId = localMedicine._id.toString();
  if (Number.isInteger(localMedicine.cloudCatalogVersion)) {
    payload.baseCatalogVersion = localMedicine.cloudCatalogVersion;
  }
  if (payload.movement) {
    payload.movement.medicine = cloudMedicineId;
    payload.movement.medicineId = cloudMedicineId;
  }
  return payload;
}

async function prepareSalePayload(sale) {
  if (!Array.isArray(sale?.items)) {
    throw new Error("Sale operation is missing its items");
  }
  for (const item of sale.items) {
    const localMedicineId = String(item.medicine || item.medicineId || "");
    if (!mongoose.isValidObjectId(localMedicineId)) {
      throw makeSyncConflict(
        "Sale operation contains an invalid local medicine ID",
        "MEDICINE_MAPPING_REQUIRED",
      );
    }
    const medicine = await Medicine.findById(localMedicineId).select(
      "cloudMedicineId",
    );
    if (!medicine) {
      throw makeSyncConflict(
        `Medicine ${localMedicineId} is missing locally`,
        "MEDICINE_MAPPING_REQUIRED",
      );
    }
    item.medicineId = medicine.cloudMedicineId || medicine._id.toString();
  }
  return sale;
}

export function createDesktopSyncWorker({
  getCredentials,
  intervalMs = 30_000,
}) {
  let timer;
  let activeRun;
  let stopped = true;

  async function runOnce() {
    if (activeRun) return activeRun;
    activeRun = syncOnce();
    try {
      return await activeRun;
    } finally {
      activeRun = undefined;
    }
  }

  async function syncOnce() {
    let credentials;
    try {
      credentials = getCredentials();
    } catch (error) {
      await SyncState.findOneAndUpdate(
        { key: "desktop" },
        { $set: { status: "error", lastError: error.message } },
        { upsert: true },
      );
      return;
    }
    if (!credentials?.baseUrl || !credentials?.token) {
      await SyncState.findOneAndUpdate(
        { key: "desktop" },
        { $set: { status: "disconnected", lastError: "" } },
        { upsert: true },
      );
      return;
    }

    await SyncState.findOneAndUpdate(
      { key: "desktop" },
      { $set: { status: "syncing", lastError: "" } },
      { upsert: true },
    );
    let uploadedSales = 0;
    let uploadedInventory = 0;
    let downloadedMovements = 0;
    try {
      const currentState = await SyncState.findOne({ key: "desktop" }).lean();
      let cursorAt = currentState?.cursorAt || new Date(0);
      let cursorMovementId = currentState?.cursorMovementId || "";
      const initializeCatalog =
        !currentState?.catalogInitialized && !currentState?.lastSyncAt;
      const catalog = await syncCatalog(
        credentials.baseUrl,
        credentials.token,
        cursorAt,
        initializeCatalog,
      );
      if (catalog.bootstrap) {
        cursorAt = catalog.watermarkAt;
        cursorMovementId = catalog.watermarkMovementId;
      }

      const dueOperations = await SyncOperation.find({
          operationType: { $in: ["sale", "inventory"] },
        nextAttemptAt: { $lte: new Date() },
        $or: [
          { status: { $in: ["pending", "failed"] } },
          {
            status: "syncing",
            updatedAt: { $lt: new Date(Date.now() - 5 * 60 * 1000) },
          },
        ],
      })
        .sort({ createdAt: 1, _id: 1 })
        .limit(50)
        .lean();

      for (const operation of dueOperations) {
        const claimed = await SyncOperation.findOneAndUpdate(
          {
            _id: operation._id,
            $or: [
              { status: { $in: ["pending", "failed"] } },
              {
                status: "syncing",
                updatedAt: { $lt: new Date(Date.now() - 5 * 60 * 1000) },
              },
            ],
          },
          {
            $set: { status: "syncing", lastError: "" },
            $inc: { attempts: 1 },
          },
          { returnDocument: "after" },
        );
        if (!claimed) continue;

        try {
          const inventoryOperation = claimed.operationType === "inventory";
          const operationPayload = inventoryOperation
            ? await prepareInventoryPayload(claimed.payload)
            : { sale: await prepareSalePayload(claimed.payload.sale) };
          const responseData = await requestJson(
            getUrl(
              credentials.baseUrl,
              inventoryOperation ? "/sync/inventory" : "/sync/sales",
            ),
            credentials.token,
            {
              method: "POST",
              body: JSON.stringify(
                inventoryOperation
                  ? {
                      operation: {
                        operationId: claimed.operationId,
                        ...operationPayload,
                      },
                    }
                  : operationPayload,
              ),
            },
          );
          if (
            inventoryOperation &&
            Number.isInteger(responseData.catalogVersion)
          ) {
            const medicineId = String(claimed.payload.medicine._id);
            const localMedicineId = String(
              claimed.payload.localMedicineId ||
                claimed.payload.medicine.localMedicineId ||
                medicineId,
            );
            await Medicine.updateOne(
              { _id: localMedicineId },
              {
                $set: {
                  cloudMedicineId: medicineId,
                  catalogVersion: responseData.catalogVersion,
                  cloudCatalogVersion: responseData.catalogVersion,
                },
              },
            );
            await SyncOperation.updateMany(
              {
                operationType: "inventory",
                status: { $in: ["pending", "failed"] },
                $and: [
                  {
                    $or: [
                      { createdAt: { $gt: claimed.createdAt } },
                      {
                        createdAt: claimed.createdAt,
                        _id: { $gt: claimed._id },
                      },
                    ],
                  },
                  {
                    $or: [
                      { "payload.localMedicineId": localMedicineId },
                      { "payload.medicine._id": medicineId },
                    ],
                  },
                ],
              },
              {
                $set: {
                  "payload.baseCatalogVersion": responseData.catalogVersion,
                },
              },
            );
          }
          await SyncOperation.updateOne(
            { _id: claimed._id, status: "syncing" },
            {
              $set: {
                status: "synced",
                syncedAt: new Date(),
                lastError: "",
                lastErrorCode: "",
              },
            },
          );
          if (!inventoryOperation) uploadedSales += 1;
          else uploadedInventory += 1;
        } catch (error) {
          const conflict = error.status === 409 || error.status === 400;
          const delay = Math.min(60 * 60 * 1000, 1000 * 2 ** Math.min(claimed.attempts, 12));
          const failureStatus = conflict ? "conflict" : "failed";
          const updateResult = await SyncOperation.updateOne(
            { _id: claimed._id, status: "syncing" },
            {
              $set: {
                status: failureStatus,
                lastError: error.message,
                lastErrorCode: error.code || "",
                nextAttemptAt: new Date(Date.now() + delay),
              },
            },
          );
          if (updateResult.matchedCount !== 1) {
            throw new Error(
              `Unable to persist ${failureStatus} status for sync operation ${claimed.operationId}`,
            );
          }
          const persistedOperation = await SyncOperation.findById(
            claimed._id,
          )
            .select("status")
            .lean();
          if (persistedOperation?.status !== failureStatus) {
            throw new Error(
              `Sync operation ${claimed.operationId} remained ${persistedOperation?.status || "missing"} after marking it ${failureStatus}`,
            );
          }
          if (!conflict) throw error;
        }
      }

      const changes = await requestJson(
        getUrl(
          credentials.baseUrl,
          `/sync/changes?since=${encodeURIComponent(cursorAt.toISOString())}&movementId=${encodeURIComponent(cursorMovementId)}`,
        ),
        credentials.token,
      );
      if (!Array.isArray(changes.movements)) {
        throw new Error("Sync changes response is incomplete");
      }

      for (const movement of changes.movements) {
        const createdAt = new Date(movement.createdAt);
        const medicineId = String(movement.medicineId || "");
        if (
          (catalog.baselineIds.has(medicineId) &&
            (createdAt < catalog.watermarkAt ||
              (createdAt.getTime() === catalog.watermarkAt.getTime() &&
                movement._id <= catalog.watermarkMovementId)))
        ) {
          continue;
        }
        const alreadyLocal = await SyncOperation.exists({
          operationId: movement.operationId,
          status: { $in: ["pending", "syncing", "synced"] },
        });
        if (alreadyLocal) continue;
        if (await updateStockFromMovement(movement)) {
          downloadedMovements += 1;
        }
      }

      const lastMovement = changes.movements.at(-1);
      const nextCursor = lastMovement
        ? new Date(lastMovement.createdAt)
        : cursorAt;
      const nextMovementId = lastMovement ? lastMovement._id : cursorMovementId;
      await SyncState.findOneAndUpdate(
        { key: "desktop" },
        {
          $set: {
            status: "idle",
            cursorAt: nextCursor,
            cursorMovementId: nextMovementId,
            catalogInitialized: true,
            lastSyncAt: new Date(),
            lastError: "",
            lastResult: {
              uploadedSales,
              uploadedInventory,
              downloadedMovements,
            },
          },
        },
        { upsert: true },
      );
    } catch (error) {
      await SyncState.findOneAndUpdate(
        { key: "desktop" },
        { $set: { status: "error", lastError: error.message } },
        { upsert: true },
      );
    }
  }

  return {
    start() {
      if (!stopped) return;
      stopped = false;
      void runOnce();
      timer = setInterval(() => void runOnce(), intervalMs);
    },
    stop() {
      stopped = true;
      if (timer) clearInterval(timer);
      timer = undefined;
      return activeRun;
    },
    runOnce,
    async getStatus() {
      return (
        (await SyncState.findOne({ key: "desktop" }).lean()) || {
          status: "disconnected",
          lastSyncAt: null,
          lastError: "",
          lastResult: {
            uploadedSales: 0,
            uploadedInventory: 0,
            downloadedMovements: 0,
          },
        }
      );
    },
  };
}
