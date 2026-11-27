import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import mongoose from "mongoose";
import path from "node:path";
import { fileURLToPath } from "node:url";
import userRoutes from "./routes/userRoutes.js";
import medicineRoutes from "./routes/medicineRoutes.js";
import saleRoutes from "./routes/saleRoutes.js";
import expenseRoutes from "./routes/expenseRoutes.js";
import syncRoutes from "./routes/syncRoutes.js";
import reportRoutes from "./routes/reportRoutes.js";

const backendDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(backendDirectory, ".env") });

let vercelMongoConnection;

async function ensureMongoConnection() {
  if (mongoose.connection.readyState === 1) return;
  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI is required");
  }
  if (!vercelMongoConnection) {
    vercelMongoConnection = mongoose
      .connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 })
      .catch((error) => {
        vercelMongoConnection = undefined;
        throw error;
      });
  }
  await vercelMongoConnection;
}

export function createApp({
  clientDistDir,
  syncMode = "cloud",
  desktopBrokerToken,
  connectToMongo = false,
} = {}) {
  const allowedOrigins = new Set([
    "https://pharmacymgt-nine.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5001",
    "http://127.0.0.1:5001",
    ...(process.env.CORS_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ]);
  const app = express();
  app.locals.syncMode = syncMode;
  app.locals.desktopBrokerToken = desktopBrokerToken;

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.has(origin)) {
          return callback(null, true);
        }
        return callback(new Error("Origin is not allowed by CORS"));
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.get("/favicon.ico", (req, res) => res.status(204).end());
  if (connectToMongo) {
    app.use(async (req, res, next) => {
      if (!req.path.startsWith("/api/") && req.path !== "/healthz") {
        return next();
      }
      try {
        await ensureMongoConnection();
        return next();
      } catch (error) {
        console.error("API database connection failed:", error.message);
        return res.status(503).json({ message: "Database unavailable" });
      }
    });
  }
  app.use("/api/users", userRoutes);
  app.use("/api/medicines", medicineRoutes);
  app.use("/api/sales", saleRoutes);
  app.use("/api/expenses", expenseRoutes);
  app.use("/api/sync", syncRoutes);
  app.use("/api/reports", reportRoutes);

  app.get("/healthz", (req, res) => {
    const databaseReady = mongoose.connection.readyState === 1;
    return res.status(databaseReady ? 200 : 503).json({
      status: databaseReady ? "ok" : "database-unavailable",
    });
  });
  if (clientDistDir) {
    app.use(express.static(clientDistDir));
    app.use((req, res, next) => {
      if (req.method !== "GET" || req.path.startsWith("/api/")) {
        return next();
      }
      return res.sendFile(path.join(clientDistDir, "index.html"), (error) => {
        if (error) next(error);
      });
    });
  } else {
    app.get("/", (req, res) => {
      res.json({ message: "Pharmacy Management API is running!" });
    });
  }

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      return next(error);
    }

    const requestedStatus = Number(error.statusCode || error.status);
    const statusCode =
      Number.isInteger(requestedStatus) &&
      requestedStatus >= 400 &&
      requestedStatus < 500
        ? requestedStatus
        : 500;
    const message =
      error.type === "entity.parse.failed"
        ? "Request body must contain valid JSON"
        : statusCode === 413
          ? "Request body is too large"
          : "The request could not be completed";

    console.error("Unhandled API request error:", {
      method: req.method,
      path: req.path,
      statusCode,
      errorName: error.name,
      ...(statusCode >= 500 ? { errorMessage: error.message } : {}),
    });
    return res.status(statusCode).json({ message });
  });

  return app;
}

export default createApp({ connectToMongo: true });

export async function startServer({
  port = Number(process.env.PORT) || 7000,
  host = process.env.HOST || "0.0.0.0",
  mongoUri =
    process.env.MONGO_URI ||
    "mongodb://127.0.0.1:27017/pharmacy_management",
  jwtSecret,
  clientDistDir,
  initializeReplicaSet = false,
  syncMode = "cloud",
  desktopBrokerToken,
} = {}) {
  if (jwtSecret) process.env.JWT_SECRET = jwtSecret;
  if (initializeReplicaSet) {
    let replicaHost = "127.0.0.1:27017";
    try {
      const mongoUrl = new URL(mongoUri);
      if (mongoUrl.hostname) {
        replicaHost = `${mongoUrl.hostname}:${mongoUrl.port || 27017}`;
      }
    } catch {
      // Preserve the default desktop host if a MongoDB URI cannot be parsed.
    }
    await mongoose.connect(mongoUri, {
      directConnection: true,
      serverSelectionTimeoutMS: 5000,
    });
    const admin = mongoose.connection.db.admin();
    try {
      await admin.command({ replSetGetStatus: 1 });
    } catch (error) {
      if (error.code !== 94) {
        await mongoose.disconnect();
        throw error;
      }
      await admin.command({
        replSetInitiate: {
          _id: "rs0",
          members: [{ _id: 0, host: replicaHost }],
        },
      });
    }
    await mongoose.disconnect();
    await mongoose.connect(`${mongoUri}?replicaSet=rs0`, {
      serverSelectionTimeoutMS: 15000,
    });
  } else {
    await mongoose.connect(mongoUri);
  }
  const app = createApp({ clientDistDir, syncMode, desktopBrokerToken });
  let server;
  let listeningPort;
  try {
    server = await new Promise((resolve, reject) => {
      const httpServer = app.listen(port, host, () => {
        const address = httpServer.address();
        if (!address || typeof address === "string") {
          httpServer.close((error) => {
            reject(error || new Error("API server did not bind to a TCP address"));
          });
          return;
        }
        listeningPort = address.port;
        resolve(httpServer);
      });
      httpServer.once("error", reject);
    });
  } catch (error) {
    await mongoose.disconnect();
    throw error;
  }

  return {
    app,
    server,
    port: listeningPort,
    async close() {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await mongoose.disconnect();
    },
  };
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  startServer()
    .then(({ port }) => {
      console.log(`Pharmacy API running on port ${port}`);
    })
    .catch((error) => {
      console.error("Pharmacy API startup failed:", error.message);
      process.exitCode = 1;
    });
}
