// Checks the live site the way a visitor would reach it, and exits non-zero if anything is
// wrong, so the daily workflow (.github/workflows/live-check.yml) fails and GitHub emails
// the repository owner.
//
//   node scripts/check-live.mjs [site URL]     (default: the canonical URL in index.html)
//
// Checks: every page in sitemap.xml loads, the social preview image loads, the security
// headers are present, internal files aren't served, and the AI chat gives a real answer.
// The chat check makes one short Claude API call (set SKIP_AI=1 to skip it).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("..", import.meta.url));
const home = fs.readFileSync(path.join(repo, "index.html"), "utf8");
const canonical = (home.match(/<link rel="canonical" href="([^"]+)">/) || [])[1];
const base = new URL(process.argv[2] || process.env.SITE_URL || canonical).origin;

let failed = 0;
const check = async (name, fn) => {
  try {
    const note = await fn();
    console.log("ok   " + name + (note ? " (" + note + ")" : ""));
  } catch (e) {
    failed++;
    console.log("FAIL " + name + "\n       " + e.message);
  }
};
const assert = (c, m) => { if (!c) throw new Error(m); };
const get = (p, init) => fetch(base + p, { redirect: "follow", signal: AbortSignal.timeout(30000), ...init });

console.log("Checking " + base + "\n");

// Pages: the ones in the sitemap (home and every project sample), plus the résumé.
const sitemap = await (await get("/sitemap.xml")).text().catch(() => "");
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
await check("sitemap.xml lists the pages", () => {
  assert(pages.length > 1, "no pages found in " + base + "/sitemap.xml");
  return pages.length + " pages";
});
for (const page of [...pages, "/resume.html", "/assets/" + path.basename(home.match(/og:image" content="([^"]+)"/)?.[1] || "og-image.png")]) {
  await check("GET " + page, async () => {
    const res = await get(page);
    assert(res.ok, "status " + res.status);
    const type = res.headers.get("content-type") || "";
    if (page.endsWith(".png")) assert(type.startsWith("image/png"), "content-type " + type);
    else assert(type.startsWith("text/html") && (await res.text()).includes("</html>"), "not a complete HTML page (" + type + ")");
  });
}

// Deploys can stop silently (a paused host, a failing build). Compare a few files with this
// checkout, which in the workflow is the latest commit on main.
await check("live site runs the current version", async () => {
  const stale = [];
  for (const file of ["js/data.js", "js/app.js", "js/chat-engine.js", "css/styles.css"]) {
    const local = fs.readFileSync(path.join(repo, file), "utf8").replace(/\r\n/g, "\n");
    const live = (await (await get("/" + file)).text()).replace(/\r\n/g, "\n");
    if (live !== local) stale.push(file);
  }
  assert(!stale.length, "differs from this checkout: " + stale.join(", ") + ". Deploys may have stopped, or a deploy is still running.");
});

await check("security headers", async () => {
  const res = await get("/");
  const missing = ["content-security-policy", "x-frame-options", "x-content-type-options", "strict-transport-security", "referrer-policy"]
    .filter((h) => !res.headers.get(h));
  assert(!missing.length, "missing: " + missing.join(", "));
});

await check("internal files aren't served", async () => {
  const served = [];
  for (const p of ["/package.json", "/wrangler.jsonc", "/worker/index.mjs", "/netlify/functions/chat.mjs", "/tests/pages.test.mjs", "/.dev.vars.example"]) {
    if ((await get(p)).status !== 404) served.push(p);
  }
  assert(!served.length, "served publicly: " + served.join(", "));
});

if (process.env.SKIP_AI) {
  console.log("skip AI chat (SKIP_AI is set)");
} else {
  await check("AI chat answers", async () => {
    const res = await get("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "In one short sentence, what do you work on now?" }] }),
      signal: AbortSignal.timeout(90000),
    });
    const body = await res.json().catch(() => ({}));
    // The reason codes come from the API handlers (netlify/functions/chat.mjs); they say
    // whether the key is missing, rejected, or the Claude API refused the request
    // (for example claude_api_400_invalid_request_error when the account has no credits).
    assert(res.ok, `status ${res.status}: ${body.error || "no error message"}${body.reason ? " [" + body.reason + "]" : ""}`);
    assert(typeof body.text === "string" && body.text.trim().length > 10, "empty answer: " + JSON.stringify(body).slice(0, 200));
    return body.text.trim().slice(0, 80) + (body.text.trim().length > 80 ? "…" : "");
  });
}

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
