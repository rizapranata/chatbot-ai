import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentIdentity } from "@/server/auth/current";
import { roleHome } from "@/features/auth/contracts";
import { LoginForm } from "@/features/auth/login-form";

async function Content({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string }>;
}) {
  const identity = await currentIdentity();
  if (identity) redirect(roleHome[identity.role]);
  const { reason } = await searchParams;
  return <LoginForm expired={reason === "expired"} />;
}
export default function LoginPage(props: {
  searchParams: Promise<{ reason?: string }>;
}) {
  return (
    <main className="auth-shell auth-login">
      <section className="auth-story" aria-labelledby="auth-story-title">
        <div className="auth-logo">
          <span className="brand-drop" aria-hidden="true" />
          <div>
            FluBot<small>RUANG BELAJAR FLUIDA</small>
          </div>
        </div>
        <div className="auth-story-content">
          <p className="eyebrow">Teman belajar inkuiri</p>
          <h2 id="auth-story-title">
            Temukan konsep.
            <br />
            Bangun pemahaman.
          </h2>
          <p>
            FluBot membantumu memprediksi, mengamati bukti, dan menemukan
            penjelasan dengan bahasamu sendiri.
          </p>
          <div className="fluid-art" aria-hidden="true">
            <span className="vessel" />
            <span className="vessel" />
            <span className="vessel" />
          </div>
        </div>
        <small className="auth-story-footer">
          Tekanan hidrostatis · Pascal · Archimedes
        </small>
      </section>
      <section className="auth-card" aria-labelledby="login-title">
        <p className="eyebrow">Selamat datang</p>
        <h1 id="login-title">Masuk ke ruang belajar</h1>
        <p className="auth-intro">Gunakan akun yang telah disiapkan untukmu.</p>
        <Suspense fallback={<p role="status">Memuat…</p>}>
          <Content {...props} />
        </Suspense>
      </section>
    </main>
  );
}
