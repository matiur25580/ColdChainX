import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { User } from "./models/user.js";
import { Organization } from "./models/organization.js";
import { Membership } from "./models/membership.js";
import { RefreshSession } from "./models/refresh-session.js";

const origin = env.CLIENT_ORIGIN;
async function register(email: string, displayName: string) {
  return request(app).post("/api/v1/auth/register").send({ email, displayName, password: "ColdChainSecurePass123" });
}
function cookieFrom(response: { headers: { "set-cookie"?: string[] } }): string {
  const header = response.headers["set-cookie"];
  if (!header?.[0]) throw new Error("Expected refresh cookie");
  return header[0].split(";")[0];
}
beforeAll(async () => {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 10000 });
});
beforeEach(async () => {
  await mongoose.connection.dropDatabase();
  await Promise.all([User.syncIndexes(), Organization.syncIndexes(), Membership.syncIndexes(), RefreshSession.syncIndexes()]);
});
afterAll(async () => { await mongoose.disconnect(); });

describe("ColdChainX identity and tenant access", () => {
  it("rotates refresh tokens and invalidates a reused token family", async () => {
    const registration = await register("owner@northstar.example", "Northstar Owner");
    expect(registration.status).toBe(201);
    expect(registration.body.data.user.passwordHash).toBeUndefined();
    const originalCookie = cookieFrom(registration);
    const rotated = await request(app).post("/api/v1/auth/refresh").set("Origin", origin).set("Cookie", originalCookie);
    expect(rotated.status).toBe(200);
    const replacementCookie = cookieFrom(rotated);
    const replay = await request(app).post("/api/v1/auth/refresh").set("Origin", origin).set("Cookie", originalCookie);
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe("REFRESH_REUSE_DETECTED");
    const replacementAfterReplay = await request(app).post("/api/v1/auth/refresh").set("Origin", origin).set("Cookie", replacementCookie);
    expect(replacementAfterReplay.status).toBe(401);
  });

  it("creates an owner membership and prevents cross-tenant organization access", async () => {
    const owner = await register("owner@shipper.example", "Shipper Owner");
    const outsider = await register("user@carrier.example", "Carrier User");
    const ownerToken = owner.body.data.accessToken as string;
    const outsiderToken = outsider.body.data.accessToken as string;
    const created = await request(app).post("/api/v1/organizations").set("Authorization", `Bearer ${ownerToken}").send({ name: "Northstar Pharma Logistics" });
    expect(created.status).toBe(201);
    const organizationId = created.body.data.organization.id as string;
    const ownerView = await request(app).get(`/api/v1/organizations/${organizationId}`).set("Authorization", `Bearer ${ownerToken}`);
    expect(ownerView.status).toBe(200);
    expect(ownerView.body.data.role).toBe("owner");
    const crossTenant = await request(app).get(`/api/v1/organizations/${organizationId}`).set("Authorization", `Bearer ${outsiderToken}`);
    expect(crossTenant.status).toBe(404);
  });

  it("enforces role boundaries and protects the final owner", async () => {
    const owner = await register("owner@warehouse.example", "Warehouse Owner");
    const dispatcher = await register("dispatcher@warehouse.example", "Dispatcher");
    const ownerToken = owner.body.data.accessToken as string;
    const dispatcherToken = dispatcher.body.data.accessToken as string;
    const created = await request(app).post("/api/v1/organizations").set("Authorization", `Bearer ${ownerToken}").send({ name: "Central Cold Storage" });
    const organizationId = created.body.data.organization.id as string;
    const added = await request(app).post(`/api/v1/organizations/${organizationId}/members`)
      .set("Authorization", `Bearer ${ownerToken}`).send({ email: "dispatcher@warehouse.example", role: "dispatcher" });
    expect(added.status).toBe(201);
    const denied = await request(app).get(`/api/v1/organizations/${organizationId}/members`).set("Authorization", `Bearer ${dispatcherToken}`);
    expect(denied.status).toBe(403);
    const ownerMembers = await request(app).get(`/api/v1/organizations/${organizationId}/members`).set("Authorization", `Bearer ${ownerToken}`);
    const ownerMembership = ownerMembers.body.data.find((item: { role: string }) => item.role === "owner");
    const removeOwner = await request(app).delete(`/api/v1/organizations/${organizationId}/members/${ownerMembership._id}`).set("Authorization", `Bearer ${ownerToken}`);
    expect(removeOwner.status).toBe(409);
    expect(removeOwner.body.error.code).toBe("OWNER_TRANSFER_REQUIRED");
  });

  it("enforces normalized email uniqueness in MongoDB", async () => {
    expect((await register("duplicate@coldchain.example", "First Account")).status).toBe(201);
    const duplicate = await register("DUPLICATE@COLDCHAIN.EXAMPLE", "Second Account");
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe("EMAIL_EXISTS");
  });
});
