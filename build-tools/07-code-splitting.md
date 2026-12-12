# Lesson 7 — Code splitting and lazy loading

Level: intermediate. Splitting code into chunks that load on demand with dynamic `import()`, in webpack and in Vite: the files each tool writes, chunk names, webpack's `splitChunks` and prefetch hints, Vite's `modulepreload` and manual chunks, and waterfalls. Examples use webpack 5.112, Vite 8.4.2 (Rolldown 1.4), chart.js 4.6 and Node 22, with Chrome 158.

## 1. A chart that most visits never open

This lesson starts from the tracker as it was at the end of [lesson 4](04-webpack-plugins-and-dev-server.md) (the webpack version) and [lesson 5](05-first-vite-project.md) (the Vite version). Neha wants a bar chart of the expenses and picks chart.js. It is a big library, and most visits to the tracker are to add an expense, not to look at a chart. A normal `import` at the top of `main.js` would put chart.js into the one bundle, and every visitor would download it before the list appears.

So the chart goes into its own file, `src/chart-view.js`:

```js
import Chart from 'chart.js/auto';

export function showChart(container, expenses) {
  const canvas = document.createElement('canvas');
  container.append(canvas);
  new Chart(canvas, {
    type: 'bar',
    data: {
      labels: expenses.map((e) => e.note),
      datasets: [{ label: 'Amount (₹)', data: expenses.map((e) => e.amount) }],
    },
  });
}
```

The page gets `<button id="show-chart">Show chart</button>` and an empty `<div id="chart"></div>`, and `main.js` loads the chart view only when the button is clicked:

```js
document.querySelector('#show-chart').addEventListener('click', async () => {
  const { showChart } = await import('./chart-view.js');
  showChart(document.querySelector('#chart'), expenses);
});
```

`import('./chart-view.js')` looks like a function call. It returns a promise, and the promise resolves to the module's exports once the module has been downloaded and run. Both bundlers treat it as a **split point**: the imported file, and everything only it needs, go into a separate file called a **chunk**, which the browser downloads the first time this line runs. In the publishing house, the chart is a second volume that is posted only when the reader asks for it.

Real apps mostly split by page. In React, `const Reports = React.lazy(() => import('./Reports.jsx'))` makes a route its own chunk ([lazy loading in React](../react/10.lazy-loading.md)). Underneath, it is the same `import()`.

## 2. webpack: the chunk, and the request on click

`npm run build` printed (trimmed):

```
  asset 349.main.js 214 KiB [emitted] [minimized] (id hint: vendors) 1 related asset
  asset main.js 22 KiB [emitted] [minimized] (name: main)
  asset index.html 390 bytes [emitted] [minimized]
  asset 804.main.js 335 bytes [emitted] [minimized]
asset main.css 158 bytes [compared for emit] (name: main)
```

There are two new files, not one. `804.main.js` (335 bytes) is Neha's `chart-view.js`. `349.main.js` (214 KiB) is chart.js, which webpack moved into a chunk of its own; §4 explains why. `main.js` grew from 19.9 KiB to 22 KiB, mostly for the code that loads chunks on demand.

A puppeteer script opened the page, listed the requests, and then clicked the button:

```
200 document http://localhost:5751/
200 stylesheet http://localhost:5751/main.css
200 script http://localhost:5751/main.js
200 image http://localhost:5751/dac65e51de4dc8e321b7.png
--- click Show chart ---
200 script http://localhost:5751/804.main.js
200 script http://localhost:5751/349.main.js
```

The chart code did not load with the page. It arrived on the click, and the chart was drawn. Here is the click handler in the built `main.js`:

```js
const{showChart:t}=await Promise.all([n.e(349),n.e(804)]).then(()=>n(804))
```

`n` is `__webpack_require__` from [lesson 2](02-first-webpack-build.md) §4, renamed by the minifier. `n.e(id)` loads one chunk by adding a `<script>` tag for it, and returns a promise. webpack knows at build time that the chart view needs both chunks, so it asks for both at once, and runs module 804 when both have arrived.

The numbers are chunk ids. In production, webpack gives each chunk a short number based on its path, which stays the same from build to build. The file name pattern for chunks is `output.chunkFilename`. Neha's config doesn't set it, so webpack made one from `filename: 'main.js'` by putting the id in front: `[id].main.js`.

## 3. Naming webpack chunks

`804.main.js` says nothing about what is inside. webpack reads a **magic comment** inside `import()` to name a chunk:

```js
await import(/* webpackChunkName: "chart-view" */ './chart-view.js');
```

The build then said `asset 25.main.js 334 bytes … (name: chart-view)`. The chunk had a name, but the file name pattern had no place for it. Adding `chunkFilename: '[name].js'` to `output` fixed that:

