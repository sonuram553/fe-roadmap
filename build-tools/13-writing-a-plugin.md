# Lesson 13 — Writing your own plugin

Level: intermediate. What a plugin is in Vite and in webpack, a virtual module that hands build-time values to the page, what the `transform` hook receives, why Vite can use Rollup plugins, and a webpack plugin that adds a file to the build. Examples use Vite 8.4 (Rolldown 1.4), webpack 5.112 and @rollup/plugin-virtual 3.1 on Node 22, with Chrome 158.

## 1. The job, and why it needs a plugin

Neha wants the footer of the tracker to say which version is running and when it was built, so a bug report can say "Version 1.2.0, built on Tuesday". The lesson starts from the tracker as it was at the end of lessons 4 and 5. Neha sets `"version": "1.2.0"` in both `package.json` files and adds `<footer id="build"></footer>` to both pages.

Both values exist only on Neha's machine, at build time. The version is in `package.json`, which the browser never sees, and the build time is the clock at the moment of the build. Something inside the build has to hand them to the code.

A loader can't do this well. As [lesson 4](04-webpack-plugins-and-dev-server.md) §1 showed, a webpack loader turns one file into a module at the moment webpack reads it, and sees nothing else. A plugin hooks into the build itself and can act at any stage: invent a module, change any file's code, or add a file to the output. That is the short answer to "what's the difference between a loader and a plugin". Vite and Rolldown have no loaders at all. In Vite, the one-file job a loader does is done by a plugin hook called `transform` (§4).

In the publishing house, writing a plugin is hiring your own member of staff and telling them at which stage of the print run to step in. Each stage is called a **hook**.

## 2. A Vite plugin is an object with hooks

A Vite plugin is a plain object with a `name` and some functions whose names are hooks. Vite calls each function at its stage. Vite's own type definition starts with `interface Plugin<A = any> extends Rolldown.Plugin<A>`: a Vite plugin is a Rolldown plugin with extra hooks.

The hooks from Rolldown, which have the same names and arguments as in Rollup, are about modules. `resolveId` answers "where does this import point?", `load` answers "what is in that module?", and `transform` changes a module's code. Bundle hooks such as `generateBundle` work on the output files. The Vite-only hooks are about Vite's own features: `config` (change the config), `configureServer` (add your own handlers to the dev server), `transformIndexHtml` (change the page) and `handleHotUpdate` or the newer `hotUpdate` (custom hot updates).

Most of "how would you write a plugin to do X" is choosing the hook for the stage where X belongs. To make up a module, use `resolveId` and `load`. To change code, use `transform`. To add or change output files, use `generateBundle` in Vite or `processAssets` in webpack (§6).

## 3. A virtual module: `virtual:build-info`

Neha writes the plugin as a function that returns the object, which is the usual pattern because it lets a plugin take options. `build-info-plugin.js`, next to the config:

```js
import { readFileSync } from 'node:fs';

const virtualId = 'virtual:build-info';
const resolvedId = '\0' + virtualId;

export default function buildInfo() {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const builtAt = new Date().toISOString();

  return {
    name: 'build-info',
    resolveId(source) {
      if (source === virtualId) return resolvedId;
    },
    load(id) {
      if (id === resolvedId) {
        return `export const version = ${JSON.stringify(version)};
export const builtAt = ${JSON.stringify(builtAt)};`;
      }
    },
  };
}
```

It goes into `vite.config.js` as `plugins: [buildInfo()]`, and `main.js` imports from it like any other module:

```js
import { version, builtAt } from 'virtual:build-info';

document.querySelector('#build').textContent = `Version ${version}, built ${builtAt}`;
```

**`resolveId` claims the import.** Vite calls it with the import exactly as written, `'virtual:build-info'`. Returning an id means "this one is mine, and this is its name". Returning nothing means "not mine", and Vite asks the next plugin.

**`load` supplies the code.** Vite calls it with that id, and the plugin returns the module's source as a string. There is no file on disk. A module that a plugin makes up like this is a **virtual module**. The `virtual:` in the name is only a habit that tells readers so.

**The `\0` prefix is a convention from Rollup.** An id that starts with a null byte tells other plugins that it is not a real file, so they should not try to read it from disk or change it.

With `npm run dev`, the footer said `Version 1.2.0, built 2026-12-12T20:16:15.938Z` (the `Z` means the time is in UTC). The page made one more request than in [lesson 5](05-first-vite-project.md) §3:

```
200 script http://localhost:5781/expense-tracker/@id/__x00__virtual:build-info
```

