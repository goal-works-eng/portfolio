(function () {
  "use strict";
  const { $, el, callAI, setStatus, busy, bm25 } = window.Demo;

  /* ---------- sample data (fictional) ---------- */

  const SAMPLE_RESUME = `Alex Morgan — Backend Engineer
Summary: Backend engineer with 6 years of experience building APIs and data pipelines in Python and Go.

Experience
Senior Backend Engineer, Brightline Logistics (2022–present)
- Designed REST and gRPC services in Go handling 4,000 requests per second.
- Migrated batch jobs from cron to Airflow, cutting failed runs by 70%.
- Ran services on AWS (ECS, RDS PostgreSQL, S3) with Terraform.

Backend Engineer, Nimbus Health (2019–2022)
- Built Python/Django APIs for patient scheduling used by 120 clinics.
- Added Redis caching that reduced p95 latency from 900 ms to 180 ms.
- Wrote integration tests with pytest and set up GitHub Actions CI.

Skills: Python, Go, Django, PostgreSQL, Redis, Docker, AWS, Terraform, Airflow, GitHub Actions
Education: B.Sc. Computer Science, 2018`;

  const SAMPLE_JOB = `Senior Platform Engineer
We're looking for an engineer to own our internal platform.

Requirements
- 5+ years building backend services in Python or Go
- Strong experience with Kubernetes and container orchestration
- Infrastructure as code (Terraform)
- PostgreSQL and caching (Redis)
- CI/CD pipelines and observability (Prometheus, Grafana)
- Experience mentoring other engineers

Nice to have: Kafka, event-driven architecture, AWS certification`;

  const SAMPLE_QUESTIONS = [
    "What experience does the candidate have with Kubernetes?",
    "How did they improve performance?",
    "Which cloud services have they used?",
  ];

  const resume = $("#resume");
  const job = $("#job");

  $("#use-sample").addEventListener("click", () => { resume.value = SAMPLE_RESUME; job.value = SAMPLE_JOB; });
  $("#clear").addEventListener("click", () => { resume.value = ""; job.value = ""; $("#report").replaceChildren(el("p", { class: "muted small", text: "Run a score to see the report here." })); });
  resume.value = SAMPLE_RESUME;
  job.value = SAMPLE_JOB;

  /* ---------- scoring ---------- */

  const list = (items, cls) => items.length
    ? el("ul", { class: "list" }, items.map((t) => el("li", null, cls ? el("span", { class: "badge " + cls, text: cls === "good" ? "✓" : "✗" }) : null, " ", t)))
    : el("p", { class: "muted small", text: "None." });

  function renderReport(r, mode) {
    const score = Math.max(0, Math.min(100, Math.round(r.score)));
    const tone = score >= 75 ? "good" : score >= 50 ? "warn" : "bad";
    $("#report").replaceChildren(
      el("div", { class: "row" },
        el("div", { class: "big", text: score }),
        el("div", null, el("div", { class: "muted small", text: "Fit score / 100" }), el("span", { class: "badge " + tone, text: tone === "good" ? "Strong fit" : tone === "warn" ? "Partial fit" : "Weak fit" })),
        el("span", { class: "spacer" }),
        el("span", { class: "badge info", text: mode })
      ),
      el("div", { class: "meter", style: "margin-top:.75rem" }, el("span", { style: "width:" + score + "%" })),
      el("p", { style: "margin-top:.9rem", text: r.summary }),
      el("h3", { text: "Matches" }), list(r.matched, "good"),
      el("h3", { text: "Gaps" }), list(r.missing, "bad"),
      el("h3", { text: "Suggested edits" }), list(r.suggestions)
    );
  }

  // Offline fallback: compare the job's skill keywords with the résumé.
  const SKILLS = ["python", "go", "java", "javascript", "typescript", "react", "node.js", "django", "fastapi", "kubernetes", "docker", "terraform", "aws", "gcp", "azure", "postgresql", "mysql", "redis", "kafka", "airflow", "ci/cd", "github actions", "prometheus", "grafana", "graphql", "rest", "grpc", "microservices", "mentoring", "machine learning", "pytorch", "llm", "sql"];
  function offlineScore(resumeText, jobText) {
    const r = resumeText.toLowerCase();
    const j = jobText.toLowerCase();
    const wanted = SKILLS.filter((s) => j.includes(s));
    const matched = wanted.filter((s) => r.includes(s));
    const missing = wanted.filter((s) => !r.includes(s));
    const score = wanted.length ? (matched.length / wanted.length) * 100 : 50;
    return {
      score,
      summary: `Keyword check: the résumé mentions ${matched.length} of ${wanted.length} skills named in the job description.`,
      matched: matched.map((s) => "Mentions " + s),
      missing: missing.map((s) => "No mention of " + s),
      suggestions: missing.length
        ? ["If you have used " + missing.slice(0, 3).join(", ") + ", name it in a bullet with a concrete result.", "Move the most relevant experience to the top of each role."]
        : ["The keywords line up; focus on quantified results for the key requirements."],
    };
  }

  $("#score").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const status = $("#score-status");
    if (resume.value.trim().length < 40 || job.value.trim().length < 40) return setStatus(status, "Paste a résumé and a job description first.", true);
    busy(button, true, "Scoring…");
    setStatus(status, "");
    try {
      const result = await callAI("resume-score", { resume: resume.value, job: job.value });
      renderReport(result, "AI analysis");
    } catch (error) {
      renderReport(offlineScore(resume.value, job.value), "Offline keyword mode");
      setStatus(status, "AI unavailable (" + error.message + ") — showing the offline keyword analysis instead.");
    } finally {
      busy(button, false);
    }
  });

  /* ---------- Q&A over the résumé ---------- */

  function passages(text) {
    // One passage per non-empty line group, keeping bullets with their role heading.
    const lines = text.split(/\n/).map((l) => l.trim()).filter(Boolean);
    const out = [];
    let heading = "";
    for (const line of lines) {
      if (!/^[-•*]/.test(line) && line.length < 90 && !/[.:]$/.test(line)) heading = line;
      out.push({ title: heading, text: line.replace(/^[-•*]\s*/, "") });
    }
    return out;
  }

  $("#question-chips").append(...SAMPLE_QUESTIONS.map((q) =>
    el("button", { class: "chip", type: "button", text: q, onclick: () => { $("#question").value = q; $("#ask").click(); } })
  ));
  $("#question").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#ask").click(); });

  $("#ask").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    const status = $("#ask-status");
    const question = $("#question").value.trim();
    if (!question) return setStatus(status, "Type a question first.", true);
    const docs = passages(resume.value);
    if (!docs.length) return setStatus(status, "Paste a résumé first.", true);

    const ranked = bm25(docs.map((d) => d.title + " " + d.text))(question).filter((r) => r.score > 0).slice(0, 4);
    const top = ranked.map((r) => docs[r.index]);
    busy(button, true, "Thinking…");
    setStatus(status, "");
    const sources = el("ol", { class: "list small muted", style: "margin-top:.5rem" }, top.map((p) => el("li", { text: p.text })));
    try {
      if (!top.length) throw Object.assign(new Error("no match"), { noMatch: true });
      const result = await callAI("rag-answer", { question, passages: top });
      $("#answer").replaceChildren(
        el("p", { style: "margin-top:.5rem", text: result.answer }),
        el("h3", { text: "Retrieved passages" }), sources
      );
    } catch (error) {
      $("#answer").replaceChildren(
        el("p", { class: "muted", style: "margin-top:.5rem", text: top.length ? "Most relevant lines (offline mode, no AI summary):" : "Nothing in the résumé matches that question." }),
        top.length ? sources : null
      );
      if (!error.noMatch) setStatus(status, "AI unavailable (" + error.message + ") — showing the retrieved lines instead.");
    } finally {
      busy(button, false);
    }
  });
})();
