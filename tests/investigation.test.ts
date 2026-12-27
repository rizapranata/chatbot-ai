import { describe,it,expect } from "vitest";
import { applyMedia,hydraulic,investigationComplete,investigationView } from "../src/server/investigation/machine";
import { mediaActionSchema,type InvestigationState } from "../src/features/investigation/contracts";
import type { MediaConfig } from "../src/server/investigation/config";
const t=(s=0)=>new Date(Date.UTC(2026,11,5,1,0,s)).toISOString();
const config:MediaConfig={};
function ready(c:MediaConfig=config){let s=applyMedia(undefined,"PASCAL",c,{kind:"configure",f1:100,a1:10},t());for(const a2 of [20,30,40]){s=applyMedia(s,"PASCAL",c,{kind:"area",a2},t());s=applyMedia(s,"PASCAL",c,{kind:"record"},t());}return applyMedia(s,"PASCAL",c,{kind:"seal"},t());}
describe("AC18–21 investigation",()=>{
 it("converts square centimetres to square metres; controls locked; rejects nonfinite and bounds",()=>{
  expect(hydraulic(100,10,20)).toEqual({p1:100000,p2:100000,f2:200,canLift:true});
  for(const v of [NaN,Infinity,-1,0,501])expect(()=>hydraulic(v,10,20)).toThrow();
  expect(()=>hydraulic(100,10,10)).toThrow();expect(()=>hydraulic(100,0,20)).toThrow();
  expect(()=>applyMedia(ready(),"PASCAL",config,{kind:"configure",f1:20,a1:2},t())).toThrow();
  for(const a2 of ["20",null,"",NaN,Infinity])expect(mediaActionSchema.safeParse({kind:"area",a2}).success).toBe(false);
  expect(mediaActionSchema.safeParse({kind:"record",p1:12,f2:2}).success).toBe(false);
 });
 it("rejects numeric duplicates, requires three observations, and pumping does not count",()=>{
  let s=applyMedia(undefined,"PASCAL",{}, {kind:"configure",f1:10,a1:50},t());
  s=applyMedia(s,"PASCAL",{}, {kind:"pump"},t());expect(s.active?.lift).toBe(0);expect(s.active?.rows).toHaveLength(0);
  s=applyMedia(s,"PASCAL",{}, {kind:"record"},t());
  s=applyMedia(s,"PASCAL",{}, {kind:"area",a2:Number("51.00")},t());
  expect(()=>applyMedia(s,"PASCAL",{}, {kind:"record"},t())).toThrow();
  expect(()=>applyMedia(s,"PASCAL",{}, {kind:"seal"},t())).toThrow();
 });
 it("serializes reload, archives full batches, and new batches have fresh evidence",()=>{
  const old=ready();const restored=JSON.parse(JSON.stringify(old));expect(investigationView(restored,"PASCAL")).toEqual(investigationView(old,"PASCAL"));
  let s=applyMedia(restored,"PASCAL",config,{kind:"reset"},t(10));expect(s.active).toBeUndefined();expect(s.archives[0].rows).toHaveLength(3);expect(s.archives[0].archivedAt).toBe(t(10));
  s=applyMedia(s,"PASCAL",config,{kind:"configure",f1:50,a1:20},t(11));expect(s.active?.rows).toHaveLength(0);expect(s.active?.id).not.toBe(old.active?.id);expect(investigationComplete(s.active)).toBe(false);
 });
 it("completes sealed observations without playback, including legacy failed video state",()=>{
  const s=ready({});expect(investigationComplete(s.active)).toBe(true);
  const legacy=JSON.parse(JSON.stringify(s));legacy.active.video={status:"FAILED",method:"NONE"};
  expect(investigationComplete(legacy.active)).toBe(true);
  delete legacy.active.sealedAt;expect(investigationComplete(legacy.active)).toBe(false);
 });
 it("rejects retired playback actions",()=>{
  for(const action of [{kind:"link-opened"},{kind:"playback",position:0},{kind:"watch-completed"},{kind:"media-failed",resource:"video"}])
   expect(mediaActionSchema.safeParse(action).success).toBe(false);
 });
 it("records manual source, units and controls, refuses generated fallback",()=>{
  let s:InvestigationState=applyMedia(undefined,"HYDROSTATIC",{}, {kind:"manual-configure",control:"synthetic fixed control"},t());
  expect(()=>applyMedia(s,"HYDROSTATIC",{}, {kind:"manual-record",x:1,y:2,unitX:"m",unitY:"Pa"},t())).toThrow();
  for(const x of [1,2,3])s=applyMedia(s,"HYDROSTATIC",{}, {kind:"manual-record",x,y:2*x,unitX:"u",unitY:"v"},t());
  s=applyMedia(s,"HYDROSTATIC",{}, {kind:"media-failed",resource:"simulation"},t());expect(s.active?.rows).toHaveLength(3);expect(s.active?.source).toBe("manual");expect(investigationView(s,"HYDROSTATIC").fallbackAvailable).toBe(false);
 });
});
