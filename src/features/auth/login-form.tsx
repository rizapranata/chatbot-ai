"use client";
import { useState, type FormEvent } from "react";

export function LoginForm({ expired = false }: { expired?: boolean }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const data = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/auth/sign-in/username", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: data.get("username"),
          password: data.get("password"),
        }),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(body.error?.message ?? "Belum dapat masuk. Coba lagi.");
        return;
      }
      if (!["/siswa", "/guru", "/peneliti"].includes(body.data?.redirectTo))
        throw new Error("Unexpected redirect");
      window.location.assign(body.data.redirectTo);
    } catch {
      setError(
        "Tidak dapat menghubungi layanan. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <form onSubmit={submit} className="auth-fields">
      {expired && (
        <p className="auth-notice" role="status">
          Sesi berakhir. Silakan masuk kembali.
        </p>
      )}
      <label htmlFor="username">Kode peserta atau nama pengguna</label>
      <input
        id="username"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        maxLength={64}
        disabled={pending}
      />
      <label htmlFor="password">Kata sandi</label>
      <input
        id="password"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        maxLength={128}
        disabled={pending}
      />
      <p className="auth-error" role="alert">
        {error}
      </p>
      <button className="auth-primary" type="submit" disabled={pending}>
        {pending ? "Memeriksa akun…" : "Masuk"}
      </button>
      <p className="auth-help">
        Gunakan akun yang disiapkan pengelola. Pendaftaran mandiri belum dibuka.
        Jika lupa kata sandi, hubungi pengelola.
      </p>
    </form>
  );
}
