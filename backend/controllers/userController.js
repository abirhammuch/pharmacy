import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import User from "../models/User.js";

function getToken(req, user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;
  const expiresIn =
    req.app.locals.syncMode === "desktop"
      ? `${Math.max(
          1,
          Math.min(
            72 * 60 * 60,
            Math.floor((user.offlineAuthorizedUntil.getTime() - Date.now()) / 1000),
          ),
        )}s`
      : "1d";

  return jwt.sign({ sub: user._id.toString(), role: user.role }, secret, {
    expiresIn,
  });
}

function offlineGrantExpiry(req) {
  if (req.app.locals.syncMode !== "desktop") return null;
  return new Date(Date.now() + 72 * 60 * 60 * 1000);
}

function sendAuthResponse(req, res, user, status = 200) {
  const token = getToken(req, user);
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
      offlineAuthorizedUntil: offlineGrantExpiry(req),
    });

    return sendAuthResponse(req, res, user, 201);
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
    const sellers = await User.find({ role: { $in: ["seller", "admin"] } })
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
  const role = req.body?.role ?? "seller";

  if (
    typeof name !== "string" ||
    !name.trim() ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof password !== "string" ||
    password.length < 6 ||
    !["admin", "seller"].includes(role)
  ) {
    return res.status(400).json({
      message:
        "Name, a valid email, a password of at least 6 characters, and a valid account role are required",
    });
  }

  try {
    const seller = await User.create({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      password,
      role,
      offlineAuthorizedUntil: offlineGrantExpiry(req),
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
      offlineAuthorizedUntil: offlineGrantExpiry(req),
    });

    return sendAuthResponse(req, res, user, 201);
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
    if (user.active === false) {
      return res
        .status(403)
        .json({ message: "This account is temporarily restricted" });
    }

    if (
      req.app.locals.syncMode === "desktop" &&
      (!user.offlineAuthorizedUntil ||
        user.offlineAuthorizedUntil.getTime() <= Date.now())
    ) {
      return res.status(403).json({
        message:
          "Offline authorization expired. Sign in with your hosted account while online.",
      });
    }

    return sendAuthResponse(req, res, user);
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

export async function desktopOnlineLogin(req, res, next) {
  if (req.app.locals.syncMode !== "desktop") {
    return res.status(404).json({ message: "Desktop online sign-in is unavailable" });
  }
  const { email, password, cloudUser } = req.body ?? {};
  const normalizedEmail =
    typeof email === "string" ? email.trim().toLowerCase() : "";
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
    typeof password !== "string" ||
    !password ||
    typeof cloudUser?.email !== "string" ||
    cloudUser.email.trim().toLowerCase() !== normalizedEmail ||
    !["admin", "seller"].includes(cloudUser?.role) ||
    typeof cloudUser.name !== "string" ||
    !cloudUser.name.trim()
  ) {
    return res.status(400).json({ message: "Invalid verified cloud account details" });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: "Authentication is not configured" });
  }

  try {
    let user = await User.findOne({ email: normalizedEmail }).select("+password");
    if (user && user.role !== cloudUser.role) {
      return res.status(409).json({ message: "Local and cloud account roles do not match" });
    }
    if (user?.active === false) {
      return res.status(403).json({ message: "This account is temporarily restricted" });
    }
    if (!user) {
      user = new User({
        name: cloudUser.name.trim(),
        email: normalizedEmail,
        password,
        role: cloudUser.role,
        active: true,
      });
    } else {
      user.name = cloudUser.name.trim();
      user.password = password;
    }
    user.offlineAuthorizedUntil = offlineGrantExpiry(req);
    await user.save();
    return sendAuthResponse(req, res, user);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: "This account was provisioned concurrently" });
    }
    return next(error);
  }
}

export async function authorizeOfflineUsers(req, res, next) {
  if (req.app.locals.syncMode !== "desktop") {
    return res.status(404).json({ message: "Offline authorization is unavailable" });
  }
  if (req.auth?.role !== "admin") {
    return res.status(403).json({ message: "Admin access required" });
  }
  const accounts = req.body?.accounts;
  if (
    !Array.isArray(accounts) ||
    accounts.length > 500 ||
    accounts.some(
      (account) =>
        !account ||
        typeof account.email !== "string" ||
        !["admin", "seller"].includes(account.role),
    )
  ) {
    return res.status(400).json({ message: "A valid cloud account list is required" });
  }

  try {
    const expiresAt = offlineGrantExpiry(req);
    let authorizedAccounts = 0;
    for (const role of ["admin", "seller"]) {
      const emails = [
        ...new Set(
          accounts
            .filter((account) => account.role === role)
            .map((account) => account.email.trim().toLowerCase())
            .filter((email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)),
        ),
      ];
      if (!emails.length) continue;
      const result = await User.updateMany(
        { email: { $in: emails }, role, active: { $ne: false } },
        { $set: { offlineAuthorizedUntil: expiresAt } },
      );
      authorizedAccounts += result.modifiedCount;
    }
    return res.json({
      authorizedAccounts,
      expiresAt,
    });
  } catch (error) {
    return next(error);
  }
}
