// Checks the Cloudflare Worker's routing (worker/index.mjs) without network calls:
// API paths reach the shared handlers, other paths go to the static assets, and
// Cloudflare env secrets are passed to the handlers through process.env.
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const site = process.argv[2] || fileURLToPath(new URL("..", import.meta.url));
delete process.env.ANTHROPIC_API_KEY;
delete process.env.CHAT_MODEL;

const { default: worker } = await import(pathToFileURL(path.join(site, "worker", "index.mjs")).href);

const assetCalls = [];
const env = {
  ANTHROPIC_API_KEY: "test-key-from-cloudflare",
  CHAT_MODEL: "claude-opus-5-5",
  ASSETS: { fetch: async (req) => { assetCalls.push(new URL(req.url).pathname); return new Response("asset", { status: 200 }); } },
};
const call = (p, init) => worker.fetch(new Request("https://portfolio.example" + p, init), env);
const post = (p, body) => call(p, { method: "POST", headers: { "content-type": "application/json", "CF-Connecting-IP": "203.0.113.7" }, body: JSON.stringify(body) });

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n       " + e.message); } };
const assert = (c, m) => { if (!c) throw new Error(m); };

await check("GET /api/chat reaches the chat handler (405)", async () => {
  const res = await call("/api/chat");
  assert(res.status === 405, "status " + res.status);
});

await check("POST /api/demo reaches the demo handler and validates input", async () => {
  const res = await post("/api/demo", { task: "nope" });
  const body = await res.json();
  assert(res.status === 400 && body.error === "Unknown task", res.status + " " + JSON.stringify(body));
});

await check("Cloudflare secrets are passed to the handlers via process.env", () => {
  assert(process.env.ANTHROPIC_API_KEY === "test-key-from-cloudflare", "key " + process.env.ANTHROPIC_API_KEY);
  assert(process.env.CHAT_MODEL === "claude-opus-5-5", "model " + process.env.CHAT_MODEL);
});

await check("unknown /api/* path returns a JSON 404", async () => {
  const res = await call("/api/nothing");
  assert(res.status === 404 && (await res.json()).error === "Not found", "status " + res.status);
});

await check("other paths are served from the static assets", async () => {
  const res = await call("/demos/codeprove/");
  assert(res.status === 200 && (await res.text()) === "asset", "status " + res.status);
  assert(assetCalls.includes("/demos/codeprove/"), "assets not called: " + assetCalls);
});

// Per-minute caps from Cloudflare's rate limiting bindings.
const limiterCalls = [];
const fakeLimiter = (allowed) => ({
  async limit({ key }) { limiterCalls.push(key); return { success: limiterCalls.filter((k) => k === key).length <= allowed }; },
});
const limitedEnv = { ...env, CHAT_LIMITER: fakeLimiter(2), DEMO_LIMITER: { async limit() { throw new Error("binding down"); } } };
const postAs = (p, ip, body, e = limitedEnv) => worker.fetch(new Request("https://portfolio.example" + p, {
  method: "POST", headers: { "content-type": "application/json", ...(ip ? { "CF-Connecting-IP": ip } : {}) }, body: JSON.stringify(body),
}), e);

await check("visitors under the per-minute cap reach the handler", async () => {
  for (let i = 0; i < 2; i++) {
    const res = await postAs("/api/chat", "198.51.100.1", { messages: [] });
    assert(res.status === 400, "request " + (i + 1) + " status " + res.status);
  }
});

await check("a visitor over the per-minute cap gets a 429 before the handler runs", async () => {
  const res = await postAs("/api/chat", "198.51.100.1", { messages: [] });
  const body = await res.json();
  assert(res.status === 429 && body.reason === "rate_limited" && /wait a minute/.test(body.error), res.status + " " + JSON.stringify(body));
  assert(res.headers.get("Cache-Control") === "no-store", "cache header " + res.headers.get("Cache-Control"));
});

await check("the cap is per visitor IP", async () => {
  const res = await postAs("/api/chat", "198.51.100.2", { messages: [] });
  assert(res.status === 400, "status " + res.status);
  assert(limiterCalls.includes("198.51.100.2"), "limiter keys: " + limiterCalls);
});

await check("GET requests and requests without an IP aren't counted", async () => {
  const before = limiterCalls.length;
  const get = await worker.fetch(new Request("https://portfolio.example/api/chat"), limitedEnv);
  assert(get.status === 405, "GET status " + get.status);
  const noIp = await postAs("/api/chat", null, { messages: [] });
  assert(noIp.status === 400, "no-IP status " + noIp.status);
  assert(limiterCalls.length === before, "limiter was called");
});

await check("if the limiter fails, the request still goes through", async () => {
  const res = await postAs("/api/demo", "198.51.100.3", { task: "nope" });
  assert(res.status === 400, "status " + res.status);
});

await check("without the bindings (e.g. local runs) nothing is limited", async () => {
  const res = await postAs("/api/chat", "198.51.100.1", { messages: [] }, env);
  assert(res.status === 400, "status " + res.status);
});

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
