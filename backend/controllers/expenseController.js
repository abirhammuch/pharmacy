import mongoose from "mongoose";
import Expense from "../models/Expense.js";

const categories = [
  "Electricity",
  "Water",
  "Rent",
  "Internet",
  "Supplies",
  "Transport",
  "Maintenance",
  "Other",
];
const paymentMethods = ["Cash", "Bank Transfer", "Mobile Money", "Card"];

export async function getExpenses(req, res, next) {
  try {
    const filter =
      req.auth?.role === "seller" ? { createdBy: req.auth.sub } : {};
    const expenses = await Expense.find(filter)
      .populate("createdBy", "name email role")
      .sort({ date: -1, createdAt: -1 });
    return res.json(expenses);
  } catch (error) {
    return next(error);
  }
}

export async function createExpense(req, res, next) {
  const {
    title,
    category,
    amount,
    date,
    paymentMethod,
    vendor,
    note,
  } = req.body ?? {};

  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({ message: "Expense title is required" });
  }
  if (!categories.includes(category)) {
    return res.status(400).json({ message: "Invalid expense category" });
  }
  if (!paymentMethods.includes(paymentMethod)) {
    return res.status(400).json({ message: "Invalid payment method" });
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
    return res.status(400).json({ message: "Invalid expense amount" });
  }

  const parsedDate = date ? new Date(date) : new Date();
  if (Number.isNaN(parsedDate.getTime())) {
    return res.status(400).json({ message: "Invalid expense date" });
  }

  try {
    const expense = await Expense.create({
      title: title.trim(),
      category,
      amount: parsedAmount,
      date: parsedDate,
      paymentMethod,
      vendor: typeof vendor === "string" ? vendor.trim() : "",
      note: typeof note === "string" ? note.trim() : "",
      createdBy: req.auth.sub,
    });
    return res.status(201).json(expense);
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
}

export async function updateExpense(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid expense ID" });
  }

  const {
    title,
    category,
    amount,
    date,
    paymentMethod,
    vendor,
    note,
  } = req.body ?? {};

  if (typeof title !== "string" || !title.trim()) {
    return res.status(400).json({ message: "Expense title is required" });
  }
  if (!categories.includes(category)) {
    return res.status(400).json({ message: "Invalid expense category" });
  }
  if (!paymentMethods.includes(paymentMethod)) {
    return res.status(400).json({ message: "Invalid payment method" });
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
    return res.status(400).json({ message: "Invalid expense amount" });
  }
  const parsedDate = date ? new Date(date) : null;
  if (!parsedDate || Number.isNaN(parsedDate.getTime())) {
    return res.status(400).json({ message: "Invalid expense date" });
  }

  try {
    const filter = {
      _id: req.params.id,
      ...(req.auth?.role === "seller" ? { createdBy: req.auth.sub } : {}),
    };
    const expense = await Expense.findOne(filter);
    if (!expense) {
      return res.status(404).json({ message: "Expense not found" });
    }

    expense.title = title.trim();
    expense.category = category;
    expense.amount = parsedAmount;
    expense.date = parsedDate;
    expense.paymentMethod = paymentMethod;
    expense.vendor = typeof vendor === "string" ? vendor.trim() : "";
    expense.note = typeof note === "string" ? note.trim() : "";
    await expense.save();
    return res.json(expense);
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  }
}

export async function deleteExpense(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid expense ID" });
  }

  try {
    const filter = {
      _id: req.params.id,
      ...(req.auth?.role === "seller" ? { createdBy: req.auth.sub } : {}),
    };
    const expense = await Expense.findOneAndDelete(filter);
    if (!expense) {
      return res.status(404).json({ message: "Expense not found" });
    }
    return res.json({ message: "Expense deleted successfully" });
  } catch (error) {
    return next(error);
  }
}
