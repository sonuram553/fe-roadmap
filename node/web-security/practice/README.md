# Web security labs

Small runnable versions of the attacks in this folder's notes. Each lab runs two sites on your machine: Mini Bank, the site under attack, and an attacker's site. Every defense starts switched off, so each attack works the first time you try it. Then you switch the defenses on one at a time from the yellow **Lab controls** box on the bank's page, and watch the same attack fail.

There's nothing to install. Each lab is one `server.js` that uses only Node's built-in modules, plus the shared page and cookie helpers in `common.js`.

```bash
cd node/web-security/practice/csrf
npm start
```

| Lab | Note | The bank | The attacker |
|---|---|---|---|
| [xss](xss/README.md) | [01-xss.md](../01-xss.md) | http://bank.localhost:3001 | http://evil.localhost:4001 |
| [csp](csp/README.md) | [02-csp.md](../02-csp.md) | http://bank.localhost:3002 | (only hosts a script) |
| [csrf](csrf/README.md) | [03-csrf.md](../03-csrf.md) | http://bank.localhost:3003 | http://evil.localhost:4003 |
| [clickjacking](clickjacking/README.md) | [04-clickjacking.md](../04-clickjacking.md) | http://bank.localhost:3004 | http://evil.localhost:4004 |
| [cors](cors/README.md) | [05-cors.md](../05-cors.md) | http://bank.localhost:3005 | http://evil.localhost:4005 |

Each lab has its own ports, so all five can run at once, each in its own terminal. Everything is kept in memory: restart a lab to reset it. The terminal logs every request with its `Sec-Fetch-Site` header and whether a cookie came with it.

Chrome sends any name ending in `.localhost` to your own machine, so these addresses work with no setup. It also treats bank.localhost and evil.localhost as two different sites, which the CSRF and clickjacking labs depend on. And it treats them as secure, so `Secure` cookies work over plain http. Everything here was tested in Chrome 158.

These sites are vulnerable on purpose. They listen on 127.0.0.1 only, so other machines on your network can't reach them.

A few demos send a `SameSite=None` cookie to the bank from inside the attacker's page: in an iframe, an image or a `fetch()`. Chrome allows that by default. If you've turned on "Block third-party cookies" in Chrome's settings, those demos show Alice as logged out.
