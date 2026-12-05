import mongoose from "mongoose";

const saleItemSchema = new mongoose.Schema(
  {
    medicine: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Medicine",
      required: false,
    },
    medicineId: {
      type: String,
      trim: true,
      default: "",
    },
    cloudMedicineId: {
      type: String,
      trim: true,
      default: "",
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    purchaseCostAtSale: {
      type: Number,
      min: 0,
    },
  },
  { _id: false },
);

const saleSchema = new mongoose.Schema(
  {
    idempotencyKey: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    saleId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    date: {
      type: Date,
      required: true,
      default: Date.now,
    },
    soldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },
    soldByEmail: {
      type: String,
      trim: true,
      lowercase: true,
      default: "",
    },
    customer: {
      type: String,
      trim: true,
      default: "Walk-in customer",
    },
    paymentMethod: {
      type: String,
      required: true,
      enum: ["Telebirr", "Cash", "Credit", "Mobile Banking"],
      trim: true,
    },
    amountReceived: {
      type: Number,
      required: true,
      min: 0,
    },
    balanceDue: {
      type: Number,
      required: true,
      min: 0,
    },
    items: {
      type: [saleItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "A sale must contain at least one medicine",
      },
    },
    total: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ["completed", "cancelled", "reversed"],
      default: "completed",
    },
  },
  { timestamps: true },
);

saleSchema.index({ createdAt: 1, _id: 1 });

const Sale = mongoose.models.Sale || mongoose.model("Sale", saleSchema);

export default Sale;
