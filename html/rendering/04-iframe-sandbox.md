# Iframes and the `sandbox` attribute

Priya's plant shop has grown into a garden centre, and other businesses now run counters inside it. A bank runs the payment counter. A map company runs a kiosk that shows the way to the car park. On Saturdays, local growers rent a stall to sell seedlings.

Each counter has its own staff and its own till, and a glass partition separates it from Priya's shop floor. Priya's staff can't reach into the bank's till. The bank's staff can't walk into Priya's stockroom. They can pass notes to each other through a slot in the glass, and that's all.

An `<iframe>` is one of those counters. It puts a whole separate page inside yours, with its own document, its own JavaScript and its own origin. An **origin** is the scheme, host and port of a URL, such as `https://priyas-plants.test`. Pages with the same origin trust each other completely, and pages with different origins don't. The glass partition is the browser's **same-origin policy**.

The `sandbox` attribute is for the counters Priya doesn't trust, like the Saturday stall that anyone can rent. It lets Priya set extra rules for what that counter may do.

The examples below ran in Chrome 157. Priya's shop is at `https://priyas-plants.test`, the payment company at `https://pay.test`, and so on. They're made-up names pointed at a local test server.

---

## 1. The partition: what a frame and its page can reach

Here is a page with three frames. The first is from Priya's own origin. The second is from the payment company. The third is from Priya's own origin again, but sandboxed:

```html
<title>Priya's Plants</title>
<iframe id="own"   src="https://priyas-plants.test/stall"></iframe>
<iframe id="other" src="https://pay.test/stall"></iframe>
<iframe id="boxed" sandbox="allow-scripts" src="https://priyas-plants.test/stall"></iframe>
```

The page tried to read each frame's document through `frame.contentWindow.document`. Each frame tried to read `parent.document.title`.

```
the page reading the frame:
  own     the frame's document
  other   SecurityError: Failed to read a named property 'document' from 'Window':
          Blocked a frame with origin "https://priyas-plants.test" from accessing a cross-origin frame.
  boxed   SecurityError: Failed to read a named property 'document' from 'Window':
          Blocked a frame with origin "https://priyas-plants.test" from accessing a cross-origin frame.

the frame reading the page:
  own     can read parent: Priya's Plants
  other   SecurityError: Failed to read a named property 'document' from 'Window':
          Blocked a frame with origin "https://pay.test" from accessing a cross-origin frame.
  boxed   SecurityError: Failed to read a named property 'document' from 'Window':
          Blocked a frame with origin "null" from accessing a cross-origin frame.
```

**Same origin means no partition.** The first frame and the page could each read and change everything in the other: the DOM, cookies, storage, global variables.

**Different origins means glass.** Neither side could touch the other's document. (`frame.contentDocument` just returns `null` instead of throwing.) What can cross the glass is small: messages sent with `postMessage()`, which [05-iframe-risks.md](05-iframe-risks.md) §5 covers, and a few things such as navigating the other window.

**The sandbox put glass where there wasn't any.** The third frame came from Priya's own server, yet it reported its origin as `"null"`, and it was blocked just like the payment company's frame. That is the heart of what `sandbox` does. The frame's content is treated as coming from nowhere, so it gets none of the trust its URL would normally bring.

---

## 2. What `sandbox` turns off

An empty `sandbox` attribute turns on every restriction at once. Each `allow-` keyword you add lifts one of them. Here, each test was run three times: with no `sandbox` attribute, with `sandbox` (plus `allow-scripts` wherever the test needed a script to run), and with the keyword that allows the action added. Buttons and links in the frame were clicked by a real mouse click.

```
the frame tried to                    no sandbox            sandboxed                  allowed again by
------------------------------------  --------------------  -------------------------  ------------------------------------------
run a script                          ran                   blocked                    allow-scripts
read its own origin                   https://priyas-...    null                       allow-same-origin
use localStorage or document.cookie   worked                SecurityError              allow-same-origin
submit a form                         submitted             blocked                    allow-forms
open a window (window.open, or a      opened                blocked                    allow-popups
  link with target="_blank")
navigate the whole tab (top.location) navigated             SecurityError              allow-top-navigation-by-user-activation
call alert()                          dialog shown          ignored                    allow-modals
```

`allow-scripts` and `allow-same-origin` are the two that matter most, and they do quite different jobs.

**`allow-scripts`** controls whether any JavaScript runs at all: `<script>` tags, `onclick` handlers and `javascript:` links. Without it, the frame is a static page. The form test shows that a sandboxed frame without scripts still isn't fully harmless, though. The user clicked a real Submit button, and only the missing `allow-forms` stopped the form from being sent.

**`allow-same-origin`** controls whether the frame keeps the origin its URL gives it. Without it, the frame gets a unique origin of its own, shown as `"null"`. It can't read the cookies or storage of the site it was loaded from, and any request it makes says it came from `null`. In the garden centre, this is the stall with no company name on it. Whatever the stall's staff do, they can't do it on anyone's account.

---

## 3. Popups and leaving the page

Two of the keywords come in pairs, and the difference matters.

**`allow-popups` passes the sandbox on.** A window opened from a sandboxed frame is sandboxed too:

