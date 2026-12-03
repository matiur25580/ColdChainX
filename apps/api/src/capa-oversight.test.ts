import {describe,expect,it} from "vitest";
import {summarizeCapaOversight} from "./capa-oversight.js";
describe("CAPA portfolio oversight",()=>{
 it("reports workflow counts and deadline pressure",()=>expect(summarizeCapaOversight([{_id:"submitted",count:2},{_id:"pending_verification",count:3},{_id:"closed",count:4}],1,2,"CAPA-OLD",new Date("2026-12-01T00:00:00Z"))).toEqual({asOf:"2026-12-01T00:00:00.000Z",total:9,submitted:2,inProgress:0,pendingVerification:3,rework:0,closed:4,overdue:1,dueWithinSevenDays:2,oldestVerificationCase:"CAPA-OLD"}));
});
