import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

function getToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;

  return jwt.sign({ sub: user._id.toString(), role: user.role }, secret, {
    expiresIn: "1d",
  });
}

function sendAuthResponse(res, user, status = 200) {
  const token = getToken(user);
  if (!token) {
    return res
      .status(503)
      .json({ message: "Authentication is not configured" });
  }

  return res.status(status).json({
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
}

export async function registerUser(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }

  const { name, email, password } = req.body ?? {};

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" ||
    password.length < 6
  ) {
    return res.status(400).json({
      message:
        "Name, a valid email, and a password of at least 6 characters are required",
    });
  }

  if (!process.env.JWT_SECRET) {
    return res
      .status(503)
      .json({ message: "Authentication is not configured" });
  }

  try {
    const user = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
      role: "seller",
    });

    return sendAuthResponse(res, user, 201);
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ message: "An account with this email already exists" });
    }
    return next(error);
  }
}

export async function getSellers(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }

  try {
    const sellers = await User.find({ role: "seller" })
      .select("name email role active createdAt")
      .sort({ createdAt: -1 });
    return res.json(sellers);
  } catch (error) {
    return next(error);
  }
}

export async function createSeller(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }

  const { name, email, password } = req.body ?? {};

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" ||
    password.length < 6
  ) {
    return res.status(400).json({
      message:
        "Name, a valid email, and a password of at least 6 characters are required",
    });
  }

  try {
    const seller = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
      role: "seller",
    });

    return res.status(201).json({
      id: seller._id,
      name: seller.name,
      email: seller.email,
      role: seller.role,
      active: seller.active,
      createdAt: seller.createdAt,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ message: "An account with this email already exists" });
    }
    return next(error);
  }
}

export async function updateSeller(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid seller ID" });
  }

  const { name, email, password } = req.body ?? {};
  const hasPassword = password !== undefined && password !== "";
  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    (hasPassword &&
      (typeof password !== "string" || password.length < 6))
  ) {
    return res.status(400).json({
      message:
        "Name, a valid email, and an optional password of at least 6 characters are required",
    });
  }

  try {
    const seller = await User.findOne({
      _id: req.params.id,
      role: "seller",
    });
    if (!seller) {
      return res.status(404).json({ message: "Seller not found" });
    }

    seller.name = name.trim();
    seller.email = email.trim().toLowerCase();
    if (hasPassword) seller.password = password;
    await seller.save();

    return res.json({
      id: seller._id,
      name: seller.name,
      email: seller.email,
      role: seller.role,
      active: seller.active,
      createdAt: seller.createdAt,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res
        .status(409)
        .json({ message: "An account with this email already exists" });
    }
    return next(error);
  }
}

export async function updateSellerStatus(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid seller ID" });
  }
  if (typeof req.body?.active !== "boolean") {
    return res.status(400).json({ message: "Seller active status is required" });
  }

  try {
    const seller = await User.findOne({
      _id: req.params.id,
      role: "seller",
    });
    if (!seller) {
      return res.status(404).json({ message: "Seller not found" });
    }

    seller.active = req.body.active;
    await seller.save();
    return res.json({
      id: seller._id,
      name: seller.name,
      email: seller.email,
      role: seller.role,
      active: seller.active,
      createdAt: seller.createdAt,
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteSeller(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid seller ID" });
  }

  try {
    const seller = await User.findOneAndDelete({
      _id: req.params.id,
      role: "seller",
    });
    if (!seller) {
      return res.status(404).json({ message: "Seller not found" });
    }
    return res.json({
      message:
        "Seller account deleted. Existing sales and expense records are preserved.",
    });
  } catch (error) {
    return next(error);
  }
}

export async function changeAdminPassword(req, res, next) {
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }

  const { currentPassword, newPassword } = req.body ?? {};
  if (
    typeof currentPassword !== "string" ||
    !currentPassword ||
    typeof newPassword !== "string" ||
    newPassword.length < 6
  ) {
    return res.status(400).json({
      message:
        "Current password and a new password of at least 6 characters are required",
    });
  }

  try {
    const admin = await User.findOne({
      _id: req.auth.sub,
      role: "admin",
    }).select("+password");
    if (!admin) {
      return res.status(404).json({ message: "Admin account not found" });
    }
    if (!(await admin.comparePassword(currentPassword))) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }
    if (await admin.comparePassword(newPassword)) {
      return res
        .status(400)
        .json({
          message: "New password must be different from the current password",
        });
    }

    admin.password = newPassword;
    await admin.save();
    return res.json({ message: "Password updated successfully" });
  } catch (error) {
    return next(error);
  }
}

export async function registerAdminUser(req, res, next) {
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !password ||
    password.length < 6
  ) {
    return res.status(503).json({
      message:
        "Set a valid ADMIN_EMAIL and an ADMIN_PASSWORD of at least 6 characters",
    });
  }

  if (!process.env.JWT_SECRET) {
    return res
      .status(503)
      .json({ message: "Authentication is not configured" });
  }

  try {
    await User.init();

    if (await User.exists({ role: "admin" })) {
      return res.status(409).json({
        message:
          "Admin registration is only available before the first admin is created",
      });
    }

    const user = await User.create({
      name: "Pharmacy Admin",
      email: email.toLowerCase(),
      password,
      role: "admin",
      adminBootstrap: true,
    });

    return sendAuthResponse(res, user, 201);
  } catch (error) {
    if (error.code === 11000) {
      const message = error.keyPattern?.adminBootstrap
        ? "Admin registration has already been completed"
        : "An account with this email already exists";
      return res.status(409).json({ message });
    }
    return next(error);
  }
}

async function authenticateUser(req, res, next, requiredRole) {
  const { email, password } = req.body ?? {};

  if (
    typeof email !== "string" ||
    !email.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  if (!process.env.JWT_SECRET) {
    return res
      .status(503)
      .json({ message: "Authentication is not configured" });
  }

  try {
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
    }).select("+password");
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (requiredRole && user.role !== requiredRole) {
      return res.status(403).json({ message: "Admin access required" });
    }
    if (user.role === "seller" && user.active === false) {
      return res
        .status(403)
        .json({ message: "Seller account is temporarily restricted" });
    }

    return sendAuthResponse(res, user);
  } catch (error) {
    return next(error);
  }
}

export function loginUser(req, res, next) {
  return authenticateUser(req, res, next);
}

export function loginAdmin(req, res, next) {
  return authenticateUser(req, res, next, "admin");
}
