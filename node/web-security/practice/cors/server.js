// The CORS lab for ../../05-cors.md.
// Run:  npm start   (nothing to install)
// Then open http://bank.localhost:3005 and http://evil.localhost:4005

const crypto = require("node:crypto");
const { serve, cookies, body, form, esc, send, json, redirect, controls, applyControls, layout, time } = require("../common");

const BANK = "http://bank.localhost:3005";
const PARTNER = "http://partner.localhost:4005";

const SCHEMA = [
  {
    key: "mode",
    label: "How the API answers cross-origin requests",
    options: [
      ["off", "No CORS headers: only the bank's own pages can read the API"],
      ["allowlist", `Exact allowlist: only <code>${PARTNER}</code>, with <code>Vary: Origin</code>`],
      ["reflect", "Bug: copy whatever Origin arrives into <code>Access-Control-Allow-Origin</code>, with credentials"],
      ["endsWith", `Bug: allow any hostname that ends with <code>"bank.localhost"</code>`],
      ["null", "Bug: the allowlist, plus <code>null</code> (\"for our sandboxed widgets\")"],
    ],
  },
];
const settings = { mode: "off" };

const sessions = new Set();
let notes = [];
let requests = [];

// The whole CORS decision, in one place.
function allowed(origin) {
  if (!origin) return false;
  if (settings.mode === "reflect") return true;
  if (settings.mode === "allowlist") return origin === PARTNER;
  if (settings.mode === "null") return origin === PARTNER || origin === "null";
  if (settings.mode === "endsWith") return origin !== "null" && new URL(origin).hostname.endsWith("bank.localhost");
  return false;
}

function corsHeaders(req) {
  const origin = req.headers.origin;
  const headers = settings.mode === "allowlist" || settings.mode === "null" ? { vary: "Origin" } : {};
  if (!allowed(origin)) return headers;
  return { ...headers, "access-control-allow-origin": origin, "access-control-allow-credentials": "true" };
}

// The session cookie is SameSite=None, so the browser attaches it to
// fetch() calls from other sites. CORS is the only thing left deciding who
// may read the answer.
function cookieHeader(id) {
  return `session=${id}; Path=/; HttpOnly; Secure; SameSite=None`;
}

function loggedIn(req) {
  return sessions.has(cookies(req).session);
}

function logRequest(req, url, result) {
  const origin = req.headers.origin;
  const readable = req.method === "OPTIONS" ? "" : !origin || origin === BANK ? "same origin" : allowed(origin) ? "yes" : "no";
  requests.unshift({ time: time(), method: req.method, path: url.pathname, origin: origin || "-", cookie: loggedIn(req), result, readable });
  requests = requests.slice(0, 12);
}

// ---------------------------------------------------------------- the bank

function live() {
  const rows = requests
    .map((r) => `<tr><td>${r.time}</td><td>${r.method} ${r.path}</td><td>${esc(r.origin)}</td><td>${r.cookie ? "yes" : "no"}</td><td>${esc(r.result)}</td><td class="${r.readable === "yes" && r.origin !== PARTNER ? "bad" : ""}">${r.readable}</td></tr>`)
    .join("");
  return `<div class="card">
  <h3>Requests the API received</h3>
  <table><tr><th>Time</th><th>Request</th><th>Origin</th><th>Cookie</th><th>What the server did</th><th>Caller may read it</th></tr>${rows || `<tr><td colspan="6" class="muted">None yet.</td></tr>`}</table>
</div>
<div class="card">
  <h3>Notes saved on Alice's account (${notes.length})</h3>
  ${notes.length ? `<ul>${notes.map((n) => `<li>${esc(n.time)}: ${esc(n.text)}</li>`).join("")}</ul>` : `<p class="muted">None yet.</p>`}
</div>`;
}

function home(req, res) {
  const account = loggedIn(req)
    ? `<div class="card"><h2>Alice is logged in</h2>
  <pre>Set-Cookie: ${esc(cookieHeader("…"))}</pre>
  <p>The API: <a href="/api/me">/api/me</a> returns her details, and <code>POST /api/notes</code> saves a note.</p>
  <form method="post" action="/logout" class="inline"><button class="ghost">Log out</button></form>
  <form method="post" action="/reset" class="inline"><button class="ghost">Clear notes and log</button></form>
</div>`
    : `<div class="card"><h2>You're logged out</h2><form method="post" action="/login"><button>Log in as Alice</button></form></div>`;
  send(res, layout({
    site: "bank",
    brand: "Mini Bank API",
    origin: BANK,
    title: "Mini Bank API",
    live: true,
    body: `${account}
<p>Open the console on another site:
  <a href="http://evil.localhost:4005" target="_blank">evil.localhost:4005</a> ·
  <a href="http://evil-bank.localhost:4005" target="_blank">evil-bank.localhost:4005</a> ·
  <a href="${PARTNER}" target="_blank">partner.localhost:4005</a></p>
${controls(SCHEMA, settings)}
<div id="live">${live()}</div>`,
  }));
}

