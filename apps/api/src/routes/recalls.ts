import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { requireOrganizationPermission } from "../middleware/organization-access.js";
import { Product } from "../models/product.js";
import { InventoryLot } from "../models/inventory-lot.js";
import { Shipment } from "../models/shipment.js";
import { RecallCampaign, recallStatuses, recallSeverities } from "../models/recall-campaign.js";
import { RecallEvent, recallEventActions } from "../models/recall-event.js";
import { RecallResponseReview } from "../models/recall-response-review.js";
import { ApiError } from "../utils/api-error.js";

export const recallRouter = Router();
recallRouter.use(authenticate);
const read = requireOrganizationPermission("recalls:read");
const manage = requireOrganizationPermission("recalls:manage");
const pageSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(recallStatuses).optional(),
  severity: z.enum(recallSeverities).optional()
});
const createSchema = z.object({
  recallNumber: z.string().trim().min(3).max(50).regex(/^[A-Za-z0-9_-]+$/),
  productId: z.string().refine(Types.ObjectId.isValid),
  lotIds: z.array(z.string().refine(Types.ObjectId.isValid)).min(1).max(100),
  severity: z.enum(recallSeverities),
  source: z.enum(["manufacturer", "regulator", "internal_quality", "customer"]),
  reason: z.string().trim().min(10).max(3000)
}).superRefine((value, ctx) => {
  if (new Set(value.lotIds).size !== value.lotIds.length) ctx.addIssue({ code: "custom", message: "Select each lot only once", path: ["lotIds"] });
});
const actionSchema = z.object({
  action: z.enum(recallEventActions.filter(value => !["campaign_created", "campaign_activated", "campaign_closed"].includes(value)) as [typeof recallEventActions[number], ...typeof recallEventActions[number][]]),
  note: z.string().trim().min(3).max(2000),
  shipmentId: z.string().refine(Types.ObjectId.isValid).optional(),
  lotId: z.string().refine(Types.ObjectId.isValid).optional()
}).superRefine((value, ctx) => {
  if (value.action === "shipment_hold_confirmed" && !value.shipmentId) ctx.addIssue({ code: "custom", message: "A shipment must be selected for a shipment hold confirmation", path: ["shipmentId"] });
  if (["inventory_secured", "return_received", "disposal_recorded"].includes(value.action) && !value.lotId) ctx.addIssue({ code: "custom", message: "An impacted lot must be selected for this inventory response", path: ["lotId"] });
});

async function acceptedResponseEventIds(organization: string, campaign: Types.ObjectId) {
  const latest = await RecallResponseReview.aggregate([
    { $match: { organization: new Types.ObjectId(organization), campaign } },
    { $sort: { reviewedAt: -1, _id: -1 } },
    { $group: { _id: "$event", decision: { $first: "$decision" } } },
    { $match: { decision: "accepted" } },
    { $project: { _id: 0, event: "$_id" } }
  ]);
  return latest.map((item: { event: Types.ObjectId }) => item.event);
}

function validId(value: unknown, code: string, message: string): string {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw new ApiError(404, code, message);
  return value;
}
function duplicate(error: unknown, next: (error: unknown) => void) {
  if ((error as { code?: number }).code === 11000) return next(new ApiError(409, "RECALL_NUMBER_EXISTS", "Recall number already exists in this organization"));
  next(error);
}

