import type { ActivityCatalog } from "./contracts";

type Template = ActivityCatalog["templates"][number];

// The catalog is newest-first. Keep that order within each priority group.
export function availableActivityTemplates(
  catalog: ActivityCatalog,
): Template[] {
  return catalog.templates.filter((template) => {
    const pre = catalog.instruments.find(
      (i) => i.id === template.preInstrumentId,
    );
    const post = catalog.instruments.find(
      (i) => i.id === template.postInstrumentId,
    );
    return (
      template.hasDialogue &&
      pre?.phase === "PRE" &&
      post?.phase === "POST" &&
      pre.pairId === post.pairId &&
      catalog.materials.some((m) => m.id === template.materialIndexId)
    );
  });
}

export function activityNeedsDraftConsent(
  catalog: ActivityCatalog,
  template: Template,
): boolean {
  return catalog.instruments.some(
    (i) =>
      (i.id === template.preInstrumentId ||
        i.id === template.postInstrumentId) &&
      i.status === "DRAFT",
  );
}

export function defaultActivityTemplate(
  catalog: ActivityCatalog,
): Template | undefined {
  const available = availableActivityTemplates(catalog);
  return (
    available.find(
      (t) =>
        t.protocol === "confirmation-2026-12-15" &&
        !activityNeedsDraftConsent(catalog, t),
    ) ??
    available.find((t) => t.protocol === "confirmation-2026-12-15") ??
    available.find((t) => !activityNeedsDraftConsent(catalog, t)) ??
    available[0]
  );
}
