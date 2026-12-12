# Lesson 5 — A first Vite project

Level: beginner. Creating a Vite project, what its dev server actually sends to the browser, hot updates, the production build, and deploying the result. Examples use Vite 8.4 (created with create-vite 9.4) on Node 22, with Chrome 158.

## 1. Creating the project

Neha keeps the webpack version of the tracker and starts a Vite version next to it:

```bash
npm create vite@latest expense-tracker-vite -- --template vanilla
cd expense-tracker-vite
npm install
```

`npm create vite` downloads a small program called create-vite and runs it ([what `npm create` does](../npm/2.%20npm-create.md)). It writes a starter project and exits. The `vanilla` template means plain JavaScript with no framework. The `--` passes `--template vanilla` through npm to create-vite.

The new `package.json` is short:

```json
{
  "name": "expense-tracker-vite",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "devDependencies": {
    "vite": "^8.4.0"
  }
}
```

Compare it with the webpack version after [lesson 4](04-webpack-plugins-and-dev-server.md). That one needed webpack, webpack-cli, webpack-dev-server, css-loader, style-loader, html-webpack-plugin, mini-css-extract-plugin, and a config file to tie them together. Here there is one package and no config file at all. Vite has a dev server, CSS handling, image handling and a production build built in.

The starter project has a demo counter. Neha deletes the demo files (`src/counter.js`, the pictures in `src/assets/` and `public/icons.svg`), copies `main.js`, `expenses.js`, `format.js`, `style.css` and `images/logo.png` from the webpack version into `src/`, and runs `npm install date-fns`. `main.js` is exactly as it was at the end of [lesson 3](03-webpack-loaders.md) §5. It still starts with `import './style.css'` and `import logoUrl from './images/logo.png'`, and both work without any setup. Vite understands CSS, images, JSON and TypeScript files out of the box.

## 2. `index.html` is the entry point

In webpack, the entry point is a JavaScript file, and the HTML page is written afterwards by a plugin ([lesson 4](04-webpack-plugins-and-dev-server.md) §2). Vite turns this around. The page is the entry point. `index.html` sits at the top of the project, not in `src/` or `public/`, and Neha edits it directly:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <title>Expenses</title>
  </head>
  <body>
    <img id="logo" alt="Expense tracker" width="48" height="48">
    <ul id="list"></ul>
    <p>Total: <strong id="total"></strong></p>
    <input id="draft" placeholder="New expense">
    <script type="module" src="/src/main.js"></script>
  </body>
</html>
```

Vite reads this page, finds the script tag, and follows the imports from `main.js` onwards. Two details matter. The tag says `type="module"`, because in development Vite gives the browser real native modules, the kind from [lesson 1](01-why-build-tools.md) §3. And the address starts with `/`, which Vite reads as "from the top of the project".

## 3. What the dev server sends

`npm run dev` printed:

```
> expense-tracker-vite@0.0.0 dev
> vite


  VITE v8.4.2  ready in 484 ms

  ➜  Local:   http://localhost:5173/
  ➜  Network: use --host to expose
```

The page at `http://localhost:5173/` showed the three expenses and "Total: ₹5,660.00". Chrome made these requests to draw it:

```
200 document http://localhost:5173/
200 script http://localhost:5173/src/main.js
200 script http://localhost:5173/src/style.css
200 script http://localhost:5173/src/images/logo.png?import
200 script http://localhost:5173/src/expenses.js
200 script http://localhost:5173/src/format.js
200 script http://localhost:5173/node_modules/.vite/deps/date-fns.js?v=4b07461d
200 script http://localhost:5173/@vite/client
200 script http://localhost:5173/node_modules/vite/dist/client/env.mjs
200 image http://localhost:5173/src/images/logo.png
200 other http://localhost:5173/favicon.svg
```

There is no bundle. Every one of Neha's files arrives as its own request. In the publishing house, webpack-dev-server binds a fresh proof copy after each edit and hands over the whole volume. Vite gives the reader a ring binder instead. Each chapter is handed over loose, at the moment the reader turns to it, and translated on the spot if it needs translating. Vite only has to work on a file when the browser asks for it. [Lesson 6](06-why-vite-starts-fast.md) is about why that makes the server start so fast, and what it costs.

Each file is changed a little on the way out. Here is `src/main.js` as the browser received it:

```js
import "/src/style.css";
import logoUrl from "/src/images/logo.png?import";
import { expenses, total } from "/src/expenses.js";
import { formatMoney, formatDay } from "/src/format.js";

document.querySelector('#logo').src = logoUrl;
…
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpb…
```

Only the import addresses changed. `'./expenses.js'` became `"/src/expenses.js"`, a full path from the top of the site. The line at the end is a source map, which lets the browser's developer tools show the original file ([lesson 10](10-source-maps.md)). `src/format.js` shows the bigger change:

