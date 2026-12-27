"use client";
import Link from "next/link";
import { SessionDetail, participantLabel, learningStatus, type ParticipantName } from "./session-detail";
import { downloadMonitoring, type ExportKind } from "./download";
import { TestSummary, posttestPrerequisite } from "./test-summary";
import { useEffect, useRef, useState } from "react";
import type { Monitoring } from "@/server/monitoring/service";
type Classroom = { id: string; code: string; runCode: string };

function Evidence({ title, value }: { title: string; value: unknown }) {
  return (
    <details>
      <summary>{title}</summary>
      <pre
        style={{
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          maxHeight: 360,
          overflow: "auto",
        }}
      >
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  );
}

export function MonitoringPanel({
  classrooms,
  researcher,
  view = "all",
  embedded = false,
}: {
  embedded?: boolean;
  classrooms: Classroom[];
  researcher: boolean;
  view?: "all" | "participants" | "sessions" | "resources";
}) {
  const [classId, setClassId] = useState(classrooms[0]?.id ?? "");
  const [data, setData] = useState<Monitoring | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [code, setCode] = useState(""),
    [body, setBody] = useState(""),
    [kind, setKind] = useState("TECHNICAL");
  const [links, setLinks] = useState<
      { code: string; name: string | null }[] | null
    >(null),
    [name, setName] = useState("");
  const [roster, setRoster] = useState<ParticipantName[]>([]);
  const pendingNote = useRef<{ signature: string; id: string } | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!embedded || !classId) return;
    let active = true;
    async function read(kind: string) {
      const response = await fetch(`/api/monitoring?classId=${encodeURIComponent(classId)}&kind=${kind}`, { cache: "no-store" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error?.message ?? "Gagal memuat progres peserta.");
      return json.data;
    }
    Promise.all([read("view"), researcher ? read("roster") : Promise.resolve([])]).then(([next, names]) => {
      if (active) { setData(next); setRoster(names); }
    }).catch(e => { if (active) setError(e instanceof Error ? e.message : "Gagal memuat progres peserta."); });
    return () => { active = false; };
  }, [embedded, classId, researcher]);

  async function api(query: string, method = "GET", payload?: unknown) {
    const response = await fetch(
      `/api/monitoring?classId=${encodeURIComponent(classId)}&kind=${query}`,
      {
        method,
        headers: payload ? { "Content-Type": "application/json" } : undefined,
        body: payload ? JSON.stringify(payload) : undefined,
        cache: "no-store",
      },
    );
    const json = await response.json();
    if (!response.ok)
      throw new Error(json.error?.message ?? "Permintaan gagal.");
    return json.data;
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Permintaan gagal.");
    } finally {
      setBusy(false);
    }
  }

  async function load() {
    const [next, names]: [Monitoring, ParticipantName[]] = await Promise.all([
      api("view"), researcher && view === "sessions" ? api("roster") : Promise.resolve([]),
    ]);
    setData(next);
    setRoster(names);
    setCode(next.participants.some(p => p.code === code) ? code : embedded ? "" : next.participants[0]?.code ?? "");
  }
  
  function labelFor(participantCode: string) {
    return participantLabel(roster.find(p => p.code === participantCode), data?.participants.findIndex(p => p.code === participantCode) ?? 0);
  }
  const participant = data?.participants.find((p) => p.code === code);
  return (
    <section id="monitoring" className={embedded ? "monitoring-panel" : "dash-panel monitoring-panel"}>
      {!embedded && <>
      <p className="eyebrow">Pemantauan kelas</p>
      <h2>{view === "sessions" ? "Pantau pembelajaran" : view === "resources" ? "Bahan yang digunakan kelas" : "Hasil tes dan peserta kelas"}</h2>
      <p>Pilih kelas, lalu tekan Muat data terbaru.</p>
      {view === "sessions" ? <p>Pilih peserta untuk meninjau percakapan, riwayat belajar, dan mencatat bantuan atau insiden.</p> : view === "resources" ? <p>Periksa dokumen dan versi bahan yang terikat pada kegiatan kelas. Pengubahan bahan dilakukan melalui <Link href="/peneliti/materi">Kelola Materi</Link>.</p> : <>
        <p>Hasil menggunakan kategori pemahaman, bukan nilai rapor 0–100. Paham konsep berarti jawaban dan alasan benar serta siswa yakin.</p>
        <p>Akses posttest mengikuti jadwal kelas dan kesiapan tes; belajar yang belum selesai tidak menghalanginya.</p>
      </>}
      {!researcher && <p>Pilih peserta untuk melihat hasil dan aktivitas belajarnya. Kode peserta tersedia di setiap baris; nama pribadi hanya dapat diakses peneliti.</p>}
      {!classrooms.length && <p>Belum ada kelas dalam cakupan Anda.</p>}
      <label>
        Kelas{" "}
        <select
          value={classId}
          disabled={busy}
          onChange={(e) => {
            setClassId(e.target.value);
            setData(null);
            setRoster([]);
            setLinks(null);
            setCode("");
            setBody("");
            setName("");
          }}
        >
          {classrooms.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code}{classrooms.filter(other => other.code === c.code).length > 1 ? ` · ${c.runCode}` : ""}
            </option>
          ))}
        </select>
      </label>{" "}
      </>}
      {embedded && !data && !error && <p role="status">Memuat progres peserta…</p>}
      <button
        className="dash-button"
        disabled={busy || !classId || (embedded && !data && !error)}
        onClick={() => void run(load)}
      >
        {busy ? "Memuat…" : "Muat data terbaru"}
      </button>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {data && (
        <>
          {view === "sessions" && <p role="status">{data.participants.length} peserta · {data.participants.filter(p => p.learning?.state.status === "COMPLETED").length} selesai belajar · {data.participants.filter(p => p.learning?.state.status === "IN_PROGRESS").length} sedang belajar · {data.participants.filter(p => !p.learning).length} belum mulai{data.participants.some(p => p.learning?.state.status === "BLOCKED") ? ` · ${data.participants.filter(p => p.learning?.state.status === "BLOCKED").length} terhenti` : ""}</p>}
          {view !== "resources" && view !== "sessions" && <><p>
            {data.participants.length} peserta ·{" "}
            {data.participants.filter((p) => p.flags.analysis_eligible).length}{" "}
            pre/post lengkap ·{" "}
            {data.participants.filter((p) => p.flags.teacher_assistance).length}{" "}
            dengan bantuan tercatat.
          </p>
          {researcher && <p className="dash-muted">
            {data.mode} · {data.version} · Semua peserta tetap diekspor.
            Kelengkapan tes terpisah dari ketuntasan perlakuan.
          </p>}
          </>}
          {(view === "all" || view === "participants") && <details>
          <summary>Unduh data kelas</summary>
          <p>Berkas CSV dapat dibuka di Excel atau aplikasi spreadsheet. Data menggunakan kode peserta.</p>
          <ul>
            <li><strong>Rincian jawaban tes:</strong> jawaban, alasan, keyakinan, dan kategori hasil setiap soal pretest/posttest.</li>
            <li><strong>Rekap siswa:</strong> satu baris per peserta, berisi status tes, hasil, perkembangan belajar, dan catatan bantuan. Beberapa kolom berisi rincian data.</li>
            {researcher && <li><strong>Arsip percakapan dan kegiatan:</strong> berkas JSON untuk peneliti/pengelola, berisi percakapan siswa–FluBot, riwayat kegiatan, hasil tes, serta catatan proses sistem.</li>}
          </ul>
          <div role="group" aria-label="Unduh data kelas">
            {([
              ["tests", "Unduh rincian jawaban (CSV)"],
              ["summary", "Unduh rekap siswa (CSV)"],
              ["audit", "Unduh arsip percakapan & kegiatan (JSON)"],
            ] satisfies [ExportKind, string][]).filter(([k]) => researcher || k !== "audit").map(([k, title]) => (
              <button
                type="button"
                className="dash-button"
                key={k}
                disabled={busy}
                onClick={() => void run(async () => {
                  await downloadMonitoring(classId, k);
                  setNotice("Berkas sudah disiapkan untuk diunduh. Periksa daftar unduhan browser Anda.");
                })}
              >
                {title}
              </button>
            ))}
          </div>
          </details>}
          {view === "resources" && <>
            <h3>Dokumen terikat</h3>
            <p>Versi paket pembelajaran: {data.resources.contentVersion ?? "Belum tersedia"}</p>
            {!data.resources.pdf.length ? <p>Belum ada dokumen yang terikat pada kegiatan kelas ini.</p> :
              <div style={{ overflowX: "auto" }}><table>
                <caption>Dokumen sumber kegiatan</caption>
                <thead><tr><th>Dokumen</th><th>Versi</th><th>Status</th><th>Indeks bahan</th></tr></thead>
                <tbody>{data.resources.pdf.map((pdf, index) => <tr key={index}>
                  <td>{pdf.title} <small>({pdf.code})</small></td><td>{pdf.version}</td>
                  <td>{pdf.status === "PUBLISHED" ? "Terbit" : pdf.status}</td>
                  <td>{pdf.index_code} · {pdf.index_version}</td>
                </tr>)}</tbody>
              </table></div>}
          </>}
          {view === "all" && researcher && <details><summary>Bahan dan rincian jadwal</summary>
          <p>
            Bagian ini menampilkan bahan dan jadwal yang disiapkan pengelola.
          </p>
          <Evidence
            title={`PDF terikat: ${data.resources.pdf.length}`}
            value={data.resources.pdf}
          />
          <Evidence
            title="Periode pertemuan & release posttest"
            value={{
              meeting: data.meeting,
              release: data.release,
              contentVersion: data.resources.contentVersion,
            }}
          />
          </details>}
          {(view === "all" || view === "participants") && <div style={{ overflowX: "auto" }}>
            <table>
              <caption>Hasil tes peserta · pilih peserta untuk melihat detail</caption>
              <thead>
                <tr>
                  <th>Peserta</th>
                  {researcher && <th>Kelompok</th>}
                  <th>Pretest</th><th>Posttest</th><th>Prasyarat posttest</th>
                  <th>Belajar</th>
                  {researcher && <th>Kelengkapan</th>}
                </tr>
              </thead>
              <tbody>
                {data.participants.map((p) => (
                  <tr key={p.code}>
                    <td>
                      <button
                        aria-expanded={code === p.code}
                        aria-controls={view === "all" ? "participant-activity" : undefined}
                        disabled={busy}
                        onClick={() => {
                          setCode(p.code);
                          setKind("TECHNICAL");
                          setBody("");
                          setName("");
                        }}
                      >
                        {researcher ? p.code : labelFor(p.code)}
                      </button>
                      {!researcher && <details><summary>Kode peserta</summary><small style={{ overflowWrap: "anywhere" }}>{p.code}</small></details>}
                      {researcher && p.fixture && <small> Fixture</small>}
                    </td>
                    {researcher && <td>{p.group}</td>}
                    <td><TestSummary compact={!researcher} test={p.tests.find(t => t.phase === "PRE")} /></td>
                    <td><TestSummary compact={!researcher} test={p.tests.find(t => t.phase === "POST")} /></td>
                    <td>{posttestPrerequisite(p.tests)}</td>
                    <td>
                      {learningStatus(p.learning)}
                    </td>
                    {researcher && <td>
                      {p.flags.analysis_eligible
                        ? "Pre/post lengkap"
                        : "Pre/post belum lengkap"}
                      <br />
                      Perlakuan:{" "}
                      {p.flags.treatment_complete === null
                        ? "Belum ada snapshot"
                        : p.flags.treatment_complete
                          ? "Lengkap"
                          : "Belum lengkap"}
                    </td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
          {view === "sessions" && !embedded && data.participants.length > 0 && <label>Peserta{" "}<select value={code} disabled={busy} onChange={e => {
            setCode(e.target.value); setBody(""); setKind("TECHNICAL");
          }}>{data.participants.map(p => <option key={p.code} value={p.code}>{labelFor(p.code)}</option>)}</select></label>}
          {embedded && data.participants.length > 0 && <div className="class-table-wrap"><table className="class-table">
            <caption>Peserta dan progres pembelajaran</caption>
            <thead><tr><th scope="col">Peserta</th><th scope="col">Progres belajar</th><th scope="col">Aktivitas</th></tr></thead>
            <tbody>{data.participants.map(p => <tr key={p.code}>
              <th scope="row">{labelFor(p.code)}</th>
              <td>{!p.learning ? "Belum mulai" : p.learning.state.status === "COMPLETED" ? "Selesai" : p.learning.state.status === "BLOCKED" ? "Pembelajaran terhenti" : "Sedang belajar"}</td>
              <td><button type="button" disabled={busy} aria-expanded={code === p.code} aria-controls="participant-activity" onClick={() => { setCode(code === p.code ? "" : p.code); setBody(""); setKind("TECHNICAL"); setNotice(""); }}>Lihat aktivitas<span className="sr-only"> {labelFor(p.code)}</span></button></td>
            </tr>)}</tbody>
          </table></div>}
          {view === "sessions" && researcher && data.participants.length > 0 && <p className="dash-muted">Peserta ditampilkan dengan nama akun jika nama belum diisi.</p>}
          {view !== "resources" && !data.participants.length && <p>Belum ada peserta di kelas ini.</p>}
          {view === "participants" && participant && <p><Link className="dash-button" href={`/peneliti/kelas/${classId}`}>Buka detail kelas untuk melihat aktivitas peserta</Link></p>}
          {(view === "all" || view === "sessions") && participant && (
            <article id="participant-activity">
              {embedded && <button type="button" onClick={() => { setCode(""); setBody(""); }}>Tutup aktivitas</button>}
              {view === "sessions" || !researcher ? <SessionDetail participant={participant} label={labelFor(participant.code)} /> : <>
              <h3>Detail {participant.code}</h3>
              <Evidence
                title="Sesi, jalur, target, prediksi & penguasaan"
                value={{
                  participation: participant.participation,
                  plan: participant.learning?.plan,
                  state: participant.learning?.state,
                  revision: participant.learning?.revision,
                }}
              />
              <Evidence
                title="Riwayat tahap, waktu & bantuan"
                value={participant.events}
              />
              <Evidence
                title="Sumber pengamatan, arsip"
                value={participant.learning?.state.investigations ?? {}}
              />
              <details>
                <summary>Percakapan ({participant.turns.length})</summary>
                {participant.turns.map((t) => (
                  <article key={t.id}>
                    <p>
                      {t.created_at} · {t.ai_mode ?? t.status} · {t.question_id}
                    </p>
                    <p>Siswa: {t.message}</p>
                    <p>FluBot: {t.reply ?? "Belum ada respons"}</p>
                    <Evidence title="Audit giliran" value={t.audit} />
                  </article>
                ))}
              </details>
              <Evidence
                title="Hasil tes & tindak lanjut"
                value={{
                  tests: participant.tests,
                  followups: participant.followups,
                  flags: participant.flags,
                }}
              />
              <h4>Catatan teknis & insiden</h4>
              {participant.notes.map((n) => (
                <p key={n.id}>
                  {n.created_at} · {n.kind} · {n.body}
                </p>
              ))}
              </>}
              <h4>Tambah catatan</h4>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(async () => {
                    const signature = JSON.stringify({
                      classId,
                      code,
                      kind,
                      body,
                    });
                    if (pendingNote.current?.signature !== signature)
                      pendingNote.current = {
                        signature,
                        id: crypto.randomUUID(),
                      };
                    await api("note", "POST", {
                      classId,
                      code,
                      kind,
                      body,
                      commandId: pendingNote.current.id,
                    });
                    pendingNote.current = null;
                    setBody("");
                    setData(await api("view"));
                    setNotice("Catatan tersimpan.");
                  });
                }}
              >
                <label>
                  Jenis{" "}
                  <select
                    value={kind}
                    disabled={busy}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    <option value="TECHNICAL">Bantuan teknis</option>
                    <option value="INCIDENT">Insiden</option>
                    {(researcher ||
                      participant.tests.some(
                        (t) => t.phase === "POST" && t.status !== "OPEN",
                      )) && (
                      <option value="CONCEPT_ASSISTANCE">
                        Bantuan konsep (catatan observasi)
                      </option>
                    )}
                  </select>
                </label>
                <label>
                  Catatan (tanpa nama pribadi)
                  <textarea
                    required
                    maxLength={2000}
                    value={body}
                    disabled={busy}
                    onChange={(e) => setBody(e.target.value)}
                  />
                </label>
                <button className="dash-button" disabled={busy || !body.trim()}>
                  Simpan catatan
                </button>
              </form>
            </article>
          )}
          {researcher && (view === "all" || view === "participants") && (
            <details>
              <summary>Identitas penghubung · khusus peneliti</summary>
              <p>
                Disimpan terpisah; tidak masuk ekspor default. Nama kosong
                berarti belum diisi.
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  void run(async () => setLinks(await api("identities")))
                }
              >
                Lihat penghubung nama–kode
              </button>
              {links?.map((l) => (
                <p key={l.code}>
                  {l.code}: {l.name ?? "Belum diisi"}
                </p>
              ))}
              {participant && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void run(async () => {
                      setLinks(await api("identities", "PUT", { code, name }));
                      setName("");
                      setNotice("Identitas penghubung tersimpan.");
                    });
                  }}
                >
                  <label>
                    Nama untuk {code}
                    <input
                      value={name}
                      required
                      maxLength={200}
                      disabled={busy}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <button disabled={busy || !name.trim()}>
                    Simpan identitas
                  </button>
                </form>
              )}
            </details>
          )}
        </>
      )}
    </section>
  );
}
