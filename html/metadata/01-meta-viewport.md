# The viewport meta tag

Priya is having the bakery's menu painted on the side wall of the shop. Before starting, the painter asks one question: how wide is the wall? Everything else follows from the answer. On a wide wall the painter uses long lines of large letters. On a narrow wall the same words wrap into shorter lines, and the menu gets taller.

Customers read the wall through a small window. If the menu was painted for a wide wall, a customer has to stand well back to see all of it, and from there the letters are too small to read. They can step up to the glass to read one part, but then they only see a corner of the menu.

A phone browser is in the painter's position on every page. Before it can lay a page out, it needs a width to lay it out at. The phone's screen is the small window. The viewport meta tag is where the page answers the painter's question:

```html
<meta name="viewport" content="width=device-width, initial-scale=1">
```

If the page doesn't answer, the phone guesses, and it guesses a wide wall.

All the output below comes from Chrome 157 emulating a phone whose screen is 412 CSS pixels wide.

---

## 1. Without the tag

Priya's page, with one media query meant for phones:

```html
<style>
  body { margin: 0; font: 16px/1.4 sans-serif }
  @media (max-width: 600px) { h1 { color: red } }
</style>
<h1>Priya's Bakery</h1>
<p>Fresh bread every morning from seven. We bake sourdough, rye, and a seeded loaf, and the café opens at eight.</p>
```

With no viewport tag:

```
layout width (clientWidth):                980
zoom (visualViewport.scale):               0.42
matches (max-width: 600px)?                false
h1 colour:                                 rgb(0, 0, 0)
one line of 16px text, height on screen:   7.6px
```

The phone laid the page out as if its screen were 980 pixels wide. Then it zoomed out to 0.42, so that all 980 pixels fit on a screen 412 pixels wide. A line of 16px text ended up less than 8 pixels tall. The words are all there, but nobody can read them without zooming in.

The media query is the worse part. Priya wrote CSS for screens up to 600 pixels wide, and this phone is 412 pixels wide, but the query didn't match. As far as the layout is concerned, the screen is 980 pixels wide. Without the tag, none of a site's mobile CSS runs on mobile.

The number 980 goes back to the first iPhone in 2007. Almost no site was built for phones then, and a desktop layout squeezed into a narrow screen broke in odd ways. Laying the page out at desktop width and zooming out at least kept the layout the designer intended, and the user could zoom in to read. Apple added the viewport tag at the same time, so that sites built for phones could opt out. The other mobile browsers copied both.

---

## 2. `width=device-width`

`device-width` means "the width of this screen, in CSS pixels". A CSS pixel isn't one dot on the screen. This phone's screen is 1082 dots across, and it uses 2.625 dots for each CSS pixel, so `device-width` is 412.

Here is the same page with different values in the tag:

```
content="…"                             layout width   zoom    (max-width: 600px)
(no tag)                                980            0.42    false
width=device-width, initial-scale=1     412            1       true
width=device-width                      412            1       true
initial-scale=1                         412            1       true
width=600                               600            0.687   true
```

With `width=device-width`, the page is laid out 412 pixels wide, it isn't zoomed, and the media query matches. The text wraps to fit the screen, instead of the screen shrinking to fit the text.

`initial-scale=1` on its own gives the same result. If the page asks for a zoom of 1 and gives no width, the browser works out that the layout has to be as wide as the screen.

A fixed number works too. `width=600` laid the page out 600 pixels wide and zoomed out to fit, which is what the phone does with no tag, only with 600 instead of 980. It's for an old page built at one fixed width that you can't make responsive.

Only mobile browsers read the tag. In a desktop window 1280 pixels wide, Chrome ignored it, and the layout width and zoom never changed:

```
--- desktop window, 1280 wide
(no tag)                                1280           1
width=600                               1280           1
width=device-width, initial-scale=2     1280           1
```

---

## 3. Why the usual tag has `initial-scale=1` as well

If `width=device-width` already makes the layout as wide as the screen, `initial-scale=1` looks like it adds nothing. It matters once something on the page is too wide. Here Priya's page has an image with a fixed width of 700 pixels:

```html
<img src="shopfront.jpg" style="display:block; width:700px">
```

```
content="…"                             layout width   zoom    page width
width=device-width                      412            0.589   700
width=device-width, initial-scale=1     412            1       700
```

