import {describe,it,expect,vi,afterEach} from "vitest";
import {syntheticPdf} from "../fixtures/development/pdf";
import {extractPdf,chunks} from "../src/server/materials/extract";
import {OllamaEmbedder,validateVectors} from "../src/server/materials/ollama";
import {escapeHtml} from "../src/server/materials/storage";
const spec={model:"fixture:latest",digest:"a".repeat(64),dimensions:3};
afterEach(()=>vi.unstubAllGlobals());
describe("PDF and embedding contract",()=>{
 it("extracts actual PDF page boundaries and requires visual review",async()=>{const pages=await extractPdf(syntheticPdf(["SYNTHETIC river page one for the software pipeline.","SYNTHETIC second page for private extraction review."]));expect(pages).toHaveLength(2);expect(pages[1].page).toBe(2);expect(pages[1].text).toContain("second page");expect(pages.every(p=>p.warnings.includes("VISUAL_FORMULA_REVIEW_REQUIRED"))).toBe(true);});
 it("flags empty/scanned pages and fails corrupt documents",async()=>{expect((await extractPdf(syntheticPdf([""])))[0].warnings).toContain("EMPTY_OR_SCANNED");await expect(extractPdf(Buffer.from("%PDF-invalid"))).rejects.toThrow();});
 it("chunks within pages and escapes developer previews",()=>{expect(chunks("x".repeat(1800))).toHaveLength(3);expect(chunks("")).toEqual([]);expect(escapeHtml('<script>"&')).toBe('&lt;script&gt;&quot;&amp;');});
 it("refuses invalid dimensions, zero vectors and nonfinite output",()=>{for(const raw of [[[0,0,0]],[[1,2]],[[1,NaN,2]],[]])expect(()=>validateVectors(raw,1,3)).toThrow();});
 it("uses embed only, refuses truncation, pins digest before and after",async()=>{
  const mock=vi.fn(async(url:string,init?:RequestInit)=>{if(url.endsWith('/api/tags'))return Response.json({models:[{name:spec.model,digest:spec.digest}]});expect(url).toMatch(/\/api\/embed$/);expect(JSON.parse(init!.body as string).truncate).toBe(false);return Response.json({model:spec.model,embeddings:[[1,2,3]]});});vi.stubGlobal('fetch',mock);
  expect(await new OllamaEmbedder().embed(['fixture'],spec)).toEqual([[1,2,3]]);expect(mock).toHaveBeenCalledTimes(3);
 });
 it("blocks model drift and malformed Ollama output",async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>Response.json({models:[{name:spec.model,digest:'b'.repeat(64)}]})));await expect(new OllamaEmbedder().embed(['fixture'],spec)).rejects.toThrow();
  vi.stubGlobal('fetch',vi.fn(async(url:string)=>Response.json(url.endsWith('/api/tags')?{models:[{name:spec.model,digest:spec.digest}]}:{model:spec.model,embeddings:[[1,2]]})));await expect(new OllamaEmbedder().embed(['fixture'],spec)).rejects.toThrow();
 });
});
