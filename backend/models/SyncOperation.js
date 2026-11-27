import mongoose from "mongoose";

const syncOperationSchema = new mongoose.Schema(
  {
    operationId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    operationType: {
      type: String,
      required: true,
      enum: ["sale", "inventory", "expense"],
    },
    payload: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    result: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined,
    },
    status: {
      type: String,
      required: true,
      enum: ["pending", "syncing", "synced", "conflict", "failed"],
      default: "pending",
      index: true,
    },
    attempts: {
      type: Number,
      min: 0,
      default: 0,
    },
    nextAttemptAt: {
      type: Date,
      default: Date.now,
    },
    lastError: {
      type: String,
      default: "",
    },
    lastErrorCode: {
      type: String,
      default: "",
    },
    syncedAt: {
      type: Date,
    },
  },
  { timestamps: true },
);

const SyncOperation =
  mongoose.models.SyncOperation ||
  mongoose.model("SyncOperation", syncOperationSchema);

export default SyncOperation;
