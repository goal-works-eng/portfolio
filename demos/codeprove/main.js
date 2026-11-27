(function () {
  "use strict";
  const { $, el, setStatus, busy } = window.Demo;

  const EXERCISES = [
    {
      id: "palindrome", title: "Palindrome check", topic: "Strings",
      prompt: "Write isPalindrome(s) that returns true when s reads the same backwards, ignoring case, spaces and punctuation.",
      fn: "isPalindrome",
      starter: "function isPalindrome(s) {\n  // your code here\n}\n",
      tests: [
        [["racecar"], true], [["Hello"], false], [["A man, a plan, a canal: Panama"], true], [[""], true], [["No lemon, no melon"], true],
      ],
    },
    {
      id: "chunk", title: "Chunk an array", topic: "Arrays",
      prompt: "Write chunk(arr, size) that splits arr into groups of length size. The last group may be shorter.",
      fn: "chunk",
      starter: "function chunk(arr, size) {\n  // your code here\n}\n",
      tests: [
        [[[1, 2, 3, 4, 5], 2], [[1, 2], [3, 4], [5]]], [[[1, 2, 3], 3], [[1, 2, 3]]], [[[], 4], []], [[["a", "b", "c", "d"], 1], [["a"], ["b"], ["c"], ["d"]]],
      ],
    },
    {
      id: "vowels", title: "Count vowels", topic: "Strings",
      prompt: "Write countVowels(s) that returns how many vowels (a, e, i, o, u, either case) are in s.",
      fn: "countVowels",
      starter: "function countVowels(s) {\n  // your code here\n}\n",
      tests: [[["hello"], 2], [["SKY"], 0], [["AEIOU aeiou"], 10], [[""], 0]],
    },
    {
      id: "flatten", title: "Flatten nested arrays", topic: "Recursion",
      prompt: "Write flatten(arr) that returns a new array with every nested array flattened to one level, without using Array.prototype.flat.",
      fn: "flatten",
      starter: "function flatten(arr) {\n  // your code here\n}\n",
      tests: [[[[1, [2, [3, [4]]]]], [1, 2, 3, 4]], [[[[], [[]]]], []], [[[1, 2, 3]], [1, 2, 3]], [[["a", ["b"], [["c"]]]], ["a", "b", "c"]]],
    },
  ];

  /* ---------- progress (localStorage) ---------- */

  const KEY = "codeprove-demo-progress";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  let progress = load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(progress)); } catch (e) { /* private mode */ } };
  const drafts = {};
  let current = EXERCISES[0];

  function renderSidebar() {
    $("#exercises").replaceChildren(...EXERCISES.map((ex) => {
      const p = progress[ex.id] || {};
      return el("button", { type: "button", "aria-current": String(ex === current), onclick: () => open(ex) },
        el("span", { class: "badge " + (p.solved ? "good" : p.attempts ? "warn" : "info"), text: p.solved ? "✓" : p.attempts ? "…" : "○" }),
        el("span", null, ex.title, el("div", { class: "small muted", text: ex.topic })));
    }));
    const solved = EXERCISES.filter((ex) => (progress[ex.id] || {}).solved).length;
    const attempts = EXERCISES.reduce((s, ex) => s + ((progress[ex.id] || {}).attempts || 0), 0);
    const passes = EXERCISES.reduce((s, ex) => s + ((progress[ex.id] || {}).passes || 0), 0);
    const passRate = attempts ? Math.round((passes / attempts) * 100) + "%" : "—";
    $("#kpis").replaceChildren(
      el("div", null, el("strong", { text: solved + "/" + EXERCISES.length }), el("span", { class: "small muted", text: "solved" })),
      el("div", null, el("strong", { text: attempts }), el("span", { class: "small muted", text: "submissions" })),
      el("div", null, el("strong", { text: passRate }), el("span", { class: "small muted", text: "passing submissions" }))
    );
    $("#progress-bar").style.width = (solved / EXERCISES.length) * 100 + "%";
  }

  function open(ex) {
    drafts[current.id] = $("#code").value;
    current = ex;
    $("#title").textContent = ex.title;
    $("#prompt").textContent = ex.prompt;
    $("#code").value = drafts[ex.id] || (progress[ex.id] && progress[ex.id].code) || ex.starter;
    $("#tests").replaceChildren();
    setStatus($("#run-status"), "");
    const p = progress[ex.id] || {};
    $("#attempts").textContent = p.attempts ? p.attempts + " submission" + (p.attempts > 1 ? "s" : "") : "";
    renderSidebar();
  }

  /* ---------- sandboxed test runner ---------- */

  // The worker evaluates the submission and runs the tests, isolated from the page.
  const WORKER_SOURCE = `
    self.onmessage = (e) => {
      const { code, fn, tests } = e.data;
      const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      let target;
      try {
        target = new Function(code + "\\n;return typeof " + fn + " === 'function' ? " + fn + " : undefined;")();
      } catch (err) {
        self.postMessage({ error: "Syntax error: " + err.message });
        return;
      }
      if (!target) { self.postMessage({ error: "Define a function named " + fn + "." }); return; }
      const results = tests.map(([args, expected]) => {
        try {
          const actual = target(...JSON.parse(JSON.stringify(args)));
          return { pass: eq(actual, expected), actual: actual === undefined ? "undefined" : JSON.stringify(actual) };
        } catch (err) {
          return { pass: false, actual: "threw " + err.message };
        }
      });
      self.postMessage({ results });
    };`;
  const workerUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: "text/javascript" }));
  const TIME_LIMIT_MS = 1500;

  function runInSandbox(code, ex) {
    return new Promise((resolve) => {
      const worker = new Worker(workerUrl);
      const timer = setTimeout(() => {
        worker.terminate(); // stops infinite loops
        resolve({ error: "Time limit exceeded (" + TIME_LIMIT_MS + " ms). Is there an infinite loop?" });
      }, TIME_LIMIT_MS);
      worker.onmessage = (e) => { clearTimeout(timer); worker.terminate(); resolve(e.data); };
      worker.onerror = (e) => { clearTimeout(timer); worker.terminate(); resolve({ error: e.message || "Runtime error" }); };
      worker.postMessage({ code, fn: ex.fn, tests: ex.tests });
    });
  }

  const show = (v) => JSON.stringify(v);

  $("#submit").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const ex = current;
    busy(button, true, "Running…");
    const started = performance.now();
    const outcome = await runInSandbox($("#code").value, ex);
    const ms = Math.round(performance.now() - started);
    busy(button, false);

    const p = progress[ex.id] || { attempts: 0 };
    p.attempts += 1;
    p.code = $("#code").value;
    if (outcome.error) {
      setStatus($("#run-status"), outcome.error, true);
      $("#tests").replaceChildren();
    } else {
      const passed = outcome.results.filter((r) => r.pass).length;
      const all = passed === ex.tests.length;
      if (all) { p.solved = true; p.passes = (p.passes || 0) + 1; }
      setStatus($("#run-status"), `${passed} of ${ex.tests.length} tests passed in ${ms} ms.` + (all ? " Solved! 🎉" : ""), !all);
      $("#tests").replaceChildren(...outcome.results.map((r, i) => {
        const [args, expected] = ex.tests[i];
        return el("li", null,
          el("span", { class: "badge " + (r.pass ? "good" : "bad"), text: r.pass ? "✓ pass" : "✗ fail" }), " ",
          el("code", { text: `${ex.fn}(${args.map(show).join(", ")})` }),
          r.pass ? null : el("span", { class: "muted small", text: ` expected ${show(expected)}, got ${r.actual}` }));
      }));
    }
    progress[ex.id] = p;
    save();
    $("#attempts").textContent = p.attempts + " submission" + (p.attempts > 1 ? "s" : "");
    renderSidebar();
  });

  $("#loop").addEventListener("click", () => {
    $("#code").value = `function ${current.fn}() {\n  while (true) {} // never returns\n}\n`;
    setStatus($("#run-status"), "Loaded an infinite loop. Submit it: the sandbox stops it after " + TIME_LIMIT_MS + " ms and the page stays responsive.");
  });

  $("#reset").addEventListener("click", () => {
    progress = {};
    save();
    for (const k of Object.keys(drafts)) delete drafts[k];
    open(current);
    $("#code").value = current.starter;
  });

  // Tab key inserts two spaces in the editor.
  $("#code").addEventListener("keydown", (e) => {
    if (e.key !== "Tab" || e.shiftKey) return;
    e.preventDefault();
    const t = e.target, s = t.selectionStart;
    t.setRangeText("  ", s, t.selectionEnd, "end");
  });

  // Stack the two columns on narrow screens.
  const mq = window.matchMedia("(max-width: 760px)");
  const layout = () => { $("#layout").style.gridTemplateColumns = mq.matches ? "1fr" : "minmax(0,15rem) minmax(0,1fr)"; };
  mq.addEventListener("change", layout);
  layout();

  open(current);
})();
