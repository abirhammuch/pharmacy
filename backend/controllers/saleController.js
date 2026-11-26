import crypto from "crypto";
import mongoose from "mongoose";
import Medicine from "../models/Medicine.js";
import Sale from "../models/Sale.js";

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

  if (!Array.isArray(items) || items.length === 0) {
    return res
      .status(400)
      .json({ message: "Add at least one medicine to the sale" });
  }

  if (
    !["Telebirr", "Cash", "Credit", "Mobile Banking"].includes(paymentMethod)
  ) {
    return res.status(400).json({ message: "Invalid payment method" });
  }

  try {
    const validatedItems = [];

    for (const item of items) {
      if (!mongoose.isValidObjectId(item.medicineId)) {
        return res.status(400).json({ message: "Invalid medicine ID" });
      }

      const quantity = Number(item.quantity);
      if (!Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({ message: "Invalid sale quantity" });
      }

      const medicine = await Medicine.findById(item.medicineId);
      if (!medicine) {
        return res.status(400).json({ message: "Medicine not found" });
      }
      if (medicine.quantity < quantity) {
        return res.status(400).json({
          message: `Not enough stock for ${medicine.name}. Available: ${medicine.quantity}`,
        });
      }

      const unitPrice =
        item.unitPrice === undefined
          ? Number(medicine.sellingPrice)
          : Number(item.unitPrice);
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        return res.status(400).json({ message: "Invalid sale unit price" });
      }

      validatedItems.push({ medicine, quantity, unitPrice });
    }

    const total = validatedItems.reduce(
      (sum, { quantity, unitPrice }) => sum + quantity * unitPrice,
      0,
    );
    if (!Number.isFinite(total)) {
      return res.status(400).json({ message: "Invalid sale total" });
    }

    const amountReceived =
      body.amountReceived === undefined
        ? total
        : Number(body.amountReceived);
    if (
      body.amountReceived === null ||
      body.amountReceived === "" ||
      !Number.isFinite(amountReceived) ||
      amountReceived < 0
    ) {
      return res.status(400).json({ message: "Invalid amount paid" });
    }
    if (paymentMethod === "Credit" && amountReceived > total) {
      return res.status(400).json({
        message: "Amount paid for a credit sale cannot exceed the sale total",
      });
    }
    if (paymentMethod !== "Credit" && amountReceived < total) {
      return res
        .status(400)
        .json({ message: "Amount paid must cover the sale total" });
    }
    const balanceDue = Math.max(0, total - amountReceived);

    const saleItems = [];

    for (const { medicine, quantity, unitPrice } of validatedItems) {
      medicine.quantity -= quantity;
      medicine.status =
        medicine.quantity === 0
          ? "Out of Stock"
          : medicine.quantity <= medicine.minStock
            ? "Low Stock"
            : "In Stock";
      await medicine.save();

      saleItems.push({
        medicine: medicine._id,
        medicineId: medicine._id.toString(),
        name: medicine.name,
        quantity,
        price: unitPrice,
        subtotal: quantity * unitPrice,
      });
    }

    const sale = await Sale.create({
      saleId: `SL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      soldBy: req.auth?.sub,
      customer:
        typeof customer === "string" && customer.trim()
          ? customer.trim()
          : "Walk-in customer",
      paymentMethod,
      amountReceived,
      balanceDue,
      items: saleItems,
      total,
    });

    return res.status(201).json(sale);
  } catch (error) {
    return next(error);
  }
}
