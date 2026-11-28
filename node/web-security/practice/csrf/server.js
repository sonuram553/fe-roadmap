// The CSRF lab for ../../03-csrf.md.
// Run:  npm start   (nothing to install)
// Then open http://bank.localhost:3003 and http://evil.localhost:4003

const crypto = require("node:crypto");
const { serve, cookies, form, esc, send, redirect, controls, applyControls, layout, time } = require("../common");

const BANK = "http://bank.localhost:3003";
const EVIL = "http://evil.localhost:4003";

const SCHEMA = [
  {
    key: "sameSite",
    label: "SameSite on the session cookie",
    options: [
      ["None", "<code>None</code>: sent on every request, from any site (needs <code>Secure</code>)"],
      ["Lax", "<code>Lax</code>: from other sites, only on top-level GET navigations"],
      ["Strict", "<code>Strict</code>: never sent on requests started by another site"],
      ["unset", "Not set: Chrome treats it as Lax, but still sends it on a cross-site POST for 2 minutes after it's set"],
    ],
  },
  { key: "token", label: "Require a CSRF token", help: "every transfer must carry the hidden token from the bank's own form" },
  { key: "postOnly", label: "Only POST can move money", help: "turns off the old GET /transfer?to=…&amount=… link" },
];
const settings = { sameSite: "None", token: false, postOnly: false };

// One account, kept in memory. Restart the server to reset everything.
const sessions = new Map(); // session id -> { token, setAt }
const account = { balance: 1000 };
let attempts = [];

function cookieHeader(id) {
  const attrs = { None: "; SameSite=None; Secure", Lax: "; SameSite=Lax", Strict: "; SameSite=Strict", unset: "" }[settings.sameSite];
  return `session=${id}; Path=/; HttpOnly${attrs}`;
}

function sessionOf(req) {
  const id = cookies(req).session;
  return id && sessions.has(id) ? { id, ...sessions.get(id) } : null;
}

// ---------------------------------------------------------------- the bank

function home(req, res) {
  const s = sessionOf(req);
  const body = s
    ? `
<div class="card">
  <h2>Alice's account</h2>
  <form method="post" action="/transfer">
    <p>Send <input type="text" name="amount" value="50" style="width:80px"> to <input type="text" name="to" value="bob" style="width:140px"> <button>Transfer</button></p>
    ${settings.token ? `<input type="hidden" name="csrf" value="${s.token}">` : ""}
  </form>
  <p class="muted">The session cookie this bank set:</p>
  <pre>Set-Cookie: ${esc(cookieHeader("…"))}</pre>
  <p class="muted">Set at ${s.setAt}. ${settings.sameSite === "unset" ? "Without SameSite, Chrome still sends it on a cross-site POST for the first 2 minutes." : ""}</p>
  ${settings.token ? `<p class="muted">The form above carries a hidden field: <code>&lt;input type="hidden" name="csrf" value="${s.token}"&gt;</code></p>` : ""}
  <form method="post" action="/logout" class="inline"><button class="ghost">Log out</button></form>
  <form method="post" action="/reset" class="inline"><button class="ghost">Reset balance and log</button></form>
</div>`
    : `
<div class="card">
  <h2>You're logged out</h2>
  <form method="post" action="/login"><button>Log in as Alice</button></form>
</div>`;
  send(res, layout({
    site: "bank",
    brand: "Mini Bank",
    origin: BANK,
    title: "Mini Bank",
    live: true,
    body: `
<div id="live">${live()}</div>
${body}
<p>The attacker's site is <a href="${EVIL}" target="_blank">${EVIL}</a>.</p>
${controls(SCHEMA, settings)}`,
  }));
}

// The balance and the log of every transfer request, refreshed each second.
function live() {
  const rows = attempts
    .map((a) => `<tr><td>${a.time}</td><td>${a.how}</td><td>${esc(a.from)}</td><td>${a.site}</td><td>${a.cookie ? "yes" : "<span class='bad'>no</span>"}</td><td class="${a.ok ? "ok" : "bad"}">${esc(a.result)}</td></tr>`)
    .join("");
  return `<div class="card">
  <h2>Balance: $${account.balance}</h2>
  <table><tr><th>Time</th><th>Request</th><th>Origin / Referer</th><th>Sec-Fetch-Site</th><th>Cookie arrived</th><th>Result</th></tr>${rows || `<tr><td colspan="6" class="muted">No transfers yet.</td></tr>`}</table>
</div>`;
}

