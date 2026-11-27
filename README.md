# Kazuki Nagayama · Portfolio

A static portfolio site with an AI chat assistant, plus a printable résumé, all generated from one data file.

| File | What it is |
|---|---|
| `js/data.js` | **All content.** Edit this to update the site, the chat and the résumé. |
| `index.html`, `css/styles.css`, `js/app.js` | The site. |
| `js/hero3d.js` | 3D network sphere behind the hero and the headline tilt (plain canvas, no library). |
| `js/chat-engine.js` | Offline chat answers (used when the AI endpoint isn't available). |
| `demos/` | My working sample of every project (one folder each, plus shared `demo.css` / `demo.js`). Client projects were under NDA, so their samples use sample data. |
| `netlify/functions/demo.mjs` | AI backend for the demos (`/api/demo`): résumé scoring, LLM judge, RAG answers. Uses the same API key; demos fall back to offline modes without it. |
| `netlify/functions/chat.mjs` | AI chat endpoint (`/api/chat`), calls Claude with `js/data.js` as its only source of facts. |
| `resume.html`, `css/resume.css`, `js/resume.js` | Printable résumé. |
| `assets/Kazuki_Nagayama_Resume.pdf` | The résumé PDF the site links to. Rebuild it with `npm run resume`. |

## Preview locally

Open `index.html` in a browser. The chat uses the offline answers here, because the AI function only runs on Netlify (or with `netlify dev`).

## Tests

`npm test` runs the chat-answer checks and both Netlify Functions against a local mock of the Claude API (no API key needed). GitHub Actions runs the same on every push and pull request (`.github/workflows/test.yml`).

## Deploy to Netlify

1. Push this folder to a Git repository and import it in Netlify (or run `netlify deploy --prod` with the Netlify CLI). `netlify.toml` already sets the publish folder and the functions folder; there is no build step.
2. In **Site configuration → Environment variables**, add `ANTHROPIC_API_KEY` (from https://platform.claude.com). Optionally set `CHAT_MODEL` (default `claude-opus-5-5`).
3. Set a monthly spend limit for the key in the Claude Console. The function also limits each visitor to 30 messages per 10 minutes and caps message length and reply size.

Without the API key the site still works: the chat says "Automated answers from this portfolio" and answers from the offline engine.

## Update content

1. Edit `js/data.js`. Once the new domain is live, set `website` there so it appears on the résumé.
2. Run `npm run resume` to regenerate the PDF (needs Chrome or Edge installed).
3. Redeploy.
