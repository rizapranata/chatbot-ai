import { expect, it } from "vitest";
import { assessmentFixture } from "../fixtures/development/assessment";
import { learningFixture } from "../fixtures/development/learning";
import { instrumentSchema } from "../src/server/assessment/instrument";
import { instrumentReady, pairReady, learningReady, orderedWindows, learningWindowReady, type AssessmentConfig } from "../src/server/run-readiness/policy";
function form(phase: "PRE"|"POST") { const fixture=assessmentFixture();return instrumentSchema.parse({...fixture,fixture:false,form:{pairId:"synthetic-test",phase,sourceDocument:"TEST ONLY",sourceChecksum:"a".repeat(64),sourcePages:[1],consecutiveGroups:[[fixture.items[7].id,fixture.items[8].id]]},items:fixture.items.map((i,n)=>({...i,sourceNumber:n+1,prompt:phase+i.prompt}))}); }
const pre:AssessmentConfig={id:"pre",instrument_id:"pre",phase:"PRE",duration_seconds:300,allow_owner_draft:true,payload:form("PRE"),opens_at:new Date("2030-01-01T08:00:00+07:00"),closes_at:new Date("2030-01-01T09:00:00+07:00")};
const post:AssessmentConfig={...pre,id:"post",instrument_id:"post",phase:"POST",payload:form("POST"),opens_at:new Date("2030-01-01T11:00:00+07:00"),closes_at:new Date("2030-01-01T12:00:00+07:00")};
it("rejects draft without opt-in, fixture, wrong phase and missing explicit duration",()=>{
 expect(instrumentReady(pre)).toBe(true);
 for(const patch of [{allow_owner_draft:false},{payload:assessmentFixture()},{payload:form("POST")},{duration_seconds:0}]) expect(instrumentReady({...pre,...patch})).toBe(false);
});
it("blocks missing, reused, mismatched and identical-content pairs before any attempt",()=>{
 expect(pairReady(pre,post)).toBe(true);
 const ungrouped=form("POST");ungrouped.form!.consecutiveGroups=[];expect(pairReady(pre,{...post,payload:ungrouped})).toBe(false);
 expect(pairReady(pre,undefined)).toBe(false);
 expect(pairReady(pre,{...post,instrument_id:pre.instrument_id})).toBe(false);
 const p=form("POST");p.form!.pairId="wrong";expect(pairReady(pre,{...post,payload:p})).toBe(false);
 const same=form("POST");same.items[0].prompt=form("PRE").items[0].prompt;expect(pairReady(pre,{...post,payload:same})).toBe(false);
 const slot=form("POST");slot.items[0].id="different";expect(pairReady(pre,{...post,payload:slot})).toBe(false);
});
it("requires complete unique mapping and six supplied prompts without evaluator approval",()=>{
 const pack={...learningFixture(),fixture:false,version:"TEST-ONLY",evaluator:"UNAVAILABLE",reviewReference:"TEST ONLY",prompts:Object.fromEntries(["HYDROSTATIC","PASCAL","ARCHIMEDES"].flatMap(c=>["ORIENTATION","REFLECTION"].map(s=>[`${c}:shared:${s}:0`,"TEST ONLY"])))};
 expect(learningReady(pack,pre.payload)).toBe(true);
 expect(learningReady({...pack,targets:pack.targets.slice(1)},pre.payload)).toBe(false);
 expect(learningReady({...pack,targets:[...pack.targets,pack.targets[0]]},pre.payload)).toBe(false);
 expect(learningReady({...pack,prompts:{}},pre.payload)).toBe(false);
 expect(learningReady({...pack,evaluator:"APPROVED"},pre.payload)).toBe(false);
});
it("enforces opening order and single Jakarta day while retaining POST cutoff semantics",()=>{
 const learning={opens_at:new Date("2030-01-01T09:00:00+07:00"),closes_at:new Date("2030-01-01T12:00:00+07:00")};
 expect(orderedWindows(pre,post,learning)).toBe(true);
 expect(orderedWindows(post,pre,learning)).toBe(false);
 expect(orderedWindows(pre,post,{...learning,opens_at:post.opens_at})).toBe(false);
 expect(learningWindowReady(learning)).toBe(true);
 expect(learningWindowReady({...learning,closes_at:new Date("2030-01-02T00:01:00+07:00")})).toBe(false);
});
