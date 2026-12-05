import { createHash, randomBytes, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import Expense from "../models/Expense.js";
import Medicine from "../models/Medicine.js";
import Sale from "../models/Sale.js";
import StockMovement from "../models/StockMovement.js";
import SyncDevice from "../models/SyncDevice.js";
import SyncOperation from "../models/SyncOperation.js";
import SyncState from "../models/SyncState.js";
import User from "../models/User.js";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const inventoryFields = [
  "legacyId",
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

function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function respondError(res, status, code, message) {
  return res.status(status).json({ code, message });
}

export async function registerSyncDevice(req, res, next) {
  if (req.app.locals.syncMode !== "cloud") {
    return res.status(404).json({ message: "Cloud sync registration is unavailable" });
  }
  const { deviceId } = req.body ?? {};
  if (typeof deviceId !== "string" || !uuidPattern.test(deviceId)) {
    return res.status(400).json({ message: "A valid device ID is required" });
  }
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }

  try {
    const existing = await SyncDevice.findOne({ deviceId });
    if (existing && String(existing.owner) !== String(req.auth.sub)) {
      return res.status(409).json({
        message: "This device ID is already registered to another admin",
      });
    }

    const token = randomBytes(32).toString("base64url");
    const now = new Date();
    await SyncDevice.findOneAndUpdate(
      { deviceId },
      {
        $set: {
          owner: req.auth.sub,
          tokenHash: hashToken(token),
          expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          revokedAt: null,
          lastSeenAt: now,
        },
      },
      { upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    return res.status(201).json({
      deviceId,
      token,
      expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This device was registered concurrently; pair it again",
      });
    }
    return next(error);
  }
}

export async function getLocalSyncStatus(req, res, next) {
  if (req.app.locals.syncMode !== "desktop") {
    return res.status(404).json({ message: "Local sync status is unavailable" });
  }
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }

  try {
    const [state, pending, conflicts] = await Promise.all([
      SyncState.findOne({ key: "desktop" }).lean(),
      SyncOperation.countDocuments({
        status: { $in: ["pending", "syncing", "failed"] },
      }),
      SyncOperation.find({ status: "conflict" })
        .select("operationId operationType lastError lastErrorCode attempts createdAt")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
    ]);
    return res.json({
      ...(state || { status: "disconnected", lastError: "" }),
      pending,
      conflicts,
    });
  } catch (error) {
    return next(error);
  }
}

export async function retryLocalSyncOperation(req, res, next) {
  if (req.app.locals.syncMode !== "desktop") {
    return res.status(404).json({ message: "Local sync retry is unavailable" });
  }
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  if (!uuidPattern.test(req.params.operationId || "")) {
    return res.status(400).json({ message: "Invalid synchronization operation ID" });
  }

  try {
    const operation = await SyncOperation.findOne({
      operationId: req.params.operationId,
      status: "conflict",
    });
    if (!operation) {
      return res.status(404).json({ message: "Conflict is no longer available" });
    }
    if (operation.operationType === "inventory") {
      if (req.body?.confirmLocalDataWins !== true) {
        return res.status(400).json({
          message: "Admin confirmation is required to apply desktop inventory details",
        });
      }
      const localMedicine = await Medicine.findById(
        operation.payload.localMedicineId ||
          operation.payload.medicine?.localMedicineId ||
          operation.payload.medicine?._id,
      ).select("cloudCatalogVersion catalogVersion");
      if (!localMedicine) {
        return res.status(409).json({
          message: "Medicine is missing locally; refresh the cloud catalog first",
        });
      }
      operation.payload.baseCatalogVersion =
        localMedicine.cloudCatalogVersion ?? localMedicine.catalogVersion;
      operation.markModified("payload");
    } else if (operation.operationType === "expense") {
      if (req.body?.confirmLocalDataWins !== true) {
        return res.status(400).json({
          message: "Admin confirmation is required to apply desktop expense details",
        });
      }
      if (!Number.isInteger(operation.result?.currentVersion)) {
        return res.status(409).json({
          message: "Retry synchronization first to load the latest cloud expense version",
        });
      }
      operation.payload.baseVersion = operation.result.currentVersion;
      operation.markModified("payload");
      operation.result = undefined;
    }
    operation.status = "pending";
    operation.nextAttemptAt = new Date();
    operation.lastError = "";
    operation.lastErrorCode = "";
    await operation.save();
    return res.json({ message: "Operation queued for retry" });
  } catch (error) {
    return next(error);
  }
}

export async function revokeSyncDevice(req, res, next) {
  try {
    await SyncDevice.updateOne(
      { _id: req.syncDevice._id },
      { $set: { revokedAt: new Date() } },
    );
    return res.json({ message: "This device has been disconnected from sync" });
  } catch (error) {
    return next(error);
  }
}

export async function getSyncCatalog(req, res, next) {
  const session = await mongoose.startSession();
  try {
    session.startTransaction({ readConcern: { level: "snapshot" } });
    const medicines = await Medicine.find().session(session).lean();
    const expenses = await Expense.find()
      .populate("createdBy", "email")
      .session(session)
      .lean();
    const users = await User.find({ active: { $ne: false } })
      .select("name email role active")
      .session(session)
      .lean();
    const latestMovement = await StockMovement.findOne()
      .sort({ createdAt: -1, _id: -1 })
      .session(session)
      .lean();
    await session.commitTransaction();
    return res.json({
      serverTime: new Date(),
      watermark: {
        createdAt: latestMovement?.createdAt || new Date(0),
        movementId: latestMovement?._id?.toString() || "",
      },
      medicines,
      expenses: expenses.map((expense) => ({
        ...expense,
        createdByEmail: expense.createdBy?.email || "",
      })),
      users,
    });
  } catch (error) {
    return next(error);
  } finally {
    await session.endSession();
  }
}

export async function getSyncChanges(req, res, next) {
  const since = req.query.since ? new Date(req.query.since) : new Date(0);
  const movementId = req.query.movementId || "";
  if (
    Number.isNaN(since.getTime()) ||
    (movementId && !mongoose.isValidObjectId(movementId))
  ) {
    return res.status(400).json({ message: "Invalid synchronization cursor" });
  }

  try {
    const cursorFilter = movementId
      ? {
          $or: [
            { createdAt: { $gt: since } },
            { createdAt: since, _id: { $gt: movementId } },
          ],
        }
      : { createdAt: { $gt: since } };
    const movements = await StockMovement.find(cursorFilter)
      .sort({ createdAt: 1, _id: 1 })
      .limit(1000)
      .lean();
    const serverTime = new Date();
    return res.json({
      serverTime,
      movements,
      hasMore: movements.length === 1000,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getSyncSales(req, res, next) {
  const since = req.query.since ? new Date(req.query.since) : new Date(0);
  const cursorId = req.query.cursorId || "";
  if (
    Number.isNaN(since.getTime()) ||
    (cursorId && !mongoose.isValidObjectId(cursorId))
  ) {
    return res.status(400).json({ message: "Invalid sale synchronization cursor" });
  }

  try {
    const cursorFilter = cursorId
      ? {
          $or: [
            { createdAt: { $gt: since } },
            { createdAt: since, _id: { $gt: cursorId } },
          ],
        }
      : { createdAt: { $gt: since } };
    const sales = await Sale.find({ status: "completed", ...cursorFilter })
      .sort({ createdAt: 1, _id: 1 })
      .limit(1000)
      .lean();
    return res.json({
      serverTime: new Date(),
      sales,
      hasMore: sales.length === 1000,
    });
  } catch (error) {
    return next(error);
  }
}

function validateSyncedSale(sale) {
  if (
    !sale ||
    typeof sale !== "object" ||
    !uuidPattern.test(sale.idempotencyKey || "") ||
    typeof sale.saleId !== "string" ||
    !/^SL-[0-9A-F]{8}(?:-[0-9A-F]{4}){3}-[0-9A-F]{12}$/.test(sale.saleId) ||
    !Number.isFinite(sale.total) ||
    sale.total < 0 ||
    !Array.isArray(sale.items) ||
    sale.items.length === 0 ||
    sale.items.length > 100 ||
    !["Telebirr", "Cash", "Credit", "Mobile Banking"].includes(
      sale.paymentMethod,
    ) ||
    typeof sale.soldByEmail !== "string" ||
    !sale.soldByEmail.trim() ||
    sale.soldByEmail.length > 254
  ) {
    return "Invalid sale synchronization payload";
  }

  for (const item of sale.items) {
    if (
      !item ||
      !mongoose.isValidObjectId(item.medicineId) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      !Number.isFinite(item.price) ||
      item.price < 0 ||
      !Number.isFinite(item.subtotal) ||
      item.subtotal < 0 ||
      (item.purchaseCostAtSale != null &&
        (!Number.isFinite(item.purchaseCostAtSale) ||
          item.purchaseCostAtSale < 0))
    ) {
      return "Invalid sale item in synchronization payload";
    }
  }
  return null;
}

function money(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function sameSale(existing, incoming) {
  return (
    existing.saleId === incoming.saleId &&
    existing.soldByEmail === incoming.soldByEmail.trim().toLowerCase() &&
    existing.paymentMethod === incoming.paymentMethod &&
    money(existing.total) === money(incoming.total) &&
    existing.items.length === incoming.items.length &&
    existing.items.every(
      (item, index) =>
        String(item.medicineId) === String(incoming.items[index].medicineId) &&
        item.quantity === incoming.items[index].quantity &&
        money(item.price) === money(incoming.items[index].price) &&
        money(item.purchaseCostAtSale || 0) ===
          money(incoming.items[index].purchaseCostAtSale || 0),
    )
  );
}

export async function applySyncedSale(req, res, next) {
  const incomingSale = req.body?.sale;
  const validationError = validateSyncedSale(incomingSale);
  if (validationError) return res.status(400).json({ message: validationError });

  try {
    const previous = await Sale.findOne({
      idempotencyKey: incomingSale.idempotencyKey,
    });
    if (previous) {
      if (!sameSale(previous, incomingSale)) {
        return respondError(
          res,
          409,
          "IDEMPOTENCY_CONFLICT",
          "The idempotency key was already used for a different sale",
        );
      }
      return res.status(200).json({ saleId: previous.saleId, accepted: true });
    }

    const user = await User.findOne({
      email: incomingSale.soldByEmail.trim().toLowerCase(),
      active: { $ne: false },
    }).select("_id email role");
    if (!user || !["admin", "seller"].includes(user.role)) {
      return respondError(
        res,
        409,
        "SELLER_UNAVAILABLE",
        "The sale owner is not an active cloud account",
      );
    }

    const session = await mongoose.startSession();
    let result;
    try {
      await session.withTransaction(async () => {
        const duplicate = await Sale.findOne({
          idempotencyKey: incomingSale.idempotencyKey,
        }).session(session);
        if (duplicate) {
          result =
            sameSale(duplicate, incomingSale)
              ? { saleId: duplicate.saleId, accepted: true }
              : { conflict: "IDEMPOTENCY_CONFLICT" };
          return;
        }

        const salesItems = [];
        for (const item of incomingSale.items) {
          const medicine = await Medicine.findOne({
            _id: item.medicineId,
            archivedAt: null,
          }).session(session);
          if (!medicine) {
            throw Object.assign(new Error("Medicine is missing in cloud inventory"), {
              syncCode: "MEDICINE_MISSING",
            });
          }
          if (medicine.quantity < item.quantity) {
            throw Object.assign(
              new Error(`Insufficient cloud stock for ${medicine.name}`),
              { syncCode: "INSUFFICIENT_STOCK" },
            );
          }
          salesItems.push({
            medicine: medicine._id,
            medicineId: medicine._id.toString(),
            name: medicine.name,
            quantity: item.quantity,
            price: money(item.price),
            subtotal: money(item.price * item.quantity),
            purchaseCostAtSale: money(
              item.purchaseCostAtSale != null
                ? item.purchaseCostAtSale
                : medicine.purchasePrice,
            ),
          });
        }

        const total = money(
          salesItems.reduce((sum, item) => sum + item.subtotal, 0),
        );
        if (money(incomingSale.total) !== total) {
          throw Object.assign(new Error("Sale total does not match cloud pricing"), {
            syncCode: "PRICE_CHANGED",
          });
        }

        const movements = [];
        for (const item of salesItems) {
          const medicine = await Medicine.findOneAndUpdate(
            {
              _id: item.medicine,
              archivedAt: null,
              quantity: { $gte: item.quantity },
            },
            { $inc: { quantity: -item.quantity } },
            { returnDocument: "after", runValidators: true, session },
          );
          if (!medicine) {
            throw Object.assign(new Error(`Insufficient cloud stock for ${item.name}`), {
              syncCode: "INSUFFICIENT_STOCK",
            });
          }
          medicine.status =
            medicine.quantity === 0
              ? "Out of Stock"
              : medicine.quantity <= medicine.minStock
                ? "Low Stock"
                : "In Stock";
          await medicine.save({ session });
          movements.push({
            movementId: randomUUID(),
            operationId: incomingSale.idempotencyKey,
            medicine: medicine._id,
            medicineId: medicine._id.toString(),
            movementType: "sale",
            quantityChange: -item.quantity,
            quantityBefore: medicine.quantity + item.quantity,
            quantityAfter: medicine.quantity,
            saleId: incomingSale.saleId,
            performedBy: user._id,
          });
        }

        const amountReceived =
          incomingSale.paymentMethod === "Credit" ? 0 : total;
        const saleDate = new Date(incomingSale.date);
        if (!Number.isFinite(saleDate.getTime())) {
          throw Object.assign(new Error("Sale date is invalid"), {
            syncCode: "INVALID_SALE",
          });
        }
        await Sale.create(
          [
            {
              idempotencyKey: incomingSale.idempotencyKey,
              saleId: incomingSale.saleId,
              date: saleDate,
              soldBy: user._id,
              soldByEmail: user.email,
              customer: incomingSale.customer || "Walk-in customer",
              paymentMethod: incomingSale.paymentMethod,
              amountReceived,
              balanceDue: total - amountReceived,
              items: salesItems,
              total,
            },
          ],
          { session, ordered: true },
        );
        await StockMovement.create(movements, { session, ordered: true });
        result = { saleId: incomingSale.saleId, accepted: true };
      });
    } finally {
      await session.endSession();
    }

    if (result?.conflict) {
      return respondError(
        res,
        409,
        result.conflict,
        "The idempotency key conflicts with an existing cloud sale",
      );
    }
    return res.status(result?.accepted ? 200 : 201).json(result);
  } catch (error) {
    if (error.syncCode) {
      return respondError(res, 409, error.syncCode, error.message);
    }
    if (error.code === 11000) {
      const duplicate = await Sale.findOne({
        idempotencyKey: incomingSale.idempotencyKey,
      });
      if (duplicate && sameSale(duplicate, incomingSale)) {
        return res.status(200).json({ saleId: duplicate.saleId, accepted: true });
      }
      return respondError(
        res,
        409,
        "IDEMPOTENCY_CONFLICT",
        "A sale with this idempotency key already exists",
      );
    }
    return next(error);
  }
}

function inventoryOperationSignature(operation) {
  const medicine = operation?.medicine || {};
  const movement = operation?.movement;
  return JSON.stringify({
    operationId: operation?.operationId,
    deletedAt: operation?.deletedAt
      ? new Date(operation.deletedAt).toISOString()
      : null,
    medicineId: String(medicine._id || ""),
    medicine: Object.fromEntries(
      inventoryFields
        .filter((field) => medicine[field] !== undefined)
        .map((field) => [field, medicine[field]]),
    ),
    movement: movement
      ? {
          movementId: movement.movementId,
          medicineId: String(movement.medicineId),
          movementType: movement.movementType,
          quantityBefore: movement.quantityBefore,
          quantityChange: movement.quantityChange,
          quantityAfter: movement.quantityAfter,
        }
      : null,
  });
}

function isSameInventoryOperation(previous, incoming) {
  return (
    inventoryOperationSignature(previous) ===
    inventoryOperationSignature(incoming)
  );
}

export async function applySyncedInventory(req, res, next) {
  const operation = req.body?.operation;
  const medicineInput = operation?.medicine;
  const movementInput = operation?.movement;
  const deletedAt = operation?.deletedAt ? new Date(operation.deletedAt) : null;
  if (
    !operation ||
    !uuidPattern.test(operation.operationId || "") ||
    !medicineInput ||
    !mongoose.isValidObjectId(medicineInput._id) ||
    (movementInput &&
      (!uuidPattern.test(movementInput.movementId || "") ||
        movementInput.operationId !== operation.operationId ||
        String(movementInput.medicineId) !== String(medicineInput._id) ||
        !Number.isInteger(movementInput.quantityBefore) ||
        !Number.isInteger(movementInput.quantityChange) ||
        !Number.isInteger(movementInput.quantityAfter) ||
        movementInput.quantityChange === 0 ||
        movementInput.quantityAfter !==
          movementInput.quantityBefore + movementInput.quantityChange ||
        movementInput.quantityBefore < 0 ||
        movementInput.quantityAfter < 0 ||
        !["purchase", "adjustment"].includes(movementInput.movementType) ||
        (movementInput.movementType === "purchase" &&
          movementInput.quantityChange < 0))) ||
    (operation?.deletedAt && Number.isNaN(deletedAt.getTime()))
  ) {
    return res.status(400).json({ message: "Invalid inventory sync operation" });
  }

  try {
    const previous = await SyncOperation.findOne({
      operationId: operation.operationId,
    }).lean();
    if (previous) {
      if (!isSameInventoryOperation(previous.payload, operation)) {
        return respondError(
          res,
          409,
          "IDEMPOTENCY_CONFLICT",
          "The inventory operation ID was reused with different data",
        );
      }
      return res.status(200).json({
        operationId: operation.operationId,
        accepted: true,
        catalogVersion: previous.result?.catalogVersion,
      });
    }

    const session = await mongoose.startSession();
    let conflict;
    let result;
    try {
      await session.withTransaction(async () => {
        const duplicate = await SyncOperation.findOne({
          operationId: operation.operationId,
        }).session(session);
        if (duplicate) {
          if (isSameInventoryOperation(duplicate.payload, operation)) {
            conflict = "ALREADY_APPLIED";
            result = duplicate.result;
          } else {
            conflict = "IDEMPOTENCY_CONFLICT";
          }
          return;
        }

        let medicine = await Medicine.findById(medicineInput._id).session(
          session,
        );
        const isNewMedicine = !medicine;
        if (medicine) {
          if (medicine.archivedAt && !deletedAt) {
            throw Object.assign(new Error("Medicine is archived in cloud inventory"), {
              syncCode: "MEDICINE_MISSING",
            });
          }
          if (!Number.isInteger(operation.baseCatalogVersion)) {
            throw Object.assign(new Error("Cloud medicine already exists"), {
              syncCode: "MEDICINE_CHANGED",
            });
          }
          const currentCatalogVersion = medicine.catalogVersion || 1;
          if (currentCatalogVersion !== operation.baseCatalogVersion) {
            throw Object.assign(new Error("Medicine changed in cloud inventory"), {
              syncCode: "MEDICINE_CHANGED",
            });
          }
          medicine.catalogVersion = currentCatalogVersion;
        } else if (operation.baseCatalogVersion !== undefined) {
          throw Object.assign(new Error("Medicine was removed from cloud inventory"), {
            syncCode: "MEDICINE_MISSING",
          });
        }

        const fields = Object.fromEntries(
          inventoryFields
            .filter((field) => medicineInput[field] !== undefined)
            .map((field) => [field, medicineInput[field]]),
        );
        if (medicine && movementInput) {
          if (medicine.quantity !== movementInput.quantityBefore) {
            throw Object.assign(new Error("Cloud stock changed before this adjustment"), {
              syncCode: "STOCK_CONFLICT",
            });
          }
        }

        if (medicine && deletedAt && !movementInput && medicine.quantity !== 0) {
          throw Object.assign(new Error("Medicine with stock cannot be archived"), {
            syncCode: "STOCK_CONFLICT",
          });
        }
        if (!medicine) {
          if (
            movementInput &&
            (movementInput.quantityBefore !== 0 ||
              movementInput.quantityChange < 0)
          ) {
            throw Object.assign(new Error("New medicine stock baseline is invalid"), {
              syncCode: "STOCK_CONFLICT",
            });
          }
          [medicine] = await Medicine.create(
            [
              {
                ...fields,
                _id: medicineInput._id,
                quantity: movementInput?.quantityChange || 0,
                archivedAt: deletedAt,
              },
            ],
            { session, ordered: true },
          );
        } else {
          if (movementInput) {
            const updated = await Medicine.findOneAndUpdate(
              {
                _id: medicine._id,
                quantity: movementInput.quantityBefore,
              },
              { $inc: { quantity: movementInput.quantityChange } },
              { returnDocument: "after", runValidators: true, session },
            );
            if (!updated) {
              throw Object.assign(new Error("Cloud stock changed during adjustment"), {
                syncCode: "STOCK_CONFLICT",
              });
            }
            medicine = updated;
          }
          Object.assign(medicine, fields);
          if (deletedAt) medicine.archivedAt = deletedAt;
        }

        if (!isNewMedicine) {
          medicine.catalogVersion = (medicine.catalogVersion || 1) + 1;
        }
        if (movementInput) {
          medicine.status =
            medicine.quantity === 0
              ? "Out of Stock"
              : medicine.quantity <= medicine.minStock
                ? "Low Stock"
                : "In Stock";
          await StockMovement.create(
            [
              {
                movementId: movementInput.movementId,
                operationId: operation.operationId,
                medicine: medicine._id,
                medicineId: medicine._id.toString(),
                movementType: movementInput.movementType,
                quantityChange: movementInput.quantityChange,
                quantityBefore: movementInput.quantityBefore,
                quantityAfter: movementInput.quantityAfter,
                performedBy: req.syncDevice.owner,
              },
            ],
            { session, ordered: true },
          );
        }
        await medicine.save({ session });

        await SyncOperation.create(
          [
            {
              operationId: operation.operationId,
              operationType: "inventory",
              payload: operation,
              result: { catalogVersion: medicine.catalogVersion },
              status: "synced",
              syncedAt: new Date(),
            },
          ],
          { session, ordered: true },
        );
        result = { catalogVersion: medicine.catalogVersion };
      });
    } finally {
      await session.endSession();
    }

    if (conflict === "IDEMPOTENCY_CONFLICT") {
      return respondError(
        res,
        409,
        conflict,
        "The inventory operation ID conflicts with existing data",
      );
    }
    return res.status(conflict === "ALREADY_APPLIED" ? 200 : 201).json({
      operationId: operation.operationId,
      accepted: true,
      catalogVersion: result?.catalogVersion,
    });
  } catch (error) {
    if (error.syncCode) return respondError(res, 409, error.syncCode, error.message);
    if (error.code === 11000) {
      return respondError(
        res,
        409,
        "IDEMPOTENCY_CONFLICT",
        "The inventory operation was already received",
      );
    }
    return next(error);
  }
}

function expenseOperationSignature(operation) {
  const expense = operation.expense || {};
  return JSON.stringify({
    operationId: operation.operationId,
    action: operation.action,
    expenseId: operation.expenseId,
    baseVersion: operation.baseVersion,
    expense: {
      title: expense.title,
      category: expense.category,
      amount: expense.amount,
      date: new Date(expense.date).toISOString(),
      paymentMethod: expense.paymentMethod || "",
      vendor: expense.vendor || "",
      note: expense.note || "",
    },
  });
}

function sameExpenseOperation(previous, incoming) {
  try {
    return (
      expenseOperationSignature(previous) ===
      expenseOperationSignature(incoming)
    );
  } catch {
    return false;
  }
}

export async function applySyncedExpense(req, res, next) {
  const operation = req.body?.operation;
  const expenseInput = operation?.expense;
  const expenseDate = new Date(expenseInput?.date);
  if (
    !operation ||
    !uuidPattern.test(operation.operationId || "") ||
    !mongoose.isValidObjectId(operation.expenseId) ||
    !Number.isInteger(operation.baseVersion) ||
    operation.baseVersion < 0 ||
    !["upsert", "delete"].includes(operation.action) ||
    !expenseInput ||
    String(expenseInput._id) !== String(operation.expenseId) ||
    typeof expenseInput.title !== "string" ||
    !expenseInput.title.trim() ||
    typeof expenseInput.category !== "string" ||
    !Number.isFinite(expenseInput.amount) ||
    expenseInput.amount < 0 ||
    !Number.isFinite(expenseDate.getTime()) ||
    (expenseInput.paymentMethod !== undefined &&
      !["Cash", "Bank Transfer", "Mobile Money", "Card"].includes(
        expenseInput.paymentMethod,
      )) ||
    (expenseInput.vendor !== undefined &&
      typeof expenseInput.vendor !== "string") ||
    (expenseInput.note !== undefined && typeof expenseInput.note !== "string")
  ) {
    return res.status(400).json({ message: "Invalid expense sync operation" });
  }

  try {
    const previous = await SyncOperation.findOne({
      operationId: operation.operationId,
    }).lean();
    if (previous) {
      if (!sameExpenseOperation(previous.payload, operation)) {
        return respondError(
          res,
          409,
          "IDEMPOTENCY_CONFLICT",
          "The expense operation ID was reused with different data",
        );
      }
      return res.status(200).json({
        operationId: operation.operationId,
        accepted: true,
        cloudVersion: previous.result?.cloudVersion,
      });
    }

    const session = await mongoose.startSession();
    let result;
    let versionConflict;
    let created = false;
    try {
      await session.withTransaction(async () => {
        const duplicate = await SyncOperation.findOne({
          operationId: operation.operationId,
        }).session(session);
        if (duplicate) {
          if (sameExpenseOperation(duplicate.payload, operation)) {
            result = duplicate.result;
          } else {
            versionConflict = { idempotencyConflict: true };
          }
          return;
        }

        let expense = await Expense.findById(operation.expenseId).session(
          session,
        );
        const currentVersion = expense?.cloudVersion || 0;
        if (currentVersion !== operation.baseVersion) {
          versionConflict = { currentVersion };
          return;
        }

        if (!expense) {
          created = true;
          expense = new Expense({
            _id: operation.expenseId,
            createdBy: req.syncDevice.owner,
            cloudVersion: 0,
          });
        }
        expense.title = expenseInput.title.trim();
        expense.category = expenseInput.category;
        expense.amount = expenseInput.amount;
        expense.date = expenseDate;
        expense.paymentMethod = expenseInput.paymentMethod;
        expense.vendor = expenseInput.vendor || "";
        expense.note = expenseInput.note || "";
        expense.deletedAt =
          operation.action === "delete" ? new Date() : null;
        expense.cloudVersion = currentVersion + 1;
        await expense.save({ session });

        result = { cloudVersion: expense.cloudVersion };
        await SyncOperation.create(
          [
            {
              operationId: operation.operationId,
              operationType: "expense",
              payload: operation,
              result,
              status: "synced",
              syncedAt: new Date(),
            },
          ],
          { session, ordered: true },
        );
      });
    } finally {
      await session.endSession();
    }

    if (versionConflict?.idempotencyConflict) {
      return respondError(
        res,
        409,
        "IDEMPOTENCY_CONFLICT",
        "The expense operation ID conflicts with existing data",
      );
    }
    if (versionConflict) {
      return res.status(409).json({
        code: "EXPENSE_CONFLICT",
        message: "This expense changed in the cloud after the desktop last synced",
        currentVersion: versionConflict.currentVersion,
      });
    }
    return res.status(created ? 201 : 200).json({
      operationId: operation.operationId,
      accepted: true,
      cloudVersion: result?.cloudVersion,
    });
  } catch (error) {
    if (error.code === 11000) {
      const duplicate = await SyncOperation.findOne({
        operationId: operation.operationId,
      }).lean();
      if (duplicate && sameExpenseOperation(duplicate.payload, operation)) {
        return res.status(200).json({
          operationId: operation.operationId,
          accepted: true,
          cloudVersion: duplicate.result?.cloudVersion,
        });
      }
      return respondError(
        res,
        409,
        "IDEMPOTENCY_CONFLICT",
        "The expense operation was already received",
      );
    }
    if (error instanceof mongoose.Error.ValidationError) {
      return respondError(res, 400, "INVALID_EXPENSE", error.message);
    }
    return next(error);
  }
}
