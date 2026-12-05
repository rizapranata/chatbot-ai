import { describe,it,expect } from "vitest";
import { classify,aggregate,learningPlan,score } from "../src/server/assessment/scoring";
import { instrumentSchema } from "../src/server/assessment/instrument";
import { assessmentFixture } from "../fixtures/development/assessment";
import { shuffled } from "../src/server/assessment/service";
describe("deterministic assessment classification",()=>{
 for(const a of [false,true])for(const r of [false,true])for(const confident of [false,true])it(`tiers ${a}/${r}/${confident}`,()=>{
 const result=classify({answer:a?"a":"b",reason:r?"r":"s",confident},{answer:"a",reason:"r"});
 expect(result.category).toBe(!confident?"LK":a&&r?"SC":"MSC");
 expect(result.subtype).toBe(!confident?(a&&r?"LUCKY_GUESS":null):a&&r?null:a?"FP":r?"FN":"PURE");
 });
 it("preserves all partial responses as unanswered",()=>{for(const r of [undefined,{answer:null,reason:"r",confident:true},{answer:"a",reason:null,confident:false},{answer:"a",reason:"r",confident:null}])expect(classify(r,{answer:"a",reason:"r"}).category).toBe("UNANSWERED");});
 it("aggregates mixed and incomplete results conservatively",()=>{
 expect(aggregate(["SC","SC"])).toBe("SC");expect(aggregate(["SC","LK"])).toBe("LK");expect(aggregate(["UNANSWERED","LK"])).toBe("INCOMPLETE");expect(aggregate(["MSC","UNANSWERED","LK"])).toBe("MSC");expect(aggregate([])).toBe("INCOMPLETE");
 });
 it("validates quantity, mapping, keys, duplicate IDs and evidence",()=>{
 const p=assessmentFixture();expect(instrumentSchema.safeParse(p).success).toBe(true);
 for(const changed of [{...p,items:p.items.slice(1)},{...p,status:"VALIDATED"},{...p,items:p.items.map(i=>({...i,concept:"PASCAL"}))},{...p,items:p.items.map(i=>({...i,id:"duplicate"}))},{...p,items:p.items.map(i=>({...i,key:{answer:"missing",reason:"r"}}))}])expect(instrumentSchema.safeParse(changed).success).toBe(false);
 });
 it("stores a permutation different from previous order",()=>{const ids=assessmentFixture().items.map(i=>i.id);for(let n=0;n<30;n++){const next=shuffled(ids,ids);expect(new Set(next)).toEqual(new Set(ids));expect(next).not.toEqual(ids);}});
 it("student plan contains no categories or keys",()=>{const plan=learningPlan(score(assessmentFixture(),{}));expect(plan).toHaveLength(3);expect(JSON.stringify(plan)).not.toMatch(/MSC|\bSC\b|\bLK\b|key|category|UNANSWERED|INCOMPLETE/);expect(plan.every(p=>p.available===false)).toBe(true);});
});

describe("approved R01/R06",()=>{
 it("v2 keeps completeness separate from LK while v1 remains unchanged",()=>{
  const pack=assessmentFixture();
  const responses={"slot-1":{answer:"a",reason:null,confident:false},"slot-2":{answer:null,reason:null,confident:null}};
  const old=score(pack,responses,"v1"),current=score(pack,responses,"v2");
  expect(old.items.every(i=>i.category==="UNANSWERED")).toBe(true);
  expect(old.concepts.every(i=>i.category==="INCOMPLETE")).toBe(true);
  expect(current.scoringVersion).toBe("v2");expect(current.items.every(i=>i.category==="LK")).toBe(true);
  expect(current.items[0].completeness).toBe("INCOMPLETE");expect(current.items[1].completeness).toBe("UNANSWERED");expect(current.items[2].completeness).toBe("UNANSWERED");
  expect(current.concepts.every(i=>i.category==="LK")).toBe(true);
  for(const a of [true,false])for(const r of [true,false])for(const confident of [true,false]){
   const response={answer:a?"a":"b",reason:r?"r":"s",confident};
   expect(classify(response,{answer:"a",reason:"r"},"v2")).toEqual(classify(response,{answer:"a",reason:"r"},"v1"));
  }
 });
 it("shuffles blocks without separating or reversing referenced questions",()=>{
  const ids=assessmentFixture().items.map(i=>i.id);let previous=ids;
  for(let n=0;n<100;n++){
   const next=shuffled(ids,previous,[["slot-8","slot-9"]]);
   expect(next.indexOf("slot-9")).toBe(next.indexOf("slot-8")+1);
   expect(new Set(next)).toEqual(new Set(ids));expect(next).not.toEqual(previous);previous=next;
  }
 });
 it("rejects broken source mapping and conflicting reference groups",()=>{
  const p=assessmentFixture();
  const pack={...p,items:p.items.map((i,n)=>({...i,sourceNumber:n+1,...(n===8?{referencesItemId:"slot-8"}:{})})),form:{pairId:"fixture-pair",phase:"PRE",sourceDocument:"synthetic.pdf",sourceChecksum:"a".repeat(64),sourcePages:[1],consecutiveGroups:[["slot-8","slot-9"]]}};
  expect(instrumentSchema.safeParse(pack).success).toBe(true);
  for(const groups of [[],[["slot-9","slot-8"]],[["slot-8","slot-9"],["slot-8","slot-7"]],[["missing","slot-9"]]])expect(instrumentSchema.safeParse({...pack,form:{...pack.form,consecutiveGroups:groups}}).success).toBe(false);
  expect(instrumentSchema.safeParse({...pack,items:pack.items.map(i=>({...i,sourceNumber:1}))}).success).toBe(false);
 });
});
