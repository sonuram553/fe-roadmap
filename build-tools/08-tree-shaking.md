# Lesson 8 — Tree shaking and side effects

Level: intermediate. What tree shaking removes and what it needs to work: ES module syntax, the `sideEffects` field in package.json, `/*#__PURE__*/` comments, and the build mode it runs in, in webpack and in Vite. Examples use webpack 5.112, Vite 8.4.2 (Rolldown 1.4), lodash 4.18 and lodash-es 4.18 on Node 22.

## 1. Category totals with lodash

This lesson starts from the tracker as it was at the end of [lesson 4](04-webpack-plugins-and-dev-server.md) (the webpack version) and [lesson 5](05-first-vite-project.md) (the Vite version). Neha gives each expense a category (`category: 'Food'` for the groceries and the dinner, `'Travel'` for the train pass) and wants a total per category. lodash's `groupBy` does the grouping. A new file, `src/categories.js`:

```js
import { groupBy } from 'lodash';
import { total } from './expenses.js';
import { formatMoney } from './format.js';

export function categoryTotals(list) {
  const groups = groupBy(list, 'category');
  return Object.entries(groups).map(([name, items]) => `${name}: ${formatMoney(total(items))}`);
}
```

`main.js` writes `categoryTotals(expenses).join(' · ')` into a new `<p id="categories">`, and the page shows "Food: ₹4,160.00 · Travel: ₹1,500.00".

lodash has about 300 functions, and Neha uses one. **Tree shaking** is the bundler leaving out code that nothing uses. In the publishing house, it is leaving out the quoted pages that no chapter refers to. Whether it works depends on how the quoted book is written.

## 2. Measured: lodash and lodash-es

lodash comes in two packages with the same functions. `lodash` is written as CommonJS (`require` and `module.exports`). `lodash-es` is written as ES modules (`import` and `export`). Neha built both versions of the tracker with three ways of importing `groupBy`:

| `categories.js` imports | webpack `main.js` | Vite `index-….js` |
|---|---|---|
| (before adding categories) | 19.9 KiB | 20.61 kB |
| `import { groupBy } from 'lodash'` | 89.1 KiB | 91.13 kB |
| `import groupBy from 'lodash/groupBy.js'` | 39.3 KiB | 40.82 kB |
| `import { groupBy } from 'lodash-es'` | 34.6 KiB | 36.06 kB |

webpack counts KiB (1,024 bytes) and Vite counts kB (1,000 bytes), so the two columns are close for every row.

With `lodash`, one function added about 70 KiB, which is all of lodash. The webpack build output shows why:

```
    ./src/main.js + 40 modules 99.1 KiB [built] [code generated]
    ./node_modules/lodash/lodash.js 533 KiB [built] [code generated]
```

lodash is one 533 KiB file, and webpack kept it whole, next to Neha's joined-up modules. Vite did the same.

With `lodash-es`, the build said `./src/main.js + 165 modules 186 KiB`, where the `lodash` build said `+ 40 modules`. So `groupBy` brought 125 small lodash-es files, and the bundle was still 14.7 KiB bigger than before categories. Tree shaking leaves out what is not used, but it keeps everything the used function needs. `groupBy` accepts shorthands like `'category'` in place of a function, and the code that handles those shorthands comes along. JavaScript now has `Object.groupBy` built in, which would cost nothing.

`lodash/groupBy.js` is the old workaround: a separate CommonJS file per function, which pulls in only the files that function requires.

## 3. Why tree shaking needs `import` and `export`

ES module syntax is static. `import` and `export` can only appear at the top level of a file, and the names are written out in the source. A bundler can read every file and know which exports are used, without running any code.

CommonJS is ordinary code. `require()` is a function call, and its argument can be built at run time. `module.exports` is an ordinary object, which code can fill in, change, or read with a property name computed at run time. lodash's main file builds its export by running a function, `var _ = runInContext();`, which attaches every lodash function to `_`, and then assigns `_` to `module.exports`. A bundler cannot tell from reading the file which of those functions will be read, so it has to keep all of them.

This is why libraries ship an ES module build, and why "does the library ship ES modules?" matters when choosing a dependency. The same rule applies to your own code: a file that uses `require` and `module.exports` is kept whole.

## 4. `sideEffects`: skipping whole files

`import { groupBy } from 'lodash-es'` first reaches `lodash-es/lodash.js`, an index file with 322 `export … from` lines, one per function. To skip that file and the hundreds it points to, the bundler must be sure that loading it does nothing except define exports.

Some files do more when they load. A file can set a global, add an event listener, or add CSS to the page. That is called a **side effect**. lodash-es has many files like `_Map.js`, which runs a function call at the top level:

```js
var Map = getNative(root, 'Map');
export default Map;
```

A bundler can't be sure `getNative()` is harmless, so without more information it would have to keep `_Map.js`, and every file it imports, even when nothing uses `Map`. The `sideEffects` field in a package's `package.json` gives that information. lodash-es and date-fns both have:

```json
"sideEffects": false
```

