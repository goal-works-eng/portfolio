# Kazuki Nagayama · Portfolio

[![Tests](https://github.com/goal-works-eng/portfolio/actions/workflows/test.yml/badge.svg)](https://github.com/goal-works-eng/portfolio/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Live site: [portfolio.goal-works.workers.dev](https://portfolio.goal-works.workers.dev/)**

A developer portfolio with an **AI chat assistant** that answers visitors' questions about your work, and a **working sample of every project** that runs in the browser. Plain HTML, CSS and JavaScript with no build step; all content comes from one file. It's free to reuse as a template for your own portfolio ([how](#use-it-for-your-own-portfolio)).

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/goal-works-eng/portfolio)
[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/goal-works-eng/portfolio)

[![The portfolio with the chat assistant open, answering "What do you work on now?"](.github/screenshots/chat.png)](https://portfolio.goal-works.workers.dev/)

<table>
  <tr>
    <td><a href="https://portfolio.goal-works.workers.dev/demos/eval-dashboard/"><img src=".github/screenshots/eval-dashboard.png" alt="LLM Evaluation Dashboard sample: rubric scores for three models"></a></td>
    <td><a href="https://portfolio.goal-works.workers.dev/demos/vision-pipeline/"><img src=".github/screenshots/vision-pipeline.png" alt="Vision pipeline sample: a labelled image dataset with mislabelled examples to find"></a></td>
  </tr>
</table>

## Highlights

- **AI chat assistant**: answers visitors' questions using only the facts on the site (Claude API via a Cloudflare Worker), with an offline answer engine as a fallback.
- **Working project samples**: each project links to an interactive version under [`/demos/`](demos/). Client work was under NDA, so those samples use sample data.
- **3D hero**: a rotating network sphere drawn on a canvas with no 3D library; it pauses off-screen and respects reduced-motion settings.
- **One source of truth**: [`js/data.js`](js/data.js) drives the page, both chat engines and the printable résumé.
- **Quality**: every page is tested in a real browser on each pull request (layout, script errors and axe-core accessibility checks in both themes), and every page has its own link-preview card.

## Projects

| Project | Sample | What you can try |
|---|---|---|
| AI Resume Analyzer & Document Q&A | [Open](https://portfolio.goal-works.workers.dev/demos/resume-analyzer/) | Score a résumé against a job; ask questions with cited answers |
| LLM Evaluation Dashboard | [Open](https://portfolio.goal-works.workers.dev/demos/eval-dashboard/) | Rubric scores, failure patterns and grader agreement across models |
| Vision Model Fine-Tuning Pipeline | [Open](https://portfolio.goal-works.workers.dev/demos/vision-pipeline/) | Find mislabelled images, train a small network, classify your drawing |
| Pitch59 Web Application | [Live site](https://pitch59.com/) | The production site |
| Multi-Tenant Property Management SaaS | [Open](https://portfolio.goal-works.workers.dev/demos/property-saas/) | Tenant isolation, role-based access, search and pagination |
| Codeprove Platform | [Open](https://portfolio.goal-works.workers.dev/demos/codeprove/) | Coding exercises run in a time-limited Web Worker sandbox |
| Secure Authentication System | [Open](https://portfolio.goal-works.workers.dev/demos/auth-system/) | JWT expiry, refresh-token rotation, tampering and replay detection |
| Blockchain Wallet Integration | [Open](https://portfolio.goal-works.workers.dev/demos/wallet/) | Connect a wallet, estimate fees, send on the Sepolia testnet |
| Enterprise RAG Knowledge Base *(case study)* | [Open](https://portfolio.goal-works.workers.dev/demos/enterprise-rag/) | Permission-aware hybrid search with cited answers |
| Clinical NLP Fine-Tuning *(case study)* | [Open](https://portfolio.goal-works.workers.dev/demos/clinical-nlp/) | QLoRA memory planner, DPO loss explorer, training config |
| Code Generation Safety Evaluator *(case study)* | [Open](https://portfolio.goal-works.workers.dev/demos/code-safety/) | Static safety checks and sandboxed runs for generated code |
| LLM-as-a-Judge Arena *(case study)* | [Open](https://portfolio.goal-works.workers.dev/demos/llm-judge/) | An AI judge scores two answers in both orders to catch position bias |

## How it's built

```
Browser ──> static site (HTML/CSS/vanilla JS, no build step)
   │           ├─ js/app.js         page + chat UI
   │           ├─ js/chat-engine.js offline answers
   │           ├─ js/hero3d.js      canvas 3D sphere
   │           └─ demos/*           project samples
   │
   ├─ POST /api/chat ─┐                     ┌─> netlify/functions/chat.mjs ──> Claude API
   └─ POST /api/demo ─┴─> worker/index.mjs ──┴─> netlify/functions/demo.mjs ──> Claude API (structured outputs)
```

The site runs on **Cloudflare Workers** (static assets + `worker/index.mjs` for `/api/*`). The API handlers use standard `Request`/`Response`, so the same files also run as Netlify Functions, which keeps Netlify working as a backup host. Both keep the API key server-side, rate-limit each visitor, cap input sizes, and return an error the page handles by switching to offline mode.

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
| `worker/index.mjs`, `wrangler.jsonc`, `.assetsignore` | Cloudflare Worker entry point and config; `.assetsignore` keeps internal files off the public site. |
| `_headers` | Security headers, read by both Cloudflare and Netlify. |
| `netlify.toml` | Netlify (backup host) settings. |
| `tests/`, `.github/workflows/test.yml` | Tests and the GitHub Actions workflow. |
| `.dev.vars.example` | The secret the Worker reads (`ANTHROPIC_API_KEY`); copy to `.dev.vars` for local runs. |
| `LICENSE` | MIT License for the code. |

## Run locally

Open `index.html` in a browser. The chat and AI samples use their offline modes, because the API runs on the host.

To run the AI endpoints too, copy `.dev.vars.example` to `.dev.vars`, put your Claude API key in it (the file is git-ignored), and run `npx wrangler dev`.

## Tests

- `npm test` runs the chat-answer checks, both API handlers and the Worker's routing against a local mock of the Claude API (no API key needed). It also checks every page's title, description, canonical URL and link-preview card against `sitemap.xml` and the image files.
- `npm run test:pages` opens every page in headless Chrome at 320 px (dark theme) and 1280 px (light theme) and fails on script errors, files that don't load, sideways scrolling, images without alt text, empty pages and accessibility problems found by [axe-core](https://github.com/dequelabs/axe-core) (WCAG 2.2 A/AA). It also asks the chat three questions while the AI backend fails, and checks that each still gets an answer and that the chat switches to offline mode after two failures. It finds Chrome, Chromium or Edge by itself (or set `CHROME_PATH`).

GitHub Actions runs both on every push and pull request.

## Live site check

[`.github/workflows/live-check.yml`](.github/workflows/live-check.yml) runs [`scripts/check-live.mjs`](scripts/check-live.mjs) once a day against the deployed site. It checks that:
- every page in `sitemap.xml`, the résumé and the social preview image load
- the live code matches `main`, which catches deploys that stopped
- the security headers are set and internal files aren't served
- the AI chat gives a real answer (one short Claude API call a day)

If anything fails, GitHub emails the repository owner, and the log names the problem, for example `claude_api_400_invalid_request_error` when the Claude account is out of credits. Run it any time from **Actions → Live site check → Run workflow**, or locally with `node scripts/check-live.mjs [url]` (`SKIP_AI=1` skips the chat call). To check a backup host too, set the repository variable `BACKUP_SITE_URL`.

## Deploy

**Cloudflare (main host):** the repository is connected with Workers Builds, which runs `npx wrangler deploy` on every push to `main` using `wrangler.jsonc`.

1. In the Cloudflare dashboard, open the `portfolio` Worker → **Settings → Variables and Secrets** and add `ANTHROPIC_API_KEY` as a **Secret**. Optionally add `CHAT_MODEL` (default `claude-opus-5-5`).
2. Set a monthly spend limit for the key in the Claude Console. Each visitor is limited to 30 chat messages and 20 AI sample runs per 10 minutes. On Cloudflare there are also per-minute caps (10 messages, 6 sample runs) from the rate limiting bindings in `wrangler.jsonc`. These are shared across Worker instances; if your Cloudflare account already uses rate-limit namespace IDs `1001` or `1002`, change them there.

**Netlify (backup host):** import the repository; `netlify.toml` sets everything. Add `ANTHROPIC_API_KEY` under **Site configuration → Environment variables**.

Without the key the site still works: the chat and AI samples switch to offline modes and say so.

## Use it for your own portfolio

1. Click **Use this template** at the top of this page (or fork the repository).
2. Edit [`js/data.js`](js/data.js): name, role, contact links, skills, projects, experience and FAQ. The page, both chat engines and the résumé all read from it, so there's no other copy of your content to keep in sync.
3. Find and replace across the repository: `Kazuki Nagayama` with your name, and `https://portfolio.goal-works.workers.dev` with your site's address. This updates page titles, social preview tags, demo footers, `sitemap.xml` and `robots.txt`. Then rewrite the `description` meta tags in `index.html`.
4. Replace the images in `assets/`: the favicon, `apple-touch-icon.png`, `og-image.png` (the 1200×630 link preview for the home page) and `og/<sample>.png` (one preview per sample, also 1200×630; a screenshot of the sample's page works well). Set `resumeUrl` in `js/data.js` and run `npm run resume` to print your résumé to PDF.
5. Keep, change or delete the samples in `demos/`. Each project in `js/data.js` links its sample through its `demo` field.
6. Update the expected answers in `tests/chat-engine.test.js` to match your content, then run `npm test`.
7. Deploy with one of the buttons at the top, then add `ANTHROPIC_API_KEY` as a secret if the setup page didn't ask for it (see [Deploy](#deploy)). The key is optional: without it the chat answers from your data with the offline engine.

## Update content

1. Edit `js/data.js`. Once the custom domain is live, set `website` there and update the domain in `index.html` (social card), `sitemap.xml` and `robots.txt`.
2. Run `npm run resume` to regenerate the PDF (needs Chrome or Edge).
3. Open a pull request; the site redeploys when it's merged.

## Contributing

Bug reports and fixes are welcome. See the [contributing guide](.github/CONTRIBUTING.md).

## License

The code is under the [MIT License](LICENSE). The personal content (the text in `js/data.js`, the résumé PDF and the images in `assets/`) describes me and isn't part of that license; replace it with your own.
