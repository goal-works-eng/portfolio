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

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const handler = ROUTES[pathname];

    if (handler) {
      // The shared handlers read their settings from process.env (Node style).
      for (const key of PASSED_ENV) {
        if (env[key] && process.env[key] !== env[key]) process.env[key] = env[key];
      }
      // Same shape as Netlify's context: the visitor's IP for rate limiting.
      return handler(request, { ip: request.headers.get("CF-Connecting-IP") || undefined });
    }

    if (pathname.startsWith("/api/")) {
      return new Response(JSON.stringify({ error: "Not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }

    // Anything else that reached the Worker: serve it as a static asset.
    return env.ASSETS.fetch(request);
  },
};
