import mongoose, { Schema, Types } from "mongoose";

export const qualityDeviationEventActions = ["deviation_created", "investigation_updated", "submitted_for_verification", "verification_effective", "verification_ineffective"] as const;

export interface QualityDeviationEventDocument extends mongoose.Document {
  organization: Types.ObjectId;
  deviation: Types.ObjectId;
  actorUser: Types.ObjectId;
  action: typeof qualityDeviationEventActions[number];
  note: string;
  occurredAt: Date;
}

const schema = new Schema<QualityDeviationEventDocument>({
  organization: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  deviation: { type: Schema.Types.ObjectId, ref: "QualityDeviation", required: true },
  actorUser: { type: Schema.Types.ObjectId, ref: "User", required: true },
  action: { type: String, enum: qualityDeviationEventActions, required: true },
  note: { type: String, required: true, trim: true, maxlength: 2000 },
  occurredAt: { type: Date, required: true }
}, { timestamps: true, versionKey: false });

schema.index({ organization: 1, deviation: 1, occurredAt: 1 });
for (const operation of ["findOneAndUpdate", "updateOne", "updateMany", "deleteOne", "deleteMany", "findOneAndDelete", "replaceOne"] as const) {
  schema.pre(operation, function () { throw new Error("Quality deviation events are append-only"); });
}

export const QualityDeviationEvent = mongoose.models.QualityDeviationEvent as mongoose.Model<QualityDeviationEventDocument> || mongoose.model<QualityDeviationEventDocument>("QualityDeviationEvent", schema);
