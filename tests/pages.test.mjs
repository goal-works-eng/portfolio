// Loads every page of the site in headless Chrome, at a phone width and a desktop width,
// and checks what a visitor would notice: script errors, files that fail to load,
// pages that scroll sideways, images without alt text, pages that render empty, and
// accessibility problems axe-core can detect (WCAG 2.2 A/AA and best practices).
// The AI endpoints aren't available here, so pages run in their offline modes; a last
// check drives the chat while its backend fails and expects the offline fallback.
//
// Needs Chrome, Chromium or Edge (set CHROME_PATH to point at one). Without a browser it
// skips locally and fails in CI. Drives the browser over the DevTools protocol directly;
// axe-core (a dev dependency) is the only package it uses.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const site = path.resolve(process.argv[2] || fileURLToPath(new URL("..", import.meta.url)));
// Smallest common phone, and a laptop. Each width also gets a colour theme, so axe checks
// contrast in both themes without loading every page twice.
const VIEWS = [{ width: 320, theme: "dark" }, { width: 1280, theme: "light" }];
const LOAD_TIMEOUT = 15000;
const COMMAND_TIMEOUT = 30000; // one browser command, such as an axe-core run
const TOTAL_TIMEOUT = 5 * 60000; // the whole run; it normally takes a minute or two

function findBrowser() {
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ];
  return candidates.find((p) => p && fs.existsSync(p));
}

let axeSource = null;
try { axeSource = fs.readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8"); } catch { /* not installed */ }
if (!axeSource) {
  if (process.env.CI) { console.log("FAIL axe-core is not installed (run npm ci)"); process.exit(1); }
  console.log("note axe-core is not installed, so accessibility checks are skipped (run npm install)");
}
const AXE_RUN = `axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] })
  .then((r) => r.violations.map((v) => v.id + " (" + v.impact + "): " + v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(", ")))`;

const browser = findBrowser();
if (!browser) {
  console.log((process.env.CI ? "FAIL" : "skip") + " no Chrome, Chromium or Edge found (set CHROME_PATH)");
  process.exit(process.env.CI ? 1 : 0);
}

// Static server for the site. /api/chat answers 502 like a backend whose Claude calls fail;
// the rest of /api/* is not served, like a static preview.
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".svg": "image/svg+xml", ".png": "image/png", ".json": "application/json", ".pdf": "application/pdf",
  ".xml": "application/xml", ".txt": "text/plain",
};
let chatRequests = 0;
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  if (p === "/api/chat" && req.method === "POST") {
    chatRequests++;
    res.writeHead(502, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ error: "The assistant is unavailable right now.", reason: "test" }));
  }
  if (p.endsWith("/")) p += "index.html";
  const file = path.join(site, p);
  if (p.startsWith("/api/") || !file.startsWith(site) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    return res.end("not found");
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

// Start the browser on a free debugging port; Chrome writes the port to DevToolsActivePort.
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "pages-test-"));
const args = ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "about:blank"];
if (process.env.CI) args.unshift("--no-sandbox"); // CI containers often lack the user namespaces Chrome's sandbox needs
const chrome = spawn(browser, args, { stdio: ["ignore", "ignore", "pipe"] });
let chromeLog = ""; // the browser's last error output, shown if it fails to start
chrome.stderr.on("data", (chunk) => { chromeLog = (chromeLog + chunk).slice(-2000); });
// A page whose script never finishes blocks the browser, so stop instead of hanging.
let current = "starting the browser";
setTimeout(() => {
  console.log(`FAIL stopped after ${TOTAL_TIMEOUT / 60000} minutes, while on: ${current}`);
  chrome.kill();
  process.exit(1);
}, TOTAL_TIMEOUT).unref();
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let wsUrl;
// A busy CI runner can take several seconds to start the browser, so allow up to 30.
for (let i = 0; i < 300 && !wsUrl && chrome.exitCode === null; i++) {
  await sleep(100);
  try {
    const port = fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0].trim();
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    wsUrl = list.find((t) => t.type === "page")?.webSocketDebuggerUrl;
  } catch { /* not up yet */ }
}
if (!wsUrl) {
  console.log("FAIL the browser did not start: " + browser +
    (chrome.exitCode !== null ? " (exited with code " + chrome.exitCode + ")" : " (no debugging port after 30 s)") +
    (chromeLog.trim() ? "\n       " + chromeLog.trim().split("\n").slice(-8).join("\n       ") : ""));
  chrome.kill();
  server.close();
  process.exit(1);
}

const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let nextId = 0;
const pending = new Map();
const listeners = new Set();
ws.onmessage = (event) => {
  const msg = JSON.parse(event.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } else if (msg.method) listeners.forEach((fn) => fn(msg));
};
// Resolves without a result if the browser doesn't answer in time, so the page is reported as failed.
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++nextId;
  const timer = setTimeout(() => { pending.delete(id); resolve({ error: { message: method + " timed out" } }); }, COMMAND_TIMEOUT);
  pending.set(id, (msg) => { clearTimeout(timer); resolve(msg); });
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");

const pages = [
  "/", "/resume.html", "/404.html",
  ...fs.readdirSync(path.join(site, "demos"))
    .filter((d) => fs.existsSync(path.join(site, "demos", d, "index.html")))
    .map((d) => `/demos/${d}/`),
];

