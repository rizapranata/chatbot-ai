"use client";
import { useEffect, useId, useRef, useState } from "react";
type Entry = {
  configurationReady: boolean;
  configurationReason: string;
  classId: string;
  classCode: string;
  runCode: string;
  opensAt: string | null;
  closesAt: string | null;
  durationSeconds: number | null;
  releasedOpens: string | null;
  releasedCloses: string | null;
};
type Selection = { opensAt: string; closesAt: string };
const local = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
};
const format = (iso: string) =>
  new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso));
const minutes = (seconds: number) =>
  new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(
    seconds / 60,
  );

function ClassSchedule({
  entry: e,
  now,
  onSaved,
}: {
  entry: Entry;
  now: number;
  onSaved: () => void;
}) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const min = e.opensAt
    ? local(
        new Date(
          Math.ceil(Date.parse(e.opensAt) / 60000) * 60000,
        ).toISOString(),
      )
    : "";
  const max = e.closesAt ? local(e.closesAt) : "";
  const [start, setStart] = useState(min),
    [end, setEnd] = useState(max);
  const [confirmation, setConfirmation] = useState<Selection | null>(null);
  const confirmationRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (confirmation) confirmationRef.current?.focus();
  }, [confirmation]);
  const [saved, setSaved] = useState<Selection | null>(null);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const released =
    saved ??
    (e.releasedOpens && e.releasedCloses
      ? { opensAt: e.releasedOpens, closesAt: e.releasedCloses }
      : null);
  const expired = !!e.closesAt && Date.parse(e.closesAt) <= now;
  const available =
    e.configurationReady && !!e.opensAt && !!e.closesAt && !expired;
  const status = released
    ? now >= Date.parse(released.closesAt)
      ? "Akses berakhir"
      : now >= Date.parse(released.opensAt)
        ? "Akses dibuka"
        : "Sudah dijadwalkan"
    : expired
      ? "Rentang jadwal berakhir"
      : available
        ? "Belum dibuka"
        : "Menunggu pengelola";
  const zone = new Intl.DateTimeFormat("id-ID", { timeZoneName: "long" })
    .formatToParts(new Date(now))
    .find((p) => p.type === "timeZoneName")?.value;
  function review() {
    setError("");
    const a = new Date(start).getTime(),
      b = new Date(end).getTime();
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) {
      setError("Waktu tutup harus setelah waktu buka.");
      return;
    }
    if (a < Date.parse(e.opensAt!) || b > Date.parse(e.closesAt!)) {
      setError("Pilih waktu di dalam rentang yang disediakan pengelola.");
      return;
    }
    if (b <= Date.now()) {
      setError("Waktu tutup sudah lewat. Pilih waktu yang akan datang.");
      return;
    }
    setConfirmation({
      opensAt: new Date(a).toISOString(),
      closesAt: new Date(b).toISOString(),
    });
  }
  async function release() {
    if (!confirmation || busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/posttest-schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ classId: e.classId, ...confirmation }),
      });
      if (r.status === 401) {
        window.location.replace("/login?reason=expired");
        return;
      }
      const b = await r.json();
      if (!r.ok)
        throw new Error(
          b.error?.message ?? "Jadwal belum tersimpan. Coba lagi.",
        );
      setSaved(confirmation);
      setConfirmation(null);
      onSaved();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Koneksi terputus. Coba simpan lagi dengan jadwal yang sama.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <tr>
        <th scope="row" id={`${id}-title`}>{e.classCode}</th>
        <td>{e.runCode}</td>
        <td>{e.durationSeconds ? `${minutes(e.durationSeconds)} menit` : "Belum diatur"}</td>
        <td className="posttest-table-window">
          {(released?.opensAt ?? e.opensAt) && (released?.closesAt ?? e.closesAt) ? (
            <>
              <span>{format((released?.opensAt ?? e.opensAt)!)}</span>
              <span>s.d. {format((released?.closesAt ?? e.closesAt)!)}</span>
              <small>{released ? "Akses kelas" : "Rentang tersedia"}</small>
            </>
          ) : "Belum diatur"}
        </td>
        <td>
          <span className={`posttest-status ${released ? "is-saved" : ""}`}>
            {status}
          </span>
        </td>
        <td>
          <button
            type="button"
            className="dash-button"
            aria-expanded={expanded}
            aria-controls={`${id}-details`}
            aria-label={`${expanded ? "Tutup rincian" : available && !released ? "Atur akses" : "Lihat rincian"} ${e.classCode}`}
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Tutup" : available && !released ? "Atur akses" : "Rincian"}
          </button>
        </td>
      </tr>
      <tr id={`${id}-details`} hidden={!expanded} className="posttest-detail-row">
        <td colSpan={6}>
          <section className="posttest-class-detail" aria-labelledby={`${id}-title`}>
            <div className="posttest-duration">
              <strong>
                {e.durationSeconds
                  ? `${minutes(e.durationSeconds)} menit`
                  : "Durasi belum diatur"}
              </strong>
              <span>
                per siswa, sejak menekan Mulai tes. Waktu pengerjaan tetap dibatasi
                waktu tutup kelas.
              </span>
            </div>
            {released ? (
              <div className="posttest-saved" role="status">
                <p className="posttest-saved-title">✓ Jadwal kelas sudah tersimpan</p>
                <dl className="posttest-date-summary">
                  <div>
                    <dt>Akses dibuka</dt>
                    <dd>{format(released.opensAt)}</dd>
                  </div>
                  <div>
                    <dt>Akses ditutup</dt>
                    <dd>{format(released.closesAt)}</dd>
                  </div>
                </dl>
                <p>
                  Zona waktu: {zone}.{" "}
                  {now >= Date.parse(released.closesAt)
                    ? "Waktu akses kelas ini sudah berakhir."
                    : "Siswa yang pretestnya sudah selesai (dikumpulkan atau waktu habis) dapat memulai posttest selama akses dibuka."}
                </p>
                <p className="posttest-note">
                  Tidak perlu menekan tombol lagi. Jadwal yang tersimpan tidak dapat
                  diubah.
                </p>
              </div>
            ) : !available ? (
              <div className="posttest-unavailable">
                <strong>
                  {expired
                    ? "Jadwal perlu disiapkan kembali"
                    : "Kelas belum dapat dibuka"}
                </strong>
                <p>
                  {expired
                    ? "Jadwal posttest kelas ini sudah berakhir. Untuk pelaksanaan berikutnya, Peneliti menyiapkan kelas dan peserta, kemudian mengisi halaman Jadwal. Riwayat kelas ini tetap tersimpan."
                    : "Pengelola perlu melengkapi instrumen dan jadwal kelas. Setelah siap, Anda dapat menetapkan waktu akses di sini."}
                </p>
                <details>
                  <summary>Lihat rincian kesiapan</summary>
                  <p>{e.configurationReason}</p>
                </details>
              </div>
            ) : (
              <>
                <div className="posttest-window">
                  <span>Waktu yang tersedia dari pengelola</span>
                  <strong>
                    {format(e.opensAt!)} — {format(e.closesAt!)}
                  </strong>
                </div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    review();
                  }}
                  aria-label={`Jadwal ${e.classCode}`}
                >
                  <fieldset
                    className="posttest-fields"
                    disabled={busy || !!confirmation}
                  >
                    <legend>Tentukan kapan siswa boleh mengakses posttest</legend>
                    <div className="posttest-date-fields">
                      <label htmlFor={`${id}-start`}>
                        Buka akses
                        <input
                          id={`${id}-start`}
                          type="datetime-local"
                          required
                          name="opensAt"
                          value={start}
                          min={min}
                          max={max}
                          onChange={(event) => {
                            setStart(event.target.value);
                            setError("");
                          }}
                          aria-describedby={`${id}-timezone`}
                        />
                      </label>
                      <label htmlFor={`${id}-end`}>
                        Tutup akses
                        <input
                          id={`${id}-end`}
                          type="datetime-local"
                          required
                          name="closesAt"
                          value={end}
                          min={min}
                          max={max}
                          onChange={(event) => {
                            setEnd(event.target.value);
                            setError("");
                          }}
                          aria-describedby={`${id}-timezone`}
                        />
                      </label>
                    </div>
                    <p id={`${id}-timezone`} className="posttest-note">
                      Mengikuti zona waktu perangkat: <strong>{zone}</strong>. Jam
                      menggunakan format 24 jam.
                    </p>
                  </fieldset>
                  {!confirmation && (
                    <div className="posttest-actions">
                      <button className="dash-button primary" type="submit">
                        Tinjau jadwal →
                      </button>
                      <p>Anda akan memeriksa ringkasan sebelum jadwal disimpan.</p>
                    </div>
                  )}
                </form>
                {confirmation && (
                  <section
                    className="posttest-confirm"
                    aria-label="Konfirmasi jadwal"
                    role="region"
                    tabIndex={-1}
                    ref={confirmationRef}
                  >
                    <h4>Jadwal ini sudah sesuai?</h4>
                    <p>
                      Anda akan membuka posttest untuk <strong>{e.classCode}</strong>.
                    </p>
                    <dl className="posttest-date-summary">
                      <div>
                        <dt>Buka akses</dt>
                        <dd>{format(confirmation.opensAt)}</dd>
                      </div>
                      <div>
                        <dt>Tutup akses</dt>
                        <dd>{format(confirmation.closesAt)}</dd>
                      </div>
                    </dl>
                    {Date.parse(confirmation.opensAt) <= now && (
                      <p>
                        Waktu buka sudah lewat. Akses akan dibuka setelah Anda
                        menyimpan jadwal ini.
                      </p>
                    )}
                    {e.durationSeconds &&
                    Date.parse(confirmation.closesAt) -
                      Math.max(now, Date.parse(confirmation.opensAt)) <
                      e.durationSeconds * 1000 ? (
                      <p>
                        <strong>
                          Waktu akses yang tersisa kurang dari{" "}
                          {minutes(e.durationSeconds)} menit.
                        </strong>{" "}
                        Siswa tidak akan mendapat durasi penuh.
                      </p>
                    ) : null}
                    <p>
                      <strong>Setelah disimpan, jadwal tidak dapat diubah.</strong>{" "}
                      Siswa yang mulai mendekati waktu tutup memiliki waktu pengerjaan
                      lebih singkat.
                    </p>
                    <div className="posttest-confirm-actions">
                      <button
                        className="dash-button primary"
                        type="button"
                        disabled={busy}
                        onClick={() => void release()}
                      >
                        {busy ? "Menyimpan jadwal…" : "Ya, simpan jadwal"}
                      </button>
                      <button
                        className="dash-button"
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirmation(null);
                          setError("");
                        }}
                      >
                        Kembali mengatur
                      </button>
                    </div>
            </section>
          )}
        </>
      )}
      {error && (
        <p className="posttest-error" role="alert">
          {error}
        </p>
      )}
          </section>
        </td>
      </tr>
    </>
  );
}

