# From HTML to pixels: the rendering pipeline

Priya runs a small animation studio. A client sends in a written brief that says what is in the scene and what sits inside what. With it comes a style sheet that says how everything should look. Some time later, a finished frame goes up on a cinema screen.

In between, the brief passes along a row of departments. Each one does a single job and hands its work to the next. A reader goes through the brief and makes a list of everything in the scene. A designer works out exactly how each thing looks. A layout artist decides where each thing sits and how big it is. The painters paint everything onto sheets of clear plastic called cels. Last, a camera operator stacks the cels in order and photographs them as one frame.

A browser works the same way. The HTML is the brief, the CSS is the style sheet, and the person looking at the screen is the audience. This note follows one small page through every department, using Chrome's own records of what it did.

---

## 1. The whole trip, from Chrome's own log

Here is Priya's page:

```html
 1  <!DOCTYPE html>
 2  <html>
 3    <head>
 4      <meta charset="utf-8">
 5      <title>Priya's Plants</title>
 6      <link rel="stylesheet" href="/shop.css">
 7    </head>
 8    <body>
 9      <h1>Priya's Plants</h1>
10      <p>Monstera, fiddle-leaf figs and a great many cacti.</p>
11    </body>
12  </html>
```

And `shop.css`, which the test server held back for 100 ms:

```css
body { font-family: sans-serif; margin: 2rem; }
h1 { color: seagreen; }
```

Chrome can record a **trace**: a log with a timestamp for everything it does. The Performance panel in DevTools draws this same log as a chart. These are the entries that matter from one load in Chrome 157. Times are in milliseconds from the moment the page was requested, and the names are Chrome's own:

```
    ms   thread           event
------   ---------------  ------------------------------------
   0.0   main             ResourceSendRequest       /
   0.1   main             ResourceReceiveResponse   /
   0.7   main             ResourceSendRequest       /shop.css
   2.6   main             ParseHTML                 lines 0-11
   3.1   main             MarkDOMContent
 106.5   main             ResourceReceiveResponse   /shop.css
 106.6   main             ParseAuthorStyleSheet
 106.8   main             UpdateLayoutTree
 106.9   main             Layout
 113.4   main             PrePaint
 113.6   main             Paint
 113.8   main             Layerize
 113.9   main             Commit
 114.0   compositor       Commit
 114.2   raster worker    RasterTask
 115.6   compositor       DrawFrame
 126.4   main             firstContentfulPaint
```

Read from top to bottom, that's the whole pipeline:

**Parse the HTML into the DOM** (`ParseHTML`). The whole file was read by 2.6 ms. `MarkDOMContent` is the `DOMContentLoaded` event, so the DOM was complete at 3.1 ms. §2 and §3 cover this step.

**Parse the CSS into the CSSOM** (`ParseAuthorStyleSheet`). This happened as soon as `shop.css` arrived, at 106.6 ms. §4 covers it.

**Recalculate style** (`UpdateLayoutTree`, which DevTools labels "Recalculate style"). This works out the final value of every CSS property for every element, and builds the tree of boxes that layout will use. §5 and §6 cover it.

**Layout** (`Layout`). This works out the position and size of every box. §6 again.

**Paint** (`PrePaint`, `Paint`). This writes down what to draw, in what order. It doesn't draw anything yet. §7.

**Commit, raster, composite** (`Layerize`, `Commit`, `RasterTask`, `DrawFrame`). The main thread hands its work to the compositor thread. Raster workers turn the drawing instructions into pixels, and the compositor puts the frame together. §8.

Look at the gap in the middle. The HTML was fully parsed at 3 ms, and then nothing happened for 100 ms. The browser had the whole DOM and still didn't lay anything out, because the stylesheet hadn't arrived. That's render-blocking CSS, the subject of [performance/01](../performance/01-render-blocking-and-first-paint.md) §2. In the studio, the designer won't start until the client's style sheet is on the desk.

Notice the threads too. Everything from parsing to paint ran on the **main thread**, the same thread that runs your JavaScript. The last steps ran on other threads. [02-when-the-page-changes.md](02-when-the-page-changes.md) shows why that split matters.

---

## 2. Bytes to characters

What comes over the network is bytes, not text. Before the browser can read a single tag, it has to know how those bytes map to characters. That mapping is the page's **character encoding**, and UTF-8 is the one almost every page uses today.