```
  asset 349.js 214 KiB [emitted] [minimized] (id hint: vendors) 1 related asset
  asset main.js 22 KiB [emitted] [minimized] (name: main)
  asset chart-view.js 334 bytes [emitted] [minimized] (name: chart-view)
```

The chart.js chunk is still `349.js`. In production, chunks that `splitChunks` creates get only an id and an "id hint", not a name. Names mostly help people who read build output or use a bundle analyser. Real deploys also put a content hash into every file name ([lesson 9](09-hashes-and-caching.md)).

## 4. `splitChunks`: what webpack splits on its own

The chart.js chunk came from `optimization.splitChunks`, which is on by default. Its default rules are: look only at lazy chunks (`chunks: 'async'`), and move a piece of one into its own chunk if it comes from `node_modules` (the `defaultVendors` group) or is used by two or more chunks (the `default` group), and is at least 20 kB before minifying (`minSize: 20000` in production). chart.js passed. date-fns did not move, because it is in `main.js`, which loads with the page.

`chunks: 'all'` applies the same rules to the chunks that load with the page:

```js
optimization: {
  splitChunks: { chunks: 'all' },
},
```

The first build stopped:

```
[webpack-cli] ✖ Error: Conflict: Multiple chunks emit assets to the same filename main.js (chunks 792 and 488)
```

The new vendor chunk loads with the page, so its file name comes from `output.filename`, and that was the fixed name `main.js`. With `filename: '[name].js'` the build worked:

```
    asset 349.js 214 KiB [compared for emit] [minimized] (id hint: vendors) 1 related asset
    asset chart-view.js 334 bytes [compared for emit] [minimized] (name: chart-view)
    asset 488.js 18.8 KiB [emitted] [minimized] (id hint: vendors)
    asset main.js 3.71 KiB [emitted] [minimized] (name: main)
```

date-fns moved into `488.js`, and `main.js` shrank to 3.71 KiB: Neha's code and webpack's runtime. HtmlWebpackPlugin put both into the page, `<script defer src=488.js></script><script defer src=main.js></script>`, so the first visit makes one more request than before.

The gain is in caching. Neha's code changes with every release, and date-fns changes only when Neha upgrades it. With a content hash in the names (`[name].[contenthash:8].js`), the build wrote `main.7ef98904.js`, `488.50928975.js`, `349.8901ede9.js` and `chart-view.b1d99dc2.js`. Neha added a fourth expense to `expenses.js` and built again. Only one file got a new name, `main.3ed38b99.js`. A returning visitor downloads 3.79 KiB of new code and keeps the date-fns file from the browser cache. Without the split, every release would send date-fns again inside a new `main.js`.

Hashed names have one cost for lazy loading. A tab opened before a deploy still asks for the old `chart-view` file when the button is clicked, and if the deploy deleted it, the chart never loads; [lesson 9](09-hashes-and-caching.md) §7 shows the error each tool reports and how to recover.

## 5. Prefetch and preload hints

Splitting makes the first load smaller, but now the click has to wait for 214 KiB. A second magic comment starts that download early:

```js
await import(/* webpackChunkName: "chart-view", webpackPrefetch: true */ './chart-view.js');
```

After `main.js` ran, webpack's runtime added `<link rel="prefetch">` tags for both chunks, and the browser fetched them while the page was idle:

```
…
200 other http://localhost:5752/chart-view.b1d99dc2.js
200 other http://localhost:5752/349.8901ede9.js
--- click Show chart ---
200 script http://localhost:5752/chart-view.b1d99dc2.js (from cache)
200 script http://localhost:5752/349.8901ede9.js (from cache)
```

The click found both files in the HTTP cache. Prefetch has the lowest priority, so it doesn't compete with the page's own files ([`prefetch` in the HTML notes](../html/performance/03-preload-scanner-and-resource-hints.md) §6). It only helps if the response may be cached. This server sent `Cache-Control: max-age=3600`. Against the earlier server, which sends `no-store`, the chunks were prefetched and then downloaded a second time on the click.

`webpackPreload: true` is the urgent version. It is meant for a chunk that is needed at the same time as the chunk that imports it. Put on the `import()` in `main.js`, it did nothing here: no link was added, and nothing was fetched before the click.

## 6. Vite: the chunk, and the request on click

The Vite version needs no config for this. `npm run build` printed:

```
dist/index.html                       0.66 kB │ gzip:  0.37 kB
dist/assets/logo-CorlkoSS.png         9.05 kB
dist/assets/index-Bu38RQxo.css        0.12 kB │ gzip:  0.13 kB
dist/assets/index-J6oYxU_O.js        22.58 kB │ gzip:  6.97 kB
dist/assets/chart-view-BLzjrJEJ.js  216.12 kB │ gzip: 73.95 kB
```

