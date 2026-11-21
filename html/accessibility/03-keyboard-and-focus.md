# Keyboard and focus in custom components

Arun doesn't wander around Priya's museum. He follows the visitor route, a marked path that goes from one stop to the next. Each stop is something he can use: a door, a touch screen, a drawer that slides open. Tab takes him to the next stop and Shift+Tab takes him back to the one before.

Some rooms would make a terrible route if every object in them were a stop. One wall of the coin room holds forty coins. So the route treats that wall as one stop. Arun steps up to it, moves along it coin by coin with the arrow keys, and steps away with Tab when he's done.

On a page, the route is the **Tab order**, the stop he's standing at is **focus**, and the coin wall is a **composite widget**: a toolbar, a list of options, a set of tabs, a grid. When Priya's team builds a component from scratch instead of using a native element, they're building a new stop, and the browser gives them none of it for free. The stop owes Arun four things:

1. Arun can reach it with the keyboard.
2. It responds to the keys he expects for what it says it is.
3. The tree describes it, and keeps up as it changes ([02-aria-and-native-semantics.md](02-aria-and-native-semantics.md) §3).
4. Focus is visible, and goes somewhere sensible when things open, close or disappear.

---

## 1. Getting on the route: `tabindex`

Native controls are on the route already: links with an `href`, buttons, form fields, `<summary>`, anything with `contenteditable`. Everything else needs `tabindex`, and its three kinds of value do very different things.

```html
<a href="/">Home</a>
<button tabindex="3">Donate</button>
<div tabindex="0">Opening hours</div>
<button tabindex="1">Search</button>
<input aria-label="Email">
<button tabindex="-1">Close</button>
```

```
Tab x5: Search → Donate → Home → Opening hours → Email
```

**`tabindex="0"`** puts an element on the route at its place in the DOM. "Opening hours" became a stop between "Home" and the email field.

**A positive `tabindex`** goes ahead of everything else. Every element with a positive value comes before everything else, in number order, and only then does the rest of the page follow in DOM order. "Search" (1) and "Donate" (3) came before "Home", which is first in the DOM. Arun now starts in the middle of the page, goes back to the top, and goes down again. Positive values also have to be kept in order across every component on the page, and that order breaks as soon as someone adds a component without checking the others. Don't use them.

**`tabindex="-1"`** takes an element off the route but still lets your script focus it. "Close" was never reached by Tab. That's useful, and §2 and §4 rely on it. An element with no `tabindex` at all can't be focused, even from a script:

```html
<div id="results">Results</div>
<div id="results2" tabindex="-1">Results</div>
```

```
results.focus()  -> activeElement: body
results2.focus() -> activeElement: div#results2
```

The first `focus()` call failed without an error, which is a common reason "move focus to the results" code seems to do nothing.

Don't put `tabindex="0"` on things Arun can't do anything with, such as headings or paragraphs. Each one is a stop where pressing Enter does nothing, and screen readers already have their own ways to read text that isn't on the route.

---

## 2. One stop for a group: roving `tabindex`

A toolbar with three buttons should be one stop on the route, with the arrow keys moving between the buttons. The way to do that is to give exactly one button `tabindex="0"` and the rest `tabindex="-1"`, and move the `0` along as the arrows move focus. It's called **roving tabindex**:

```html
<input aria-label="Search the collection">
<div role="toolbar" aria-label="View">
  <button tabindex="0">Grid</button>
  <button tabindex="-1">List</button>
  <button tabindex="-1">Map</button>
</div>
<a href="/results">Results</a>
```

```js
const toolbar = document.querySelector('[role=toolbar]');
const items = [...toolbar.querySelectorAll('button')];

toolbar.addEventListener('keydown', (e) => {
  const i = items.indexOf(document.activeElement);
  let next;
  if (e.key === 'ArrowRight') next = (i + 1) % items.length;
  else if (e.key === 'ArrowLeft') next = (i - 1 + items.length) % items.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = items.length - 1;
  else return;
  e.preventDefault();
  items[i].tabIndex = -1;
  items[next].tabIndex = 0;
  items[next].focus();
});
```

Starting with focus in the search box, Chrome 156:

```
(start)      Search the collection
Tab          Grid
ArrowRight   List
ArrowRight   Map
Tab          Results
Shift+Tab    Map
Home         Grid
ArrowLeft    Map
```

**Tab into the toolbar.** Focus went to "Grid", the one button with `tabindex="0"`.

**Arrows inside.** Each arrow moved focus and moved the `0` with it, so "Map" ended up as the toolbar's only stop.

