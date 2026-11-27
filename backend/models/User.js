import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      minlength: 6,
      select: false,
    },
    role: {
      type: String,
      required: true,
      enum: ["admin", "seller"],
      default: "seller",
      lowercase: true,
    },
    active: {
      type: Boolean,
      default: true,
    },
    offlineAuthorizedUntil: {
      type: Date,
      default: null,
    },
    adminBootstrap: {
      type: Boolean,
      default: false,
      select: false,
    },
  },
  { timestamps: true },
);

userSchema.index(
  { adminBootstrap: 1 },
  {
    unique: true,
    partialFilterExpression: { adminBootstrap: true },
    name: "unique_initial_admin",
  },
);

userSchema.pre("save", async function () {
  if (!this.isModified("password")) return;
  this.password = await bcrypt.hash(this.password, 10);
});

userSchema.methods.comparePassword = function (password) {
  return bcrypt.compare(password, this.password);
};

const User = mongoose.models.User || mongoose.model("User", userSchema);

export default User;
