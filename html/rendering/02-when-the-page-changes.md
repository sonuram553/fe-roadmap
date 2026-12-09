# When the page changes: layout, paint and composite

A film in Priya's studio isn't one frame. It's a new frame every fraction of a second. Most frames are nearly the same as the one before, so nobody starts from the written brief each time. When something changes, the work goes back to the department responsible for that change. That department and every department after it redo their part, and the ones before it don't.

What a change costs depends on which department it goes back to. Say the client wants the bird in the sky to move. If the bird is painted on its own cel, the camera operator slides the cel across and shoots again, and nobody else does anything. If the client wants the bird to be red, the painters have to repaint it first. If the client wants the bird to be bigger, it might now overlap the tree. So the layout artist has to rework the whole frame before anyone can paint.

A browser works the same way. [01-from-html-to-pixels.md](01-from-html-to-pixels.md) followed the first frame through the pipeline. Once the page is on screen, the browser tries to produce a new frame each time the display refreshes. On most screens that's 60 times a second, which leaves about 16.7 ms per frame. If nothing has changed, it does no work at all. This note is about what happens when something has.

---

## 1. Three kinds of change

This is a 60 × 40 px box, absolutely positioned, with a `requestAnimationFrame` loop that changes one style property on every frame. Each row ran for one second in Chrome 157. The counts come from a trace (see [01](01-from-html-to-pixels.md) §1): how many times each pipeline step ran on the main thread, and how many times raster ran.

```
changed every frame from JS    recalc style   layout   paint   raster   frames
-----------------------------  ------------   ------   -----   ------   ------
nothing                        0              0        0       0        0
left                           60             60       60      60       60
width                          60             60       60      60       60
background-color               60             0        60      60       60
transform                      60             0        0       60       60
opacity                        61             0        0       61       61
```

The rows fall into three groups.

**Geometry: `left`, `width`.** Every step ran on every frame. Changing a box's size or position means layout has to work out where everything now goes (the "reflow" you'll hear about in interviews). Then everything has to be painted again in its new place. This is the bird getting bigger.

**Looks only: `background-color`.** Layout never ran. A new colour doesn't change the size or position of anything, so the browser skipped straight to paint. This is the bird getting repainted red. A change like this is often called a "repaint".

**`transform` and `opacity`.** Neither layout nor paint ran. A transform moves, scales or rotates something after layout has already placed it, so nothing around it has to move. The browser reused its existing drawing instructions and only redid raster, which turns those instructions into pixels.

So the same visible movement, a box sliding 300 px to the right, can cost very different amounts. With `left`, the browser redoes layout and paint every frame. With `transform: translateX()`, it skips both. On this tiny page, layout is quick. On a real page, layout can take several milliseconds, and the frame only has 16.7.

Every row still ran "recalc style" 60 times. That's because a JavaScript change to `el.style` has to go through the style step before the browser knows what changed. §2 shows how to skip even that.

---

## 2. Changes the compositor can make by itself

The same four properties, animated with CSS `@keyframes` instead of JavaScript:

```
CSS animation of     recalc style   layout   paint   raster   frames
-------------------  ------------   ------   -----   ------   ------
left                 61             61       61      61       61
background-color     61             0        61      61       61
transform            0              0        0       0        60
opacity              0              0        0       0        61
```

The `transform` and `opacity` animations did no work on the main thread at all. There was no style, no layout, no paint and no raster. The frames still came, 60 or so a second, but they were made entirely by the compositor thread. The browser gave the animated box its own layer, painted it once, and then the compositor moved or faded that layer on every frame.

That's the camera operator sliding the bird's cel. The painters don't know it's happening.

It matters most when the main thread is busy. Here, two boxes slid across the screen with CSS animations, one using `transform` and one using `left`. Half a second in, a script kept the main thread busy for a full second with a loop. These are the boxes' x positions, read from the pixels of the frames Chrome actually produced (through DevTools' screencast), about every 100 ms:

```
    ms   main thread   transform box   left box
------   -----------   -------------   --------
    79                 14              13
   179                 34              33
   278                 54              53
   380                 74              73
   483                 94              93
   591   busy          114             100
   691   busy          134             100
   792   busy          154             100
   892   busy          174             100
   992   busy          194             100
  1093   busy          214             100
  1192   busy          234             100
  1293   busy          254             100
  1393   busy          274             100
  1493   busy          294             100
  1593                 314             310
  1694                 334             330
  1795                 354             350
```

The `transform` box kept moving smoothly the whole time. The `left` box froze at x 100 for a full second, then jumped 210 px to catch up. A `left` animation needs layout and paint on every frame, and both run on the main thread, which was busy. The `transform` animation only needed the compositor, which wasn't.

This is why the usual advice is to animate only `transform` and `opacity`. Movement, scaling and rotation can all be done with `transform`. Fading in and out can be done with `opacity`. Anything else, such as `width`, `height`, `top`, `margin` or `box-shadow`, means main-thread work on every frame.

Scrolling works the same way. The compositor scrolls the page itself, so a page can usually still scroll while JavaScript is busy. The exception is a `wheel`, `touchstart` or `touchmove` listener that might call `preventDefault()` to cancel the scroll. The compositor then has to ask the main thread before every scroll. Marking those listeners `{ passive: true }` promises they won't, and lets the compositor scroll without asking.

