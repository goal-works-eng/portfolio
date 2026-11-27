/* Shared helpers for the live project demos. */
(function () {
  "use strict";

  const Demo = {};

  Demo.$ = (selector, root) => (root || document).querySelector(selector);
  Demo.$$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));

  // Small DOM builder; text always goes in as text, never as HTML.
  Demo.el = function el(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? "" : value);
    }
    for (const child of children.flat(Infinity)) if (child != null && child !== false) node.append(child);
    return node;
  };

  // Calls the AI demo backend. Throws when it isn't available (local preview,
  // no API key, rate limit), so each demo can fall back to an offline mode.
  Demo.callAI = async function callAI(task, input) {
    if (window.location.protocol === "file:") throw new Error("The AI backend only runs on the deployed site.");
    const response = await fetch("/api/demo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ task, input }),
      signal: AbortSignal.timeout ? AbortSignal.timeout(90000) : undefined,
    });
    let body = {};
    try { body = await response.json(); } catch (e) { /* non-JSON error page */ }
    if (!response.ok) throw new Error(body.error || "The AI backend returned " + response.status + ".");
    return body.result;
  };

  Demo.setStatus = function setStatus(node, message, isError) {
    node.textContent = message || "";
    node.classList.toggle("error", Boolean(isError));
  };

  Demo.busy = function busy(button, on, label) {
    if (on) {
      button.dataset.label = button.textContent;
      button.disabled = true;
      button.replaceChildren(Demo.el("span", { class: "spinner", "aria-hidden": "true" }), " " + (label || "Working…"));
    } else {
      button.disabled = false;
      button.textContent = button.dataset.label || button.textContent;
    }
  };

  // Seeded random numbers so sample data is the same on every visit.
  Demo.rng = function rng(seed) {
    let s = seed >>> 0;
    return function next() {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  Demo.cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /* ---------- text search (BM25) ---------- */

  const STOP = new Set("a an and are as at be by for from has have i in is it its of on or our that the their this to was we were will with you your".split(" "));

  Demo.tokenize = (s) =>
    (String(s).toLowerCase().match(/[a-z0-9][a-z0-9+#.-]*/g) || [])
      .map((w) => w.replace(/[.-]+$/, ""))
      .filter((w) => w && !STOP.has(w));

  // Returns search(query) -> [{ index, score }] sorted by BM25 relevance.
  Demo.bm25 = function bm25(docs) {
    const k1 = 1.5, b = 0.75;
    const tokens = docs.map(Demo.tokenize);
    const n = docs.length;
    const avgLen = tokens.reduce((sum, t) => sum + t.length, 0) / Math.max(n, 1);
    const df = new Map();
    tokens.forEach((t) => new Set(t).forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
    const tfs = tokens.map((t) => {
      const tf = new Map();
      t.forEach((w) => tf.set(w, (tf.get(w) || 0) + 1));
      return tf;
    });
    return function search(query) {
      const terms = Demo.tokenize(query);
      return tokens.map((t, i) => {
        let score = 0;
        for (const w of terms) {
          const f = tfs[i].get(w) || 0;
          if (!f) continue;
          const d = df.get(w) || 0;
          const idf = Math.log(1 + (n - d + 0.5) / (d + 0.5));
          score += (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * t.length) / avgLen));
        }
        return { index: i, score };
      }).sort((x, y) => y.score - x.score);
    };
  };

  // Theme toggle shared with the main site (same localStorage key).
  document.addEventListener("click", (event) => {
    if (!event.target.closest("[data-theme-toggle]")) return;
    const root = document.documentElement;
    const isDark = root.dataset.theme
      ? root.dataset.theme === "dark"
      : window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = isDark ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (e) { /* private mode */ }
    document.dispatchEvent(new CustomEvent("themechange"));
  });

  window.Demo = Demo;
})();
