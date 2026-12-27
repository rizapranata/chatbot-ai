import { describe,it,expect } from "vitest";
import { learningFixture } from "../fixtures/development/learning";
import { assessmentFixture } from "../fixtures/development/assessment";
import { score } from "../src/server/assessment/scoring";
import { buildPlan } from "../src/server/learning/plan";
import { initialState,transition,scopeKey,budgetFor,questionId,type LearningState } from "../src/server/learning/machine";
import { evaluateFixture,fields } from "../src/server/learning/evaluator";
import { commandSchema,type Evidence,type Stage } from "../src/features/learning/contracts";
const pack=learningFixture(),instrument=assessmentFixture(),at="2026-12-05T01:00:00.000Z";
const answers=Object.fromEntries(instrument.items.map(i=>[i.id,{answer:"a",reason:"r",confident:true}]));
const results=score(instrument,{...answers,...Object.fromEntries(instrument.items.slice(0,5).map(i=>[i.id,{answer:"b",reason:"s",confident:true}]))},"v2");
const plan=buildPlan(results,pack);
function evidence(stage:Stage,value="sesuai"):Evidence{return Object.fromEntries(fields[stage].map(f=>[f,f==="observations"?[1,2,3].map(x=>({x,y:x*2,unitX:"u",unitY:"v"})):value]));}
function step(s:LearningState,value="sesuai",observationsReady=true){const e=evidence(s.stage,value);return transition(s,plan,pack,e,evaluateFixture(s.stage,e,pack,"DEVELOPMENT"),at,observationsReady);}
describe("learning machine AC01–04/08–10",()=>{
 it("deduplicates targets, preserves immutable diagnosis and LK core",()=>{
  const snapshot=JSON.stringify(results);expect(plan[0].targets).toHaveLength(2);expect(plan[1].route).toBe("SC");
  const lk=buildPlan(score(instrument,{},"v2"),pack);expect(lk.every(p=>p.targets.length===1)).toBe(true);
  initialState(plan,at);expect(JSON.stringify(results)).toBe(snapshot);
  expect(()=>buildPlan(results,{...pack,targets:pack.targets.filter(t=>t.id!=="HYDROSTATIC-b")})).toThrow();
 });
 it("follows eight stages, repeats prediction–conclusion per target, then ordered SC reflection/application",()=>{
  let s=initialState(plan,at);const visited:string[]=[];
  for(let i=0;i<40&&s.status==="IN_PROGRESS";i++){visited.push(`${s.conceptIndex}:${s.stage}`);s=step(s).state;}
  expect(visited.slice(0,8)).toEqual(["0:ORIENTATION","0:PROBLEM","0:PREDICTION","0:INVESTIGATION","0:ANALYSIS","0:CONCLUSION","0:PREDICTION","0:INVESTIGATION"]);
  expect(visited.filter(x=>x.startsWith("1:"))).toEqual(["1:REFLECTION","1:APPLICATION","1:APPLICATION"]);
  expect(s.status).toBe("COMPLETED");expect(Object.values(s.mastery)).toEqual(["MASTERED","MASTERED","MASTERED"]);
 });
 it("accepts incorrect but complete orientation/prediction without concept correction; preserves first prediction",()=>{
  let s=initialState(plan,at);s=step(s,"keliru").state;expect(s.stage).toBe("PROBLEM");s=step(s).state;
  const key=scopeKey(s,plan),e=evidence("PREDICTION","keliru");const result=transition(s,plan,pack,e,{assessment:"WRONG",missing:[],sourceIds:[pack.version],needsReview:false},at);
  expect(result.state.stage).toBe("INVESTIGATION");expect(result.state.predictions[key].evidence).toEqual(e);expect(result.state.feedback).not.toContain("salah");expect(budgetFor(s,plan).hints).toBe(0);
 });
 it("does not advance a problem lacking a question",()=>{
  let s=step(initialState(plan,at)).state;const e={independent:"x",observed:"y"};
  s=transition(s,plan,pack,e,evaluateFixture(s.stage,e,pack,"DEVELOPMENT"),at).state;expect(s.stage).toBe("PROBLEM");expect(budgetFor(s,plan).hints).toBe(1);
 });
 it("prioritizes wrong over incomplete over weak in concept stages",()=>{
  expect(evaluateFixture("CONCLUSION",{concept:"keliru"},pack,"DEVELOPMENT").assessment).toBe("WRONG");
  expect(evaluateFixture("CONCLUSION",{concept:"lemah"},pack,"DEVELOPMENT").assessment).toBe("INCOMPLETE");
  expect(evaluateFixture("CONCLUSION",{concept:"lemah",reason:"sesuai"},pack,"DEVELOPMENT").assessment).toBe("WEAK");
 });
 it("keeps two clarifications separate from three hints and one reanswer",()=>{
  let s=initialState(plan,at);s.stage="CONCLUSION";
  for(let n=0;n<2;n++)s=step(s,"ambigu").state;
  const id=questionId(s,plan);expect(budgetFor(s,plan).clarifications[id]).toBe(2);expect(budgetFor(s,plan).hints).toBe(0);
  for(let n=0;n<3;n++)s=step(s,"ambigu").state;
  expect(budgetFor(s,plan).hints).toBe(3);s=step(s,"ambigu").state;expect(budgetFor(s,plan).explanationShown).toBe(true);
  const outcome=step(s,"keliru");expect(outcome.outcome).toBe("ADVANCED_WITH_SUPPORT");expect(outcome.state.mastery.HYDROSTATIC).toBe("SUPPORTED");
  expect(s.budgets).toEqual(JSON.parse(JSON.stringify(s)).budgets);
 });
 it("distinguishes unassessable, unmastered and supported without rewriting pretest",()=>{
  for(const [stage,value,outcome] of [["CONCLUSION","keliru","ADVANCED_WITH_SUPPORT"],["APPLICATION","keliru","UNMASTERED"],["APPLICATION","tidak relevan","UNASSESSABLE"]] as const){
   let s=initialState(plan,at);s.stage=stage;let last;
   for(let n=0;n<(value==="tidak relevan"?7:5);n++){last=step(s,value);s=last.state;}
   expect(last?.outcome).toBe(outcome);expect(s.mastery.HYDROSTATIC).not.toBe("MASTERED");
  }
 });
 it("blocks SC route change after exhausted help and rejects restart/state/confidence inputs",()=>{
  let s=initialState(plan,at);s.conceptIndex=1;s.stage="REFLECTION";
  for(let n=0;n<5;n++)s=step(s,"keliru").state;
  expect(s.status).toBe("BLOCKED");expect(s.feedback).toContain("K01/K02");
  const base={action:"submit",revision:0,commandId:"00000000-0000-4000-8000-000000000001",questionId:"x",evidence:{}};
  for(const command of [{...base,action:"restart"},{...base,stage:"APPLICATION"},{...base,evidence:{confident:true}},{...base,evaluation:{assessment:"CORRECT"}}])expect(commandSchema.safeParse(command).success).toBe(false);
 });
 it("requires unique finite observations, units, control, range and server-confirmed sealed observations",()=>{
  const s=initialState(plan,at);s.stage="INVESTIGATION";
  const e=evidence(s.stage);expect(transition(s,plan,pack,e,evaluateFixture(s.stage,e,pack,"DEVELOPMENT"),at).state.stage).toBe("INVESTIGATION");
  expect(step(s).state.stage).toBe("ANALYSIS");
  for(const bad of [{...e,control:""},{...e,observations:[1,1,2].map(x=>({x,y:2,unitX:"u",unitY:"v"}))},{...e,observations:[1,2,30].map(x=>({x,y:2,unitX:"u",unitY:"v"}))},{...e,observations:[1,2,3].map(x=>({x,y:2,unitX:"",unitY:"v"}))}])expect(evaluateFixture(s.stage,bad,pack,"DEVELOPMENT").assessment).toBe("INCOMPLETE");
  expect(commandSchema.safeParse({action:"submit",revision:0,commandId:"00000000-0000-4000-8000-000000000001",questionId:"x",evidence:{observations:[{x:NaN,y:1,unitX:"u",unitY:"v"}]}}).success).toBe(false);
 });
 it("keeps target budgets separate and structural gates independent of evaluator verdict",()=>{
  let s=initialState(plan,at);s.stage="APPLICATION";
  s=step(s,"keliru").state;const first=scopeKey(s,plan);expect(s.budgets[first].hints).toBe(1);
  s=step(s).state;expect(scopeKey(s,plan)).not.toBe(first);expect(budgetFor(s,plan).hints).toBe(0);expect(s.budgets[first].hints).toBe(1);
  s.stage="INVESTIGATION";
  const bad={control:"fixed",observations:[1,1,1].map(x=>({x,y:1,unitX:"u",unitY:"v"}))};
  const result=transition(s,plan,pack,bad,{assessment:"CORRECT",missing:[],sourceIds:[pack.version],needsReview:false},at,true);
  expect(result.state.stage).toBe("INVESTIGATION");expect(result.outcome).toBeNull();
 });
 it("rejects fixture evaluation in research and malformed/unsupported evaluator output",()=>{
  expect(()=>evaluateFixture("REFLECTION",{},pack,"RESEARCH")).toThrow();const s=initialState(plan,at);
  for(const result of [{assessment:"PASS"},{assessment:"CORRECT",missing:[],sourceIds:[],needsReview:false},{assessment:"CORRECT",missing:[],sourceIds:[pack.version],needsReview:true}])expect(()=>transition(s,plan,pack,{},result,at)).toThrow();
 });
});

it("never applies synthetic transitions to a non-fixture package, even with a correct verdict",()=>{
 const state=initialState(plan,at);
 expect(()=>transition(state,plan,{...pack,fixture:false,version:"owner-v1",evaluator:"UNAVAILABLE"},{opinion:"evidence"},{assessment:"CORRECT",missing:[],sourceIds:["owner-v1"],needsReview:false},at)).toThrow("fixture package");
});
