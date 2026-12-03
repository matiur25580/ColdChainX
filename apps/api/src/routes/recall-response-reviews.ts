import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { requireOrganizationPermission } from "../middleware/organization-access.js";
import { RecallCampaign } from "../models/recall-campaign.js";
import { RecallEvent } from "../models/recall-event.js";
import { RecallResponseReview, recallResponseReviewDecisions } from "../models/recall-response-review.js";
import { ApiError } from "../utils/api-error.js";

export const recallResponseReviewRouter = Router();
recallResponseReviewRouter.use(authenticate);
const read = requireOrganizationPermission("recalls:read");
const review = requireOrganizationPermission("recalls:review");
const inputSchema = z.object({
  decision: z.enum(recallResponseReviewDecisions),
  reviewNote: z.string().trim().min(10).max(2000)
});
const eligibleActions = ["shipment_hold_confirmed", "inventory_secured", "return_received", "disposal_recorded"];

function validId(value: unknown): string {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw new ApiError(404, "RECALL_RESPONSE_NOT_FOUND", "Recall response not found");
  return value;
}

recallResponseReviewRouter.get("/:organizationId/recalls/:recallId/response-reviews", read, async (req, res, next) => {
  try {
    const recallId = validId(req.params.recallId);
    const organization = req.organizationAccess!.organizationId;
    const campaign = await RecallCampaign.findOne({ _id: recallId, organization }).select("_id").lean();
    if (!campaign) throw new ApiError(404, "RECALL_NOT_FOUND", "Recall campaign not found");
    const reviews = await RecallResponseReview.find({ organization, campaign: campaign._id })
      .populate("event", "action note shipment lot actorUser occurredAt")
      .populate("reviewerUser", "displayName email")
      .sort({ reviewedAt: -1 }).limit(250).lean();
    res.json({ data: { items: reviews, limit: 250 } });
  } catch (error) { next(error); }
});

recallResponseReviewRouter.post("/:organizationId/recalls/:recallId/response-reviews/:eventId", review, async (req, res, next) => {
  try {
    const recallId = validId(req.params.recallId);
    const eventId = validId(req.params.eventId);
    const input = inputSchema.parse(req.body);
    const organization = req.organizationAccess!.organizationId;
    const campaign = await RecallCampaign.findOne({ _id: recallId, organization, status: "active" }).select("_id lots shipments").lean();
    if (!campaign) throw new ApiError(409, "RECALL_NOT_ACTIVE", "Response reviews are only available while a recall is active");
    const event = await RecallEvent.findOne({ _id: eventId, organization, campaign: campaign._id });
    if (!event || !eligibleActions.includes(event.action)) throw new ApiError(404, "RECALL_RESPONSE_NOT_FOUND", "Eligible recall response not found");
    if (event.actorUser.equals(req.actor!.userId)) throw new ApiError(409, "RESPONSE_REVIEW_SEPARATION_REQUIRED", "The response author cannot independently review their own response");
    if (event.action === "shipment_hold_confirmed" && (!event.shipment || !campaign.shipments.some(id => id.equals(event.shipment)))) {
      throw new ApiError(409, "RESPONSE_TARGET_INVALID", "Shipment response is not linked to the recall impact snapshot");
    }
    if (["inventory_secured", "return_received", "disposal_recorded"].includes(event.action) && (!event.lot || !campaign.lots.some(id => id.equals(event.lot)))) {
      throw new ApiError(409, "RESPONSE_TARGET_INVALID", "Inventory response is not linked to the recall impact snapshot");
    }
    const saved = await RecallResponseReview.create({
      organization, campaign: campaign._id, event: event._id, reviewerUser: req.actor!.userId,
      decision: input.decision, reviewNote: input.reviewNote, reviewedAt: new Date()
    });
    res.status(201).json({ data: { review: saved } });
  } catch (error) { next(error); }
});
