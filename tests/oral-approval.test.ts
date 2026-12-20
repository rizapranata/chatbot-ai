import { expect,it } from "vitest";
import { assessmentFixture } from "../fixtures/development/assessment";
import { instrumentSchema,approvalContentChecksum } from "../src/server/assessment/instrument";
import { validationReferences,validationBasis,oralApprovalSchema } from "../src/server/research/validation";
const approval = {kind:"ORAL_SUPERVISOR" as const,reportedBy:"Synthetic owner",reportedOn:"2026-12-18",approverRole:"DOSEN_PEMBIMBING" as const,statement:"SYNTHETIC test approval",reference:"SYNTHETIC reference",contentChecksum:"a".repeat(64)};
function pack(){const fixture=assessmentFixture();const data={...fixture,status:"VALIDATED" as const,fixture:false,form:{pairId:"test",phase:"PRE" as const,sourceDocument:"SYNTHETIC",sourceChecksum:"b".repeat(64),sourcePages:[1],consecutiveGroups:[]},items:fixture.items.map((i,n)=>({...i,sourceNumber:n+1})),validation:approval};return {...data,validation:{...approval,contentChecksum:approvalContentChecksum(data)}};}
it("records oral approval without inventing empirical reports or sample sizes",()=>{
 const data=instrumentSchema.parse(pack());expect(validationBasis(data.validation)).toBe("ORAL_SUPERVISOR");
 expect(validationReferences(data.validation)).toEqual(["SYNTHETIC reference"]);
 expect(data.validation).not.toHaveProperty("kr20Report");expect(data.validation).not.toHaveProperty("empiricalSampleSize");
});
it("rejects changed questions or keys and fixture approval",()=>{
 const data=pack();data.items[0].prompt+=" changed";expect(()=>instrumentSchema.parse(data)).toThrow();
 expect(()=>instrumentSchema.parse({...pack(),fixture:true})).toThrow();
 const key=pack();key.items[0].key={...key.items[0].key,answer:key.items[0].answers[1].id};expect(()=>instrumentSchema.parse(key)).toThrow();
});
it("does not waive metadata or manufacture a written approval",()=>{
 expect(()=>oralApprovalSchema.parse({...approval,reference:""})).toThrow();
 expect(()=>oralApprovalSchema.parse({...approval,reportedOn:"not-date"})).toThrow();
 expect(()=>oralApprovalSchema.parse({...approval,signed:true})).toThrow();
 expect(validationBasis(undefined)).toBe("UNRECORDED");expect(validationReferences(undefined)).toEqual([]);
});
