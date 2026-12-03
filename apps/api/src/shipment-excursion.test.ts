import {describe,it,expect} from "vitest";
import {summarizeShipmentExcursion} from "./shipment-excursion.js";
describe("shipment excursion snapshot calculations",()=>{
 const profile={minTemperatureC:2,maxTemperatureC:8,maxObservationGapMinutes:60};
 it("calculates peak deviation, continuous observed excursion duration and degree-minutes",()=>{
  const result=summarizeShipmentExcursion([{_id:"1",observedAt:"2026-12-01T00:00:00.000Z",temperatureC:10},{_id:"2",observedAt:"2026-12-01T00:30:00.000Z",temperatureC:12},{_id:"3",observedAt:"2026-12-01T01:00:00.000Z",temperatureC:7}],profile);
  expect(result.excursionObservationCount).toBe(2);expect(result.peakMagnitudeC).toBe(4);expect(result.excursionDurationMinutes).toBe(30);expect(result.degreeMinutes).toBe(90);
 });
 it("records missing-data intervals and does not bridge them into excursion duration",()=>{
  const result=summarizeShipmentExcursion([{_id:"1",observedAt:"2026-12-01T00:00:00.000Z",temperatureC:10},{_id:"2",observedAt:"2026-12-01T02:00:00.000Z",temperatureC:12}],profile);
  expect(result.missingDataIntervals).toHaveLength(1);expect(result.missingDataIntervals[0].durationMinutes).toBe(120);expect(result.excursionDurationMinutes).toBe(0);
 });
 it("returns zero magnitude for in-range observations and handles unordered input deterministically",()=>{
  const result=summarizeShipmentExcursion([{_id:"2",observedAt:"2026-12-01T00:30:00.000Z",temperatureC:5},{_id:"1",observedAt:"2026-12-01T00:00:00.000Z",temperatureC:4}],profile);
  expect(result.excursionObservationCount).toBe(0);expect(result.peakMagnitudeC).toBe(0);expect(result.observationCount).toBe(2);
 });
});
