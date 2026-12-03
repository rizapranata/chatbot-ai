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
    <main className="auth-shell">
      <section className="auth-card">
        <p className="auth-brand">FluBot · Ruang belajar fluida</p>
        <h1>Masuk ke ruang belajar</h1>
        <p>Gunakan kode peserta atau nama pengguna Anda.</p>
        <Suspense fallback={<p role="status">Memuat…</p>}>
          <Content {...props} />
        </Suspense>
      </section>
    </main>
  );
}
