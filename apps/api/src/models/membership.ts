import { Schema, model, Types } from "mongoose";

export const utilityRoles = [
  "owner", "operations_administrator", "dispatcher", "warehouse_operator",
  "carrier_user", "quality_reviewer", "auditor", "read_only_analyst"
] as const;
export type UtilityRole = typeof utilityRoles[number];
export interface MembershipDocument {
  user: Types.ObjectId;
  organization: Types.ObjectId;
  role: UtilityRole;
  status: "active" | "invited" | "suspended";
}

const membershipSchema = new Schema<MembershipDocument>({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true },
  organization: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  role: { type: String, enum: utilityRoles, required: true },
  status: { type: String, enum: ["active", "invited", "suspended"], default: "active", required: true }
}, { timestamps: true, versionKey: false });

membershipSchema.index({ organization: 1, user: 1 }, { unique: true });
membershipSchema.index({ user: 1, status: 1, organization: 1 });
membershipSchema.index({ organization: 1, status: 1, role: 1 });
export const Membership = model<MembershipDocument>("Membership", membershipSchema);
