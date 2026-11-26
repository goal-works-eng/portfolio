/* Prints resume.html to the PDF the site links to (data.resumeUrl).
   Usage: npm run resume   (or: node scripts/build-resume.mjs)
   Needs Chrome, Edge or Chromium; set CHROME_PATH if it isn't found. */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = createRequire(import.meta.url)(path.join(root, "js", "data.js"));

const output = path.join(root, data.resumeUrl || "assets/resume.pdf");
const page = pathToFileURL(path.join(root, "resume.html")).href;

const candidates = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].filter(Boolean);
const browser = candidates.find((p) => existsSync(p));
if (!browser) {
  console.error("No Chrome/Edge/Chromium found. Set CHROME_PATH to the browser executable.");
  process.exit(1);
}

mkdirSync(path.dirname(output), { recursive: true });
const profile = mkdtempSync(path.join(tmpdir(), "resume-pdf-"));
try {
  execFileSync(browser, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    `--user-data-dir=${profile}`,
    "--no-pdf-header-footer",
    "--virtual-time-budget=3000",
    `--print-to-pdf=${output}`,
    page,
  ], { stdio: "inherit" });
} finally {
  rmSync(profile, { recursive: true, force: true });
}
console.log("Résumé written to", path.relative(root, output));