The chunk is named after the file, with a hash. Unlike webpack, Rolldown did not move chart.js into a chunk of its own: one dynamic import gave one chunk, with the library inside. The click test looked like webpack's. The page loaded the HTML, the CSS, `index-J6oYxU_O.js`, the logo and the favicon, and the only request on the click was `200 script http://localhost:5753/expense-tracker/assets/chart-view-BLzjrJEJ.js`.

In the built `index-J6oYxU_O.js`, the import is still a real `import()` that the browser runs, wrapped in a helper:

```js
await _e(async()=>{let{showChart:e}=await import(`./chart-view-BLzjrJEJ.js`);return{showChart:e}},[])
```

`_e` is Vite's preload helper (`__vitePreload` before minifying). The `[]` is the list of other files the chunk needs. It is empty because this chunk contains everything it needs. §8 shows what the helper does when the list is not empty.

## 7. Manual chunks in Vite 8

Vite 8 builds with Rolldown, and Rolldown's option for choosing chunks by hand is `output.codeSplitting`, passed through `build.rolldownOptions`. Neha first tries the classic setup, one vendor chunk for everything in `node_modules`:

```js
export default defineConfig({
  base: '/expense-tracker/',
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'vendor', test: /node_modules/ }],
        },
      },
    },
  },
});
```

```
dist/assets/chart-view-CIIRxymk.js    0.24 kB │ gzip:  0.20 kB
dist/assets/index-RjOmGN9M.js         3.56 kB │ gzip:  1.65 kB
dist/assets/vendor-CGvMWUJm.js      235.33 kB │ gzip: 79.12 kB
```

`dist/index.html` gained `<link rel="modulepreload" crossorigin href="/expense-tracker/assets/vendor-CGvMWUJm.js">`. The vendor chunk holds date-fns, which the page needs at once, and chart.js, which it doesn't. So chart.js was back in the first load, and one catch-all vendor group had undone the lazy loading. webpack's `chunks: 'all'` in §4 kept the two libraries apart, because different chunks need them. A group for chart.js alone fixes it:

```js
groups: [{ name: 'chartjs', test: /node_modules[\\/]chart\.js/ }],
```

```
dist/assets/chart-view-DDn_MMJ8.js    0.24 kB │ gzip:  0.20 kB
dist/assets/index-BkcD3BTF.js        22.74 kB │ gzip:  7.05 kB
dist/assets/chartjs-BLcNllkJ.js     215.93 kB │ gzip: 73.85 kB
```

Rollup's `manualChunks` option still exists, but Rolldown marks it deprecated. The function form, `manualChunks(id) { if (id.includes('node_modules/chart.js')) return 'chartjs'; }` under the older `build.rollupOptions` name, built exactly the same files without a warning. The object form, common in Rollup-era configs, failed the build:

```
Warning: Invalid output options (1 issue found)
- For the "manualChunks". Invalid type: Expected Function but received Object. 
…
error during build:
  Build failed with 1 error:
  TypeError: manualChunks is not a function
```

## 8. `modulepreload`, and waterfalls

`chart-view` now needs another chunk. Its first line is `import{t as e}from"./chartjs-BLcNllkJ.js"`. If the browser just ran `import()`, it would download `chart-view`, read that line, and only then ask for the 216 kB chart.js chunk. When each download can start only after the previous one finishes, the chain is called a **waterfall**. Vite prevents this one. The preload list for the click now names both files, and the helper added a `<link rel="modulepreload">` for each, so both requests started together:

```
--- click Show chart ---
  start +1082ms http://localhost:5753/expense-tracker/assets/chart-view-DDn_MMJ8.js
  start +1082ms http://localhost:5753/expense-tracker/assets/chartjs-BLcNllkJ.js
```

With `build.modulePreload: false`, the second request waited for the first:

```
  start +1070ms http://localhost:5753/expense-tracker/assets/chart-view-DDn_MMJ8.js
200 script http://localhost:5753/expense-tracker/assets/chart-view-DDn_MMJ8.js (done +1080ms)
  start +1080ms http://localhost:5753/expense-tracker/assets/chartjs-BLcNllkJ.js
```

On localhost that costs 10 ms. On a phone network it costs a full round trip per step. Rolldown also makes shared chunks without being asked. When Neha added a second lazy view, a pie chart that also imports chart.js, the build put chart.js into `auto-BLcNllkJ.js` (named after chart.js's `auto.js`), and listed it in the preload list of both views. webpack does the same job with the `Promise.all` from §2.

The bundlers only see imports written at the top of a chunk. They cannot fix a waterfall that comes from code running in order: a lazy route whose component, once it renders, lazily imports a chart, which then fetches its data. Each step starts only after the previous one has run. The fixes are to start the later import earlier (when the route starts loading, or on hover), to prefetch it, or to import it normally inside the route's chunk so the two ship together.
