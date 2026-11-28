// The XSS lab for ../../01-xss.md, with the CSP fix from ../../02-csp.md.
// Run:  npm start   (nothing to install)
// Then open http://bank.localhost:3001 and http://evil.localhost:4001

const crypto = require("node:crypto");
const { serve, cookies, form, esc, send, json, redirect, controls, applyControls, layout } = require("../common");

const BANK = "http://bank.localhost:3001";
const EVIL = "http://evil.localhost:4001";

// Every defense starts off, so each attack works the first time you try it.
const SCHEMA = [
  { key: "escape", label: "Escape output", help: "textContent instead of innerHTML, and HTML-escaping on the server" },
  { key: "httpOnly", label: "HttpOnly session cookie", help: "page script can no longer read it from document.cookie" },
  { key: "csp", label: "CSP: script-src 'nonce-…'", help: "injected <script> tags and on* attributes are refused" },
  { key: "checkOrigin", label: "Check event.origin", help: "the widget ignores messages from other sites" },
  { key: "frameAncestors", label: "CSP: frame-ancestors 'none'", help: "other sites can't load the widget in an iframe" },
  { key: "coop", label: "Cross-Origin-Opener-Policy: same-origin", help: "a site that opens the widget in a popup loses its handle on it" },
];
const settings = Object.fromEntries(SCHEMA.map((s) => [s.key, false]));

// The stored comments, kept in memory. Restart the server to reset them.
let comments = [{ author: "Bob", body: "Great rates this month!" }];

// The payloads offered on the pages, so nobody has to type them on stage.
const SCRIPT_PAYLOAD = `<script>alert(document.cookie)</script>`;
const IMG_PAYLOAD = `<img src=x onerror="alert(document.cookie)">`;

// ---------------------------------------------------------------- the bank

function bankHeaders(nonce) {
  const csp = [];
  if (settings.csp) csp.push(`script-src 'nonce-${nonce}'`, "object-src 'none'", "base-uri 'none'");
  if (settings.frameAncestors) csp.push("frame-ancestors 'none'");
  const headers = {};
  if (csp.length) headers["content-security-policy"] = csp.join("; ");
  if (settings.coop) headers["cross-origin-opener-policy"] = "same-origin";
  return headers;
}

// Every bank page (re)sets Alice's session cookie, so a change to the
// HttpOnly switch takes effect on the next page load.
function sessionCookie(req) {
  const id = cookies(req).session || "alice-" + crypto.randomBytes(6).toString("hex");
  return `session=${id}; Path=/; SameSite=Lax${settings.httpOnly ? "; HttpOnly" : ""}`;
}

function bankPage(req, res, title, body) {
  const nonce = crypto.randomBytes(16).toString("base64");
  const html = layout({ site: "bank", brand: "Mini Bank", origin: BANK, title, body: body(nonce), nonce });
  send(res, html, { ...bankHeaders(nonce), "set-cookie": sessionCookie(req) });
}

const nav = `<p><a href="/">Home</a> · <a href="/comments">Comments</a> · <a href="/search">Search</a> · <a href="/welcome">Welcome</a> · <a href="/widget">Widget</a></p>`;

function home(req, res) {
  bankPage(req, res, "Mini Bank", () => `
<div class="card">
  <h2>Welcome back, Alice</h2>
  <p>You're logged in. Your session cookie is set on every page, so an injected <code>alert(document.cookie)</code> can show it.</p>
  <p>Four pages, one for each way script gets in:</p>
  <ul>
    <li><a href="/comments">Comments</a>: <b>stored</b> XSS. The payload is saved and runs for everyone who opens the page.</li>
    <li><a href="/search">Search</a>: <b>reflected</b> XSS. The payload is in a link, and the server copies it into the page.</li>
    <li><a href="/welcome">Welcome</a>: <b>DOM-based</b> XSS. The payload is after the <code>#</code>, and the server never sees it.</li>
    <li><a href="/widget">Widget</a>: a <b>postMessage</b> listener that trusts any sender.</li>
  </ul>
  <p>The attacker's site is <a href="${EVIL}" target="_blank">${EVIL}</a>.</p>
</div>
${controls(SCHEMA, settings)}`);
}

