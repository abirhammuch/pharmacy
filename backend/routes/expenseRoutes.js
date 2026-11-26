import { Router } from "express";
import authenticate from "../middleware/authenticate.js";
import {
  createExpense,
  deleteExpense,
  getExpenses,
  updateExpense,
} from "../controllers/expenseController.js";

const expenseRoutes = Router();

expenseRoutes.use(authenticate);
expenseRoutes.get("/", getExpenses);
expenseRoutes.post("/", createExpense);
expenseRoutes.put("/:id", updateExpense);
expenseRoutes.delete("/:id", deleteExpense);

export default expenseRoutes;