```js
import { format } from "/node_modules/.vite/deps/date-fns.js?v=4b07461d";
```

This is the bare-name problem from [lesson 1](01-why-build-tools.md) §4. The browser cannot follow `'date-fns'`, so Vite rewrote it into a real address. That address is not date-fns's own `index.js`. When the server started, Vite found that the code imports `date-fns`, and combined the whole package into one file, `node_modules/.vite/deps/date-fns.js` (438,640 bytes). The page made one request for date-fns, where lesson 1 §5 needed 308. This step is called **dependency pre-bundling**, and [lesson 6](06-why-vite-starts-fast.md) §4 covers it.

The stylesheet arrived as JavaScript (trimmed):

```js
import { updateStyle as __vite__updateStyle, removeStyle as __vite__removeStyle } from "/@vite/client"
const __vite__id = "…/expense-tracker-vite/src/style.css"
const __vite__css = "body {\n  font-family: system-ui, sans-serif;\n  max-width: 28rem;\n  margin: 2rem auto;\n}\n…"
__vite__updateStyle(__vite__id, __vite__css)
import.meta.hot.accept()
```

`__vite__updateStyle` puts the CSS into a `<style>` element in the page. This is the same job style-loader does for webpack ([lesson 3](03-webpack-loaders.md) §2). The image import became a module with one line, `export default "/src/images/logo.png"`, so `logoUrl` holds the image's address, and the browser then fetched the image itself.

The one line Vite added to `index.html` is `<script type="module" src="/@vite/client"></script>`. That client opens a WebSocket connection to the dev server, which is how the page hears about edits. It logs `[vite] connecting...` and `[vite] connected.` in the browser console.

## 4. Hot updates

Neha ran the same test as in [lesson 4](04-webpack-plugins-and-dev-server.md) §6. A script typed `Coffee 120` into the draft field, changed the row border in `style.css` from `#ddd` to `#2a7`, and then added a fourth expense to `expenses.js`. The dev server's terminal printed one line per edit:

```
1:25:01 AM [vite] (client) hmr update /src/style.css
1:25:02 AM [vite] (client) page reload src/expenses.js
```

The CSS edit was swapped in place. The browser console said `[vite] hot updated: /src/style.css`, the border turned green, and the draft still said `Coffee 120`. The `expenses.js` edit reloaded the page. The fourth row appeared and the total became ₹6,259.00, but the draft was empty.

The reason is the same as in webpack. The stylesheet module accepts its own updates: that is the `import.meta.hot.accept()` line at the end of the code in §3. Nothing accepts a new `expenses.js`, and `main.js` is the entry, so Vite falls back to a full reload.

Vite's version of the HMR API is `import.meta.hot`, where webpack's is `import.meta.webpackHot`. Neha moves the drawing into a function, as in lesson 4 §7:

```js
import './style.css';
import logoUrl from './images/logo.png';
import { expenses, total } from './expenses.js';
import { formatMoney, formatDay } from './format.js';

document.querySelector('#logo').src = logoUrl;

function render(data) {
  const list = document.querySelector('#list');
  list.replaceChildren();
  for (const e of data.expenses) {
    const li = document.createElement('li');
    li.textContent = `${formatDay(e.date)} · ${e.note} · ${formatMoney(e.amount)}`;
    list.append(li);
  }
  document.querySelector('#total').textContent = formatMoney(data.total(data.expenses));
}

render({ expenses, total });

if (import.meta.hot) {
  import.meta.hot.accept('./expenses.js', (newModule) => render(newModule));
}
```

With this, the `expenses.js` edit logged `[vite] hot updated: /src/expenses.js via /src/main.js`. The page showed four rows and ₹6,259.00, and the draft still said `Coffee 120`.

There is one difference from webpack. Vite passes the new version of the module to the callback as `newModule`. The `expenses` that `main.js` imported at the top still points at the old version. Neha first tried lesson 4's code unchanged, with `render()` reading the imported `expenses` directly. The console still said `hot updated`, and there was no error, but the page kept three rows and ₹5,660.00. So with Vite, read the new values from the module the callback receives. In real projects you rarely write this by hand. A framework plugin, such as `@vitejs/plugin-react` with React Fast Refresh, sets up the accept calls for every component.

## 5. The production build

For production, Vite does not send loose files. It hands the code to **Rolldown**, a bundler that Vite includes. In the publishing house, the ring binder is fine at the proof desk, but the copies that go to the shops are bound by a fast printing press. [Lesson 6](06-why-vite-starts-fast.md) §5 explains why the production build is still a bundle. `npm run build` printed:

```
vite v8.4.2 building client environment for production...
transforming...
✓ 312 modules transformed.
rendering chunks...
computing gzip size...
dist/index.html                  0.54 kB │ gzip: 0.33 kB
dist/assets/logo-CorlkoSS.png    9.05 kB
dist/assets/index-Bu38RQxo.css   0.12 kB │ gzip: 0.13 kB
dist/assets/index-wdg0yA7A.js   20.59 kB │ gzip: 6.14 kB

✓ built in 312ms
```

