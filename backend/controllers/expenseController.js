import mongoose from "mongoose";
import Expense from "../models/Expense.js";

const categories = [
  "Rent",
  "Salaries",
  "Electricity",
  "Transport",
  "Supplies",
  "Other",
  "cashier tip",
  "Water",
  "Internet",
  "Maintenance",
];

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
    description,
    title: legacyTitle,
    category,
    amount,
    date,
  } = req.body ?? {};
  const expenseDescription = description ?? legacyTitle;

  if (typeof expenseDescription !== "string" || !expenseDescription.trim()) {
    return res.status(400).json({ message: "Expense description is required" });
  }
  if (!categories.includes(category)) {
    return res.status(400).json({ message: "Invalid expense category" });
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
      title: expenseDescription.trim(),
      category,
      amount: parsedAmount,
      date: parsedDate,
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
    description,
    title: legacyTitle,
    category,
    amount,
    date,
  } = req.body ?? {};
  const expenseDescription = description ?? legacyTitle;

  if (typeof expenseDescription !== "string" || !expenseDescription.trim()) {
    return res.status(400).json({ message: "Expense description is required" });
  }
  if (!categories.includes(category)) {
    return res.status(400).json({ message: "Invalid expense category" });
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
    return res.status(400).json({ message: "Invalid expense amount" });
  }
  const parsedDate = date ? new Date(date) : undefined;
  if (parsedDate && Number.isNaN(parsedDate.getTime())) {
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

    expense.title = expenseDescription.trim();
    expense.category = category;
    expense.amount = parsedAmount;
    if (parsedDate) {
      expense.date = parsedDate;
    }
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
