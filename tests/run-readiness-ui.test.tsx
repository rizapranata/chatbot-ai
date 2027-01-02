import { expect,it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ReadinessPanel } from "../src/features/run-readiness/panel";
import { TeacherReadiness } from "../src/features/run-readiness/teacher-readiness";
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
it("only offers a teacher activity selector when there are multiple activities", () => {
 const one = renderToStaticMarkup(<TeacherReadiness data={{...data,role:"TEACHER"}}/>);
 expect(one).not.toContain("<select");
 expect(one).toContain("Kegiatan kelas Anda");
 const multiple = renderToStaticMarkup(<TeacherReadiness data={{...data,role:"TEACHER",reports:[data.reports[0],{...data.reports[0],id:"other",code:"OTHER"}]}}/>);
 expect(multiple).toContain("<select");
 expect(multiple).toContain('value="other"');
 const empty = renderToStaticMarkup(<TeacherReadiness data={{...data,role:"TEACHER",reports:[]}}/>);
 expect(empty).not.toContain("<select");
 expect(empty).toContain("Belum ada kegiatan untuk kelas Anda");
});
it("summarizes missing preparation without equating ready checks with open access", () => {
 const pending = renderToStaticMarkup(<TeacherReadiness data={{...data,role:"TEACHER"}}/>);
 expect(pending).toContain("1 perlu disiapkan");
 expect(pending).toContain("Perlu perhatian pengelola");
 expect(pending).toContain("<details");
 expect(pending).not.toMatch(/<details[^>]* open/);
 const ready = renderToStaticMarkup(<TeacherReadiness data={{...data,role:"TEACHER",reports:[{...data.reports[0],requirements:data.reports[0].requirements.map(r=>({...r,ready:true}))}]}}/>);
 expect(ready).toContain("Persiapan lengkap");
 expect(ready).not.toContain("Perlu perhatian pengelola");
 expect(ready).toContain("bukan bahwa akses tes sudah dibuka");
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

it("keeps admin configuration tools available on demand and routes duplicate scheduling to Jadwal", () => {
 const html = renderToStaticMarkup(<ReadinessPanel data={{...data, role:"ADMIN"}}/>);
 expect(html).toContain("Konfigurasi &amp; kesiapan");
 expect(html).toContain("Pasangan pretest dan posttest");
 expect(html).toContain("Pasangan belum tersedia");
 expect(html).toContain("Rincian konfigurasi &amp; bantuan operator");
 expect(html).toContain("Paket JSON milik pengelola");
 expect(html).toContain("Pratinjau naskah lokal");
 expect(html).not.toMatch(/<details[^>]* open/);
 expect(html).not.toContain("Pembukaan posttest");
 expect(html).toContain('href="/peneliti/jadwal"');
 expect(html).toContain("bukan persetujuan penelitian");
});

it("does not present unexamined admin activities as ready", () => {
 const empty = renderToStaticMarkup(<ReadinessPanel data={{...data,role:"ADMIN",reports:[]}}/>);
 expect(empty).toContain("Belum ada kegiatan untuk diperiksa");
 expect(empty).not.toContain("<select");
 expect(empty).not.toContain("Rincian konfigurasi &amp; bantuan operator");
 const unchecked = renderToStaticMarkup(<ReadinessPanel data={{...data,role:"ADMIN",reports:[{...data.reports[0],requirements:[]}]}}/>);
 expect(unchecked).toContain("Status belum tersedia");
 expect(unchecked).not.toContain("Seluruh pemeriksaan terpenuhi");
});

it("shows server capability status independently from the requirement count", () => {
 const ready = renderToStaticMarkup(<ReadinessPanel data={{...data,role:"ADMIN",reports:[{...data.reports[0],requirements:data.reports[0].requirements.map(r=>({...r,ready:true})),capabilities:{...data.reports[0].capabilities,assessment:true}}]}}/>);
 expect(ready).toContain("Seluruh pemeriksaan terpenuhi");
 expect(ready).toContain("is-ready");
 expect(ready).toContain("is-pending");
 expect(ready).toContain("Akses tes tetap mengikuti jadwal kelas");
});