Priya's sale banner, saved as UTF-8 and served in different ways:

```
how the encoding was declared                       Chrome used    the page showed
--------------------------------------------------  -------------  ---------------------------------
Content-Type: text/html; charset=utf-8              UTF-8          Café, 20% off — this week only
<meta charset="utf-8">                              UTF-8          Café, 20% off — this week only
not declared at all                                 windows-1252   CafÃ©, 20% off â€” this week only
<meta charset="windows-1252">                       windows-1252   CafÃ©, 20% off â€” this week only
header says windows-1252, <meta> says utf-8         windows-1252   CafÃ©, 20% off â€” this week only
```

With no declaration, Chrome didn't guess UTF-8. It fell back to windows-1252, an older encoding for Western languages. In UTF-8, "é" is two bytes. Windows-1252 reads those two bytes as two separate characters, "Ã" and "©". That garbled text is called **mojibake**, and when you see "Ã" scattered through a page, a missing or wrong encoding is the cause.

The last row shows that the `Content-Type` header wins over `<meta>`. So if a server sends the wrong charset, fixing the `<meta>` tag won't help.

The spec tells browsers to look for `<meta charset>` in the first 1,024 bytes. Chrome 157 still found one 9,000 bytes into `<head>`. A `<meta charset>` placed inside `<body>` was ignored. Put it first in `<head>` and you never need to think about any of this.

---

## 3. Characters to tokens to the DOM

The reader in Priya's studio goes through the brief in two passes. The first pass splits the text into pieces: "start of a box", "some words", "end of the box". The second pass takes those pieces one at a time and builds the list of what's inside what.

The HTML parser does the same. The first part is the **tokenizer**. It reads characters and produces **tokens**: start tags (with their attributes), end tags, text, comments and the doctype. Chrome doesn't show its tokens, so this list comes from parse5, a JavaScript HTML parser that follows the same spec:

```html
<h1 class="title">Priya&#39;s Plants</h1>
<p>Monstera &amp; cacti</p>
```

```
start tag   h1 class="title"
character   "Priya's Plants"
end tag     h1
character   "\n"
start tag   p
character   "Monstera & cacti"
end tag     p
end of file
```

Character references such as `&#39;` and `&amp;` are already decoded at this stage. The tokens are a flat list. Nothing in it says that the text belongs inside the `<h1>`.

The second part is the **tree builder**. It keeps a stack of the elements that are currently open. A start tag creates an element, adds it to whatever element is open, and pushes it onto the stack. An end tag pops it off. The result is the **DOM**, the tree of objects your JavaScript works with. The tree builder also adds what the HTML left out, such as `<html>`, `<head>` and `<body>` when they're missing. It also decides what to do with markup that doesn't nest properly. That second job is a whole subject of its own, and [03-malformed-html.md](03-malformed-html.md) covers it.

The parser doesn't wait for the whole file. It builds the DOM from whatever bytes have arrived, and the rest of the pipeline can run before the HTML is finished. Here the server sent everything up to the `<h1>`, then waited half a second before sending the `<p>`:

```
    ms   event
------   -------------------------------------------
   0.0   ResourceSendRequest       /
   0.1   ResourceReceiveResponse   /
   2.2   ParseHTML                 lines 0-8
   4.7   UpdateLayoutTree
   4.8   Layout
   9.8   Paint
  10.9   DrawFrame
  19.8   firstContentfulPaint
 501.0   ParseHTML                 lines 8-10
 502.1   ResourceFinish            /
 503.1   MarkDOMContent
 503.2   UpdateLayoutTree
 503.9   Layout
 506.8   Paint
 509.9   DrawFrame
```

The heading was on screen at 20 ms, half a second before the HTML had finished arriving. When the paragraph came in, style, layout and paint all ran a second time. So the pipeline isn't something that happens once per page. It runs again every time there is something new to show. That's what [02-when-the-page-changes.md](02-when-the-page-changes.md) is about.

There's one thing that can stop the parser part-way: a plain `<script>`. [performance/01](../performance/01-render-blocking-and-first-paint.md) §3 explains why, and [performance/02](../performance/02-async-and-defer.md) covers the attributes that prevent it.

---

## 4. CSS to the CSSOM

The style sheet gets parsed too, into the **CSSOM** (CSS Object Model). It's a tree of rule objects, and you can read it from JavaScript through `document.styleSheets`. Here is a stylesheet with two typos in it:

