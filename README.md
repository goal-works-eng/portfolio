# Kazuki Nagayama · Portfolio

[![Tests](https://github.com/goal-works-eng/portfolio/actions/workflows/test.yml/badge.svg)](https://github.com/goal-works-eng/portfolio/actions/workflows/test.yml)

**Live site: [goal-works.netlify.app](https://goal-works.netlify.app/)**

[![Portfolio preview: I build AI products, and I make sure the models behind them hold up.](assets/og-image.png)](https://goal-works.netlify.app/)

Portfolio of a Senior AI/ML & Full-Stack Engineer: an AI chat assistant that answers questions about my work, and a working sample of every project that you can try in the browser.

## Highlights

- **AI chat assistant**: answers visitors' questions using only the facts on the site (Claude API via a Netlify Function), with an offline answer engine as a fallback.
- **Working project samples**: each project links to an interactive version under [`/demos/`](demos/). Client work was under NDA, so those samples use sample data.
- **3D hero**: a rotating network sphere drawn on a canvas with no 3D library; it pauses off-screen and respects reduced-motion settings.
- **One source of truth**: [`js/data.js`](js/data.js) drives the page, both chat engines and the printable résumé.
- **Quality**: automated tests on every pull request, zero axe-core accessibility violations, and a social preview card for shared links.

## Projects

| Project | Sample | What you can try |
|---|---|---|
| AI Resume Analyzer & Document Q&A | [Open](https://goal-works.netlify.app/demos/resume-analyzer/) | Score a résumé against a job; ask questions with cited answers |
| LLM Evaluation Dashboard | [Open](https://goal-works.netlify.app/demos/eval-dashboard/) | Rubric scores, failure patterns and grader agreement across models |
| Vision Model Fine-Tuning Pipeline | [Open](https://goal-works.netlify.app/demos/vision-pipeline/) | Find mislabelled images, train a small network, classify your drawing |
| Pitch59 Web Application | [Live site](https://pitch59.com/) | The production site |
| Multi-Tenant Property Management SaaS | [Open](https://goal-works.netlify.app/demos/property-saas/) | Tenant isolation, role-based access, search and pagination |
| Codeprove Platform | [Open](https://goal-works.netlify.app/demos/codeprove/) | Coding exercises run in a time-limited Web Worker sandbox |
| Secure Authentication System | [Open](https://goal-works.netlify.app/demos/auth-system/) | JWT expiry, refresh-token rotation, tampering and replay detection |
| Blockchain Wallet Integration | [Open](https://goal-works.netlify.app/demos/wallet/) | Connect a wallet, estimate fees, send on the Sepolia testnet |
| Enterprise RAG Knowledge Base *(case study)* | [Open](https://goal-works.netlify.app/demos/enterprise-rag/) | Permission-aware hybrid search with cited answers |
| Clinical NLP Fine-Tuning *(case study)* | [Open](https://goal-works.netlify.app/demos/clinical-nlp/) | QLoRA memory planner, DPO loss explorer, training config |
| Code Generation Safety Evaluator *(case study)* | [Open](https://goal-works.netlify.app/demos/code-safety/) | Static safety checks and sandboxed runs for generated code |
| LLM-as-a-Judge Arena *(case study)* | [Open](https://goal-works.netlify.app/demos/llm-judge/) | An AI judge scores two answers in both orders to catch position bias |

## How it's built

```
Browser ──> static site (HTML/CSS/vanilla JS, no build step)
   │           ├─ js/app.js         page + chat UI
   │           ├─ js/chat-engine.js offline answers
   │           ├─ js/hero3d.js      canvas 3D sphere
   │           └─ demos/*           project samples
   │
   ├─ POST /api/chat ──> netlify/functions/chat.mjs ──> Claude API
   └─ POST /api/demo ──> netlify/functions/demo.mjs ──> Claude API (structured outputs)
```

Both functions keep the API key server-side, rate-limit each visitor, cap input sizes, and return an error the page handles by switching to offline mode.

## Repository guide

| File | What it is |
|---|---|
| `js/data.js` | **All content.** Edit this to update the site, the chat and the résumé. |
| `index.html`, `css/styles.css`, `js/app.js` | The site. |
| `js/hero3d.js` | 3D network sphere behind the hero and the headline tilt. |
| `js/chat-engine.js` | Offline chat answers (used when the AI endpoint isn't available). |
| `demos/` | Project samples (one folder each, plus shared `demo.css` / `demo.js`). |
| `netlify/functions/chat.mjs` | AI chat endpoint (`/api/chat`); `js/data.js` is its only source of facts. |
| `netlify/functions/demo.mjs` | AI backend for the samples (`/api/demo`): résumé scoring, LLM judge, RAG answers. |
| `resume.html`, `css/resume.css`, `js/resume.js` | Printable résumé; `npm run resume` rebuilds `assets/Kazuki_Nagayama_Resume.pdf`. |
| `tests/`, `.github/workflows/test.yml` | Tests and the GitHub Actions workflow. |

## Run locally

Open `index.html` in a browser. The chat and AI samples use their offline modes locally, because the functions run on Netlify (or with `netlify dev`).

## Tests

`npm test` runs the chat-answer checks and both Netlify Functions against a local mock of the Claude API (no API key needed). GitHub Actions runs the same on every push and pull request.

## Deploy

1. Import the repository in Netlify. `netlify.toml` sets everything; there is no build step.
2. Add `ANTHROPIC_API_KEY` under **Site configuration → Environment variables**. Optionally set `CHAT_MODEL` (default `claude-opus-5-5`).
3. Set a monthly spend limit for the key in the Claude Console. Each visitor is limited to 30 chat messages and 20 AI sample runs per 10 minutes.

Without the key the site still works: the chat and AI samples switch to offline modes and say so.

## Update content

1. Edit `js/data.js`. Once the custom domain is live, set `website` there and update the domain in `index.html` (social card), `sitemap.xml` and `robots.txt`.
2. Run `npm run resume` to regenerate the PDF (needs Chrome or Edge).
3. Open a pull request; the site redeploys when it's merged.
