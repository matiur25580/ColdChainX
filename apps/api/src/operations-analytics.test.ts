import { describe, expect, it } from "vitest";
import { deriveOperationsMetrics } from "./domain/operations-analytics.js";

describe("deriveOperationsMetrics", () => {
  it("calculates rates using the correct denominators", () => {
    const result = deriveOperationsMetrics({
      totalShipments: 10, deliveredShipments: 8, lateDeliveries: 2, inTransitShipments: 1, cancelledShipments: 1,
      averageDeliveryVarianceHours: 1.236, averageTransitHours: 5.678,
      temperatureObservations: 20, temperatureExcursions: 3, qualityIncidents: 2, openQualityIncidents: 1, releasedIncidents: 1
    });
    expect(result.onTimeDeliveryRatePct).toBe(75);
    expect(result.lateDeliveryRatePct).toBe(25);
    expect(result.temperatureExcursionObservationRatePct).toBe(15);
    expect(result.qualityIncidentRatePerShipmentPct).toBe(20);
    expect(result.averageDeliveryVarianceHours).toBe(1.24);
    expect(result.averageTransitHours).toBe(5.68);
  });

  it("returns zero rates and null averages for empty periods", () => {
    const result = deriveOperationsMetrics({
      totalShipments: 0, deliveredShipments: 0, lateDeliveries: 0, inTransitShipments: 0, cancelledShipments: 0,
      averageDeliveryVarianceHours: null, averageTransitHours: null,
      temperatureObservations: 0, temperatureExcursions: 0, qualityIncidents: 0, openQualityIncidents: 0, releasedIncidents: 0
    });
    expect(result.onTimeDeliveryRatePct).toBe(0);
    expect(result.temperatureExcursionObservationRatePct).toBe(0);
    expect(result.averageDeliveryVarianceHours).toBeNull();
    expect(result.averageTransitHours).toBeNull();
  });
});
