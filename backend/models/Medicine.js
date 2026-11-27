import mongoose from "mongoose";

const medicineSchema = new mongoose.Schema(
  {
    legacyId: {
      type: String,
      trim: true,
      default: "",
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    genericName: {
      type: String,
      required: true,
      trim: true,
    },
    brandName: {
      type: String,
      trim: true,
      default: "",
    },
    category: {
      type: String,
      required: true,
      enum: [
        "Pain Relief",
        "Antibiotic",
        "Vitamin",
        "Cough and Cold",
        "Cardiovascular",
        "Antifungal",
        "Antiseptic",
      ],
    },
    type: {
      type: String,
      required: true,
      enum: ["Tablet", "Capsule", "Syrup", "Injection", "Cream", "Drops"],
    },
    strength: {
      type: String,
      required: true,
      trim: true,
    },
    manufacturer: {
      type: String,
      required: true,
      trim: true,
    },
    batchNumber: {
      type: String,
      required: true,
      trim: true,
    },
    purchasePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    purchasePaymentType: {
      type: String,
      enum: ["Cash", "Credit", "Bank Transfer", "Mobile Money", "Card"],
    },
    sellingPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: Number.isInteger,
    },
    unit: {
      type: String,
      required: true,
      enum: ["Tablet", "Capsule", "Bottle", "Vial", "Tube", "Pack"],
    },
    minStock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: Number.isInteger,
    },
    manufactureDate: {
      type: Date,
    },
    expiryDate: {
      type: Date,
      required: true,
    },
    supplier: {
      type: String,
      trim: true,
      default: "",
    },
    status: {
      type: String,
      enum: ["In Stock", "Low Stock", "Out of Stock"],
      default: "In Stock",
    },
    archivedAt: {
      type: Date,
      default: null,
    },
    catalogVersion: {
      type: Number,
      min: 0,
      default: 1,
    },
    cloudCatalogVersion: {
      type: Number,
      min: 0,
      default: null,
    },
    cloudMedicineId: {
      type: String,
      trim: true,
      default: "",
    },
  },
  { timestamps: true },
);

medicineSchema.pre("validate", function () {
  if (!this.brandName) {
    this.brandName = this.name;
  }

  if (this.quantity === 0) {
    this.status = "Out of Stock";
  } else if (this.quantity <= this.minStock) {
    this.status = "Low Stock";
  } else {
    this.status = "In Stock";
  }
});

const Medicine =
  mongoose.models.Medicine || mongoose.model("Medicine", medicineSchema);

export default Medicine;
