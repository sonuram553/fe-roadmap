# Malformed HTML, and how the parser repairs it

Priya's studio gets briefs from all sorts of clients, and plenty of them are sloppy. One brief says "a box, and inside it a cat" and never says where the box ends. Another opens a crate inside a box, then closes the box before the crate. A third puts a whole box inside a line of caption, where only words are allowed.

The reader doesn't send these back. The studio has a rulebook that says exactly what to do with each kind of mistake. Every studio in the world uses the same rulebook, so the same sloppy brief turns into the same scene wherever it's sent.

That's how browsers treat bad HTML. [01-from-html-to-pixels.md](01-from-html-to-pixels.md) §3 described the parser's two parts: the tokenizer, which splits the text into tags and text, and the tree builder, which turns those into the DOM. This note is about what the tree builder does when the tags don't fit together.

Every tree below is what Chrome 157 built when the snippet was loaded as a page, after `<!DOCTYPE html>`. Text nodes that are only whitespace are left out. To look at a repaired tree in your own browser, compare View Source, which shows the HTML as it arrived, with the Elements panel in DevTools, which shows the DOM the parser built.

---

## 1. HTML never stops at an error

XHTML is HTML written as XML, and XML has the opposite rule: the parser stops at the first mistake. Here is one document, served twice with two different content types:

```html
<html xmlns="http://www.w3.org/1999/xhtml">
<body>
<h1>Priya's Plants</h1>
<p>Ferns & moss</p>
<p>Monstera, fiddle-leaf figs and a great many cacti.</p>
</body>
</html>
```

Served as `text/html`, the page showed the heading and both paragraphs. Served as `application/xhtml+xml`, Chrome showed this:

```
This page contains the following errors:
error on line 4 at column 11: xmlParseEntityRef: no name
Below is a rendering of the page up to the first error.
Priya's Plants
```

In XML, a bare `&` has to be written `&amp;`. One missing escape, and everything after it was lost.

HTML has no errors like that. The spec calls each mistake a **parse error**, and for every one, it says exactly what the parser should do next. Then the parser carries on. Nothing a page author writes can stop an HTML page from loading. The repairs are silent, too: Chrome didn't log a single one of the errors in this note to the console. To see them, run the page through a validator, such as the W3C's at validator.w3.org.

---

## 2. One rulebook since HTML5

It wasn't always the same everywhere. HTML 4 only described what correct HTML looked like. It said nothing about broken HTML, so each browser invented its own repairs. The same broken page could become one DOM in Internet Explorer and a different one in Firefox.

HTML5 ended that. Its authors studied what browsers actually did, and wrote down the whole parsing algorithm, including what to do after every possible error. Today Chrome, Firefox and Safari all follow it, so they all build the same DOM from the same bytes.

Most repairs happen in the tree builder, not the tokenizer. In `<b>Big <i>sale</b> today</i>`, every tag is fine on its own. The trouble is that `</b>` arrives while `<i>` is still open inside it, and only the tree builder knows that. It keeps two kinds of state. One is the **stack of open elements**, the elements started but not yet closed. The other is the **insertion mode**, which records what part of the document the parser thinks it's in, such as "in head", "in body" or "in table". Each mode has its own rules for each kind of token. Nearly every repair in this note comes from one or the other.

---

## 3. Tags the parser fills in

Here's a page with no `<html>`, `<head>` or `<body>`, and a paragraph that is never closed (this one was loaded without a doctype):

```html
<title>Priya's Plants</title>
<h1>Priya's Plants</h1>
<p>Monstera
```

```
html
  head
    title
      "Priya's Plants"
  body
    h1
      "Priya's Plants"
    p
      "Monstera"
```

The parser added all three missing elements, and the paragraph ended at the end of the file. Most of this isn't even an error. The spec lets you leave out the start and end tags of `<html>`, `<head>` and `<body>`, and the end tags of `<p>`, `<li>`, `<td>`, `<tr>`, `<option>` and a few others. Writing `<li>Monstera<li>Cacti` gives two separate list items, exactly as if each had been closed.

A `<p>` is closed for you when something starts that can't go inside a paragraph:

```html
<p>Monstera<p>Cacti<div>Ferns</div></p>
```

```
p
  "Monstera"
p
  "Cacti"
div
  "Ferns"
p
```

The second `<p>` closed the first. The `<div>` closed the second, because a paragraph can only contain text-level content. Then the final `</p>` had no paragraph left to close. Most end tags with nothing to close are simply ignored, but a stray `</p>` is an exception kept from old browsers: it creates an empty paragraph.

This causes real bugs for anyone who renders HTML on the server and then lets a framework take over in the browser. Say a component outputs `<p><div>Ferns</div></p>`. The browser turns that into three elements: an empty `<p>`, the `<div>`, and another empty `<p>`. When React or Vue then "hydrates" the page, it expects a `<div>` inside a `<p>`, finds a different tree, and reports a hydration mismatch. That's why React warns in development when it sees a `<div>` inside a `<p>`.

Not every invalid nesting gets repaired. A `<div>` isn't allowed inside a `<span>` either, but `<span><div>Ferns</div></span>` went into the DOM exactly as written. The parser only repairs the mistakes old browsers happened to repair, so a page that looks fine isn't necessarily valid.

---

## 4. The doctype and quirks mode

`<!DOCTYPE html>` looks like a formality, but it's a switch. Without it, the browser renders the page in **quirks mode**, which copies the CSS bugs of browsers from the late 1990s so that very old pages still look the way they used to. With it, the page gets **standards mode**. `document.compatMode` tells you which one you got: `"BackCompat"` means quirks mode, and `"CSS1Compat"` means standards mode. Some old HTML 4 doctypes also give quirks mode, which is one more reason to use the short `<!DOCTYPE html>`.

One quirk surprises people more than any other. Here is the same `<div style="height: 100%">` in an 800 × 600 window:

```
no doctype           div.offsetHeight = 584
<!DOCTYPE html>      div.offsetHeight = 18
```

In quirks mode, the body stretches to fill the window, so 100% of it is the full window height minus the body's 8 px margins. In standards mode, the body is only as tall as its content, so the div is just one line high. A layout that only works without a doctype is depending on a 1990s bug, so it will break the day someone adds `<!DOCTYPE html>`.
