# Dropdowns

The design for Priya's new museum website has four dropdowns on it, and they look the same. Each is a word with a small arrow next to it, and a panel that appears underneath when you click.

- **"Visit"** in the main navigation opens a list of links: opening hours, tickets.
- **"Sort by"** on the collection page lets you pick newest, oldest, or artist A–Z.
- **The search box** shows suggestions underneath as you type.
- **"Actions"** on each object opens Add to my tour, Share, and Report a problem.

In the museum building, those would be four different things. One is a cupboard you open and look inside. One is a rack of audio guides in different languages, where you take exactly one. One is a desk where you start saying the name of an object and the attendant suggests matches. One is a list of things the staff can do for you right now. Arun uses each of them differently, so the guide has to say which one he's at.

The question that sorts them is what's inside the panel:

**Links to other pages** make a **disclosure**: a button that shows and hides a region (§2).

**One value to choose** is a **`<select>`** (§3).

**Text you type, with suggestions** is a **combobox** (§4).

**Commands that act on this page** make a **menu** (§5).

---

## 1. Why the difference matters to Arun

Each of these has its own role, and each role comes with its own keys ([03-keyboard-and-focus.md](03-keyboard-and-focus.md) §3). A disclosure is an ordinary button, and the links inside are ordinary links: Arun tabs through them. A `<select>` and a menu are arrow-key widgets, where Tab leaves and the arrows move inside. A combobox keeps focus in the text box while the arrows move through suggestions.

Picking the wrong role isn't a matter of a slightly wrong announcement. It changes which keys work. The most common mistake is the first dropdown built as the fourth: site navigation marked up as `role="menu"`. [02-aria-and-native-semantics.md](02-aria-and-native-semantics.md) §5 showed what that does to the links.

---

## 2. A disclosure for navigation

The "Visit" dropdown only needs to show and hide a list of links. `popover` does nearly all of it:

```html
<nav aria-label="Main">
  <button popovertarget="visit-menu">Visit</button>
  <a href="/collection">Collection</a>
  <a href="/shop">Shop</a>
</nav>
<main><h1>Ming vase</h1></main>
<ul id="visit-menu" popover>
  <li><a href="/hours">Opening hours</a></li>
  <li><a href="/tickets">Tickets</a></li>
</ul>
```

The list is at the end of the page, where a framework's portal would put it. Chrome 156:

```
button "Visit" (expanded=false)
Enter on Visit -> focus: Visit
button "Visit" (expanded=true, details="visit-menu")
Tab x4: Opening hours → Tickets → Collection → Shop | open: true
Enter, Tab, Escape -> open: false  focus: Visit
Enter, click on the heading -> open: false
```

**The state.** The button gained `expanded=true` without any `aria-expanded` in the HTML. Chrome also linked it to the list with `details`, because the list is far away from it in the DOM.

**Focus order.** Focus stayed on "Visit", which is right for a disclosure. The next Tab went into the list, even though the list is the last thing in the DOM. The browser puts an open popover's contents in the Tab order straight after the button that opened it. After the last link, Tab carried on to "Collection".

**Closing.** Escape closed the list and put focus back on "Visit". A click anywhere outside closed it too.

The list stayed open when focus moved on to "Collection". That's allowed for a disclosure. If you'd rather it closed, listen for `focusout` on the list and call `hidePopover()` when focus has moved outside it.

There's no `role` anywhere, and no `aria-haspopup`. That attribute promises a menu, listbox, tree, grid or dialog, and a list of links is none of those. `<details>` and `<summary>` give you a disclosure too ([02-aria-and-native-semantics.md](02-aria-and-native-semantics.md) §3). They're a better fit for content that opens in place and pushes the page down, such as an FAQ answer, than for a panel that floats over the page.

A popover is not a dialog. It doesn't make the rest of the page inert, and it doesn't move focus. For a panel that floats but should block the page behind it, use `<dialog>` with `showModal()` ([04-modal-dialogs.md](04-modal-dialogs.md) §2).

---

## 3. Choosing one value: `<select>`

"Sort by" is a `<select>`. Teams built custom ones mainly because a `<select>` couldn't be styled, and the custom ones were where a lot of accessibility bugs lived. Here's what the native one gives you:

```html
<label for="sort">Sort by</label>
<select id="sort">
  <option>Newest</option>
  <option>Oldest</option>
  <option>Artist A–Z</option>
</select>
```

```
generic
  LabelText
    StaticText "Sort by"
  combobox "Sort by" (hasPopup="menu", expanded=false)
    MenuListPopup
      option "Newest" (selected=true)
      option "Oldest" (selected=false)
      option "Artist A–Z" (selected=false)
type "a" -> value: Artist A–Z
```

You didn't write any of this. The tree calls the select a combobox, and its name, "Sort by", comes from the `<label>`. Every option says whether it's the selected one. Arun can also choose by typing: with the select focused, pressing "a" picked "Artist A–Z" without opening the list. The arrow keys and Escape work too, and on a phone it opens the phone's own picker.

