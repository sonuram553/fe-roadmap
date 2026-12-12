# Lesson 10 — Source maps

Level: intermediate. What a production error looks like in a minified bundle, what a source map is, webpack's `devtool` setting, Vite's `build.sourcemap`, mapping a real stack trace back to the source, and how to keep maps away from the public while an error tracker still uses them. Examples use webpack 5.112, Vite 8.4, the `source-map` package 0.8, Node 22 and Chrome 158.

## 1. An error nobody can read

This lesson starts from the tracker as it was at the end of [lesson 4](04-webpack-plugins-and-dev-server.md) (webpack) and [lesson 5](05-first-vite-project.md) (Vite). Neha adds a fourth expense to `expenses.js`, with a typo in the date:

```js
{ id: 4, date: '2026-13-45', note: 'Taxi', amount: 450 },
```

There is no 13th month, so `new Date('2026-13-45')` is an invalid date, and date-fns's `format` throws when `formatDay` passes it on. Neha builds both versions for production and opens them. Each page shows the first three rows and then stops: the fourth row is missing and "Total:" has nothing after it. A puppeteer script printed the error's `stack` property, which is also what an error-reporting service collects from users' browsers. The webpack build:

```
RangeError: Invalid time value
    at <anonymous> (http://localhost:5764/main.js:1:18950)
    at I (http://localhost:5764/main.js:1:20087)
    at <anonymous> (http://localhost:5764/main.js:1:20290)
    at <anonymous> (http://localhost:5764/main.js:1:20444)
    at <anonymous> (http://localhost:5764/main.js:1:20448)
```

The Vite build:

```
RangeError: Invalid time value
    at ce (http://localhost:5765/expense-tracker/assets/index-DB3lZxNK.js:1:19389)
    at ue (http://localhost:5765/expense-tracker/assets/index-DB3lZxNK.js:1:20302)
    at de (http://localhost:5765/expense-tracker/assets/index-DB3lZxNK.js:1:20514)
    at <anonymous> (http://localhost:5765/expense-tracker/assets/index-DB3lZxNK.js:1:20636)
```

The message says what went wrong, but not where. Minification put each bundle on one line, so every frame is on line 1, at a column around 19,000 or 20,000. The function names are the minifier's short names, such as `I` and `ce`, or none at all. Nothing in either trace says `format.js`, `formatDay` or `main.js`, and with a real app of a few hundred files, guessing is not an option.

## 2. What a source map is

A **source map** is a JSON file, written by the build next to the bundle, that records where each piece of the output came from: for a given line and column in `main.js`, which original file, line and column produced it. In the publishing house, it is a key in the margin that tells you, for any line in the printed book, which manuscript page and line it came from.

The bundle points to its map with a comment on its last line:

```js
//# sourceMappingURL=main.js.map
```

The map for the webpack build has these fields: `version` (always 3), `file`, `sources`, `sourcesContent`, `names`, `mappings` and `sourceRoot`. `sources` lists the 42 files that went into the bundle, including a few pieces of webpack's own runtime, from `webpack://expense-tracker/./src/format.js` to date-fns files such as `webpack://expense-tracker/./node_modules/date-fns/format.js`. `sourcesContent` holds the full text of each of those files. `names` holds 341 original identifiers, such as `formatDay`. `mappings` is the position table itself, packed into short base64 strings (`mBACA,MAAMA,EAAsB,…`). You never read it by hand.

Browsers download the map only when developer tools are open. Puppeteer's list of requests for the page held the page, the CSS, `main.js`, the logo and the favicon, and no `main.js.map`. So shipping a map with the bundle costs ordinary users nothing in speed. Its cost is something else (§6).

The map also does not change `error.stack`. After maps were added to both builds, the puppeteer script printed the same positions as in §1, down to `main.js:1:18950`. (The Vite file got a new hash, `index-D9wFw345.js`, because the added comment changed its content.) Chrome's DevTools console uses the map to show original files and lines, but code that reads the stack, including the error trackers in §6, gets the minified positions. The mapping has to be done afterwards, by DevTools, by a script (§5) or by the tracker's servers.

## 3. webpack: `devtool`

In webpack, one option decides whether maps are made and what kind: `devtool`. With no setting, development mode uses `eval`, which wraps each module in `eval()` (as [lesson 2](02-first-webpack-build.md) §4 showed), and production mode makes no map at all. The build in §1 had none.

Each value is a trade-off between build speed, map quality, and where the map goes. The ones you meet in real configs:

- `source-map` writes a separate `.map` file with full detail, line and column, and adds the comment. It is the slowest to build. It is for production.
- `hidden-source-map` writes the same file but leaves out the comment, so browsers never look for it (§6).
- `eval-cheap-module-source-map` is the usual choice for development. `eval` keeps each module in its own `eval()` with its own small map, so a rebuild only redoes the map of the module that changed. `cheap` records lines but not columns, which is smaller and faster. `module` maps back to the code as Neha wrote it, before loaders such as babel-loader changed it.

The plain `eval` default is fast, but it shows the code after webpack has changed it, not the original. Neha sets one value for each mode:

```js
devtool: production ? 'source-map' : 'eval-cheap-module-source-map',
```

The production build then wrote two maps (sizes in bytes):

```
9051 dac65e51de4dc8e321b7.png
328 index.html
194 main.css
402 main.css.map
20485 main.js
137155 main.js.map
```

The map is almost seven times the size of the code it describes, mostly because `sourcesContent` carries the full text of all 42 files. The CSS got a map too, because css-loader follows the `devtool` setting.

## 4. Vite: `build.sourcemap`

