// Operator-only warmup; never sends a student message or writes assessment data.
// Run inside the local app container before a learning session after a cold start.
const base = new URL(process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434");
if (base.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]", "ollama", "host.docker.internal"].includes(base.hostname) || base.username || base.password || base.search || base.hash || base.pathname !== "/") throw Error("Local Ollama required");
for (const [path,body] of [['/api/embed',{model:'embeddinggemma:latest',input:['Tekanan fluida bertambah terhadap kedalaman.'],truncate:false,keep_alive:'30m'}],['/api/chat',{model:'qwen3:0.6b',stream:false,think:false,keep_alive:'30m',options:{num_predict:8,num_ctx:4096},messages:[{role:'user',content:'Reply OK'}]}]]) {
 const start=Date.now(); const r=await fetch(new URL(path,base),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(180000)});
 const data=await r.json(); if(!r.ok) throw Error('Model warmup failed');
 console.log(JSON.stringify({model:body.model,ok:r.ok,elapsedMs:Date.now()-start,dimensions:data.embeddings?.[0]?.length,done:data.done}));
}
