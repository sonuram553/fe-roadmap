# Modal dialogs

Some of Priya's collection is kept in the vault, and visitors can book a private viewing. A member of staff takes Arun into the viewing room and closes the door behind them. Until the viewing is over, the rest of the museum is out of reach. He can't wander off into a gallery, and nothing out there can call him away. There is one obvious way out. And when he leaves, he comes out through the same door he went in by, back where he was standing, not at the museum's front entrance.

A modal dialog on a page has to do each of those things:

- When it opens, focus moves into it.
- While it's open, everything behind it is out of reach: to the mouse, to the keyboard, and in the accessibility tree.
- Escape closes it.
- When it closes, focus goes back to whatever opened it.
- It has a role and a name, so Arun knows where he is.

---

## 1. A modal built from `<div>`s

This is how modals were built for years: an overlay, a box with `role="dialog"` and `aria-modal="true"`, and a script that shows it and moves focus in.

```html
<header><a href="/">Museum home</a></header>
<main><h1>Ming vase</h1><button id="book">Book a viewing</button></main>
<div class="overlay" hidden>
  <div class="box" role="dialog" aria-modal="true" aria-labelledby="t">
    <h2 id="t">Book a viewing</h2>
    <label>Name <input></label>
    <button>Cancel</button>
    <button>Book</button>
  </div>
</div>
```

```js
document.getElementById('book').addEventListener('click', () => {
  document.querySelector('.overlay').hidden = false;
  document.querySelector('.box input').focus();
});
```

The overlay is `position: fixed` over the whole window. After pressing Enter on "Book a viewing", Chrome 156:

```
focus after opening: Name
dialog "Book a viewing"
  heading "Book a viewing"
  LabelText
    StaticText "Name "
    textbox "Name"
  button "Cancel"
  button "Book"
Tab x6: Cancel → Book → (body) → Museum home → Book a viewing → Name
Escape -> still open? true
mouse click on "Museum home" -> link clicked? false
```

Some of this works. Focus moved in, and the dialog has a name. Chrome also respected `aria-modal`: the tree contains the dialog and nothing else, so the header and main content are gone from Arun's guide.

The mouse can't get out either, because the overlay sits on top of the page and catches the click.

The keyboard can. After "Book", focus left the dialog, and the fourth Tab put it on "Museum home", a link behind the overlay that the tree says doesn't exist. That's the `aria-hidden` trap from [02-aria-and-native-semantics.md](02-aria-and-native-semantics.md) §5 again. Focus is on something the screen reader has no entry for. `aria-modal` changed the guide, but it didn't close any doors. And Escape does nothing, because nobody wrote a handler for it.

To finish this by hand, you'd write a focus trap (a `keydown` handler that catches Tab on the last element and sends focus back to the first), put `inert` or `aria-hidden` on everything outside the dialog, add an Escape handler, remember which element had focus before opening, and put focus back there on every way of closing. Every modal library has its own version of that list, and many have a bug somewhere in it.

---

## 2. `<dialog>` and `showModal()`

The same booking form, as a `<dialog>`:

```html
<header><a href="/">Museum home</a></header>
<main><h1>Ming vase</h1><button id="book">Book a viewing</button></main>
<dialog id="booking" aria-labelledby="t">
  <h2 id="t">Book a viewing</h2>
  <form method="dialog">
    <label>Name <input name="name"></label>
    <button value="cancel">Cancel</button>
    <button value="book">Book</button>
  </form>
</dialog>
```

```js
const booking = document.getElementById('booking');
document.getElementById('book').addEventListener('click', () => booking.showModal());
booking.addEventListener('cancel', () => console.log('cancel'));
booking.addEventListener('close', () => console.log('close, returnValue=' + JSON.stringify(booking.returnValue)));
```

```
focus after showModal(): Name
dialog "Book a viewing" (modal=true, labelledby="t")
  heading "Book a viewing" (level=2)
  form
    LabelText
      StaticText "Name "
      textbox "Name"
    button "Cancel"
    button "Book"
Tab x9: Cancel → Book → Name → Cancel → Book → (body) → Name → Cancel → Book
mouse click on "Museum home" -> link clicked? false
  event: cancel
  event: close, returnValue=""
Escape -> open? false , focus: Book a viewing
  event: close, returnValue="book"
typed a name, Tab x2, Enter on Book -> open? false , focus: Book a viewing
```

**Opening.** `showModal()` moved focus to the first field, and marked the dialog `modal=true` in the tree without any `aria-modal`. The rest of the page left the tree.

**Tab.** Nine presses and focus never reached the page behind. At the end of the dialog it went back to the first field. The one `(body)` step is focus leaving the web page for the browser's own controls. In a normal window that's the address bar, and the next Tab comes back into the dialog. A modal dialog closes off the rest of the page. It doesn't trap Arun inside the browser tab, and it shouldn't.

**The mouse.** The click on the link behind did nothing. Everything outside a modal dialog is made `inert`, which is what blocks the mouse, the keyboard and the tree all at once.

**Escape.** It fired `cancel`, then `close`, and the dialog closed. Focus went back to "Book a viewing" without any code asking it to.

**Submitting.** The "Book" button closed the dialog through `method="dialog"`, with `returnValue` set to `"book"`, and focus went back to "Book a viewing" again. [forms/01](../forms/01-forms-and-submission.md) §5 covers what `method="dialog"` does.

