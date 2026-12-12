# Lesson 12 — TypeScript and JSX: translating is not checking

Level: intermediate. Why build tools turn TypeScript into JavaScript without checking the types, where the type check runs instead, the tsconfig flags that per-file translation needs, the webpack loader choices, and JSX for React in both tools. Examples use Vite 8.4.2 (create-vite 9.4, TypeScript 7.0, @vitejs/plugin-react 6.3), webpack 5.112 (ts-loader 9.6 with TypeScript 6.0, fork-ts-checker-webpack-plugin 9.2, babel-loader 10.1 with Babel 8.1), React 19.3, Node 22.13 and Chrome 158.

## 1. Two separate jobs

Turning TypeScript into JavaScript mostly means deleting things: the type annotations, the `type` declarations, the `: number` after a parameter. That can be done one file at a time, looking at nothing else. Checking the types is a different job. To know whether `total(expenses)` is called correctly, the checker needs the types from every file that `expenses` and `total` come from, so it has to read the whole program.

Build tools do only the first job. Vite's dev server translates each file when the browser asks for it ([lesson 6](06-why-vite-starts-fast.md) §2), which works only because translating needs nothing but that one file. In the publishing house, the translators translate each chapter but do not fact-check it. The fact-checker is a separate job, done by the TypeScript compiler, `tsc`.

This lesson starts from the tracker as it was at the end of [lesson 4](04-webpack-plugins-and-dev-server.md) (webpack) and [lesson 5](05-first-vite-project.md) (Vite). In both versions, Neha renames `src/expenses.js` to `src/expenses.ts`, adds types, and changes the import in `main.js` to `'./expenses.ts'`. The third expense was typed into a form, so its amount arrived as a string:

```ts
type Expense = { id: number; date: string; note: string; amount: number };

export const expenses: Expense[] = [
  { id: 1, date: '2026-11-02', note: 'Groceries', amount: 2340 },
  { id: 2, date: '2026-11-05', note: 'Train pass', amount: 1500 },
  { id: 3, date: '2026-11-09', note: 'Dinner out', amount: '1820' },
];

export function total(list: Expense[]): number {
  return list.reduce((sum, e) => sum + e.amount, 0);
}
```

The type says `amount: number`, and `'1820'` is a string. Any type checker rejects this file.

## 2. Vite builds it, and the total is wrong

In the Vite version, `npx vite build` printed its usual list of files and `✓ built in 56ms`, with no warning. The built page showed the three rows as before, but the last line said `Total: ₹3,84,01,820.00`. That is over three crore rupees instead of ₹5,660. `reduce` added 2340 and 1500 to get 3840. Then `3840 + '1820'` joined the two as text, giving `'38401820'`, and `Intl.NumberFormat` formatted that string as a number. This is exactly the kind of bug the type was written to catch.

The dev server shows what happened. This is `src/expenses.ts` as the browser received it:

```js
export const expenses = [
	…
		note: "Dinner out",
		amount: "1820"
	}
];
export function total(list) {
	return list.reduce((sum, e) => sum + e.amount, 0);
}
```

Oxc, the translator inside Vite, deleted the `Expense` type and the annotations and left everything else alone. It never compared `"1820"` with `number`.

## 3. `tsc --noEmit` is the checker

Neha installs TypeScript and copies `tsconfig.json` from a fresh `vanilla-ts` project made by create-vite 9.4. Then:

```
$ npx tsc --noEmit
src/expenses.ts(6,52): error TS2322: Type 'string' is not assignable to type 'number'.
```

`--noEmit` means "check, but do not write any JavaScript", since Vite writes the JavaScript. The command exits with code 1, so a CI job that runs it fails.

The templates already wire this in. The `vanilla-ts` template's `package.json` has `"build": "tsc && vite build"`, and the `react-ts` template has `"build": "tsc -b && vite build"`. The `-b` makes `tsc` follow the template's project references: `tsconfig.app.json` covers `src/` and `tsconfig.node.json` covers `vite.config.ts`, so the config file is checked too. With the `vanilla-ts` script, Neha's build stopped before Vite started:

```
> expense-tracker-vite@0.0.0 build
> tsc && vite build

src/expenses.ts(6,52): error TS2322: Type 'string' is not assignable to type 'number'.
```

`npm run dev` never runs `tsc`. During development, the editor marks type errors as Neha writes, and the dev server serves the code anyway. The build script and CI are where the check is enforced.

The template's `tsconfig.json` is written for a bundler that translates file by file. The part that matters here:

