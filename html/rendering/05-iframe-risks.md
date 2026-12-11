# Iframe security risks: clickjacking, framing and messages

A crook opens a shop down the road from Priya's garden centre. On the wall is a big poster: "Press here for a free cactus". What customers can't see is that the crook has installed one of Priya's real counters right in front of the poster, and made it completely invisible. Customers reach for the poster, and their finger lands on the counter's button. That button says "Delete my account".

Iframes carry risks in two directions. Priya's page can be put inside someone else's page, which is what the crook did. Or Priya's page can have someone else's page inside it, like the payment counter or an ad. §1 to §3 are about the first. §4 covers both directions, and §5 is about the messages a page and its frames send each other. [04-iframe-sandbox.md](04-iframe-sandbox.md) explained the partition between a frame and its page, and the `sandbox` attribute. This note uses the same setup: Chrome 157, made-up `.test` names pointed at a local server, and Priya's shop at `https://priyas-plants.test`.

---

## 1. Clickjacking

This is Priya's account page:

```html
<h2>Your account</h2>
<form method="post" action="/account/delete">
  <button>Delete my account</button>
</form>
```

And this is the crook's page, at `https://free-cactus.test`:

```html
<style>
  .decoy { position: absolute; left: 20px; top: 62px; width: 160px; height: 40px; }
  iframe { position: absolute; left: 10px; top: 0; width: 300px; height: 150px;
           border: 0; opacity: 0.0001; }
</style>
<button class="decoy">Claim your free cactus</button>
<iframe src="https://priyas-plants.test/account"></iframe>
```

The frame comes later in the page, so it's painted on top of the decoy button. Its `opacity` is so low that nothing of it can be seen. It's positioned so that "Delete my account" sits exactly over "Claim your free cactus".

A customer logged in to Priya's shop, then visited the crook's page and clicked the free cactus button. Priya's server logged:

```
GET  /account          cookie: session=cust-42
POST /account/delete   cookie: session=cust-42
```

And the invisible frame now said "Account deleted."

The browser sends a click to whatever is on top at that point. Being invisible doesn't change that. The customer only saw the crook's page, but the click was a real click on Priya's real button, inside Priya's real page, with the customer's real login. Priya's server had no way to tell it apart from a click the customer meant to make.

This attack is called **clickjacking**. It works on any action that takes a click or two: deleting an account, changing a setting, approving a payment, granting another app access.

---

## 2. It needs the frame to be logged in

In §1, Priya's session cookie was set with `SameSite=None; Secure`.

`Secure` means the cookie is only sent over HTTPS, so nobody on the same network, such as a café's Wi-Fi, can copy it out of a request. Chrome only accepts a `SameSite=None` cookie if it's also `Secure`. Without `Secure`, Chrome throws the cookie away when the server sets it, and the customer is never logged in.

Here is the same attack with one change: this time the cookie was set with no `SameSite` attribute at all.

```
GET  /account          cookie: (none)
POST /account/delete   cookie: (none)
```

The frame said "Please log in." The attack failed.

A cookie's `SameSite` attribute decides whether it's sent with requests made while the visitor is on another site. Chrome treats a cookie with no `SameSite` attribute as `SameSite=Lax`. Lax cookies aren't sent with requests from a frame whose top page is on a different site, so Priya's page inside the crook's page wasn't logged in. `SameSite=None` means "send it everywhere", and that's what let the first attack work.

Sites set `SameSite=None` when their pages need to work while framed on other sites: embeddable widgets, single sign-on, comment systems, payment pages. Those are exactly the pages a clickjacker wants. Chrome 157 still sent the `SameSite=None` cookie to the framed page. Safari blocks third-party cookies by default, and Firefox keeps a separate cookie jar for each site the visitor is on, so in those browsers the framed page would usually not be logged in either.

So cookie settings make clickjacking harder, but they're a side effect, not a defence. They don't help a page that's meant to be framed, and they depend on which browser the visitor uses. The real defence is to refuse to be framed at all.

---

## 3. Refusing to be framed

A page can tell the browser which sites are allowed to show it in a frame. Here is the same attack again, with different response headers on `/account`:

```
how /account protected itself                                                 result
----------------------------------------------------------------------------  ---------------
X-Frame-Options: DENY                                                         frame not shown
X-Frame-Options: SAMEORIGIN                                                   frame not shown
CSP: frame-ancestors 'none'                                                   frame not shown
CSP: frame-ancestors 'self' https://partner.test                              frame not shown
X-Frame-Options: ALLOW-FROM https://partner.test                              account deleted
X-Frame-Options: DENY, and CSP: frame-ancestors https://free-cactus.test      account deleted
<meta http-equiv="Content-Security-Policy" content="frame-ancestors 'none'">  account deleted
```

"CSP" there is the `Content-Security-Policy` response header. The last row had no headers at all, only the `<meta>` tag in the page.

There are two headers: an old one and a new one.

**`X-Frame-Options`** is the old one. It has two values that work: `DENY` (never show me in a frame) and `SAMEORIGIN` (only in frames on my own origin). A third value, `ALLOW-FROM`, was meant to allow one named site. Chrome never supported it, so Chrome ignored the whole header, and the attack worked.

**`Content-Security-Policy: frame-ancestors`** is the new one. It takes a list: `'none'`, `'self'`, and any sites you want to allow. It's the right tool when a page should be framed by some sites but not others. When a page sends both headers, `frame-ancestors` wins and `X-Frame-Options` is ignored. In the second-to-last row, `X-Frame-Options: DENY` said no, `frame-ancestors` allowed the crook's site, and the frame was shown.

**Only the header works.** `frame-ancestors` written in a `<meta>` tag was ignored. The CSP spec leaves it out of `<meta>` on purpose. Whether a page may be framed has to be settled before any of the page is used, and a `<meta>` tag is only found once the page is already being parsed.