The 312 modules are Neha's few files and about 300 files from date-fns. Rolldown reads everything the date-fns index points to, then leaves out what Neha's code never uses ([lesson 8](08-tree-shaking.md)), so the JavaScript ends up at 20.59 kB, close to webpack's 19.2 KiB in [lesson 2](02-first-webpack-build.md) §5. The output went to `dist/`, and `dist/index.html` became:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <title>Expenses</title>
    <script type="module" crossorigin src="/assets/index-wdg0yA7A.js"></script>
    <link rel="stylesheet" crossorigin href="/assets/index-Bu38RQxo.css">
  </head>
  <body>
    <img id="logo" alt="Expense tracker" width="48" height="48">
    <ul id="list"></ul>
    <p>Total: <strong id="total"></strong></p>
    <input id="draft" placeholder="New expense">
  </body>
</html>
```

Several things that took plugins and config in webpack happened here on their own:

**The CSS has its own file.** In development, the styles were added by JavaScript. In the build, they were pulled out into `index-Bu38RQxo.css` with a `<link>` in the head. The page is styled at its first paint, which is what mini-css-extract-plugin was for in [lesson 4](04-webpack-plugins-and-dev-server.md) §3.

**The file names contain hashes.** `wdg0yA7A` is made from the file's contents, so it changes only when the contents change. [Lesson 9](09-hashes-and-caching.md) shows why that lets browsers keep the files for a long time.

**The script moved into the head.** Module scripts are deferred by default, so the browser downloads it early and runs it after the page has been read ([what `defer` does](../html/performance/02-async-and-defer.md)).

**The HMR code is gone.** In a build, `import.meta.hot` is `undefined`, so Rolldown removed the whole `if` block. Searching the built JavaScript for `import.meta.hot` or `.accept(` found nothing.

There are two ways to bring in a file such as an image. The logo was imported in `main.js`, so it went through the build and came out as `assets/logo-CorlkoSS.png` with a hashed name. The favicon was not imported. It sits in `public/`, and Vite copied it into `dist/` as it was, with its name unchanged. Use `public/` for files that must keep an exact name, such as `favicon.svg` or `robots.txt`, and import everything else.

Small imported files don't become files at all. Neha imported a 16×16 SVG icon, and the build put it into the JavaScript as a `data:image/svg+xml,…` address. Vite does this for any imported asset under 4 KiB (the `build.assetsInlineLimit` option), which saves a request. The 9,051-byte logo is over the limit, so it stayed a separate file. Webpack's `type: 'asset'` makes the same choice ([lesson 3](03-webpack-loaders.md) §7).

## 6. Previewing and deploying

Neha double-clicks `dist/index.html` to check the build. The page shows only "Total:", and the console says:

```
Access to script at 'file:///assets/index-wdg0yA7A.js' from origin 'null' has been blocked by CORS policy: Cross origin requests are only supported for protocol schemes: chrome, chrome-experimental-site-token-provider, chrome-extension, chrome-untrusted, data, http, https, isolated-app.
```

Two things went wrong. Chrome does not load module scripts from a `file://` page. And the addresses start with `/`, so `/assets/…` points at the top of the disk, not at the `dist/` folder. The build has to be served over HTTP. `npm run preview` does that:

```
> expense-tracker-vite@0.0.0 preview
> vite preview

  ➜  Local:   http://localhost:4173/
  ➜  Network: use --host to expose
```

The page loaded with five requests: the page, the CSS, the JavaScript, the logo and the favicon. `vite preview` is for checking a build on your own machine. It is not a production server. In production, any static file host can serve the `dist/` folder.

Neha then puts the site where it will really live: in a folder, at `https://…/expense-tracker/`, as many hosts do (GitHub Pages project sites work this way). The page came up blank again, and the requests showed why:

```
200 document http://localhost:5731/expense-tracker/
404 other http://localhost:5731/favicon.svg
```

The script and stylesheet requests went to `http://localhost:5731/assets/…` and failed. The paths still start at the top of the site, but the site now lives one folder down. This is the first time the project needs a config file. Neha creates `vite.config.js`:

```js
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/expense-tracker/',
});
```

`defineConfig` changes nothing at run time. It only lets the editor suggest and check the options. After another build, every address in `dist/index.html` started with the folder:

```html
<script type="module" crossorigin src="/expense-tracker/assets/index-B9PoyReW.js"></script>
<link rel="stylesheet" crossorigin href="/expense-tracker/assets/index-Bu38RQxo.css">
```

The page loaded, with the logo at `/expense-tracker/assets/logo-CorlkoSS.png`. The logo's address is set from JavaScript, through `logoUrl`, and the build fixed that too. A blank page after deploying a Vite app to a folder is very often a missing `base`.
