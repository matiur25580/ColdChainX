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
import { Shipment } from "./models/shipment.js";
import { ShipmentPartnerGrant } from "./models/shipment-partner-grant.js";
import { ShipmentCustodyEvent } from "./models/shipment-custody-event.js";
import { TemperatureObservation } from "./models/temperature-observation.js";
import { QualityIncident } from "./models/quality-incident.js";
import { QualityAuditEvent } from "./models/quality-audit-event.js";
import { RecallCampaign } from "./models/recall-campaign.js";
import { RecallEvent } from "./models/recall-event.js";
import { ShipmentHandlingProfile } from "./models/shipment-handling-profile.js";
import { ShipmentExcursionCase } from "./models/shipment-excursion-case.js";
import { ShipmentExcursionDecision } from "./models/shipment-excursion-decision.js";
import { ShipmentExcursionEvent } from "./models/shipment-excursion-event.js";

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
  await Promise.all([User.syncIndexes(), Organization.syncIndexes(), Membership.syncIndexes(), RefreshSession.syncIndexes(), Facility.syncIndexes(), Product.syncIndexes(), InventoryLot.syncIndexes(), Shipment.syncIndexes(), ShipmentPartnerGrant.syncIndexes(), ShipmentCustodyEvent.syncIndexes(), TemperatureObservation.syncIndexes(), QualityIncident.syncIndexes(), QualityAuditEvent.syncIndexes(), RecallCampaign.syncIndexes(), RecallEvent.syncIndexes(), ShipmentHandlingProfile.syncIndexes(), ShipmentExcursionCase.syncIndexes(), ShipmentExcursionDecision.syncIndexes(), ShipmentExcursionEvent.syncIndexes()]);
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


  it("grants a carrier scoped shipment access and appends custody events", async () => {
    const shipperUser = await User.create({email:"shipper-m4@coldchain.example",displayName:"Shipper Operator",passwordHash:"test-only-hash"});
    const carrierUser = await User.create({email:"carrier-m4@coldchain.example",displayName:"Carrier Operator",passwordHash:"test-only-hash"});
    const shipperToken = createAccessToken(shipperUser.id), carrierToken = createAccessToken(carrierUser.id);
    const so = await request(app).post("/api/v1/organizations").set("Authorization", `Bearer ${shipperToken}`).send({name:"M4 Shipper"});
    const co = await request(app).post("/api/v1/organizations").set("Authorization", `Bearer ${carrierToken}`).send({name:"M4 Carrier"});
    const shipperOrg=so.body.data.organization.id as string, carrierOrg=co.body.data.organization.id as string;
    const root=`/api/v1/organizations/${shipperOrg}`, auth={Authorization:`Bearer ${shipperToken}`};
    const origin=await request(app).post(root+"/facilities").set(auth).send({facilityCode:"M4-ORIGIN",name:"Origin Store",type:"cold_storage"});
    const dest=await request(app).post(root+"/facilities").set(auth).send({facilityCode:"M4-DEST",name:"Destination",type:"warehouse"});
    const product=await request(app).post(root+"/products").set(auth).send({sku:"M4-VAX",name:"Vaccine",category:"vaccine",minStorageTempC:2,maxStorageTempC:8,unitOfMeasure:"DOSE"});
    const lot=await request(app).post(root+"/lots").set(auth).send({productId:product.body.data.product._id,facilityId:origin.body.data.facility._id,lotNumber:"M4-LOT",expiryDate:"2028-12-31T00:00:00.000Z",quantity:200,unitOfMeasure:"DOSE"});
    const created=await request(app).post(root+"/shipments").set(auth).send({reference:"M4-SHIP",productId:product.body.data.product._id,lotId:lot.body.data.lot._id,originFacilityId:origin.body.data.facility._id,destinationFacilityId:dest.body.data.facility._id,quantity:50,plannedPickupAt:"2027-01-01T09:00:00.000Z",expectedDeliveryAt:"2027-01-02T09:00:00.000Z",temperatureMinC:2,temperatureMaxC:8});
    expect(created.status).toBe(201);
    const id=created.body.data.shipment._id as string;
    const grant=await request(app).post(root+`/shipments/${id}/partners`).set(auth).send({partnerOrganizationId:carrierOrg,permissions:["shipment:read","custody:record"]});
    expect(grant.status).toBe(201);
    const partnerRoot=`/api/v1/organizations/${carrierOrg}`;
    const list=await request(app).get(partnerRoot+"/partner-shipments").set("Authorization",`Bearer ${carrierToken}`);
    expect(list.status).toBe(200);expect(list.body.data.items).toHaveLength(1);
    const event=await request(app).post(partnerRoot+`/partner-shipments/${id}/custody`).set("Authorization",`Bearer ${carrierToken}`).send({eventType:"pickup",occurredAt:"2027-01-01T10:00:00.000Z",location:"Origin bay",temperatureC:4});
    expect(event.status).toBe(201);
    const reservedLot = await InventoryLot.findById(lot.body.data.lot._id);
    expect(reservedLot?.reservedQuantity).toBe(50);
    const statusRoot = root + `/shipments/${id}/status`;
    expect((await request(app).patch(statusRoot).set(auth).send({status:"planned"})).status).toBe(200);
    expect((await request(app).patch(statusRoot).set(auth).send({status:"ready"})).status).toBe(200);
    expect((await request(app).patch(statusRoot).set(auth).send({status:"in_transit"})).status).toBe(200);
    expect((await request(app).patch(statusRoot).set(auth).send({status:"delivered"})).status).toBe(200);
    const consumedLot = await InventoryLot.findById(lot.body.data.lot._id);
    expect(consumedLot?.quantity).toBe(150);
    expect(consumedLot?.reservedQuantity).toBe(0);
    const custody=await request(app).get(root+`/shipments/${id}/custody`).set(auth);
    expect(custody.status).toBe(200);expect(custody.body.data.events).toHaveLength(3);
    expect(custody.body.data.events.some((item: {actorOrganization:{_id:string}})=>item.actorOrganization._id===carrierOrg)).toBe(true);
  });

  it("rejects invalid shipment transitions and partner custody after grant revocation", async () => {
    const shipper=await User.create({email:"shipper-transition@coldchain.example",displayName:"Shipper",passwordHash:"test-only-hash"}),carrier=await User.create({email:"carrier-transition@coldchain.example",displayName:"Carrier",passwordHash:"test-only-hash"});
    const st=createAccessToken(shipper.id),ct=createAccessToken(carrier.id);
    const so=await request(app).post("/api/v1/organizations").set("Authorization",`Bearer ${st}`).send({name:"Transition Shipper"});
    const co=await request(app).post("/api/v1/organizations").set("Authorization",`Bearer ${ct}`).send({name:"Transition Carrier"});
    const org=so.body.data.organization.id as string,partner=co.body.data.organization.id as string,root=`/api/v1/organizations/${org}`,auth={Authorization:`Bearer ${st}`};
    const a=await request(app).post(root+"/facilities").set(auth).send({facilityCode:"TR-A",name:"Origin",type:"warehouse"});
    const b=await request(app).post(root+"/facilities").set(auth).send({facilityCode:"TR-B",name:"Destination",type:"warehouse"});
    const p=await request(app).post(root+"/products").set(auth).send({sku:"TR-SKU",name:"Food",category:"food",minStorageTempC:1,maxStorageTempC:5,unitOfMeasure:"KG"});
    const l=await request(app).post(root+"/lots").set(auth).send({productId:p.body.data.product._id,facilityId:a.body.data.facility._id,lotNumber:"TR-LOT",expiryDate:"2028-12-31T00:00:00.000Z",quantity:10,unitOfMeasure:"KG"});
    const s=await request(app).post(root+"/shipments").set(auth).send({reference:"TR-SHIP",productId:p.body.data.product._id,lotId:l.body.data.lot._id,originFacilityId:a.body.data.facility._id,destinationFacilityId:b.body.data.facility._id,quantity:2,plannedPickupAt:"2027-02-01T09:00:00.000Z",expectedDeliveryAt:"2027-02-02T09:00:00.000Z",temperatureMinC:1,temperatureMaxC:5});
    const id=s.body.data.shipment._id as string;
    expect((await request(app).patch(root+`/shipments/${id}/status`).set(auth).send({status:"in_transit"})).status).toBe(409);
    expect((await request(app).post(root+`/shipments/${id}/partners`).set(auth).send({partnerOrganizationId:partner,permissions:["shipment:read","custody:record"]})).status).toBe(201);
    expect((await request(app).patch(root+`/shipments/${id}/partners/${partner}`).set(auth).send({})).status).toBe(200);
    const denied=await request(app).post(`/api/v1/organizations/${partner}/partner-shipments/${id}/custody`).set("Authorization",`Bearer ${ct}`).send({eventType:"pickup",occurredAt:"2027-02-01T10:00:00.000Z"});
    expect(denied.status).toBe(404);
  });

  it("snapshots tenant-owned recall impact, enforces action scope and verifies persisted operations analytics", async () => {
    const ownerUser = await User.create({ email: "m8-recall-owner@coldchain.example", displayName: "Recall Owner", passwordHash: "integration-test-password-hash" });
    const outsiderUser = await User.create({ email: "m8-recall-outsider@coldchain.example", displayName: "Outside Operator", passwordHash: "integration-test-password-hash" });
    const reviewerUser = await User.create({ email: "m10-independent-reviewer@coldchain.example", displayName: "Independent Quality Reviewer", passwordHash: "integration-test-password-hash" });
    const ownerOrganization = await Organization.create({ name: "M8 Recall Logistics", slug: "m8-recall-logistics" });
    const outsiderOrganization = await Organization.create({ name: "Outside Recall Organization", slug: "outside-recall-organization" });
    await Membership.create({ user: ownerUser._id, organization: ownerOrganization._id, role: "owner", status: "active" });
    await Membership.create({ user: outsiderUser._id, organization: outsiderOrganization._id, role: "owner", status: "active" });
    await Membership.create({ user: reviewerUser._id, organization: ownerOrganization._id, role: "quality_reviewer", status: "active" });
    const ownerToken = createAccessToken(ownerUser.id);
    const outsiderToken = createAccessToken(outsiderUser.id);
    const reviewerToken = createAccessToken(reviewerUser.id);
    const organizationId = ownerOrganization.id;
    const organization = new mongoose.Types.ObjectId(organizationId);
    const userId = ownerUser._id;
    const origin = await Facility.create({ organization, facilityCode: "M8-ORIGIN", name: "Origin Cold Store", type: "cold_storage" });
    const destination = await Facility.create({ organization, facilityCode: "M8-DEST", name: "Destination Depot", type: "distribution_center" });
    const product = await Product.create({ organization, sku: "M8-VACCINE", name: "Temperature Controlled Product", category: "vaccine", minStorageTempC: 2, maxStorageTempC: 8, unitOfMeasure: "DOSE" });
    const lot = await InventoryLot.create({ organization, product: product._id, facility: origin._id, lotNumber: "M8-LOT-001", expiryDate: new Date("2028-12-31T00:00:00.000Z"), quantity: 100, reservedQuantity: 0, unitOfMeasure: "DOSE", status: "released" });
    const shipment = await Shipment.create({ organization, reference: "M8-SHIP-001", product: product._id, lot: lot._id, originFacility: origin._id, destinationFacility: destination._id, status: "delivered", quantity: 20, unitOfMeasure: "DOSE", plannedPickupAt: new Date("2027-01-10T08:00:00.000Z"), expectedDeliveryAt: new Date("2027-01-11T08:00:00.000Z"), actualPickupAt: new Date("2027-01-10T09:00:00.000Z"), deliveredAt: new Date("2027-01-12T09:00:00.000Z"), temperatureMinC: 2, temperatureMaxC: 8 });
    const base = `/api/v1/organizations/${organizationId}`;
    const auth = { Authorization: `Bearer ${ownerToken}` };
    const recall = await request(app).post(base + "/recalls").set(auth).send({ recallNumber: "M8-RECALL-001", productId: String(product._id), lotIds: [String(lot._id)], severity: "high", source: "internal_quality", reason: "Quality review identified a potential temperature handling concern." });
    expect(recall.status).toBe(201);
    expect(recall.body.data.impactedLotCount).toBe(1);
    expect(recall.body.data.impactedShipmentCount).toBe(1);
    const campaignId = String(recall.body.data.campaign._id);
    expect((await request(app).patch(base + `/recalls/${campaignId}/status`).set(auth).send({ status: "active" })).status).toBe(200);
    const invalidAction = await request(app).post(base + `/recalls/${campaignId}/actions`).set(auth).send({ action: "shipment_hold_confirmed", note: "Attempted to attach an unrelated shipment.", shipmentId: new mongoose.Types.ObjectId().toString() });
    expect(invalidAction.status).toBe(400);
    const missingTarget = await request(app).post(base + `/recalls/${campaignId}/actions`).set(auth).send({ action: "shipment_hold_confirmed", note: "Missing shipment reference." });
    expect(missingTarget.status).toBe(400);
    const action = await request(app).post(base + `/recalls/${campaignId}/actions`).set(auth).send({ action: "shipment_hold_confirmed", note: "Operator recorded a hold confirmation for the affected shipment.", shipmentId: String(shipment._id) });
    expect(action.status).toBe(201);
    const incomplete = await request(app).patch(base + `/recalls/${campaignId}/status`).set(auth).send({ status: "closed", closureSummary: "Attempted closure before the impacted inventory lot was reconciled." });
    expect(incomplete.status).toBe(409);
    expect(incomplete.body.error.code).toBe("RECALL_RESPONSE_INCOMPLETE");
    const secured = await request(app).post(base + `/recalls/${campaignId}/actions`).set(auth).send({ action: "inventory_secured", note: "Warehouse operator recorded the affected lot as secured.", lotId: String(lot._id) });
    expect(secured.status).toBe(201);
    const reviewerAuth = { Authorization: `Bearer ${reviewerToken}` };
    const reviewedShipment = await request(app).post(base + `/recalls/${campaignId}/response-reviews/${action.body.data.event._id}`).set(reviewerAuth)
      .send({ decision: "accepted", reviewNote: "Shipment hold evidence and affected shipment scope independently verified." });
    expect(reviewedShipment.status).toBe(201);
    const reviewedLot = await request(app).post(base + `/recalls/${campaignId}/response-reviews/${secured.body.data.event._id}`).set(reviewerAuth)
      .send({ decision: "accepted", reviewNote: "Inventory security evidence and affected lot scope independently verified." });
    expect(reviewedLot.status).toBe(201);
    const selfReview = await request(app).post(base + `/recalls/${campaignId}/response-reviews/${action.body.data.event._id}`).set(auth)
      .send({ decision: "accepted", reviewNote: "Owner cannot independently review their own response." });
    expect(selfReview.status).toBe(409);
    expect(selfReview.body.error.code).toBe("RESPONSE_REVIEW_SEPARATION_REQUIRED");
    const reconciliation = await request(app).get(base + `/recalls/${campaignId}/reconciliation`).set(auth);
    expect(reconciliation.status).toBe(200);
    expect(reconciliation.body.data.summary.canClose).toBe(true);
    expect(reconciliation.body.data.summary.securedLots).toBe(1);
    expect(reconciliation.body.data.summary.heldShipments).toBe(1);
    expect((await request(app).patch(base + `/recalls/${campaignId}/status`).set(auth).send({ status: "closed" })).status).toBe(400);
    expect((await request(app).patch(base + `/recalls/${campaignId}/status`).set(auth).send({ status: "closed", closureSummary: "Affected shipment and inventory response steps were recorded for review." })).status).toBe(200);
    expect(await RecallEvent.countDocuments({ organization, campaign: campaignId })).toBe(5);
    await expect(RecallEvent.updateOne({ _id: action.body.data.event._id }, { $set: { note: "tampered" } })).rejects.toThrow("Recall events are append-only");
    await TemperatureObservation.create({ organization, shipment: shipment._id, recordedBy: userId, observedAt: new Date("2027-01-10T10:00:00.000Z"), temperatureC: 10, source: "manual", withinRange: false, excursionDirection: "above" });
    const observation = await TemperatureObservation.findOne({ organization, shipment: shipment._id }).lean();
    await QualityIncident.create({ organization, shipment: shipment._id, lot: lot._id, observation: observation!._id, status: "open", direction: "above", observedTemperatureC: 10, limitTemperatureC: 8, occurredAt: new Date("2027-01-10T10:00:00.000Z") });
    const analytics = await request(app).get(base + "/operations-analytics?from=2027-01-01T00:00:00.000Z&to=2027-02-01T00:00:00.000Z").set(auth);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.metrics.totalShipments).toBe(1);
    expect(analytics.body.data.metrics.deliveredShipments).toBe(1);
    expect(analytics.body.data.metrics.lateDeliveryRatePct).toBe(100);
    expect(analytics.body.data.metrics.temperatureExcursionObservationRatePct).toBe(100);
    expect(analytics.body.data.metrics.qualityIncidents).toBe(1);
    expect((await request(app).get(base + "/recalls").set({ Authorization: `Bearer ${outsiderToken}` })).status).toBe(404);
    expect((await request(app).get(base + "/operations-analytics").set({ Authorization: `Bearer ${outsiderToken}` })).status).toBe(404);
  });


  it("creates tenant-scoped excursion snapshots, blocks release, enforces independent review and rejects stale decisions", async () => {
    const owner=await User.create({email:"m13-excursion-owner@coldchain.example",displayName:"Excursion Owner",passwordHash:"integration-test-password-hash"});
    const reviewer=await User.create({email:"m13-excursion-reviewer@coldchain.example",displayName:"Independent Reviewer",passwordHash:"integration-test-password-hash"});
    const outsider=await User.create({email:"m13-excursion-outsider@coldchain.example",displayName:"Outside User",passwordHash:"integration-test-password-hash"});
    const organization=await Organization.create({name:"M13 Excursion Logistics",slug:"m13-excursion-logistics"});
    const otherOrganization=await Organization.create({name:"M13 Outside Logistics",slug:"m13-outside-logistics"});
    await Membership.create({user:owner._id,organization:organization._id,role:"owner",status:"active"});
    await Membership.create({user:reviewer._id,organization:organization._id,role:"quality_reviewer",status:"active"});
    await Membership.create({user:outsider._id,organization:otherOrganization._id,role:"owner",status:"active"});
    const ownerAuth={Authorization:`Bearer ${createAccessToken(owner.id)}`},reviewerAuth={Authorization:`Bearer ${createAccessToken(reviewer.id)}`},outsiderAuth={Authorization:`Bearer ${createAccessToken(outsider.id)}`};
    const root=`/api/v1/organizations/${organization.id}`,org=organization._id;
    const origin=await Facility.create({organization:org,facilityCode:"M13-ORIGIN",name:"M13 Origin",type:"cold_storage"});
    const destination=await Facility.create({organization:org,facilityCode:"M13-DEST",name:"M13 Destination",type:"distribution_center"});
    const product=await Product.create({organization:org,sku:"M13-VAX",name:"M13 Temperature Controlled Product",category:"vaccine",minStorageTempC:2,maxStorageTempC:8,unitOfMeasure:"DOSE"});
    const lot=await InventoryLot.create({organization:org,product:product._id,facility:origin._id,lotNumber:"M13-LOT-1",expiryDate:new Date("2028-12-31T00:00:00.000Z"),quantity:100,reservedQuantity:0,unitOfMeasure:"DOSE",status:"released"});
    const shipment=await Shipment.create({organization:org,reference:"M13-SHIP-1",product:product._id,lot:lot._id,originFacility:origin._id,destinationFacility:destination._id,status:"in_transit",quantity:25,unitOfMeasure:"DOSE",plannedPickupAt:new Date("2027-01-01T00:00:00.000Z"),expectedDeliveryAt:new Date("2027-01-02T00:00:00.000Z"),actualPickupAt:new Date("2027-01-01T00:00:00.000Z"),temperatureMinC:2,temperatureMaxC:8});
    await TemperatureObservation.create([{organization:org,shipment:shipment._id,recordedBy:owner._id,observedAt:new Date("2027-01-01T01:00:00.000Z"),temperatureC:10,source:"imported",withinRange:false,excursionDirection:"above"},{organization:org,shipment:shipment._id,recordedBy:owner._id,observedAt:new Date("2027-01-01T01:30:00.000Z"),temperatureC:11,source:"imported",withinRange:false,excursionDirection:"above"}]);
    const profile=await request(app).post(root+"/shipment-handling-profiles").set(ownerAuth).send({productId:String(product._id),minTemperatureC:2,maxTemperatureC:8,maxObservationGapMinutes:60,effectiveFrom:"2027-01-01T00:00:00.000Z",sourceReference:"SOP-COLD-01"});
    expect(profile.status).toBe(201);expect(profile.body.data.profile.version).toBe(1);
    const created=await request(app).post(root+`/shipments/${shipment.id}/excursion-cases`).set(ownerAuth).send({handlingProfileId:profile.body.data.profile._id,windowStart:"2027-01-01T00:00:00.000Z",windowEnd:"2027-01-01T02:00:00.000Z"});
    expect(created.status).toBe(201);const caseId=created.body.data.excursionCase._id;
    expect(created.body.data.excursionCase.peakMagnitudeC).toBe(3);expect(created.body.data.excursionCase.excursionDurationMinutes).toBe(30);
    expect((await InventoryLot.findById(lot._id))?.status).toBe("quarantined");
    const blocked=await request(app).patch(root+`/lots/${lot.id}`).set(ownerAuth).send({status:"released"});
    expect(blocked.status).toBe(409);expect(blocked.body.error.code).toBe("EXCURSION_REVIEW_REQUIRED");
    expect((await request(app).get(root+"/shipment-excursion-cases").set(outsiderAuth)).status).toBe(404);
    const selfReview=await request(app).post(root+`/shipment-excursion-cases/${caseId}/decision`).set(ownerAuth).send({decision:"further_investigation",rationale:"The case creator cannot independently review this evidence.",revision:1});
    expect(selfReview.status).toBe(403);
    const investigation=await request(app).post(root+`/shipment-excursion-cases/${caseId}/decision`).set(reviewerAuth).send({decision:"further_investigation",rationale:"Request further investigation of the recorded temperature evidence.",revision:1});
    expect(investigation.status).toBe(200);expect(investigation.body.data.excursionCase.status).toBe("under_investigation");
    const stale=await request(app).post(root+`/shipment-excursion-cases/${caseId}/decision`).set(reviewerAuth).send({decision:"release_approved",rationale:"Stale revision must not be accepted for this case.",revision:1});
    expect(stale.status).toBe(409);expect(stale.body.error.code).toBe("STALE_EXCURSION_CASE");
    const approved=await request(app).post(root+`/shipment-excursion-cases/${caseId}/decision`).set(reviewerAuth).send({decision:"release_approved",rationale:"Independent review confirms the internal release disposition for this test case.",revision:2});
    expect(approved.status).toBe(200);expect(approved.body.data.excursionCase.status).toBe("resolved");
    expect((await InventoryLot.findById(lot._id))?.status).toBe("released");
    expect(await ShipmentExcursionDecision.countDocuments({organization:org,excursionCase:caseId})).toBe(2);
    await expect(ShipmentExcursionDecision.updateOne({_id:approved.body.data.decision._id},{$set:{rationale:"tampered"}})).rejects.toThrow("Excursion decisions are append-only");
  });

});
