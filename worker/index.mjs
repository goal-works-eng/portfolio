/* Cloudflare Worker entry point (see wrangler.jsonc).
   Static files are served by Cloudflare's asset handling; only /api/* reaches
   this script (run_worker_first). The API routes reuse the same handlers as
   the Netlify Functions, which use standard Request/Response objects.

   Secrets (Cloudflare dashboard → Worker → Settings → Variables and Secrets):
     ANTHROPIC_API_KEY  required for the AI chat and AI samples
     CHAT_MODEL         optional, defaults to claude-opus-5-5 */
import chat from "../netlify/functions/chat.mjs";
import demo from "../netlify/functions/demo.mjs";

const ROUTES = { "/api/chat": chat, "/api/demo": demo };
const PASSED_ENV = ["ANTHROPIC_API_KEY", "CHAT_MODEL"];

// Per-minute caps from Cloudflare's rate limiting bindings (wrangler.jsonc → ratelimits).
// The handlers' own 10-minute limits live in each Worker instance's memory, so a visitor
// who reaches a fresh instance starts again from zero. These counts are shared by every
// instance in a Cloudflare location. They're approximate by design, so they complement the
// spend limit on the API key rather than replace it. Keyed by IP address, the only
// identifier an anonymous visitor has (visitors behind one shared IP share a cap).
const MINUTE_LIMITS = {
  "/api/chat": { binding: "CHAT_LIMITER", error: "Too many messages. Please wait a minute and try again." },
  "/api/demo": { binding: "DEMO_LIMITER", error: "Too many demo runs. Please wait a minute and try again." },
};

const json = (body, status) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

// true if the visitor is over the per-minute cap. If the limiter itself fails, the request
// goes through: the handlers' own limits still apply.
async function overMinuteLimit(request, env, pathname, ip) {
  const limit = MINUTE_LIMITS[pathname];
  const limiter = limit && env[limit.binding];
  if (!limiter || !ip || request.method !== "POST") return false;
  try {
    const { success } = await limiter.limit({ key: ip });
    return !success;
  } catch (error) {
    console.error("worker: rate limiter failed, allowing the request:", error && error.message);
    return false;
  }
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const handler = ROUTES[pathname];

    if (handler) {
      const ip = request.headers.get("CF-Connecting-IP") || undefined;
      if (await overMinuteLimit(request, env, pathname, ip)) {
        return json({ error: MINUTE_LIMITS[pathname].error, reason: "rate_limited" }, 429);
      }
      // The shared handlers read their settings from process.env (Node style).
      for (const key of PASSED_ENV) {
        if (env[key] && process.env[key] !== env[key]) process.env[key] = env[key];
      }
      // Same shape as Netlify's context: the visitor's IP for rate limiting.
      return handler(request, { ip });
    }

    if (pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);

    // Anything else that reached the Worker: serve it as a static asset.
    return env.ASSETS.fetch(request);
  },
};
