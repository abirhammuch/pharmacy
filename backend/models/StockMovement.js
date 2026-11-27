import mongoose from "mongoose";

const stockMovementSchema = new mongoose.Schema(
  {
    movementId: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
    },
    operationId: {
      type: String,
      required: true,
      immutable: true,
    },
    medicine: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Medicine",
      required: true,
      immutable: true,
    },
    medicineId: {
      type: String,
      required: true,
      immutable: true,
    },
    movementType: {
      type: String,
      enum: ["sale", "purchase", "adjustment"],
      required: true,
      immutable: true,
    },
    quantityChange: {
      type: Number,
      required: true,
      validate: (value) => Number.isInteger(value) && value !== 0,
      immutable: true,
    },
    quantityBefore: {
      type: Number,
      required: true,
      min: 0,
      immutable: true,
    },
    quantityAfter: {
      type: Number,
      required: true,
      min: 0,
      immutable: true,
    },
    saleId: {
      type: String,
      default: "",
      immutable: true,
    },
    unitCost: {
      type: Number,
      min: 0,
      default: 0,
      immutable: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },
  },
  { timestamps: true },
);

for (const operation of [
  "findOneAndUpdate",
  "updateOne",
  "updateMany",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
]) {
  stockMovementSchema.pre(operation, function () {
    throw new Error("Stock movement records are immutable");
  });
}

const StockMovement =
  mongoose.models.StockMovement ||
  mongoose.model("StockMovement", stockMovementSchema);

export default StockMovement;
