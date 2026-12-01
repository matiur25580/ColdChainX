import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import request from "supertest";
import { app } from "./app.js";
import { env } from "./config/env.js";
import { User } from "./models/user.js";
import { Organization } from "./models/organization.js";
import { Membership } from "./models/membership.js";
import { RefreshSession } from "./models/refresh-session.js";
import { Facility } from "./models/facility.js";
import { Product } from "./models/product.js";
import { InventoryLot } from "./models/inventory-lot.js";
import { createAccessToken } from "./services/auth-tokens.js";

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
  await Promise.all([User.syncIndexes(), Organization.syncIndexes(), Membership.syncIndexes(), RefreshSession.syncIndexes(), Facility.syncIndexes(), Product.syncIndexes(), InventoryLot.syncIndexes()]);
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
    const created = await request(app).post("/api/v1/organizations").set("Authorization", `Bearer ${ownerToken}`).send({ name: "Northstar Pharma Logistics" });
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
    const created = await request(app).post("/api/v1/organizations").set("Authorization", `Bearer ${ownerToken}`).send({ name: "Central Cold Storage" });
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

  it("isolates facilities, products and lots by tenant and validates cross-record ownership", async () => {
    const owner = await register("registry-owner@coldchain.example", "Registry Owner");
    const outsider = await register("registry-outsider@coldchain.example", "Outside Partner");
    const ownerToken = owner.body.data.accessToken as string;
    const outsiderToken = outsider.body.data.accessToken as string;
    const org = await request(app).post("/api/v1/organizations").set("Authorization", `Bearer ${ownerToken}`).send({ name: "Northstar Distribution" });
    const organizationId = org.body.data.organization.id as string;
    const root = `/api/v1/organizations/${organizationId}`;
    const facility = await request(app).post(root + "/facilities").set("Authorization", `Bearer ${ownerToken}`).send({ facilityCode: "WH-NORTH", name: "North Cold Store", type: "cold_storage", address: { city: "Kolkata", country: "IN" }, minTemperatureC: -25, maxTemperatureC: 8 });
    expect(facility.status).toBe(201);
    const invalidFacility = await request(app).post(root + "/facilities").set("Authorization", `Bearer ${ownerToken}`).send({ facilityCode: "WH-BAD", name: "Invalid Cold Store", type: "cold_storage", minTemperatureC: 8, maxTemperatureC: -25 });
    expect(invalidFacility.status).toBe(400);
    const product = await request(app).post(root + "/products").set("Authorization", `Bearer ${ownerToken}`).send({ sku: "VAX-001", name: "Temperature Controlled Vaccine", category: "vaccine", minStorageTempC: 2, maxStorageTempC: 8, unitOfMeasure: "DOSE" });
    expect(product.status).toBe(201);
    const lot = await request(app).post(root + "/lots").set("Authorization", `Bearer ${ownerToken}`).send({ productId: product.body.data.product._id, facilityId: facility.body.data.facility._id, lotNumber: "LOT-2026-01", expiryDate: "2027-12-31T00:00:00.000Z", quantity: 500, unitOfMeasure: "DOSE" });
    expect(lot.status).toBe(201);
    const foreign = await request(app).get(root + "/lots").set("Authorization", `Bearer ${outsiderToken}`);
    expect(foreign.status).toBe(404);
    const invalidReference = await request(app).post(root + "/lots").set("Authorization", `Bearer ${ownerToken}`).send({ productId: product.body.data.product._id, facilityId: new mongoose.Types.ObjectId().toString(), lotNumber: "LOT-FOREIGN", expiryDate: "2027-12-31T00:00:00.000Z", quantity: 1, unitOfMeasure: "DOSE" });
    expect(invalidReference.status).toBe(400);
    const unitMismatch = await request(app).post(root + "/lots").set("Authorization", `Bearer ${ownerToken}`).send({ productId: product.body.data.product._id, facilityId: facility.body.data.facility._id, lotNumber: "LOT-UNIT", expiryDate: "2027-12-31T00:00:00.000Z", quantity: 1, unitOfMeasure: "BOX" });
    expect(unitMismatch.status).toBe(400);
    const listed = await request(app).get(root + "/lots").set("Authorization", `Bearer ${ownerToken}`);
    expect(listed.status).toBe(200);
    expect(listed.body.data.items).toHaveLength(1);
  });

  it("enforces organization-level unique facility codes, product SKUs and lot identifiers", async () => {
    const owner = await User.create({ email: "registry-unique@coldchain.example", displayName: "Registry Owner", passwordHash: "test-only-hash" });
    const token = createAccessToken(owner.id);
    const org = await request(app).post("/api/v1/organizations").set("Authorization", `Bearer ${token}`).send({ name: "Unique Inventory Organization" });
    const root = `/api/v1/organizations/${org.body.data.organization.id}`;
    const facilityPayload = { facilityCode: "FAC-1", name: "Main Warehouse", type: "warehouse" };
    const facility = await request(app).post(root + "/facilities").set("Authorization", `Bearer ${token}`).send(facilityPayload);
    expect(facility.status).toBe(201);
    expect((await request(app).post(root + "/facilities").set("Authorization", `Bearer ${token}`).send({ ...facilityPayload, name: "Duplicate Warehouse" })).status).toBe(409);
    const productPayload = { sku: "SKU-1", name: "Nutrition Product", category: "food", minStorageTempC: 2, maxStorageTempC: 8, unitOfMeasure: "KG" };
    const product = await request(app).post(root + "/products").set("Authorization", `Bearer ${token}`).send(productPayload);
    expect(product.status).toBe(201);
    expect((await request(app).post(root + "/products").set("Authorization", `Bearer ${token}`).send({ ...productPayload, name: "Duplicate SKU" })).status).toBe(409);
    const lotPayload = { productId: product.body.data.product._id, facilityId: facility.body.data.facility._id, lotNumber: "LOT-UNIQUE-1", expiryDate: "2027-12-31T00:00:00.000Z", quantity: 50, unitOfMeasure: "KG" };
    expect((await request(app).post(root + "/lots").set("Authorization", `Bearer ${token}`).send(lotPayload)).status).toBe(201);
    expect((await request(app).post(root + "/lots").set("Authorization", `Bearer ${token}`).send(lotPayload)).status).toBe(409);
  });

});
