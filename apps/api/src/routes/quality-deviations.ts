import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { requireOrganizationPermission } from "../middleware/organization-access.js";
import { QualityIncident } from "../models/quality-incident.js";
import { QualityDeviation } from "../models/quality-deviation.js";
import { QualityDeviationEvent } from "../models/quality-deviation-event.js";
import { ApiError } from "../utils/api-error.js";

export const qualityDeviationRouter = Router();
qualityDeviationRouter.use(authenticate);
const read = requireOrganizationPermission("quality:read");
const manage = requireOrganizationPermission("quality:manage");
const pageSchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), status: z.enum(["open","pending_verification","rework_required","closed"]).optional() });
const createSchema = z.object({
  deviationNumber: z.string().trim().min(3).max(50).regex(/^[A-Za-z0-9_-]+$/),
  incidentId: z.string().refine(Types.ObjectId.isValid)
});
const investigationSchema = z.object({
  rootCause: z.string().trim().min(10).max(3000),
  containmentAction: z.string().trim().min(3).max(2000),
  correctiveAction: z.string().trim().min(3).max(2000),
  preventiveAction: z.string().trim().min(3).max(2000),
  actionOwner: z.string().trim().min(2).max(120).optional(),
  dueAt: z.string().datetime().optional()
});
function validId(value: unknown): string {
  if (typeof value !== "string" || !Types.ObjectId.isValid(value)) throw new ApiError(404, "QUALITY_DEVIATION_NOT_FOUND", "Quality deviation not found");
  return value;
}
function duplicate(error: unknown, next: (error: unknown) => void) {
  if ((error as { code?: number }).code === 11000) return next(new ApiError(409, "DEVIATION_ALREADY_EXISTS", "A deviation already exists for this incident or reference in this organization"));
  next(error);
}

qualityDeviationRouter.get("/:organizationId/quality-deviations", read, async (req, res, next) => {
  try {
    const query = pageSchema.parse(req.query);
    const filter: Record<string, unknown> = { organization: req.organizationAccess!.organizationId };
    if (query.status) filter.status = query.status;
    const [items, total] = await Promise.all([
      QualityDeviation.find(filter).populate("incident", "direction observedTemperatureC limitTemperatureC occurredAt disposition")
        .populate("shipment", "reference status").populate("lot", "lotNumber status").populate("createdBy", "displayName email")
        .populate("verifiedBy", "displayName email").sort({ updatedAt: -1 }).skip((query.page - 1) * query.limit).limit(query.limit).lean(),
      QualityDeviation.countDocuments(filter)
    ]);
    res.json({ data: { items, page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } });
  } catch (error) { next(error); }
});

qualityDeviationRouter.post("/:organizationId/quality-deviations", manage, async (req, res, next) => {
  try {
    const input = createSchema.parse(req.body);
    const organization = req.organizationAccess!.organizationId;
    const incident = await QualityIncident.findOne({ _id: input.incidentId, organization, status: "reviewed" }).select("_id shipment lot");
    if (!incident) throw new ApiError(404, "REVIEWED_INCIDENT_NOT_FOUND", "A reviewed quality incident in this organization is required");
    const deviation = await QualityDeviation.create({
      organization, deviationNumber: input.deviationNumber, incident: incident._id,
      shipment: incident.shipment, lot: incident.lot, createdBy: req.actor!.userId, status: "open"
    });
    await QualityDeviationEvent.create({ organization, deviation: deviation._id, actorUser: req.actor!.userId, action: "deviation_created", note: "Quality deviation opened from a reviewed temperature excursion incident.", occurredAt: new Date() });
    res.status(201).json({ data: { deviation } });
  } catch (error) { duplicate(error, next); }
});