The dev server runs `resolveId` and `load` when the browser asks for the module. A null byte can't go into a URL, so Vite writes it as `__x00__`. The response was the two lines that `load` returned, plus a source map. In development, `builtAt` is the moment the dev server started, because that is when the config called `buildInfo()`. It stays the same until the server restarts.

`npm run build` printed `✓ 313 modules transformed.`, one more than lesson 5's 312, and the built JavaScript holds the values as plain constants:

```js
var de=`1.2.0`,fe=`2026-12-12T20:18:29.977Z`;document.querySelector(`#logo`).src=e,document.querySelector(`#build`).textContent=`Versi…
```

This has a cost. Neha ran `npm run build` twice in a row without changing any code. The first build wrote `index-DnhMWPJH.js` and the second wrote `index-CLJG41fk.js`. The time is part of the bundle's contents, so the hash in its name changes on every build, and after every deploy each visitor downloads the whole bundle again ([lesson 9](09-hashes-and-caching.md)). The version alone changes only once per release. A build time that changes every build is better kept out of the main bundle, for example in a separate file like the one webpack writes in §6.

## 4. What `transform` receives

To see what `transform` gets, Neha adds a second plugin that only prints, for every module, its id and the first 40 characters of its code:

```js
const peek = {
  name: 'peek',
  transform(code, id) {
    console.log(JSON.stringify(id.replace(process.cwd(), '')), JSON.stringify(code.slice(0, 40)));
  },
};
```

With `plugins: [buildInfo(), peek]`, `vite build` printed (trimmed):

```
vite v8.4.2 building client environment for production...
"\u0000rolldown/runtime.js" "export var __create = Object.create;\nexp"
transforming...
"/index.html" "<!doctype html>\n<html lang=\"en\">\n  <head"
"/src/main.js" "import './style.css';\nimport logoUrl fro"
"\u0000vite/modulepreload-polyfill.js" "(function polyfill() {\n  const relList ="
"\u0000virtual:build-info" "export const version = \"1.2.0\";\nexport c"
"/src/style.css" "body {\n  font-family: system-ui, sans-se"
"/src/images/logo.png" "export default import.meta.ROLLDOWN_FILE"
"/src/expenses.js" "export const expenses = [\n  { id: 1, dat"
"/src/format.js" "import { format } from 'date-fns';\n\nexpo"
"/node_modules/date-fns/index.js" "// This file is generated automatically "
…
```

**Every module passes through, once.** `transform` gets the code as a string and the module's id, which is the full file path (the plugin cut the project folder off to keep the lines short). That includes files in `node_modules` and, in a build, `index.html` itself.

**Other plugins have already been at work.** The image arrives as a JavaScript module, because Vite's asset plugin loaded it as one. CSS is still CSS at this point.

**Vite and Rolldown use the `\0` convention too.** `\0rolldown/runtime.js` and `\0vite/modulepreload-polyfill.js` are their own virtual modules.

To change a module, `transform` returns the new code, plus a source map if it moved lines around ([lesson 10](10-source-maps.md)). Returning nothing leaves the module as it was.

Two options control when a plugin runs. `enforce: 'pre'` puts the plugin before Vite's core plugins: for a file `answer.ts`, the plugin above received `const answer = 42;` with the type already removed, and with `enforce: 'pre'` it received `const answer: number = 42;`. `apply: 'build'` (or `'serve'`) turns a plugin on only for `vite build` (or only for the dev server).

## 5. Why Vite can use Rollup plugins

Because a Vite plugin is a Rolldown plugin, and Rolldown follows Rollup's plugin API, many plugins written for Rollup work in Vite unchanged. Neha tried `@rollup/plugin-virtual`, which was written for Rollup and knows nothing about Vite, in place of the plugin from §3:

```js
import virtual from '@rollup/plugin-virtual';

export default defineConfig({
  base: '/expense-tracker/',
  plugins: [
    virtual({
      'virtual:build-info': `export const version = "1.2.0"; export const builtAt = "from @rollup/plugin-virtual";`,
    }),
  ],
});
```

The dev page's footer said `Version 1.2.0, built from @rollup/plugin-virtual`, and the built JavaScript contained the same text.

There is one limit. In development there is no bundle, so the dev server calls the module hooks but not the hooks that work on the bundle. A plugin that logged each hook once printed `buildStart`, `load` and `transform` under the dev server, and those plus `renderChunk` and `generateBundle` in the build. A Rollup plugin that does its work on the finished bundle does nothing in development. This is one more reason why a problem can appear only in the build ([lesson 6](06-why-vite-starts-fast.md) §5).

## 6. A webpack plugin is a class with `apply`

For the webpack version, Neha wants the build to write a `build-info.json` file next to the bundle, with the version, the time and the output files with their sizes. A webpack plugin is an object with an `apply` method, usually written as a class so it can take options. `build-info-plugin.js`:

```js
class BuildInfoPlugin {
  constructor(info) {
    this.info = info;
  }

