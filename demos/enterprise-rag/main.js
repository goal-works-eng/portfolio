(function () {
  "use strict";
  const { $, el, callAI, setStatus, busy, bm25 } = window.Demo;

  /* ---------- fictional knowledge base ("Northwind Labs") ---------- */

  const DOCS = [
    { title: "Employee handbook: time off", group: "all", text: "Full-time employees get 15 paid vacation days in their first year, rising to 20 days after three years. Vacation requests go through the HR portal at least two weeks in advance. Unused days up to 5 carry over to the next year." },
    { title: "Employee handbook: remote work", group: "all", text: "Employees may work remotely up to three days a week with their manager's approval. Core collaboration hours are 10:00–15:00 Japan time. Company laptops must use the VPN when connecting from public networks." },
    { title: "Expense policy", group: "all", text: "Business travel must be booked through the travel desk. Meals are reimbursed up to ¥5,000 per day. Submit receipts within 30 days; claims over ¥50,000 need director approval." },
    { title: "Security: passwords and MFA", group: "all", text: "All accounts require multi-factor authentication. Passwords must be at least 14 characters and stored in the company password manager. Report suspected phishing to security@northwind.example." },
    { title: "Engineering: deployment process", group: "engineering", text: "Production deploys run through the CI pipeline after two approvals on the pull request. Deploys are frozen from Friday 16:00 to Monday 09:00. Rollbacks are done with the 'deploy rollback' command and announced in #incidents." },
    { title: "Engineering: on-call", group: "engineering", text: "On-call rotations are one week long. The primary on-call engineer must acknowledge pages within 15 minutes. On-call engineers receive a ¥20,000 weekly allowance plus time off in lieu for night pages." },
    { title: "Engineering: incident review", group: "engineering", text: "Every severity 1 or 2 incident gets a blameless review within five working days. The review covers timeline, impact, root cause and follow-up actions with owners." },
    { title: "HR: salary review cycle", group: "hr", text: "Salary reviews happen every April. Managers submit recommendations by 15 February, and HR calibrates across teams in March. Individual salary data is confidential to HR and the employee's management chain." },
    { title: "HR: parental leave", group: "hr", text: "Parents can take up to 12 months of parental leave. The company tops up the statutory benefit to 80% of salary for the first 6 months. Notify HR at least two months before the planned start date." },
    { title: "Finance: Q3 budget notes", group: "finance", text: "Q3 cloud spend came in 12% under budget after the storage migration. Hiring budget for Q4 is approved for six engineering roles and two sales roles." },
  ];
  const USERS = [
    { name: "Hana (Engineering)", groups: ["all", "engineering"] },
    { name: "Leo (HR)", groups: ["all", "hr"] },
    { name: "Mika (Finance)", groups: ["all", "finance"] },
    { name: "Guest contractor", groups: ["all"] },
  ];
  const EXAMPLES = [
    "How many vacation days do new employees get?",
    "When are deploys frozen?",
    "When do salary reviews happen?",
    "What's the meal allowance when travelling?",
  ];

  // Split each document into sentence-pair passages.
  const PASSAGES = [];
  DOCS.forEach((d, di) => {
    const sentences = d.text.match(/[^.]+\.(\s|$)/g) || [d.text];
    for (let i = 0; i < sentences.length; i += 2) {
      PASSAGES.push({ doc: di, title: d.title, group: d.group, text: sentences.slice(i, i + 2).join("").trim() });
    }
  });

  /* ---------- vector side: character-trigram vectors + cosine ---------- */

  function trigramVector(text) {
    const s = " " + text.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ") + " ";
    const v = new Map();
    for (let i = 0; i < s.length - 2; i++) {
      const g = s.slice(i, i + 3);
      v.set(g, (v.get(g) || 0) + 1);
    }
    let norm = 0;
    v.forEach((x) => { norm += x * x; });
    norm = Math.sqrt(norm) || 1;
    v.forEach((x, k) => v.set(k, x / norm));
    return v;
  }
  const cosine = (a, b) => { let s = 0; a.forEach((x, k) => { const y = b.get(k); if (y) s += x * y; }); return s; };
  const VECTORS = PASSAGES.map((p) => trigramVector(p.title + " " + p.text));

  /* ---------- UI ---------- */

  $("#user").append(...USERS.map((u, i) => el("option", { value: i, text: u.name })));
  const user = () => USERS[Number($("#user").value)];
  const showAccess = () => { $("#access").textContent = "Can read: " + user().groups.join(", "); };
  $("#user").addEventListener("change", () => { showAccess(); if ($("#q").value.trim()) $("#ask").click(); });
  showAccess();
  $("#examples").append(...EXAMPLES.map((q) => el("button", { class: "chip", type: "button", text: q, onclick: () => { $("#q").value = q; $("#ask").click(); } })));
  $("#q").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#ask").click(); });

  function retrieve(question) {
    const allowed = PASSAGES.map((p, i) => ({ ...p, i })).filter((p) => user().groups.includes(p.group));
    const blocked = PASSAGES.length - allowed.length;
    // Keyword ranking (BM25) over allowed passages only.
    const kw = bm25(allowed.map((p) => p.title + " " + p.text))(question);
    const kwRank = new Map(kw.filter((r) => r.score > 0).map((r, rank) => [allowed[r.index].i, { rank: rank + 1, score: r.score }]));
    // Vector ranking.
    const qv = trigramVector(question);
    const vec = allowed.map((p) => ({ i: p.i, score: cosine(qv, VECTORS[p.i]) })).sort((a, b) => b.score - a.score);
    const vecRank = new Map(vec.map((r, rank) => [r.i, { rank: rank + 1, score: r.score }]));
    // Reciprocal-rank fusion (k = 60).
    const fused = allowed.map((p) => {
      const a = kwRank.get(p.i), b = vecRank.get(p.i);
      return { p, kw: a, vec: b, rrf: (a ? 1 / (60 + a.rank) : 0) + (b ? 1 / (60 + b.rank) : 0) };
    }).sort((x, y) => y.rrf - x.rrf);
    return { top: fused.slice(0, 4), blocked };
  }

  function renderRanking(top, blocked) {
    $("#filter-note").textContent = blocked
      ? `${blocked} passages were excluded before searching because ${user().name} can't access them.`
      : "This user can access every document.";
    $("#ranking").replaceChildren(el("table", null,
      el("thead", null, el("tr", null, el("th", { text: "#" }), el("th", { text: "Passage" }), el("th", { class: "num", text: "BM25 rank" }), el("th", { class: "num", text: "Vector rank" }), el("th", { class: "num", text: "Fused" }))),
      el("tbody", null, top.map((r, i) => el("tr", null,
        el("td", { text: "[" + (i + 1) + "]" }),
        el("td", null, el("strong", { class: "small", text: r.p.title }), el("div", { class: "small muted", text: r.p.text })),
        el("td", { class: "num", text: r.kw ? r.kw.rank : "—" }),
        el("td", { class: "num", text: r.vec ? r.vec.rank : "—" }),
        el("td", { class: "num", text: (r.rrf * 1000).toFixed(1) })
      )))
    ));
  }

  // Wrap [n] citations in the answer as highlighted markers.
  function cited(text) {
    return text.split(/(\[\d+\])/).filter(Boolean).map((part) => /^\[\d+\]$/.test(part) ? el("span", { class: "badge info", text: part }) : part);
  }

  $("#ask").addEventListener("click", async (event) => {
    const question = $("#q").value.trim();
    const status = $("#status");
    if (!question) return setStatus(status, "Type a question first.", true);
    const { top, blocked } = retrieve(question);
    renderRanking(top, blocked);
    const button = event.currentTarget;
    busy(button, true, "Answering…");
    setStatus(status, "");
    try {
      const result = await callAI("rag-answer", { question, passages: top.map((r) => ({ title: r.p.title, text: r.p.text })) });
      $("#answer").replaceChildren(
        el("p", null, ...cited(result.answer)),
        result.answerable ? null : el("p", { class: "small muted", style: "margin-top:.5rem", text: "The accessible documents don't fully answer this question." }),
        el("p", { class: "small muted", style: "margin-top:.75rem", text: "Generated from passages " + (result.citations || []).map((n) => "[" + n + "]").join(" ") + " only." })
      );
    } catch (error) {
      // Offline: show the best passage as an extractive answer.
      const best = top[0];
      $("#answer").replaceChildren(
        el("p", { class: "small muted", text: "Offline mode (no AI summary). Best matching passage:" }),
        el("p", { style: "margin-top:.4rem" }, best ? best.p.text + " " : "No accessible passage matches.", best ? el("span", { class: "badge info", text: "[1]" }) : null)
      );
      setStatus(status, "AI unavailable (" + error.message + "), so showing the top retrieved passage instead.");
    } finally {
      busy(button, false);
    }
  });
})();
