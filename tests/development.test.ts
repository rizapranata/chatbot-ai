import { it, expect } from "vitest";
import { learningFixture } from "../fixtures/development/learning";
import { packageSchema } from "../src/server/learning/plan";
import { evaluateFixture } from "../src/server/learning/evaluator";
import { developmentInstrumentAllowed } from "../src/server/assessment/admin";
import { assessmentFixture } from "../fixtures/development/assessment";

it("rejects non-fixture packages without explicit prompts/review/unavailable evaluator and forbids synthetic evaluation",()=>{
 const original=learningFixture();
 expect(packageSchema.safeParse({...original,fixture:false}).success).toBe(false);
 const pack={...original,fixture:false,version:"test-nonfixture-v1",reviewReference:"SYNTHETIC TEST ONLY",evaluator:"UNAVAILABLE",prompts:{"HYDROSTATIC:shared:ORIENTATION:0":"Synthetic test prompt"}};
 const parsed=packageSchema.parse(pack);
 expect(()=>evaluateFixture("ORIENTATION",{opinion:"sesuai",reason:"sesuai"},parsed,"DEVELOPMENT")).toThrow("Fixture evaluator prohibited");
 expect(packageSchema.safeParse({...pack,evaluator:"APPROVED"}).success).toBe(false);
 expect(()=>evaluateFixture("ORIENTATION",{},original,"RESEARCH")).toThrow();
});
it("never admits a synthetic instrument to non-fixture runs or an unapproved draft by default",()=>{
 const pack=assessmentFixture();
 expect(developmentInstrumentAllowed(false,pack,false,"PRE")).toBe(false);
 expect(developmentInstrumentAllowed(true,pack,false,"PRE")).toBe(true);
 expect(developmentInstrumentAllowed(false,{...pack,fixture:false},false,"PRE")).toBe(false);
 expect(developmentInstrumentAllowed(false,{...pack,fixture:false},true,"PRE")).toBe(false);
});
