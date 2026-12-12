# Lesson 6 — Why Vite's dev server starts fast

Level: intermediate. Why Vite's dev server is ready almost at once, where the work goes instead, why npm packages are pre-bundled, why the production build is still a bundle, and where the approach gets slow. Measured with Vite 8.4, webpack 5.112 and webpack-dev-server 5.2 on Node 22, with Chrome 158.

## 1. What webpack does before it can serve a page

When webpack-dev-server starts, it builds the whole bundle first ([lesson 4](04-webpack-plugins-and-dev-server.md) §5). It reads the entry, follows every import, runs every file through its loaders, joins the results into `main.js`, and keeps that in memory. Only then can it answer the browser. If the browser asks earlier, the request waits.

In the publishing house, the proof desk cannot hand Neha anything until the whole proof copy is bound. A thin book binds quickly. A thick one keeps the author waiting every morning. The time grows with the size of the app, because every module has to be read and translated before the first page appears.

## 2. What Vite does instead

Vite starts its server without translating Neha's source files. It starts listening for HTTP requests straight away. In the background, it looks through the code for npm packages that are imported, and pre-bundles them (§4).

The source files are handled later, one at a time, when the browser asks for them. [Lesson 5](05-first-vite-project.md) §3 showed the result: one request per file, each translated just before it is sent. Vite leaves the work of following imports to the browser, which already knows how to load native modules ([lesson 1](01-why-build-tools.md) §3). A file the current page never imports, such as the code for a settings screen nobody opened, is never translated at all.

The translating is also fast. Vite 8 uses Oxc, a JavaScript and TypeScript toolkit written in Rust, where many webpack setups run Babel, which is written in JavaScript.

## 3. Measured: start-up and first page

To see this, a script generated plain JavaScript apps of three sizes, made of small modules that each export a few functions, plus `date-fns`. Each app was run with webpack-dev-server and with Vite. A headless Chrome opened the page as soon as each server said it was ready. The times are the middle of three runs on a MacBook.

| App size | webpack: server ready | webpack: first page | Vite: server ready | Vite: first page | Vite: requests |
| --- | --- | --- | --- | --- | --- |
| 151 modules | 1.6 s | 0.07 s | 0.19 s | 0.17 s | 156 |
| 1,501 modules | 2.1 s | 0.17 s | 0.22 s | 1.1 s | 1,506 |
| 6,001 modules | 3.3 s | 0.45 s | 0.33 s | 4.3 s | 6,006 |

1. **webpack's start grows with the app.** It went from 1.6 s to 3.3 s, because all 6,001 modules were built before the server was ready. After that, the page itself was quick: two requests, the page and one bundle.
2. **Vite's start barely moved.** It stayed between 0.19 s and 0.33 s, because the server did not translate any modules while starting.
3. **The work moved to the first page load.** Vite's page made one request per module, and each file was translated when it was first asked for. At 6,001 modules, Vite took 0.33 s + 4.3 s = 4.6 s to a finished page, and webpack took 3.3 s + 0.45 s = 3.8 s. The requests go to the same machine, so there is no network delay, but six thousand of them still take time.

