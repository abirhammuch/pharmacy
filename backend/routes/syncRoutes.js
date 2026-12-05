import { Router } from "express";
import authenticate from "../middleware/authenticate.js";
import authenticateSyncDevice from "../middleware/authenticateSyncDevice.js";
import {
  applySyncedSale,
  applySyncedInventory,
  applySyncedExpense,
  getLocalSyncStatus,
  getSyncCatalog,
  getSyncChanges,
  getSyncSales,
  registerSyncDevice,
  retryLocalSyncOperation,
  revokeSyncDevice,
} from "../controllers/syncController.js";

const syncRoutes = Router();

syncRoutes.post("/devices/register", authenticate, registerSyncDevice);
syncRoutes.post("/devices/revoke", authenticateSyncDevice, revokeSyncDevice);
syncRoutes.get("/catalog", authenticateSyncDevice, getSyncCatalog);
syncRoutes.get("/changes", authenticateSyncDevice, getSyncChanges);
syncRoutes.get("/sales", authenticateSyncDevice, getSyncSales);
syncRoutes.post("/sales", authenticateSyncDevice, applySyncedSale);
syncRoutes.post("/inventory", authenticateSyncDevice, applySyncedInventory);
syncRoutes.post("/expenses", authenticateSyncDevice, applySyncedExpense);
syncRoutes.get("/local/status", authenticate, getLocalSyncStatus);
syncRoutes.post(
  "/local/conflicts/:operationId/retry",
  authenticate,
  retryLocalSyncOperation,
);

export default syncRoutes;
