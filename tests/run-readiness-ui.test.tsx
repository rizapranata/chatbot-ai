import { expect,it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ReadinessPanel } from "../src/features/run-readiness/panel";
import type { RunReadiness } from "../src/server/run-readiness/service";
const data:RunReadiness={checkedAt:"2030-01-01T00:00:00Z",role:"RESEARCHER",instruments:[],reports:[{id:"run",code:"TEST ONLY",requirements:[{code:"PAIR",ready:false,reason:"Pasangan belum tersedia",action:"Operator mengimpor instrumen"}],capabilities:{assessment:false,learning:false,dialogue:false,fullLearning:false,research:false},pre:null,post:null,learning:null,index:null,dialogue:null,classes:[]}]};
it("explains missing setup, operator handoff and research separation without default content",()=>{
 const html=renderToStaticMarkup(<ReadinessPanel data={data}/>);
 expect(html).toContain("Pasangan belum tersedia");expect(html).toContain("Operator mengimpor instrumen");
 expect(html).toContain("belum menyimpan konfigurasi");expect(html).toContain("persetujuan penelitian");
 expect(html).toContain("Pratinjau naskah lokal");expect(html).toContain("Tidak ada penerjemahan otomatis");
 expect(html).toContain("Paket JSON milik pengelola");expect(html).toContain('href="/peneliti/materi"');
 expect(html).not.toContain('value="5400"');
});
it("teacher has scoped read-only configuration with existing release workflow",()=>{
 const html=renderToStaticMarkup(<ReadinessPanel data={{...data,role:"TEACHER"}}/>);
 expect(html).toContain("Kegiatan &amp; Kesiapan");
 expect(html).toContain("Kesesuaian pretest dan posttest");
 expect(html).toContain("Tidak ada pemilihan siswa satu per satu");
 expect(html).not.toContain("assessment:configure");
 expect(html).not.toContain("non-fixture");
 expect(html).not.toContain("Pratinjau naskah lokal");
 expect(html).not.toContain("Siapkan pilihan instrumen");expect(html).not.toContain("Paket JSON milik pengelola");
 expect(html).not.toContain('href="/peneliti/materi"');expect(html).toContain("Pembukaan posttest");
});
