// Shared helpers for the web-security labs in this folder.
//
// Every lab runs two servers on your machine: the bank (the site being
// attacked) and evil (the attacker's site). Chrome sends any name ending in
// .localhost to 127.0.0.1, so http://bank.localhost and http://evil.localhost
// work with no setup, and Chrome treats them as two different sites. It also
// treats them as secure, so Secure cookies work over plain http.

const http = require("node:http");

function cookies(req) {
  const out = {};
  for (const part of (req.headers.cookie || "").split(/;\s*/)) {
    const i = part.indexOf("=");
    if (i > 0) out[part.slice(0, i)] = decodeURIComponent(part.slice(i + 1));
  }
  return out;
}

function body(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
  });
}

async function form(req) {
  return Object.fromEntries(new URLSearchParams(await body(req)));
}

function esc(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function send(res, html, headers = {}, status = 200) {
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", ...headers });
  res.end(html);
}

function json(res, data, headers = {}, status = 200) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(JSON.stringify(data, null, 2));
}

function redirect(res, to, headers = {}) {
  res.writeHead(303, { location: to, ...headers });
  res.end();
}

function time() {
  return new Date().toTimeString().slice(0, 8);
}

// Starts one server and logs each request to the terminal, with the two
// headers that say where a request came from and whether a cookie came along.
// It listens on 127.0.0.1 only: these sites are vulnerable on purpose, so
// other machines on your network shouldn't reach them.
function serve(name, port, handler) {
  http
    .createServer(async (req, res) => {
      const url = new URL(req.url, `http://${req.headers.host}`);
      if (url.pathname === "/favicon.ico") {
        res.writeHead(404);
        return res.end();
      }
      if (url.pathname !== "/live") {
        const site = req.headers["sec-fetch-site"] || "-";
        const cookie = req.headers.cookie ? "cookie: yes" : "cookie: no";
        console.log(`${time()}  ${name.padEnd(5)} ${req.method.padEnd(7)} ${(url.pathname + url.search).slice(0, 60).padEnd(60)} ${site.padEnd(12)} ${cookie}`);
      }
      try {
        await handler(req, res, url);
      } catch (err) {
        console.error(err);
        res.writeHead(500);
        res.end(String(err));
      }
    })
    .listen(port, "127.0.0.1", () => console.log(`${name.padEnd(5)} listening on port ${port}`));
}

// The lab controls panel. `schema` lists the switches; each is a checkbox, or
// a list of radio options when it has `options`. It posts to /controls with
// a plain Apply button, so it works even when the page's CSP blocks inline
// event handlers.
function controls(schema, settings) {
  const rows = schema.map((s) => {
    if (!s.options) {
      return `<label class="row"><input type="checkbox" name="${s.key}" ${settings[s.key] ? "checked" : ""}> <b>${esc(s.label)}</b>${s.help ? ` <span class="muted">${esc(s.help)}</span>` : ""}</label>`;
    }
    const opts = s.options
      .map(([value, label]) => `<label class="row opt"><input type="radio" name="${s.key}" value="${esc(value)}" ${settings[s.key] === value ? "checked" : ""}> ${label}</label>`)
      .join("");
    return `<fieldset><legend><b>${esc(s.label)}</b></legend>${opts}</fieldset>`;
  });
  return `<form class="card controls" method="post" action="/controls">
  <h3>Lab controls <span class="muted">(not part of the bank: these switch its defenses on and off)</span></h3>
  ${rows.join("\n  ")}
  <button>Apply</button>
</form>`;
}

function applyControls(schema, settings, data) {
  for (const s of schema) settings[s.key] = s.options ? data[s.key] ?? settings[s.key] : data[s.key] === "on";
}

const CSS = `
:root { --ink:#1b2333; --muted:#5b6475; --line:#d9dde5; --bg:#f4f6f9; --card:#fff; --accent:#1f4fd1; --ok:#137333; --bad:#c5221f; }
body.evil { --ink:#f5e9e9; --muted:#c9a3a3; --line:#5e2b2b; --bg:#1d0d0e; --card:#2b1415; --accent:#d93030; --ok:#6fdc8c; --bad:#ff8a80; }
* { box-sizing:border-box; }
body { margin:0; font:15px/1.5 system-ui, -apple-system, sans-serif; color:var(--ink); background:var(--bg); }
header { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:baseline; gap:4px 16px; padding:12px 24px; background:var(--accent); color:#fff; }
header b { font-size:18px; }
header code { font-size:13px; opacity:.9; }
main { max-width:880px; margin:24px auto; padding:0 16px; }
h2 { margin:0 0 8px; font-size:20px; } h3 { margin:0 0 8px; font-size:16px; }
.card { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:16px 18px; margin-bottom:16px; }
.controls { border:2px dashed #b88a00; background:#fff8e1; color:#4a3700; --muted:#7a6530; }
.controls fieldset { border:0; padding:0; margin:8px 0; }
.controls .row { display:block; margin:4px 0; }
.controls .opt { margin-left:20px; }
.muted { color:var(--muted); font-weight:normal; font-size:13px; }
code, pre, textarea, input[type=text] { font:13px ui-monospace, Menlo, monospace; }
pre, .code { background:rgba(127,127,127,.12); border-radius:6px; padding:8px 10px; white-space:pre-wrap; word-break:break-all; margin:8px 0; }
textarea, input[type=text] { width:100%; padding:6px 8px; border:1px solid var(--line); border-radius:6px; background:var(--card); color:var(--ink); }
button { font:inherit; padding:6px 14px; border-radius:6px; border:0; background:var(--accent); color:#fff; cursor:pointer; }
button.ghost { background:transparent; color:var(--accent); border:1px solid var(--accent); }
a { color:var(--accent); } body.evil a { color:#ffb3b3; }
table { border-collapse:collapse; width:100%; }
th, td { text-align:left; padding:4px 8px; border-bottom:1px solid var(--line); font-size:13px; vertical-align:top; }
.ok { color:var(--ok); font-weight:600; } .bad { color:var(--bad); font-weight:600; }
.inline { display:inline; }
`;

// One page on either site. `site` is "bank" or "evil" and picks the colours.
// Pass `nonce` when the page sends a CSP, so this script tag carries it too.
// Pass `live: true` to refresh the element with id="live" from /live every second.
function layout({ site, brand, origin, title, body, nonce, live, headExtra = "" }) {
  const n = nonce ? ` nonce="${nonce}"` : "";
  const poll = live
    ? `<script${n}>setInterval(async () => { const r = await fetch("/live"); document.getElementById("live").innerHTML = await r.text(); }, 1000);</script>`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style${n}>${CSS}</style>
${headExtra}
</head>
<body class="${site}">
<header><b>${esc(brand)}</b><code>${esc(origin)}</code></header>
<main>
${body}
</main>
${poll}
</body>
</html>`;
}

module.exports = { cookies, body, form, esc, send, json, redirect, time, serve, controls, applyControls, layout };
