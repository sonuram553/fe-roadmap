# CSRF lab

A runnable version of the [CSRF note](../../03-csrf.md). Mini Bank has one account, Alice's, with $1000 in it. The evil site has three "claim your prize" buttons, and each one asks the bank, in a different way, to send $100 to Mallory.

```bash
cd node/web-security/practice/csrf
npm start
```

Open http://bank.localhost:3003 and log in as Alice. Then open http://evil.localhost:4003 in another tab. Keep the bank tab where you can see it. Its log updates every second, and for each transfer request it shows where the request came from, the `Sec-Fetch-Site` header, whether the session cookie arrived, and what the bank did.

**SameSite=None.** This is the starting setting. All three buttons work: the form POST, the link and the hidden image each move $100. The log shows `cross-site` with the cookie attached.

**Lax.** The form POST is refused with "no session cookie came with the request", and so is the image. The link still works, because Lax sends the cookie on a top-level GET navigation. This is why a GET must never change data.

**Strict.** All three are refused. Now open the evil page at http://evil.bank.localhost:4003 instead and click the form button. The money moves. That name is a subdomain of bank.localhost, so the log says `same-site`, and SameSite doesn't apply. A subdomain you don't fully control, like one that hosts your users' content, can attack you even under Strict.

**Not set.** Chrome treats a cookie with no SameSite as Lax, with one exception: for two minutes after the cookie is set, Chrome still sends it on a cross-site POST. Apply this setting, which sets the cookie again, and the form POST works. Wait two minutes and it's refused. The bank shows when the cookie was set.

**Require a CSRF token.** Go back to None and tick this. Every request from the evil site is refused with "missing or wrong CSRF token", from both names, while the bank's own transfer form still works. The evil page can make the browser send the cookie, but it can't read the bank's page, so it can't learn the token.

**Only POST can move money.** With Lax and this ticked, the link is refused too.