// Stored: comments come from /api/comments as JSON, and the page renders
// them in the browser, the way a React app with dangerouslySetInnerHTML would.
function commentsPage(req, res) {
  const sink = settings.escape ? "li.textContent = comment.body;" : "li.innerHTML = comment.body;";
  bankPage(req, res, "Comments", (nonce) => `
${nav}
<div class="card">
  <h2>Comments</h2>
  <ul id="list"></ul>
  <p class="muted">This page renders each comment with:</p>
  <pre>${esc(sink)}</pre>
</div>
<form class="card" method="post" action="/comments">
  <h3>Post a comment as Mallory</h3>
  <textarea name="body" rows="3" id="body"></textarea>
  <p>Fill in a payload:
    <button type="button" class="ghost" data-payload="${esc(SCRIPT_PAYLOAD)}">${esc(SCRIPT_PAYLOAD)}</button>
    <button type="button" class="ghost" data-payload="${esc(IMG_PAYLOAD)}">${esc(IMG_PAYLOAD)}</button>
  </p>
  <button>Post</button>
</form>
<form method="post" action="/comments/clear"><button class="ghost">Clear comments</button></form>
<script nonce="${nonce}">
  for (const b of document.querySelectorAll("[data-payload]")) {
    b.addEventListener("click", () => (document.getElementById("body").value = b.dataset.payload));
  }
  fetch("/api/comments").then((r) => r.json()).then((list) => {
    for (const comment of list) {
      const li = document.createElement("li");
      ${sink}
      document.getElementById("list").append(li);
    }
  });
</script>`);
}

// Reflected: the server pastes the search term straight into the HTML. A
// <script> tag runs here, unlike with innerHTML, because the parser reads
// it as part of the page.
function searchPage(req, res, url) {
  const q = url.searchParams.get("q") || "";
  const shown = settings.escape ? esc(q) : q;
  const code = settings.escape ? "`<p>Results for: ${esc(q)}</p>`" : "`<p>Results for: ${q}</p>`";
  bankPage(req, res, "Search", () => `
${nav}
<form class="card" method="get" action="/search">
  <h2>Search offers</h2>
  <input type="text" name="q" value="${esc(q)}">
  <p><button>Search</button></p>
</form>
<div class="card">
  ${q ? `<p>Results for: ${shown}</p><p class="muted">No offers match.</p>` : `<p class="muted">Type something to search.</p>`}
  <p class="muted">The server builds this part of the page with:</p>
  <pre>${esc(code)}</pre>
</div>`);
}

// DOM-based: the page's own script reads location.hash. Nothing after the
// # is sent to the server, so the terminal log never shows the payload.
function welcomePage(req, res) {
  const sink = settings.escape ? "textContent" : "innerHTML";
  bankPage(req, res, "Welcome", (nonce) => `
${nav}
<div class="card">
  <h2 id="hello"></h2>
  <p class="muted">The page's script does this with whatever comes after the <code>#</code> in the address:</p>
  <pre>hello.${sink} = "Welcome back, " + decodeURIComponent(location.hash.slice(1));</pre>
  <p>Try <a href="/welcome#Alice">/welcome#Alice</a>.</p>
</div>
<script nonce="${nonce}">
  const hello = document.getElementById("hello");
  hello.${sink} = "Welcome back, " + (decodeURIComponent(location.hash.slice(1)) || "friend");
</script>`);
}

// postMessage: the widget shows whatever message it's sent.
function widgetPage(req, res) {
  const check = settings.checkOrigin ? `\n    if (event.origin !== "${BANK}") return;` : "";
  const sink = settings.escape ? "textContent" : "innerHTML";
  const listener = `addEventListener("message", (event) => {${check}
    document.getElementById("out").${sink} = event.data;
  });`;
  bankPage(req, res, "Widget", (nonce) => `
${nav}
<div class="card">
  <h2>Notifications widget</h2>
  <p>Latest message: <span id="out" class="muted">(none yet)</span></p>
  <p class="muted">The widget listens with:</p>
  <pre>${esc(listener)}</pre>
</div>
<script nonce="${nonce}">
  ${listener}
</script>`);
}

