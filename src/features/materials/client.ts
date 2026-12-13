import type { PageMap, ExtractedPage } from "@/server/materials/contracts";
export type Review = {
  expertEvidence: string[];
  reviewedPages: number[];
  formulasChecked: boolean;
  extractionMatchesSource: boolean;
  noAssessmentKeys: boolean;
  approvedForStudentMaterial: boolean;
};
export const emptyReview = (): Review => ({
  expertEvidence: [],
  reviewedPages: [],
  formulasChecked: false,
  extractionMatchesSource: false,
  noAssessmentKeys: false,
  approvedForStudentMaterial: false,
});
export function editableReview(value: Review | null | undefined): Review {
  const defaults = emptyReview();
  if (!value) return defaults;
  return Object.fromEntries(
    Object.keys(defaults).map((key) => [
      key,
      value[key as keyof Review] ?? defaults[key as keyof Review],
    ]),
  ) as Review;
}
export type Material = {
  id: string;
  code: string;
  title: string;
  version: number;
  status: string;
  purpose: string;
  fixture?: boolean;
  revision: number;
  page_count: number;
  page?: ExtractedPage;
  page_map?: PageMap;
  review?: Review | null;
};
export type Index = {
  id: string;
  code: string;
  version: number;
  model: string;
  fixture: boolean;
  created_at: string;
  manifest: { documentIds: string[] };
};
export type Run = {
  can_bind: boolean;
  binding_reason: string | null;
  id: string;
  code: string;
  status: string;
  is_fixture: boolean;
  index_id: string | null;
  classes: { id: string; code: string }[];
};
export type Job = {
  id: string;
  kind: string;
  status: string;
  attempts: number;
  can_retry: boolean;
  subject: string;
  created_at: string;
  error_message: string | null;
  result: { documentId?: string; indexId?: string; runId?: string } | null;
};

export const endpoint = (
  resource: string,
  params: Record<string, string> = {},
) => `/api/research/materials?${new URLSearchParams({ resource, ...params })}`;

export async function request<T>(
  resource: string,
  init?: RequestInit,
  params?: Record<string, string>,
): Promise<T> {
  const response = await fetch(endpoint(resource, params), {
    ...init,
    cache: "no-store",
  });
  const body = await response.json();
  if (!response.ok)
    throw new Error(body.error?.message ?? "Permintaan gagal. Coba kembali.");
  return body.data;
}

export async function list<T>(resource: string): Promise<T[]> {
  const all: T[] = [];
  for (let offset = 0; ; offset += 100) {
    const batch = await request<T[]>(resource, undefined, {
      offset: String(offset),
    });
    all.push(...batch);
    if (batch.length < 100) return all;
  }
}

export function rangePages(from: number, to: number, total: number) {
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 1 ||
    to < from ||
    to > total
  )
    throw new Error("Rentang harus berada dalam jumlah halaman PDF.");
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

export function unmappedPages(total: number, map: PageMap) {
  return Array.from({ length: total }, (_, i) => i + 1).filter(
    (p) => !map.some((m) => m.page === p),
  );
}

export const stateLabel: Record<string, string> = {
  EXTRACTING: "Menunggu / menjalankan ekstraksi",
  EXTRACTION_FAILED: "Ekstraksi gagal",
  DRAFT: "Draf · belum terbit",
  PUBLISHING: "Publikasi dalam proses",
  PUBLISHED: "Terbit",
  QUEUED: "Dalam antrean",
  RUNNING: "Sedang dikerjakan",
  SUCCEEDED: "Selesai",
  FAILED: "Gagal",
};

export const jobLabel: Record<string, string> = {
  EXTRACT: "Ekstraksi PDF",
  PUBLISH: "Publikasi materi",
  INDEX: "Pembuatan indeks",
  BIND: "Pengaitan run",
};
