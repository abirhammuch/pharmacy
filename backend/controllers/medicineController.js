import mongoose from "mongoose";
import crypto from "crypto";
import Medicine from "../models/Medicine.js";
import StockMovement from "../models/StockMovement.js";
import SyncOperation from "../models/SyncOperation.js";

const editableFields = [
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
  "quantity",
  "unit",
  "minStock",
  "manufactureDate",
  "expiryDate",
  "supplier",
];
const sellerSaleFields =
  "name genericName brandName batchNumber quantity sellingPrice strength unit";

function getMedicineInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return null;
  }

  return Object.fromEntries(
    editableFields
      .filter((field) => Object.hasOwn(body, field))
      .map((field) => [field, body[field]]),
  );
}

function getSyncMedicine(medicine) {
  const cloudMedicineId =
    medicine.cloudMedicineId || medicine._id.toString();
  return {
    ...medicine.toObject(),
    _id: cloudMedicineId,
    localMedicineId: medicine._id.toString(),
  };
}

function getSyncMovement(movement, cloudMedicineId) {
  if (!movement) return null;
  return {
    ...movement.toObject(),
    medicine: cloudMedicineId,
    medicineId: cloudMedicineId,
  };
}

function handleMedicineError(error, res, next) {
  if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
    return res.status(400).json({ message: error.message });
  }
  return next(error);
}

export async function getMedicines(req, res, next) {
  try {
    const query = Medicine.find({ archivedAt: null }).sort({ updatedAt: -1 });
    if (req.auth?.role === "seller") {
      query.select(sellerSaleFields);
    }
    const medicines = await query;
    return res.json(medicines);
  } catch (error) {
    return next(error);
  }
}

export async function getMedicineById(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid medicine ID" });
  }

  try {
    const query = Medicine.findOne({ _id: req.params.id, archivedAt: null });
    if (req.auth?.role === "seller") {
      query.select(sellerSaleFields);
    }
    const medicine = await query;
    if (!medicine) {
      return res.status(404).json({ message: "Medicine not found" });
    }
    return res.json(medicine);
  } catch (error) {
    return next(error);
  }
}

export async function createMedicine(req, res, next) {
  const medicineInput = getMedicineInput(req.body);
  if (!medicineInput || Object.keys(medicineInput).length === 0) {
    return res.status(400).json({ message: "Provide medicine details in the request body" });
  }

  try {
    const session = await mongoose.startSession();
    let medicine;
    try {
      await session.withTransaction(async () => {
        [medicine] = await Medicine.create([medicineInput], {
          session,
          ordered: true,
        });
        const operationId = crypto.randomUUID();
        let movement = null;
        if (medicine.quantity > 0) {
          [movement] = await StockMovement.create(
            [
              {
                movementId: crypto.randomUUID(),
                operationId,
                medicine: medicine._id,
                medicineId: medicine._id.toString(),
                movementType: "purchase",
                quantityChange: medicine.quantity,
                quantityBefore: 0,
                quantityAfter: medicine.quantity,
                unitCost: Number(medicine.purchasePrice),
                performedBy: req.auth.sub,
              },
            ],
            { session, ordered: true },
          );
        }
        if (req.app.locals.syncMode === "desktop") {
          await SyncOperation.create(
            [
              {
                operationId,
                operationType: "inventory",
                payload: {
                  medicine: getSyncMedicine(medicine),
                  movement: getSyncMovement(
                    movement,
                    medicine.cloudMedicineId || medicine._id.toString(),
                  ),
                },
              },
            ],
            { session, ordered: true },
          );
        }
      });
    } finally {
      await session.endSession();
    }
    return res.status(201).json(medicine);
  } catch (error) {
    return handleMedicineError(error, res, next);
  }
}

