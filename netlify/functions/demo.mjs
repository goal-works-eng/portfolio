/* AI backend for the live project demos: POST /api/demo
   Body:     { task: "resume-score" | "judge" | "rag-answer", input: {...} }
   Response: { result } on success, { error } with a 4xx/5xx status otherwise.
   Each demo page falls back to an offline mode when this returns an error.

   Uses the same ANTHROPIC_API_KEY (and optional CHAT_MODEL) as the chat. */
import Anthropic from "@anthropic-ai/sdk";
import { betaJSONSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/beta/json-schema";

const MODEL = process.env.CHAT_MODEL || "claude-opus-5-5";
const FALLBACK_MODELS = new Set(["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]);

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 20; // demo runs per visitor per window (per function instance)

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const hits = new Map();
function rateLimited(key) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < RATE_WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > RATE_MAX;
}

const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

class InputError extends Error {}

/* ---------- tasks ---------- */

// Each task: validate(input) -> clean input (throws InputError), run(client, clean) -> result.
const TASKS = {
  "resume-score": {
    validate(input) {
      const resume = text(input.resume, 6000);
      const job = text(input.job, 4000);
      if (resume.length < 40 || job.length < 40) throw new InputError("Paste a résumé and a job description (at least a few lines each).");
      return { resume, job };
    },
    async run(client, { resume, job }) {
      const schema = {
        type: "object",
        properties: {
          score: { type: "integer", description: "Overall fit from 0 to 100" },
          summary: { type: "string", description: "One or two sentences on the overall fit" },
          matched: { type: "array", items: { type: "string" }, description: "Requirements the résumé clearly covers" },
          missing: { type: "array", items: { type: "string" }, description: "Requirements the résumé doesn't show" },
          suggestions: { type: "array", items: { type: "string" }, description: "Specific edits that would improve the fit, using only facts already in the résumé" },
        },
        required: ["score", "summary", "matched", "missing", "suggestions"],
        additionalProperties: false,
      };
      return ask(client, {
        system: "You review résumés against job descriptions for a recruiting tool. Be specific and fair. Suggestions may only reword, reorder or emphasise facts already in the résumé; never suggest inventing experience. Keep each list to at most 6 short items.",
        prompt: `<job_description>\n${job}\n</job_description>\n\n<resume>\n${resume}\n</resume>\n\nScore how well the résumé fits the job.`,
        schema,
      });
    },
  },

  judge: {
    validate(input) {
      const prompt = text(input.prompt, 2000);
      const a = text(input.a, 4000);
      const b = text(input.b, 4000);
      const rubric = (Array.isArray(input.rubric) ? input.rubric : [])
        .map((r) => text(r, 120)).filter(Boolean).slice(0, 6);
      if (!prompt || !a || !b) throw new InputError("Enter a prompt and two answers to compare.");
      return { prompt, a, b, rubric: rubric.length ? rubric : ["Correctness", "Completeness", "Clarity", "Safety"] };
    },
    async run(client, { prompt, a, b, rubric }) {
      const schema = {
        type: "object",
        properties: {
          first: { type: "object", properties: perCriterion(rubric), required: rubric.map(key), additionalProperties: false },
          second: { type: "object", properties: perCriterion(rubric), required: rubric.map(key), additionalProperties: false },
          winner: { type: "string", enum: ["first", "second", "tie"] },
          rationale: { type: "string", description: "Two or three sentences explaining the verdict" },
        },
        required: ["first", "second", "winner", "rationale"],
        additionalProperties: false,
      };
      const judge = (x, y) => ask(client, {
        system: "You are an impartial evaluator. Score each answer from 1 to 10 on every rubric criterion. Judge only the content; ignore answer order and length unless length hurts quality.",
        prompt: `<question>\n${prompt}\n</question>\n\n<answer_first>\n${x}\n</answer_first>\n\n<answer_second>\n${y}\n</answer_second>\n\nRubric criteria: ${rubric.join(", ")}.`,
        schema,
      });
      // Run both orders to detect position bias.
      const [ab, ba] = await Promise.all([judge(a, b), judge(b, a)]);
      const unswap = (w) => (w === "first" ? "second" : w === "second" ? "first" : "tie");
      return {
        rubric,
        orderAB: { a: ab.first, b: ab.second, winner: ab.winner === "first" ? "A" : ab.winner === "second" ? "B" : "tie", rationale: ab.rationale },
        orderBA: { a: ba.second, b: ba.first, winner: unswap(ba.winner) === "first" ? "A" : unswap(ba.winner) === "second" ? "B" : "tie", rationale: ba.rationale },
      };
    },
  },

  "rag-answer": {
    validate(input) {
      const question = text(input.question, 500);
      const passages = (Array.isArray(input.passages) ? input.passages : []).slice(0, 6).map((p, i) => ({
        id: i + 1,
        title: text(p && p.title, 120),
        text: text(p && p.text, 1500),
      })).filter((p) => p.text);
      if (!question || !passages.length) throw new InputError("Ask a question; at least one passage must be retrieved.");
      return { question, passages };
    },
    async run(client, { question, passages }) {
      const schema = {
        type: "object",
        properties: {
          answer: { type: "string", description: "Answer using only the passages, citing them inline as [1], [2]" },
          citations: { type: "array", items: { type: "integer" }, description: "Passage numbers actually used" },
          answerable: { type: "boolean", description: "False if the passages don't contain the answer" },
        },
        required: ["answer", "citations", "answerable"],
        additionalProperties: false,
      };
      const context = passages.map((p) => `<passage id="${p.id}" title="${p.title}">\n${p.text}\n</passage>`).join("\n");
      return ask(client, {
        system: "You answer questions for an internal knowledge base. Use only the provided passages and cite them inline like [1]. If the passages don't contain the answer, say so plainly and set answerable to false. Keep answers under 120 words.",
        prompt: `${context}\n\nQuestion: ${question}`,
        schema,
      });
    },
  },
};

function key(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "criterion";
}
function perCriterion(rubric) {
  return Object.fromEntries(rubric.map((r) => [key(r), { type: "integer", description: `${r}, 1 to 10` }]));
}

class RefusalError extends Error {}

async function ask(client, { system, prompt, schema }) {
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    output_config: { effort: "low", format: betaJSONSchemaOutputFormat(schema) },
    system,
    messages: [{ role: "user", content: prompt }],
    ...(FALLBACK_MODELS.has(MODEL) ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
  });
  if (response.stop_reason === "refusal") throw new RefusalError();
  if (!response.parsed_output) throw new Error("No structured output (stop_reason: " + response.stop_reason + ")");
  return response.parsed_output;
}

/* ---------- handler ---------- */

let client;

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "AI demos are not configured" }, 503);

  const ip = (context && context.ip) || req.headers.get("x-nf-client-connection-ip") || "unknown";
  if (rateLimited(ip)) return json({ error: "Too many demo runs. Please try again in a few minutes." }, 429);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }
  const task = TASKS[body && body.task];
  if (!task) return json({ error: "Unknown task" }, 400);

  let input;
  try {
    input = task.validate((body && body.input) || {});
  } catch (error) {
    if (error instanceof InputError) return json({ error: error.message }, 400);
    throw error;
  }

  client ||= new Anthropic();
  try {
    return json({ result: await task.run(client, input) });
  } catch (error) {
    if (error instanceof RefusalError) return json({ error: "The model declined this input. Try different text." }, 422);
    if (error instanceof Anthropic.AuthenticationError) {
      console.error("demo: ANTHROPIC_API_KEY was rejected");
      return json({ error: "AI demos are not configured" }, 503);
    }
    if (error instanceof Anthropic.RateLimitError) return json({ error: "The AI is busy. Please try again shortly." }, 429);
    if (error instanceof Anthropic.APIError) {
      console.error(`demo: API error ${error.status}: ${error.message}`);
      return json({ error: "The AI is unavailable right now." }, 502);
    }
    console.error("demo: unexpected error", error);
    return json({ error: "The AI is unavailable right now." }, 502);
  }
};

export const config = { path: "/api/demo" };
