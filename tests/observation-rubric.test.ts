import { expect, it } from "vitest";
import { checkObservationTable as check, type ObservationTable } from "../src/server/research/observation-rubric";
const hydro = (h:number) => ({h,pressure:9.8*h});
const a1 = ():ObservationTable => ({table:"A1",constants:{depth:3},rows:[0.5,1,1.5,2,2.5].map(h=>({...hydro(h),bottom:3-h}))});
const b1 = ():ObservationTable => ({table:"B1",constants:{a1:10,f1:50},rows:[50,100,200].map(a2=>({a2,f2:5*a2,p1:5,p2:5,direction:"naik"}))});
const c1 = ():ObservationTable => ({table:"C1",constants:{},rows:[2,5,8].map((mass,i)=>({mass,density:mass/0.005,state:(["terapung","melayang","tenggelam"] as const)[i],weight:mass*9.8,buoyancy:Math.min(mass*9.8,49),displaced:Math.min(mass,5)}))});
it("accepts supplied hydrostatic reference and inclusive tolerance boundaries",()=>{
 const d=a1();d.rows[0].pressure!+=0.5;d.rows[1].bottom!+=0.1;
 expect(check(d)).toMatchObject({status:"COMPLETE",canProceed:true});
 d.rows[0].pressure!+=0.001;expect(check(d).status).toBe("RECHECK");
});
it("preserves swapped depth misconceptions after one recheck without changing observations",()=>{
 const d=a1();for(const r of d.rows)[r.h,r.bottom]=[r.bottom,r.h];const original=structuredClone(d);
 expect(check(d).issues.some(i=>i.code==="DEPTH_COLUMNS_SWAPPED")).toBe(true);
 expect(check(d)).toMatchObject({status:"RECHECK",canProceed:false});
 expect(check(d,true)).toMatchObject({status:"RECORDED_WITH_NOTES",canProceed:true});expect(d).toEqual(original);
});
it("never accepts missing required rows or D after exhausting recheck",()=>{
 const d=a1();d.rows.pop();delete d.constants.depth;
 expect(check(d,true)).toMatchObject({status:"INCOMPLETE",canProceed:false});
});
it("checks vessel controls and a maximum pressure spread of 1 kPa",()=>{
 const d={table:"A2",rows:["persegi","trapesium","bejana berhubungan"].map(label=>({...hydro(1),label,areaDescription:"sedang"}))};
 expect(check(d).status).toBe("COMPLETE");d.rows[0].h=1.1;
 expect(check(d).issues.some(i=>i.code==="CONTROL_DEPTH")).toBe(true);
});
it("requires the fourth volume comparison at the same depth as row two",()=>{
 const d={table:"A3",rows:[0.5,1,1.5,1].map((h,i)=>({...hydro(h),label:String(i)}))};
 expect(check(d).status).toBe("COMPLETE");d.rows[3]= {...hydro(2),label:"wadah lain"};
 expect(check(d).issues.some(i=>i.code==="KEY_COMPARISON")).toBe(true);
});
it("checks liquid density and the 2m control in A4",()=>{
 const d={table:"A4",rows:[700,1000,1420].map((density,i)=>({h:2,density,pressure:density*9.8*2/1000,label:["bensin","air","madu"][i]}))};
 expect(check(d).status).toBe("COMPLETE");d.rows[2].density=1000;
 expect(check(d).issues.some(i=>i.code==="LIQUID_DENSITY")).toBe(true);
});
it("does not turn optional direction table or optional force table into a gate",()=>{
 for(const table of ["A5","B2"])expect(check({table,rows:[]})).toMatchObject({status:"OPTIONAL",canProceed:true});
});
it("accepts Pascal reference, recalculates from actual constants and logs calculated pressure",()=>{
 const d=b1();d.constants={a1:5,f1:20};d.rows=d.rows.map(r=>({...r,f2:4*r.a2!,p1:4,p2:4,pressureCalculated:true}));
 expect(check(d)).toMatchObject({status:"COMPLETE",pressureCalculated:[1,2,3]});
});
it("requires fixed variables and three distinct Pascal areas even after recheck",()=>{
 const d=b1();d.constants={};expect(check(d,true).canProceed).toBe(false);
 d.constants={a1:10,f1:50};d.rows[2]=d.rows[1];expect(check(d,true).canProceed).toBe(false);
});
it("checks optional fourth Pascal row and records pressure/direction misconceptions",()=>{
 const d=b1();d.rows.push({a2:40,f2:200,p1:50,p2:200,direction:"turun"});
 const report=check(d);expect(report.status).toBe("RECHECK");
 expect(report.issues.map(i=>i.code)).toEqual(expect.arrayContaining(["PRESSURE_PAIR","PISTON_DIRECTION","FORCE_PRESSURE_CONFUSION"]));
 expect(check(d,true).canProceed).toBe(true);
});
it("enforces Pascal tolerance, input ranges and optional B2 positive inputs",()=>{
 const d=b1();d.rows[0].f2=252.5;expect(check(d).status).toBe("COMPLETE");
 d.rows[0].f2=252.51;expect(check(d).issues.some(i=>i.code==="OUTPUT_FORCE")).toBe(true);
 d.constants.a1=21;expect(check(d).issues.some(i=>i.code==="FIXED_RANGE")).toBe(true);
 expect(check({table:"B2",rows:[{f1:20,a1:0,a2:100,f2:200,p1:2,p2:2}]}).issues.some(i=>i.code==="POSITIVE_INPUTS")).toBe(true);
});
it("accepts the three Archimedes states without confusing weight with buoyancy",()=>{
 expect(check(c1()).status).toBe("COMPLETE");const d=c1();d.rows[2].buoyancy=78.4;
 expect(check(d).issues.some(i=>i.code==="STATIC_FORCE")).toBe(true);
});
it("checks full submersion in C2 and reserves free-text force names for semantic review",()=>{
 const d={table:"C2",rows:["tidak ada","gaya tangan","gaya dorong dasar"].map(otherForce=>({fullySubmerged:true,buoyancy:49,weight:78.4,otherForce}))};
 expect(check(d)).toMatchObject({status:"COMPLETE",semanticReviewRequired:true});
 d.rows[0].fullySubmerged=false;expect(check(d).status).toBe("RECHECK");
});
it("checks submerged volume, displaced water and material control in C3",()=>{
 const d={table:"C3",rows:[2,5,8].map(volume=>({volume,mass:1.6*volume,displaced:volume,buoyancy:9.8*volume,fullySubmerged:true}))};
 expect(check(d).status).toBe("COMPLETE");d.rows[1].mass=5;
 expect(check(d).issues.some(i=>i.code==="SAME_MATERIAL")).toBe(true);
});
it("distinguishes held and released readings in C4 and accepts alternative liquid densities",()=>{
 const d={table:"C4",rows:[800,1000,1200].map(density=>({density,buoyancy:density*9.8*0.005,fullySubmerged:true,state:density<1000?"tenggelam":density>1000?"terapung":"melayang"}))};
 expect(check(d).status).toBe("COMPLETE");d.rows[2].buoyancy=49;
 expect(check(d).issues.some(i=>i.code==="HELD_FORCE")).toBe(true);
});
it("rejects nonfinite values, unknown fields and invented table identifiers",()=>{
 for(const d of [{table:"A0",rows:[]},{table:"A1",rows:[{h:NaN}]},{table:"A1",rows:[{h:Infinity}]},{table:"A1",rows:[],forcePass:true}])expect(()=>check(d)).toThrow();
});

it("requires all concept tables and forbids duplicates or substitution by optional tables",async()=>{
 const {checkObservationSet}=await import("../src/server/research/observation-rubric");
 expect(checkObservationSet("PASCAL",[b1()]).canProceed).toBe(true);
 expect(checkObservationSet("PASCAL",[{table:"B2",rows:[]}])).toMatchObject({canProceed:false,missing:["B1"]});
 expect(checkObservationSet("HYDROSTATIC",[a1()])).toMatchObject({canProceed:false,missing:["A2","A3","A4"]});
 expect(()=>checkObservationSet("PASCAL",[b1(),b1()])).toThrow();
 expect(()=>checkObservationSet("PASCAL",[a1()])).toThrow();
 const d=b1();d.rows[0].p2=7;
 expect(checkObservationSet("PASCAL",[d]).canProceed).toBe(false);
 expect(checkObservationSet("PASCAL",[d],new Set(["A1"])).canProceed).toBe(false);
 expect(checkObservationSet("PASCAL",[d],new Set(["B1"])).canProceed).toBe(true);
});