qualityDeviationRouter.patch("/:organizationId/quality-deviations/:deviationId/investigation", manage, async (req, res, next) => {
  try {
    const id = validId(req.params.deviationId);
    const input = investigationSchema.parse(req.body);
    const organization = req.organizationAccess!.organizationId;
    const deviation = await QualityDeviation.findOne({ _id: id, organization, status: { $in: ["open", "rework_required"] } });
    if (!deviation) throw new ApiError(409, "DEVIATION_NOT_EDITABLE", "Only open or rework-required deviations can be updated");
    Object.assign(deviation, input, { dueAt: input.dueAt ? new Date(input.dueAt) : undefined, status: "open", submittedBy: undefined, submittedAt: undefined, verifiedBy: undefined, verifiedAt: undefined, verificationOutcome: undefined, verificationNotes: undefined });
    await deviation.save();
    await QualityDeviationEvent.create({ organization, deviation: deviation._id, actorUser: req.actor!.userId, action: "investigation_updated", note: "Investigation and corrective/preventive actions updated.", occurredAt: new Date() });
    res.json({ data: { deviation } });
  } catch (error) { next(error); }
});

qualityDeviationRouter.post("/:organizationId/quality-deviations/:deviationId/submit", manage, async (req, res, next) => {
  try {
    const id = validId(req.params.deviationId), organization = req.organizationAccess!.organizationId;
    const deviation = await QualityDeviation.findOne({ _id: id, organization, status: "open" });
    if (!deviation) throw new ApiError(409, "DEVIATION_NOT_SUBMITTABLE", "Only an open deviation can be submitted");
    if (!deviation.rootCause || !deviation.containmentAction || !deviation.correctiveAction || !deviation.preventiveAction) throw new ApiError(409, "INVESTIGATION_INCOMPLETE", "Complete root cause, containment, corrective and preventive actions before submission");
    deviation.status = "pending_verification"; deviation.submittedBy = new Types.ObjectId(req.actor!.userId); deviation.submittedAt = new Date();
    await deviation.save();
    await QualityDeviationEvent.create({ organization, deviation: deviation._id, actorUser: req.actor!.userId, action: "submitted_for_verification", note: "Investigation submitted for independent effectiveness verification.", occurredAt: new Date() });
    res.json({ data: { deviation } });
  } catch (error) { next(error); }
});

qualityDeviationRouter.post("/:organizationId/quality-deviations/:deviationId/decision", manage, async (req, res, next) => {
  try {
    const id = validId(req.params.deviationId), organization = req.organizationAccess!.organizationId;
    const input = z.object({ outcome: z.enum(["effective", "ineffective"]), notes: z.string().trim().min(10).max(2000) }).parse(req.body);
    const deviation = await QualityDeviation.findOne({ _id: id, organization, status: "pending_verification" });
    if (!deviation) throw new ApiError(409, "DEVIATION_NOT_PENDING", "Deviation is not awaiting verification");
    if (String(deviation.createdBy) === req.actor!.userId || String(deviation.submittedBy) === req.actor!.userId) throw new ApiError(403, "SEPARATION_OF_DUTIES", "The deviation creator or submitter cannot verify their own corrective actions");
    const now = new Date();
    deviation.status = input.outcome === "effective" ? "closed" : "rework_required";
    deviation.verifiedBy = new Types.ObjectId(req.actor!.userId); deviation.verifiedAt = now;
    deviation.verificationOutcome = input.outcome; deviation.verificationNotes = input.notes;
    await deviation.save();
    await QualityDeviationEvent.create({ organization, deviation: deviation._id, actorUser: req.actor!.userId, action: input.outcome === "effective" ? "verification_effective" : "verification_ineffective", note: input.notes, occurredAt: now });
    res.json({ data: { deviation } });
  } catch (error) { next(error); }
});

qualityDeviationRouter.get("/:organizationId/quality-deviations/:deviationId/events", read, async (req, res, next) => {
  try {
    const id = validId(req.params.deviationId), organization = req.organizationAccess!.organizationId;
    const deviation = await QualityDeviation.findOne({ _id: id, organization }).select("_id");
    if (!deviation) throw new ApiError(404, "QUALITY_DEVIATION_NOT_FOUND", "Quality deviation not found");
    const events = await QualityDeviationEvent.find({ organization, deviation: deviation._id }).populate("actorUser", "displayName email").sort({ occurredAt: 1 }).limit(250).lean();
    res.json({ data: { items: events } });
  } catch (error) { next(error); }
});