recallRouter.get("/:organizationId/recalls", read, async (req, res, next) => {
  try {
    const query = pageSchema.parse(req.query);
    const filter: Record<string, unknown> = { organization: req.organizationAccess!.organizationId };
    if (query.status) filter.status = query.status;
    if (query.severity) filter.severity = query.severity;
    const [items, total] = await Promise.all([
      RecallCampaign.find(filter).populate("product", "sku name category").populate("lots", "lotNumber status expiryDate")
        .sort({ initiatedAt: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
      RecallCampaign.countDocuments(filter)
    ]);
    res.json({ data: { items: items.map(item => ({ ...item, impactedLotCount: item.lots.length, impactedShipmentCount: item.shipments.length })), page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } });
  } catch (error) { next(error); }
});

recallRouter.post("/:organizationId/recalls", manage, async (req, res, next) => {
  try {
    const input = createSchema.parse(req.body);
    const organization = req.organizationAccess!.organizationId;
    const product = await Product.findOne({ _id: input.productId, organization }).select("_id");
    if (!product) throw new ApiError(404, "PRODUCT_NOT_FOUND", "Product not found in this organization");
    const lots = await InventoryLot.find({ _id: { $in: input.lotIds }, organization, product: product._id }).select("_id");
    if (lots.length !== input.lotIds.length) throw new ApiError(400, "INVALID_RECALL_LOTS", "Every selected lot must belong to the selected product and organization");
    const lotObjectIds = lots.map(lot => lot._id);
    const shipments = await Shipment.find({ organization, lot: { $in: lotObjectIds } }).select("_id");
    const campaign = await RecallCampaign.create({
      organization, recallNumber: input.recallNumber, product: product._id, lots: lotObjectIds,
      shipments: shipments.map(shipment => shipment._id), severity: input.severity, source: input.source,
      reason: input.reason, status: "draft", initiatedAt: new Date(), createdBy: req.actor!.userId
    });
    await RecallEvent.create({
      organization, campaign: campaign._id, actorUser: req.actor!.userId, action: "campaign_created",
      note: "Recall campaign drafted; impacted lots and shipment references were snapshotted.", occurredAt: new Date()
    });
    res.status(201).json({ data: { campaign, impactedLotCount: lotObjectIds.length, impactedShipmentCount: shipments.length } });
  } catch (error) { duplicate(error, next); }
});

recallRouter.get("/:organizationId/recalls/:recallId", read, async (req, res, next) => {
  try {
    const id = validId(req.params.recallId, "RECALL_NOT_FOUND", "Recall campaign not found");
    const organization = req.organizationAccess!.organizationId;
    const campaign = await RecallCampaign.findOne({ _id: id, organization }).populate("product", "sku name category")
      .populate("lots", "lotNumber status expiryDate quantity unitOfMeasure").lean();
    if (!campaign) throw new ApiError(404, "RECALL_NOT_FOUND", "Recall campaign not found");
    const [shipments, events] = await Promise.all([
      Shipment.find({ _id: { $in: campaign.shipments }, organization }).select("reference status quantity unitOfMeasure plannedPickupAt expectedDeliveryAt deliveredAt carrierOrganization").populate("carrierOrganization", "name").sort({ plannedPickupAt: -1 }).limit(100).lean(),
      RecallEvent.find({ campaign: campaign._id, organization }).populate("actorUser", "displayName email").populate("shipment", "reference").populate("lot", "lotNumber").sort({ occurredAt: 1 }).limit(250).lean()
    ]);
    res.json({ data: { campaign: { ...campaign, impactedLotCount: campaign.lots.length, impactedShipmentCount: campaign.shipments.length }, shipments, events, shipmentsTruncated: campaign.shipments.length > shipments.length } });
  } catch (error) { next(error); }
});

recallRouter.patch("/:organizationId/recalls/:recallId/status", manage, async (req, res, next) => {
  try {
    const id = validId(req.params.recallId, "RECALL_NOT_FOUND", "Recall campaign not found");
    const input = z.object({ status: z.enum(["active", "closed"]), closureSummary: z.string().trim().min(10).max(3000).optional() }).parse(req.body);
    const organization = req.organizationAccess!.organizationId;
    const campaign = await RecallCampaign.findOne({ _id: id, organization });
    if (!campaign) throw new ApiError(404, "RECALL_NOT_FOUND", "Recall campaign not found");
    const now = new Date();
    if (campaign.status === "draft" && input.status === "active") {
      campaign.status = "active";
      campaign.activatedAt = now;
    } else if (campaign.status === "active" && input.status === "closed") {
      if (!input.closureSummary) throw new ApiError(400, "CLOSURE_SUMMARY_REQUIRED", "A closure summary of at least 10 characters is required");
      const acceptedReviewEventIds = await acceptedResponseEventIds(organization, campaign._id);
      const [securedLots, heldShipments] = await Promise.all([
        RecallEvent.distinct("lot", { _id: { $in: acceptedReviewEventIds }, organization, campaign: campaign._id, action: { $in: ["inventory_secured", "return_received", "disposal_recorded"] }, lot: { $in: campaign.lots } }),
        RecallEvent.distinct("shipment", { _id: { $in: acceptedReviewEventIds }, organization, campaign: campaign._id, action: "shipment_hold_confirmed", shipment: { $in: campaign.shipments } })
      ]);
      const missingLots = campaign.lots.length - securedLots.length;
      const missingShipments = campaign.shipments.length - heldShipments.length;
      if (missingLots > 0 || missingShipments > 0) {
        throw new ApiError(409, "RECALL_RESPONSE_INCOMPLETE", "Every impacted lot and known shipment needs a recorded response before closure");
      }
      campaign.status = "closed";
      campaign.closedAt = now;
      campaign.closureSummary = input.closureSummary;
    } else {
      throw new ApiError(409, "INVALID_RECALL_TRANSITION", "Only draft → active and active → closed transitions are allowed");
    }
    await campaign.save();
    await RecallEvent.create({
      organization, campaign: campaign._id, actorUser: req.actor!.userId,
      action: input.status === "active" ? "campaign_activated" : "campaign_closed",
      note: input.status === "active" ? "Recall campaign activated by an authorized quality operator." : input.closureSummary!,
      occurredAt: now
    });
    res.json({ data: { campaign } });
  } catch (error) { next(error); }
});

recallRouter.get("/:organizationId/recalls/:recallId/reconciliation", read, async (req, res, next) => {
  try {
    const id = validId(req.params.recallId, "RECALL_NOT_FOUND", "Recall campaign not found");
    const organization = req.organizationAccess!.organizationId;
    const campaign = await RecallCampaign.findOne({ _id: id, organization }).lean();
    if (!campaign) throw new ApiError(404, "RECALL_NOT_FOUND", "Recall campaign not found");
    const acceptedReviewEventIds = await acceptedResponseEventIds(organization, campaign._id);
    const [securedLots, heldShipments, lots, shipments] = await Promise.all([
      RecallEvent.distinct("lot", { _id: { $in: acceptedReviewEventIds }, organization, campaign: campaign._id, action: { $in: ["inventory_secured", "return_received", "disposal_recorded"] }, lot: { $in: campaign.lots } }),
      RecallEvent.distinct("shipment", { _id: { $in: acceptedReviewEventIds }, organization, campaign: campaign._id, action: "shipment_hold_confirmed", shipment: { $in: campaign.shipments } }),
      InventoryLot.find({ _id: { $in: campaign.lots }, organization }).select("lotNumber status expiryDate").sort({ lotNumber: 1 }).limit(100).lean(),
      Shipment.find({ _id: { $in: campaign.shipments }, organization }).select("reference status").sort({ reference: 1 }).limit(100).lean()
    ]);
    const secured = new Set(securedLots.map(String));
    const held = new Set(heldShipments.map(String));
    res.json({ data: {
      lots: lots.map(lot => ({ id: String(lot._id), lotNumber: lot.lotNumber, status: lot.status, responseRecorded: secured.has(String(lot._id)) })),
      shipments: shipments.map(shipment => ({ id: String(shipment._id), reference: shipment.reference, status: shipment.status, responseRecorded: held.has(String(shipment._id)) })),
      summary: { totalLots: campaign.lots.length, securedLots: securedLots.length, totalShipments: campaign.shipments.length, heldShipments: heldShipments.length, canClose: securedLots.length === campaign.lots.length && heldShipments.length === campaign.shipments.length, lotsTruncated: campaign.lots.length > lots.length, shipmentsTruncated: campaign.shipments.length > shipments.length }
    } });
  } catch (error) { next(error); }
});

recallRouter.post("/:organizationId/recalls/:recallId/actions", manage, async (req, res, next) => {
  try {
    const id = validId(req.params.recallId, "RECALL_NOT_FOUND", "Recall campaign not found");
    const input = actionSchema.parse(req.body);
    const organization = req.organizationAccess!.organizationId;
    const campaign = await RecallCampaign.findOne({ _id: id, organization, status: "active" });
    if (!campaign) throw new ApiError(409, "RECALL_NOT_ACTIVE", "Actions can only be recorded against an active recall campaign");
    if (input.shipmentId && !campaign.shipments.some(value => value.equals(input.shipmentId))) throw new ApiError(400, "SHIPMENT_OUTSIDE_RECALL", "Shipment is not part of this recall snapshot");
    if (input.lotId && !campaign.lots.some(value => value.equals(input.lotId))) throw new ApiError(400, "LOT_OUTSIDE_RECALL", "Lot is not part of this recall snapshot");
    const event = await RecallEvent.create({
      organization, campaign: campaign._id, actorUser: req.actor!.userId, action: input.action,
      note: input.note, shipment: input.shipmentId, lot: input.lotId, occurredAt: new Date()
    });
    res.status(201).json({ data: { event } });
  } catch (error) { next(error); }
});
