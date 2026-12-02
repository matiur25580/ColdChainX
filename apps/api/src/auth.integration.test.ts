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
  await Promise.all([User.syncIndexes(), Organization.syncIndexes(), Membership.syncIndexes(), RefreshSession.syncIndexes(), Facility.syncIndexes(), Product.syncIndexes(), InventoryLot.syncIndexes(), Shipment.syncIndexes(), ShipmentPartnerGrant.syncIndexes(), ShipmentCustodyEvent.syncIndexes(), TemperatureObservation.syncIndexes(), QualityIncident.syncIndexes(), QualityAuditEvent.syncIndexes(), RecallCampaign.syncIndexes(), RecallEvent.syncIndexes()]);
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

  it("persists recall traceability events and tenant-scoped cold-chain analytics", async () => {
    const owner = await register("recall-owner@coldchain.example", "Recall Operations Owner");
    const outsider = await register("recall-outsider@coldchain.example", "External Cold Chain User");
    const ownerToken = owner.body.data.accessToken as string;
    const outsiderToken = outsider.body.data.accessToken as string;
    const organizationId = owner.body.data.organization.id as string;
    const organization = new mongoose.Types.ObjectId(organizationId);
    const from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const origin = await Facility.create({ organization, facilityCode: "WH-RECALL", name: "Recall Cold Store", type: "cold_storage", status: "active" });
    const destination = await Facility.create({ organization, facilityCode: "WH-DEST", name: "Destination Cold Store", type: "cold_storage", status: "active" });
    const product = await Product.create({ organization, sku: "VAX-RECALL", name: "Temperature Controlled Vaccine", category: "vaccine", minStorageTempC: 2, maxStorageTempC: 8, unitOfMeasure: "DOSE", status: "active" });
    const lot = await InventoryLot.create({ organization, product: product._id, facility: origin._id, lotNumber: "LOT-RECALL-001", expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), quantity: 500, reservedQuantity: 0, unitOfMeasure: "DOSE", status: "released" });
    const outsideLot = await InventoryLot.create({ organization, product: product._id, facility: origin._id, lotNumber: "LOT-RECALL-002", expiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000), quantity: 100, reservedQuantity: 0, unitOfMeasure: "DOSE", status: "released" });
    const shipment = await Shipment.create({
      organization, reference: "SHIP-RECALL-001", product: product._id, lot: lot._id,
      originFacility: origin._id, destinationFacility: destination._id, status: "delivered",
      quantity: 50, unitOfMeasure: "DOSE", plannedPickupAt: from, expectedDeliveryAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      actualPickupAt: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), deliveredAt: new Date(Date.now() - 12 * 60 * 60 * 1000),
      temperatureMinC: 2, temperatureMaxC: 8
    });
    const observation = await TemperatureObservation.create({
      organization, shipment: shipment._id, recordedBy: owner.body.data.user.id,
      observedAt: new Date(Date.now() - 12 * 60 * 60 * 1000), temperatureC: 10, source: "manual",
      withinRange: false, excursionDirection: "above", notes: "Integration fixture excursion"
    });
    await QualityIncident.create({
      organization, shipment: shipment._id, lot: lot._id, observation: observation._id,
      status: "reviewed", direction: "above", observedTemperatureC: 10, limitTemperatureC: 8,
      occurredAt: observation.observedAt, disposition: "released", reviewedBy: owner.body.data.user.id,
      reviewedAt: new Date(), reviewNotes: "Synthetic integration fixture"
    });

    const base = "/api/v1/organizations/" + organizationId;
    const created = await request(app).post(base + "/recalls").set("Authorization", `Bearer ${ownerToken}`).send({
      recallNumber: "RECALL-2026-001", productId: product.id, lotIds: [lot.id],
      severity: "high", source: "internal_quality", reason: "Temperature excursion requires traceability review."
    });
    expect(created.status).toBe(201);
    expect(created.body.data.impactedLotCount).toBe(1);
    expect(created.body.data.impactedShipmentCount).toBe(1);
    const campaignId = created.body.data.campaign._id as string;
    expect(await RecallEvent.countDocuments({ organization, campaign: campaignId, action: "campaign_created" })).toBe(1);

    const inactiveAction = await request(app).post(base + "/recalls/" + campaignId + "/actions")
      .set("Authorization", `Bearer ${ownerToken}`).send({ action: "partner_contact_recorded", note: "Partner contacted.", shipmentId: shipment.id });
    expect(inactiveAction.status).toBe(409);
    const activated = await request(app).patch(base + "/recalls/" + campaignId + "/status")
      .set("Authorization", `Bearer ${ownerToken}`).send({ status: "active" });
    expect(activated.status).toBe(200);
    const recorded = await request(app).post(base + "/recalls/" + campaignId + "/actions")
      .set("Authorization", `Bearer ${ownerToken}`).send({ action: "partner_contact_recorded", note: "Partner containment contact recorded.", shipmentId: shipment.id, lotId: lot.id });
    expect(recorded.status).toBe(201);
    const outsideSnapshot = await request(app).post(base + "/recalls/" + campaignId + "/actions")
      .set("Authorization", `Bearer ${ownerToken}`).send({ action: "shipment_hold_confirmed", note: "Invalid shipment reference.", shipmentId: new mongoose.Types.ObjectId().toString() });
    expect(outsideSnapshot.status).toBe(400);
    const outsideLotAction = await request(app).post(base + "/recalls/" + campaignId + "/actions")
      .set("Authorization", `Bearer ${ownerToken}`).send({ action: "inventory_secured", note: "Invalid lot reference.", lotId: outsideLot.id });
    expect(outsideLotAction.status).toBe(400);
    const missingClosure = await request(app).patch(base + "/recalls/" + campaignId + "/status")
      .set("Authorization", `Bearer ${ownerToken}`).send({ status: "closed" });
    expect(missingClosure.status).toBe(400);
    const closed = await request(app).patch(base + "/recalls/" + campaignId + "/status")
      .set("Authorization", `Bearer ${ownerToken}`).send({ status: "closed", closureSummary: "Traceability review completed; all affected partners were contacted." });
    expect(closed.status).toBe(200);
    expect(closed.body.data.campaign.status).toBe("closed");
    const detail = await request(app).get(base + "/recalls/" + campaignId).set("Authorization", `Bearer ${ownerToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.events.map((event: { action: string }) => event.action)).toEqual(["campaign_created", "campaign_activated", "partner_contact_recorded", "campaign_closed"]);
    await expect(RecallEvent.updateOne({ _id: recorded.body.data.event._id }, { $set: { note: "tampered" } })).rejects.toThrow("Recall events are append-only");

    const analytics = await request(app).get(base + "/operations-analytics").query({ from: from.toISOString(), to: to.toISOString() }).set("Authorization", `Bearer ${ownerToken}`);
    expect(analytics.status).toBe(200);
    expect(analytics.body.data.metrics).toMatchObject({
      totalShipments: 1, deliveredShipments: 1, lateDeliveries: 1,
      temperatureObservations: 1, temperatureExcursions: 1, qualityIncidents: 1, releasedIncidents: 1
    });
    expect(analytics.body.data.trend).toHaveLength(1);
    const crossTenantRecall = await request(app).get(base + "/recalls").set("Authorization", `Bearer ${outsiderToken}`);
    expect(crossTenantRecall.status).toBe(404);
    const crossTenantAnalytics = await request(app).get(base + "/operations-analytics").set("Authorization", `Bearer ${outsiderToken}`);
    expect(crossTenantAnalytics.status).toBe(404);
    const invalidRange = await request(app).get(base + "/operations-analytics").query({ from: to.toISOString(), to: from.toISOString() }).set("Authorization", `Bearer ${ownerToken}`);
    expect(invalidRange.status).toBe(400);
  });

});
