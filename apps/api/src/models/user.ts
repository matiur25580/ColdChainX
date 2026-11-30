import { Schema, model } from "mongoose";

export interface UserDocument {
  email: string;
  displayName: string;
  passwordHash: string;
  status: "active" | "suspended";
}

const userSchema = new Schema<UserDocument>({
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
  displayName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  passwordHash: { type: String, required: true, select: false },
  status: { type: String, enum: ["active", "suspended"], default: "active", required: true }
}, { timestamps: true, versionKey: false });

userSchema.index({ email: 1 }, { unique: true });
export const User = model<UserDocument>("User", userSchema);
