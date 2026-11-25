import { Router } from "express";
import {
  createSeller,
  getSellers,
  loginAdmin,
  loginUser,
  registerAdminUser,
  registerUser,
} from "../controllers/userController.js";
import authenticate from "../middleware/authenticate.js";

const userRoutes = Router();

userRoutes.post("/register", registerUser);
userRoutes.post("/login", loginUser);
userRoutes.post("/admin/register", registerAdminUser);
userRoutes.post("/admin", loginAdmin);
userRoutes.get("/sellers", authenticate, getSellers);
userRoutes.post("/sellers", authenticate, createSeller);

export default userRoutes;
