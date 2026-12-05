// Docker-only: require a native compiler before Next's build-time downloader can run.
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
const require = createRequire(import.meta.url);
const nextRequire = createRequire(require.resolve("next/package.json"));
const version = nextRequire("./package.json").version;
if (process.platform !== "linux" || !["x64", "arm64"].includes(process.arch)) {
  throw new Error("This Docker image supports Linux x64/arm64 with glibc.");
}
const pkg = `@next/swc-linux-${process.arch}-gnu`;
function verify() {
  const installed = nextRequire(`${pkg}/package.json`).version;
  if (installed !== version) throw new Error("SWC version must match Next.js.");
  nextRequire(pkg); // Actually load the native binary, not only its package metadata.
}
try {
  verify();
} catch {
  // Isolated install: the compiler is required here, not an optional dependency that
  // a package manager may skip after a failed download. No project lockfile mutation.
  execFileSync(
    "npm",
    [
      "install",
      "--prefix",
      "/opt/next-swc",
      "--no-save",
      "--package-lock=false",
      "--no-audit",
      "--no-fund",
      "--fetch-retries=3",
      "--fetch-timeout=300000",
      `${pkg}@${version}`,
    ],
    { stdio: "inherit" },
  );
  verify();
}
console.log(`Native SWC verified: ${pkg}@${version}`);
