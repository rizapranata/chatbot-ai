"use client";
import { useState } from "react";
import { packageSchema } from "@/server/learning/plan";

export function PackagePreparation({
  runId,
  locked,
}: {
  runId: string;
  locked: boolean;
}) {
  const [output, setOutput] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function prepare(form: HTMLFormElement) {
    setBusy(true);
    setError("");
    setOutput("");
    try {
      const data = new FormData(form),
        file = data.get("package");
      if (!(file instanceof File) || !file.size || file.size > 1024 * 1024)
        throw new Error("Pilih berkas paket JSON, maksimum 1 MB.");
      const pack = packageSchema.safeParse(JSON.parse(await file.text()));
      if (!pack.success || pack.data.fixture)
        throw new Error(
          "Paket harus non-fixture, dengan versi, review, mapping, prompt, rentang dan evaluator UNAVAILABLE sesuai kontrak.",
        );
      if (
        !["HYDROSTATIC", "PASCAL", "ARCHIMEDES"].every((c) =>
          ["ORIENTATION", "REFLECTION"].every(
            (s) => pack.data.prompts?.[`${c}:shared:${s}:0`],
          ),
        )
      )
        throw new Error("Enam prompt awal wajib disediakan pengelola.");
      const opensAt = String(data.get("opensAt")),
        closesAt = String(data.get("closesAt"));
      if (
        ![opensAt, closesAt].every(
          (t) => /[+-]\d\d:\d\d$|Z$/.test(t) && Number.isFinite(Date.parse(t)),
        ) ||
        Date.parse(closesAt) <= Date.parse(opensAt)
      )
        throw new Error(
          "Isi jendela ISO ber-offset; akhir harus sesudah awal.",
        );
      setOutput(
        JSON.stringify(
          { runId, opensAt, closesAt, package: pack.data },
          null,
          2,
        ),
      );
    } catch (e) {
      setError(
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : "Berkas JSON tidak dapat dibaca.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Lengkapi berkas paket untuk operator</summary>
      <p>
        Pilih paket asli yang telah disiapkan. Berkas hanya dibaca di perangkat
        untuk penyusunan; belum disimpan di server. Operator memvalidasi mapping
        terhadap instrumen dan jadwal melalui impor CLI.
      </p>
      <form
        className="readiness-form"
        onChange={() => setOutput("")}
        onSubmit={(e) => {
          e.preventDefault();
          void prepare(e.currentTarget);
        }}
      >
        <label>
          Paket JSON milik pengelola
          <input
            type="file"
            name="package"
            accept="application/json,.json"
            required
            disabled={locked || busy}
          />
        </label>
        <label>
          Mulai (ISO dengan offset)
          <input
            name="opensAt"
            placeholder="YYYY-MM-DDTHH:mm:ss+07:00"
            required
            disabled={locked || busy}
          />
        </label>
        <label>
          Selesai (ISO dengan offset)
          <input
            name="closesAt"
            placeholder="YYYY-MM-DDTHH:mm:ss+07:00"
            required
            disabled={locked || busy}
          />
        </label>
        <button className="dash-button" disabled={locked || busy}>
          {busy ? "Membaca paket…" : "Siapkan berkas pembelajaran"}
        </button>
      </form>
      {locked && <p>Paket sudah dikunci; perubahan membutuhkan run baru.</p>}
      {error && <p role="alert">{error}</p>}
      {output && (
        <>
          <p role="status">Berkas siap untuk operator; belum diimpor.</p>
          <a
            className="dash-button"
            download="learning-config.json"
            href={`data:application/json;charset=utf-8,${encodeURIComponent(output)}`}
          >
            Unduh konfigurasi pembelajaran
          </a>
        </>
      )}
    </details>
  );
}
