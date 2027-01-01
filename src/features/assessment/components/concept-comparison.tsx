type Category = "SC" | "MSC" | "LK" | "INCOMPLETE" | null;
const descriptions = {
  SC: "Jawaban, alasan, dan keyakinan menunjukkan pemahaman konsep.",
  MSC: "Masih ada konsep yang perlu diuji kembali.",
  LK: "Miskonsepsi tidak terdeteksi pada hasil ini, tetapi pemahaman masih perlu diperkuat.",
  INCOMPLETE:
    "Jawaban belum lengkap. Diskusikan hasil dan langkah berikutnya dengan guru.",
};
export function ConceptComparison({
  pre,
  post,
}: {
  pre: Category;
  post: Category;
}) {
  return (
    <>
      <div className="concept-comparison">
        {[
          { label: "PRETEST", category: pre },
          { label: "POSTTEST", category: post },
        ].map((value, index) => (
          <div className="concept-comparison-part" key={value.label}>
            {index === 1 && <span className="concept-arrow">menjadi</span>}
            <div>
              <small>{value.label}</small>
              <span
                className={`concept-badge concept-${value.category?.toLowerCase() ?? "missing"}`}
              >
                {value.category === "INCOMPLETE"
                  ? "Belum lengkap"
                  : (value.category ?? "Belum tersedia")}
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="concept-description">
        {post
          ? descriptions[post]
          : "Hasil belum tersedia. Hubungi guru untuk memeriksa hasil tes."}
      </p>
    </>
  );
}
