import { Router } from "express";
import {
  createMedicine,
  deleteMedicine,
  getMedicineById,
  getMedicines,
  updateMedicine,
} from "../controllers/medicineController.js";
import authenticate from "../middleware/authenticate.js";

const medicineRoutes = Router();

function requireAdmin(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  return next();
}

medicineRoutes.use(authenticate);
medicineRoutes.get("/", getMedicines);
medicineRoutes.get("/:id", getMedicineById);
medicineRoutes.post("/", requireAdmin, createMedicine);
medicineRoutes.put("/:id", requireAdmin, updateMedicine);
medicineRoutes.patch("/:id", requireAdmin, updateMedicine);
medicineRoutes.delete("/:id", requireAdmin, deleteMedicine);

export default medicineRoutes;