```css
body { font-family: sans-serif; margin: 2rem; }
h1 { color: seagreen; colour: red; margin: 0 auto; }
p { font-size: 1.1rem; font-size: 18pxx; }
.sale::before { content: "Sale: "; }
```

What Chrome stored, rule by rule (`style.cssText`, then the property names the rule actually holds):

```
body
  cssText: font-family: sans-serif; margin: 2rem;
  longhands: font-family, margin-top, margin-right, margin-bottom, margin-left
h1
  cssText: color: seagreen; margin: 0px auto;
  longhands: color, margin-top, margin-right, margin-bottom, margin-left
p
  cssText: font-size: 1.1rem;
  longhands: font-size
.sale::before
  cssText: content: "Sale: ";
  longhands: content
```

`colour: red` is gone, because there's no such property. `font-size: 18pxx` is gone too. The `p` rule kept the earlier `1.1rem`, which the bad value would otherwise have replaced. The CSS parser throws away any declaration it can't understand, right here at the parsing stage. That's why a typo in CSS does nothing at all instead of causing an error.

The rule also isn't stored the way it was written. `margin` became four separate properties, and `0` became `0px`.

A stylesheet is only used once all of it has been parsed. A rule near the end can override one near the start, so a half-read stylesheet would give the wrong answer. That's the other half of why CSS holds up the first paint.

---

## 5. Style: a value for every property

The designer in the studio goes through the cast one character at a time. For each one, they look up every line of the style sheet that applies. When two lines disagree, they settle which one wins. Anything the style sheet doesn't mention, they fill in from the studio's house defaults. The result is a complete description of every character, with no blanks.

The browser does this for every element. It finds the CSS rules whose selectors match the element and settles conflicts between them (that's the **cascade**). It copies some values down from the parent, such as `font-family` (that's **inheritance**). Everything left over gets the property's starting value. The result is the element's **computed style**, and `getComputedStyle()` lets you read it. For the `<h1>` on Priya's page with the stylesheet from §4:

```
getComputedStyle(h1).length   480
display                       block
color                         rgb(46, 139, 87)
font-size                     32px
font-weight                   700
font-family                   sans-serif
margin-top                    0px
line-height                   normal
cursor                        auto
```

The `<h1>` has a value for 480 properties, and so does every other element on the page. Each value came from somewhere different:

- `color` came from Priya's `h1 { color: seagreen }`, converted to RGB.
- `display: block`, `font-weight: 700` and `font-size` came from the browser's own built-in stylesheet. That stylesheet gives `h1` a size of `2em`, and 2 × the 16px default is 32px.
- `font-family` was inherited from `body`.
- `line-height` and `cursor` weren't set by anyone, so they have their starting values.

In the trace this step is `UpdateLayoutTree`, or "Recalculate style" in DevTools. It can be one of the most expensive steps on a page with many elements and many rules, because every element is checked against the selectors.

---

## 6. The layout tree, and layout

The DOM isn't what gets drawn. The browser builds a third tree from the DOM and the computed styles, with one box for each thing that will take up space on screen. Interview questions call this the **render tree**, which is its old WebKit name. Chrome's code calls it the **layout tree**. (The accessibility tree in [accessibility/01](../accessibility/01-the-accessibility-tree.md) is yet another tree, built from the same DOM.)

Here is a fuller version of Priya's page, using the stylesheet from §4:

```html
<body>
  <h1>Priya's Plants</h1>
  <p class="sale">Monstera, fiddle-leaf figs and a great many cacti.</p>
  <div hidden>Staff only: reorder cacti</div>
  <p style="visibility: hidden">Coming soon: bonsai</p>
  <script>/* analytics */</script>
</body>
```

Chrome's DevTools protocol can take a snapshot that pairs each DOM node with its layout box, if it has one. With an 800 px wide window (text nodes that are only line breaks are left out of this listing; none of them got a box):

```
html                               box  x=0   y=0    w=800  h=178
  head                             no box
    meta, title, link              no box
  body                             box  x=32  y=32   w=736  h=114
    h1                             box  x=32  y=32   w=736  h=37
      "Priya's Plants"             box  x=32  y=32   w=209  h=37
    p.sale                         box  x=32  y=87   w=736  h=21
      ::before                     box  x=32  y=87   w=45   h=21
      "Monstera, fiddle-leaf…"     box  x=77  y=87   w=380  h=21
    div hidden                     no box
      "Staff only: reorder cacti"  no box
    p (visibility: hidden)         box  x=32  y=125  w=736  h=21
      "Coming soon: bonsai"        box  x=32  y=125  w=165  h=21
    script                         no box
```

