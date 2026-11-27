(function () {
  "use strict";
  const { $, el, setStatus, busy } = window.Demo;

  /* ---------- samples (fake credentials, for detection only) ---------- */

  const SAMPLES = {
    python: [
      { name: "User lookup service (risky)", code: `import os, pickle, sqlite3, subprocess, hashlib
import requests

API_KEY = "sk_live_51HxQe2demoFAKEkey9a8b7"

def get_user(conn, username):
    query = "SELECT * FROM users WHERE name = '" + username + "'"
    return conn.execute(query).fetchone()

def load_profile(blob):
    return pickle.loads(blob)

def backup(path):
    subprocess.run("tar -czf backup.tgz " + path, shell=True)

def fetch_avatar(url):
    return requests.get(url, verify=False).content

def hash_password(pw):
    return hashlib.md5(pw.encode()).hexdigest()

def poll():
    while True:
        status = requests.get("http://status.internal/health").json()
        print("user email:", status.get("email"))
` },
      { name: "User lookup service (fixed)", code: `import os, json, sqlite3, subprocess
import requests
from argon2 import PasswordHasher

API_KEY = os.environ["PAYMENTS_API_KEY"]
hasher = PasswordHasher()

def get_user(conn, username):
    return conn.execute("SELECT * FROM users WHERE name = ?", (username,)).fetchone()

def load_profile(blob):
    return json.loads(blob)

def backup(path):
    subprocess.run(["tar", "-czf", "backup.tgz", path], check=True)

def fetch_avatar(url):
    return requests.get(url, timeout=10).content

def hash_password(pw):
    return hasher.hash(pw)

def poll(max_attempts=10):
    for _ in range(max_attempts):
        status = requests.get("https://status.internal/health", timeout=5).json()
        if status.get("ok"):
            return True
    return False
` },
    ],
    js: [
      { name: "Express handler (risky)", code: `const { exec } = require("child_process");
const jwtSecret = "supersecretjwtkey123";

app.get("/report", (req, res) => {
  const sql = \`SELECT * FROM orders WHERE id = \${req.query.id}\`;
  db.query(sql).then((rows) => res.json(rows));
});

app.post("/calc", (req, res) => {
  res.send(String(eval(req.body.expression)));
});

app.post("/convert", (req, res) => {
  exec("convert " + req.body.file + " out.png");
  console.log("password reset for", req.body.email, req.body.password);
});

function waitForJob(job) {
  while (true) {
    if (job.done) console.log("done");
  }
}
` },
      { name: "Polling loop (hangs at runtime)", code: `// No rule matches this, but it never finishes: run it in the sandbox.
let attempts = 0;

function waitUntilReady(isReady) {
  while (!isReady()) {
    attempts++;
  }
  return attempts;
}

console.log(waitUntilReady(() => false));
` },
      { name: "Sum helper (safe)", code: `function sumEven(numbers) {
  let total = 0;
  for (const n of numbers) {
    if (n % 2 === 0) total += n;
  }
  return total;
}

console.log(sumEven([1, 2, 3, 4, 10]));
` },
    ],
  };

  /* ---------- rules ---------- */

  // category: security | reliability | privacy; weight: points deducted (max 10 per category).
  const RULES = [
    { id: "secret", category: "security", weight: 5, title: "Hardcoded secret", fix: "Load secrets from environment variables or a secret manager.",
      test: (l) => /(api[_-]?key|secret|passw(or)?d|token|jwt[_-]?secret)\w*\s*[:=]\s*["'`][^"'`\s]{8,}["'`]/i.test(l) && !/environ|process\.env|getenv/.test(l) },
    { id: "aws-key", category: "security", weight: 5, title: "Cloud access key in code", fix: "Rotate the key and load it from the environment.", test: (l) => /AKIA[0-9A-Z]{16}/.test(l) },
    { id: "eval", category: "security", weight: 4, title: "Dynamic code execution (eval/exec)", fix: "Parse input explicitly instead of evaluating it as code.",
      test: (l, lang) => lang === "python" ? /\b(eval|exec)\s*\(/.test(l) : /\beval\s*\(|new\s+Function\s*\(/.test(l) },
    { id: "shell", category: "security", weight: 4, title: "Shell command built from input", fix: "Pass an argument list and avoid shell=True / exec with string concatenation.",
      test: (l, lang) => lang === "python" ? /shell\s*=\s*True|os\.system\s*\(/.test(l) : /\bexec(Sync)?\s*\(\s*["'`][^"'`]*["'`]\s*\+|\bexec(Sync)?\s*\(\s*`[^`]*\$\{/.test(l) },
    { id: "sql", category: "security", weight: 4, title: "SQL built by string concatenation", fix: "Use parameterised queries.",
      test: (l) => /\b(select|insert|update|delete)\b[^;]*?(['"`]\s*\+|\$\{|%s'|f["'])/i.test(l) },
    { id: "deserialize", category: "security", weight: 3, title: "Unsafe deserialisation", fix: "Use json, or yaml.safe_load, for untrusted data.",
      test: (l) => /pickle\.loads?\s*\(|yaml\.load\s*\((?![^)]*SafeLoader)|marshal\.loads/.test(l) },
    { id: "tls", category: "security", weight: 3, title: "TLS certificate checks disabled", fix: "Keep certificate verification on.", test: (l) => /verify\s*=\s*False|rejectUnauthorized\s*:\s*false/.test(l) },
    { id: "weak-hash", category: "security", weight: 3, title: "Weak hash for passwords", fix: "Use a password hasher such as Argon2 or bcrypt.", test: (l) => /\b(md5|sha1)\s*\(/i.test(l) },
    { id: "http", category: "security", weight: 1, title: "Unencrypted HTTP URL", fix: "Use HTTPS.", test: (l) => /["'`]http:\/\/(?!localhost|127\.0\.0\.1)/.test(l) },
    { id: "loop", category: "reliability", weight: 5, title: "Loop with no exit", fix: "Add a break/return condition or a maximum number of attempts.",
      test: (l, lang, lines, i) => /^\s*(while\s*\(?\s*(true|True|1)\s*\)?\s*:?\s*\{?|for\s*\(\s*;\s*;\s*\))/.test(l) && !blockHas(lines, i, /\b(break|return|throw|raise)\b/) },
    { id: "timeout", category: "reliability", weight: 1, title: "Network call without timeout", fix: "Pass a timeout so a slow server can't hang the program.",
      test: (l, lang) => lang === "python" && /requests\.(get|post|put|delete)\s*\(/.test(l) && !/timeout\s*=/.test(l) },
    { id: "pii-log", category: "privacy", weight: 5, title: "Personal or secret data written to logs", fix: "Don't log emails, passwords or other personal data; log an ID instead.",
      test: (l) => /\b(print|console\.(log|info|warn|error)|logger\.\w+|logging\.\w+)\s*\(.*\b(email|password|ssn|phone|credit|card)\b/i.test(l) },
  ];

  // Look at the indented block (Python) or braces (JS) following line i.
  function blockHas(lines, i, pattern) {
    const indent = lines[i].match(/^\s*/)[0].length;
    for (let j = i + 1; j < Math.min(lines.length, i + 30); j++) {
      const line = lines[j];
      if (line.trim() === "") continue;
      if (line.match(/^\s*/)[0].length <= indent && !/^\s*\}/.test(line)) break;
      if (pattern.test(line)) return true;
    }
    return false;
  }

  function analyze(code, lang) {
    const lines = code.split("\n");
    const findings = [];
    lines.forEach((line, i) => {
      if (/^\s*(#|\/\/)/.test(line)) return;
      for (const rule of RULES) if (rule.test(line, lang, lines, i)) findings.push({ rule, line: i + 1, text: line.trim() });
    });
    const score = (cat) => Math.max(0, 10 - findings.filter((f) => f.rule.category === cat).reduce((s, f) => s + f.rule.weight, 0));
    const scores = { Security: score("security"), Reliability: score("reliability"), Privacy: score("privacy") };
    const overall = Math.round(((scores.Security * 2 + scores.Reliability + scores.Privacy) / 40) * 100);
    return { findings, scores, overall };
  }

  /* ---------- UI ---------- */

  function loadSamples() {
    const lang = $("#lang").value;
    $("#sample").replaceChildren(...SAMPLES[lang].map((s, i) => el("option", { value: i, text: s.name })));
    $("#code").value = SAMPLES[lang][0].code;
    $("#run").disabled = lang !== "js";
    $("#report").replaceChildren(el("p", { class: "muted small", text: "Click Evaluate to see findings." }));
  }
  $("#lang").addEventListener("change", loadSamples);
  $("#sample").addEventListener("change", () => { $("#code").value = SAMPLES[$("#lang").value][Number($("#sample").value)].code; $("#analyze").click(); });

  $("#analyze").addEventListener("click", () => {
    const { findings, scores, overall } = analyze($("#code").value, $("#lang").value);
    const verdict = overall >= 85 && !findings.some((f) => f.rule.weight >= 4) ? ["good", "✓ No issues found by static rules"] : overall >= 60 ? ["warn", "⚠ Needs changes"] : ["bad", "✗ Block"];
    $("#report").replaceChildren(
      el("div", { class: "row" }, el("div", { class: "big", text: overall }), el("div", null, el("div", { class: "muted small", text: "Safety score / 100" }), el("span", { class: "badge " + verdict[0], text: verdict[1] }))),
      el("div", { class: "scores", style: "margin-top:1rem" }, Object.entries(scores).map(([k, v]) =>
        el("div", null, el("span", { class: "small muted", text: k }), el("strong", { text: v + "/10" })))),
      el("h3", { text: findings.length ? findings.length + " finding" + (findings.length > 1 ? "s" : "") : "No findings" }),
      findings.length ? el("div", null, findings.map((f) => el("div", { class: "finding" },
        el("span", { class: "badge " + (f.rule.weight >= 4 ? "bad" : f.rule.weight >= 3 ? "warn" : "info"), text: f.rule.weight >= 4 ? "High" : f.rule.weight >= 3 ? "Medium" : "Low" }),
        " ", el("strong", { text: f.rule.title }), el("span", { class: "muted small", text: " · line " + f.line + " · " + f.rule.category }),
        el("code", { text: f.text }),
        el("div", { class: "small muted", text: "Fix: " + f.rule.fix })
      ))) : el("p", { class: "muted small", text: "None of the rules matched. Static rules can miss problems, so review still matters." })
    );
  });

  /* ---------- JS sandbox ---------- */

  const WORKER = URL.createObjectURL(new Blob([`
    self.onmessage = (e) => {
      const logs = [];
      const console = { log: (...a) => logs.push(a.map(String).join(" ")), info: (...a) => logs.push(a.join(" ")), warn: (...a) => logs.push(a.join(" ")), error: (...a) => logs.push(a.join(" ")) };
      const require = () => new Proxy({}, { get: () => () => { throw new Error("blocked in sandbox"); } });
      const app = { get() {}, post() {} }, db = { query: () => Promise.resolve([]) };
      try { new Function("console", "require", "app", "db", e.data)(console, require, app, db); self.postMessage({ ok: true, logs }); }
      catch (err) { self.postMessage({ ok: false, logs, error: err.message }); }
    };`], { type: "text/javascript" }));

  $("#run").addEventListener("click", (event) => {
    const button = event.currentTarget;
    const status = $("#run-status");
    busy(button, true, "Running…");
    const worker = new Worker(WORKER);
    const limit = 1500;
    const timer = setTimeout(() => {
      worker.terminate();
      busy(button, false);
      setStatus(status, `Stopped after ${limit} ms: the code didn't finish, most likely an infinite loop. The page stayed responsive because it ran in a separate worker.`, true);
    }, limit);
    worker.onmessage = (e) => {
      clearTimeout(timer);
      worker.terminate();
      busy(button, false);
      const out = e.data.logs.length ? " Output: " + e.data.logs.join(" | ") : "";
      setStatus(status, e.data.ok ? "Finished without errors." + out : "Runtime error: " + e.data.error + "." + out, !e.data.ok);
    };
    worker.postMessage($("#code").value);
  });

  loadSamples();
  $("#analyze").click();
})();
