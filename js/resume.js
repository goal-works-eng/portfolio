/* Renders the résumé from window.PORTFOLIO (same data as the site). */
(function () {
  "use strict";

  const data = window.PORTFOLIO;
  const root = document.getElementById("resume");
  if (!data || !root) return;

  const arr = (v) => (Array.isArray(v) ? v : []);
  const bare = (url) => String(url).replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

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

  const section = (title, ...body) => el("section", null, el("h2", { text: title }), ...body);

  const email = data.resumeEmail || data.email;
  const contacts = [
    data.location && { text: data.location },
    email && { text: email, href: "mailto:" + email },
    data.phone && { text: data.phone, href: "tel:" + data.phone.replace(/[^\d+]/g, "") },
    // With an email on the résumé, Telegram is left off; other profiles (e.g. GitHub) stay.
    ...arr(data.socials).filter((s) => !(email && /t\.me\//.test(s.url))).map((s) => ({
      // Telegram reads best as its handle; other links as a bare URL.
      text: /t\.me\//.test(s.url) ? "Telegram: @" + s.url.split("/").pop() : bare(s.url),
      href: s.url,
    })),
    data.website && { text: bare(data.website), href: data.website },
  ].filter(Boolean);

  root.append(
    el("header", null,
      el("h1", { text: data.name }),
      el("p", { class: "title", text: data.role }),
      el("p", { class: "contacts" }, contacts.map((c) =>
        c.href ? el("a", { href: c.href, text: c.text }) : el("span", { text: c.text })
      ))
    ),

    data.summary && section("Summary", el("p", { text: data.summary })),

    arr(data.skills).length > 0 && section("Skills",
      el("dl", { class: "skills" },
        data.skills.flatMap((g) => [
          el("dt", { text: g.group }),
          el("dd", { text: arr(g.items).join(" · ") }),
        ]),
        arr(data.languages).length > 0 && [
          el("dt", { text: "Languages" }),
          el("dd", { text: data.languages.join(" · ") }),
        ]
      )
    ),

    arr(data.experience).length > 0 && section("Experience",
      data.experience.map((job) =>
        el("article", { class: "entry" },
          el("div", { class: "entry-head" },
            el("h3", { text: job.role }),
            el("span", { class: "date", text: job.period })
          ),
          el("p", { class: "org", text: [job.company, job.type, job.location].filter(Boolean).join(" · ") }),
          el("ul", null, arr(job.highlights).map((h) => el("li", { text: h })))
        )
      )
    ),

    (() => {
      // Shipped, featured work only; conceptual case studies stay on the website.
      const picks = arr(data.projects).filter((p) => p.featured && !p.caseStudy).slice(0, 3);
      if (!picks.length) return null;
      return section("Selected projects",
        picks.map((p) =>
          el("article", { class: "entry compact" },
            el("div", { class: "entry-head" },
              el("h3", { text: p.name }),
              el("span", { class: "date", text: p.url ? bare(p.url) : (p.role || "") })
            ),
            el("p", { text: (p.summary || "") + (arr(p.tech).length ? " " + p.tech.join(", ") + "." : "") })
          )
        )
      );
    })(),

    arr(data.education).length > 0 && section("Education",
      data.education.map((e) =>
        el("article", { class: "entry compact" },
          el("div", { class: "entry-head" },
            el("h3", { text: e.degree }),
            el("span", { class: "date", text: e.period || "" })
          ),
          el("p", { class: "org", text: [e.school, e.location].filter(Boolean).join(" · ") })
        )
      )
    )
  );

  document.title = data.name + " · Résumé";

  // Theme toggle (shared localStorage key with the main site).
  const toggle = document.getElementById("theme-toggle");
  if (toggle) toggle.addEventListener("click", () => {
    const html = document.documentElement;
    const isDark = html.dataset.theme ? html.dataset.theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;
    html.dataset.theme = isDark ? "light" : "dark";
    try { localStorage.setItem("theme", html.dataset.theme); } catch (e) { /* private mode */ }
  });
})();