export async function updateMedicine(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid medicine ID" });
  }

  const medicineInput = getMedicineInput(req.body);
  if (!medicineInput || Object.keys(medicineInput).length === 0) {
    return res.status(400).json({ message: "Provide at least one medicine field to update" });
  }

  const session = await mongoose.startSession();
  try {
    let medicine;
    await session.withTransaction(async () => {
      medicine = await Medicine.findOne({
        _id: req.params.id,
        archivedAt: null,
      }).session(session);
      if (!medicine) return;
      const quantityBefore = medicine.quantity;
      const baseCatalogVersion =
        medicine.cloudCatalogVersion ?? medicine.catalogVersion;
      Object.assign(medicine, medicineInput);
      medicine.catalogVersion = (medicine.catalogVersion || 1) + 1;
      await medicine.save({ session });
      let movement = null;
      if (medicine.quantity !== quantityBefore) {
        [movement] = await StockMovement.create(
          [
            {
              movementId: crypto.randomUUID(),
              operationId: crypto.randomUUID(),
              medicine: medicine._id,
              medicineId: medicine._id.toString(),
              movementType: "adjustment",
              quantityChange: medicine.quantity - quantityBefore,
              quantityBefore,
              quantityAfter: medicine.quantity,
              unitCost:
                medicine.quantity > quantityBefore
                  ? Number(medicine.purchasePrice)
                  : 0,
              performedBy: req.auth.sub,
            },
          ],
          { session, ordered: true },
        );
      }
      if (req.app.locals.syncMode === "desktop") {
        await SyncOperation.create(
          [
            {
              operationId: movement?.operationId || crypto.randomUUID(),
              operationType: "inventory",
              payload: {
                baseCatalogVersion,
                medicine: getSyncMedicine(medicine),
                movement: getSyncMovement(
                  movement,
                  medicine.cloudMedicineId || medicine._id.toString(),
                ),
              },
            },
          ],
          { session, ordered: true },
        );
      }
    });
    if (!medicine) {
      return res.status(404).json({ message: "Medicine not found" });
    }
    return res.json(medicine);
  } catch (error) {
    return handleMedicineError(error, res, next);
  } finally {
    await session.endSession();
  }
}

export async function deleteMedicine(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid medicine ID" });
  }

  const session = await mongoose.startSession();
  try {
    let medicine;
    await session.withTransaction(async () => {
      medicine = await Medicine.findOne({
        _id: req.params.id,
        archivedAt: null,
      }).session(session);
      if (!medicine) return;
      const baseCatalogVersion =
        medicine.cloudCatalogVersion ?? medicine.catalogVersion;
      const quantityBefore = medicine.quantity;
      let movement = null;
      if (medicine.quantity > 0) {
        [movement] = await StockMovement.create(
          [
            {
              movementId: crypto.randomUUID(),
              operationId: crypto.randomUUID(),
              medicine: medicine._id,
              medicineId: medicine._id.toString(),
              movementType: "adjustment",
              quantityChange: -medicine.quantity,
              quantityBefore: medicine.quantity,
              quantityAfter: 0,
              performedBy: req.auth.sub,
            },
          ],
          { session, ordered: true },
        );
      }
      medicine.quantity = 0;
      medicine.archivedAt = new Date();
      medicine.catalogVersion = (medicine.catalogVersion || 1) + 1;
      await medicine.save({ session });
      if (req.app.locals.syncMode === "desktop") {
        await SyncOperation.create(
          [
            {
              operationId: movement?.operationId || crypto.randomUUID(),
              operationType: "inventory",
              payload: {
                baseCatalogVersion,
                deletedAt: medicine.archivedAt,
                medicine: getSyncMedicine(medicine),
                movement: getSyncMovement(
                  movement,
                  medicine.cloudMedicineId || medicine._id.toString(),
                ),
              },
            },
          ],
          { session },
        );
      }
    });
    if (!medicine) {
      return res.status(404).json({ message: "Medicine not found" });
    }
    return res.json({ message: "Medicine deleted successfully" });
  } catch (error) {
    return next(error);
  } finally {
    await session.endSession();
  }
}