The styling problem now has an answer. `appearance: base-select` turns the `<select>` and its picker into ordinary boxes you can style, and lets options hold markup:

```html
<style>
  select, ::picker(select) { appearance: base-select; }
</style>
<label for="gallery">Gallery</label>
<select id="gallery">
  <button><selectedcontent></selectedcontent></button>
  <option value="ceramics"><img src="ceramics.png" alt=""> Ceramics <small>Room 4</small></option>
  <option value="textiles"><img src="textiles.png" alt=""> Textiles <small>Room 7</small></option>
</select>
```

```
Space      -> open: true  focus: option "ceramics"  value: "ceramics"
ArrowDown  -> open: true  focus: option "textiles"  value: "ceramics"
generic
  LabelText
    StaticText "Gallery"
  combobox "Gallery" (hasPopup="menu", expanded=true)
    MenuListPopup
      option "Ceramics Room 4" (selected=true)
        generic
          StaticText "Room 4"
      option "Textiles Room 7" (selected=false)
        generic
          StaticText "Room 7"
Enter      -> open: false  focus: select  value: "textiles"
```

**Space opened it.** Focus moved onto the selected option. ArrowDown and a mouse click open it too.

**ArrowDown moved focus** to "Textiles" but didn't change the value yet. That only happens when the choice is made.

**Enter chose "Textiles"**, closed the picker, and put focus back on the `<select>`.

The tree is the same shape as a plain `<select>`, so Arun gets the same experience as before, and nobody had to write a key handler. Note the option names, though. An option's name is all of its text, so Arun hears "Ceramics Room 4". The images have `alt=""` so they add nothing. With real alt text, it would be read out as part of every option.

`<selectedcontent>` copies the chosen option's markup into the button, so the closed select shows the image too. A browser that doesn't support `base-select` ignores all of this and shows an ordinary `<select>`, so it's safe to use now.

---

## 4. Typing with suggestions: combobox

The search box is the hardest of the four, because Arun is doing two things at once: typing, and moving through the suggestions. HTML has a basic version built in, `<input list>` with a `<datalist>`:

```html
<label for="q">Search the collection</label>
<input id="q" list="objects">
<datalist id="objects">
  <option value="Ming vase">
  <option value="Tang horse">
  <option value="Tapestry">
</datalist>
```

```
combobox "Search the collection" (autocomplete="list", hasPopup="listbox")
```

It's a real combobox in the tree. But you can't style the suggestion list at all, and each browser decides how to match what's typed against the options. When a design needs more than that, you build the ARIA combobox pattern. Its key parts are the attributes on the input:

```html
<style>[role=listbox] { list-style: none; } [aria-selected=true] { background: #def; }</style>
<label for="q">Search the collection</label>
<input id="q" role="combobox" aria-expanded="false" aria-controls="q-list" aria-autocomplete="list">
<ul id="q-list" role="listbox" aria-label="Suggestions" hidden></ul>
<div id="q-status" role="status" class="visually-hidden"></div>
```

`visually-hidden` is the clipping class from [01-the-accessibility-tree.md](01-the-accessibility-tree.md) §2: the status text is in the tree for Arun, and not on screen.

```js
const objects = ['Ming vase', 'Tang horse', 'Tapestry', 'Vase of flowers', 'Silver vase'];
const input = document.getElementById('q');
const list = document.getElementById('q-list');
const status = document.getElementById('q-status');
let active = -1;

function options() {
  return [...list.querySelectorAll('[role=option]')];
}

function setActive(i) {
  options().forEach((o, j) => o.setAttribute('aria-selected', String(j === i)));
  active = i;
  if (i >= 0) input.setAttribute('aria-activedescendant', options()[i].id);
  else input.removeAttribute('aria-activedescendant');
}

function show(matches) {
  list.innerHTML = matches
    .map((m, i) => `<li role="option" id="q-opt-${i}" aria-selected="false">${m}</li>`)
    .join('');
  list.hidden = matches.length === 0;
  input.setAttribute('aria-expanded', String(!list.hidden));
  status.textContent = `${matches.length} suggestions`;
  setActive(-1);
}

function close() {
  list.hidden = true;
  input.setAttribute('aria-expanded', 'false');
  setActive(-1);
}

function choose(option) {
  input.value = option.textContent;
  close();
}

input.addEventListener('input', () => {
  const text = input.value.toLowerCase();
  show(text ? objects.filter((o) => o.toLowerCase().includes(text)) : []);
});

input.addEventListener('keydown', (e) => {
  const count = options().length;
  if (e.key === 'ArrowDown' && count) setActive((active + 1) % count);
  else if (e.key === 'ArrowUp' && count) setActive((active - 1 + count) % count);
  else if (e.key === 'Enter' && active >= 0) choose(options()[active]);
  else if (e.key === 'Escape') close();
  else return;
  e.preventDefault();
});

list.addEventListener('click', (e) => {
  const option = e.target.closest('[role=option]');
  if (option) choose(option);
});
```

