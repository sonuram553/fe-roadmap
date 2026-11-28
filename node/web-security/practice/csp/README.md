# CSP lab

A runnable version of the [CSP note](../../02-csp.md). The page has an XSS bug on purpose: whatever is in `?q=` goes into it unescaped. CSP is the safety net, so the question is what each policy still stops.

```bash
cd node/web-security/practice/csp
npm start
```

Open http://bank.localhost:3002 and click **Reload with the injected payload**. The table at the top has a row for each script on the page. Two are the bank's own: an inline `<script>` and an inline `onerror` attribute. Four come from the payload: an inline `<script>`, an `onerror` attribute, a `<script src>` from evil.localhost, and a `fetch()` to evil.localhost. Then pick another policy in the lab controls, apply it, and load the payload again. The violation log fills in from the reports Chrome sends to `/csp-report`.

What each policy did in Chrome 158:

**No CSP.** All six ran.

**`script-src 'self'`.** Nothing inline ran, including the bank's own script. Only script files from the bank's own origin are allowed. That's also why the lab keeps its helper code in a file, `/app.js`.

**`'self' 'unsafe-inline'`.** Everything inline ran again, including the injected script. Only `evil.js` was blocked, because it comes from another origin. This is why `'unsafe-inline'` cancels most of what CSP is for.

**Nonce.** The bank's inline script ran, because it carries the nonce. All four injected scripts were blocked. So was the bank's own `onerror` attribute: a nonce goes on a `<script>` tag, and an attribute has no tag to put it on. Reload a few times and watch the nonce in the header change.

**Hash.** The same result as the nonce, but the header is the same on every reload. Change one character of `OWN_INLINE` in `server.js`, restart, and the bank's own script stops running too.

**`'unsafe-inline'` plus `connect-src 'self'`.** The injected script ran, but its `fetch()` to evil.localhost was blocked. This is the second lock. `connect-src` covers `fetch()`, XHR and WebSockets. Images and form posts have their own directives, which is why the note sets `img-src` and `form-action` as well.

**Report-Only.** Everything ran, and the log still lists every violation. This is how you try a policy on real traffic before you enforce it.
