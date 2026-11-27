import { Router } from "express";
import {
  changeAdminPassword,
  authorizeOfflineUsers,
  createSeller,
  desktopOnlineLogin,
  deleteSeller,
  getSellers,
  loginAdmin,
  loginUser,
  registerAdminUser,
  registerUser,
  updateSeller,
  updateSellerStatus,
} from "../controllers/userController.js";
import authenticate from "../middleware/authenticate.js";
import authenticateDesktopBroker from "../middleware/authenticateDesktopBroker.js";

const userRoutes = Router();

userRoutes.post("/register", authenticate, registerUser);
userRoutes.post("/login", loginUser);
userRoutes.post(
  "/desktop/authorize",
  authenticateDesktopBroker,
  desktopOnlineLogin,
);
userRoutes.post("/desktop/offline-authorize", authenticate, authorizeOfflineUsers);
userRoutes.post("/admin/register", registerAdminUser);
userRoutes.post("/admin", loginAdmin);
userRoutes.patch("/me/password", authenticate, changeAdminPassword);
userRoutes.get("/sellers", authenticate, getSellers);
userRoutes.post("/sellers", authenticate, createSeller);
userRoutes.put("/sellers/:id", authenticate, updateSeller);
userRoutes.patch("/sellers/:id/status", authenticate, updateSellerStatus);
userRoutes.delete("/sellers/:id", authenticate, deleteSeller);

export default userRoutes;
