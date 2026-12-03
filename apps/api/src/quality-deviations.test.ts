import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { QualityDeviation } from "./models/quality-deviation.js";
import { QualityDeviationEvent } from "./models/quality-deviation-event.js";

describe("quality deviation governance schemas", () => {
  const ids = () => ({ organization: new Types.ObjectId(), incident: new Types.ObjectId(), shipment: new Types.ObjectId(), lot: new Types.ObjectId(), createdBy: new Types.ObjectId() });
  it("requires complete investigation before verification", async () => {
    const item = new QualityDeviation({ ...ids(), deviationNumber: "DEV-001", status: "pending_verification" });
    await expect(item.validate()).rejects.toThrow(/complete investigation/i);
  });
  it("requires independently attributed effective verification before closure", async () => {
    const item = new QualityDeviation({ ...ids(), deviationNumber: "DEV-002", status: "closed" });
    await expect(item.validate()).rejects.toThrow(/independent verification/i);
  });
  it("accepts a fully attributed closed deviation", async () => {
    const item = new QualityDeviation({ ...ids(), deviationNumber: "DEV-003", status: "closed", rootCause: "Packaging seal integrity failure", containmentAction: "Segregated affected shipment", correctiveAction: "Replaced seal inspection process", preventiveAction: "Added a documented dual-check", submittedBy: new Types.ObjectId(), submittedAt: new Date(), verifiedBy: new Types.ObjectId(), verifiedAt: new Date(), verificationOutcome: "effective", verificationNotes: "Effectiveness confirmed through independent record review" });
    await expect(item.validate()).resolves.toBeUndefined();
  });
  it("defines append-only event actions", () => {
    const item = new QualityDeviationEvent({ ...ids(), deviation: new Types.ObjectId(), actorUser: new Types.ObjectId(), action: "deviation_created", note: "Deviation created", occurredAt: new Date() });
    expect(item.action).toBe("deviation_created");
    expect(item.validateSync()).toBeFalsy();
  });
});
