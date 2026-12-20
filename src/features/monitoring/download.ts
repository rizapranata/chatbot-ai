export type ExportKind = "tests" | "summary" | "audit";

export async function downloadMonitoring(classId: string, kind: ExportKind) {
  const response = await fetch(
    `/api/monitoring?classId=${encodeURIComponent(classId)}&kind=${kind}`,
    { cache: "no-store", credentials: "same-origin", redirect: "error" },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error?.message ?? "Unduhan gagal. Coba muat ulang data atau masuk kembali.");
  }
  const expected = kind === "audit" ? "application/json" : "text/csv";
  if (response.headers.get("content-type")?.split(";")[0].trim() !== expected ||
      !response.headers.get("content-disposition")?.startsWith("attachment;")) {
    throw new Error("Berkas unduhan tidak sesuai. Coba muat ulang data atau masuk kembali.");
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `flubot-${kind}-${classId}.${kind === "audit" ? "json" : "csv"}`;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    link.remove();
    // Give the browser time to start reading the download before releasing it.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
