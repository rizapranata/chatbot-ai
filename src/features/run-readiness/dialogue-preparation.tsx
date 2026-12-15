"use client";
import { useState } from "react";
import { configSchema, type DialogueConfig } from "@/server/dialogue/policy";

export function DialoguePreparation({
  runId,
  indexId,
  rubricVersion,
  locked,
}: {
  runId: string;
  indexId?: string;
  rubricVersion?: string;
  locked: boolean;
}) {
  const [preview, setPreview] = useState<DialogueConfig | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function prepare(form: HTMLFormElement) {
    setPreview(null);
    setError("");
    setBusy(true);
    try {
      const file = new FormData(form).get("dialogue");
      if (!(file instanceof File) || !file.size || file.size > 500000)
        throw new Error("Pilih JSON naskah, maksimum 500 KB.");
      const parsed = configSchema.safeParse(JSON.parse(await file.text()));
      if (!parsed.success)
        throw new Error(
          "Lengkapi struktur unit, model/digest, reviewer, bukti ahli, responseLanguage id dan sourceAlignmentReviewed true setelah review.",
        );
      const v = parsed.data;
      if (
        v.fixture ||
        v.runId !== runId ||
        v.indexId !== indexId ||
        v.rubricVersion !== rubricVersion
      )
        throw new Error(
          "Run, indeks dan versi rubrik harus cocok dengan pilihan non-fixture ini.",
        );
      setPreview(v);
    } catch (e) {
      setError(
        e instanceof SyntaxError
          ? "JSON tidak dapat dibaca."
          : (e as Error).message,
      );
    } finally {
      setBusy(false);
    }
  }
  
  return (
    <details>
      <summary>Siapkan naskah dialog untuk operator</summary>
      <p>
        Naskah bahasa Indonesia disusun dan ditinjau manusia terhadap sumber
        terikat, termasuk bila PDF berbahasa Inggris. Tidak ada penerjemahan
        otomatis.
      </p>
      <p>
        Operator menyediakan katalog chunk melalui{" "}
        <code>pnpm dialogue:configure sources</code>. Lengkapi questionId/tahap,
        teks, kutipan persis, fallback, versi, reviewer dan referensi bukti ahli
        dalam berkas privat sesuai docs/DIALOGUE.md.
      </p>
      <form
        className="readiness-form"
        onChange={() => setPreview(null)}
        onSubmit={(e) => {
          e.preventDefault();
          void prepare(e.currentTarget);
        }}
      >
        <label>
          Berkas JSON naskah pengelola
          <input
            type="file"
            name="dialogue"
            accept="application/json,.json"
            required
            disabled={busy || locked || !indexId || !rubricVersion}
          />
        </label>
        <button
          className="dash-button"
          disabled={busy || locked || !indexId || !rubricVersion}
        >
          Pratinjau naskah lokal
        </button>
      </form>
      {locked && (
        <p>Konfigurasi sudah dikunci; perubahan memerlukan run baru.</p>
      )}
      {(!indexId || !rubricVersion) && (
        <p>Lengkapi paket pembelajaran dan indeks terikat dahulu.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {preview && (
        <div>
          <p role="status">
            PRATINJAU NASKAH — belum disimpan, bukan hasil retrieval atau model
            nyata. Struktur lokal diperiksa; dukungan sumber dan cakupan
            pertanyaan belum divalidasi server.
          </p>
          <p>
            Versi {preview.version} · rubrik {preview.rubricVersion} · reviewer{" "}
            {preview.reviewedBy} · model {preview.model} · digest{" "}
            {preview.digest}
          </p>
          <ul>
            {preview.expertEvidence.map((ref, i) => (
              <li key={i}>{ref}</li>
            ))}
          </ul>
          {preview.units.map((u) => (
            <article key={u.id}>
              <h3>
                {u.id} · {u.questionId} · {u.stage}
              </h3>
              <p>{u.text}</p>
              <p>
                Fallback bersumber:{" "}
                {u.fallback ? "diizinkan" : "tidak diizinkan"}
              </p>
              {u.support.map((s, i) => (
                <blockquote key={i}>
                  {s.quote} — {s.sourceId}
                </blockquote>
              ))}
            </article>
          ))}
          <p>
            Fallback proses: {preview.fallbackText ?? "tidak dikonfigurasi"}
          </p>
          <p>
            Operator menjalankan <code>pnpm dialogue:configure validate</code>{" "}
            lalu impor melalui stdin privat. Validasi teknis bukan pengesahan
            ahli atau pengukuran mutu model.
          </p>
          <a
            className="dash-button"
            download="dialogue-config.json"
            href={`data:application/json;charset=utf-8,${encodeURIComponent(JSON.stringify(preview, null, 2))}`}
          >
            Unduh naskah untuk operator
          </a>
        </div>
      )}
    </details>
  );
}
