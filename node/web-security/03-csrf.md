# Cross-Site Request Forgery (CSRF)

**The attacker's request runs as you, without your say-so.** They don't need
to read anything and they don't need a vulnerability on your site — they
just need **your browser to send a request you didn't intend**, riding on
credentials it attaches automatically (cookies).

It works because the browser doesn't know the difference between "the user
clicked submit on this site" and "some other site's form auto-submitted to
this site."

```html
<!-- hosted on evil.com; the victim just has to load this page while logged into bank.com -->
<form action="https://bank.com/transfer" method="POST" id="f">
  <input type="hidden" name="to" value="attacker" />
  <input type="hidden" name="amount" value="10000" />
</form>
<script>document.getElementById("f").submit();</script>
```

**Cookies are attached by destination, not by origin.** The browser's rule
is simple and dumb: *this request is going to `bank.com`, so I'll attach my
`bank.com` cookies.* It never asks who started it. The form lives on
evil.com, the user never saw it, a script submitted it automatically — none
of that changes the address on the envelope.

**And the server has no way to tell.** Here is what actually arrives:

```
POST /transfer HTTP/1.1
Host: bank.com
Cookie: session=abc123        ← real, valid, the victim's own
Content-Type: application/x-www-form-urlencoded

to=attacker&amount=10000
```

So "perfectly authenticated" is literal, not sarcastic. Authentication
answers *who are you*, and the answer is correctly "you." What's missing is
**intent** — did you mean to send this? Cookies alone can't answer that,
which is why every mitigation below adds something a cross-site request
can't produce: a token it can't read, an `Origin` header that gives it away,
or a `SameSite` rule that withholds the cookie in the first place.

**No injection vulnerability on the target site is required**: the payload
lives entirely on the *attacker's* site. All CSRF needs is a state-changing
endpoint that trusts ambient cookies without also verifying the request
actually originated from the app itself.

That is what separates it from [01-xss.md](01-xss.md): there the attacker's *code*
runs in your origin, here only their *request* does.

## Mitigations

- **`SameSite` cookies.** `SameSite` is a cookie setting. It controls
  whether the cookie is sent when a request **starts on a different site**.

  ```
  Set-Cookie: session=abc123; HttpOnly; Secure; SameSite=Lax
  ```

  A *site* is the scheme plus the domain you register, like
  `https://bank.com`. So `app.bank.com` and `api.bank.com` are the same
  site, even though they're different origins. `bank.com` and `evil.com`
  are different sites. The browser checks which site the user was on when
  the request started and compares it with the cookie's site.

  Say you're logged into `bank.com` and then visit `evil.com`:

  - **`Strict`:** the cookie is never sent if the request started on
    another site. Even clicking a link to `bank.com` from an email arrives
    logged out at first. It's the safest setting, but it can annoy users.
  - **`Lax`:** the cookie is sent only when the whole tab navigates to
    `bank.com` with a GET, like clicking a link. It isn't sent with
    `evil.com`'s hidden form POST, an iframe, an `<img>` or a `fetch`.
    Links still arrive logged in, and the forged form above arrives with
    no cookie.
  - **`None`:** the cookie is always sent, and it must also be `Secure`.
    Use it only for cookies that need to work while your site is embedded
    somewhere else, such as widgets or cross-domain sign-in. It makes CSRF
    possible again, so pair it with a CSRF token.

  **If you don't set it**, Chrome and Edge treat the cookie as `Lax`.
  Firefox and Safari don't. They still send the cookie on a cross-site form
  POST, so the example above works there. Always set it yourself.

  **What it doesn't cover.** Same site isn't the same as same origin.
  Another subdomain of yours, like a user-uploads subdomain, counts as the
  same site, so a request from there still gets the cookie. And under
  `Lax`, a GET endpoint that changes data can still be triggered by a link,
  which is another reason a GET should never change anything.

- **CSRF tokens (synchronizer token pattern).** Server generates a random
  token per session (or per form), embeds it in the page, and requires it
  back on the mutating request. An attacker's cross-origin form can't read
  it — same-origin policy blocks them from fetching your page's HTML to
  extract it.

  ```html
  <input type="hidden" name="_csrf" value="{{csrfToken}}" />
  ```

  ```js
  if (req.body._csrf !== req.session.csrfToken) return res.status(403).end();
  ```

- **Check `Origin`/`Referer`** on state-changing requests as a
  belt-and-suspenders layer — reject if it's not your own origin. Not
  sufficient alone (headers can be stripped by some proxies/older
  browsers) but cheap and effective in practice.

- **Custom headers on APIs.** A `fetch`/XHR request that sets a custom
  header (`X-Requested-With`, or any app-specific one) can't be replicated
  by a plain HTML `<form>` — simple forms can only send a fixed set of
  headers. This is why pure JSON APIs called only via `fetch` are
  naturally harder to CSRF than form-based endpoints, though it's not a
  substitute for a real token if you also accept `Content-Type:
  application/x-www-form-urlencoded`.

## Gotchas

- **CORS is not a CSRF defense.** CORS controls whether *JavaScript on
  another origin can read the response* — it says nothing about whether
  the browser sends the request in the first place. A `<form>` POST
  happens regardless of your CORS headers — see [05-cors.md](05-cors.md).
- **CSP is not a CSRF defense either.** Different problem — the request is
  genuine and no script is injected, so there is nothing for
  [02-csp.md](02-csp.md) to block.

---

See [04-clickjacking.md](04-clickjacking.md) for clickjacking — the other way an
attacker gets an action performed as you.
