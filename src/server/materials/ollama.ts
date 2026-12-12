import { z } from "zod";
export type EmbeddingSpec = {
  model: string;
  digest: string;
  dimensions: number;
};
export interface Embedder {
  embed(texts: string[], spec: EmbeddingSpec): Promise<number[][]>;
}

export function validateVectors(
  raw: unknown,
  count: number,
  dimensions: number,
) {
  const vectors = z.array(z.array(z.number().finite())).parse(raw);
  if (
    vectors.length !== count ||
    vectors.some((v) => v.length !== dimensions || v.every((x) => x === 0))
  )
    throw new Error("Embedding shape mismatch");
  return vectors;
}

export class OllamaEmbedder implements Embedder {
  private base: string;
  constructor() {
    const url = new URL(
      process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434",
    );
    if (
      url.protocol !== "http:" ||
      ![
        "localhost",
        "127.0.0.1",
        "[::1]",
        "ollama",
        "host.docker.internal",
      ].includes(url.hostname) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/"
    )
      throw new Error("Local Ollama required");
    this.base = url.origin;
  }

  private async request(path: string, body?: unknown) {
    const r = await fetch(this.base + path, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30000),
      redirect: "error",
    });
    if (!r.ok) throw new Error("Ollama unavailable");
    return r.json();
  }

  async models(): Promise<{model:string;digest:string}[]> {
    const data=await this.request("/api/tags");
    return z.array(z.object({name:z.string().min(1).max(200),digest:z.string().regex(/^[a-f0-9]{64}$/)})).parse(data.models)
      .map(m=>({model:m.name,digest:m.digest}));
  }

  async describe(model:string): Promise<EmbeddingSpec> {
    const match=(await this.models()).find(m=>m.model===model);
    if(!match)throw new Error("Model unavailable");
    const output=await this.request("/api/embed",{model,input:["Embedding dimension probe"],truncate:false});
    if(output.model!==model)throw new Error("Model mismatch");
    const dimensions=z.number().int().min(1).max(2000).parse(output.embeddings?.[0]?.length);
    validateVectors(output.embeddings,1,dimensions);
    const spec={...match,dimensions};await this.verify(spec);return spec;
  }

  private async verify(spec: EmbeddingSpec) {
    const data = await this.request("/api/tags");
    if (
      !Array.isArray(data.models) ||
      !data.models.some(
        (m: { name: string; digest: string }) =>
          m.name === spec.model && m.digest === spec.digest,
      )
    )
      throw new Error("Model digest mismatch");
  }

  async embed(texts: string[], spec: EmbeddingSpec) {
    await this.verify(spec);
    const output = await this.request("/api/embed", {
      model: spec.model,
      input: texts,
      truncate: false,
    });
    if (output.model !== spec.model) throw new Error("Model mismatch");
    await this.verify(spec);
    return validateVectors(output.embeddings, texts.length, spec.dimensions);
  }
}