serve("bank", 3001, async (req, res, url) => {
  if (url.pathname === "/") return home(req, res);
  if (url.pathname === "/comments" && req.method === "POST") {
    const { body } = await form(req);
    if (body) comments.push({ author: "Mallory", body });
    return redirect(res, "/comments");
  }
  if (url.pathname === "/comments") return commentsPage(req, res);
  if (url.pathname === "/comments/clear" && req.method === "POST") {
    comments = [];
    return redirect(res, "/comments");
  }
  if (url.pathname === "/api/comments") return json(res, comments);
  if (url.pathname === "/search") return searchPage(req, res, url);
  if (url.pathname === "/welcome") return welcomePage(req, res);
  if (url.pathname === "/widget") return widgetPage(req, res);
  if (url.pathname === "/controls" && req.method === "POST") {
    applyControls(SCHEMA, settings, await form(req));
    return redirect(res, "/");
  }
  send(res, "Not found", {}, 404);
});

// ---------------------------------------------------------------- evil

// In the widget's iframe, document.cookie comes back empty: a frame from
// another site is a third-party context, and Alice's Lax cookie isn't sent
// there. In the popup it's first-party, so the cookie shows.
const MESSAGE_PAYLOAD = `<img src=x onerror="alert('Running on ' + location.origin + '\\ndocument.cookie: ' + document.cookie)">`;

serve("evil", 4001, (req, res, url) => {
  if (url.pathname !== "/") return send(res, "Not found", {}, 404);
  const reflected = `${BANK}/search?q=${encodeURIComponent(IMG_PAYLOAD)}`;
  const dom = `${BANK}/welcome#${encodeURIComponent(IMG_PAYLOAD)}`;
  send(res, layout({
    site: "evil",
    brand: "Totally Legit Prizes",
    origin: EVIL,
    title: "You've won!",
    body: `
<div class="card">
  <h2>Three prizes are waiting for you</h2>
  <p class="muted">Each prize is a different way to get script into Mini Bank. Stored XSS isn't here, because it needs no attacker site at all: Mallory just posts the payload as a comment.</p>
</div>
<div class="card">
  <h3>1. Reflected</h3>
  <p><a href="${esc(reflected)}">Search Mini Bank for your prize</a></p>
  <pre>${esc(reflected)}</pre>
</div>
<div class="card">
  <h3>2. DOM-based</h3>
  <p><a href="${esc(dom)}">Open your personal welcome</a></p>
  <pre>${esc(dom)}</pre>
</div>
<div class="card">
  <h3>3. postMessage</h3>
  <p>Both buttons send the widget this message:</p>
  <pre>${esc(MESSAGE_PAYLOAD)}</pre>
  <p><button id="frame">Send it to the widget in an iframe</button> <button id="popup">Send it to the widget in a popup</button></p>
  <p id="status" class="muted"></p>
  <div id="frame-box"></div>
</div>
<script>
  const WIDGET = ${JSON.stringify(BANK + "/widget")};
  const PAYLOAD = ${JSON.stringify(MESSAGE_PAYLOAD)};
  const status = document.getElementById("status");

  // Route 1: embed the widget, then message the frame's window.
  document.getElementById("frame").onclick = () => {
    const frame = document.createElement("iframe");
    frame.src = WIDGET;
    frame.width = 760;
    frame.height = 320;
    frame.onload = () => {
      frame.contentWindow.postMessage(PAYLOAD, "*");
      status.textContent = "Message sent to the iframe.";
    };
    document.getElementById("frame-box").replaceChildren(frame);
  };

  // Route 2: open the widget as a popup, give it a second to load, then
  // message it. With COOP on, the handle already reports closed by then.
  document.getElementById("popup").onclick = () => {
    const win = open(WIDGET, "widget", "width=820,height=520");
    setTimeout(() => {
      if (win.closed) {
        status.textContent = "win.closed is true: this page lost its handle on the popup, so the message can't reach it.";
        return;
      }
      win.postMessage(PAYLOAD, "*");
      status.textContent = "Message sent to the popup.";
    }, 1000);
  };
</script>`,
  }));
});