These test modules were plain JavaScript with no loaders, which is the cheapest case for webpack. In real projects, each file usually goes through babel-loader or ts-loader before webpack can bundle it, and that is where large webpack apps lose most of their start-up time. Storybook measured [61 seconds for webpack 5 to start and show a story](https://storybook.js.org/blog/storybook-performance-from-webpack-to-vite/) on the large Carbon design system project, and [Strapi's write-up](https://strapi.io/blog/vite-es-modules-hmr-front-end-workflow) reports about 170 ms for Vite against about 2.5 s for webpack on a large project. So the short answer to "why is Vite's dev server fast" is: it doesn't bundle your code before serving, it translates only what the page asks for, and it translates with fast native tools.

## 4. Pre-bundling npm packages

Vite does bundle one thing in development: the npm packages. There are two reasons.

**Many packages are not native modules.** A lot of npm code is still written in the older CommonJS format, with `require()` and `module.exports`. A browser cannot import that. Pre-bundling converts such packages into native modules.

**Some packages are hundreds of files.** `date-fns` 4.4 is one example. Loaded file by file in [lesson 1](01-why-build-tools.md) §5, it cost 308 requests and 9.7 s on a slow connection. Pre-bundled, it is a single file of 438,640 bytes and one request ([lesson 5](05-first-vite-project.md) §3).

In Vite 8, pre-bundling is done by Rolldown, the same bundler that makes the production build. Earlier versions of Vite used esbuild for this. The results are saved in `node_modules/.vite/deps/`, together with a `_metadata.json` file (trimmed):

```json
{
  "hash": "a1cd0089",
  "configHash": "f09d2869",
  "lockfileHash": "ff7efa90",
  "browserHash": "422b4705",
  "optimized": {
    "date-fns": {
      "src": "../../date-fns/index.js",
      "file": "date-fns.js",
      …
    }
  }
}
```

The saved files survive restarts. Vite redoes pre-bundling when the lockfile or the Vite config changes, which is what `lockfileHash` and `configHash` record. If you edit a file inside `node_modules` by hand, for example to debug a package, Vite will not notice. `vite --force` makes it pre-bundle again.

The address the browser receives carries a version: `/node_modules/.vite/deps/date-fns.js?v=4b07461d`. Vite tells the browser it may keep these files for a long time without asking again. When the packages change, the `?v=` value changes, so the browser fetches the new file. In the ring binder of lesson 5, the chapters quoted from other books are bound into one booklet once, and the reader keeps that booklet until a new edition is stamped on it.

## 5. Why the production build is still a bundle

If the browser can load native modules, why bundle for production at all? Because of what [lesson 1](01-why-build-tools.md) §5 measured. On a real network, every request has a delay, and the browser only finds out about an import after the file containing it has arrived. Loose files form a waterfall. Neha's unbundled page took 9.7 s on a slow connection, and the bundled one took 0.4 s. On the dev machine the server is local, so the delay is close to zero, which is why the ring binder works there and not for real visitors. A bundler also makes the output smaller in ways loose files can't: it leaves out unused code ([lesson 8](08-tree-shaking.md)), minifies, and splits the code into chunks that load when needed ([lesson 7](07-code-splitting.md)).

So Vite runs two different paths. In development, your files are served loose. For production, Rolldown bundles them ([lesson 5](05-first-vite-project.md) §5). That means some problems show up only in the build, such as a different CSS order once stylesheets are combined, or a package that behaves differently once bundled. Before Vite 8 the gap was wider, because development used esbuild and the build used Rollup, two different tools. Vite 8 uses Rolldown for both, but your own files are still unbundled in development. Running `npm run build` and `npm run preview` before shipping catches these problems.

## 6. Edits in a big app, and where the approach gets slow

The same apps from §3 were used to time edits. A script changed a colour in `style.css` and measured how long until the page showed it. Then it changed a label in one module and timed it again. Nothing in these apps accepts JavaScript updates, so that edit reloads the whole page in both tools ([lesson 5](05-first-vite-project.md) §4).

| App size | webpack: CSS edit | Vite: CSS edit | webpack: JS edit (reload) | Vite: JS edit (reload) |
| --- | --- | --- | --- | --- |
| 151 modules | 0.11 s | 0.10 s | 0.13 s | 0.13 s |
| 1,501 modules | 0.19 s | 0.05 s | 0.26 s | 0.77 s |
| 6,001 modules | 0.45 s | 0.15 s | 0.71 s | 2.7 s |

**Hot updates stay quick in Vite.** For the CSS edit, webpack rebuilt and re-sent part of its in-memory bundle, and that grew from 0.11 s to 0.45 s with the app. Vite translated one file and sent it, and stayed between 0.05 s and 0.15 s at every size. This is what people mean when they say Vite's HMR does not slow down as the app grows. It holds whenever the edit can be swapped in place, which is what framework plugins such as React Fast Refresh arrange for components.

**Full reloads get slow in Vite.** A reload makes the browser ask for every module again. At 6,001 modules that took 2.7 s in Vite, against 0.71 s for webpack's single bundle.

Very large Vite apps feel both of these costs: a slow first page load in the morning, and slow reloads. Vite has two options for them. `server.warmup.clientFiles` lists files that Vite should translate as soon as it starts, before the browser asks, so the first page load does not wait for them. And Vite 8.4 has an option called `experimental.bundledDev`, which its own documentation calls highly experimental. It bundles in development too, the way webpack does, while keeping Vite's fast tools.
