import mongoose from "mongoose";
import Medicine from "../models/Medicine.js";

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

function handleMedicineError(error, res, next) {
  if (error instanceof mongoose.Error.ValidationError || error instanceof mongoose.Error.CastError) {
    return res.status(400).json({ message: error.message });
  }
  return next(error);
}

export async function getMedicines(req, res, next) {
  try {
    const query = Medicine.find().sort({ updatedAt: -1 });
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
    const query = Medicine.findById(req.params.id);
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
    const medicine = await Medicine.create(medicineInput);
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

  try {
    const medicine = await Medicine.findById(req.params.id);
    if (!medicine) {
      return res.status(404).json({ message: "Medicine not found" });
    }

    Object.assign(medicine, medicineInput);
    await medicine.save();
    return res.json(medicine);
  } catch (error) {
    return handleMedicineError(error, res, next);
  }
}

export async function deleteMedicine(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid medicine ID" });
  }

  try {
    const medicine = await Medicine.findByIdAndDelete(req.params.id);
    if (!medicine) {
      return res.status(404).json({ message: "Medicine not found" });
    }
    return res.json({ message: "Medicine deleted successfully" });
  } catch (error) {
    return next(error);
  }
}
