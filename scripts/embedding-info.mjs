// Read-only Ollama probe: no database access, PDF import or model download.
const model = process.argv[2] ?? "embeddinggemma:latest";
try {
  const base = new URL(process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434");
  if (base.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]", "ollama", "host.docker.internal"].includes(base.hostname) || base.username || base.password || base.search || base.hash || base.pathname !== "/") {
    throw new Error("Use a local Ollama URL.");
  }
  const request = async (path, body) => {
    const response = await fetch(new URL(path, base), {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000), redirect: "error",
    });
    if (!response.ok) throw new Error(`Ollama returned HTTP ${response.status}.`);
    return response.json();
  };
  const before = (await request("/api/tags")).models.find(m => m.name === model);
  if (!before || !/^[a-f0-9]{64}$/.test(before.digest)) throw new Error("Model/tag missing. Pull the embedding model first.");
  const result = await request("/api/embed", {model, input: ["Uji koneksi embedding FluBot."], truncate: false});
  const vector = result.embeddings?.[0];
  if (result.model !== model || result.embeddings?.length !== 1 || !Array.isArray(vector) || !vector.length || vector.length > 2000 || !vector.every(Number.isFinite) || vector.every(n => n === 0)) throw new Error("Invalid model or embedding dimensions.");
  const after = (await request("/api/tags")).models.find(m => m.name === model);
  if (after?.digest !== before.digest) throw new Error("Model changed during probe. Retry.");
  console.log(JSON.stringify({model, digest: before.digest, dimensions: vector.length}, null, 2));
} catch (error) {
  console.error(`Embedding probe failed: ${error.message}`);
  process.exitCode = 1;
}
