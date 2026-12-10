import { describe,it,expect } from 'vitest';
import { treatmentSnapshot } from '../src/server/assessment/posttest-policy';
import { initialState } from '../src/server/learning/machine';
import { concepts } from '../src/features/assessment/contracts';
import type { ConceptPlan } from '../src/server/learning/plan';
import { releaseSchema } from '../src/server/assessment/schedule';
import { posttestContentSchema } from '../src/server/assessment/posttest-content';
const at='2026-12-08T00:00:00Z';
describe('stage9 treatment snapshot and content gates',()=>{
 it('incomplete/missing learning is recorded, not a prerequisite',()=>{
  expect(treatmentSnapshot(null,null,at).treatment_complete).toBe(false);
  expect(treatmentSnapshot([],initialState(concepts.map(concept=>({concept,route:"SC",targets:[]})),at),at).treatment_complete).toBe(false);
 });
 it('SC needs no investigation video and activity is not mastery',()=>{
  const plan:ConceptPlan[]=concepts.map(concept=>({concept,route:'SC',targets:[]}));
  const state={...initialState(concepts.map(concept=>({concept,route:"SC",targets:[]})),at),status:'COMPLETED' as const};
  expect(treatmentSnapshot(plan,state,at)).toMatchObject({treatment_complete:true,required_videos:0});
 });
 it('missing or merely opened video is incomplete even for a completed activity',()=>{
  const plan:ConceptPlan[]=concepts.map(concept=>({concept,route:'LK',targets:[{id:concept+'-core',itemIds:[]}]}));
  const state={...initialState(concepts.map(concept=>({concept,route:"SC",targets:[]})),at),status:'COMPLETED' as const};
  expect(treatmentSnapshot(plan,state,at)).toMatchObject({treatment_complete:false,incomplete_videos:3});
 });
 it('requires explicit valid release times; rejects injected access fields',()=>{
  expect(releaseSchema.safeParse({classId:'00000000-0000-4000-8000-000000000001',opensAt:at,closesAt:at}).success).toBe(false);
  expect(releaseSchema.safeParse({classId:'00000000-0000-4000-8000-000000000001',opensAt:at,closesAt:'2026-12-09T00:00:00Z',role:'RESEARCHER'}).success).toBe(false);
 });
 it('missing expert evidence and alternate content cannot be activated',()=>{
  expect(posttestContentSchema.safeParse({runId:'00000000-0000-4000-8000-000000000001',alternatives:[]}).success).toBe(false);
 });
});