In development, Vite always makes maps for JavaScript. [Lesson 5](05-first-vite-project.md) §3 showed one at the end of `main.js` as the browser received it, as a `data:` address inside the file. The production build makes none unless asked. Neha turns them on in `vite.config.js`:

```js
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/expense-tracker/',
  build: {
    sourcemap: true,
  },
});
```

`npm run build` now reports the map next to the JavaScript:

```
dist/assets/index-D9wFw345.js   20.70 kB │ gzip: 6.21 kB │ map: 135.40 kB
```

and the file ends with `//# sourceMappingURL=index-D9wFw345.js.map`. The option has two other values. With `'hidden'`, the `.map` file is still written, but the comment is left out. The JavaScript then came out with the same name as in a build without maps, `index-DB3lZxNK.js`, because without the comment its content was the same. With `'inline'`, the whole map is put inside the JavaScript file as a base64 `data:` address:

```
dist/assets/index-D6-p-0rC.js   201.26 kB │ gzip: 51.63 kB │ map: 135.40 kB
```

The file every visitor downloads grew from 20.66 kB to 201.26 kB. An inline map is loaded with the code, whether DevTools is open or not, so it does not belong in a production build.

## 5. Mapping the stack trace back

To map the trace from §1 without a browser, Neha uses the `source-map` package from npm (`npm install source-map`). The script reads a stack trace, finds the `.map` file for each frame's file, and asks it for the original position:

```js
import fs from 'node:fs';
import path from 'node:path';
import { SourceMapConsumer } from 'source-map';

const [dist, site] = process.argv.slice(2);   // the build folder, and the address it was served from
for (const line of fs.readFileSync(0, 'utf8').trim().split('\n')) {
  const m = line.match(/(http\S+):(\d+):(\d+)\)?$/);
  if (!m) { console.log(line); continue; }
  const mapFile = path.join(dist, m[1].slice(site.length) + '.map');
  const map = await new SourceMapConsumer(JSON.parse(fs.readFileSync(mapFile, 'utf8')));
  const pos = map.originalPositionFor({ line: Number(m[2]), column: Number(m[3]) - 1 });
  if (!pos.source) { console.log(`    at ${m[1]}:${m[2]}:${m[3]}   (no original source)`); continue; }
  const code = map.sourceContentFor(pos.source).split('\n')[pos.line - 1].trim();
  console.log(`    at ${pos.source}:${pos.line}:${pos.column + 1}   ${code}`);
}
```

Stack traces count columns from 1 and the library counts them from 0, hence the `- 1` and `+ 1`. Given the webpack trace from §1 on standard input, it printed:

```
RangeError: Invalid time value
    at webpack://expense-tracker/node_modules/date-fns/format.js:350:11   throw new RangeError("Invalid time value");
    at webpack://expense-tracker/src/format.js:8:10   return format(new Date(isoDate), 'd MMM');
    at webpack://expense-tracker/src/main.js:13:25   li.textContent = `${formatDay(e.date)} · ${e.note} · ${formatMoney(e.amount)}`;
    at webpack://expense-tracker/src/main.js:19:1   render();
    at http://localhost:5764/main.js:1:20448   (no original source)
```

Read from the bottom up, this is the whole story. `render()` on line 19 of `main.js` called `formatDay` for a row on line 13. `formatDay` on line 8 of `format.js` passed `new Date(isoDate)` to date-fns, and date-fns threw on line 350 of its own `format.js`. The last frame is webpack's own wrapper around the bundle, which has no original file. The Vite trace mapped to the same four lines, with paths such as `../../src/format.js:8:10`, relative to the map file in `dist/assets/`.

The trace still does not say which expense had the bad date. A map gives back the place in the code, not the data. But it turns "something in a 20 kB line failed" into "`formatDay` got a date it could not read", and the fix follows from there.

## 6. Keeping maps private

A map served next to the bundle is public. `curl http://localhost:5764/main.js.map` downloaded all 137,155 bytes, and its `sourcesContent` held all 42 files, `src/format.js` exactly as Neha wrote it. With a public map, anyone can read your original code, with its real names, its comments and its folder layout, in the Sources panel of DevTools. The minified bundle was already public, so the map reveals no new behaviour, but it makes the code far easier to read and copy, and comments often say things the code does not. It is not a place to hide a secret: anything secret must not be in front-end code at all, map or no map ([lesson 11](11-env-variables-and-modes.md) is about this).

The usual production practice keeps the maps but does not serve them:

1. Build with hidden maps: `devtool: 'hidden-source-map'` in webpack, `build.sourcemap: 'hidden'` in Vite. The webpack build still wrote `main.js.map` and `main.css.map`, and `main.js` now ended with `…}()})();` and no comment.
2. Upload the `.map` files to the error tracker as part of the build or release.
3. Delete them from `dist/` before deploying, so they never reach the public server.

When a user's browser reports an error, the tracker receives the minified trace from §1 and maps it on its own servers, the way the script in §5 did. Sentry, for example, has `@sentry/webpack-plugin` and `@sentry/vite-plugin` (version 11.27 at the time of writing), which do steps 2 and 3 during the build. If the build's own map setting is left unset, the plugin turns on hidden maps itself and removes them after the upload. Its `sourcemaps.delete: true` option also removes maps you turned on.

webpack has one more value for teams that want readable traces but not readable code: `nosources-source-map` writes a map without `sourcesContent`. Neha's map shrank from 137,155 bytes to 30,387. It still had `sources`, `names` and `mappings`, so a trace can be mapped to file names and lines, but the code itself was gone.
