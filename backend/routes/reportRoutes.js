import { Router } from "express";
import authenticate from "../middleware/authenticate.js";
import { getReportSummary } from "../controllers/reportController.js";

const reportRoutes = Router();

reportRoutes.use(authenticate);
reportRoutes.get("/summary", getReportSummary);

export default reportRoutes;
