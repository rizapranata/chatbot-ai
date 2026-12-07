import type { ExtractedPage } from "./contracts";

export async function extractPdf(bytes: Uint8Array): Promise<ExtractedPage[]> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: true,
    disableFontFace: true,
  });
  try {
    const doc = await task.promise;
    if (doc.numPages > 500) throw new Error("Page limit");
    const pages: ExtractedPage[] = [];
    for (let page = 1; page <= doc.numPages; page++) {
      const content = await (await doc.getPage(page)).getTextContent();
      const text = content.items
        .map((item) =>
          "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
        )
        .join("")
        .trim();
      if (text.length > 100000) throw new Error("Page text limit");
      pages.push({
        page,
        text,
        warnings: [
          "VISUAL_FORMULA_REVIEW_REQUIRED",
          ...(text.replace(/\s/g, "").length < 30 ? ["EMPTY_OR_SCANNED"] : []),
          ...(text.includes("�") ? ["BROKEN_GLYPHS"] : []),
        ],
      });
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

export function chunks(text: string, size = 900, overlap = 120) {
  const normalized = text.replace(/[ \t]+/g, " ").trim(),
    result: string[] = [];
  for (let start = 0; start < normalized.length; start += size - overlap) {
    result.push(normalized.slice(start, start + size));
    if (start + size >= normalized.length) break;
  }
  return result;
}
