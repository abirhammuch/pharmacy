import crypto from "crypto";
import mongoose from "mongoose";
import Medicine from "../models/Medicine.js";
import Sale from "../models/Sale.js";
import StockMovement from "../models/StockMovement.js";
import SyncOperation from "../models/SyncOperation.js";
import User from "../models/User.js";

function isOwnedBySeller(sale, req) {
  return (
    req.auth?.role !== "seller" ||
    String(sale.soldBy) === String(req.auth.sub)
  );
}

export async function getSales(req, res, next) {
  try {
    const filter =
      req.auth?.role === "seller" ? { soldBy: req.auth.sub } : {};
    const salesQuery = Sale.find(filter)
      .populate("soldBy", "name email role")
      .sort({ date: -1 });
    if (req.query.all !== "true") {
      salesQuery.limit(100);
    }
    const sales = await salesQuery;
    return res.json(sales);
  } catch (error) {
    return next(error);
  }
}

export async function createSale(req, res, next) {
  const body = req.body ?? {};
  const { customer, paymentMethod, items } = body;
  const idempotencyKey = req.get("Idempotency-Key");

  if (!Array.isArray(items) || items.length === 0) {
    return res
      .status(400)
      .json({ message: "Add at least one medicine to the sale" });
  }
  if (
    typeof idempotencyKey !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      idempotencyKey,
    )
  ) {
    return res.status(400).json({ message: "A valid idempotency key is required" });
  }
  if (
    !["Telebirr", "Cash", "Credit", "Mobile Banking"].includes(paymentMethod)
  ) {
    return res.status(400).json({ message: "Invalid payment method" });
  }

  const medicineIds = new Set();
  for (const item of items) {
    if (!item || !mongoose.isValidObjectId(item.medicineId)) {
      return res.status(400).json({ message: "Invalid medicine ID" });
    }
    const medicineId = String(item.medicineId);
    if (medicineIds.has(medicineId)) {
      return res
        .status(400)
        .json({ message: "A medicine can only appear once in a sale" });
    }
    medicineIds.add(medicineId);
  }

  try {
    const existing = await Sale.findOne({ idempotencyKey });
    if (existing) {
      return isOwnedBySeller(existing, req)
        ? res.status(200).json(existing)
        : res.status(403).json({ message: "Sale access denied" });
    }

    const saleId = `SL-${crypto.randomUUID().toUpperCase()}`;
    const session = await mongoose.startSession();
    let sale;
    let created = false;
    try {
      await session.withTransaction(async () => {
        const duplicate = await Sale.findOne({ idempotencyKey }).session(
          session,
        );
        if (duplicate) {
          sale = duplicate;
          return;
        }

        const operator = await User.findById(req.auth.sub)
          .select("email")
          .session(session);
        if (!operator) {
          throw Object.assign(new Error("User account no longer exists"), {
            statusCode: 401,
          });
        }

        const saleItems = [];
        const medicineStates = new Map();
        for (const item of items) {
          const medicineId = String(item.medicineId);

          const quantity = Number(item.quantity);
          if (!Number.isInteger(quantity) || quantity < 1) {
            throw Object.assign(new Error("Invalid sale quantity"), {
              statusCode: 400,
            });
          }

          const medicine = await Medicine.findOne({
            _id: item.medicineId,
            archivedAt: null,
          }).session(session);
          if (!medicine) {
            throw Object.assign(new Error("Medicine not found"), {
              statusCode: 400,
            });
          }
          if (medicine.quantity < quantity) {
            throw Object.assign(
              new Error(
                `Not enough stock for ${medicine.name}. Available: ${medicine.quantity}`,
              ),
              { statusCode: 409 },
            );
          }

          const enteredPrice =
            Object.hasOwn(item, "sellingPrice")
              ? Number(item.sellingPrice)
              : Number(medicine.sellingPrice);
          if (!Number.isFinite(enteredPrice) || enteredPrice < 0) {
            throw Object.assign(
              new Error("Medicine has an invalid selling price"),
              { statusCode: 409 },
            );
          }
          const price = enteredPrice;
          saleItems.push({
            medicine: medicine._id,
            medicineId: medicine._id.toString(),
            cloudMedicineId:
              medicine.cloudMedicineId || medicine._id.toString(),
            name: medicine.name,
            quantity,
            price,
            subtotal: quantity * price,
            purchaseCostAtSale: Number(medicine.purchasePrice),
          });
          medicineStates.set(medicineId, {
            quantityAfter: medicine.quantity - quantity,
            minStock: medicine.minStock,
          });
        }

        const total = saleItems.reduce((sum, item) => sum + item.subtotal, 0);
        if (!Number.isFinite(total)) {
          throw Object.assign(new Error("Invalid sale total"), {
            statusCode: 400,
          });
        }
        const amountReceived = paymentMethod === "Credit" ? 0 : total;
        const balanceDue = total - amountReceived;
        const movements = [];

        for (const saleItem of saleItems) {
          const medicineState = medicineStates.get(
            saleItem.medicine.toString(),
          );
          const status =
            medicineState.quantityAfter === 0
              ? "Out of Stock"
              : medicineState.quantityAfter <= medicineState.minStock
                ? "Low Stock"
                : "In Stock";
          const updatedMedicine = await Medicine.findOneAndUpdate(
            {
              _id: saleItem.medicine,
              archivedAt: null,
              quantity: { $gte: saleItem.quantity },
            },
            {
              $inc: { quantity: -saleItem.quantity },
              $set: { status },
            },
            { returnDocument: "after", runValidators: true, session },
          );
          if (!updatedMedicine) {
            throw Object.assign(
              new Error(`Not enough stock for ${saleItem.name}`),
              { statusCode: 409 },
            );
          }

          movements.push({
            movementId: crypto.randomUUID(),
            operationId: idempotencyKey,
            medicine: updatedMedicine._id,
            medicineId: updatedMedicine._id.toString(),
            movementType: "sale",
            quantityChange: -saleItem.quantity,
            quantityBefore: updatedMedicine.quantity + saleItem.quantity,
            quantityAfter: updatedMedicine.quantity,
            saleId,
            performedBy: req.auth.sub,
          });
        }

        [sale] = await Sale.create(
          [
            {
              idempotencyKey,
              saleId,
              soldBy: req.auth.sub,
              soldByEmail: operator.email,
              customer:
                typeof customer === "string" && customer.trim()
                  ? customer.trim()
                  : "Walk-in customer",
              paymentMethod,
              amountReceived,
              balanceDue,
              items: saleItems,
              total,
            },
          ],
          { session, ordered: true },
        );
        await StockMovement.create(movements, { session, ordered: true });

        if (req.app.locals.syncMode === "desktop") {
          const syncSale = sale.toObject();
          syncSale.items = syncSale.items.map((item) => ({
            ...item,
            medicineId: item.cloudMedicineId || item.medicineId,
          }));
          await SyncOperation.create(
            [
              {
                operationId: idempotencyKey,
                operationType: "sale",
                payload: { sale: syncSale },
              },
            ],
            { session, ordered: true },
          );
        }
        created = true;
      });
    } finally {
      await session.endSession();
    }

    if (!sale) {
      return res.status(500).json({ message: "Sale transaction did not complete" });
    }
    if (!isOwnedBySeller(sale, req)) {
      return res.status(403).json({ message: "Sale access denied" });
    }
    return res.status(created ? 201 : 200).json(sale);
  } catch (error) {
    if (error.code === 11000) {
      const duplicate = await Sale.findOne({ idempotencyKey });
      if (duplicate) {
        return isOwnedBySeller(duplicate, req)
          ? res.status(200).json(duplicate)
          : res.status(403).json({ message: "Sale access denied" });
      }
    }
    if (error.statusCode) {
      return res.status(error.statusCode).json({ message: error.message });
    }
    return next(error);
  }
}
