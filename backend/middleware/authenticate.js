import jwt from "jsonwebtoken";

export default function authenticate(req, res, next) {
  const authorization = req.get("authorization");
  const [scheme, token] = authorization?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ message: "Bearer token required" });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return res.status(503).json({ message: "Authentication is not configured" });
  }

  try {
    req.auth = jwt.verify(token, secret);
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}