With `width=device-width` alone, the layout is still 412 pixels wide, but the browser zoomed out to 0.589 so that the whole 700-pixel image fits on screen. Everything else on the page shrank with it. One wide element made all the text smaller.

With `initial-scale=1`, the browser keeps the zoom at 1. The image sticks out past the right edge, and the page scrolls sideways. That's still a bug, but now you can see it, and it points straight at the element that's too wide. The fix for it is in CSS, such as `max-width: 100%` on images, not in the tag.

---

## 4. Zooming in doesn't change the layout

When a customer steps up to the window, the menu on the wall doesn't change. They see less of it, bigger. Pinch-zoom on a phone works the same way, and the browser keeps two separate sizes to make that happen. The **layout viewport** is the wall: the width the page is laid out at. The **visual viewport** is the window: the part of the page that's on screen right now.

Priya's page now has a fixed header:

```css
header { position: fixed; top: 0; left: 0; right: 0; height: 40px }
```

A two-finger pinch that zooms in to 2×:

```
                    zoom   innerWidth   clientWidth   visualViewport.width   header width
before the pinch    1      412          412           412                    412
after the pinch     2      412          412           206                    412
```

`innerWidth`, `clientWidth` and media queries all describe the wall, so the zoom didn't change them. The page wasn't laid out again. Only `visualViewport.width` changed. It halved, because half as much of the page fits on screen now.

The header is the surprise. `position: fixed` attaches an element to the layout viewport, not the visual one. So the header is still 412 pixels wide while only 206 pixels of the page are on screen. Half of it is off the edge, and as the user pans around it can leave the screen completely. If something really has to stay in view while the user zooms and pans, such as a toolbar, `window.visualViewport` has `resize` and `scroll` events, and `offsetLeft` and `offsetTop` properties, that you can use to position it.

To try all of this on your own phone or trackpad, see [practice/pinch-zoom](practice/pinch-zoom/README.md).

---

## 5. Don't turn zoom off

The tag can also limit zooming:

```
content="…"                                                zoom after a 2× pinch
width=device-width, initial-scale=1                        2
width=device-width, initial-scale=1, user-scalable=no      1
width=device-width, initial-scale=1, maximum-scale=1       1
```

With `user-scalable=no`, or with `maximum-scale=1`, the pinch did nothing. For someone with low vision, pinch-zoom is how they read a phone screen. Taking it away can make the page unusable for them, and WCAG (the Web Content Accessibility Guidelines) requires that text can be enlarged to 200%. Browsers have started overriding the tag here. Safari on iOS has ignored `user-scalable=no` since iOS 10, and Chrome on Android has a "Force enable zoom" option in its accessibility settings. That isn't a reason to leave it in.

The usual reason people add `maximum-scale=1` is a Safari behaviour. When a text field with a font size under 16px gets focus, Safari on iOS zooms in on it, and the page stays zoomed after the keyboard closes. The fix is to give form fields a font size of at least 16px. Then Safari has no reason to zoom, and users can still zoom when they want to.

An older reason has gone too. Phones used to wait about 300 ms after a tap before firing `click`, to see whether a second tap was coming for double-tap zoom. Browsers stopped waiting years ago on pages with `width=device-width`, because a page laid out for the screen doesn't need double-tap zoom.

---

## 6. The on-screen keyboard and the notch

Two newer keys in the tag deal with things that cover part of the page. A desktop emulator can't produce either of them, so there's no output in this section.

`interactive-widget` says what happens when the on-screen keyboard opens. Since Chrome 108, Chrome on Android shrinks only the visual viewport, the same as Safari on iOS. The keyboard covers the bottom of the page and the layout stays the same. `interactive-widget=resizes-content` asks for the older behaviour, where the layout viewport shrinks too and the page is laid out again in the space above the keyboard. That suits a chat app whose message box should sit just above the keyboard.

`viewport-fit=cover` is for phones with a notch or rounded corners. By default the browser keeps the page inside the rectangle that's fully visible. With `cover`, the page fills the whole screen, and CSS can read how much of it is hidden under the notch and corners from `env(safe-area-inset-top)`, `env(safe-area-inset-bottom)` and so on, to pad important content clear of them.
