import { Schema, model, Types } from "mongoose";

export interface RefreshSessionDocument {
  user: Types.ObjectId;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date;
  revokedAt?: Date;
  userAgent?: string;
  ipAddress?: string;
}

const refreshSessionSchema = new Schema<RefreshSessionDocument>({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  familyId: { type: String, required: true, index: true },
  tokenHash: { type: String, required: true, unique: true, select: false },
  expiresAt: { type: Date, required: true },
  usedAt: Date,
  revokedAt: Date,
  userAgent: { type: String, maxlength: 500 },
  ipAddress: { type: String, maxlength: 64 }
}, { timestamps: true, versionKey: false });

refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshSessionSchema.index({ familyId: 1, revokedAt: 1 });
export const RefreshSession = model<RefreshSessionDocument>("RefreshSession", refreshSessionSchema);
