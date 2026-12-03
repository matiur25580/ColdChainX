import mongoose, { Schema, Types } from "mongoose";

export const recallResponseReviewDecisions = ["accepted", "rework_required"] as const;
export interface RecallResponseReviewDocument extends mongoose.Document {
  organization: Types.ObjectId;
  campaign: Types.ObjectId;
  event: Types.ObjectId;
  reviewerUser: Types.ObjectId;
  decision: typeof recallResponseReviewDecisions[number];
  reviewNote: string;
  reviewedAt: Date;
}
const schema = new Schema<RecallResponseReviewDocument>({
  organization: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  campaign: { type: Schema.Types.ObjectId, ref: "RecallCampaign", required: true },
  event: { type: Schema.Types.ObjectId, ref: "RecallEvent", required: true },
  reviewerUser: { type: Schema.Types.ObjectId, ref: "User", required: true },
  decision: { type: String, enum: recallResponseReviewDecisions, required: true },
  reviewNote: { type: String, required: true, trim: true, minlength: 10, maxlength: 2000 },
  reviewedAt: { type: Date, required: true }
}, { timestamps: true, versionKey: false });
schema.index({ organization: 1, campaign: 1, reviewedAt: -1 });
schema.index({ organization: 1, event: 1, reviewedAt: -1 });
for (const operation of ["findOneAndUpdate", "updateOne", "updateMany", "deleteOne", "deleteMany", "findOneAndDelete", "replaceOne"] as const) {
  schema.pre(operation, function () { throw new Error("Recall response reviews are append-only"); });
}
export const RecallResponseReview = mongoose.models.RecallResponseReview as mongoose.Model<RecallResponseReviewDocument> || mongoose.model<RecallResponseReviewDocument>("RecallResponseReview", schema);
