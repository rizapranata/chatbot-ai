"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="auth-shell">
      <section className="auth-card">
        <h1>Layanan belum tersedia</h1>
        <p>Silakan coba lagi sebentar.</p>
        <button className="auth-primary" onClick={reset}>
          Coba lagi
        </button>
      </section>
    </main>
  );
}
