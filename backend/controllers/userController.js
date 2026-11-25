import jwt from "jsonwebtoken";
import User from "../models/User.js";

function getToken(user) {
  const secret = process.env.JWT_SECRET;
  if (!secret) return null;

  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    secret,
    { expiresIn: "1d" },
  );
}

function sendAuthResponse(res, user, status = 200) {
  const token = getToken(user);
  if (!token) {
    return res.status(503).json({ message: "Authentication is not configured" });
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
      message: "Name, a valid email, and a password of at least 6 characters are required",
    });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: "Authentication is not configured" });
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
      return res.status(409).json({ message: "An account with this email already exists" });
    }
    return next(error);
  }
}

export async function loginUser(req, res, next) {
  const { email, password } = req.body ?? {};

  if (typeof email !== "string" || typeof password !== "string" || !password) {
    return res.status(400).json({ message: "Email and password are required" });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(503).json({ message: "Authentication is not configured" });
  }

  try {
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
      "+password",
    );
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    return sendAuthResponse(res, user);
  } catch (error) {
    return next(error);
  }
}
