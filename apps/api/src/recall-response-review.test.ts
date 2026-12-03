import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import { RecallResponseReview } from "./models/recall-response-review.js";

describe("Recall response review schema", () => {
  const base = () => ({
    organization: new Types.ObjectId(),
    campaign: new Types.ObjectId(),
    event: new Types.ObjectId(),
    reviewerUser: new Types.ObjectId(),
    decision: "accepted" as const,
    reviewNote: "Evidence reference and response scope were independently checked.",
    reviewedAt: new Date()
  });

  it("accepts a complete independent review record", () => {
    const review = new RecallResponseReview(base());
    expect(review.validateSync()).toBeUndefined();
  });

  it("requires a meaningful review note", () => {
    const review = new RecallResponseReview({ ...base(), reviewNote: "OK" });
    expect(review.validateSync()?.errors.reviewNote).toBeDefined();
  });

  it("rejects decisions outside the controlled review vocabulary", () => {
    const review = new RecallResponseReview({ ...base(), decision: "approved" });
    expect(review.validateSync()?.errors.decision).toBeDefined();
  });
});