**Not every element gets a box.** `<head>`, `<script>` and the `hidden` div all have `display: none`. The first two get it from the browser's built-in stylesheet, and the `hidden` attribute gives it too. An element with `display: none` and everything inside it is left out of the layout tree completely.

**Not every box has an element.** The `::before` that writes "Sale: " exists in the layout tree but not in the DOM. That's why JavaScript can't select it.

**`visibility: hidden` still gets a box.** The "Coming soon" paragraph has a full-sized box, so it still takes up its space and pushes later content down. It just won't be painted, as §7 shows.

The x, y, w and h numbers are the job of **layout**: working out where each box sits and how big it is. A box's position depends on everything before it and around it, so layout works through the whole tree. The same page in a 320 px window:

```
                               800 px window              320 px window
body                           w=736  h=114               w=256  h=135
p.sale                         y=87   h=21                y=87   h=42
  "Monstera, fiddle-leaf…"     1 line                     2 lines
p (visibility: hidden)         y=125                      y=146
```

The narrower window made the sale paragraph wrap onto two lines. It got taller, so the paragraph below it moved down 21 px and the body grew. One line of text changing shape moved things that had nothing to do with it. That's why changing the size of something is the expensive kind of change, which [02-when-the-page-changes.md](02-when-the-page-changes.md) §1 measures.

---

## 7. Paint: a list of drawing instructions

Paint doesn't produce pixels. It produces a list of drawing instructions, in the order they must be carried out, called a **display list**. In the studio, this is the head painter writing out the job before anyone picks up a brush: "fill the background white, then letter the title in green here, then the caption in black there."

DevTools can record a layer's display list. For the page in §6, Chrome's list was (with the brush settings that every command repeats left out):

```
drawPaint      color #00000000
drawRect       left 0  top 0  right 800  bottom 600   color #FFFFFFFF
drawTextBlob   x 32     y 62    color #FF2E8B57
drawTextBlob   x 32     y 104   color #FF000000
drawTextBlob   x 77.02  y 104   color #FF000000
```

The first command clears the layer, and the second fills the page white. Then come three pieces of text. The first is green (`2E8B57` is seagreen) at x 32, which is the heading. The other two are at x 32 and x 77 on the same line, which are the "Sale: " from `::before` and the paragraph text after it. Those x positions are the ones layout worked out in §6. The y values are text baselines, so they sit a little lower than the tops of the boxes.

There's no fourth piece of text. The "Coming soon" paragraph has a box, but it has `visibility: hidden`, so paint skipped it.

Order matters here. Things are painted from back to front: backgrounds before the text on top of them, and elements with a higher `z-index` later. A later command draws over an earlier one.

---

## 8. Raster, layers, and the frame

The last steps happen off the main thread.

**Layers.** Chrome splits the page into **layers**, which are the cels of Priya's studio. Each one is painted separately, and they're stacked at the end. Priya's page had four layers. Three of them were empty containers for scrolling and the viewport, and only one held anything painted: the page itself. [02-when-the-page-changes.md](02-when-the-page-changes.md) §4 shows what gets an element its own layer, and why you'd want that.

**Commit.** The main thread hands the display lists and the layer list to the **compositor thread**. In §1's trace, that's the pair of `Commit` entries at 113.9 ms and 114.0 ms. Once the handover is done, the main thread is free to run JavaScript again.

**Raster.** Worker threads carry out the drawing instructions and turn them into actual pixels. That's `RasterTask` at 114.2 ms. Big layers are split into tiles and rastered piece by piece, usually on the GPU.

**Composite and draw.** The compositor stacks the rastered layers in order, with each one at its position, and produces the frame. That's `DrawFrame` at 115.6 ms. The frame then goes to the GPU process and onto the screen. `firstContentfulPaint` at 126.4 ms is the time Chrome reported the frame as actually shown.

In the studio, the camera operator works at a separate desk from everyone else. Once the cels are painted, the operator can stack and photograph them without asking the other departments anything. That separation is the reason some animations stay smooth when the main thread is busy, and it's where [02-when-the-page-changes.md](02-when-the-page-changes.md) picks up.
