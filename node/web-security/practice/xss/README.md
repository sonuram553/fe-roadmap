# XSS lab

A runnable version of the [XSS note](../../01-xss.md), with the CSP fix from the [CSP note](../../02-csp.md). Mini Bank has four pages, one for each way script gets in. Totally Legit Prizes is the attacker's site.

```bash
cd node/web-security/practice/xss
npm start
```

Open http://bank.localhost:3001 first, so Alice gets her session cookie. Then open http://evil.localhost:4001 in another tab.

## The attacks

**Stored.** On the bank's Comments page, fill in the `<script>` payload and post it. Nothing happens, because a script tag added with innerHTML never runs. Now post the `<img onerror>` payload. An alert shows Alice's cookie, `session=alice-…`, and it will show for everyone who opens the page from now on.

**Reflected.** On the evil site, click "Search Mini Bank for your prize". The payload is in the link's `?q=`, the server copies it into the page, and the alert fires. Try `/search?q=<script>alert(document.cookie)</script>` on the bank as well. A script tag does run here, because the server wrote it into the HTML and the parser reads it as part of the page.

**DOM-based.** On the evil site, click "Open your personal welcome". The payload is after the `#`, and the bank's own script puts it into the page with innerHTML. Look at the terminal: it shows `GET /welcome` with nothing after it. The server never saw the payload, so nothing on the server could have filtered it.

**postMessage.** On the evil site, try both buttons. Both alerts start with `Running on http://bank.localhost:3001`, so the evil page got its code running on the bank. The iframe's alert shows an empty `document.cookie`. A frame from another site is a third-party context, and Alice's `SameSite=Lax` cookie isn't available there. The popup is an ordinary first-party window, so its alert shows the cookie.

## The defenses

Switch them on one at a time in the lab controls on the bank's home page, and run the attacks again.

**Escape output** stops all four. Each page shows the line of code it renders with, so you can watch `innerHTML` turn into `textContent`.

**HttpOnly session cookie** stops none of them. The alerts still fire, but they're empty, because script can no longer read the cookie. The attacker's code is still running on the bank.

**CSP** stops all four, and the console says why:

```
Executing inline event handler violates the following Content Security Policy directive 'script-src 'nonce-…''.
```

**Check event.origin** stops only the postMessage attack.

**frame-ancestors 'none'** stops the iframe route. The popup route still works.

**COOP: same-origin** stops the popup route. The evil page reports `win.closed is true`: it lost its handle on the popup, so it has nothing to send the message to. The iframe route still works, which is why the widget needs both headers, and the origin check besides.