// Both the POST form and the old GET link end up here.
function transfer(req, res, data, how) {
  const s = sessionOf(req);
  const amount = Number(data.amount) || 0;
  const attempt = {
    time: time(),
    how: `${how} $${amount} to ${esc(data.to || "?")}`,
    from: req.headers.origin || req.headers.referer || "(none)",
    site: req.headers["sec-fetch-site"] || "-",
    cookie: Boolean(cookies(req).session),
  };
  let refusal = null;
  if (!s) refusal = "Refused: no session cookie came with the request";
  else if (settings.token && data.csrf !== s.token) refusal = "Refused: missing or wrong CSRF token";
  else if (how === "GET" && settings.postOnly) refusal = "Refused: GET can't move money";
  attempts.unshift({ ...attempt, ok: !refusal, result: refusal || "Sent" });
  attempts = attempts.slice(0, 12);
  if (refusal) {
    return send(res, layout({ site: "bank", brand: "Mini Bank", origin: BANK, title: "Refused", body: `<div class="card"><h2>${refusal}</h2><p><a href="/">Back to the bank</a></p></div>` }), {}, 403);
  }
  account.balance -= amount;
  redirect(res, "/");
}

serve("bank", 3003, async (req, res, url) => {
  if (url.pathname === "/") return home(req, res);
  if (url.pathname === "/live") return send(res, live());
  if (url.pathname === "/login" && req.method === "POST") {
    const id = crypto.randomBytes(12).toString("hex");
    sessions.set(id, { token: crypto.randomBytes(16).toString("hex"), setAt: time() });
    return redirect(res, "/", { "set-cookie": cookieHeader(id) });
  }
  if (url.pathname === "/logout" && req.method === "POST") {
    return redirect(res, "/", { "set-cookie": "session=; Path=/; Max-Age=0" });
  }
  if (url.pathname === "/reset" && req.method === "POST") {
    account.balance = 1000;
    attempts = [];
    return redirect(res, "/");
  }
  if (url.pathname === "/transfer" && req.method === "POST") return transfer(req, res, await form(req), "POST");
  if (url.pathname === "/transfer") return transfer(req, res, Object.fromEntries(url.searchParams), "GET");
  if (url.pathname === "/controls" && req.method === "POST") {
    applyControls(SCHEMA, settings, await form(req));
    // Re-issue the cookie, so the new SameSite value applies straight away.
    const s = sessionOf(req);
    if (s) sessions.get(s.id).setAt = time();
    return redirect(res, "/", s ? { "set-cookie": cookieHeader(s.id) } : {});
  }
  send(res, "Not found", {}, 404);
});

// ---------------------------------------------------------------- evil

// The same page also answers on http://evil.bank.localhost:4003. That name
// is a subdomain of bank.localhost, so it's the same site, and SameSite
// doesn't stop it at all.
serve("evil", 4003, (req, res, url) => {
  if (url.pathname !== "/") return send(res, "Not found", {}, 404);
  const origin = `http://${req.headers.host}`;
  const formHtml = `<form method="POST" action="${BANK}/transfer">
  <input type="hidden" name="to" value="mallory">
  <input type="hidden" name="amount" value="100">
  <button>Claim prize (form POST)</button>
</form>`;
  const link = `${BANK}/transfer?to=mallory&amount=100`;
  send(res, layout({
    site: "evil",
    brand: "Totally Legit Prizes",
    origin,
    title: "You've won!",
    body: `
<div class="card">
  <h2>Congratulations, you've won $100!</h2>
  <p class="muted">Each button sends Mini Bank a "send $100 to mallory" request in a different way. Keep the bank tab open next to this one to watch the log.</p>
</div>
<div class="card">
  <h3>1. A hidden form that posts to the bank</h3>
  ${formHtml}
  <pre>${esc(formHtml)}</pre>
  <p class="muted">A real attack submits it from script as soon as the page loads, so there's nothing to click.</p>
</div>
<div class="card">
  <h3>2. A link to the bank's old GET endpoint</h3>
  <p><a href="${esc(link)}">Claim prize (link, GET)</a></p>
  <pre>${esc(link)}</pre>
</div>
<div class="card">
  <h3>3. An image that points at the same GET endpoint</h3>
  <p><button id="img">Show the prize picture (img GET)</button> <span id="img-box"></span></p>
  <pre>${esc(`<img src="${link}">`)}</pre>
  <p class="muted">Nothing changes on this page. Check the bank's log.</p>
</div>
<script>
  document.getElementById("img").onclick = () => {
    const img = new Image(1, 1);
    img.src = ${JSON.stringify(link)} + "&t=" + Date.now();
    document.getElementById("img-box").replaceChildren(img);
  };
</script>`,
  }));
});
