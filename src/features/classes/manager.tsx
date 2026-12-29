"use client";
import Link from "next/link";
import { MonitoringPanel } from "@/features/monitoring/panel";
import { ClassFacts, ClassTable, ParticipantTable } from "./presentation";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type {
  ClassDetail,
  ClassOptions,
  ClassSummary,
  StudentChoice,
} from "./contracts";
async function request<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(
    `/api/class-management${path}`,
    body === undefined
      ? { cache: "no-store" }
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error?.message ?? "Layanan belum tersedia.");
  return result.data as T;
}
export function ClassManager({
  researcher,
  admin = false,
  id,
}: {
  researcher: boolean;
  admin?: boolean;
  id?: string;
}) {
  const router = useRouter(),
    lock = useRef(false);
  const [page, setPage] = useState(1),
    [revision, setRevision] = useState(0);
  const [list, setList] = useState<{
    classes: ClassSummary[];
    hasMore: boolean;
  } | null>(null);
  const [detail, setDetail] = useState<ClassDetail | null>(null),
    [options, setOptions] = useState<ClassOptions | null>(null);
  const [error, setError] = useState(""),
    [success, setSuccess] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState(""),
    [results, setResults] = useState<StudentChoice[]>([]),
    [selected, setSelected] = useState<StudentChoice[]>([]);
  const [searched, setSearched] = useState(false),
    [review, setReview] = useState(false);
  const group = "EXPERIMENTAL";
  const base = researcher ? "/peneliti/kelas" : "/guru/kelas";
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      try {
        if (id) {
          const data = await request<ClassDetail>(`/${id}?page=${page}`);
          if (active) setDetail(data);
        } else {
          const data = await request<{
            classes: ClassSummary[];
            hasMore: boolean;
          }>(`?page=${page}`);
          if (active) setList(data);
        }
        if (researcher && !id) {
          const data = await request<ClassOptions>("?options=1");
          if (active) setOptions(data);
        }
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : "Gagal memuat kelas.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [id, page, revision, researcher]);
  async function action(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const hasMore = id ? detail?.hasMore : list?.hasMore;
  return (
    <section className="dash-panel class-manager">
      <header className="class-page-header">
        {id && (
          <Link className="class-back-link" href={base}>
            <span aria-hidden="true">← </span>Kembali ke daftar kelas
          </Link>
        )}
        <p className="class-eyebrow">
          {id
            ? "Detail kelas"
            : admin ? "Langkah 2 dari 4" : researcher
              ? "Langkah 1 dari 3"
              : "Kelas penugasan"}
        </p>
        <h1>
          {id
            ? (detail?.name ?? "Detail kelas")
            : researcher
              ? "Kelas & peserta"
              : "Kelas Anda"}
        </h1>
        <p className="class-page-description">
          {id
            ? "Kelola peserta dan lihat progres pembelajaran kelas dalam satu tempat."
            : admin ? "Langkah 2: buat kelas dan pilih guru, lalu daftarkan siswa pada menu Akun siswa. Penelitian Fluida Statis terhubung otomatis." : researcher
              ? "Langkah 1: buat kelas, pilih guru, lalu tambahkan peserta. Penelitian Fluida Statis terhubung otomatis."
              : "Lihat informasi dan peserta pada kelas yang ditugaskan kepada Anda."}
        </p>
      </header>
      <aside className="class-schedule-note" aria-label="Langkah berikutnya">
        <strong>
          {researcher
            ? "Setelah peserta siap, atur jadwal"
            : "Jadwal mengikuti peneliti"}
        </strong>
        <p>
          Kelas dan peserta dapat disiapkan sebelum tes dibuka.{" "}
          {researcher ? (
            <Link href="/peneliti/jadwal">Lanjut ke Jadwal →</Link>
          ) : (
            "Periksa pembukaan posttest di Kegiatan & Kesiapan."
          )}
        </p>
      </aside>
      {error && (
        <p className="class-notice class-notice-error" role="alert">
          {error}{" "}
          <button type="button" onClick={() => setRevision((v) => v + 1)}>
            Muat ulang
          </button>
        </p>
      )}
      {success && (
        <p className="class-notice class-notice-success" role="status">
          <strong>Berhasil.</strong> {success}
        </p>
      )}
      {loading ? (
        <p role="status">Memuat kelas…</p>
      ) : id && detail ? (
        <>
          <section
            className="class-section"
            aria-labelledby="class-information-title"
          >
            <div className="class-section-heading">
              <div>
                <p className="class-eyebrow">Ringkasan</p>
                <h2 id="class-information-title">Informasi kelas</h2>
              </div>
            </div>
            <ClassFacts classroom={detail} />
            <div className="class-readiness">
              <span className="class-readiness-label">Status kelas</span>
              <strong>{detail.readiness}</strong>
              <small>
                Kesiapan tes tetap mengikuti konfigurasi dan jadwal kegiatan.
              </small>
            </div>
            <div className="class-actions">
              <Link
                className="class-primary-link"
                href={researcher ? "/peneliti/jadwal" : "/guru/konfigurasi"}
              >
                Atur jadwal tes <span aria-hidden="true">↗</span>
              </Link>
              <Link
                className="class-secondary-link"
                href={researcher ? "/peneliti/hasil" : "/guru/hasil"}
              >
                Lihat hasil peserta <span aria-hidden="true">→</span>
              </Link>
            </div>
          </section>
          <section
            className="class-section"
            aria-labelledby="class-participants-title"
          >
            <div className="class-section-heading">
              <div>
                <p className="class-eyebrow">Keanggotaan</p>
                <h2 id="class-participants-title">Daftar peserta</h2>
              </div>
              <span className="class-total">{detail.participants} peserta</span>
            </div>
            {researcher ? <MonitoringPanel key={`${id}-${revision}`} classrooms={[{ id: detail.id, code: detail.name, runCode: detail.runCode }]} researcher view="sessions" embedded /> : detail.members.length ? (
              <>
                <ParticipantTable members={detail.members} page={page} />
                <p className="class-table-summary">
                  Menampilkan {(page - 1) * 50 + 1}–
                  {(page - 1) * 50 + detail.members.length} dari{" "}
                  {detail.participants} peserta.
                </p>
              </>
            ) : (
              <div className="class-empty">
                <strong>Belum ada peserta di kelas ini</strong>
                <p>
                  Peneliti dapat menambahkan akun siswa yang sudah tersedia.
                </p>
              </div>
            )}
            {!researcher && <nav aria-label="Halaman peserta">
              <button
                disabled={loading || page === 1}
                onClick={() => setPage((v) => v - 1)}
              >
                Sebelumnya
              </button>
              <span>Halaman {page}</span>
              <button
                disabled={loading || !hasMore}
                onClick={() => setPage((v) => v + 1)}
              >
                Berikutnya
              </button>
            </nav>}
          </section>
          {researcher && detail.membershipLocked && <p role="status" className="class-notice">Keanggotaan terkunci: kegiatan sudah dimulai atau partisipasi tercatat. Peserta tidak dapat ditambah atau dipindahkan.</p>}
          {admin && !detail.membershipLocked && <p><Link className="class-primary-link" href="/admin/akun-siswa">Daftar siswa baru dan pilih kelas ini</Link></p>}
          {researcher && !detail.membershipLocked && (
            <section
              className="class-section class-enrollment"
              aria-labelledby="class-add-title"
            >
              <div className="class-section-heading">
                <div>
                  <p className="class-eyebrow">Kelola keanggotaan</p>
                  <h2 id="class-add-title">Tambah peserta</h2>
                </div>
              </div>
              <p className="class-section-description">
                Cari akun siswa, pilih peserta, lalu periksa ringkasannya
                sebelum menyimpan. Akun dan kata sandi tetap sama. Maksimal 100
                peserta per penyimpanan.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void action(async () => {
                    setResults(
                      await request<StudentChoice[]>(
                        `/${id}?q=${encodeURIComponent(query)}`,
                      ),
                    );
                    setSearched(true);
                  });
                }}
              >
                <label htmlFor="student-search">
                  Username / kode akun siswa
                </label>
                <input
                  id="student-search"
                  value={query}
                  minLength={2}
                  maxLength={64}
                  required
                  pattern="[a-zA-Z0-9._\-]+"
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button className="class-primary-button" disabled={busy}>
                  Cari siswa
                </button>
              </form>
              {searched && (
                <p>
                  {results.length
                    ? "Maksimal 30 hasil. Persempit kata pencarian jika akun belum muncul."
                    : "Tidak ada akun siswa aktif yang sesuai."}
                </p>
              )}
              <fieldset disabled={busy || review}>
                <legend>Hasil pencarian siswa</legend>
                {results.map((s) => (
                  <label key={s.id} className="class-choice">
                    <input
                      type="checkbox"
                      disabled={
                        !!s.reason ||
                        (selected.length >= 100 &&
                          !selected.some((x) => x.id === s.id))
                      }
                      checked={selected.some((x) => x.id === s.id)}
                      onChange={(e) =>
                        setSelected((v) =>
                          e.target.checked
                            ? [...v, s]
                            : v.filter((x) => x.id !== s.id),
                        )
                      }
                    />
                    {s.username}
                    {s.reason && <small> — {s.reason}</small>}
                  </label>
                ))}
              </fieldset>
              <p>
                Peserta mengikuti pembelajaran Fluida Statis dengan chatbot.
              </p>
              <p className="class-selection-count">
                <strong>{selected.length}</strong> akun dipilih
              </p>
              {!review ? (
                <button
                  className="class-primary-button"
                  disabled={busy || !selected.length}
                  onClick={() => setReview(true)}
                >
                  Tinjau peserta
                </button>
              ) : (
                <div className="class-review">
                  <h3>Ringkasan penambahan</h3>
                  <p>
                    Kelas: {detail.name} · Kelompok:{" "}
                    {group === "EXPERIMENTAL" ? "Eksperimen" : "Kontrol"}
                  </p>
                  <ul>
                    {selected.map((s) => (
                      <li key={s.id}>{s.username}</li>
                    ))}
                  </ul>
                  <button disabled={busy} onClick={() => setReview(false)}>
                    Ubah pilihan
                  </button>{" "}
                  <button
                    className="class-primary-button"
                    disabled={busy}
                    onClick={() =>
                      void action(async () => {
                        const result = await request<{
                          added: number;
                          existing: number;
                        }>(`/${id}`, {
                          accountIds: selected.map((s) => s.id),
                          group,
                        });
                        setSelected([]);
                        setResults([]);
                        setSearched(false);
                        setReview(false);
                        setSuccess(
                          `${result.added} peserta ditambahkan. ${result.existing} sudah terdaftar.`,
                        );
                        setRevision((v) => v + 1);
                        router.refresh();
                      })
                    }
                  >
                    {busy ? "Menyimpan…" : "Simpan peserta"}
                  </button>
                </div>
              )}
            </section>
          )}
        </>
      ) : (
        <>
          {researcher && (
            <>
              <div className="class-list-toolbar">
                <h2>Daftar kelas</h2>
                <button
                  className="class-primary-button"
                  onClick={() => setCreating((v) => !v)}
                  aria-expanded={creating}
                >
                  <span aria-hidden="true">+ </span>Buat kelas
                </button>
              </div>
              {creating && options && (
                <form
                  className="class-create-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    void action(async () => {
                      const created = await request<{ id: string }>("", {
                        name: data.get("name"),

                        teacherAccountId: data.get("teacher"),
                      });
                      router.push(`${base}/${created.id}`);
                    });
                  }}
                >
                  <label htmlFor="class-name">Nama kelas</label>
                  <input
                    id="class-name"
                    name="name"
                    required
                    maxLength={120}
                    disabled={busy}
                  />
                  <label htmlFor="class-teacher">Guru penanggung jawab</label>
                  <select
                    id="class-teacher"
                    name="teacher"
                    required
                    disabled={busy}
                    defaultValue=""
                  >
                    <option value="">Pilih guru aktif</option>
                    {options.teachers
                      .filter((t) => !t.fixture)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.username}
                        </option>
                      ))}
                  </select>
                  {!options.teachers.some((t) => !t.fixture) && (
                    <p>
                      Unsur kelas belum lengkap: siapkan akun guru aktif
                      terlebih dahulu. {admin && <Link href="/admin/akun-guru">Daftar guru →</Link>}
                    </p>
                  )}
                  <button
                    className="class-primary-button"
                    disabled={busy || !options.teachers.some((t) => !t.fixture)}
                  >
                    {busy ? "Menyimpan…" : "Simpan kelas"}
                  </button>
                </form>
              )}
            </>
          )}
          {!list?.classes.length ? (
            <div className="class-empty">
              <strong>Belum ada kelas</strong>
              <p>
                {researcher
                  ? "Mulai dengan membuat kelas dan menetapkan guru penanggung jawab."
                  : "Kelas akan muncul setelah Peneliti menetapkan penugasan Anda."}
              </p>
            </div>
          ) : (
            <ClassTable classes={list.classes} page={page} base={base} />
          )}
        </>
      )}
      {!id && (
        <nav aria-label="Halaman daftar">
          <button
            disabled={loading || page === 1}
            onClick={() => setPage((v) => v - 1)}
          >
            Sebelumnya
          </button>{" "}
          <span>Halaman {page}</span>{" "}
          <button
            disabled={loading || !hasMore}
            onClick={() => setPage((v) => v + 1)}
          >
            Berikutnya
          </button>
        </nav>
      )}
    </section>
  );
}
