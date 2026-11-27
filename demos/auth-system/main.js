(function () {
  "use strict";
  const { $, el, setStatus } = window.Demo;
  const enc = new TextEncoder();

  /* ---------- crypto helpers ---------- */

  const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const b64urlJson = (obj) => b64url(enc.encode(JSON.stringify(obj)));
  const fromB64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
  const randomId = (n = 16) => b64url(crypto.getRandomValues(new Uint8Array(n)));

  /* ---------- the "server" ---------- */

  const ACCESS_TTL = 60; // seconds
  const REFRESH_TTL = 7 * 24 * 3600;
  let clockOffset = 0;
  const now = () => Math.floor(Date.now() / 1000) + clockOffset;

  const server = {
    key: null, // HMAC signing key, never leaves the server
    users: {}, // username -> { salt, hash, role }
    refresh: new Map(), // token -> { user, family, exp, used }
    revokedFamilies: new Set(),
  };

  async function pbkdf2(password, salt) {
    const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 120000 }, base, 256);
    return b64url(bits);
  }

  async function setup() {
    server.key = await crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    server.users.demo = { salt, hash: await pbkdf2("demo1234", salt), role: "member" };
  }

  async function signJwt(payload) {
    const head = b64urlJson({ alg: "HS256", typ: "JWT" });
    const body = b64urlJson(payload);
    const sig = await crypto.subtle.sign("HMAC", server.key, enc.encode(head + "." + body));
    return head + "." + body + "." + b64url(sig);
  }

  async function verifyJwt(token) {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return { error: "malformed token" };
    const ok = await crypto.subtle.verify("HMAC", server.key, fromB64url(parts[2]), enc.encode(parts[0] + "." + parts[1]));
    if (!ok) return { error: "invalid signature" };
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
    if (payload.exp <= now()) return { error: "token expired" };
    return { payload };
  }

  function issueRefresh(user, family) {
    const token = randomId(24);
    server.refresh.set(token, { user, family, exp: now() + REFRESH_TTL, used: false });
    return token;
  }

  async function issueAccess(user) {
    const iat = now();
    return signJwt({ sub: user, role: server.users[user].role, iat, exp: iat + ACCESS_TTL, jti: randomId(8) });
  }

  // Endpoints. Each returns { status, body, setCookie? }.
  const api = {
    async login(username, password) {
      const u = server.users[username];
      // Same work for unknown users to avoid leaking which usernames exist.
      const hash = await pbkdf2(password, u ? u.salt : new Uint8Array(16));
      if (!u || hash !== u.hash) return { status: 401, body: { error: "invalid credentials" } };
      const family = randomId(6);
      return { status: 200, body: { access_token: await issueAccess(username), expires_in: ACCESS_TTL }, setCookie: issueRefresh(username, family) };
    },
    async me(accessToken) {
      const { payload, error } = await verifyJwt(accessToken);
      if (error) return { status: 401, body: { error } };
      return { status: 200, body: { user: payload.sub, role: payload.role } };
    },
    async refresh(cookie) {
      const record = server.refresh.get(cookie);
      if (!record) return { status: 401, body: { error: "unknown refresh token" } };
      if (server.revokedFamilies.has(record.family)) return { status: 401, body: { error: "session revoked" } };
      if (record.used) {
        // A rotated token came back: someone has a stolen copy. Kill the whole session.
        server.revokedFamilies.add(record.family);
        return { status: 401, body: { error: "refresh token reuse detected — session revoked" } };
      }
      if (record.exp <= now()) return { status: 401, body: { error: "refresh token expired" } };
      record.used = true;
      return { status: 200, body: { access_token: await issueAccess(record.user), expires_in: ACCESS_TTL }, setCookie: issueRefresh(record.user, record.family) };
    },
    async logout(cookie) {
      const record = server.refresh.get(cookie);
      if (record) server.revokedFamilies.add(record.family);
      return { status: 204, body: null, clearCookie: true };
    },
  };

  /* ---------- the "browser" ---------- */

  const client = { access: null, cookie: null, oldCookies: [] };

  function log(method, path, res, note) {
    const line = `${method} ${path}\n  ← ${res.status} ${res.body ? JSON.stringify(res.body) : ""}${res.setCookie ? "\n  ← Set-Cookie: refresh=" + res.setCookie.slice(0, 10) + "…; HttpOnly; Secure; SameSite=Strict; Path=/api/auth" : ""}${note ? "\n  " + note : ""}`;
    const previous = $("#log").textContent.startsWith("(no requests") ? "" : $("#log").textContent;
    $("#log").textContent = line + "\n\n" + previous;
  }

  function applyCookie(res) {
    if (res.clearCookie) client.cookie = null;
    if (res.setCookie) {
      if (client.cookie) client.oldCookies.push(client.cookie);
      client.cookie = res.setCookie;
    }
  }

  function render() {
    const token = client.access;
    if (token) {
      const [h, p, s] = token.split(".");
      $("#token").replaceChildren(el("span", { class: "h", text: h }), ".", el("span", { class: "p", text: p }), ".", el("span", { class: "s", text: s }));
      let payload = {};
      try { payload = JSON.parse(new TextDecoder().decode(fromB64url(p))); } catch (e) { /* tampered */ }
      $("#decoded").replaceChildren(el("pre", { class: "json", text: JSON.stringify(payload, null, 2) }));
    } else {
      $("#token").replaceChildren(el("span", { class: "muted", text: "Not signed in." }));
      $("#decoded").replaceChildren();
    }
    $("#cookies").textContent = client.cookie ? `refresh=${client.cookie}\n(HttpOnly · Secure · SameSite=Strict · Path=/api/auth)` : "(empty)";
    const sessions = [...server.refresh.entries()].map(([t, r]) =>
      `${t.slice(0, 10)}…  family=${r.family}  ${server.revokedFamilies.has(r.family) ? "REVOKED" : r.used ? "rotated (used)" : "active"}`);
    $("#server").textContent = sessions.length ? sessions.join("\n") + `\n\nrevoked families: [${[...server.revokedFamilies].join(", ")}]` : "(no sessions)";
    tick();
  }

  function tick() {
    if (!client.access) { $("#ttl").textContent = ""; return; }
    try {
      const payload = JSON.parse(new TextDecoder().decode(fromB64url(client.access.split(".")[1])));
      const left = payload.exp - now();
      $("#ttl").textContent = left > 0 ? `· expires in ${left}s` : "· expired";
    } catch (e) { $("#ttl").textContent = "· unreadable"; }
  }
  setInterval(tick, 1000);

  /* ---------- UI actions ---------- */

  const status = (msg, err) => setStatus($("#status"), msg, err);

  $("#login").addEventListener("submit", async (e) => {
    e.preventDefault();
    const res = await api.login($("#user").value.trim(), $("#pass").value);
    log("POST", "/api/auth/login", res);
    if (res.status === 200) { client.access = res.body.access_token; applyCookie(res); status("Signed in. The access token lasts 60 seconds."); }
    else status("Wrong username or password.", true);
    render();
  });

  $("#me").addEventListener("click", async () => {
    const res = await api.me(client.access);
    log("GET", "/api/me  (Authorization: Bearer …)", res);
    status(res.status === 200 ? "Request accepted: token is valid." : "Rejected: " + res.body.error + ".", res.status !== 200);
    render();
  });

  $("#ff").addEventListener("click", () => {
    clockOffset += 61;
    log("—", "clock moved forward 61 s", { status: "·", body: null });
    status("61 seconds later… the access token has expired. Call /api/me to see, then refresh.");
    render();
  });

  $("#refresh").addEventListener("click", async () => {
    if (!client.cookie) return status("No refresh cookie. Sign in first.", true);
    const res = await api.refresh(client.cookie);
    log("POST", "/api/auth/refresh  (Cookie: refresh=…)", res, res.status === 200 ? "old refresh token marked as used (rotation)" : "");
    if (res.status === 200) { client.access = res.body.access_token; applyCookie(res); status("New access token issued, and the refresh token was rotated."); }
    else status("Refresh failed: " + res.body.error + ".", true);
    render();
  });

  $("#logout").addEventListener("click", async () => {
    const res = await api.logout(client.cookie);
    log("POST", "/api/auth/logout", res, "refresh family revoked; cookie cleared");
    client.access = null;
    applyCookie(res);
    status("Signed out. The refresh token can't be used again.");
    render();
  });

  $("#tamper").addEventListener("click", async () => {
    if (!client.access) return status("Sign in first.", true);
    const [h, p, s] = client.access.split(".");
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(p)));
    payload.role = "admin";
    payload.exp = now() + 3600;
    client.access = h + "." + b64urlJson(payload) + "." + s;
    const res = await api.me(client.access);
    log("GET", "/api/me  (tampered token: role=admin)", res);
    status("The edited token was rejected: changing the payload breaks the HMAC signature.", true);
    render();
  });

  $("#replay").addEventListener("click", async () => {
    const old = client.oldCookies.at(-1);
    if (!old) return status("Sign in and refresh at least once first, so there's an old refresh token to replay.", true);
    const res = await api.refresh(old);
    log("POST", "/api/auth/refresh  (attacker replays an old, rotated refresh token)", res);
    status("Reuse detected: the whole session was revoked, so the attacker and the real user both have to sign in again.", true);
    render();
  });

  setup().then(render).catch((err) => status("WebCrypto isn't available here: " + err.message, true));
})();
