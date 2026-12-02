export interface OperationsAggregate {
  totalShipments: number;
  deliveredShipments: number;
  lateDeliveries: number;
  inTransitShipments: number;
  cancelledShipments: number;
  averageDeliveryVarianceHours: number | null;
  averageTransitHours: number | null;
  temperatureObservations: number;
  temperatureExcursions: number;
  qualityIncidents: number;
  openQualityIncidents: number;
  releasedIncidents: number;
}

export function deriveOperationsMetrics(value: OperationsAggregate) {
  const safeRate = (numerator: number, denominator: number) => denominator > 0 ? Number(((numerator / denominator) * 100).toFixed(1)) : 0;
  return {
    ...value,
    onTimeDeliveryRatePct: safeRate(value.deliveredShipments - value.lateDeliveries, value.deliveredShipments),
    lateDeliveryRatePct: safeRate(value.lateDeliveries, value.deliveredShipments),
    temperatureExcursionObservationRatePct: safeRate(value.temperatureExcursions, value.temperatureObservations),
    qualityIncidentRatePerShipmentPct: safeRate(value.qualityIncidents, value.totalShipments),
    averageDeliveryVarianceHours: value.averageDeliveryVarianceHours === null ? null : Number(value.averageDeliveryVarianceHours.toFixed(2)),
    averageTransitHours: value.averageTransitHours === null ? null : Number(value.averageTransitHours.toFixed(2))
  };
}