Everything §1 needed you to write, the browser did. What's left for you is the name. `aria-labelledby` pointing at the heading is the usual way, and it's what makes Arun hear "Book a viewing, dialog" as he goes in. If the dialog is an urgent confirmation that interrupts a task, such as "Delete this booking?", add `role="alertdialog"` to the `<dialog>`. That tells screen readers it's an alert waiting for an answer, and some of them read its whole message out as it opens.

---

## 3. Where focus lands first

`showModal()` picks the first element inside the dialog that can take focus, unless something inside has the `autofocus` attribute:

```
nothing focusable          -> the <dialog> itself
close button first         -> button "Close"
autofocus on Cancel        -> button "Cancel"
autofocus on the heading   -> h2 "Terms"
```

The defaults are reasonable. With nothing focusable inside, the dialog itself takes focus, and Arun hears its name and can read on from there.

Where it goes wrong is when the first focusable thing is a small "×" close button at the top. That's the second row. Arun lands on "Close", which is fine for a short dialog, but on a long one he's now at the top with no idea what's below. Override the default in two cases:

**Long content.** A dialog of terms and conditions should start Arun at the beginning of the text. Put `tabindex="-1"` and `autofocus` on the heading, as in the last row. The heading can take focus from a script but isn't on the Tab route ([03-keyboard-and-focus.md](03-keyboard-and-focus.md) §1).

**A destructive choice.** "Delete booking?" with Delete first would put focus on Delete, and a single stray Enter deletes the booking. Put `autofocus` on Cancel, as in the third row, so the safe choice is the one that has focus.

---

## 4. Ways to close it

Escape works on every modal dialog. Clicking outside, on the darkened backdrop, doesn't, unless you ask for it with `closedby="any"`:

```
no closedby      click on the backdrop -> open? true
closedby="any"   click on the backdrop -> open? false
```

Leaving it off is right for anything holding unsaved input, like the booking form. A dialog that only shows information is easier to dismiss with it on.

You don't need JavaScript to open or close a dialog. A button with `commandfor` and `command` does it:

```html
<button commandfor="booking" command="show-modal">Book a viewing</button>
<dialog id="booking">
  <h2>Book a viewing</h2>
  <button commandfor="booking" command="close">Cancel</button>
</dialog>
```

```
Enter on "Book a viewing" -> open: true  modal: true  focus: Cancel
Enter on "Cancel"         -> open: false  focus: Book a viewing
```

It's the same `showModal()` and `close()` underneath, with the same focus handling.

There's one way of closing that skips all of this: taking the dialog out of the DOM while it's open. A component framework does that when a dialog component stops being rendered:

```js
document.getElementById('done').addEventListener('click', () => booking.remove());
```

```
removed instead of closed -> focus: (body)
```

The browser restores focus as part of closing. A dialog that's been removed was never closed, so focus fell to `<body>`, the same as the deleted row in [03-keyboard-and-focus.md](03-keyboard-and-focus.md) §4. If your framework unmounts dialogs, call `close()` first, in the same handler, before the state change that removes it.

---

## 5. What's still left to you

**Scrolling the page behind.** A modal dialog makes the page inert, but the page still scrolls:

```
no CSS                                         mouse wheel over the backdrop -> page scrollY = 800
html:has(dialog:modal) { overflow: hidden; }   mouse wheel over the backdrop -> page scrollY = 0
```

`inert` stops people using the elements behind the dialog. The page's own scrolling doesn't belong to any of those elements, so the mouse wheel still moves it. The one-line rule in the second row stops that while any modal dialog is open.

**`show()` is not a lighter `showModal()`.** A dialog opened with `show()` is non-modal. It's for something like a chat panel that sits alongside the page:

```html
<a href="/">Museum home</a>
<button id="chat">Ask a question</button>
<dialog id="chat-panel" aria-label="Ask a question"><button>Send</button></dialog>
```

```
focus after show(): Send
generic
  link "Museum home"
  button "Ask a question"
  dialog "Ask a question" (modal=false)
    button "Send"
Tab x3: (body) → Museum home → Ask a question
```

Focus still moved in, but the page stayed in the tree and on the Tab route, and Tab walked straight out of the dialog. Use it when that's what you mean, and `showModal()` otherwise.

**Overlays that aren't dialogs.** A slide-out navigation drawer covers the page the way a modal does, but it isn't a `<dialog>`. `inert` gives you the same result. Set it on everything else while the drawer is open:

```html
<header><button id="menu">Menu</button></header>
<main><h1>Ming vase</h1><a href="/tickets">Tickets</a></main>
<nav id="drawer" aria-label="Site" hidden>
  <a href="/visit">Visit</a>
  <button id="close-menu">Close menu</button>
</nav>
```

```js
const header = document.querySelector('header');
const main = document.querySelector('main');
const drawer = document.getElementById('drawer');
const menu = document.getElementById('menu');

menu.addEventListener('click', () => {
  drawer.hidden = false;
  header.inert = true;
  main.inert = true;
  drawer.querySelector('a').focus();
});

document.getElementById('close-menu').addEventListener('click', () => {
  drawer.hidden = true;
  header.inert = false;
  main.inert = false;
  menu.focus();
});
```

```
navigation "Site"
  link "Visit"
  button "Close menu"
Tab x4 from Visit: Close menu → Visit → Close menu → (body)
Enter on "Close menu" -> focus: Menu
```

The tree holds the drawer and nothing else, and Tab stays inside it. That's why the drawer sits outside `<header>` and `<main>` in the DOM: `inert` applies to a whole subtree, so whatever has to stay usable can't be inside the part you make inert. The closing handler is also yours to write. It has to undo `inert` and send focus back to "Menu", because without `<dialog>`, the browser restores nothing. You'd also add Escape here.
