import { Router } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { authenticate } from "../middleware/authenticate.js";
import { requireOrganizationPermission } from "../middleware/organization-access.js";
import { Shipment } from "../models/shipment.js";
import { TemperatureObservation } from "../models/temperature-observation.js";
import { QualityIncident } from "../models/quality-incident.js";
import { deriveOperationsMetrics } from "../domain/operations-analytics.js";
import { ApiError } from "../utils/api-error.js";

export const operationsAnalyticsRouter = Router();
operationsAnalyticsRouter.use(authenticate);
const read = requireOrganizationPermission("analytics:read");
const dateRange = z.object({ from: z.string().datetime().optional(), to: z.string().datetime().optional() });

operationsAnalyticsRouter.get("/:organizationId/operations-analytics", read, async (req, res, next) => {
  try {
    const query = dateRange.parse(req.query);
    const to = query.to ? new Date(query.to) : new Date();
    const from = query.from ? new Date(query.from) : new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
    if (from >= to) throw new ApiError(400, "INVALID_DATE_RANGE", "The start of the reporting period must be before its end");
    if (to.getTime() - from.getTime() > 366 * 24 * 60 * 60 * 1000) throw new ApiError(400, "DATE_RANGE_TOO_LARGE", "Analytics periods cannot exceed 366 days");
    const organization = new Types.ObjectId(req.organizationAccess!.organizationId);
    const [shipmentRows, temperatureRows, incidentRows, shipmentTrend, temperatureTrend] = await Promise.all([
      Shipment.aggregate([
        { $match: { organization, plannedPickupAt: { $gte: from, $lt: to } } },
        { $group: {
          _id: null, totalShipments: { $sum: 1 },
          deliveredShipments: { $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] } },
          lateDeliveries: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "delivered"] }, { $gt: ["$deliveredAt", "$expectedDeliveryAt"] }] }, 1, 0] } },
          inTransitShipments: { $sum: { $cond: [{ $eq: ["$status", "in_transit"] }, 1, 0] } },
          cancelledShipments: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
          averageDeliveryVarianceHours: { $avg: { $cond: [{ $eq: ["$status", "delivered"] }, { $divide: [{ $subtract: ["$deliveredAt", "$expectedDeliveryAt"] }, 3600000] }, null] } },
          averageTransitHours: { $avg: { $cond: [{ $and: [{ $eq: ["$status", "delivered"] }, { $ne: ["$actualPickupAt", null] }] }, { $divide: [{ $subtract: ["$deliveredAt", "$actualPickupAt"] }, 3600000] }, null] } }
        } }
      ]),
      TemperatureObservation.aggregate([
        { $match: { organization, observedAt: { $gte: from, $lt: to } } },
        { $group: { _id: null, temperatureObservations: { $sum: 1 }, temperatureExcursions: { $sum: { $cond: ["$withinRange", 0, 1] } } } }
      ]),
      QualityIncident.aggregate([
        { $match: { organization, occurredAt: { $gte: from, $lt: to } } },
        { $group: {
          _id: null, qualityIncidents: { $sum: 1 },
          openQualityIncidents: { $sum: { $cond: [{ $eq: ["$status", "open"] }, 1, 0] } },
          releasedIncidents: { $sum: { $cond: [{ $eq: ["$disposition", "released"] }, 1, 0] } }
        } }
      ]),
      Shipment.aggregate([
        { $match: { organization, plannedPickupAt: { $gte: from, $lt: to } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$plannedPickupAt", timezone: "UTC" } }, shipments: { $sum: 1 }, delivered: { $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] } }, late: { $sum: { $cond: [{ $and: [{ $eq: ["$status", "delivered"] }, { $gt: ["$deliveredAt", "$expectedDeliveryAt"] }] }, 1, 0] } } } },
        { $sort: { _id: 1 } }
      ]),
      TemperatureObservation.aggregate([
        { $match: { organization, observedAt: { $gte: from, $lt: to } } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$observedAt", timezone: "UTC" } }, observations: { $sum: 1 }, excursions: { $sum: { $cond: ["$withinRange", 0, 1] } } } },
        { $sort: { _id: 1 } }
      ])
    ]);
    const shipments = shipmentRows[0] ?? {};
    const temperatures = temperatureRows[0] ?? {};
    const incidents = incidentRows[0] ?? {};
    const metrics = deriveOperationsMetrics({
      totalShipments: shipments.totalShipments ?? 0,
      deliveredShipments: shipments.deliveredShipments ?? 0,
      lateDeliveries: shipments.lateDeliveries ?? 0,
      inTransitShipments: shipments.inTransitShipments ?? 0,
      cancelledShipments: shipments.cancelledShipments ?? 0,
      averageDeliveryVarianceHours: shipments.averageDeliveryVarianceHours ?? null,
      averageTransitHours: shipments.averageTransitHours ?? null,
      temperatureObservations: temperatures.temperatureObservations ?? 0,
      temperatureExcursions: temperatures.temperatureExcursions ?? 0,
      qualityIncidents: incidents.qualityIncidents ?? 0,
      openQualityIncidents: incidents.openQualityIncidents ?? 0,
      releasedIncidents: incidents.releasedIncidents ?? 0
    });
    const trendMap = new Map<string, { month: string; shipments: number; delivered: number; late: number; observations: number; excursions: number }>();
    for (const row of shipmentTrend) trendMap.set(row._id, { month: row._id, shipments: row.shipments, delivered: row.delivered, late: row.late, observations: 0, excursions: 0 });
    for (const row of temperatureTrend) {
      const existing = trendMap.get(row._id) ?? { month: row._id, shipments: 0, delivered: 0, late: 0, observations: 0, excursions: 0 };
      existing.observations = row.observations;
      existing.excursions = row.excursions;
      trendMap.set(row._id, existing);
    }
    res.json({ data: { period: { from: from.toISOString(), to: to.toISOString() }, metrics, trend: [...trendMap.values()].sort((a, b) => a.month.localeCompare(b.month)), interpretation: { deliveryCohort: "Shipments are grouped by planned pickup date; delivery rates use delivered shipments in that cohort.", temperatureCoverage: "Excursion rate is observation-based, not time-weighted. Shipments without recorded observations are not represented in the temperature denominator.", scope: "Operational management metrics only; not a validated regulatory or quality-system report." } } });
  } catch (error) { next(error); }
});