Typing "vase", then pressing ArrowDown twice, then Enter:

```
-- typed "vase", ArrowDown x2; document.activeElement: #q
LabelText
  StaticText "Search the collection"
combobox "Search the collection" (autocomplete="list", hasPopup="listbox", expanded=true, activedescendant="q-opt-1", controls="q-list")
listbox "Suggestions" (multiselectable=false, orientation="vertical")
  option "Ming vase" (selected=false)
  option "Vase of flowers" (selected=true)
  option "Silver vase" (selected=false)
status (live="polite", atomic=true, relevant="additions text")
  StaticText "3 suggestions"
-- Enter; input value: "Vase of flowers"
LabelText
  StaticText "Search the collection"
combobox "Search the collection" (autocomplete="list", hasPopup="listbox", expanded=false)
status (live="polite", atomic=true, relevant="additions text")
  StaticText "3 suggestions"
```

**Typing.** Each keystroke rebuilt the list and set `expanded=true`. The status region got "3 suggestions", which Arun hears without leaving the input, because it's a live region ([03-keyboard-and-focus.md](03-keyboard-and-focus.md) §5). Without it, he wouldn't know that any suggestions had appeared.

**Arrows.** Real focus never left the input, because Arun might want to carry on typing. `aria-activedescendant` pointed at "Vase of flowers", so the screen reader read that out as the item in focus. This is the case §2 of [03-keyboard-and-focus.md](03-keyboard-and-focus.md) mentioned, where roving tabindex won't work.

**Enter.** The chosen text went into the input, and the list closed with `expanded=false`.

Each attribute here has to be kept up to date by your code, since none of them does anything on its own ([02-aria-and-native-semantics.md](02-aria-and-native-semantics.md) §3). `aria-expanded` is the one most often left stale, because there are several ways to close the list: Enter, Escape, a click on an option, and the input becoming empty.

---

## 5. Commands: the menu button

"Actions" is the one dropdown that really is a menu. Its items do something on this page, and none of them goes anywhere. This is the case `role="menu"` exists for, and it brings the keyboard behaviour of a menu in a desktop program: arrows move through the items, Escape closes the menu, and focus moves into it as it opens.

`popover` again handles the opening and closing, and you add the arrow keys:

```html
<h2>Ming vase</h2>
<button popovertarget="actions" aria-haspopup="menu">Actions</button>
<div id="actions" popover role="menu" aria-label="Actions">
  <button role="menuitem" tabindex="-1">Add to my tour</button>
  <button role="menuitem" tabindex="-1">Share</button>
  <button role="menuitem" tabindex="-1">Report a problem</button>
</div>
<a href="/next">Next object</a>
```

```js
const menu = document.getElementById('actions');
const items = [...menu.querySelectorAll('[role=menuitem]')];

menu.addEventListener('toggle', (e) => {
  if (e.newState === 'open') items[0].focus();
});

menu.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    menu.hidePopover();
    return;
  }
  const i = items.indexOf(document.activeElement);
  let next;
  if (e.key === 'ArrowDown') next = (i + 1) % items.length;
  else if (e.key === 'ArrowUp') next = (i - 1 + items.length) % items.length;
  else if (e.key === 'Home') next = 0;
  else if (e.key === 'End') next = items.length - 1;
  else return;
  e.preventDefault();
  items[next].focus();
});
```

```
heading "Ming vase" (level=2)
button "Actions" (hasPopup="menu", expanded=true)
menu "Actions" (orientation="vertical")
  menuitem "Add to my tour"
  menuitem "Share"
  menuitem "Report a problem"
link "Next object"
Enter      -> Add to my tour     open: true
ArrowDown  -> Share              open: true
ArrowDown  -> Report a problem   open: true
ArrowDown  -> Add to my tour     open: true
End        -> Report a problem   open: true
Escape     -> Actions            open: false
Enter, Tab -> Next object        open: false
```

**Opening.** `aria-haspopup="menu"` made the button announce that it opens a menu, and `popover` set `expanded`. The `toggle` handler moved focus to the first item, because in a menu, unlike a disclosure, focus goes in as the menu opens.

**Arrows.** The items moved in a loop, with Home and End jumping to the ends. The items have `tabindex="-1"`, so Tab never stops on them one by one.

**Escape** closed the menu and put focus back on "Actions". `popover` did that, with no code.

**Tab** closed the menu and moved on to "Next object". The handler hides the popover without calling `preventDefault()`. Hiding it sends focus back to "Actions", and the Tab then carries on from there as normal.

The Authoring Practices Guide adds type-ahead to menus as well, so pressing "S" jumps to "Share". In a short menu it's optional. In a long one, people expect it.
