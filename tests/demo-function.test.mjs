// Exercises netlify/functions/demo.mjs against a local mock of the Messages API (no real calls).
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const site = process.argv[2] || fileURLToPath(new URL("..", import.meta.url));
const requests = [];
let mode = "ok";

const server = http.createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    const body = JSON.parse(raw || "{}");
    requests.push({ headers: req.headers, body });
    res.setHeader("content-type", "application/json");
    if (mode === "auth") { res.statusCode = 401; return res.end(JSON.stringify({ type: "error", error: { type: "authentication_error", message: "bad key" } })); }
    const base = { id: "msg_x", type: "message", role: "assistant", model: body.model, usage: { input_tokens: 5, output_tokens: 5 } };
    if (mode === "refusal") return res.end(JSON.stringify({ ...base, content: [], stop_reason: "refusal", stop_details: { type: "refusal", category: null, explanation: null } }));
    const sys = JSON.stringify(body.system || "");
    let out;
    if (sys.includes("résumés")) out = { score: 72, summary: "Good backend fit.", matched: ["Python"], missing: ["Kubernetes"], suggestions: ["Lead with the Airflow migration."] };
    else if (sys.includes("impartial evaluator")) {
      const first = body.messages[0].content.includes("<answer_first>\nAAA") ;
      out = { first: { correctness: first ? 9 : 3, clarity: first ? 8 : 4 }, second: { correctness: first ? 3 : 9, clarity: first ? 4 : 8 }, winner: "first", rationale: "First is better." };
    } else out = { answer: "New employees get 15 days [1].", citations: [1], answerable: true };
    res.end(JSON.stringify({ ...base, stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(out) }] }));
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${server.address().port}`;
process.env.ANTHROPIC_API_KEY = "test-key";

const { default: handler, config } = await import(pathToFileURL(path.join(site, "netlify", "functions", "demo.mjs")).href);
const post = (body, ip = "1.1.1.1") => handler(new Request("http://localhost/api/demo", { method: "POST", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }), { ip });

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n       " + e.message); } };
const assert = (c, m) => { if (!c) throw new Error(m); };
const long = "x ".repeat(40);

await check("path is /api/demo", () => assert(config.path === "/api/demo", config.path));

await check("resume-score returns parsed JSON; request uses structured output + fallbacks", async () => {
  const res = await post({ task: "resume-score", input: { resume: "Python engineer " + long, job: "Kubernetes platform role " + long } });
  const body = await res.json();
  assert(res.status === 200 && body.result.score === 72, JSON.stringify(body));
  const r = requests.at(-1).body;
  assert(r.output_config && r.output_config.format && r.output_config.format.type === "json_schema", "format " + JSON.stringify(r.output_config));
  assert(r.output_config.effort === "low", "effort");
  assert(r.fallbacks === "default" && String(requests.at(-1).headers["anthropic-beta"]).includes("server-side-fallback-2026-07-01"), "fallbacks");
});

await check("judge runs both orders and maps scores back to A/B", async () => {
  const before = requests.length;
  const res = await post({ task: "judge", input: { prompt: "Q?", a: "AAA good", b: "BBB bad", rubric: ["Correctness", "Clarity"] } }, "2.2.2.2");
  const body = await res.json();
  assert(res.status === 200, JSON.stringify(body));
  assert(requests.length - before === 2, "expected 2 calls, got " + (requests.length - before));
  const { orderAB, orderBA } = body.result;
  assert(orderAB.a.correctness === 9 && orderAB.b.correctness === 3, "AB mapping " + JSON.stringify(orderAB));
  assert(orderBA.a.correctness === 9 && orderBA.b.correctness === 3, "BA mapping " + JSON.stringify(orderBA));
  assert(orderAB.winner === "A" && orderBA.winner === "B", "winners " + orderAB.winner + "/" + orderBA.winner + " (mock always says 'first', so BA should map to B)");
});

await check("rag-answer passes numbered passages and returns citations", async () => {
  const res = await post({ task: "rag-answer", input: { question: "Vacation?", passages: [{ title: "Handbook", text: "15 days." }] } }, "3.3.3.3");
  const body = await res.json();
  assert(res.status === 200 && body.result.citations[0] === 1, JSON.stringify(body));
  assert(requests.at(-1).body.messages[0].content.includes('<passage id="1"'), "passage formatting");
});

await check("validation errors return 400 with a message", async () => {
  let res = await post({ task: "resume-score", input: { resume: "short", job: "short" } }, "4.4.4.4");
  assert(res.status === 400 && (await res.json()).error.includes("résumé"), "short resume");
  res = await post({ task: "nope", input: {} }, "4.4.4.4");
  assert(res.status === 400, "unknown task " + res.status);
  res = await post("not json", "4.4.4.4");
  assert(res.status === 400, "bad json " + res.status);
  res = await handler(new Request("http://localhost/api/demo"), { ip: "4.4.4.4" });
  assert(res.status === 405, "GET " + res.status);
});

await check("refusal -> 422", async () => {
  mode = "refusal";
  const res = await post({ task: "rag-answer", input: { question: "q", passages: [{ title: "t", text: "x" }] } }, "5.5.5.5");
  assert(res.status === 422, "status " + res.status);
});

await check("bad key -> 503", async () => {
  mode = "auth";
  const res = await post({ task: "rag-answer", input: { question: "q", passages: [{ title: "t", text: "x" }] } }, "6.6.6.6");
  assert(res.status === 503, "status " + res.status);
});

await check("rate limit after 20 runs", async () => {
  mode = "ok";
  let last;
  for (let i = 0; i < 21; i++) last = await post({ task: "rag-answer", input: { question: "q", passages: [{ title: "t", text: "x" }] } }, "7.7.7.7");
  assert(last.status === 429, "status " + last.status);
});

server.close();
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
