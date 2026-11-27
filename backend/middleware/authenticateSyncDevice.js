import { createHash } from "node:crypto";
import SyncDevice from "../models/SyncDevice.js";
import User from "../models/User.js";

export default async function authenticateSyncDevice(req, res, next) {
  const [scheme, token] = req.get("authorization")?.split(" ") ?? [];
  if (scheme !== "Bearer" || typeof token !== "string" || token.length < 32) {
    return res.status(401).json({ message: "Sync device token required" });
  }

  try {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const device = await SyncDevice.findOne({
      tokenHash,
      expiresAt: { $gt: new Date() },
      revokedAt: null,
    });
    if (!device) {
      return res.status(401).json({ message: "Sync device token is invalid or expired" });
    }
    const owner = await User.findById(device.owner).select("role active");
    if (!owner || owner.role !== "admin" || owner.active === false) {
      return res.status(401).json({ message: "Sync device owner is no longer authorized" });
    }

    const now = new Date();
    const activeDevice = await SyncDevice.findOneAndUpdate(
      {
        _id: device._id,
        tokenHash,
        expiresAt: { $gt: now },
        revokedAt: null,
      },
      {
        $set: {
          lastSeenAt: now,
          expiresAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
        },
      },
      { new: true },
    );
    if (!activeDevice) {
      return res.status(401).json({ message: "Sync device token is invalid or expired" });
    }
    req.syncDevice = activeDevice;
    return next();
  } catch (error) {
    return next(error);
  }
}