  apply(compiler) {
    const { Compilation, sources } = compiler.webpack;

    compiler.hooks.thisCompilation.tap('BuildInfoPlugin', (compilation) => {
      compilation.hooks.processAssets.tap(
        { name: 'BuildInfoPlugin', stage: Compilation.PROCESS_ASSETS_STAGE_SUMMARIZE },
        (assets) => {
          const files = {};
          for (const [name, source] of Object.entries(assets)) files[name] = source.size();
          const json = JSON.stringify({ ...this.info, files }, null, 2);
          compilation.emitAsset('build-info.json', new sources.RawSource(json));
        },
      );
    });
  }
}

module.exports = BuildInfoPlugin;
```

**`apply(compiler)` runs once.** webpack calls it at startup with the compiler, the object that runs every build. `compiler.webpack` is the webpack package that is running this build. Using it, instead of `require('webpack')` in the plugin file, avoids getting a second copy of webpack with different classes.

**`tap` registers a function on a hook.** `thisCompilation` fires when a new compilation starts. A compilation is one build of the module graph, and in watch mode or under the dev server each rebuild is a new one.

**`processAssets` runs when the output files exist.** It runs in stages, and `PROCESS_ASSETS_STAGE_SUMMARIZE` is a late one, meant for files that describe the others. `assets` maps each file name to its contents. `RawSource` wraps a string so that webpack can treat it as a file, and `emitAsset` adds it to the output.

In `webpack.config.js`, Neha reads `version` from `package.json`, computes `builtAt` once with `new Date().toISOString()`, and adds `new BuildInfoPlugin({ version, builtAt })` to `plugins`. `npm run build` printed (trimmed):

```
assets by status 20.5 KiB [emitted]
  asset main.js 20 KiB [emitted] [minimized] (name: main)
  asset index.html 354 bytes [emitted] [minimized]
  asset build-info.json 186 bytes [emitted]
…
webpack 5.112.2 compiled successfully in 855 ms
```

and `dist/build-info.json` was:

```json
{
  "version": "1.2.0",
  "builtAt": "2026-12-12T20:17:23.660Z",
  "files": {
    "main.css": 158,
    "main.js": 20497,
    "dac65e51de4dc8e321b7.png": 9051,
    "index.html": 354
  }
}
```

This is the loader-and-plugin difference in practice. The list of output files and their final sizes is something no loader can know, because a loader only ever sees one source file.

The stage decides what the plugin sees. With `PROCESS_ASSETS_STAGE_ADDITIONAL`, the earliest stage, the list had no `index.html`, and `main.js` was 102,677 bytes because it was not minified yet. HtmlWebpackPlugin and the minifier both work at stages between the two.

The choice of `thisCompilation` matters too. With `compiler.hooks.compilation` instead, the build failed:

```
ERROR in Conflict: Multiple assets emit different content to the same filename build-info.json
```

HtmlWebpackPlugin builds the page template in a smaller compilation of its own, called a child compilation. The `compilation` hook fires for child compilations as well, so the plugin ran twice and both runs wrote `build-info.json`. `thisCompilation` fires only for the main one.

## 7. Getting the values into webpack's page

`build-info.json` sits next to the bundle, but the footer needs the values inside the code. In webpack the usual tool is DefinePlugin, which replaces names in the code with values at build time ([lesson 11](11-env-variables-and-modes.md)). Neha adds `new webpack.DefinePlugin({ __VERSION__: JSON.stringify(version), __BUILT_AT__: JSON.stringify(builtAt) })` next to `BuildInfoPlugin`, with the same `builtAt`, so the page and the JSON file agree. `main.js` uses `` `Version ${__VERSION__}, built ${__BUILT_AT__}` ``, and the built `main.js` contained:

```js
#build").textContent="Version 1.2.0, built 2026-12-12T20:17:23.660Z"
```

The minifier joined the replaced values into a single string. webpack 5.112 can also do the virtual-module version: its experimental `webpack.experiments.schemes.VirtualUrlPlugin` takes `{ 'build-info': '<module code>' }`, and with it the same `import { version, builtAt } from 'virtual:build-info'` from §3 built, and the bundle contained the same footer text.
