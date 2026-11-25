import { Router } from "express";
import {
  loginAdmin,
  loginUser,
  registerAdminUser,
  registerUser,
} from "../controllers/userController.js";

const userRoutes = Router();

userRoutes.post("/register", registerUser);
userRoutes.post("/login", loginUser);
userRoutes.post("/admin/register", registerAdminUser);
userRoutes.post("/admin", loginAdmin);

export default userRoutes;
