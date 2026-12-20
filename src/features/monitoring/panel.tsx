"use client";
import { downloadMonitoring, type ExportKind } from "./download";
import { TestSummary, posttestPrerequisite } from "./test-summary";
import { useRef, useState } from "react";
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
}: {
  classrooms: Classroom[];
  researcher: boolean;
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
  const pendingNote = useRef<{ signature: string; id: string } | null>(null);
  const [notice, setNotice] = useState("");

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
    const next: Monitoring = await api("view");
    setData(next);
    setCode(next.participants[0]?.code ?? "");
  }
  
  const participant = data?.participants.find((p) => p.code === code);
  return (
    <section id="monitoring" className="dash-panel monitoring-panel">
      <p className="eyebrow">Pemantauan kelas</p>
      <h2>Hasil tes dan peserta kelas</h2>
      <p>Pilih kelas, lalu tekan Muat data terbaru. Hasil pretest dan posttest ditampilkan untuk setiap kode peserta. Klik kode untuk melihat rincian dan mencatat bantuan.</p>
      <p>Hasil menggunakan kategori pemahaman, bukan nilai rapor 0–100. Paham konsep berarti jawaban dan alasan benar serta siswa yakin. Jumlah soal yang dipahami ditampilkan bersama hasil tiap konsep.</p>
      <p>Prasyarat pretest terpenuhi jika tes sudah dikumpulkan atau waktunya habis. Akses posttest tetap mengikuti jadwal kelas dan kesiapan tes; belajar atau video yang belum selesai tidak menghalanginya. Daftar anggota kelas dikelola oleh pengelola.</p>
      {!researcher && <p>Identitas ditampilkan sebagai kode peserta. Gunakan kode yang dibagikan pengelola untuk mengenali siswa; penghubung nama dan kode hanya dapat diakses peneliti.</p>}
      {!classrooms.length && <p>Belum ada kelas untuk Anda. Hubungi pengelola untuk menambahkan kelas.</p>}
      <p>
        Gunakan kode peserta pada catatan. Guru mencatat bantuan teknis dan
        insiden; catatan tidak mengubah tahap maupun hasil tes.
      </p>
      <label>
        Kelas{" "}
        <select
          value={classId}
          disabled={busy}
          onChange={(e) => {
            setClassId(e.target.value);
            setData(null);
            setLinks(null);
            setCode("");
            setBody("");
            setName("");
          }}
        >
          {classrooms.map((c) => (
            <option key={c.id} value={c.id}>
              {c.runCode} · {c.code}
            </option>
          ))}
        </select>
      </label>{" "}
      <button
        className="dash-button"
        disabled={busy || !classId}
        onClick={() => void run(load)}
      >
        {busy ? "Memuat…" : "Muat data terbaru"}
      </button>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {data && (
        <>
          <p>
            {data.participants.length} peserta ·{" "}
            {data.participants.filter((p) => p.flags.analysis_eligible).length}{" "}
            pre/post lengkap ·{" "}
            {data.participants.filter((p) => p.flags.teacher_assistance).length}{" "}
            dengan bantuan tercatat.
          </p>
          <p className="dash-muted">
            {data.mode} · {data.version} · Semua peserta tetap diekspor.
            Kelengkapan tes terpisah dari ketuntasan perlakuan.
          </p>
          <h3>Unduh data kelas</h3>
          <p>Berkas CSV dapat dibuka di Excel atau aplikasi spreadsheet. Data menggunakan kode peserta.</p>
          <ul>
            <li><strong>Rincian jawaban tes:</strong> jawaban, alasan, keyakinan, dan kategori hasil setiap soal pretest/posttest.</li>
            <li><strong>Rekap siswa:</strong> satu baris per peserta, berisi status tes, hasil, perkembangan belajar, dan catatan bantuan. Beberapa kolom berisi rincian data.</li>
            <li><strong>Arsip percakapan dan kegiatan:</strong> berkas JSON untuk peneliti/pengelola, berisi percakapan siswa–FluBot, riwayat kegiatan, hasil tes, serta catatan proses sistem.</li>
          </ul>
          <div role="group" aria-label="Unduh data kelas">
            {([
              ["tests", "Unduh rincian jawaban (CSV)"],
              ["summary", "Unduh rekap siswa (CSV)"],
              ["audit", "Unduh arsip percakapan & kegiatan (JSON)"],
            ] satisfies [ExportKind, string][]).map(([k, title]) => (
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
          <details><summary>Bahan dan rincian jadwal</summary>
          <p>
            Bagian ini menampilkan bahan dan jadwal yang disiapkan pengelola.
          </p>
          <Evidence
            title={`PDF terikat: ${data.resources.pdf.length}`}
            value={data.resources.pdf}
          />
          <Evidence
            title={`Video dikonfigurasi: ${Object.keys(data.resources.video).length}`}
            value={data.resources.video}
          />
          <Evidence
            title="Periode pertemuan & release posttest"
            value={{
              meeting: data.meeting,
              release: data.release,
              contentVersion: data.resources.contentVersion,
            }}
          />
          </details>
          <div style={{ overflowX: "auto" }}>
            <table>
              <caption>Hasil pretest, posttest, dan prasyarat peserta</caption>
              <thead>
                <tr>
                  <th>Kode</th>
                  <th>Kelompok</th>
                  <th>Pretest</th><th>Posttest</th><th>Prasyarat posttest</th>
                  <th>Belajar</th>
                  <th>Kelengkapan</th>
                </tr>
              </thead>
              <tbody>
                {data.participants.map((p) => (
                  <tr key={p.code}>
                    <td>
                      <button
                        disabled={busy}
                        onClick={() => {
                          setCode(p.code);
                          setKind("TECHNICAL");
                          setBody("");
                          setName("");
                        }}
                      >
                        {p.code}
                      </button>
                      {p.fixture && <small> Fixture</small>}
                    </td>
                    <td>{p.group}</td>
                    <td><TestSummary test={p.tests.find(t => t.phase === "PRE")} /></td>
                    <td><TestSummary test={p.tests.find(t => t.phase === "POST")} /></td>
                    <td>{posttestPrerequisite(p.tests)}</td>
                    <td>
                      {p.learning
                        ? `${p.learning.state.status} · ${p.learning.state.stage}`
                        : "Belum mulai"}
                    </td>
                    <td>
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {participant && (
            <article>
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
                title="Sumber pengamatan, arsip & video evidence"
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
          {researcher && (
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
