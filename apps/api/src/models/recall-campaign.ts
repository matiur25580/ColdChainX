import mongoose, { Schema, Types } from "mongoose";

export const recallSeverities = ["critical", "high", "moderate", "low"] as const;
export const recallStatuses = ["draft", "active", "closed"] as const;

export interface RecallCampaignDocument extends mongoose.Document {
  organization: Types.ObjectId;
  recallNumber: string;
  product: Types.ObjectId;
  lots: Types.ObjectId[];
  shipments: Types.ObjectId[];
  severity: typeof recallSeverities[number];
  source: "manufacturer" | "regulator" | "internal_quality" | "customer";
  reason: string;
  status: typeof recallStatuses[number];
  initiatedAt: Date;
  activatedAt?: Date;
  closedAt?: Date;
  closureSummary?: string;
  createdBy: Types.ObjectId;
}

const schema = new Schema<RecallCampaignDocument>({
  organization: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  recallNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 50 },
  product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  lots: [{ type: Schema.Types.ObjectId, ref: "InventoryLot", required: true }],
  shipments: [{ type: Schema.Types.ObjectId, ref: "Shipment" }],
  severity: { type: String, enum: recallSeverities, required: true },
  source: { type: String, enum: ["manufacturer", "regulator", "internal_quality", "customer"], required: true },
  reason: { type: String, required: true, trim: true, maxlength: 3000 },
  status: { type: String, enum: recallStatuses, default: "draft", required: true },
  initiatedAt: { type: Date, required: true },
  activatedAt: Date,
  closedAt: Date,
  closureSummary: { type: String, trim: true, maxlength: 3000 },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true }
}, { timestamps: true, versionKey: false });

schema.index({ organization: 1, recallNumber: 1 }, { unique: true });
schema.index({ organization: 1, status: 1, initiatedAt: -1 });
schema.index({ organization: 1, product: 1, initiatedAt: -1 });
schema.index({ organization: 1, lots: 1 });
schema.pre("validate", function (next) {
  if (this.status === "active" && !this.activatedAt) this.invalidate("activatedAt", "Active recalls require an activation timestamp");
  if (this.status === "closed" && (!this.closedAt || !this.closureSummary)) this.invalidate("closedAt", "Closed recalls require a closure timestamp and summary");
  next();
});

export const RecallCampaign = mongoose.models.RecallCampaign as mongoose.Model<RecallCampaignDocument> || mongoose.model<RecallCampaignDocument>("RecallCampaign", schema);
