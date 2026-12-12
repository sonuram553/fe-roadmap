# Build tool lessons

A beginner-to-intermediate course on frontend build tools: what they do, and how to use the two you are most likely to meet, webpack and Vite. Written against webpack 5.112 and Vite 8.4 on Node 22, with Chrome 157 and 158. Every output quoted in the lessons comes from actually running the code.

The lessons follow Neha building a small expense tracker, first with no build tool at all, then with webpack, then with Vite. From lesson 7 on, each topic is shown in both tools. They build on each other, so read them in order.

**Beginner**

1. [Why build tools exist](01-why-build-tools.md): script tags and globals, native modules, bare package names, the request waterfall, JSX and TypeScript, the jobs a build tool does
2. [A first webpack build](02-first-webpack-build.md): installing, zero config, `webpack.config.js`, what's inside a bundle, production mode, watch mode
3. [Loaders: teaching webpack other file types](03-webpack-loaders.md)
4. [Plugins and the dev server](04-webpack-plugins-and-dev-server.md)
5. [A first Vite project](05-first-vite-project.md): `npm create vite`, `index.html` as the entry, what the dev server sends, hot updates and `import.meta.hot`, the production build, `public/`, `vite preview` and `base`

**Intermediate**

6. [Why Vite's dev server starts fast](06-why-vite-starts-fast.md): serving on demand vs bundling first, start-up and first-page measurements, dependency pre-bundling, why production is still bundled, edits in a big app
7. [Code splitting and lazy loading](07-code-splitting.md): dynamic `import()`, chunk names, `splitChunks` and the vendor chunk, prefetch, Vite's `codeSplitting` groups, `modulepreload` and waterfalls
8. [Tree shaking and side effects](08-tree-shaking.md): lodash vs lodash-es, why ES modules can be shaken, the `sideEffects` field and the dropped-CSS bug, `/*#__PURE__*/`
9. [Content hashes and caching](09-hashes-and-caching.md): `[contenthash]`, which names change after an edit, `runtimeChunk`, `Cache-Control` for hashed files and `index.html`, old chunks after a deploy
10. [Source maps](10-source-maps.md): a minified stack trace, `devtool` and `build.sourcemap`, mapping a trace back, hidden maps for error trackers
11. [Environment variables and modes](11-env-variables-and-modes.md): `NODE_ENV`, DefinePlugin and `JSON.stringify`, `.env` files and prefixes, `--mode staging`, `loadEnv`, leaked secrets
12. [TypeScript and JSX: translating is not checking](12-typescript-and-jsx.md): `tsc --noEmit`, `verbatimModuleSyntax`, ts-loader vs fork-ts-checker vs babel-loader, JSX runtimes and Fast Refresh
13. [Writing your own plugin](13-writing-a-plugin.md): a Vite plugin with a virtual module, the `transform` hook, Rollup plugins in Vite, a webpack plugin that emits a file