This is the package author's promise that none of its files does anything on load that matters if its exports are unused. With it, the bundler goes from the index straight to the files that define what is used, and leaves the rest out. That is how webpack went straight to `date-fns/format.js` in [lesson 2](02-first-webpack-build.md) §4, and its dev build does the same with lodash-es:

```js
/* harmony import */ var lodash_es__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(/*! lodash-es */ "./node_modules/lodash-es/groupBy.js");
```

webpack has an option to ignore the field, `optimization.sideEffects: false`. With it, the lodash-es build became:

```
  asset main.js 118 KiB [emitted] [minimized] (name: main) 1 related asset
…
  ./src/main.js + 949 modules 1.11 MiB [built] [code generated]
```

The same app was 34.6 KiB with 165 modules when webpack trusted the field. Without the field, every file the two index files import is part of the build, and whatever the minifier can't prove harmless, such as a top-level `getNative()` call, stays in.

## 5. `"sideEffects": false` in your own package.json

Neha reads that `"sideEffects": false` makes bundles smaller and adds it to the tracker's own `package.json`. Two imports in `main.js` give no names. `import './style.css'` is there only so the stylesheet gets added ([lesson 3](03-webpack-loaders.md) §1). The other is a new file, `src/report-errors.js`, imported with `import './report-errors.js'`, which sends errors from the page to the server:

```js
window.addEventListener('error', (event) => {
  navigator.sendBeacon('/api/errors', event.message);
});
```

Both files exist only for their side effects, and the field has just told the bundler there are none. The webpack build:

```
asset main.js 34.6 KiB [emitted] [minimized] (name: main)
asset index.html 310 bytes [emitted] [minimized]
orphan modules 580 KiB (javascript) 157 bytes (css/mini-extract) 883 bytes (runtime) [orphan] 405 modules
…
webpack 5.112.2 compiled successfully in 1085 ms
```

`main.css` is gone from the list, and the 157-byte stylesheet sits among the "orphan modules", the ones built but not included. `dist/index.html` has no `<link>`, so the page has no styles. Searching `main.js` for `sendBeacon` found nothing, so errors are no longer reported. The build printed no warning.

Vite behaved differently for the two files. The build still had `index-Bu38RQxo.css` and its `<link>`, because Vite always treats CSS imports as having side effects. But `sendBeacon` was missing from Vite's JavaScript too. Rolldown reads the same field, and dropped `report-errors.js` without a word.

The field accepts a list of files that do have side effects. With `"sideEffects": ["*.css"]`, webpack wrote `main.css` again, but `report-errors.js` was still missing in both tools. It came back only with the file named too:

```json
"sideEffects": [
  "*.css",
  "./src/report-errors.js"
],
```

With that, both builds contained `sendBeacon`, at 34.8 KiB and 36.14 kB. Then Neha removed the field completely, and the builds were exactly the same sizes. The field had saved the app nothing. It matters for libraries, whose users import a few exports from many files. In an app, almost every file is used anyway, and each file imported only for its side effects is one more file the field can silently drop.

## 6. `/*#__PURE__*/`

`sideEffects` works per file. Inside a file, the minifier decides line by line. Neha adds a dollar formatter to `format.js` for a future feature, and nothing uses it yet:

```js
export const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
```

Both production builds removed the export, but kept the call. In webpack's `main.js`:

```js
…"d MMM")}new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"});con…
```

The result is thrown away, but the minifier can't prove that calling a constructor has no side effects, so it keeps the call. Vite's build had the same statement. A `/*#__PURE__*/` comment in front of a call tells the minifier that the call has no side effects, so it can be removed if its result is unused:

```js
export const usd = /*#__PURE__*/ new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
```

With it, neither build contained `en-US",{style` any more, and Vite's file came out with the same hash as before `usd` existed. You rarely write this comment yourself. Compilers add it, for example in front of every `React.createElement` call in compiled JSX ([JSX compilation](../react/12.%20jsx-compilation.md)), so that unused components can be removed.

## 7. Tree shaking happens in production builds

In webpack, tree shaking is two steps. webpack marks the exports that nothing uses, and the minifier deletes the code. Only production mode does both. A development build doesn't even mark: `npx webpack --mode development --devtool false` produced no markers at all. Turning marking on with `--optimization-used-exports` shows it in `format.js`:

```js
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   formatDay: () => (/* binding */ formatDay),
/* harmony export */   formatMoney: () => (/* binding */ formatMoney)
/* harmony export */ });
/* unused harmony export usd */
…
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
```

`usd` is no longer exported, but its code is still there. Without a minifier, it stays.

Vite's dev server doesn't shake anything. It serves each file as it is ([lesson 5](05-first-vite-project.md) §3), and the npm packages as pre-bundled files. In development, `categories.js` imported `/expense-tracker/node_modules/.vite/deps/lodash-es.js?v=c8818452`, a 503,670-byte file holding all of lodash-es. Rolldown removes the unused code only in `vite build`.

So bundle size can only be judged from a production build, in both tools.