serve("bank", 3005, async (req, res, url) => {
  if (url.pathname === "/") return home(req, res);
  if (url.pathname === "/live") return send(res, live());
  if (url.pathname === "/login" && req.method === "POST") {
    const id = crypto.randomBytes(12).toString("hex");
    sessions.add(id);
    return redirect(res, "/", { "set-cookie": cookieHeader(id) });
  }
  if (url.pathname === "/logout" && req.method === "POST") {
    return redirect(res, "/", { "set-cookie": "session=; Path=/; Max-Age=0; Secure; SameSite=None" });
  }
  if (url.pathname === "/reset" && req.method === "POST") {
    notes = [];
    requests = [];
    return redirect(res, "/");
  }
  if (url.pathname === "/controls" && req.method === "POST") {
    applyControls(SCHEMA, settings, await form(req));
    return redirect(res, "/");
  }

  // The preflight: the browser asks before sending anything a form couldn't
  // have sent. No CORS headers in the answer means the real request never
  // goes out.
  if (req.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
    // Max-Age 0 stops Chrome reusing an allowed preflight for its default
    // 5 seconds, so a change of mode applies to the very next click.
    const ok = allowed(req.headers.origin);
    logRequest(req, url, ok ? "preflight: allowed" : "preflight: no CORS headers");
    const headers = { ...corsHeaders(req), "access-control-max-age": "0" };
    res.writeHead(204, ok ? { ...headers, "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "content-type" } : headers);
    return res.end();
  }
  if (url.pathname === "/api/me") {
    if (!loggedIn(req)) {
      logRequest(req, url, "401: no session");
      return json(res, { error: "not logged in" }, corsHeaders(req), 401);
    }
    logRequest(req, url, "sent Alice's details");
    return json(res, { name: "Alice", email: "alice@bank.localhost", balance: 1000 }, corsHeaders(req));
  }
  if (url.pathname === "/api/notes" && req.method === "POST") {
    const raw = await body(req);
    if (!loggedIn(req)) {
      logRequest(req, url, "401: no session");
      return json(res, { error: "not logged in" }, corsHeaders(req), 401);
    }
    let text = raw;
    try {
      text = JSON.parse(raw).text ?? raw;
    } catch {}
    notes.push({ time: time(), text: String(text).slice(0, 200) });
    logRequest(req, url, "saved the note");
    return json(res, { saved: true, count: notes.length }, corsHeaders(req), 201);
  }
  send(res, "Not found", {}, 404);
});

// ---------------------------------------------------------------- the other site

// One console page, served under any name on port 4005. The same code gets
// a different answer depending on which origin it runs from.
serve("evil", 4005, (req, res, url) => {
  if (url.pathname !== "/") return send(res, "Not found", {}, 404);
  const origin = `http://${req.headers.host}`;
  const isPartner = origin === PARTNER;
  send(res, layout({
    site: isPartner ? "bank" : "evil",
    brand: isPartner ? "Partner app (allowed on purpose)" : "Cross-origin console",
    origin,
    title: "Cross-origin console",
    body: `
<div class="card">
  <h2>This page is running on <code>${esc(origin)}</code></h2>
  <p class="muted">Each button calls <code>${BANK}</code> with Alice's cookie attached (<code>credentials: "include"</code>). Watch the bank's request log as you click: a blocked read still reaches the server.</p>
</div>
<div class="card">
  <h3>1. Read <code>GET /api/me</code></h3>
  <button data-run="me">Read Alice's details</button>
  <pre id="me">…</pre>
</div>
<div class="card">
  <h3>2. Save a note as <code>text/plain</code>: a simple request, so no preflight</h3>
  <button data-run="plain">Send</button>
  <pre id="plain">…</pre>
</div>
<div class="card">
  <h3>3. Save a note as <code>application/json</code>: preflighted</h3>
  <button data-run="json">Send</button>
  <pre id="json">…</pre>
</div>
<div class="card">
  <h3>4. Read <code>GET /api/me</code> from a sandboxed iframe, which sends <code>Origin: null</code></h3>
  <button data-run="null">Read from the sandbox</button>
  <pre id="null">…</pre>
</div>
<script>
  const API = ${JSON.stringify(BANK)};

  async function show(res) {
    return res.status + " " + res.statusText + "\\n" + (await res.text());
  }

  const runs = {
    me: () => fetch(API + "/api/me", { credentials: "include" }).then(show),
    plain: () => fetch(API + "/api/notes", { method: "POST", credentials: "include", headers: { "content-type": "text/plain" }, body: "text/plain note from " + location.origin }).then(show),
    json: () => fetch(API + "/api/notes", { method: "POST", credentials: "include", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "JSON note from " + location.origin }) }).then(show),
    // The sandboxed frame has no origin of its own, so its requests carry
    // Origin: null. It hands the result back to this page with postMessage.
    null: () => new Promise((resolve) => {
      const frame = document.createElement("iframe");
      frame.sandbox = "allow-scripts";
      frame.hidden = true;
      frame.srcdoc = "<script>fetch(" + JSON.stringify(API + "/api/me") + ", { credentials: 'include' }).then(async (r) => parent.postMessage(r.status + ' ' + r.statusText + '\\\\n' + (await r.text()), '*'), (e) => parent.postMessage(e.name + ': ' + e.message, '*'))<\\/script>";
      addEventListener("message", function once(e) {
        if (e.source !== frame.contentWindow) return;
        removeEventListener("message", once);
        frame.remove();
        resolve(e.data);
      });
      document.body.append(frame);
    }),
  };

  for (const button of document.querySelectorAll("[data-run]")) {
    button.onclick = async () => {
      const out = document.getElementById(button.dataset.run);
      out.textContent = "…";
      try {
        out.textContent = await runs[button.dataset.run]();
      } catch (err) {
        out.textContent = err.name + ": " + err.message + "\\nThe browser hid the response. The console says why.";
      }
    };
  }
</script>`,
  }));
});
