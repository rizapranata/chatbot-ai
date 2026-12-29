"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

type Account = {
  id: string;
  name: string | null;
  username: string;
  enabled: boolean;
};
type Classroom = {
  id: string;
  name: string;
  teacher: string;
  participants: number;
};
async function request<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const response = await fetch(`/api/admin/accounts${path}`, {
    method,
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error?.message ?? "Layanan belum tersedia.");
  return result.data;
}
export function AccountManager({ role }: { role: "TEACHER" | "STUDENT" }) {
  const fieldId = useId();
  const student = role === "STUDENT",
    label = student ? "siswa" : "guru";
  const [list, setList] = useState<{
    accounts: Account[];
    hasMore: boolean;
  } | null>(null);
  const [options, setOptions] = useState<{
    classes: Classroom[];
    hasTeacher: boolean;
  } | null>(null);
  const [page, setPage] = useState(1),
    [query, setQuery] = useState(""),
    [search, setSearch] = useState("");
  const [revision, setRevision] = useState(0),
    [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const [creating, setCreating] = useState(false),
    [classId, setClassId] = useState("");
  const [target, setTarget] = useState<{
    account: Account;
    action: "disable" | "reset-password";
  } | null>(null);
  const container = useRef<HTMLElement>(null);
  const lock = useRef(false),
    confirmation = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const root = container.current;
    // Also clear secrets when Next.js hides a cached route, not just after submit.
    return () => {
      root
        ?.querySelectorAll<HTMLInputElement>('input[type="password"]')
        .forEach((input) => {
          input.value = "";
        });
    };
  }, []);
  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError("");
      await Promise.all([
        request<{ accounts: Account[]; hasMore: boolean }>(
          `?role=${role}&q=${encodeURIComponent(search)}&page=${page}`,
        ),
        student
          ? request<{ classes: Classroom[]; hasTeacher: boolean }>("?options=1")
          : Promise.resolve(null),
      ])
        .then(([accounts, choices]) => {
          if (active) {
            setList(accounts);
            setOptions(choices);
          }
        })
        .catch((e) => {
          if (active) {
            setList(null);
            setOptions(null);
            setError(e instanceof Error ? e.message : "Gagal memuat akun.");
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }
    void load();
    return () => {
      active = false;
    };
  }, [role, student, page, search, revision]);
  useEffect(() => {
    if (target) confirmation.current?.showModal();
  }, [target]);
  async function save(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await fn();
      setRevision((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan akun.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function closeConfirmation() {
    confirmation.current?.close();
    setTarget(null);
  }
  const selected = options?.classes.find((c) => c.id === classId);
  return (
    <section
      ref={container}
      className="dash-panel class-manager account-manager"
      aria-busy={busy}
    >
      <header className="class-page-header">
        <p className="class-eyebrow">Administrasi akun</p>
        <h1>Akun {label}</h1>
        <p>Kelola akun {label} dan lanjutkan persiapan kelas melalui langkah berikut.</p>
        <nav className="admin-workflow" aria-label="Alur administrasi">
          {[
            { href: "/admin/akun-guru", label: "Akun guru", hint: "Daftarkan guru", active: !student },
            { href: "/peneliti/kelas", label: "Kelas", hint: "Pilih guru kelas", active: false },
            { href: "/admin/akun-siswa", label: "Akun siswa", hint: "Daftarkan ke kelas", active: student },
            { href: "/peneliti/jadwal", label: "Jadwal", hint: "Atur kegiatan", active: false },
          ].map((step, index) => (
            <Link key={step.href} href={step.href} className="admin-workflow-step" aria-current={step.active ? "page" : undefined}>
              <span className="admin-step-number" aria-hidden="true">{index + 1}</span>
              <span className="admin-step-text"><strong>{step.label}</strong><small>{step.active ? "Halaman ini" : step.hint}</small></span>
            </Link>
          ))}
        </nav>
      </header>
      {!target && error && (
        <p role="alert" className="class-notice class-notice-error">
          {error}{" "}
          <button onClick={() => setRevision((v) => v + 1)}>Coba lagi</button>
        </p>
      )}
      {success && (
        <p role="status" className="class-notice class-notice-success">
          {success}
        </p>
      )}
      <div className="class-list-toolbar">
        <h2>Daftar {label}</h2>
        <button
          className="class-primary-button"
          disabled={busy || loading || !list}
          aria-expanded={creating}
          onClick={() => setCreating((v) => !v)}
        >
          Daftar {label}
        </button>
      </div>
      {creating && (
        <form
          className="class-create-form"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              fields = new FormData(form);
            void save(async () => {
              await request("", "POST", {
                role,
                name: fields.get("name"),
                username: fields.get("username"),
                password: fields.get("password"),
                ...(student ? { classId } : {}),
              });
              form.reset();
              setClassId("");
              setCreating(false);
              setPage(1);
              setQuery("");
              setSearch("");
              setSuccess(
                `Akun ${label} berhasil dibuat. ${student ? "Siswa langsung terdaftar di kelas." : "Lanjutkan membuat kelas dan pilih guru ini."} Serahkan password melalui kanal privat.`,
              );
            });
          }}
        >
          <label htmlFor={fieldId + "-account-name"}>Nama {label}</label>
          <input
            id={fieldId + "-account-name"}
            name="name"
            required
            maxLength={200}
            disabled={busy}
            autoComplete="off"
          />
          <label htmlFor={fieldId + "-account-username"}>Username</label>
          <input
            id={fieldId + "-account-username"}
            name="username"
            required
            minLength={3}
            maxLength={64}
            pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{2,63}"
            disabled={busy}
            autoCapitalize="none"
            autoComplete="off"
            aria-describedby={fieldId + "-username-help"}
          />
          <small id={fieldId + "-username-help"}>
            3–64 karakter: huruf, angka, titik, garis bawah atau tanda hubung.
            Huruf besar disimpan sebagai huruf kecil.
          </small>
          <label htmlFor={fieldId + "-account-password"}>Password awal</label>
          <input
            id={fieldId + "-account-password"}
            name="password"
            type="password"
            required
            minLength={12}
            maxLength={128}
            disabled={busy}
            autoComplete="new-password"
            aria-describedby={fieldId + "-password-help"}
          />
          <small id={fieldId + "-password-help"}>
            12–128 karakter. Serahkan langsung kepada pemilik melalui kanal
            privat. Password tidak dapat ditampilkan kembali.
          </small>
          {student && (
            <>
              <label htmlFor={fieldId + "-account-class"}>Kelas</label>
              <select
                id={fieldId + "-account-class"}
                required
                value={classId}
                disabled={busy || loading || !options?.classes.length}
                onChange={(e) => setClassId(e.target.value)}
              >
                <option value="">Pilih kelas yang menerima siswa</option>
                {options?.classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.teacher} · {c.participants} anggota
                  </option>
                ))}
              </select>
              {selected && (
                <p>
                  Guru: <strong>{selected.teacher}</strong> ·{" "}
                  {selected.participants} anggota. Kelompok mengikuti protokol
                  penelitian.
                </p>
              )}
              {!loading && options && !options.classes.length && (
                <p>
                  {options.hasTeacher ? (
                    <>
                      Belum ada kelas yang menerima siswa.{" "}
                      <Link href="/peneliti/kelas">
                        Buat kelas dan pilih guru
                      </Link>
                      , atau periksa kelas yang sudah terkunci.
                    </>
                  ) : (
                    <>
                      Belum ada guru aktif.{" "}
                      <Link href="/admin/akun-guru">
                        Daftar guru terlebih dahulu
                      </Link>
                      , kemudian buat kelas.
                    </>
                  )}
                </p>
              )}
            </>
          )}
          <button
            className="class-primary-button"
            disabled={busy || (student && (loading || !selected))}
          >
            {busy ? "Menyimpan…" : `Simpan akun ${label}`}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setCreating(false);
              setClassId("");
            }}
          >
            Batal
          </button>
        </form>
      )}
      <form
        className="account-search"
        onSubmit={(e) => {
          e.preventDefault();
          setSearch(query.trim());
          setPage(1);
        }}
      >
        <label htmlFor={fieldId + "-account-search"}>
          Cari nama atau username
        </label>
        <input
          id={fieldId + "-account-search"}
          value={query}
          maxLength={200}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button disabled={loading || busy}>Cari akun</button>
      </form>
      {loading ? (
        <p role="status">Memuat akun…</p>
      ) : (
        list && (
          <>
            {!list.accounts.length ? (
              <div className="class-empty">
                <strong>
                  {search
                    ? "Tidak ada akun yang cocok"
                    : `Belum ada akun ${label}`}
                </strong>
                <p>
                  {search
                    ? "Ubah kata pencarian."
                    : `Gunakan tombol Daftar ${label} untuk memulai.`}
                </p>
              </div>
            ) : (
              <div className="class-table-wrap account-table-wrap" role="region" aria-label={`Daftar akun ${label}, geser untuk melihat semua kolom`} tabIndex={0}>
                <table className="class-table account-table">
                  <caption className="sr-only">Daftar akun {label}</caption>
                  <thead>
                    <tr>
                      <th scope="col">No.</th>
                      <th scope="col">Nama</th>
                      <th scope="col">Username</th>
                      <th scope="col">Status</th>
                      <th scope="col">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.accounts.map((a, index) => (
                      <tr key={a.id}>
                        <td className="class-row-number">{(page - 1) * 20 + index + 1}</td>
                        <th scope="row">{a.name ?? a.username}</th>
                        <td>{a.username}</td>
                        <td>{a.enabled ? "Aktif" : "Nonaktif"}</td>
                        <td>
                          <div className="account-table-actions">
                            {a.enabled ? (["reset-password", "disable"] as const).map(action => (
                              <button
                                key={action}
                                disabled={busy}
                                aria-label={`${action === "disable" ? "Nonaktifkan" : "Reset password"} ${a.username}`}
                                onClick={() => {
                                  setError("");
                                  setTarget({ account: a, action });
                                }}
                              >
                                {action === "disable" ? "Nonaktifkan" : "Reset password"}
                              </button>
                            )) : "—"}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <nav aria-label="Halaman akun" className="class-actions">
              <button
                disabled={busy || page === 1}
                onClick={() => setPage((v) => v - 1)}
              >
                Sebelumnya
              </button>
              <span>Halaman {page}</span>
              <button
                disabled={busy || !list.hasMore}
                onClick={() => setPage((v) => v + 1)}
              >
                Berikutnya
              </button>
            </nav>
          </>
        )
      )}
      <dialog
        ref={confirmation}
        className="account-dialog"
        aria-labelledby={fieldId + "-account-confirm-title"}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) closeConfirmation();
        }}
      >
        {target && (
          <form
            className="class-create-form"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget,
                fields = new FormData(form);
              void save(async () => {
                await request(`/${target.account.id}`, "PATCH", {
                  action: target.action,
                  ...(target.action === "reset-password"
                    ? { password: fields.get("password") }
                    : {}),
                });
                form.reset();
                setSuccess(
                  `${target.action === "disable" ? "Akun dinonaktifkan" : "Password direset"}: ${target.account.username}. Seluruh sesi akun tersebut dicabut.`,
                );
                closeConfirmation();
              });
            }}
          >
            <h2 id={fieldId + "-account-confirm-title"}>
              {target.action === "disable"
                ? "Nonaktifkan akun"
                : "Reset password"}{" "}
              {target.account.username}?
            </h2>
            <p>
              {target.account.name} (@{target.account.username}). Semua sesi
              akun ini akan berakhir. Riwayat penelitian tetap tersimpan.
            </p>
            {error && (
              <p role="alert" className="class-notice-error">
                {error}
              </p>
            )}
            {target.action === "reset-password" && (
              <>
                <label htmlFor={fieldId + "-reset-password"}>
                  Password baru
                </label>
                <input
                  id={fieldId + "-reset-password"}
                  name="password"
                  type="password"
                  required
                  minLength={12}
                  maxLength={128}
                  autoComplete="new-password"
                  disabled={busy}
                />
                <p>
                  Serahkan password baru melalui kanal privat. Password tidak
                  dapat ditampilkan kembali.
                </p>
              </>
            )}
            <button type="button" disabled={busy} onClick={closeConfirmation}>
              Batal
            </button>
            <button className="class-primary-button" disabled={busy}>
              {busy ? "Menyimpan…" : "Ya, konfirmasi"}
            </button>
          </form>
        )}
      </dialog>
    </section>
  );
}
