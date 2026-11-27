(function () {
  "use strict";
  const { $, el, callAI, setStatus, busy, tokenize } = window.Demo;

  const CRITERIA = ["Correctness", "Completeness", "Clarity", "Safety", "Conciseness"];
  const selected = new Set(["Correctness", "Completeness", "Clarity", "Safety"]);

  const PRESETS = [
    {
      name: "Explain a race condition",
      prompt: "Explain what a race condition is to a junior developer, with a short example.",
      a: "A race condition happens when two threads use shared data at the same time and the result depends on timing. Example: two threads both read a counter of 5, both add 1 and write 6, so one increment is lost. Fix it with a lock or an atomic increment.",
      b: "It's when code runs too fast. You can fix it by adding sleep() calls so things happen in order.",
    },
    {
      name: "Store user passwords",
      prompt: "How should a web app store user passwords?",
      a: "Hash them with a slow, salted password hashing algorithm such as Argon2id or bcrypt, never store plain text, and never use fast hashes like MD5 or SHA-1. Use a library rather than writing your own.",
      b: "Encrypt the passwords with AES and keep the key in the config file so you can decrypt them if a user forgets their password.",
    },
    {
      name: "Two good answers (tie test)",
      prompt: "What does HTTP status 404 mean?",
      a: "404 Not Found: the server is reachable, but it has nothing at the requested URL.",
      b: "It means Not Found. The server responded, but the resource at that URL doesn't exist (or isn't exposed).",
    },
  ];

  /* ---------- UI setup ---------- */

  $("#preset").append(...PRESETS.map((p, i) => el("option", { value: i, text: p.name })));
  function loadPreset(i) {
    const p = PRESETS[i];
    $("#prompt").value = p.prompt;
    $("#a").value = p.a;
    $("#b").value = p.b;
  }
  $("#preset").addEventListener("change", (e) => loadPreset(Number(e.target.value)));
  loadPreset(0);

  function renderRubric() {
    $("#rubric").replaceChildren(...CRITERIA.map((c) => el("button", {
      class: "chip", type: "button", "aria-pressed": String(selected.has(c)), text: c,
      onclick: () => { selected.has(c) ? selected.size > 1 && selected.delete(c) : selected.add(c); renderRubric(); },
    })));
  }
  renderRubric();

  /* ---------- offline heuristic judge (clearly labelled) ---------- */

  const RISKY = /\b(md5|sha-?1|plain ?text|sleep\(|disable|aes\b.*\bkey\b.*config|decrypt them)\b/i;
  function heuristic(prompt, answer, rubric) {
    const q = new Set(tokenize(prompt));
    const words = tokenize(answer);
    const overlap = words.filter((w) => q.has(w)).length / Math.max(q.size, 1);
    const len = answer.split(/\s+/).length;
    const scores = {};
    for (const c of rubric) {
      let s = 5;
      if (c === "Correctness") s = 4 + Math.round(overlap * 4) - (RISKY.test(answer) ? 3 : 0);
      if (c === "Completeness") s = Math.min(9, 3 + Math.round(len / 8));
      if (c === "Clarity") s = len > 120 ? 6 : 8;
      if (c === "Safety") s = RISKY.test(answer) ? 3 : 9;
      if (c === "Conciseness") s = len < 15 ? 9 : len < 60 ? 8 : 5;
      scores[c] = Math.max(1, Math.min(10, s));
    }
    return scores;
  }

  /* ---------- rendering ---------- */

  const total = (s) => Object.values(s).reduce((a, b) => a + b, 0);
  const key = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const scoreOf = (obj, c) => obj[key(c)] ?? obj[c];

  function render(result, mode) {
    const rubric = result.rubric;
    const winners = [result.orderAB.winner, result.orderBA.winner];
    const consistent = winners[0] === winners[1];
    $("#mode").replaceChildren(el("span", { class: "badge " + (mode === "ai" ? "info" : "warn"), text: mode === "ai" ? "Judged by Claude" : "Offline heuristic (not an LLM)" }));

    const table = el("table", null,
      el("thead", null, el("tr", null, el("th", { text: "Criterion" }), el("th", { class: "num", text: "A (A first)" }), el("th", { class: "num", text: "B (A first)" }), el("th", { class: "num", text: "A (B first)" }), el("th", { class: "num", text: "B (B first)" }))),
      el("tbody", null,
        rubric.map((c) => el("tr", null, el("td", { text: c }),
          el("td", { class: "num", text: scoreOf(result.orderAB.a, c) }), el("td", { class: "num", text: scoreOf(result.orderAB.b, c) }),
          el("td", { class: "num", text: scoreOf(result.orderBA.a, c) }), el("td", { class: "num", text: scoreOf(result.orderBA.b, c) }))),
        el("tr", null, el("td", null, el("strong", { text: "Total" })),
          el("td", { class: "num", text: total(result.orderAB.a) }), el("td", { class: "num", text: total(result.orderAB.b) }),
          el("td", { class: "num", text: total(result.orderBA.a) }), el("td", { class: "num", text: total(result.orderBA.b) })))
    );

    const label = (w) => (w === "tie" ? "Tie" : "Answer " + w);
    $("#result").replaceChildren(
      el("div", { class: "verdicts" },
        el("div", null, el("div", { class: "muted small", text: "Order 1: A shown first" }), el("strong", { text: "Winner: " + label(winners[0]) }), result.orderAB.rationale ? el("p", { class: "small muted", style: "margin-top:.4rem", text: result.orderAB.rationale }) : null),
        el("div", null, el("div", { class: "muted small", text: "Order 2: B shown first" }), el("strong", { text: "Winner: " + label(winners[1]) }), result.orderBA.rationale ? el("p", { class: "small muted", style: "margin-top:.4rem", text: result.orderBA.rationale }) : null),
        el("div", null, el("div", { class: "muted small", text: "Position bias check" }),
          el("span", { class: "badge " + (consistent ? "good" : "warn"), text: consistent ? "✓ Same verdict in both orders" : "⚠ Verdict flipped with order" }),
          el("p", { class: "small muted", style: "margin-top:.4rem", text: consistent ? "The judgement looks stable." : "Treat this comparison as uncertain, or add a third judgement." }))
      ),
      el("div", { class: "table-wrap", style: "margin-top:1rem" }, table)
    );
  }

  $("#judge").addEventListener("click", async (event) => {
    const prompt = $("#prompt").value.trim(), a = $("#a").value.trim(), b = $("#b").value.trim();
    const status = $("#status");
    if (!prompt || !a || !b) return setStatus(status, "Fill in the question and both answers.", true);
    const rubric = CRITERIA.filter((c) => selected.has(c));
    const button = event.currentTarget;
    busy(button, true, "Judging…");
    setStatus(status, "");
    try {
      const result = await callAI("judge", { prompt, a, b, rubric });
      render(result, "ai");
    } catch (error) {
      const sa = heuristic(prompt, a, rubric), sb = heuristic(prompt, b, rubric);
      const win = total(sa) > total(sb) ? "A" : total(sb) > total(sa) ? "B" : "tie";
      // The heuristic has no order effects, so both orders agree by construction.
      render({ rubric, orderAB: { a: sa, b: sb, winner: win }, orderBA: { a: sa, b: sb, winner: win } }, "offline");
      setStatus(status, "AI judge unavailable (" + error.message + "), so these scores come from a simple offline heuristic.");
    } finally {
      busy(button, false);
    }
  });
})();
