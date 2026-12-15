// Explicit synthetic Ollama-protocol provider for isolated browser verification.
// No model inference, translation or scientific validation takes place here.
import { createServer } from "node:http";
const model = "synthetic-10b6",
  digest = "a".repeat(64);
const server = createServer(async (req, res) => {
  res.setHeader("content-type", "application/json");
  if (req.url === "/api/tags") {
    res.end(JSON.stringify({ models: [{ name: model, digest }] }));
    return;
  }
  try {
    let text = "";
    for await (const chunk of req) {
      text += chunk;
      if (text.length > 100000) throw new Error("Too large");
    }
    const body = JSON.parse(text);
    if (body.model !== model) throw new Error("Synthetic model only");
    if (req.url === "/api/embed") {
      res.end(
        JSON.stringify({ model, embeddings: body.input.map(() => [1, 0, 0]) }),
      );
      return;
    }
    if (req.url === "/api/chat") {
      const u = JSON.parse(body.messages[1].content).approvedUnits[0];
      res.end(
        JSON.stringify({
          model,
          done: true,
          message: {
            content: JSON.stringify({
              unitId: u.id,
              sourceIds: [...new Set(u.support.map((s) => s.sourceId))],
              claims: u.support,
            }),
          },
        }),
      );
      return;
    }
    res.writeHead(404).end();
  } catch {
    res
      .writeHead(400)
      .end(JSON.stringify({ error: "Synthetic request rejected" }));
  }
});
server.listen(11487, "127.0.0.1", () =>
  console.log("SYNTHETIC protocol provider on loopback 11487; NOT real Ollama"),
);
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => {
    server.closeAllConnections();
    server.close();
  });
