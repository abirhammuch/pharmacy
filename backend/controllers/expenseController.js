import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import Expense from "../models/Expense.js";
import SyncOperation from "../models/SyncOperation.js";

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

function getExpenseSyncData(expense) {
  return {
    _id: expense._id.toString(),
    title: expense.title,
    category: expense.category,
    amount: expense.amount,
    date: expense.date,
    paymentMethod: expense.paymentMethod,
    vendor: expense.vendor,
    note: expense.note,
  };
}

async function queueDesktopExpenseOperation(
  session,
  expense,
  action,
  baseVersion,
) {
  await SyncOperation.create(
    [
      {
        operationId: randomUUID(),
        operationType: "expense",
        payload: {
          action,
          expenseId: expense._id.toString(),
          baseVersion,
          expense: getExpenseSyncData(expense),
        },
      },
    ],
    { session, ordered: true },
  );
}

export async function getExpenses(req, res, next) {
  try {
    const filter =
      req.auth?.role === "seller"
        ? { createdBy: req.auth.sub, deletedAt: null }
        : { deletedAt: null };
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
    let expense;
    if (req.app.locals.syncMode === "desktop") {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          [expense] = await Expense.create(
            [
              {
                title: expenseDescription.trim(),
                category,
                amount: parsedAmount,
                date: parsedDate,
                createdBy: req.auth.sub,
                cloudVersion: 0,
              },
            ],
            { session, ordered: true },
          );
          await queueDesktopExpenseOperation(session, expense, "upsert", 0);
        });
      } finally {
        await session.endSession();
      }
    } else {
      expense = await Expense.create({
        title: expenseDescription.trim(),
        category,
        amount: parsedAmount,
        date: parsedDate,
        createdBy: req.auth.sub,
        cloudVersion: 1,
      });
    }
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

  const filter = {
    _id: req.params.id,
    deletedAt: null,
    ...(req.auth?.role === "seller" ? { createdBy: req.auth.sub } : {}),
  };
  const session =
    req.app.locals.syncMode === "desktop" ? await mongoose.startSession() : null;
  try {
    let expense;
    if (session) {
      await session.withTransaction(async () => {
        expense = await Expense.findOne(filter).session(session);
        if (!expense) return;
        const baseVersion = expense.cloudVersion || 0;
        expense.title = expenseDescription.trim();
        expense.category = category;
        expense.amount = parsedAmount;
        if (parsedDate) expense.date = parsedDate;
        await expense.save({ session });
        await queueDesktopExpenseOperation(
          session,
          expense,
          "upsert",
          baseVersion,
        );
      });
    } else {
      expense = await Expense.findOne(filter);
      if (!expense) {
        return res.status(404).json({ message: "Expense not found" });
      }
      expense.title = expenseDescription.trim();
      expense.category = category;
      expense.amount = parsedAmount;
      if (parsedDate) expense.date = parsedDate;
      expense.cloudVersion = (expense.cloudVersion || 0) + 1;
      await expense.save();
    }
    if (!expense) {
      return res.status(404).json({ message: "Expense not found" });
    }
    return res.json(expense);
  } catch (error) {
    if (error instanceof mongoose.Error.ValidationError) {
      return res.status(400).json({ message: error.message });
    }
    return next(error);
  } finally {
    await session?.endSession();
  }
}

export async function deleteExpense(req, res, next) {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid expense ID" });
  }

  const session =
    req.app.locals.syncMode === "desktop" ? await mongoose.startSession() : null;
  try {
    const filter = {
      _id: req.params.id,
      deletedAt: null,
      ...(req.auth?.role === "seller" ? { createdBy: req.auth.sub } : {}),
    };
    let expense;
    if (session) {
      await session.withTransaction(async () => {
        expense = await Expense.findOne(filter).session(session);
        if (!expense) return;
        const baseVersion = expense.cloudVersion || 0;
        expense.deletedAt = new Date();
        await expense.save({ session });
        await queueDesktopExpenseOperation(
          session,
          expense,
          "delete",
          baseVersion,
        );
      });
    } else {
      expense = await Expense.findOne(filter);
      if (expense) {
        expense.deletedAt = new Date();
        expense.cloudVersion = (expense.cloudVersion || 0) + 1;
        await expense.save();
      }
    }
    if (!expense) {
      return res.status(404).json({ message: "Expense not found" });
    }
    return res.json({ message: "Expense deleted successfully" });
  } catch (error) {
    return next(error);
  } finally {
    await session?.endSession();
  }
}
