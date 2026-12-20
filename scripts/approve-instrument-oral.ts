// Creates a new private instrument version from an explicit oral attestation.
// Does not alter the source, write to a DB, claim empirical metrics, or activate a run.
import { readFile, writeFile, realpath } from "node:fs/promises";
import path from "node:path";
import {
  instrumentSchema,
  approvalContentChecksum,
} from "../src/server/assessment/instrument";
import { oralApprovalSchema } from "../src/server/research/validation";
async function main() {
  const [source, destination, record, ...extra] = process.argv.slice(2);
  if (!source || !destination || !record || extra.length)
    throw new Error("Arguments required");
  const root = await realpath("private-instruments"),
    parent = await realpath(path.dirname(destination));
  if (parent !== root && !parent.startsWith(root + path.sep))
    throw new Error("Private output required");
  const original = instrumentSchema.parse(
    JSON.parse(await readFile(source, "utf8")),
  );
  if (original.fixture || !original.form)
    throw new Error("Real source metadata required");
  const approval = oralApprovalSchema.parse({
    ...JSON.parse(await readFile(record, "utf8")),
    contentChecksum: approvalContentChecksum(original),
  });
  const approved = instrumentSchema.parse({
    ...original,
    version: original.version + 1,
    status: "VALIDATED",
    validation: approval,
  });
  await writeFile(destination, JSON.stringify(approved, null, 2) + "\n", {
    flag: "wx",
    mode: 0o600,
  });
  console.log(
    JSON.stringify({
      created: true,
      code: approved.code,
      version: approved.version,
      basis: approval.kind,
    }),
  );
}
main().catch(() => {
  console.error(
    "Approval preparation failed. Check private paths, explicit attestation and source metadata; existing files were not overwritten.",
  );
  process.exitCode = 1;
});
