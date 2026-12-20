// Operator check only. Does not change learning state, mark mastery or activate RESEARCH.
import { readFile } from "node:fs/promises";
import { checkObservationTable } from "../src/server/research/observation-rubric";
async function main() {
  const [file, ...extra] = process.argv.slice(2);
  if (!file || extra.length)
    throw new Error("Usage: pnpm observations:check <table.json>");
  const raw = await readFile(file, "utf8");
  if (Buffer.byteLength(raw) > 100000)
    throw new Error("Observation file exceeds 100 KB");
  const report = checkObservationTable(JSON.parse(raw));
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  // Optional-table notes are still reported; they never block the inquiry.
  if (!report.canProceed) process.exitCode = 2;
}
main().catch(() => {
  console.error(
    "Invalid observation input. Use the documented table schema; original data was not changed.",
  );
  process.exitCode = 1;
});
