import { Router } from "express";
import authenticate from "../middleware/authenticate.js";
import authenticateSyncDevice from "../middleware/authenticateSyncDevice.js";
import {
  applySyncedSale,
  applySyncedInventory,
  getLocalSyncStatus,
  getSyncCatalog,
  getSyncChanges,
  registerSyncDevice,
  retryLocalSyncOperation,
  revokeSyncDevice,
} from "../controllers/syncController.js";

const syncRoutes = Router();

syncRoutes.post("/devices/register", authenticate, registerSyncDevice);
syncRoutes.post("/devices/revoke", authenticateSyncDevice, revokeSyncDevice);
syncRoutes.get("/catalog", authenticateSyncDevice, getSyncCatalog);
syncRoutes.get("/changes", authenticateSyncDevice, getSyncChanges);
syncRoutes.post("/sales", authenticateSyncDevice, applySyncedSale);
syncRoutes.post("/inventory", authenticateSyncDevice, applySyncedInventory);
syncRoutes.get("/local/status", authenticate, getLocalSyncStatus);
syncRoutes.post(
  "/local/conflicts/:operationId/retry",
  authenticate,
  retryLocalSyncOperation,
);

export default syncRoutes;