```
sandbox="allow-scripts allow-popups"                                     popup's origin: null
sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"      popup's origin: https://priyas-plants.test
```

The first popup was as restricted as the frame that opened it. That's the safe default, but it breaks a common case: an ad, or a payment counter, that opens an ordinary page in a new tab. `allow-popups-to-escape-sandbox` lets the new window be a normal page.

**`allow-top-navigation-by-user-activation` needs a click.** Navigating the top window means replacing Priya's whole page with somewhere else, sending the customer out through the front door. The frame tried `top.location.href = '/moved'`, once with no click and once from a click handler:

```
allow-top-navigation-by-user-activation, no click     SecurityError
allow-top-navigation-by-user-activation, after click  navigated
allow-top-navigation, no click                        navigated
```

Plain `allow-top-navigation` let a script redirect the whole tab the moment the frame loaded, with no click at all. That's exactly what a bad ad wants to do. Chrome blocks it for an ordinary cross-origin frame unless the user clicked ([05-iframe-risks.md](05-iframe-risks.md) §4), so plain `allow-top-navigation` gives a sandboxed frame more power than an unsandboxed one has. If a frame needs to send the user somewhere, use the `-by-user-activation` version.

---

## 4. The two keywords never to combine for your own content

`allow-scripts` together with `allow-same-origin` is fine for content from another origin. For content from your own origin, it's the same as having no sandbox at all.

Say Priya shows customer reviews in a sandboxed frame, and one review contains a script. The review is served from Priya's own site:

```html
<iframe sandbox="allow-scripts allow-same-origin" src="/review/17"></iframe>
```

```html
<!-- /review/17 -->
<p>Lovely plant, five stars.</p>
<script>
  console.log('review: sandbox attribute is ' + JSON.stringify(frameElement.getAttribute('sandbox')));
  console.log('review: parent cookie is ' + JSON.stringify(parent.document.cookie));
  try { alert('hello from the review'); } catch (e) {}
  if (frameElement.hasAttribute('sandbox')) {
    frameElement.removeAttribute('sandbox');
    location.reload();
  }
</script>
```

The console, in order:

```
An iframe which has both allow-scripts and allow-same-origin for its sandbox attribute can escape its sandboxing.
review: sandbox attribute is "allow-scripts allow-same-origin"
review: parent cookie is "session=priya-42"
Ignored call to 'alert()'. The document is sandboxed, and the 'allow-modals' keyword is not set.
review: sandbox attribute is null
review: parent cookie is "session=priya-42"
```

After that last line, the alert dialog appeared.

The first line is Chrome's own warning, logged before the review even ran. Then the review read Priya's session cookie straight away. It could do that because `allow-same-origin` made it same-origin with the page, and same origin means no glass (§1). Its first `alert()` was ignored, so at that point the sandbox was still partly working.

Then the script found its own `<iframe>` element through `frameElement`, removed the `sandbox` attribute, and reloaded itself. Sandbox rules are fixed when a frame loads a page, so after the reload, the frame had no sandbox at all. The second run's `alert()` went straight through.

The combination is safe when the frame's content has a different origin. Then `allow-same-origin` only gives the frame its own cookies and storage, and the glass between it and the page stays in place.

---

## 5. Untrusted content belongs on another origin

The sandbox only applies while the content is inside your `<iframe>`. If a customer's uploaded file is served from Priya's own origin, anyone can open its URL directly in a tab. Then there's no iframe, no sandbox, and the file runs as Priya's site.

```
/upload/care.html opened directly:
  upload script ran, origin https://priyas-plants.test
```

A response header can apply the sandbox however the page is opened:

```
Content-Security-Policy: sandbox
```

```
/upload/care.html opened directly, with that header:
  Blocked script execution in 'https://priyas-plants.test/upload/care.html?csp' because the document's frame is sandboxed and the 'allow-scripts' permission is not set.
```

The CSP `sandbox` directive takes the same `allow-` keywords as the attribute. It's a good second layer for any URL that serves files users have uploaded.

The stronger fix is to keep user content off your origin altogether. That's why Google serves user files from `googleusercontent.com`, and CodePen runs your pens on `cdpn.io`. Even if a sandbox is set up wrongly one day, content on a separate domain is still behind the glass, because its origin is different.

---

## 6. `allow` is a different switch

`sandbox` takes abilities away from a frame. The `allow` attribute gives abilities to it. It controls the powerful browser features, such as the camera, the microphone, location, fullscreen, the clipboard and payments, through a mechanism called **Permissions Policy**. A frame from another origin gets none of these unless the page grants them.

The map kiosk tried to get the visitor's location, with location permission already granted for both origins:

```
<iframe src="https://maps.test/map">
  allowsFeature(geolocation) = false, camera = false
  geolocation error 1 Geolocation has been disabled in this document by permissions policy.

<iframe allow="geolocation" src="https://maps.test/map">
  allowsFeature(geolocation) = true, camera = false
  got position
```

Without `allow`, the map couldn't even ask. With `allow="geolocation"`, it got the position. It still couldn't use the camera, which was never granted.

The two attributes are set separately, and a frame can have both. `sandbox` decides which ordinary things a frame may do, such as run scripts or submit forms. `allow` decides which powerful features it may ask the user for.
