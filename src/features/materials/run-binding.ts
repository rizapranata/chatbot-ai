// Shared explanation for the server DTO and the dashboard. Mutations recheck DB state.
export function runBindingReason(run: {
  is_fixture: boolean;
  status: string;
  index_id: string | null;
}): string | null {
  if (run.is_fixture)
    return "Run fixture tidak menerima materi asli. Pilih run non-fixture.";
  if (run.status !== "DRAFT")
    return "Run harus berstatus DRAFT untuk menerima indeks.";
  if (run.index_id)
    return "Run sudah memiliki indeks tetap; pengaitan tidak dapat diganti.";
  return null;
}
