import { describe,it,expect } from 'vitest';
import { treatmentSnapshot } from '../src/server/assessment/posttest-policy';
import { initialState } from '../src/server/learning/machine';
import { concepts } from '../src/features/assessment/contracts';
import type { ConceptPlan } from '../src/server/learning/plan';
import { releaseSchema } from '../src/server/assessment/schedule';
import { posttestContentSchema } from '../src/server/assessment/posttest-content';
import { applyMedia } from '../src/server/investigation/machine';
const at='2026-12-08T00:00:00Z';
describe('stage9 treatment snapshot and content gates',()=>{
 it('incomplete/missing learning is recorded, not a prerequisite',()=>{
  expect(treatmentSnapshot(null,null,at).treatment_complete).toBe(false);
  expect(treatmentSnapshot([],initialState(concepts.map(concept=>({concept,route:"SC",targets:[]})),at),at).treatment_complete).toBe(false);
 });
 it('SC needs no investigation and activity is not mastery',()=>{
  const plan:ConceptPlan[]=concepts.map(concept=>({concept,route:'SC',targets:[]}));
  const state={...initialState(concepts.map(concept=>({concept,route:"SC",targets:[]})),at),status:'COMPLETED' as const};
  expect(treatmentSnapshot(plan,state,at)).toMatchObject({treatment_complete:true,required_investigations:0});
 });
 it('missing observations remain incomplete even for a completed activity',()=>{
  const plan:ConceptPlan[]=concepts.map(concept=>({concept,route:'LK',targets:[{id:concept+'-core',itemIds:[]}]}));
  const state={...initialState(concepts.map(concept=>({concept,route:"SC",targets:[]})),at),status:'COMPLETED' as const};
  expect(treatmentSnapshot(plan,state,at)).toMatchObject({treatment_complete:false,incomplete_investigations:3});
 });
 it('completes treatment from sealed observations without video evidence',()=>{
  const plan:ConceptPlan[]=concepts.map(concept=>({concept,route:'LK',targets:[{id:concept+'-core',itemIds:[]}]}));
  const state=initialState(plan,at);state.status='COMPLETED';state.investigations={};
  for(const concept of concepts){
   let investigation=applyMedia(undefined,concept,{},concept==='PASCAL'?{kind:'configure',f1:100,a1:10}:{kind:'manual-configure',control:'fixed'},at);
   for(const x of [1,2,3]){
    if(concept==='PASCAL'){
     investigation=applyMedia(investigation,concept,{}, {kind:'area',a2:x*20},at);
     investigation=applyMedia(investigation,concept,{}, {kind:'record'},at);
    }else investigation=applyMedia(investigation,concept,{}, {kind:'manual-record',x,y:x*2,unitX:'u',unitY:'v'},at);
   }
   state.investigations[`${concept}:${concept}-core:INVESTIGATION`]=applyMedia(investigation,concept,{}, {kind:'seal'},at);
  }
  const snapshot=treatmentSnapshot(plan,state,at);
  expect(snapshot).toMatchObject({version:'observations-only-v2',treatment_complete:true,required_investigations:3,incomplete_investigations:0});
  expect(snapshot).not.toHaveProperty('required_videos');
 });
 it('requires explicit valid release times; rejects injected access fields',()=>{
  expect(releaseSchema.safeParse({classId:'00000000-0000-4000-8000-000000000001',opensAt:at,closesAt:at}).success).toBe(false);
  expect(releaseSchema.safeParse({classId:'00000000-0000-4000-8000-000000000001',opensAt:at,closesAt:'2026-12-09T00:00:00Z',role:'RESEARCHER'}).success).toBe(false);
 });
 it('missing expert evidence and alternate content cannot be activated',()=>{
  expect(posttestContentSchema.safeParse({runId:'00000000-0000-4000-8000-000000000001',alternatives:[]}).success).toBe(false);
 });
});
