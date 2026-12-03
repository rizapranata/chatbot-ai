"use client";
export default function DashboardError({ retry }: { retry: () => void }) {
  return <main className="auth-shell"><section className="auth-card"><h1>Dashboard belum dapat dimuat</h1><p role="alert">Data tidak dapat diambil saat ini. Progres Anda tidak diubah. Periksa koneksi lalu coba lagi.</p><button className="auth-primary" onClick={retry}>Coba lagi</button><p className="auth-help"><a href="/login">Kembali ke login</a></p></section></main>;
}
