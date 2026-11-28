# CORS lab

A runnable version of the [CORS note](../../05-cors.md). Mini Bank's API has two endpoints: `GET /api/me` returns Alice's details, and `POST /api/notes` saves a note on her account. Her session cookie is `SameSite=None`, so the browser sends it with requests from any site. That leaves CORS as the only thing deciding who can read the answers.

```bash
cd node/web-security/practice/cors
npm start
```

Open http://bank.localhost:3005 and log in as Alice. Then open the console page, which runs under three names:

- http://evil.localhost:4005 is an attacker.
- http://evil-bank.localhost:4005 is an attacker who registered a lookalike name.
- http://partner.localhost:4005 is the bank's real partner, which is meant to be allowed.

It's the same page each time, running from a different origin. Keep the bank tab open next to it. Its log shows every request the API received, what the server did, and whether the caller was allowed to read the answer.

**No CORS headers.** This is the starting setting. Every button fails with `TypeError: Failed to fetch`, on all three names. But look at the bank's log. The GET reached the server, and the server sent Alice's details. The `text/plain` POST reached the server too, and the note was saved. CORS didn't stop the requests. It only stopped the page from reading the answers. The JSON POST is the one that never arrived. The log shows only its `OPTIONS` preflight, which got no CORS headers back, so the browser never sent the POST.

**Exact allowlist.** Only partner.localhost can read. The two evil names fail as before.

**Reflect the Origin.** Every name can read Alice's details, and so can the sandboxed iframe. The server copies whatever origin asked into `Access-Control-Allow-Origin`, so the allowlist is everyone.

**endsWith.** evil-bank.localhost can read, because `"evil-bank.localhost".endsWith("bank.localhost")` is true. A check meant for the bank's own subdomains needs the dot: `.endsWith(".bank.localhost")`.

**Allow null.** Button 4 on evil.localhost now reads Alice's details. It runs the request from a sandboxed iframe, and a sandboxed frame sends `Origin: null`. Any site can make one, so allowing `null` allows everyone.