// Runs in the page after it has loaded.
// Sideways scrolling: content wider than the screen, unless the page clips it on purpose
// (overflow-x: clip/hidden on <html> or <body>). scrollTo() can't be used to probe this,
// because phone browsers widen the layout viewport to fit wide content instead.
const INSPECT = `(async () => {
  const root = document.documentElement;
  const clips = (el) => /^(clip|hidden)$/.test(getComputedStyle(el).overflowX);
  const sideways = clips(root) || clips(document.body) ? 0 : Math.max(0, root.scrollWidth - root.clientWidth);
  const wide = [];
  if (sideways > 0) {
    const vw = document.documentElement.clientWidth;
    for (const el of document.querySelectorAll("body *")) {
      const r = el.getBoundingClientRect();
      if (r.width && r.right > vw + 1 && getComputedStyle(el).position !== "fixed") {
        wide.push(el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\\s+/).join(".") : ""));
        if (wide.length === 4) break;
      }
    }
  }
  return {
    sideways,
    wide,
    noAlt: [...document.images].filter((img) => !img.hasAttribute("alt")).map((img) => img.getAttribute("src")),
    textLength: document.body.innerText.trim().length,
  };
})()`;

let failed = 0;
for (const { width, theme } of VIEWS) {
  await send("Emulation.setDeviceMetricsOverride", { width, height: width < 600 ? 780 : 800, deviceScaleFactor: 1, mobile: width < 600 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }] });
  for (const page of pages) {
    const name = `${page} at ${width}px (${theme})`;
    current = name;
    const problems = [];
    const onEvent = (msg) => {
      if (msg.method === "Runtime.exceptionThrown") {
        problems.push("script error: " + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text).split("\n")[0]);
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        problems.push("console.error: " + msg.params.args.map((a) => a.value ?? a.description).join(" "));
      } else if (msg.method === "Network.responseReceived") {
        const { url, status } = msg.params.response;
        if (status >= 400 && url.startsWith(origin) && !url.startsWith(origin + "/api/")) problems.push(`${status} ${url.slice(origin.length)}`);
      }
    };
    listeners.add(onEvent);
    const loaded = new Promise((resolve) => {
      const onLoad = (msg) => { if (msg.method === "Page.loadEventFired") { listeners.delete(onLoad); resolve(true); } };
      listeners.add(onLoad);
      setTimeout(() => { listeners.delete(onLoad); resolve(false); }, LOAD_TIMEOUT);
    });
    await send("Page.navigate", { url: origin + page });
    if (!(await loaded)) problems.push("did not finish loading in " + LOAD_TIMEOUT / 1000 + " s");
    await sleep(700); // let scripts render and idle work start
    const result = await evaluate(INSPECT);
    let violations = [];
    if (axeSource) {
      await evaluate(axeSource);
      violations = await evaluate(AXE_RUN);
      if (!Array.isArray(violations)) violations = ["axe-core could not run on this page"];
    }
    listeners.delete(onEvent);

    if (!result) problems.push("could not inspect the page");
    else {
      if (result.sideways > 0) problems.push(`scrolls sideways by ${result.sideways}px (${result.wide.join(", ") || "element not found"})`);
      if (result.noAlt.length) problems.push("images without alt: " + result.noAlt.join(", "));
      if (result.textLength < 100) problems.push("page looks empty");
    }
    for (const v of violations) problems.push("accessibility: " + v);
    if (problems.length) {
      failed++;
      console.log("FAIL " + name + "\n       " + [...new Set(problems)].join("\n       "));
    } else {
      console.log("ok   " + name);
    }
  }
}

// The chat when the AI backend keeps failing: every question still gets an (offline)
// answer, and after two failures in a row the chat stops calling the backend and its
// header stops claiming to be the AI assistant.
{
  const name = "chat falls back to offline answers when the AI backend fails";
  current = name;
  const loaded = new Promise((resolve) => {
    const onLoad = (msg) => { if (msg.method === "Page.loadEventFired") { listeners.delete(onLoad); resolve(); } };
    listeners.add(onLoad);
  });
  await send("Page.navigate", { url: origin + "/" });
  await loaded;
  await sleep(500);
  chatRequests = 0;
  const result = await evaluate(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const label = () => document.getElementById("chat-mode").textContent;
    const replies = () => document.querySelectorAll("#chat-log .msg.bot:not(.typing)").length;
    const input = document.getElementById("chat-input");
    const form = document.getElementById("chat-form");
    const labels = [label()];
    document.getElementById("chat-launcher").click();
    await wait(300);
    const answered = [];
    for (const q of ["What do you work on now?", "What's your tech stack?", "Where are you based?"]) {
      const before = replies();
      input.value = q;
      form.requestSubmit();
      for (let i = 0; i < 80 && (replies() <= before || document.querySelector("#chat-log .typing")); i++) await wait(100);
      answered.push(replies() > before);
      labels.push(label());
    }
    return { labels, answered };
  })()`);
  const problems = [];
  if (!result) problems.push("could not run the chat");
  else {
    const [start, afterOne, afterTwo, afterThree] = result.labels;
    if (!/AI assistant/.test(start)) problems.push("header should start as the AI assistant, got: " + start);
    if (!/AI assistant/.test(afterOne)) problems.push("one failure should not switch modes yet, got: " + afterOne);
    if (/AI assistant/.test(afterTwo) || /AI assistant/.test(afterThree)) problems.push("header still claims AI after two failures: " + afterThree);
    if (result.answered.includes(false)) problems.push("a question got no answer: " + JSON.stringify(result.answered));
    if (chatRequests !== 2) problems.push(`expected 2 requests to the AI backend, got ${chatRequests}`);
  }
  if (problems.length) {
    failed++;
    console.log("FAIL " + name + "\n       " + problems.join("\n       "));
  } else {
    console.log("ok   " + name);
  }
}

ws.close();
chrome.kill();
server.close();
try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* the browser may still hold files on Windows */ }
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
