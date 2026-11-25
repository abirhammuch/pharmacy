import { Router } from "express";
import {
  loginAdmin,
  loginUser,
  registerUser,
} from "../controllers/userController.js";

const userRoutes = Router();

userRoutes.post("/register", registerUser);
userRoutes.post("/login", loginUser);
userRoutes.post("/admin", loginAdmin);

export default userRoutes;
