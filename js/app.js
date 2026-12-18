/* Renders the page from window.PORTFOLIO and runs the chat UI.
   The chat asks the AI endpoint (data.chat.endpoint) first and falls back
   to the offline engine (js/chat-engine.js) if it isn't reachable. */
(function () {
  "use strict";

  const data = window.PORTFOLIO;
  const bot = window.PortfolioBot;
  if (!data || !bot) return;

  const $ = (selector) => document.querySelector(selector);
  const arr = (v) => (Array.isArray(v) ? v : []);

  // Small DOM builder. Text always goes in as text, never as HTML.
  function el(tag, props, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else node.setAttribute(key, value);
    }
    for (const child of children.flat()) if (child != null && child !== false) node.append(child);
    return node;
  }

  function link(label, href, className) {
    const external = /^https?:/i.test(href);
    return el("a", {
      href,
      class: className,
      text: label,
      target: external ? "_blank" : null,
      rel: external ? "noopener" : null,
    });
  }

  const telHref = (phone) => "tel:" + String(phone).replace(/[^\d+]/g, "");

  // Brand icons for social buttons, keyed by lower-case label (24x24 viewBox).
  const ICONS = {
    telegram: "M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z",
  };

  function icon(name) {
    const d = ICONS[String(name).toLowerCase()];
    if (!d) return null;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "btn-icon");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("fill", "currentColor");
    path.setAttribute("d", d);
    svg.append(path);
    return svg;
  }

  function socialButton(s, className) {
    const a = link(s.label, s.url, className);
    const svg = icon(s.label);
    if (svg) a.prepend(svg);
    return a;
  }

  // Hide a section and its nav link when there's nothing to show in it.
  function hideSection(id) {
    $("#" + id).hidden = true;
    const navLink = $('.site-nav a[href="#' + id + '"]');
    if (navLink) navLink.hidden = true;
  }

  /* ---------- page ---------- */

  // Splits the headline so each highlighted phrase becomes a 3D (extruded) span.
  function headlineParts(text, highlights) {
    const phrases = highlights.filter((h) => h && text.includes(h));
    if (!phrases.length) return [text];
    const pattern = new RegExp("(" + phrases.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")");
    const parts = text.split(pattern).filter(Boolean);
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      if (!phrases.includes(parts[i])) { out.push(parts[i]); continue; }
      const word = el("span", { class: "extrude", text: parts[i] });
      // Keep punctuation right after a 3D word on the same line ("products," / "up.").
      const next = parts[i + 1] || "";
      const punct = /^[.,;:!?]+/.exec(next);
      if (punct) {
        out.push(el("span", { class: "nowrap" }, word, punct[0]));
        parts[i + 1] = next.slice(punct[0].length);
      } else out.push(word);
    }
    return out.filter((p) => p !== "");
  }

  function renderHero() {
    $("#brand").textContent = data.name || "";
    $("#hero-badge").hidden = !data.availability;
    $("#hero-role").textContent = [data.role, data.location].filter(Boolean).join(" · ");
    $("#hero-headline").append(...headlineParts(data.headline || data.name || "", arr(data.headlineHighlights)));
    $("#hero-tagline").textContent = data.tagline || "";
    $("#hero-chips").append(...bot.starters(data).map(chip));

    $("#hero-actions").append(
      ...[
        link("See my work", "#projects", "button"),
        data.resumeUrl && link("Download résumé", data.resumeUrl, "button ghost"),
        ...arr(data.socials).filter((s) => s.label === "GitHub").map((s) => link("GitHub", s.url, "button ghost")),
      ].filter(Boolean)
    );

    $("#hero-stats").append(...arr(data.stats).map((s) =>
      el("div", null, el("dt", { text: s.label }), el("dd", { text: s.value }))
    ));
  }

  function renderSkills() {
    if (!arr(data.skills).length) return hideSection("skills");
    $("#skills-body").append(...data.skills.map((group) =>
      el("div", { class: "skill-group" },
        el("h3", { text: group.group }),
        el("ul", { class: "tags" }, arr(group.items).map((item) => el("li", { text: item })))
      )
    ));
  }

  function projectCard(p) {
    const category = arr(data.projectCategories).find((c) => c.id === p.category);
    return el("article", { class: "card", "data-category": p.category || "" },
      el("div", { class: "card-meta" },
        category && el("span", { text: category.label }),
        p.caseStudy && el("span", { class: "flag", text: "Case study" })
      ),
      el("h3", { text: p.name }),
      p.role && el("p", { class: "card-role", text: p.role }),
      el("p", { text: p.description || p.summary || "" }),
      arr(p.highlights).length > 0 && el("details", null,
        el("summary", { text: "Key contributions" }),
        el("ul", { class: "bullets" }, p.highlights.map((h) => el("li", { text: h })))
      ),
      arr(p.tech).length > 0 && el("ul", { class: "tags" }, p.tech.map((t) => el("li", { text: t }))),
      el("div", { class: "link-row" },
        p.demo && link("View project", p.demo, "demo-link"),
        p.url && link("Visit live site", p.url, "demo-link"),
        p.repo && link("Source code", p.repo, "text-link"),
        el("button", { class: "text-link", type: "button", "data-ask": "Tell me about " + p.name, text: "Ask about this" })
      )
    );
  }

  function renderProjects() {
    const projects = arr(data.projects);
    if (!projects.length) return hideSection("projects");

    // Featured projects first, otherwise keep the order from data.js.
    const ordered = projects.filter((p) => p.featured).concat(projects.filter((p) => !p.featured));
    $("#projects-body").append(...ordered.map(projectCard));
    $("#projects-note").hidden = !projects.some((p) => p.caseStudy);

    const categories = arr(data.projectCategories).filter((c) => projects.some((p) => p.category === c.id));
    if (categories.length < 2) return;

    const filters = $("#project-filters");
    const options = [{ id: "all", label: "All" }].concat(categories);
    filters.append(...options.map((c) =>
      el("button", { class: "filter", type: "button", "data-filter": c.id, "aria-pressed": String(c.id === "all"), text: c.label })
    ));
    filters.addEventListener("click", (event) => {
      const button = event.target.closest("[data-filter]");
      if (!button) return;
      const id = button.dataset.filter;
      filters.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      $("#projects-body").querySelectorAll(".card").forEach((card) => {
        card.hidden = id !== "all" && card.dataset.category !== id;
      });
    });
  }

  function renderExperience() {
    const jobs = arr(data.experience);
    const schools = arr(data.education);
    if (!jobs.length && !schools.length) return hideSection("experience");

    $("#experience-body").append(...jobs.map((job) =>
      el("li", null,
        el("div", { class: "timeline-head" },
          el("h3", { text: job.role }),
          el("span", { class: "muted", text: job.period || "" })
        ),
        el("p", { class: "timeline-org", text: [job.company, job.type, job.location].filter(Boolean).join(" · ") }),
        arr(job.highlights).length > 0 && el("ul", { class: "bullets" }, job.highlights.map((h) => el("li", { text: h })))
      )
    ));

    if (schools.length) {
      $("#education-wrap").hidden = false;
      $("#education-body").append(...schools.map((s) =>
        el("li", null,
          el("div", { class: "timeline-head" },
            el("h3", { text: s.degree }),
            el("span", { class: "muted", text: s.period || "" })
          ),
          el("p", { class: "timeline-org", text: [s.school, s.location].filter(Boolean).join(" · ") })
        )
      ));
    }
  }

  function renderTestimonials() {
    const items = arr(data.testimonials);
    if (!items.length) return;
    $("#testimonials").hidden = false;
    $("#testimonials-body").append(...items.map((t) =>
      el("figure", { class: "quote" },
        el("blockquote", { text: t.quote }),
        el("figcaption", { text: [t.author, t.company].filter(Boolean).join(", ") })
      )
    ));
  }

  function renderPage() {
    renderHero();
    if (arr(data.about).length) $("#about-body").append(...data.about.map((p) => el("p", { text: p })));
    else hideSection("about");
    if (arr(data.services).length) {
      $("#services-body").append(...data.services.map((s) =>
        el("div", { class: "service" }, el("h3", { text: s.title }), el("p", { text: s.text }))
      ));
    } else hideSection("services");
    renderSkills();
    renderProjects();
    renderExperience();
    renderTestimonials();

    $("#contact-line").textContent = data.availability || "";
    $("#contact-links").append(
      ...[
        data.email && link(data.email, "mailto:" + data.email, "button"),
        data.phone && link(data.phone, telHref(data.phone), "button ghost"),
        // Without an email, the first social link becomes the main button.
        ...arr(data.socials).map((s, i) => socialButton(s, !data.email && i === 0 ? "button" : "button ghost")),
        data.resumeUrl && link("Résumé (PDF)", data.resumeUrl, "button ghost"),
      ].filter(Boolean)
    );
    $("#footer-text").textContent = "© " + new Date().getFullYear() + " " + (data.name || "") +
      (data.location ? " · " + data.location : "");
    showLastUpdated();
  }

  // "Updated <date>" from the repository's latest commit (GitHub public API).
  // Cached for the browser session; silently skipped if the request fails.
  function showLastUpdated() {
    const repo = data.sourceRepo;
    if (!repo || !window.fetch) return;
    const key = "last-updated:" + repo;
    const render = (iso) => {
      const date = new Date(iso);
      if (isNaN(date)) return;
      const label = date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
      $("#footer-text").append(" · Updated ", el("time", { datetime: iso, text: label }));
    };
    try {
      const cached = sessionStorage.getItem(key);
      if (cached) return render(cached);
    } catch (e) { /* storage unavailable */ }
    fetch("https://api.github.com/repos/" + repo + "/commits?per_page=1", { headers: { Accept: "application/vnd.github+json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((list) => {
        const iso = list && list[0] && list[0].commit && list[0].commit.committer && list[0].commit.committer.date;
        if (!iso) return;
        try { sessionStorage.setItem(key, iso); } catch (e) { /* storage unavailable */ }
        render(iso);
      })
      .catch(() => { /* offline or rate-limited: leave the footer as is */ });
  }

  /* ---------- chat ---------- */

  const panel = $("#chat-panel");
  const log = $("#chat-log");
  const input = $("#chat-input");
  const launcher = $("#chat-launcher");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const endpoint = (data.chat && data.chat.endpoint) || "";
  const history = []; // { role: "user" | "assistant", content } sent to the AI
  let aiAvailable = Boolean(endpoint) && window.location.protocol !== "file:";
  let aiFailures = 0; // AI requests that failed in a row
  let greeted = false;
  let busy = false;

  function setModeLabel() {
    $("#chat-mode").textContent = aiAvailable
      ? "AI assistant · answers from this portfolio"
      : "Automated answers from this portfolio";
  }

  function chip(question) {
    return el("button", { class: "chip", type: "button", "data-ask": question, text: question });
  }

  // Turns reply text into DOM: **bold**, [label](url), bare URLs and emails.
  // Line breaks are kept by CSS (white-space: pre-wrap).
  const TOKEN = /(\*\*[^*\n]+\*\*|\[[^\]\n]+\]\((?:https?:\/\/|mailto:)[^)\s]+\)|https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;
  function richText(text) {
    const fragment = document.createDocumentFragment();
    for (const part of String(text).split(TOKEN)) {
      if (!part) continue;
      let m;
      if (/^\*\*[^*]+\*\*$/.test(part)) {
        fragment.append(el("strong", { text: part.slice(2, -2) }));
      } else if ((m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part))) {
        fragment.append(link(m[1], m[2]));
      } else if (/^https?:\/\//.test(part)) {
        const url = part.replace(/[.,;:!?]+$/, "");
        fragment.append(link(url, url), part.slice(url.length));
      } else if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(part)) {
        const email = part.replace(/\.+$/, "");
        fragment.append(link(email, "mailto:" + email), part.slice(email.length));
      } else fragment.append(part);
    }
    return fragment;
  }

  function scrollToEnd() {
    log.scrollTop = log.scrollHeight;
  }

  function addUserMessage(text) {
    log.append(el("div", { class: "msg user", text }));
    scrollToEnd();
  }

  function addBotMessage(reply, replaceNode) {
    // Only the newest reply keeps its follow-up chips.
    log.querySelectorAll(".msg-chips").forEach((node) => node.remove());

    const bubble = el("div", { class: "msg bot" }, richText(reply.text));
    if (arr(reply.links).length) {
      bubble.append(el("div", { class: "msg-links" }, reply.links.map((l) => link(l.label, l.href))));
    }
    if (replaceNode) replaceNode.replaceWith(bubble);
    else log.append(bubble);

    if (arr(reply.suggestions).length) {
      bubble.after(el("div", { class: "msg-chips chips" }, reply.suggestions.map(chip)));
    }
    // Long replies: show the start of the reply (and the question above it)
    // rather than jumping to the bottom.
    const question = bubble.previousElementSibling;
    const start = (question ? question.offsetTop : bubble.offsetTop) - 12;
    log.scrollTop = Math.min(start, log.scrollHeight);
  }

  // On phones the chat covers the screen, so it behaves as a modal dialog:
  // everything behind it is made inert (no Tab, no screen-reader access).
  // On wider screens it floats beside the page, which stays usable.
  const fullScreenChat = window.matchMedia("(max-width: 640px)");
  function setModal(on) {
    panel.setAttribute("aria-modal", String(on));
    for (const node of [$(".skip-link"), $(".site-header"), $("#main"), $(".site-footer"), launcher]) {
      if (node) node.inert = on;
    }
  }
  fullScreenChat.addEventListener("change", () => { if (!panel.hidden) setModal(fullScreenChat.matches); });

  function openChat() {
    setModal(fullScreenChat.matches);
    panel.hidden = false;
    launcher.hidden = true;
    launcher.setAttribute("aria-expanded", "true");
    if (!greeted) {
      greeted = true;
      addBotMessage(bot.greeting(data));
    }
    input.focus();
  }

  function closeChat() {
    setModal(false);
    panel.hidden = true;
    launcher.hidden = false;
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  }

  // Reads the streamed reply (one JSON object per line) and reports progress.
  async function readStream(response, onPartial) {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "", text = "", ended = false, broken = false;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline;
        while ((newline = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (!line) continue;
          let msg;
          try { msg = JSON.parse(line); } catch (e) { continue; }
          if (msg.t === "d" && typeof msg.v === "string") { text += msg.v; if (onPartial) onPartial(text); }
          else if (msg.t === "end") ended = true;
          else if (msg.t === "error") broken = true;
        }
      }
    } catch (error) {
      broken = true; // network dropped mid-reply
    }
    text = text.trim();
    if (!text) throw new Error(broken ? "Stream interrupted" : "Empty reply");
    if (broken || !ended) text += "\n\n(The reply was cut off. Please ask again.)";
    return text;
  }

  async function askAI(onPartial) {
    // Send the most recent turns, starting with a visitor message.
    let turns = history.slice(-11);
    while (turns.length && turns[0].role !== "user") turns = turns.slice(1);

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: turns, stream: true }),
      signal: AbortSignal.timeout ? AbortSignal.timeout(60000) : undefined,
    });
    // Not deployed (static hosting / local preview) or no API key: stop trying.
    if ([404, 405, 501, 503].includes(response.status)) {
      aiAvailable = false;
      setModeLabel();
    }
    if (!response.ok) throw new Error("Chat endpoint returned " + response.status);

    let text;
    if ((response.headers.get("Content-Type") || "").includes("ndjson") && response.body) {
      text = await readStream(response, onPartial);
    } else {
      const body = await response.json(); // non-streaming server
      if (!body || typeof body.text !== "string" || !body.text.trim()) throw new Error("Empty reply");
      text = body.text.trim();
    }
    return { text, links: [], suggestions: bot.followUps(data, null) };
  }

  async function ask(question) {
    const text = String(question || "").trim().slice(0, 500);
    if (!text || busy) return;
    busy = true;
    openChat();
    addUserMessage(text);
    history.push({ role: "user", content: text });

    const typing = el("div", { class: "msg bot typing", "aria-label": "Typing" }, el("span"), el("span"), el("span"));
    log.append(typing);
    scrollToEnd();

    // While a streamed reply arrives, the typing dots turn into a growing bubble.
    // aria-busy keeps screen readers from announcing every fragment.
    let live = null;
    const onPartial = (soFar) => {
      if (!live) {
        live = el("div", { class: "msg bot" });
        typing.replaceWith(live);
        log.setAttribute("aria-busy", "true");
      }
      live.replaceChildren(richText(soFar));
      scrollToEnd();
    };

    let reply = null;
    if (aiAvailable) {
      try {
        reply = await askAI(onPartial);
        aiFailures = 0;
      } catch (error) {
        console.warn("AI chat unavailable, using offline answers:", error.message);
        // One failure may be a blip; after two in a row, stop waiting on the AI for
        // this visit and say so in the header, since the answers are now offline ones.
        if (++aiFailures >= 2 && aiAvailable) {
          aiAvailable = false;
          setModeLabel();
        }
      }
    }
    log.removeAttribute("aria-busy");
    if (!reply) {
      reply = bot.answer(text, data);
      // A short pause reads better than an instant scripted reply.
      const delay = reducedMotion.matches ? 0 : Math.min(800, 250 + reply.text.length * 2);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }

    history.push({ role: "assistant", content: reply.text });
    addBotMessage(reply, live || typing);
    busy = false;
  }

  function wireEvents() {
    launcher.addEventListener("click", openChat);
    $("#chat-close").addEventListener("click", closeChat);

    $("#chat-form").addEventListener("submit", (event) => {
      event.preventDefault();
      if (busy) return;
      ask(input.value);
      input.value = "";
    });

    $("#hero-ask").addEventListener("submit", (event) => {
      event.preventDefault();
      const field = $("#hero-q");
      if (field.value.trim()) ask(field.value);
      else openChat();
      field.value = "";
    });

    // Chips and "Ask about this" buttons anywhere on the page.
    document.addEventListener("click", (event) => {
      const trigger = event.target.closest("[data-ask]");
      if (trigger) ask(trigger.dataset.ask);
    });

    // On small screens the panel covers the page, so close it when a reply
    // link jumps to a section.
    log.addEventListener("click", (event) => {
      const anchor = event.target.closest('a[href^="#"]');
      if (anchor && window.matchMedia("(max-width: 640px)").matches) closeChat();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !panel.hidden) closeChat();
    });

    // Phone menu: toggle open/closed; close after picking a section or pressing Escape.
    const header = $(".site-header");
    const menuButton = $("#menu-toggle");
    const setMenu = (open) => {
      header.classList.toggle("nav-open", open);
      menuButton.setAttribute("aria-expanded", String(open));
      menuButton.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    };
    menuButton.addEventListener("click", () => setMenu(!header.classList.contains("nav-open")));
    $("#site-nav").addEventListener("click", (event) => { if (event.target.closest("a")) setMenu(false); });
    document.addEventListener("keydown", (event) => { if (event.key === "Escape") setMenu(false); });

    $("#theme-toggle").addEventListener("click", () => {
      const root = document.documentElement;
      const isDark = root.dataset.theme
        ? root.dataset.theme === "dark"
        : window.matchMedia("(prefers-color-scheme: dark)").matches;
      root.dataset.theme = isDark ? "light" : "dark";
      try { localStorage.setItem("theme", root.dataset.theme); } catch (e) { /* private mode */ }
    });
  }

  // schema.org Person description for search engines, generated from data.js
  // so it always matches what the page shows.
  function addStructuredData() {
    const [locality, country] = String(data.location || "").split(",").map((s) => s.trim());
    const person = {
      "@context": "https://schema.org",
      "@type": "Person",
      name: data.name,
      jobTitle: data.role,
      description: data.summary,
      url: data.website || window.location.origin + "/",
      image: new URL("assets/og-image.png", window.location.href).href,
      address: locality ? { "@type": "PostalAddress", addressLocality: locality, addressCountry: country || undefined } : undefined,
      knowsAbout: arr(data.skills).flatMap((g) => arr(g.items)).slice(0, 30),
      knowsLanguage: arr(data.languages).length ? data.languages : undefined,
      alumniOf: arr(data.education).map((e) => ({ "@type": "CollegeOrUniversity", name: e.school })),
      sameAs: arr(data.socials).map((s) => s.url),
    };
    const script = document.createElement("script");
    script.type = "application/ld+json";
    script.textContent = JSON.stringify(person).replace(/</g, "\\u003c");
    document.head.append(script);
  }

  // Hosts like Netlify (Free plan) inject a badge in the bottom-right corner.
  // When it's present, lift the chat button above it; otherwise keep it low.
  function watchHostBadge() {
    const check = () => document.documentElement.classList.toggle(
      "has-host-badge", Boolean(document.querySelector("#nl-badge-frame, .nl-wrap"))
    );
    check();
    new MutationObserver(check).observe(document.body, { childList: true });
  }

  renderPage();
  watchHostBadge();
  addStructuredData();
  document.documentElement.classList.remove("js-pending"); // reveal the hero in one go
  setModeLabel();
  wireEvents();

  // Deep link: index.html?ask=What+have+you+built opens the chat with that question.
  const preset = new URLSearchParams(window.location.search).get("ask");
  if (preset) ask(preset);
})();
