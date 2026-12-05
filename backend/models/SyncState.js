import mongoose from "mongoose";

const syncStateSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "desktop" },
    status: {
      type: String,
      enum: ["disconnected", "idle", "syncing", "error"],
      default: "disconnected",
    },
    cursorAt: { type: Date, default: new Date(0) },
    cursorMovementId: { type: String, default: "" },
    cursorSaleAt: { type: Date, default: new Date(0) },
    cursorSaleId: { type: String, default: "" },
    salesBackfillComplete: { type: Boolean, default: false },
    catalogInitialized: { type: Boolean, default: false },
    lastSyncAt: { type: Date, default: null },
    lastError: { type: String, default: "" },
    lastResult: {
      uploadedSales: { type: Number, default: 0 },
      uploadedInventory: { type: Number, default: 0 },
      uploadedExpenses: { type: Number, default: 0 },
      downloadedMovements: { type: Number, default: 0 },
      downloadedSales: { type: Number, default: 0 },
    },
  },
  { timestamps: true },
);

const SyncState =
  mongoose.models.SyncState || mongoose.model("SyncState", syncStateSchema);

export default SyncState;
