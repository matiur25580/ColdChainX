import {describe,expect,it} from "vitest";
import {Types} from "mongoose";
import {QualityCapa} from "./models/quality-capa.js";
import {QualityCapaEvent} from "./models/quality-capa-event.js";
const organization=new Types.ObjectId(),incident=new Types.ObjectId(),actor=new Types.ObjectId(),owner=new Types.ObjectId();
function draft(overrides:Record<string,unknown>={}){return new QualityCapa({organization,incident,caseNumber:"CAPA-TEST-001",rootCause:"A documented packaging handoff gap caused an excursion.",correctiveAction:"Reconcile the affected shipment handoff records and retrain the assigned shift.",preventiveAction:"Add a mandatory handoff checklist and periodic supervisor sampling.",actionOwner:owner,targetDate:new Date(Date.now()+86400000),createdBy:actor,...overrides});}
describe("Quality CAPA governance",()=>{
 it("validates a tenant-scoped CAPA linked to a reviewed incident",async()=>{await expect(draft().validate()).resolves.toBeUndefined();});
 it("requires independent verification before closure",async()=>{const item=draft({status:"closed"});await expect(item.validate()).rejects.toThrow("Closed CAPA requires independent verification and notes");item.verifiedBy=new Types.ObjectId();item.verifiedAt=new Date();item.verificationDecision="verified";item.verificationNotes="Effectiveness review confirmed the corrective actions were implemented.";await expect(item.validate()).resolves.toBeUndefined();});
 it("rejects unsafe evidence references and excessive evidence pointers",async()=>{await expect(draft({evidenceReferences:["javascript://unsafe"]}).validate()).rejects.toThrow("approved vault or object-storage references");await expect(draft({evidenceReferences:Array.from({length:11},(_,i)=>"vault://evidence/"+i)}).validate()).rejects.toThrow("approved vault or object-storage references");});
 it("defines tenant-unique case numbers and one CAPA per incident with append-only events",()=>{const indexes=QualityCapa.schema.indexes().map(([keys,options])=>({keys,options}));expect(indexes).toContainEqual({keys:{organization:1,caseNumber:1},options:expect.objectContaining({unique:true})});expect(indexes).toContainEqual({keys:{organization:1,incident:1},options:expect.objectContaining({unique:true})});expect(QualityCapaEvent.schema.indexes().map(([keys])=>keys)).toContainEqual({organization:1,capa:1,occurredAt:1});});
});