```json
"types": ["vite/client"],
"moduleResolution": "bundler",
"allowImportingTsExtensions": true,
"verbatimModuleSyntax": true,
"moduleDetection": "force",
"noEmit": true,
"erasableSyntaxOnly": true,
```

`noEmit` is set in the file, so `tsc` alone only checks. `vite/client` gives TypeScript the types of `import.meta.env` and `import.meta.hot`. `allowImportingTsExtensions` allows `import … from './expenses.ts'`, which is fine because `tsc` never writes output. The next section explains `verbatimModuleSyntax` and `erasableSyntaxOnly`. One more detail matters for webpack in §5: create-vite 9.4 installs TypeScript 7.0, the compiler rewritten in Go (`npx tsc --version` printed `Version 7.0.2`).

## 4. What a per-file translator cannot know

Neha moves the `Expense` type into `src/types.ts`, and has `expenses.ts` pass it on so other files can import it from one place:

```ts
import type { Expense } from './types.ts';
export { Expense } from './types.ts';
```

`tsc`, reading the whole program, knows that `Expense` is a type, and could delete the second line. Oxc sees only `expenses.ts`. From this file alone, `Expense` might be a function or a constant in `types.ts`, so Oxc keeps the line. The build then failed:

```
[MISSING_EXPORT] "Expense" is not exported by "src/types.ts".
   ╭─[ src/expenses.ts:1:10 ]
   │
 1 │ export { Expense } from "./types.ts";
   │          ───┬───  
   │             ╰───── Missing export
───╯
```

In the dev server, the page showed only "Total:", and the console said `The requested module '/expense-tracker/src/types.ts' does not provide an export named 'Expense'`. The browser loaded `types.ts`, found it empty after translation, and could not link the modules.

`verbatimModuleSyntax` makes `tsc` reject code that a per-file translator cannot handle, so the mistake shows up in the check rather than in the browser:

```
src/expenses.ts(2,10): error TS1205: Re-exporting a type when 'verbatimModuleSyntax' is enabled requires using 'export type'.
```

The fix is `export type { Expense } from './types.ts'`. The word `type` tells every translator that the line can be deleted. The older flag `isolatedModules` does the same job, and many projects still use it.

`erasableSyntaxOnly` goes one step further. It rejects the few TypeScript features that produce JavaScript code rather than only types, such as `enum`, because those cannot be handled by deleting text. A one-line `export enum Category { Food, Travel }` gave `error TS1294: This syntax is not allowed when 'erasableSyntaxOnly' is enabled.`

## 5. webpack: check during the build, or beside it

[Lesson 3](03-webpack-loaders.md) §8 showed that webpack 5.112 can strip types by itself, without checking them. Real projects add a loader. There are three common choices, and the difference between them is where the type check happens.

**ts-loader** runs the TypeScript compiler on each `.ts` file and reports type errors as build errors. Neha adds a rule, and a small `tsconfig.json` with `"strict": true`:

```js
{
  test: /\.ts$/,
  use: 'ts-loader',
},
```

The first build failed with `TypeError: Cannot read properties of undefined (reading 'fileExists')`, coming from ts-loader. ts-loader calls TypeScript's JavaScript API, the set of functions that tools use to run the compiler from Node. The `typescript` 7.0 package does not provide that API. Its main entry exports only version information, and the rest is marked `unstable`. So in the webpack version Neha installs `typescript@6.0.3`, from the 6.0 line that is still written in JavaScript. The build then failed for the right reason:

```
ERROR in …/src/expenses.ts
./src/expenses.ts 6:51-57
[tsl] ERROR in …/src/expenses.ts(6,52)
      TS2322: Type 'string' is not assignable to type 'number'.
…
webpack 5.112.2 compiled with 1 error in 1252 ms
```

The cost is that the check runs inside the build. Every rebuild in the dev server waits for it, and in a large project that wait grows with the size of the program.

**`transpileOnly: true` with ForkTsCheckerWebpackPlugin** splits the two jobs. With `transpileOnly`, ts-loader only translates each file, like Oxc, and the same code built successfully. The plugin runs the type check in a separate process:

```js
const ForkTsCheckerWebpackPlugin = require('fork-ts-checker-webpack-plugin');
…
{
  test: /\.ts$/,
  loader: 'ts-loader',
  options: { transpileOnly: true },
},
…
new ForkTsCheckerWebpackPlugin(),
```

