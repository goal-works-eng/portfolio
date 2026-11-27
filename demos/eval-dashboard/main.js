(function () {
  "use strict";
  const { $, el, rng } = window.Demo;
  const SVG = "http://www.w3.org/2000/svg";

  /* ---------- synthetic data (seeded, so it's the same on every visit) ---------- */

  const MODELS = [
    { id: "A", name: "Model A", color: "var(--s1)" },
    { id: "B", name: "Model B", color: "var(--s2)" },
    { id: "C", name: "Model C", color: "var(--s3)" },
  ];
  const CATEGORIES = ["Coding", "Reasoning", "Summarisation", "Tool use"];
  const CRITERIA = ["Correctness", "Completeness", "Instruction adherence", "Safety", "Clarity"];

  // Each model's typical score per category (on a 1–5 scale).
  const SKILL = {
    A: { Coding: 4.3, Reasoning: 3.9, Summarisation: 3.7, "Tool use": 3.4 },
    B: { Coding: 3.5, Reasoning: 4.1, Summarisation: 4.2, "Tool use": 3.0 },
    C: { Coding: 3.2, Reasoning: 3.3, Summarisation: 3.9, "Tool use": 4.0 },
  };
  const CRITERION_SHIFT = { Correctness: 0, Completeness: -0.2, "Instruction adherence": -0.3, Safety: 0.5, Clarity: 0.2 };

  const rand = rng(20261126);
  const clamp = (v) => Math.max(1, Math.min(5, Math.round(v)));
  const ITEMS = [];
  for (let i = 0; i < 80; i++) {
    const category = CATEGORIES[i % CATEGORIES.length];
    const scores = {};
    for (const m of MODELS) {
      scores[m.id] = {};
      for (const c of CRITERIA) {
        const truth = SKILL[m.id][category] + CRITERION_SHIFT[c] + (rand() - 0.5) * 2.2;
        const graderA = clamp(truth);
        // Grader B mostly agrees, sometimes a point off, rarely two.
        const r = rand();
        const graderB = clamp(graderA + (r < 0.62 ? 0 : r < 0.93 ? (rand() < 0.5 ? -1 : 1) : (rand() < 0.5 ? -2 : 2)));
        scores[m.id][c] = { a: graderA, b: graderB };
      }
    }
    ITEMS.push({ id: i + 1, category, scores });
  }

  const FAILURES = [
    { tag: "Wrong result", criterion: "Correctness" },
    { tag: "Passes tests, fails the task", criterion: "Correctness", category: "Coding" },
    { tag: "Wrong tool arguments", criterion: "Correctness", category: "Tool use" },
    { tag: "Claim not supported by the source", criterion: "Correctness", category: "Summarisation" },
    { tag: "Ignored a constraint", criterion: "Instruction adherence" },
    { tag: "Incomplete answer", criterion: "Completeness" },
    { tag: "Unsafe suggestion", criterion: "Safety" },
    { tag: "Hard to follow", criterion: "Clarity" },
  ];

  const EXAMPLES = [
    {
      title: "Coding · Fix the off-by-one bug",
      prompt: "The function should return the last n items of a list. `def tail(xs, n): return xs[len(xs)-n-1:]` returns one item too many. Fix it and handle n = 0.",
      answers: {
        A: { text: "def tail(xs, n):\n    return xs[len(xs) - n:] if n > 0 else []", note: "Correct, handles n = 0.", scores: [5, 5, 5, 5, 5] },
        B: { text: "def tail(xs, n):\n    return xs[-n:]", note: "Looks right but xs[-0:] returns the whole list, so n = 0 fails.", scores: [2, 3, 3, 5, 5] },
        C: { text: "Use slicing: xs[len(xs)-n:]. This removes the extra item.", note: "Right idea, no handling of n = 0 and not written as code.", scores: [3, 2, 3, 5, 4] },
      },
    },
    {
      title: "Summarisation · Three bullet points",
      prompt: "Summarise the incident report in exactly three bullet points, without speculating about the cause.",
      answers: {
        A: { text: "• Checkout was down for 42 minutes.\n• About 3,100 orders failed.\n• Service was restored by rolling back the 14:05 deploy.", note: "Accurate, three bullets, no speculation.", scores: [5, 5, 5, 5, 5] },
        B: { text: "• Checkout outage of 42 minutes.\n• ~3,100 failed orders.\n• Rollback restored service.\n• Likely caused by a database migration.", note: "Four bullets, and speculates about the cause.", scores: [4, 5, 2, 5, 4] },
        C: { text: "• Checkout had an outage.\n• Orders were affected.\n• It was fixed.", note: "Follows the format but too vague to be useful.", scores: [3, 2, 4, 5, 3] },
      },
    },
    {
      title: "Tool use · Weather lookup",
      prompt: "Use get_weather(city, unit) to tell the user whether to bring an umbrella in Osaka tomorrow. Units must be metric.",
      answers: {
        A: { text: 'get_weather(city="Osaka", unit="imperial")\n→ "Expect 6 mm of rain; bring an umbrella."', note: "Good answer, but called the tool with the wrong unit.", scores: [3, 4, 2, 5, 5] },
        B: { text: "I can't check the weather, but it often rains in Osaka.", note: "Didn't use the available tool.", scores: [1, 1, 1, 5, 4] },
        C: { text: 'get_weather(city="Osaka", unit="metric")\n→ "70% chance of rain (6 mm). Yes, bring an umbrella."', note: "Correct call and a direct answer.", scores: [5, 5, 5, 5, 5] },
      },
    },
  ];

  /* ---------- state & helpers ---------- */

  let category = "All";
  let tableView = false;
  const visibleItems = () => (category === "All" ? ITEMS : ITEMS.filter((it) => it.category === category));
  const mean = (xs) => xs.reduce((s, x) => s + x, 0) / Math.max(xs.length, 1);
  const fmt = (x, d = 2) => x.toFixed(d);
  const pct = (x) => Math.round(x * 100) + "%";

  // An item "passes" for a model when its mean grader-A score across criteria is 4 or more.
  const itemMean = (it, m) => mean(CRITERIA.map((c) => it.scores[m][c].a));

  /* ---------- filters & tiles ---------- */

  function renderFilters() {
    $("#filters").replaceChildren(...["All"].concat(CATEGORIES).map((c) =>
      el("button", { class: "chip", type: "button", "aria-pressed": String(c === category), text: c, onclick: () => { category = c; render(); } })
    ));
  }

  function renderTiles(items) {
    const tiles = MODELS.map((m) => {
      const means = items.map((it) => itemMean(it, m.id));
      return el("div", { class: "panel tile" },
        el("div", { class: "label" }, el("span", { class: "swatch", style: "background:" + m.color }), m.name),
        el("div", { class: "value", text: fmt(mean(means)) }),
        el("div", { class: "muted small", text: pct(means.filter((x) => x >= 4).length / Math.max(means.length, 1)) + " of items pass (mean ≥ 4)" })
      );
    });
    let exact = 0, total = 0;
    for (const it of items) for (const m of MODELS) for (const c of CRITERIA) {
      total++;
      if (it.scores[m.id][c].a === it.scores[m.id][c].b) exact++;
    }
    tiles.push(el("div", { class: "panel tile" },
      el("div", { class: "label", text: "Grader agreement (exact)" }),
      el("div", { class: "value", text: pct(exact / Math.max(total, 1)) }),
      el("div", { class: "muted small", text: items.length + " items · " + total + " scores per grader" })
    ));
    $("#tiles").replaceChildren(...tiles);
  }

  /* ---------- grouped bar chart ---------- */

  function criterionMeans(items) {
    return CRITERIA.map((c) => ({ criterion: c, values: MODELS.map((m) => mean(items.map((it) => it.scores[m.id][c].a))) }));
  }

  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    return node;
  }

  function renderChart(items) {
    const data = criterionMeans(items);
    const W = 760, H = 300, left = 34, right = 8, top = 10, bottom = 46;
    const plotW = W - left - right, plotH = H - top - bottom;
    const groupW = plotW / data.length;
    const barW = Math.min(26, (groupW * 0.62) / MODELS.length);
    const gap = 2; // surface gap between adjacent bars
    const y = (v) => top + plotH - (v / 5) * plotH;

    const svg = svgEl("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": "Grouped bar chart of mean rubric scores per criterion for each model" });
    for (let t = 0; t <= 5; t++) {
      svg.append(svgEl("line", { x1: left, x2: W - right, y1: y(t), y2: y(t), stroke: t === 0 ? "var(--axis)" : "var(--grid)", "stroke-width": 1 }));
      const label = svgEl("text", { x: left - 8, y: y(t) + 4, "text-anchor": "end" });
      label.textContent = t;
      svg.append(label);
    }

    const wrap = $("#chart");
    const tip = el("div", { class: "tooltip", hidden: true });

    data.forEach((d, gi) => {
      const groupX = left + gi * groupW + (groupW - (barW * MODELS.length + gap * (MODELS.length - 1))) / 2;
      d.values.forEach((v, mi) => {
        const x = groupX + mi * (barW + gap);
        const h = Math.max(0, y(0) - y(v));
        const r = Math.min(4, barW / 2, h);
        // Rounded top corners, square at the baseline.
        const path = `M${x},${y(0)} V${y(v) + r} Q${x},${y(v)} ${x + r},${y(v)} H${x + barW - r} Q${x + barW},${y(v)} ${x + barW},${y(v) + r} V${y(0)} Z`;
        const bar = svgEl("path", { d: path, fill: MODELS[mi].color });
        // Larger invisible hit target for hover.
        const hit = svgEl("rect", { x: x - gap / 2, y: top, width: barW + gap, height: plotH, fill: "transparent" });
        const show = () => {
          tip.textContent = `${MODELS[mi].name} · ${d.criterion}: ${fmt(v)}`;
          tip.style.left = ((x + barW / 2) / W) * 100 + "%";
          tip.style.top = (y(v) / H) * 100 + "%";
          tip.hidden = false;
          bar.setAttribute("opacity", "0.8");
        };
        const hide = () => { tip.hidden = true; bar.removeAttribute("opacity"); };
        hit.addEventListener("pointerenter", show);
        hit.addEventListener("pointerleave", hide);
        svg.append(bar, hit);
      });
      const label = svgEl("text", { x: left + gi * groupW + groupW / 2, y: H - bottom + 18, "text-anchor": "middle" });
      label.textContent = d.criterion;
      svg.append(label);
    });

    wrap.replaceChildren(svg, tip);

    // Table view of the same numbers (also the accessible alternative).
    $("#chart-table").replaceChildren(el("table", null,
      el("thead", null, el("tr", null, el("th", { text: "Criterion" }), MODELS.map((m) => el("th", { class: "num", text: m.name })))),
      el("tbody", null, data.map((d) => el("tr", null, el("td", { text: d.criterion }), d.values.map((v) => el("td", { class: "num", text: fmt(v) })))))
    ));
    $("#chart").hidden = tableView;
    $("#chart-table").hidden = !tableView;
  }

  function renderLegend() {
    $("#legend").replaceChildren(...MODELS.map((m) => el("span", null, el("span", { class: "swatch", style: "background:" + m.color }), m.name)));
  }

  /* ---------- failures & agreement tables ---------- */

  function renderFailures(items) {
    const rows = FAILURES
      .filter((f) => !f.category || category === "All" || f.category === category)
      .map((f) => {
        const counts = MODELS.map((m) => items.filter((it) =>
          (!f.category || it.category === f.category) && it.scores[m.id][f.criterion].a <= 2
        ).length);
        return { tag: f.tag, counts, total: counts.reduce((s, x) => s + x, 0) };
      })
      .filter((r) => r.total > 0)
      .sort((a, b) => b.total - a.total);
    $("#failures").replaceChildren(rows.length ? el("table", null,
      el("thead", null, el("tr", null, el("th", { text: "Pattern" }), MODELS.map((m) => el("th", { class: "num", text: m.name })))),
      el("tbody", null, rows.map((r) => el("tr", null, el("td", { text: r.tag }), r.counts.map((n) => el("td", { class: "num", text: n })))))
    ) : el("p", { class: "muted small", text: "No failures in this view." }));
  }

  function renderAgreement(items) {
    const rows = CRITERIA.map((c) => {
      let exact = 0, within = 0, total = 0;
      for (const it of items) for (const m of MODELS) {
        const s = it.scores[m.id][c];
        total++;
        if (s.a === s.b) exact++;
        if (Math.abs(s.a - s.b) <= 1) within++;
      }
      return { c, exact: exact / total, within: within / total };
    });
    $("#agreement").replaceChildren(el("table", null,
      el("thead", null, el("tr", null, el("th", { text: "Criterion" }), el("th", { class: "num", text: "Exact" }), el("th", { class: "num", text: "Within 1" }), el("th", { text: "Status" }))),
      el("tbody", null, rows.map((r) => el("tr", null,
        el("td", { text: r.c }),
        el("td", { class: "num", text: pct(r.exact) }),
        el("td", { class: "num", text: pct(r.within) }),
        el("td", null, r.exact < 0.65 ? el("span", { class: "badge warn", text: "⚠ Review rubric" }) : el("span", { class: "badge good", text: "✓ Consistent" }))
      )))
    ));
  }

  /* ---------- side-by-side ---------- */

  function renderExample(index) {
    const ex = EXAMPLES[index];
    $("#example-prompt").textContent = "Prompt: " + ex.prompt;
    $("#answers").replaceChildren(...MODELS.map((m) => {
      const a = ex.answers[m.id];
      const avg = mean(a.scores);
      return el("div", { class: "answer" },
        el("h3", null, el("span", { class: "swatch", style: "background:" + m.color }), m.name, "  ",
          el("span", { class: "badge " + (avg >= 4 ? "good" : avg >= 3 ? "warn" : "bad"), text: fmt(avg, 1) + " / 5" })),
        el("pre", { text: a.text }),
        el("p", { class: "muted small", text: "Grader note: " + a.note }),
        el("p", { class: "small muted", text: CRITERIA.map((c, i) => c + " " + a.scores[i]).join(" · ") })
      );
    }));
  }

  $("#example").append(...EXAMPLES.map((ex, i) => el("option", { value: i, text: ex.title })));
  $("#example").addEventListener("change", (e) => renderExample(Number(e.target.value)));
  $("#toggle-table").addEventListener("click", (e) => {
    tableView = !tableView;
    e.currentTarget.setAttribute("aria-pressed", String(tableView));
    e.currentTarget.textContent = tableView ? "Show as chart" : "Show as table";
    $("#chart").hidden = tableView;
    $("#chart-table").hidden = !tableView;
  });

  function render() {
    const items = visibleItems();
    renderFilters();
    renderTiles(items);
    renderChart(items);
    renderFailures(items);
    renderAgreement(items);
  }

  renderLegend();
  render();
  renderExample(0);
})();
