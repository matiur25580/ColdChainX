import mongoose, { Schema, Types } from "mongoose";

export const qualityDeviationStatuses = ["open", "pending_verification", "rework_required", "closed"] as const;

export interface QualityDeviationDocument extends mongoose.Document {
  organization: Types.ObjectId;
  deviationNumber: string;
  incident: Types.ObjectId;
  shipment: Types.ObjectId;
  lot: Types.ObjectId;
  createdBy: Types.ObjectId;
  status: typeof qualityDeviationStatuses[number];
  rootCause?: string;
  containmentAction?: string;
  correctiveAction?: string;
  preventiveAction?: string;
  actionOwner?: string;
  dueAt?: Date;
  submittedBy?: Types.ObjectId;
  submittedAt?: Date;
  verifiedBy?: Types.ObjectId;
  verifiedAt?: Date;
  verificationOutcome?: "effective" | "ineffective";
  verificationNotes?: string;
}

const schema = new Schema<QualityDeviationDocument>({
  organization: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  deviationNumber: { type: String, required: true, trim: true, uppercase: true, maxlength: 50 },
  incident: { type: Schema.Types.ObjectId, ref: "QualityIncident", required: true },
  shipment: { type: Schema.Types.ObjectId, ref: "Shipment", required: true },
  lot: { type: Schema.Types.ObjectId, ref: "InventoryLot", required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, enum: qualityDeviationStatuses, default: "open", required: true },
  rootCause: { type: String, trim: true, maxlength: 3000 },
  containmentAction: { type: String, trim: true, maxlength: 2000 },
  correctiveAction: { type: String, trim: true, maxlength: 2000 },
  preventiveAction: { type: String, trim: true, maxlength: 2000 },
  actionOwner: { type: String, trim: true, maxlength: 120 },
  dueAt: Date,
  submittedBy: { type: Schema.Types.ObjectId, ref: "User" },
  submittedAt: Date,
  verifiedBy: { type: Schema.Types.ObjectId, ref: "User" },
  verifiedAt: Date,
  verificationOutcome: { type: String, enum: ["effective", "ineffective"] },
  verificationNotes: { type: String, trim: true, maxlength: 2000 }
}, { timestamps: true, versionKey: false });

schema.index({ organization:  1, deviationNumber: 1 }, { unique: true });
schema.index({ organization: 1, status: 1, updatedAt: -1 });
schema.index({ organization: 1, incident: 1 }, { unique: true });
schema.pre("validate", function (next) {
  if (this.status === "pending_verification" && (!this.rootCause || !this.containmentAction || !this.correctiveAction || !this.preventiveAction || !this.submittedBy || !this.submittedAt)) {
    this.invalidate("submittedAt", "A complete investigation is required before verification");
  }
  if (this.status === "closed" && (!this.verifiedBy || !this.verifiedAt || this.verificationOutcome !== "effective" || !this.verificationNotes)) {
    this.invalidate("verifiedAt", "Effective independent verification is required before closure");
  }
  if (this.status === "rework_required" && (!this.verifiedBy || !this.verifiedAt || this.verificationOutcome !== "ineffective" || !this.verificationNotes)) {
    this.invalidate("verifiedAt", "An ineffective verification decision requires reviewer attribution and notes");
  }
  next();
});

export const QualityDeviation = mongoose.models.QualityDeviation as mongoose.Model<QualityDeviationDocument> || mongoose.model<QualityDeviationDocument>("QualityDeviation", schema);