**Tab out, and back.** One Tab left the whole toolbar for "Results". Shift+Tab came back to "Map", not "Grid", because "Map" now holds the `0`. The toolbar remembers where Arun was, which is what makes roving tabindex nicer than resetting to the first item each time.

**Wrapping.** ArrowLeft from "Grid" went round to "Map". Whether to wrap is a choice per widget, and the [ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/patterns/) gives the expected keys for each one: toolbars, tabs, radio groups, listboxes, menus, trees and grids.

The other way to do this is **`aria-activedescendant`**. Real keyboard focus stays on the container the whole time, and an attribute on the container names the item that's currently active:

```html
<span id="lbl">Gallery</span>
<div role="listbox" tabindex="0" aria-labelledby="lbl" aria-activedescendant="g1">
  <div role="option" id="g1" aria-selected="true">Ceramics</div>
  <div role="option" id="g2" aria-selected="false">Textiles</div>
  <div role="option" id="g3" aria-selected="false">Arms and armour</div>
</div>
```

```js
const list = document.querySelector('[role=listbox]');
const options = [...list.querySelectorAll('[role=option]')];

list.addEventListener('keydown', (e) => {
  const i = options.findIndex((o) => o.id === list.getAttribute('aria-activedescendant'));
  let next;
  if (e.key === 'ArrowDown') next = Math.min(i + 1, options.length - 1);
  else if (e.key === 'ArrowUp') next = Math.max(i - 1, 0);
  else return;
  e.preventDefault();
  options[i].setAttribute('aria-selected', 'false');
  options[next].setAttribute('aria-selected', 'true');
  list.setAttribute('aria-activedescendant', options[next].id);
});
```

After focusing the list and pressing ArrowDown twice:

```
document.activeElement: listbox
listbox "Gallery" (focused=true, multiselectable=false, orientation="vertical", activedescendant="g3", labelledby="lbl")
  option "Ceramics" (selected=false)
  option "Textiles" (selected=false)
  option "Arms and armour" (selected=true)
```

As far as the DOM is concerned, focus never moved off the listbox. The browser reads `activedescendant` and tells the screen reader that "Arms and armour" is the item in focus. The catch is that the browser no longer helps you: it won't scroll the active option into view, and there's no `:focus` on it to style. Both are your job.

Roving tabindex is the simpler choice and the one to reach for first. `aria-activedescendant` is for when real focus has to stay in one place. The usual case is a search box with suggestions underneath, where Arun has to keep typing while he moves through them ([05-dropdowns.md](05-dropdowns.md) §4).

---

## 3. Arun's arrow keys are not yours

There's something between Arun's keyboard and your `keydown` handler: the screen reader.

NVDA and JAWS, the two most common screen readers on Windows, start in **browse mode**. They build their own copy of the page from the accessibility tree, and take most keys for themselves. The arrow keys move a reading cursor line by line. H jumps to the next heading, K to the next link, and so on. None of those key presses reach the page.

They switch to **focus mode** when focus lands on something that needs the keys itself: a text field, or a role built around the arrow keys, such as `listbox`, `menu`, `grid`, `tree` or `slider`. In focus mode, keys go through to the page as normal. VoiceOver on the Mac works differently, but the same idea holds: what the screen reader does with a key depends on the role of the thing in focus.

That's why a component's role and its keyboard behaviour have to match. If you add arrow-key handling to a `<div>` with no role, a screen reader in browse mode keeps the arrows for itself, and your handler never runs. If you give something a role like `menu`, which tells the screen reader to switch to focus mode, but don't handle the arrows, Arun's keys go to the page and nothing responds ([02-aria-and-native-semantics.md](02-aria-and-native-semantics.md) §5).

`role="application"` puts the whole region into focus mode, so every key goes to your code, including the ones Arun uses to read. It's meant for something like an in-browser drawing program, where you replace all of that yourself. On an ordinary component it takes away his tools.

---

## 4. Where focus goes when things change

When the stop Arun is standing at disappears, the browser doesn't move him somewhere useful. Here's a list where each row has a Remove button:

```html
<ul>
  <li>Ming vase <button id="remove-1">Remove</button></li>
  <li>Tang horse <button id="remove-2">Remove</button></li>
</ul>
```

```js
document.querySelectorAll('li button').forEach((button) => {
  button.addEventListener('click', () => button.closest('li').remove());
});
```

```
after Enter on the first Remove, activeElement: body
next Tab lands on: #remove-2
```

