import {describe,expect,it} from "vitest";
import request from "supertest";
import {app} from "./app.js";
describe("ColdChainX API foundation",()=>{
it("returns API descriptor",async()=>{const r=await request(app).get("/api/v1");expect(r.status).toBe(200);expect(r.body.data.version).toBe("v1");});
it("exposes health without requiring database connectivity",async()=>{const r=await request(app).get("/api/v1/health");expect(r.status).toBe(200);expect(r.body.data.status).toBe("ok");});
it("returns a consistent not-found response",async()=>{const r=await request(app).get("/missing");expect(r.status).toBe(404);expect(r.body.error.code).toBe("NOT_FOUND");});
});
