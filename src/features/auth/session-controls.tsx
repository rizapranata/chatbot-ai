"use client";
import { useEffect, useState } from "react";

export function SessionControls({ expiresAt }: { expiresAt: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const expired = () => window.location.replace("/login?reason=expired");
    const timeout = window.setTimeout(
      expired,
      Math.max(0, Date.parse(expiresAt) - Date.now()),
    );
    let active = true;
    const check = async () => {
      try {
        const r = await fetch("/api/auth/session", { cache: "no-store" });
        if (active && r.status === 401) expired();
      } catch {
        /* A network error is not proof of session expiry. */
      }
    };
    const interval = window.setInterval(check, 30000);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearTimeout(timeout);
      clearInterval(interval);
      window.removeEventListener("focus", check);
    };
  }, [expiresAt]);
  async function logout() {
    setPending(true);
    setError("");
    try {
      const r = await fetch("/api/auth/sign-out", { method: "POST" });
      if (!r.ok) throw new Error("Sign out failed");
      window.location.replace("/login");
    } catch {
      setError("Belum dapat keluar. Coba lagi.");
      setPending(false);
    }
  }
  return (
    <div>
      <button className="auth-primary" onClick={logout} disabled={pending}>
        {pending ? "Keluar…" : "Keluar"}
      </button>
      <p role="alert" className="auth-error">
        {error}
      </p>
    </div>
  );
}
