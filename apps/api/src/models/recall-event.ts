import mongoose, { Schema, Types } from "mongoose";

export const recallEventActions = [
  "campaign_created", "campaign_activated", "campaign_closed",
  "partner_contact_recorded", "shipment_hold_confirmed", "inventory_secured",
  "return_received", "disposal_recorded", "note"
] as const;

export interface RecallEventDocument extends mongoose.Document {
  organization: Types.ObjectId;
  campaign: Types.ObjectId;
  actorUser: Types.ObjectId;
  action: typeof recallEventActions[number];
  note: string;
  shipment?: Types.ObjectId;
  lot?: Types.ObjectId;
  occurredAt: Date;
}

const schema = new Schema<RecallEventDocument>({
  organization: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
  campaign: { type: Schema.Types.ObjectId, ref: "RecallCampaign", required: true },
  actorUser: { type: Schema.Types.ObjectId, ref: "User", required: true },
  action: { type: String, enum: recallEventActions, required: true },
  note: { type: String, required: true, trim: true, maxlength: 2000 },
  shipment: { type: Schema.Types.ObjectId, ref: "Shipment" },
  lot: { type: Schema.Types.ObjectId, ref: "InventoryLot" },
  occurredAt: { type: Date, required: true }
}, { timestamps: true, versionKey: false });

schema.index({ organization: 1, campaign: 1, occurredAt: 1 });
for (const operation of ["findOneAndUpdate", "updateOne", "updateMany", "deleteOne", "deleteMany", "findOneAndDelete", "replaceOne"] as const) {
  schema.pre(operation, function () { throw new Error("Recall events are append-only"); });
}

export const RecallEvent = mongoose.models.RecallEvent as mongoose.Model<RecallEventDocument> || mongoose.model<RecallEventDocument>("RecallEvent", schema);
