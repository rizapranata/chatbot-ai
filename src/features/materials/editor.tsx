"use client";
import { useEffect, useState } from "react";
import { concepts, conceptNames, type Concept } from "@/features/assessment/contracts";
import { stages, stageLabels, type Stage } from "@/features/learning/contracts";
import type { PageMap, ExtractedPage } from "@/server/materials/contracts";
import { emptyReview, editableReview, endpoint, rangePages, request, unmappedPages, type Material, type Review } from "./client";

const confirmations = {formulasChecked:"Rumus, simbol, dan tabel sudah diperiksa",extractionMatchesSource:"Hasil ekstraksi sesuai PDF sumber",noAssessmentKeys:"Tidak memuat kunci asesmen privat",approvedForStudentMaterial:"Bukti ahli menyetujui materi untuk siswa"} as const;
export function MaterialEditor({material,draft,onSaved,onPublish,onDirty}:{material:Material;draft:boolean;onDirty:(dirty:boolean)=>void;onSaved:()=>void;onPublish:(id:string,revision:number)=>Promise<void>}) {
 const [loaded,setLoaded]=useState(false),[page,setPage]=useState(1),[preview,setPreview]=useState<ExtractedPage|null>(null);
 const [map,setMap]=useState<PageMap>([]),[review,setReview]=useState<Review>(emptyReview),[evidence,setEvidence]=useState("");
 const [revision,setRevision]=useState(material.revision),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [reload,setReload]=useState(0),[from,setFrom]=useState(1),[to,setTo]=useState(1),[concept,setConcept]=useState<Concept>(concepts[0]),[selectedStages,setSelectedStages]=useState<Stage[]>([]);
 useEffect(()=>{onDirty(dirty);},[dirty,onDirty]);
 const editable=draft&&material.status==="DRAFT"&&loaded;
 const resource=draft?"drafts":"documents";
 useEffect(()=>{
  let active=true;
  request<Material[]>(resource,undefined,{id:material.id}).then(([d])=>{if(!active)return;setMap(d.page_map??[]);setReview(editableReview(d.review));setEvidence(d.review?.expertEvidence.join("\n")??"");setRevision(d.revision);setLoaded(true);setDirty(false);setError("");}).catch(e=>{if(active)setError(e.message);});
  return()=>{active=false;};
 },[material.id,resource,reload]);
 useEffect(()=>{
  let active=true;
  request<Material[]>(resource,undefined,{id:material.id,page:String(page)}).then(([d])=>{if(active)setPreview(d.page??null);}).catch(e=>{if(active)setError(e.message);});
  return()=>{active=false;};
 },[material.id,resource,page,reload,material.page_count]);
 useEffect(()=>{if(!dirty)return;const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();};window.addEventListener("beforeunload",guard);return()=>window.removeEventListener("beforeunload",guard);},[dirty]);
 function changeMap(remove=false){
  try{const pages=rangePages(from,to,material.page_count);if(!remove&&!selectedStages.length)throw new Error("Pilih sedikitnya satu tahap pembelajaran.");
   const remaining=map.filter(m=>!pages.includes(m.page));
   setMap((remove?remaining:[...remaining,...pages.map(page=>({page,concept,stages:selectedStages}))]).sort((a,b)=>a.page-b.page));
   setReview({...emptyReview(),expertEvidence:review.expertEvidence});setDirty(true);setError("");setNotice("Pemetaan diubah; pemeriksaan sebelumnya dibatalkan. Simpan draf untuk menyimpan perubahan.");
  }catch(e){setError((e as Error).message);}
 }
 async function save(){setBusy(true);setError("");try{
  const data=await request<{revision:number}>("drafts",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:material.id,revision,pageMap:map,review:{...review,expertEvidence:evidence.split("\n").map(s=>s.trim()).filter(Boolean)}})});
  setRevision(data.revision);setDirty(false);setNotice("Draf tersimpan di server. Pemeriksaan dapat dilanjutkan setelah reload.");onSaved();
 }catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 const missing=unmappedPages(material.page_count,map);
 const reviewComplete=Object.keys(confirmations).every(k=>review[k as keyof typeof confirmations])&&review.reviewedPages.length===material.page_count&&!!evidence.trim()&&map.length>0;
 const pdf=endpoint("pdf",{id:material.id,...(draft?{draft:"true"}:{})});
 return <section className="dash-panel material-editor" aria-label={`Tinjau ${material.title}`}>
  <h2>{material.title} · versi {material.version}</h2>
  <p>{draft?"Review draf":"Materi existing · hanya baca"} · {material.page_count} halaman. Nomor mengacu pada urutan halaman PDF.</p>
  <p role="status">{!loaded?"Memuat draf…":dirty?"Perubahan belum tersimpan":notice||"Data tersimpan dimuat dari server."}</p>
  {error&&<p role="alert">{error} <button type="button" className="dash-button" onClick={()=>{if(!dirty||window.confirm("Buang perubahan lokal dan muat draf dari server?")){setLoaded(false);setPreview(null);setReload(n=>n+1);}}}>Muat ulang dari server</button></p>}
  {material.purpose!=="MATERIAL"?<p>Instrumen asesmen privat tidak dapat dipratinjau atau diterbitkan sebagai materi.</p>:<>
   <a className="dash-button" href={`${pdf}#page=${page}`} target="_blank" rel="noreferrer">Buka PDF privat di tab baru</a>
   <div className="material-preview">
    <iframe title={`PDF privat ${material.title}, halaman ${page}`} src={`${pdf}#page=${page}`} key={page} />
    <div><label>Halaman PDF<select value={page} onChange={e=>{setPreview(null);setPage(Number(e.target.value));}} disabled={!material.page_count}>{Array.from({length:material.page_count},(_,i)=><option key={i+1} value={i+1}>Halaman {i+1}</option>)}</select></label>
     <h3>Hasil ekstraksi halaman {page}</h3>
     {!preview?<p role="status">{material.page_count?"Memuat ekstraksi…":"Ekstraksi belum tersedia. Tunggu pekerjaan selesai."}</p>:<><pre className="material-text">{preview.text||"Tidak ada teks yang dapat diekstrak."}</pre>{preview.warnings.length>0&&<p role="alert">Peringatan ekstraksi: {preview.warnings.join(", ")}. Halaman pindai/kosong atau glyph rusak menghalangi publikasi; unggah versi PDF perbaikan.</p>}</>}
     {draft&&<label className="material-check"><input type="checkbox" disabled={!editable||busy||!preview} checked={review.reviewedPages.includes(page)} onChange={e=>{setReview({...review,reviewedPages:e.target.checked?[...review.reviewedPages,page]:review.reviewedPages.filter(p=>p!==page)});setDirty(true);}}/>Saya telah membandingkan halaman {page} dengan PDF</label>}
    </div>
   </div>
   <h3>Pemetaan subkonsep dan tahap</h3>
   <p>Tidak ada pemetaan ilmiah otomatis. Halaman belum dipetakan: {missing.length?missing.join(", "):"tidak ada"}. Hanya halaman terpetakan masuk sumber indeks; seluruh halaman tetap wajib diperiksa.</p>
   {draft&&<fieldset disabled={!editable||busy}><legend>Terapkan pemetaan pada rentang pilihan</legend>
    <div className="material-fields"><label>Dari halaman<input type="number" min={1} max={material.page_count} value={from} onChange={e=>setFrom(Number(e.target.value))}/></label><label>Sampai halaman<input type="number" min={1} max={material.page_count} value={to} onChange={e=>setTo(Number(e.target.value))}/></label><label>Subkonsep<select value={concept} onChange={e=>setConcept(e.target.value as Concept)}>{concepts.map(c=><option key={c} value={c}>{conceptNames[c]}</option>)}</select></label></div>
    <div className="material-checks">{stages.map(s=><label className="material-check" key={s}><input type="checkbox" checked={selectedStages.includes(s)} onChange={e=>setSelectedStages(e.target.checked?[...selectedStages,s]:selectedStages.filter(v=>v!==s))}/>{stageLabels[s]}</label>)}</div>
    <p>Penerapan mengganti pemetaan pada rentang yang dipilih dan membatalkan konfirmasi review sebelumnya.</p>
    <button type="button" className="dash-button" onClick={()=>changeMap()}>Terapkan rentang</button>{" "}<button type="button" className="dash-button" onClick={()=>changeMap(true)}>Hapus pemetaan rentang</button>
   </fieldset>}
   <details><summary>Lihat pemetaan ({map.length} halaman)</summary>{map.length?<ul>{map.map(m=><li key={m.page}>Halaman {m.page}: {conceptNames[m.concept]} · {m.stages.map(s=>stageLabels[s]).join(", ")}</li>)}</ul>:<p>Belum ada halaman dipetakan.</p>}</details>
   <fieldset disabled={!editable||busy}><legend>Bukti validasi dan review</legend>
    <label>Referensi bukti validasi ahli (satu per baris)<textarea value={evidence} onChange={e=>{setEvidence(e.target.value);setDirty(true);}} placeholder="Nomor berita acara, tanggal, atau rujukan dokumen persetujuan"/></label>
    <p>Catat persetujuan yang sudah ada; isian ini tidak menggantikan validasi ahli. Diperiksa: {review.reviewedPages.length} dari {material.page_count} halaman.</p>
    {Object.entries(confirmations).map(([key,label])=><label className="material-check" key={key}><input type="checkbox" checked={review[key as keyof typeof confirmations]} onChange={e=>{setReview({...review,[key]:e.target.checked});setDirty(true);}}/>{label}</label>)}
   </fieldset>
   {draft&&<div className="material-actions"><button className="dash-button primary" disabled={!editable||busy||!dirty} onClick={save}>{busy?"Menyimpan…":"Simpan draf"}</button><button className="dash-button" disabled={!editable||busy||dirty||!reviewComplete} onClick={async()=>{if(!window.confirm("Terbitkan versi ini? Pemetaan dan review akan dibekukan; koreksi memerlukan versi baru."))return;setBusy(true);try{await onPublish(material.id,revision);}finally{setBusy(false);}}}>Terbitkan versi</button><p>Publikasi memerlukan draf tersimpan, pemetaan, bukti validasi, dan review seluruh halaman. Server memeriksa peringatan ekstraksi. Materi terbit belum berarti indeks siap atau terhubung ke run.</p></div>}
  </>}
 </section>;
}
