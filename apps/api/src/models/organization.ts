import { Schema, model } from "mongoose";

export interface OrganizationDocument {
  name: string;
  slug: string;
  status: "active" | "suspended";
}

const organizationSchema = new Schema<OrganizationDocument>({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  slug: { type: String, required: true, lowercase: true, trim: true, maxlength: 80 },
  status: { type: String, enum: ["active", "suspended"], default: "active", required: true }
}, { timestamps: true, versionKey: false });

organizationSchema.index({ slug: 1 }, { unique: true });
export const Organization = model<OrganizationDocument>("Organization", organizationSchema);