---

## 3. Asking for layout too early

Normally the browser doesn't do layout the moment a style changes. It notes that layout is now out of date, and waits until it's about to produce the next frame. Ten changes made in one go cost one layout.

Reading a size or position breaks that. If JavaScript asks for `offsetHeight`, the browser has to give the right answer, so if layout is out of date, it runs layout immediately. That's called a **forced synchronous layout**.

On its own that's only a little waste. The problem is a loop that changes something, then reads something, then changes something again. Every read forces a fresh layout, because the change just before it made the last layout out of date. This is called **layout thrashing**. Here are 500 rows, each made 10 px taller, in two ways:

```js
// read, write, read, write…
for (const row of rows) {
  const h = row.offsetHeight;          // read
  row.style.height = (h + 10) + 'px';  // write
}

// all reads, then all writes
const heights = rows.map(row => row.offsetHeight);
rows.forEach((row, i) => row.style.height = (heights[i] + 10) + 'px');
```

```
                              script time   layouts   time in layout
----------------------------  -----------   -------   --------------
read, write, read, write…     47.9 ms       500       43.9 ms
all reads, then all writes    1.2 ms        1         1.8 ms
```

The first loop ran layout 500 times, once for each `offsetHeight` read after the first, and once more when the frame was drawn. Each of those layouts had to place rows again, because every new height moves all the rows below it. The second version read every height while layout was still up to date, then made all the changes. Layout ran once, when the next frame was drawn, and the script itself took 1.2 ms. Both produce exactly the same page.

In the studio, the first loop is a client who makes one change, then phones to ask how tall the tree is now. To answer, the layout artist has to redo the whole frame. Then the client makes another change, and that answer is already out of date.

Anything that has to know where things are on screen can force layout. That includes `offsetWidth` and `offsetHeight`, `clientWidth`, `scrollTop`, `getBoundingClientRect()`, `innerText`, and `getComputedStyle()` for size-related properties. DevTools marks forced layouts in the Performance panel with a red triangle and the words "Forced reflow".

---

## 4. Layers, and what they cost

§2 works because the animated box had a layer of its own. Chrome decides which elements get one. The DevTools protocol can list the layers for a page, with the reason for each. These are the layers on a few versions of the bird page, leaving out the four layers every one of these pages had for the document, scrolling and the viewport:

```
page                                      extra layers   for                  reason
----------------------------------------  ------------   -------------------  ------------------------
plain box                                 0
box with a running left animation         0
box with a running transform animation    1              div.bird             ActiveTransformAnimation
box with will-change: transform           1              div.bird             WillChangeTransform
same, plus a card painted on top of it    2              div.bird, div.card   WillChangeTransform, Overlap
200 boxes with will-change: transform     200
```

**A running `transform` animation gets a layer, and a `left` animation doesn't.** That's the difference §2 measured.

**`will-change: transform` asks for a layer in advance.** Use it on an element you're about to animate, so the browser can set up the layer before the animation starts. It also helps transforms driven from JavaScript. The `transform` row in §1 ran raster on every frame. With `will-change: transform` added to the box, the same loop ran raster 0 times. The compositor moved the existing pixels instead.

**Layers can pull in other layers.** The card was painted after the bird, so it has to appear on top of it. Once the bird is on its own layer, the card can't stay in the page's main layer, because that layer sits underneath the bird's. So Chrome gave the card a layer too, with the reason `Overlap`. One `will-change` can quietly add layers for everything painted above it.

**Every layer costs memory and work.** Each layer keeps its own pixels, and the compositor has to combine all of them for every frame. `will-change` on 200 elements produced 200 layers. The temptation is to add `will-change: transform` to everything "to make it fast". That uses memory for layers that never move, and on phones with less memory, it can make things slower. Add it to the things that will actually animate, and remove it when they stop if they won't animate again.

---

## 5. Making each run smaller

Layout and paint cost more on a bigger page. A long page pays to style and lay out all of its content, including everything further down that nobody has scrolled to yet.

`content-visibility: auto` tells the browser it can skip the rendering work for an element's contents while that element is off screen. Here are 3,000 product cards, each with a heading, a paragraph and a short list, loaded in an 800 × 600 window:

```css
.plant {
  content-visibility: auto;
  contain-intrinsic-size: auto 220px;
}
```

```
                            recalc style   layout    paint    first contentful paint
--------------------------  ------------   -------   ------   ----------------------
plain                       17.1 ms        87.5 ms   0.9 ms   172 ms
content-visibility: auto    8.1 ms         8.0 ms    0.4 ms   56 ms
```

Layout dropped from 87.5 ms to 8 ms, and the first paint came three times sooner. The browser only laid out the cards near the screen. The rest are still in the DOM, still found by find-in-page, and still read by screen readers. Their insides just aren't laid out or painted until the user scrolls close to them.

A skipped card has no real size, so `contain-intrinsic-size` gives it a stand-in height. Without one, every off-screen card would count as zero height and the scrollbar would be wrong. The `auto` keyword tells the browser to remember the card's real height once it has been rendered, and use that from then on instead of the guess. If the guess is far off, the page can jump while scrolling, as cards take their real heights. So it suits long lists of similar items, where one height fits most of them.