Focus fell back to `<body>`. Chrome did remember where the removed button had been, so the next Tab went to the following row. But between those two key presses, nothing had focus. Arun's screen reader had no new item to announce, and nothing told him the row had gone. Sighted keyboard users see the focus ring disappear.

Hiding something is the same, with a short delay:

```html
<div id="panel"><button id="close">Close</button></div>
```

```js
const close = document.getElementById('close');
const report = () => console.log('activeElement: ' + document.activeElement.tagName.toLowerCase());

close.addEventListener('blur', () => console.log('blur on Close'));
close.addEventListener('click', () => {
  document.getElementById('panel').hidden = true;
  report();
  requestAnimationFrame(() => requestAnimationFrame(report));
});
```

```
activeElement: button
blur on Close
activeElement: body
```

Right after `hidden` is set, the hidden button still has focus. The next time the browser updates the page's rendering, it notices, fires `blur`, and drops focus to `<body>`.

So whenever your code removes or hides the element that has focus, move focus on purpose, in the same handler:

- **Deleted a row:** focus the next row's button, or the previous one if it was the last. If the list is now empty, focus its heading. A heading isn't on the route, so give it `tabindex="-1"` first (§1).
- **Closed something:** return focus to the button that opened it. [04-modal-dialogs.md](04-modal-dialogs.md) shows `<dialog>` doing this for you.
- **Changed page in a single-page app:** focus the new page's `<h1>`, with `tabindex="-1"`. A real page load puts Arun at the top of the new page. A client-side route change replaces the content and leaves focus on a link that may no longer exist.

---

## 5. Telling Arun about changes somewhere else

Focus is how Arun learns about the thing he's standing at. Changes anywhere else on the page, like "3 suggestions", "Saved" or "Ticket added to basket", happen silently unless you announce them. A **live region** is how you do that: an element whose text changes are read out without focus moving there.

```html
<div role="status"></div>
```

```js
document.querySelector('[role=status]').textContent = 'Saved';
```

```
before:
status (live="polite", atomic=true, relevant="additions text")
after:
status (live="polite", atomic=true, relevant="additions text")
  StaticText "Saved"
```

The empty region is already in the tree, waiting. When text appears in it, the browser tells the screen reader, which reads "Saved" out. `role="status"` is a shorthand for `aria-live="polite"` and `aria-atomic="true"`. "Polite" means the screen reader waits until it finishes the current sentence. `role="alert"` is the urgent version and interrupts. Use it for errors that need attention now, and nothing else.

A live region has one rule that a lot of people miss. **The region has to be in the page before its text changes.** The screen reader watches regions that already exist. If you insert a `<div role="status">` that already contains "Saved", the screen reader often says nothing, because the region and its text arrived together, and there was no change to announce. Put the empty region in the page when it loads, and set its `textContent` later.

Chrome also has `document.ariaNotify('Saved')` and the same method on elements. It asks the screen reader to speak a message directly, with no region in the DOM.

---

## 6. Seeing where focus is

A sighted keyboard user follows focus by its outline. Remove it with `outline: none` and they're moving through the page with no idea where they are. The reason people remove it is that clicking a button with the mouse shows a ring that nobody asked for. `:focus-visible` solves that. It matches when the browser thinks a focus ring would help:

```html
<button id="btn">Add to tour</button>
<input id="inp" aria-label="Email">
<div id="card" tabindex="0">Card</div>
```

```
#btn   mouse click -> false   Tab -> true
#inp   mouse click -> true   Tab -> true
#card  mouse click -> false   Tab -> true
card.focus() after a mouse click -> false
card.focus() after a key press  -> true
```

**Mouse click.** On a button, or on the `<div>` with a `tabindex`, it didn't match, so no ring appears.

**Text fields.** These always matched, because you need to see where you're typing whichever way you got there.

**Focus moved by script.** It followed whatever happened last. After a click, the `<div>` focused by `focus()` had no ring. After a key press it did. So a custom component that moves focus itself still gets the right ring.

So style `:focus-visible`, not `:focus`, and never remove the outline without putting something as visible in its place.

The other way to lose sight of focus is for something to cover it. With a 64-pixel sticky header, tabbing backwards up a long list of links:

```
no scroll-padding                    Shift+Tab x29: 5 of 29 links were under the header, e.g. "Object 14" at top=22px
html { scroll-padding-top: 80px }    Shift+Tab x29: 0 of 29 links were under the header
```

When focus moves above the visible area, the browser scrolls just enough to bring the element to the top of the window, and the header is sitting there. `scroll-padding-top` tells the browser to keep that strip clear when it scrolls. WCAG 2.2 made this a requirement of its own, *Focus Not Obscured*.