Notice one more thing in the server logs. In every row, `GET /account` still reached Priya's server, with the cookie. The browser downloads the page and then refuses to show it. So these headers stop clicks on the framed page, but they don't stop the request. A GET request that changes something on the server is still a problem, framed or not.

For most pages, `Content-Security-Policy: frame-ancestors 'self'` is the line to send, with `X-Frame-Options: SAMEORIGIN` beside it for very old browsers. Send them on every page that has a button worth hijacking, not just the login page.

---

## 4. Leaving through the front door

Before these headers existed, pages defended themselves with a few lines of JavaScript, known as **frame busting**:

```html
<script>
  if (top !== self) {
    top.location = self.location.href;
  }
</script>
```

"If I'm inside a frame, replace the whole tab with me." Priya's account page tried it inside the crook's page:

```
account: I am framed, trying to break out
account: SecurityError: Failed to set a named property 'href' on 'Location': The current window does not have permission to navigate the target frame to 'https://priyas-plants.test/account'.
```

The tab stayed on `https://free-cactus.test/`, with the account page still inside it and its button still working. Chrome doesn't let a frame from another origin navigate the top window unless the visitor has clicked inside that frame. Nobody had clicked yet, so the frame buster was blocked. Even in browsers that allowed it, the crook could add `sandbox="allow-scripts allow-forms allow-same-origin"` to the frame. That leaves out `allow-top-navigation`, which blocks the buster again while the buttons keep working ([04-iframe-sandbox.md](04-iframe-sandbox.md) §2). A page can't protect itself with a script that runs inside the attacker's frame. It has to be the header, which the browser checks before the page is shown.

The same rule protects Priya's shop when it's the one doing the framing. An ad on the checkout page, from `https://ads.test`, tried to send the whole tab to the crook's site as soon as it loaded:

```
ad: SecurityError: Failed to set a named property 'href' on 'Location': The current window does not have permission to navigate the target frame to 'https://free-cactus.test/'.
```

The checkout page stayed put. But when a visitor clicked the ad's button, the same line ran and the tab went to `https://free-cactus.test/`. A click inside a frame lets it navigate the top window. If a frame shouldn't be able to take the visitor away even after a click, put it in a `sandbox` without either top-navigation keyword ([04-iframe-sandbox.md](04-iframe-sandbox.md) §3).

---

## 5. `postMessage`: the slot in the glass

Pages on different origins can't touch each other, but they can send messages. `otherWindow.postMessage(data, targetOrigin)` sends a message, and the receiving page gets a `message` event. It's the slot in the garden centre's glass partition, and it's the right way for a page and its frames to talk. It goes wrong in two ways.

**Not checking who sent the message.** Priya's checkout page has a payment frame from `https://pay.test`. When the payment goes through, the frame sends a message, and the checkout shows the receipt:

```js
addEventListener('message', (event) => {
  if (event.data.type === 'paid') {
    document.querySelector('#status').innerHTML = event.data.receipt;
  }
});
```

The crook's page opened Priya's checkout in a new tab. `window.open()` gives back a handle to that tab. The two pages have different origins, so the handle can't reach inside Priya's page: reading `shop.document` throws a `SecurityError`. Sending a message through it is allowed, though. A new tab also gets past §3's defence, because `frame-ancestors` only stops a page from being framed, not from being opened. Once the checkout had loaded, the crook sent its own message:

```js
const shop = window.open('https://priyas-plants.test/checkout');
// …once the checkout has loaded:
shop.postMessage({ type: 'paid', receipt: '<img src=x onerror="...">' }, '*');
```

Priya's checkout, which also logged each message's origin, printed:

```
checkout: message from https://free-cactus.test: {"type":"paid","receipt":"<img src=x onerror=\"console.log('injected script ran on ' + location.host + ', cookie: ' + document.cookie)\">"}
injected script ran on priyas-plants.test, cookie: session=cust-42
```

The handler assumed that only the payment frame would ever send a `paid` message. But any page holding a reference to Priya's window can post to it: a page that opened it, a page it opened (through `window.opener`), any frame inside it, and its parent if it's framed. The message arrived from the crook's site, and its receipt went into `innerHTML`, which ran the crook's code on Priya's site.

The fix is one line at the top of the handler:

```js
if (event.origin !== 'https://pay.test') return;
```

```
checkout: ignored message from https://free-cactus.test
```

`event.origin` is filled in by the browser, so the sender can't fake it. Check it first in every `message` handler. Then treat the data as untrusted anyway, and don't put it into `innerHTML`.

A checkout that no other site should open can also send `Cross-Origin-Opener-Policy: same-origin`. The browser then cuts the link to a cross-origin page that opened it. The crook's `shop` handle reports the tab as closed, and messages sent through it go nowhere.

**Sending to `'*'`.** The second argument to `postMessage()` says which origin the receiving window must have for the message to be delivered. `'*'` means any origin. That's a problem because a frame can move to a different page after you've loaded it. Here the payment frame went from `https://pay.test` to `https://tracker.test`, and then Priya's checkout sent it the customer's details:

```
frame.contentWindow.postMessage({ email: 'customer@example.com', basket: 3 }, '*')
  tracker.test got: {"email":"customer@example.com","basket":3} from https://priyas-plants.test

frame.contentWindow.postMessage({ email: 'customer@example.com', basket: 3 }, 'https://pay.test')
  (nothing arrived)
```

With `'*'`, the customer's email went to whatever page happened to be in the frame at that moment. With `'https://pay.test'`, the browser saw that the frame was no longer on that origin, and dropped the message. It didn't throw an error, so the sending code can't tell. That's fine, because a message that never arrives is the safe outcome. Always name the origin you mean to send to.
