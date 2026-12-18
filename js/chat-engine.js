/* Portfolio chat engine.
   Answers visitor questions from the PORTFOLIO data object. Everything runs
   in the browser: no network calls, no API key.

   A reply is { text, links: [{ label, href }], suggestions: [string] }.
   In `text`, **double asterisks** mark bold and "\n" is a line break. */
(function (root) {
  "use strict";

  /* ---------- text helpers ---------- */

  function normalize(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}+#.\s-]/gu, " ")
      .replace(/\.(?=\s|$)/g, " ") // sentence full stops, but keep "node.js"
      .replace(/\s+/g, " ")
      .trim();
  }

  // Whole-word / whole-phrase containment.
  function has(haystack, phrase) {
    return phrase !== "" && (" " + haystack + " ").includes(" " + phrase + " ");
  }

  const ALIASES = {
    js: "javascript", ts: "typescript", py: "python", golang: "go",
    node: "node.js", nodejs: "node.js", reactjs: "react", nextjs: "next.js",
    vuejs: "vue.js", postgres: "postgresql", k8s: "kubernetes",
    "c sharp": "c#", "next js": "next.js", "node js": "node.js",
    tailwind: "tailwind css", mongo: "mongodb", hf: "hugging face",
    huggingface: "hugging face", "retrieval augmented generation": "rag",
    "retrieval-augmented generation": "rag", "fine tuning": "fine-tuning",
    finetuning: "fine-tuning", "fine-tune": "fine-tuning", "fine tune": "fine-tuning",
    "vector db": "vector search", "vector database": "vector search",
    ml: "machine learning", cicd: "ci/cd", "ci cd": "ci/cd",
  };

  // Append canonical names so "js" also matches a skill listed as "JavaScript".
  function expandAliases(q) {
    let out = q;
    for (const alias in ALIASES) if (has(q, alias)) out += " " + ALIASES[alias];
    return out;
  }

  function list(items) {
    if (items.length <= 1) return items.join("");
    return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
  }

  const bold = (s) => "**" + s + "**";
  const firstName = (data) => String(data.name || "").trim().split(/\s+/)[0] || "";
  const arr = (v) => (Array.isArray(v) ? v : []);

  /* ---------- intents ---------- */

  // keyword or phrase -> weight. The highest total wins; 1.5 is the minimum to count.
  const INTENTS = {
    contact: { contact: 2, email: 2, mail: 1.5, reach: 1.5, linkedin: 2, github: 1.5, twitter: 1.5, social: 1.5, socials: 1.5, phone: 1.5, connect: 1.5, message: 1, "get in touch": 3 },
    availability: { hire: 2, hiring: 2, available: 2, availability: 2, freelance: 2, freelancer: 2, freelancing: 2, opportunity: 1.5, opportunities: 1.5, recruiter: 1.5, recruiting: 1.5, contract: 1, "open to": 2, "work together": 2, "work with you": 2, "looking for": 1 },
    resume: { resume: 3, cv: 3, "curriculum vitae": 3 },
    location: { located: 2, location: 2, based: 2, live: 1.5, city: 1.5, country: 1.5, timezone: 2, "time zone": 2, remote: 1.5, relocate: 2, "where are you": 2 },
    education: { education: 2, study: 2, studied: 2, degree: 2, university: 2, college: 2, school: 1.5, graduate: 1.5, graduated: 1.5, certification: 2, certifications: 2, certified: 2, qualification: 2, qualifications: 2 },
    experience: { experience: 2, worked: 1.5, work: 1.5, job: 1.5, jobs: 1.5, career: 2, company: 1.5, companies: 1.5, employer: 2, role: 1.5, roles: 1.5, background: 1.5, history: 1.5, position: 1.5, years: 1 },
    skills: { skills: 2, skill: 2, stack: 2, tech: 1.5, technologies: 2, technology: 2, tools: 1.5, languages: 1.5, frameworks: 1.5, expertise: 2, strengths: 1.5, specialize: 2, specialise: 2, specialty: 2, speciality: 2, "good at": 2 },
    projects: { project: 2, projects: 2, built: 1.5, build: 1.5, apps: 1.5, app: 1, made: 1, created: 1, showcase: 2, portfolio: 1, "case study": 2, "case studies": 2 },
    about: { about: 1, who: 1.5, yourself: 2, introduce: 2, introduction: 2, intro: 2, bio: 2, story: 1.5, name: 1.5, "about you": 2, "who are you": 3, "what do you do": 3 },
    // Only explicit phrasings: "AI" and "LLM" are normal topics on this portfolio.
    bot: { bot: 2, chatbot: 2, robot: 2, chatgpt: 2, automated: 2, "are you real": 3, "are you human": 3, "are you a human": 3, "are you an ai": 3, "is this an ai": 3, "talking to a": 2 },
    thanks: { thanks: 2, thank: 2, thx: 2, appreciate: 2 },
    bye: { bye: 2, goodbye: 2, "see you": 2 },
    greeting: { hi: 1.5, hello: 1.5, hey: 1.5, hola: 1.5, namaste: 1.5, "good morning": 1.5, "good afternoon": 1.5, "good evening": 1.5 },
  };
  const MIN_SCORE = 1.5;

  // These intents beat a skill or company name mentioned in the same question
  // ("can I contact you about a React role?" is about contact, not React).
  const BEATS_ENTITIES = new Set(["contact", "availability", "resume"]);

  function bestIntent(q) {
    let best = { id: null, score: 0 };
    for (const id in INTENTS) {
      let score = 0;
      for (const key in INTENTS[id]) if (has(q, key)) score += INTENTS[id][key];
      if (score > best.score) best = { id, score };
    }
    return best.score >= MIN_SCORE ? best : { id: null, score: 0 };
  }

  function bestFaq(q, data) {
    let best = null;
    let bestScore = 0;
    for (const item of arr(data.faq)) {
      const score = arr(item.keywords).filter((k) => has(q, normalize(k))).length;
      if (score > bestScore) { best = item; bestScore = score; }
    }
    return best;
  }

  /* ---------- entities: projects, companies, skills ---------- */

  function findProject(q, data) {
    return arr(data.projects).find((p) =>
      [p.name].concat(arr(p.aliases)).some((n) => has(q, normalize(n)))
    );
  }

  // "tell me about the RAG project": one project whose name contains a word from the
  // question. Only for a singular "project", so "AI projects" still lists a category.
  const GENERIC_WORDS = new Set(["the", "a", "an", "and", "of", "for", "with", "in", "on", "to", "about", "tell", "me", "more",
    "your", "you", "my", "what", "which", "is", "was", "show", "that", "this", "project", "app", "application", "platform", "system"]);

  function findProjectByWord(q, data) {
    if (!/\bproject\b/.test(q)) return null;
    const words = q.split(" ").filter((w) => w.length >= 3 && !GENERIC_WORDS.has(w));
    const matches = arr(data.projects).filter((p) => normalize(p.name).split(/[\s-]+/).some((w) => words.includes(w)));
    return matches.length === 1 ? matches[0] : null;
  }

  function findJob(q, data) {
    return arr(data.experience).find((job) =>
      [job.company].concat(arr(job.aliases)).some((n) => has(q, normalize(n)))
    );
  }

  const SKILL_QUESTION = /(?:do you know|have you used|have you worked (?:with|in)|familiar with|experienced? (?:with|in)|worked with|proficient (?:in|with)|good (?:at|with)|can you (?:code in|write|use)|do you (?:use|work with))\s+(.+)$/;
  const NOT_A_SKILL = /^(?:how|what|where|who|why|when|any|about|me|my|it|this|that)\b/;

  function findSkills(q, data) {
    const asksAboutSkill = SKILL_QUESTION.test(q);
    const found = [];
    for (const group of arr(data.skills)) {
      for (const item of arr(group.items)) {
        const key = normalize(item);
        // One- and two-letter names ("C", "Go", "R") are ordinary words too,
        // so only accept them in an explicit "do you know…" style question.
        if (key.length <= 2 && !asksAboutSkill) continue;
        if (has(q, key) || has(q, key + "s")) found.push({ name: item, group: group.group });
      }
    }
    return found;
  }

  // "what databases do you use?" -> the group whose name or keywords match
  function findSkillGroup(q, data) {
    return arr(data.skills).find((g) =>
      [g.group].concat(arr(g.keywords)).some((k) => has(q, normalize(k)))
    );
  }

  // "do you know rust?" where Rust isn't listed -> "rust"
  function unlistedSkill(q) {
    const match = SKILL_QUESTION.exec(q);
    if (!match) return null;
    const term = match[1].replace(/\b(?:at all|too|well|much|or not|please)\b/g, "").trim();
    if (!term || NOT_A_SKILL.test(term) || term.split(" ").length > 3) return null;
    return term;
  }

  /* ---------- replies ---------- */

  const FOLLOW_UPS = [
    ["projects", "What have you built?", (d) => arr(d.projects).length],
    ["skills", "What's your tech stack?", (d) => arr(d.skills).length],
    ["experience", "Where have you worked?", (d) => arr(d.experience).length],
    ["about", "Tell me about yourself", (d) => arr(d.about).length],
    ["availability", "Are you open to new work?", (d) => d.availability],
    ["contact", "How can I reach you?", (d) => d.email || arr(d.socials).length],
  ];

  function followUps(data, exclude) {
    return FOLLOW_UPS
      .filter(([topic, , available]) => topic !== exclude && available(data))
      .slice(0, 3)
      .map(([, question]) => question);
  }

  function reply(data, topic, text, links) {
    return { text, links: (links || []).filter((l) => l && l.href), suggestions: followUps(data, topic) };
  }

  const socialLinks = (data) => arr(data.socials).map((s) => ({ label: s.label, href: s.url }));
  // The main way to reach me: email if one is set, otherwise the first social link.
  function emailLink(data, label) {
    if (data.email) return { label: label || "Email me", href: "mailto:" + data.email };
    const first = arr(data.socials)[0];
    return first ? { label: label || "Message me on " + first.label, href: first.url } : null;
  }
  const contactVerb = (data) => (data.email ? "email me" : "message me" + (arr(data.socials)[0] ? " on " + data.socials[0].label : ""));

  function projectDetail(p, data) {
    let text = bold(p.name) + (p.role ? " · " + p.role : "");
    if (p.caseStudy) text += "\n(A conceptual case study: a design exercise, not shipped client work.)";
    if (p.description || p.summary) text += "\n" + (p.description || p.summary);
    for (const h of arr(p.highlights)) text += "\n• " + h;
    if (arr(p.tech).length) text += "\n\nStack: " + list(p.tech) + ".";
    return reply(data, "projects", text, [
      { label: "View project", href: p.demo },
      { label: "Visit live site", href: p.url },
      { label: "Source code", href: p.repo },
      { label: "All projects", href: "#projects" },
    ]);
  }

  // "show me your AI projects" -> the "ai-ml" category
  const CATEGORY_WORDS = {
    "ai-ml": ["ai", "ml", "machine learning", "rag", "vision", "nlp"],
    "llm-eval": ["evaluation", "eval", "evals", "llm evaluation", "judge"],
    "full-stack": ["full-stack", "full stack", "fullstack", "web", "frontend", "front-end"],
    backend: ["backend", "back-end", "back end", "security", "blockchain"],
  };

  function findCategory(q, data) {
    const known = new Set(arr(data.projectCategories).map((c) => c.id));
    // Check evaluation before AI so "LLM evaluation projects" isn't read as AI/ML.
    for (const id of ["llm-eval", "ai-ml", "full-stack", "backend"]) {
      if (known.has(id) && CATEGORY_WORDS[id].some((w) => has(q, w))) return id;
    }
    return null;
  }

  // Label for use mid-sentence: "full-stack", "backend", but "AI & ML" and "LLM evaluation" unchanged.
  const categoryLabel = (data, id) =>
    ((arr(data.projectCategories).find((c) => c.id === id) || {}).label || id)
      .replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());

  function jobDetail(job, data) {
    let text = bold(job.role) + " · " + job.company + (job.period ? " (" + job.period + ")" : "");
    if (job.summary) text += "\n" + job.summary;
    for (const h of arr(job.highlights)) text += "\n• " + h;
    return reply(data, "experience", text, [{ label: "Full experience", href: "#experience" }]);
  }

  function skillAnswer(skills, data) {
    const names = skills.map((s) => s.name);
    const keys = names.map(normalize);
    const used = arr(data.projects).filter((p) => arr(p.tech).some((t) => keys.includes(normalize(t))));
    let text = "Yes, I work with " + list(names.map(bold)) + ".";
    if (used.length) {
      // Name at most three projects so the reply stays short.
      const shown = used.slice(0, 3).map((p) => bold(p.name));
      if (used.length > 3) shown.push(used.length - 3 + " more on the site");
      text += " You can see it in " + list(shown) + ".";
    }
    return reply(data, "skills", text, [{ label: "All skills", href: "#skills" }]);
  }

  function skillGroupAnswer(group, data) {
    const label = String(group.group).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
    const text = "For " + bold(label) + " I work with " + list(arr(group.items)) + ".";
    return reply(data, "skills", text, [{ label: "All skills", href: "#skills" }]);
  }

  // Profiles visitors ask for by name. If one isn't listed, the reply says so.
  const PLATFORMS = { github: "GitHub", linkedin: "LinkedIn", twitter: "X (Twitter)", instagram: "Instagram", facebook: "Facebook" };

  const TOPICS = {
    about(data) {
      // The first About paragraph already introduces me; build an intro only if it's missing.
      let text = arr(data.about)[0];
      if (!text) {
        text = "I'm " + bold(data.name);
        if (data.role) text += ", " + data.role;
        if (data.location) text += ", based in " + data.location;
        text += ".";
      }
      return reply(data, "about", text, [{ label: "More about me", href: "#about" }]);
    },

    skills(data) {
      const groups = arr(data.skills);
      if (!groups.length) return fallback(data);
      const text = "Here's what I work with:\n" +
        groups.map((g) => bold(g.group + ":") + " " + arr(g.items).join(", ")).join("\n");
      return reply(data, "skills", text, [{ label: "All skills", href: "#skills" }]);
    },

    projects(data, q) {
      let projects = arr(data.projects);
      if (!projects.length) return fallback(data);
      if (/\b(?:best|favou?rite|proud|proudest|featured|top|main)\b/.test(q)) {
        return projectDetail(projects.find((p) => p.featured) || projects[0], data);
      }
      const category = findCategory(q, data);
      if (category) projects = projects.filter((p) => p.category === category);
      if (!projects.length) return reply(data, "projects", "I don't have projects in that area on this site yet.");
      const shown = category ? projects : projects.filter((p) => p.featured).concat(projects.filter((p) => !p.featured)).slice(0, 5);
      const intro = category
        ? "My " + categoryLabel(data, category) + " projects:\n"
        : "Here's a selection of what I've built (" + arr(data.projects).length + " projects on the site):\n";
      const text = intro +
        shown.map((p) => "• " + bold(p.name) + (p.caseStudy ? " (case study)" : "") + (p.summary ? ": " + p.summary : "")).join("\n") +
        "\n\nAsk about any of them by name for the details.";
      return reply(data, "projects", text, [{ label: "All projects", href: "#projects" }]);
    },

    experience(data) {
      const jobs = arr(data.experience);
      if (!jobs.length) return fallback(data);
      const text = "Here's where I've worked:\n" +
        jobs.map((j) => "• " + bold(j.role) + ", " + j.company + (j.period ? " (" + j.period + ")" : "")).join("\n");
      return reply(data, "experience", text, [{ label: "Full experience", href: "#experience" }]);
    },

    education(data) {
      const items = arr(data.education);
      if (!items.length) return reply(data, null, "I haven't added education details to this site yet.");
      const text = items.map((e) => "• " + bold(e.degree) + ", " + e.school + (e.period ? " (" + e.period + ")" : "")).join("\n");
      return reply(data, null, text, [{ label: "Experience and education", href: "#experience" }]);
    },

    contact(data, q) {
      const socials = arr(data.socials);
      const listed = socials.map((s) => normalize(s.label)).join(" ");
      let missing = "";
      for (const key in PLATFORMS) {
        if (has(q || "", key) && !listed.includes(key)) { missing = "I don't list a " + PLATFORMS[key] + " profile on this site. "; break; }
      }
      if (!missing && !data.email && /\b(?:email|e-mail|mail)\b/.test(q || "")) missing = "I don't list an email address on this site. ";
      let text = missing + (data.email
        ? "Email is the best way to reach me: " + bold(data.email) + "."
        : socials.length
          ? "The best way to reach me is " + list(socials.map((s) => bold(s.label))) + "."
          : "Contact details aren't on this site yet.");
      if (data.phone) text += " You can also call me on " + bold(data.phone) + ".";
      const call = data.phone && { label: "Call", href: "tel:" + data.phone.replace(/[^\d+]/g, "") };
      const links = data.email ? [emailLink(data)].concat(socialLinks(data)) : socialLinks(data);
      return reply(data, "contact", text, links.concat([call]));
    },

    availability(data) {
      const text = data.availability || "The best way to find out is to get in touch and tell me what you have in mind.";
      return reply(data, "availability", text, [emailLink(data, "Get in touch")]);
    },

    resume(data) {
      if (data.resumeUrl) {
        return reply(data, null, "Here's my résumé.", [{ label: "Open résumé", href: data.resumeUrl }]);
      }
      return reply(data, null, "My résumé isn't posted here, but " + contactVerb(data) + " and I'll send it over.", [emailLink(data)]);
    },

    location(data) {
      if (!data.location) return fallback(data);
      return reply(data, null, "I'm based in " + bold(data.location) + ".");
    },

    bot(data) {
      return reply(data, null,
        "These replies are automated. They're put together from what's published on this site, not typed live, so they only cover what's here. For a real conversation, " + contactVerb(data) + ".",
        [emailLink(data)]);
    },

    thanks(data) {
      return reply(data, null, "Anytime. Is there anything else you'd like to know?");
    },

    bye(data) {
      return reply(data, null, "Thanks for stopping by!", [emailLink(data, "Get in touch")]);
    },

    greeting(data) {
      return greeting(data);
    },
  };

  function fallback(data) {
    return reply(data, null,
      "I don't have an answer for that here. I can tell you about my projects, skills and experience, or how to get in touch.",
      [emailLink(data, "Ask me directly")]);
  }

  function starters(data) {
    const custom = arr(data.chat && data.chat.suggestions);
    return custom.length ? custom : followUps(data, null);
  }

  function greeting(data) {
    const custom = data.chat && data.chat.greeting;
    const name = firstName(data);
    return {
      text: custom || "Hi" + (name ? ", I'm " + name : "") + ". Ask me about my projects, skills or experience.",
      links: [],
      suggestions: starters(data),
    };
  }

  /* ---------- entry point ---------- */

  function answer(question, data) {
    const q = expandAliases(normalize(question));
    if (!q) return greeting(data);

    const project = findProject(q, data) || findProjectByWord(q, data);
    if (project) return projectDetail(project, data);

    // "LLM evaluation projects", "full stack projects": a project list, not a topic answer.
    if (/\bprojects?\b/.test(q) && findCategory(q, data)) return TOPICS.projects(data, q);

    const faq = bestFaq(q, data);
    if (faq) return reply(data, null, faq.answer, faq.links);

    const intent = bestIntent(q);
    if (!BEATS_ENTITIES.has(intent.id)) {
      const job = findJob(q, data);
      if (job) return jobDetail(job, data);

      const skills = findSkills(q, data);
      if (skills.length) return skillAnswer(skills, data);

      const group = findSkillGroup(q, data);
      if (group) return skillGroupAnswer(group, data);

      const term = unlistedSkill(q);
      if (term) {
        const answerTo = TOPICS.skills(data);
        answerTo.text = "“" + term + "” isn't something I list among my skills on this site.\n\n" + answerTo.text;
        return answerTo;
      }
    }

    return intent.id ? TOPICS[intent.id](data, q) : fallback(data);
  }

  const api = { answer, greeting, starters, followUps };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.PortfolioBot = api;
})(typeof window !== "undefined" ? window : globalThis);
