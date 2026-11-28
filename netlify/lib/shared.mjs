/* Helpers shared by the Netlify Functions (chat.mjs and demo.mjs).
   Lives outside netlify/functions/ so Netlify doesn't deploy it as a function;
   the bundler includes it wherever it's imported. */

// Model for both functions; override with the CHAT_MODEL environment variable.
// Read at call time: on Cloudflare the environment is filled in per request.
export const model = () => process.env.CHAT_MODEL || "claude-opus-5-5";

// Models that accept server-side refusal fallbacks (fallbacks: "default").
const FALLBACK_MODELS = new Set(["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]);

// Extra request params that retry a safety decline on a fallback model server-side.
export const fallbackParams = (name = model()) =>
  FALLBACK_MODELS.has(name) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {};

// JSON response that's never cached.
export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

// The visitor's IP as Netlify reports it.
export const clientIp = (req, context) =>
  (context && context.ip) || req.headers.get("x-nf-client-connection-ip") || "unknown";

// Best-effort sliding-window limiter; each function instance keeps its own counts.
// Returns isLimited(key): records a hit and reports whether the key is over the limit.
export function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return function isLimited(key) {
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    recent.push(now);
    hits.set(key, recent);
    if (hits.size > 5000) hits.clear();
    return recent.length > max;
  };
}
