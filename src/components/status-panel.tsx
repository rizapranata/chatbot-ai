export function StatusPanel({
  title,
  children,
  error = false,
}: {
  title: string;
  children: React.ReactNode;
  error?: boolean;
}) {
  return (
    <section className="dash-panel" role={error ? "alert" : undefined}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
