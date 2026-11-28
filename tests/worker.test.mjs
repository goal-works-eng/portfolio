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

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
