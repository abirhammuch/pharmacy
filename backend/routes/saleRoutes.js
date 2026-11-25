import { Router } from "express";
import authenticate from "../middleware/authenticate.js";
import { createSale, getSales } from "../controllers/saleController.js";

const saleRoutes = Router();

saleRoutes.use(authenticate);
saleRoutes.get("/", getSales);
saleRoutes.post("/", createSale);

export default saleRoutes;
