import { expect,it } from "vitest";
import { questionMatchesPackage } from "../src/server/dialogue/configuration";
import { configSchema, type DialogueConfig } from "../src/server/dialogue/policy";
import { learningFixture } from "../fixtures/development/learning";
const base=learningFixture();
const target=base.targets[0];
const qid=`${target.concept}:shared:REFLECTION:0`;
const unit:DialogueConfig["units"][number]={id:"test",questionId:qid,stage:"REFLECTION",text:"NASKAH SINTETIS: bukti mana yang mendukung alasanmu?",support:[{sourceId:"00000000-0000-4000-8000-000000000001",quote:"SYNTHETIC source quotation for testing only."}],fallback:false};
it("requires supplied prompts and exact machine scopes even when malformed IDs occur in the package",()=>{
 for (const [questionId,stage,valid] of [
  [qid,"REFLECTION",true],
  [`${target.concept}:${target.id}:ANALYSIS:0`,"ANALYSIS",true],
  [`${target.concept}:${target.concept}-core:CONCLUSION:0`,"CONCLUSION",true],
  [`${target.concept}:shared:APPLICATION:0`,"APPLICATION",true],
  [`${target.concept}:shared:APPLICATION:${base.applicationCount}`,"APPLICATION",false],
  [`${target.concept}:unknown:ANALYSIS:0`,"ANALYSIS",false],
  [qid,"ANALYSIS",false],
  [`${target.concept}:shared:ORIENTATION:0`,"ORIENTATION",false],
 ] as const) {
  const u={...unit,questionId,stage};
  expect(questionMatchesPackage(u,{...base,prompts:{[questionId]:"SYNTHETIC"}})).toBe(valid);
  expect(questionMatchesPackage(u,{...base,prompts:{}})).toBe(false);
 }
});
it("requires explicit language alignment review for non-fixture but retains fixture compatibility",()=>{
 const cfg={runId:unit.support[0].sourceId,indexId:unit.support[0].sourceId,fixture:false,version:"test",rubricVersion:"test",model:"test",digest:"a".repeat(64),reviewedBy:"TEST ONLY",expertEvidence:["TEST ONLY"],claimsAndQuestionsApproved:true,units:[unit]};
 expect(configSchema.safeParse(cfg).success).toBe(false);
 expect(configSchema.safeParse({...cfg,fixture:true}).success).toBe(true);
 expect(configSchema.safeParse({...cfg,responseLanguage:"id",sourceAlignmentReviewed:true}).success).toBe(true);
 expect(configSchema.safeParse({...cfg,responseLanguage:"id",sourceAlignmentReviewed:true,reviewedBy:"  "}).success).toBe(false);
});
