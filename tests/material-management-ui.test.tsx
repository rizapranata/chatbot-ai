import {afterEach,describe,expect,it,vi} from "vitest";
import {renderToStaticMarkup} from "react-dom/server";
import {MaterialManager} from "../src/features/materials/manager";
import {MaterialEditor} from "../src/features/materials/editor";
import {emptyReview,editableReview,list,rangePages,unmappedPages,type Material} from "../src/features/materials/client";
import {draftSchema,validatePublication} from "../src/server/materials/management-contracts";
import {DashboardShell} from "../src/features/dashboard/shell";
const id="00000000-0000-4000-8000-000000000001";
afterEach(()=>vi.unstubAllGlobals());
describe("researcher material workflow",()=>{
 it("keeps publication strict while allowing empty/partial draft reviews",()=>{
  const review=emptyReview();
  expect(draftSchema.safeParse({id,revision:0,pageMap:[],review}).success).toBe(true);
  expect(draftSchema.safeParse({id,revision:0,review:{...review,reviewedPages:[1],expertEvidence:['Evidence pending other checks']}}).success).toBe(true);
  expect(()=>validatePublication([{page:1,text:"Synthetic",warnings:[]}],[{page:1,concept:"PASCAL",stages:["ANALYSIS"]}],{...review,documentId:id,reviewedBy:"test"})).toThrow();
 });
 it("does not submit server-owned reviewer fields when resuming a saved review",()=>{
  const review=editableReview({...emptyReview(),reviewedBy:"server-actor"} as ReturnType<typeof emptyReview>);
  expect(review).not.toHaveProperty("reviewedBy");
  expect(draftSchema.safeParse({id,revision:2,review}).success).toBe(true);
 });
 it("uses only explicitly selected valid pages and reports gaps",()=>{
  expect(rangePages(2,3,5)).toEqual([2,3]);
  for(const [from,to] of [[0,1],[3,2],[1,6],[1.5,2],[NaN,2]])expect(()=>rangePages(from,to,5)).toThrow();
  expect(unmappedPages(5,[{page:2,concept:"PASCAL",stages:["ANALYSIS"]},{page:3,concept:"PASCAL",stages:["ANALYSIS"]}])).toEqual([1,4,5]);
 });
 it("loads database choices beyond the first 100 records",async()=>{
  const fetcher=vi.fn().mockResolvedValueOnce(Response.json({data:Array.from({length:100},(_,id)=>({id}))})).mockResolvedValueOnce(Response.json({data:[{id:100}]}));
  vi.stubGlobal("fetch",fetcher);
  expect(await list("documents")).toHaveLength(101);
  expect(fetcher.mock.calls[1][0]).toContain("offset=100");
 });
 it("reports failed reads instead of treating them as an empty database",async()=>{
  vi.stubGlobal("fetch",vi.fn().mockResolvedValue(Response.json({error:{message:"Layanan belum tersedia."}},{status:503})));
  await expect(list("documents")).rejects.toThrow("Layanan belum tersedia.");
 });
 it("renders separate workflow steps, accessible forms, loading and no fake progress",()=>{
  const html=renderToStaticMarkup(<MaterialManager/>);
  for(const text of ['Kelola Materi','Berkas PDF','Kode materi','Versi','Judul materi','Draf tersimpan','Materi existing dari database','Model embedding lokal','Pelaksanaan dan kelas terkait','Pekerjaan &amp; pemulihan','role="status"'])expect(html).toContain(text);
  expect(html).not.toContain('type="text" placeholder="UUID"');
  expect(html).not.toContain('role="progressbar"');
 });
 it("keeps assessment sources private and exposes no PDF embed",()=>{
  const material:Material={id,title:"Private assessment",code:"private",version:1,status:"DRAFT",purpose:"ASSESSMENT_PRIVATE",revision:0,page_count:1};
  const html=renderToStaticMarkup(<MaterialEditor material={material} draft={false} onDirty={()=>{}} onSaved={()=>{}} onPublish={async()=>{}}/>);
  expect(html).not.toContain('<iframe');expect(html).not.toContain('resource=pdf');
 });
 it.each(["STUDENT","TEACHER","RESEARCHER"] as const)("limits management navigation for %s",role=>{
  const html=renderToStaticMarkup(<DashboardShell identity={{id,username:"synthetic",role,expiresAt:"2099-01-01"}} development><p>Test</p></DashboardShell>);
  expect(html).not.toContain('href="/peneliti/materi"');
  expect(html.includes('href="/peneliti/kelas"')).toBe(role==="RESEARCHER");
 });
});