```
ERROR in ./src/expenses.ts:6:52
TS2322: Type 'string' is not assignable to type 'number'.
    4 |   { id: 1, date: '2026-11-02', note: 'Groceries', amount: 2340 },
    5 |   { id: 2, date: '2026-11-05', note: 'Train pass', amount: 1500 },
  > 6 |   { id: 3, date: '2026-11-09', note: 'Dinner out', amount: '1820' },
      |                                                    ^^^^^^
    7 | ];
    8 |
    9 | export function total(list: Expense[]): number {

webpack 5.112.2 compiled with 1 error in 864 ms
```

In a production build the plugin waits for the check and fails the build. In development mode its `async` option is on by default, so the dev server sends the new code at once and the type errors arrive a moment later in the terminal.

**babel-loader with `@babel/preset-typescript`** deletes types the way Oxc does and never checks them. It is common in projects that already use Babel for other things. The check then comes from `tsc --noEmit` in the build script, the same arrangement as in the Vite templates. §6 sets it up, together with JSX.

## 6. JSX in both tools

Neha adds a small React component to both versions, a badge that shows how many expenses there are. It lives in `src/badge.tsx`, the page gets a `<p id="badge"></p>`, and `main.js` gets `import './badge.tsx'`:

```tsx
import { createRoot } from 'react-dom/client';
import { expenses } from './expenses.ts';

function Badge({ count }: { count: number }) {
  return <span className="badge">{count} expenses</span>;
}

createRoot(document.querySelector('#badge')!).render(<Badge count={expenses.length} />);
```

JSX is translated into function calls. With the **automatic runtime**, used since React 17, the translator also adds an import of those functions from `react/jsx-runtime` by itself, so a file with JSX does not need `import React`. [The React JSX note](../react/12.%20jsx-compilation.md) shows the output of both runtimes.

**Vite.** Neha runs `npm install react react-dom` and `npm install -D @vitejs/plugin-react`, and adds the plugin to `vite.config.js` with `plugins: [react()]`. The dev server sent `badge.tsx` like this (trimmed):

```js
…const _jsxDEV = __vite__cjsImport2_react_jsxDevRuntime["jsxDEV"];…
function Badge({ count }) {
	return /* @__PURE__ */ _jsxDEV("span", {
		className: "badge",
		children: [count, " expenses"]
	}, void 0, true, {
		fileName: _jsxFileName,
		lineNumber: 5,
		columnNumber: 10
	}, this);
}
…
$RefreshReg$(_c, "Badge");
…
```

Oxc translated the JSX into `jsxDEV` calls, the development version of `jsx`, which carries the file name and line so React's warnings can point at the source. The plugin added the `$RefreshReg$` lines and an `import.meta.hot.accept` call. That is **React Fast Refresh**, which swaps an edited component in place and keeps its state, the framework version of the accept calls from [lesson 5](05-first-vite-project.md) §4. The page showed "3 expenses". It did so without the plugin too: Vite 8 still translated the JSX and the build worked, because Oxc handles JSX by itself. What the plugin adds is mainly Fast Refresh. `@vitejs/plugin-react` 6 does not depend on Babel at all.

**webpack.** Neha switches the rule to babel-loader for both `.ts` and `.tsx`:

```js
{
  test: /\.tsx?$/,
  loader: 'babel-loader',
  options: { presets: ['@babel/preset-typescript', '@babel/preset-react'] },
},
```

The production build compiled successfully. The page showed only "Total:", and Chrome reported:

```
(0 , l(...).jsxDEV) is not a function
```

Babel 8's React preset chooses between `jsx` and `jsxDEV` from Babel's environment, which Babel takes from `NODE_ENV` and treats as `development` when it is not set. [Lesson 11](11-env-variables-and-modes.md) showed that `--mode production` does not set `NODE_ENV` in the Node process that runs the config and the loaders. So Babel wrote `jsxDEV` calls, while the bundle used React's production build, where `jsxDEV` is undefined. Passing the mode to the preset, `['@babel/preset-react', { development: !production }]`, fixed it. The page then showed "3 expenses", and also "Total: ₹3,84,01,820.00". Babel translated `expenses.ts` without a word about the string, exactly as Oxc did.

The preset's `runtime` option selects the older **classic runtime**, which turns JSX into `React.createElement` calls and expects `React` to be in scope. With `runtime: 'classic'` and no `import React` in `badge.tsx`, the page failed with `React is not defined`. With ts-loader instead of Babel, the same choice is made by the tsconfig's `jsx` setting, where `react-jsx` is the automatic runtime and `react` the classic one.
