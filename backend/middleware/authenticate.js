import jwt from "jsonwebtoken";
import User from "../models/User.js";

export default async function authenticate(req, res, next) {
  const authorization = req.get("authorization");
  const [scheme, token] = authorization?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Bearer token required" });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(503).json({ message: "Authentication is not configured" });
  }

  let claims;
  try {
    claims = jwt.verify(token, secret);
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }

  try {
    const user = await User.findById(claims.sub).select(
      "role active offlineAuthorizedUntil",
    );
    if (!user) {
      return res.status(401).json({ message: "Account is no longer available" });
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
      return res.status(401).json({
        message:
          "Offline authorization expired. Sign in with your hosted account while online.",
      });
    }
    req.auth = { ...claims, role: user.role };
    return next();
  } catch (error) {
    return next(error);
  }
}
