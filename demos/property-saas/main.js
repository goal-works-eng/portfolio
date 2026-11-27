(function () {
  "use strict";
  const { $, el, rng, setStatus } = window.Demo;

  /* ---------- fictional data ---------- */

  const TENANTS = [
    { id: "t_harbor", name: "Harbor Realty", agents: ["Aoi Sato", "Ken Mori"] },
    { id: "t_maple", name: "Maple Estates", agents: ["Yui Tanaka", "Ren Ito"] },
    { id: "t_summit", name: "Summit Homes", agents: ["Mei Kato", "Sora Abe"] },
  ];
  const ROLES = {
    admin: { label: "Admin", edit: "all", seeOwner: true, create: true },
    agent: { label: "Agent", edit: "own", seeOwner: false, create: true },
    viewer: { label: "Viewer", edit: "none", seeOwner: false, create: false },
  };
  const CITIES = ["Osaka", "Kyoto", "Kobe", "Tottori", "Tokyo"];
  const AREAS = { Osaka: ["Umeda", "Namba", "Tennoji"], Kyoto: ["Gion", "Shijo", "Arashiyama"], Kobe: ["Sannomiya", "Motomachi"], Tottori: ["Station area", "Kozan"], Tokyo: ["Shibuya", "Meguro", "Nakano"] };
  const KINDS = ["Studio apartment", "Apartment", "Family apartment", "Townhouse", "Loft"];

  const rand = rng(42);
  const pick = (xs) => xs[Math.floor(rand() * xs.length)];
  const LISTINGS = [];
  let id = 1000;
  for (const t of TENANTS) {
    for (let i = 0; i < 42; i++) {
      const city = pick(CITIES);
      const beds = 1 + Math.floor(rand() * 4);
      const base = { Tokyo: 140000, Osaka: 95000, Kyoto: 90000, Kobe: 85000, Tottori: 55000 }[city];
      LISTINGS.push({
        id: ++id,
        tenantId: t.id,
        title: `${beds === 1 ? pick(KINDS.slice(0, 2)) : pick(KINDS.slice(1))} in ${pick(AREAS[city])}`,
        city,
        beds,
        price: Math.round((base + beds * 22000 + rand() * 40000) / 1000) * 1000,
        status: pick(["Available", "Available", "Available", "Reserved", "Leased"]),
        agent: pick(t.agents),
        owner: "Owner #" + (100 + Math.floor(rand() * 900)),
        updated: Date.now() - Math.floor(rand() * 60) * 86400000,
      });
    }
  }

  /* ---------- state ---------- */

  const state = { tenant: TENANTS[0].id, role: "admin", agent: TENANTS[0].agents[0], page: 1 };
  const PAGE_SIZE = 8;
  const cache = new Map();

  $("#tenant").append(...TENANTS.map((t) => el("option", { value: t.id, text: t.name })));
  $("#role").append(...Object.entries(ROLES).map(([k, r]) => el("option", { value: k, text: r.label })));
  $("#city").append(el("option", { value: "", text: "Any" }), ...CITIES.map((c) => el("option", { text: c })));

  const tenant = () => TENANTS.find((t) => t.id === state.tenant);
  const role = () => ROLES[state.role];

  // Server-side rule: an agent may edit only listings assigned to them.
  function canEdit(listing) {
    if (listing.tenantId !== state.tenant) return false; // tenant isolation
    if (role().edit === "all") return true;
    if (role().edit === "own") return listing.agent === state.agent;
    return false;
  }

  /* ---------- "API" ---------- */

  function query() {
    const params = {
      q: $("#q").value.trim(),
      city: $("#city").value,
      beds: $("#beds").value,
      maxPrice: $("#max").value,
      status: $("#status").value,
      sort: $("#sort").value,
      page: String(state.page),
      pageSize: String(PAGE_SIZE),
    };
    const qs = Object.entries(params).filter(([, v]) => v).map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&");
    const key = state.tenant + "?" + qs;
    const hit = cache.has(key);

    // The backend always scopes by the signed-in tenant; the client can't override it.
    let rows = LISTINGS.filter((l) => l.tenantId === state.tenant);
    if (params.q) rows = rows.filter((l) => (l.title + " " + l.city).toLowerCase().includes(params.q.toLowerCase()));
    if (params.city) rows = rows.filter((l) => l.city === params.city);
    if (params.beds) rows = rows.filter((l) => (params.beds === "4" ? l.beds >= 4 : l.beds === Number(params.beds)));
    if (params.maxPrice) rows = rows.filter((l) => l.price <= Number(params.maxPrice));
    if (params.status) rows = rows.filter((l) => l.status === params.status);
    const dir = params.sort.startsWith("-") ? -1 : 1;
    const field = params.sort.replace("-", "");
    rows.sort((a, b) => (a[field] - b[field]) * dir);

    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    if (state.page > pages) state.page = pages;
    const items = rows.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
    cache.set(key, true);

    const where = ["tenant_id = '" + state.tenant + "'"];
    if (params.city) where.push("city = '" + params.city + "'");
    if (params.beds) where.push(params.beds === "4" ? "beds >= 4" : "beds = " + params.beds);
    if (params.maxPrice) where.push("price <= " + params.maxPrice);
    if (params.status) where.push("status = '" + params.status + "'");
    if (params.q) where.push("search_vector @@ plainto_tsquery('" + params.q.replace(/'/g, "") + "')");
    const ms = hit ? 2 + Math.floor(Math.random() * 3) : 18 + Math.floor(Math.random() * 25);
    log(`GET /api/v1/listings${qs ? "?" + qs : ""}\n  → ${hit ? "cache HIT (Redis)" : "cache miss · SELECT … WHERE " + where.join(" AND ") + "\n    ORDER BY " + field + (dir < 0 ? " DESC" : "") + " LIMIT " + PAGE_SIZE + " OFFSET " + (state.page - 1) * PAGE_SIZE}\n  ← 200 OK · ${items.length} of ${total} · ${ms} ms (simulated)`);
    return { items, total, pages };
  }

  function log(line) {
    const box = $("#log");
    box.textContent = line + "\n\n" + box.textContent;
    box.textContent = box.textContent.slice(0, 6000);
  }

  /* ---------- rendering ---------- */

  const yen = (n) => "¥" + n.toLocaleString("en-US");

  function render() {
    const { items, total, pages } = query();
    const r = role();
    $("#who").textContent = `${tenant().name} · ${r.label}${state.role === "agent" ? " (" + state.agent + ")" : ""}`;

    const head = el("thead", null, el("tr", null,
      el("th", { text: "Listing" }), el("th", { text: "City" }), el("th", { class: "num", text: "Beds" }),
      el("th", { class: "num", text: "Price / month" }), el("th", { text: "Status" }), el("th", { text: "Agent" }),
      r.seeOwner ? el("th", { text: "Owner" }) : null
    ));
    const body = el("tbody", null, items.length ? items.map((l) => {
      const editable = canEdit(l);
      const priceCell = editable && state.role === "admin"
        ? el("input", { class: "inline", type: "number", step: "1000", value: l.price, "aria-label": "Price for " + l.title, onchange: (e) => update(l, "price", Number(e.target.value)) })
        : yen(l.price);
      const statusCell = editable
        ? el("select", { class: "inline", "aria-label": "Status for " + l.title, onchange: (e) => update(l, "status", e.target.value) },
            ["Available", "Reserved", "Leased"].map((s) => el("option", { text: s, selected: s === l.status })))
        : el("span", { class: "badge " + (l.status === "Available" ? "good" : l.status === "Reserved" ? "warn" : "info"), text: l.status });
      return el("tr", null,
        el("td", null, l.title, el("div", { class: "small muted", text: "#" + l.id })),
        el("td", { text: l.city }), el("td", { class: "num", text: l.beds }),
        el("td", { class: "num" }, priceCell), el("td", null, statusCell), el("td", { text: l.agent }),
        r.seeOwner ? el("td", { class: "small", text: l.owner }) : null
      );
    }) : el("tr", null, el("td", { colspan: 7, class: "muted", text: "No listings match these filters." })));
    $("#listings").replaceChildren(head, body);

    $("#pager").replaceChildren(
      el("button", { class: "btn ghost small", type: "button", text: "← Prev", disabled: state.page <= 1, onclick: () => { state.page--; render(); } }),
      el("span", { class: "small muted", text: `Page ${state.page} of ${pages} · ${total} listings` }),
      el("button", { class: "btn ghost small", type: "button", text: "Next →", disabled: state.page >= pages, onclick: () => { state.page++; render(); } })
    );
  }

  function update(listing, field, value) {
    // Re-check permissions "server-side" before applying the change.
    if (!canEdit(listing)) {
      setStatus($("#edit-status"), "403 Forbidden: your role can't change this listing.", true);
      return;
    }
    listing[field] = value;
    listing.updated = Date.now();
    cache.clear(); // invalidate cached pages after a write
    log(`PATCH /api/v1/listings/${listing.id}  { "${field}": ${JSON.stringify(value)} }\n  ← 200 OK · cache invalidated for ${tenant().name}`);
    setStatus($("#edit-status"), `Saved: listing #${listing.id} ${field} → ${field === "price" ? yen(value) : value}.`);
    render();
  }

  function renderPermissions() {
    const rows = [
      ["View listings (own agency)", "✓", "✓", "✓"],
      ["View other agencies' listings", "✗", "✗", "✗"],
      ["Change status", "✓ all", "✓ own", "✗"],
      ["Change price", "✓", "✗", "✗"],
      ["See owner contact", "✓", "✗", "✗"],
    ];
    $("#perm").replaceChildren(
      el("thead", null, el("tr", null, el("th", { text: "Action" }), ...Object.values(ROLES).map((r) => el("th", { text: r.label })))),
      el("tbody", null, rows.map((r) => el("tr", null, el("td", { text: r[0] }), r.slice(1).map((c) => el("td", { text: c })))))
    );
  }

  /* ---------- events ---------- */

  $("#tenant").addEventListener("change", (e) => {
    state.tenant = e.target.value;
    state.agent = tenant().agents[0];
    state.page = 1;
    log(`POST /api/v1/session/switch  { "tenant": "${state.tenant}" }\n  ← 200 OK · new JWT scoped to ${tenant().name}`);
    render();
  });
  $("#role").addEventListener("change", (e) => { state.role = e.target.value; render(); });
  for (const id of ["q", "city", "beds", "max", "status", "sort"]) {
    $("#" + id).addEventListener(id === "q" || id === "max" ? "input" : "change", () => { state.page = 1; render(); });
  }

  renderPermissions();
  render();
})();
