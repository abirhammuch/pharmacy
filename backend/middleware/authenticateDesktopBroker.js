import { timingSafeEqual } from "node:crypto";

export default function authenticateDesktopBroker(req, res, next) {
  const expected = req.app.locals.desktopBrokerToken;
  const received = req.get("x-desktop-broker-token") || "";
  if (
    req.app.locals.syncMode !== "desktop" ||
    typeof expected !== "string" ||
    !expected ||
    received.length !== expected.length ||
    !timingSafeEqual(Buffer.from(received), Buffer.from(expected))
  ) {
    return res.status(403).json({ message: "Desktop broker authorization required" });
  }
  return next();
}
