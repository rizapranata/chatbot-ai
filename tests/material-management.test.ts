import {it,expect} from 'vitest';
import {validatePublication,uploadSchema,draftSchema} from '../src/server/materials/management-contracts';
const pages=[{page:1,text:'Synthetic source text',warnings:['VISUAL_FORMULA_REVIEW_REQUIRED']}];
const map=[{page:1,concept:'HYDROSTATIC',stages:['ANALYSIS']}];
const review={documentId:'00000000-0000-4000-8000-000000000001',reviewedBy:'researcher',expertEvidence:['SYNTHETIC ONLY'],reviewedPages:[1],formulasChecked:true,extractionMatchesSource:true,noAssessmentKeys:true,approvedForStudentMaterial:true};
it('retains all publication gates and rejects invalid mappings',()=>{
 expect(()=>validatePublication(pages,map,review)).not.toThrow();
 for(const badMap of [[],[...map,...map],[{...map[0],page:2}]])expect(()=>validatePublication(pages,badMap,review)).toThrow();
 expect(()=>validatePublication([{...pages[0],warnings:['EMPTY_OR_SCANNED']}],map,review)).toThrow();
 expect(()=>validatePublication(pages,map,{...review,reviewedPages:[]})).toThrow();
 expect(()=>validatePublication(pages,map,{...review,noAssessmentKeys:false})).toThrow();
});
it('accepts only researcher upload metadata and bounded review inputs',()=>{
 const meta={code:'sample',version:1,title:'Sample',purpose:'MATERIAL'};
 expect(uploadSchema.safeParse(meta).success).toBe(true);
 for(const extra of [{path:'/server/file.pdf'},{fixture:true},{importedBy:'someone'}])expect(uploadSchema.safeParse({...meta,...extra}).success).toBe(false);
 expect(draftSchema.safeParse({id:review.documentId,revision:0,review:{...review,expertEvidence:[' ']}}).success).toBe(false);
});

it('explains draft, fixture and permanently bound runs consistently', async()=>{
 const {runBindingReason}=await import('../src/features/materials/run-binding');
 const run={is_fixture:false,status:'DRAFT',index_id:null};
 expect(runBindingReason(run)).toBeNull();
 expect(runBindingReason({...run,is_fixture:true})).toContain('fixture');
 expect(runBindingReason({...run,status:'ACTIVE'})).toContain('DRAFT');
 expect(runBindingReason({...run,index_id:'fixed'})).toContain('tetap');
});
