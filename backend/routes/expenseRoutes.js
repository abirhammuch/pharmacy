import { Router } from "express";
import authenticate from "../middleware/authenticate.js";
import {
  createExpense,
  deleteExpense,
  getExpenses,
  updateExpense,
} from "../controllers/expenseController.js";

const expenseRoutes = Router();

function requireAdmin(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  return next();
}

expenseRoutes.use(authenticate);
expenseRoutes.get("/", requireAdmin, getExpenses);
expenseRoutes.post("/", requireAdmin, createExpense);
expenseRoutes.put("/:id", requireAdmin, updateExpense);
expenseRoutes.delete("/:id", requireAdmin, deleteExpense);

export default expenseRoutes;
