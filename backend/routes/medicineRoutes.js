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

medicineRoutes.use(authenticate);
medicineRoutes.get("/", getMedicines);
medicineRoutes.get("/:id", getMedicineById);
medicineRoutes.post("/", createMedicine);
medicineRoutes.put("/:id", updateMedicine);
medicineRoutes.patch("/:id", updateMedicine);
medicineRoutes.delete("/:id", deleteMedicine);

export default medicineRoutes;