export function PosttestSchedule() {
  const [rows, setRows] = useState<Entry[] | null>(null),
    [error, setError] = useState(""),
    [revision, setRevision] = useState(0);
  const [now, setNow] = useState(0);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const searchId = useId();
  const query = search.trim().toLocaleLowerCase("id-ID");
  const filtered = (rows ?? []).filter(entry =>
    `${entry.classCode} ${entry.runCode}`.toLocaleLowerCase("id-ID").includes(query),
  );
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const offset = (currentPage - 1) * pageSize;
  const visibleRows = filtered.slice(offset, offset + pageSize);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    let active = true;
    fetch("/api/posttest-schedules", { cache: "no-store" })
      .then(async (r) => {
        if (r.status === 401) {
          window.location.replace("/login?reason=expired");
          return;
        }
        const b = await r.json();
        if (!r.ok)
          throw new Error(b.error?.message ?? "Jadwal belum dapat dimuat.");
        if (active) {
          setRows(b.data);
          setError("");
          setNow(Date.now());
        }
      })
      .catch((err) => {
        if (active)
          setError(
            err instanceof Error ? err.message : "Jadwal belum dapat dimuat.",
          );
      });
    return () => {
      active = false;
    };
  }, [revision]);
  return (
    <section className="dash-panel posttest-schedules">
      <header className="posttest-intro">
        <span className="posttest-overline">PENGATURAN AKSES SISWA</span>
        <h2>Pembukaan posttest</h2>
        <p>
          Pilih waktu akses untuk setiap kelas. Siswa terdaftar di kelas dapat
          mulai setelah pretest selesai, baik dikumpulkan maupun waktu habis.
        </p>
      </header>
      <ol className="posttest-steps" aria-label="Langkah membuka posttest">
        <li>
          <span>1</span>Pilih kelas
        </li>
        <li>
          <span>2</span>Atur waktu akses
        </li>
        <li>
          <span>3</span>Periksa & simpan
        </li>
      </ol>
      <p className="posttest-help">
        Akses dibuka untuk satu kelas, bukan dipilih per siswa. Pembelajaran
        yang belum selesai tidak menghalangi siswa mengikuti posttest.
      </p>
      {error && (
        <div className="posttest-error" role="alert">
          <p>{error}</p>
          <button
            className="dash-button"
            onClick={() => setRevision((v) => v + 1)}
          >
            Coba muat ulang
          </button>
        </div>
      )}
      {!rows && !error && <p role="status">Memuat daftar kelas…</p>}
      {rows?.length === 0 && (
        <p className="posttest-unavailable">
          Belum ada kelas untuk Anda. Hubungi pengelola untuk menambahkan kelas.
        </p>
      )}
      {!!rows?.length && (
        <>
          <div className="posttest-list-controls">
            <div className="posttest-search">
              <label htmlFor={searchId}>Cari kelas atau pelaksanaan</label>
              <input id={searchId} type="search" value={search} placeholder="Ketik nama kelas atau pelaksanaan…"
                onChange={event => { setSearch(event.target.value); setPage(1); }} />
            </div>
            <label className="posttest-page-size">Kelas per halaman
              <select value={pageSize} onChange={event => { setPageSize(Number(event.target.value)); setPage(1); }}>
                {[10, 25, 50].map(size => <option key={size} value={size}>{size}</option>)}
              </select>
            </label>
            {search && <button className="dash-button" type="button" onClick={() => { setSearch(""); setPage(1); }}>Hapus pencarian</button>}
          </div>
          <p className="posttest-note" role="status">
            {filtered.length ? `Menampilkan ${offset + 1}–${Math.min(offset + pageSize, filtered.length)} dari ${filtered.length} kelas${query ? ` (total ${rows.length} kelas)` : ""}.` : "Tidak ada kelas yang cocok. Coba nama kelas atau pelaksanaan lain."}
            {" "}Urutan: kelas terbaru dibuat.
          </p>
          <p className="posttest-note">Waktu mengikuti zona waktu perangkat. Pilih Atur akses atau Rincian untuk membuka detail kelas. Geser tabel ke samping pada layar kecil.</p>
          <div className="class-table-wrap posttest-table-wrap" role="region" aria-label="Daftar pembukaan posttest per kelas" tabIndex={0}>
            <table className="class-table posttest-table">
              <caption className="sr-only">Pembukaan posttest per kelas</caption>
              <thead>
                <tr>
                  <th scope="col">Kelas</th>
                  <th scope="col">Pelaksanaan</th>
                  <th scope="col">Durasi per siswa</th>
                  <th scope="col">Waktu akses</th>
                  <th scope="col">Status</th>
                  <th scope="col">Tindakan</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((e) => (
                  <ClassSchedule
                    key={e.classId}
                    entry={e}
                    now={now}
                    onSaved={() => setRevision((v) => v + 1)}
                  />
                ))}
                {filtered.length === 0 && <tr><td colSpan={6}>Tidak ada hasil pencarian.</td></tr>}
              </tbody>
            </table>
          </div>
          <nav className="posttest-pagination" aria-label="Halaman pembukaan posttest">
            <button className="dash-button" type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Sebelumnya</button>
            <span>Halaman {currentPage} dari {pageCount}</span>
            <button className="dash-button" type="button" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>Berikutnya</button>
          </nav>
        </>
      )}
    </section>
  );
}
