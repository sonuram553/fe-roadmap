# Lesson 11 — Environment variables and modes

Level: intermediate. How a build puts values such as an API address into the code, the difference between development, staging and production builds, `.env` files in both tools, and why a secret in front-end code is never secret. Examples use webpack 5.112 with webpack-cli 7.3, and Vite 8.4.2, on Node 22.13, with Chrome 158.

## 1. Values are stamped in at build time

The expense tracker will soon load its expenses from a server. The server's address depends on where the app runs. On Neha's laptop it is `http://localhost:4000/api`. The test copy that the team checks before a release, called **staging**, talks to `https://staging-api.example.com`. The real site talks to `https://api.example.com`. The code should say "the API address" once, and each build should fill in the right one.

On a server, Node reads such values from environment variables at run time, through `process.env`. A browser has no environment variables and no `process`. So the build tool does the work at build time. It finds an expression such as `process.env.API_URL` in the source and replaces it with the value, written out as text. In the publishing house, this is a stamp applied at print time. Every copy carries the stamp, and anyone holding a copy can read it.

Two things follow from this. First, changing a value means building again. A bundle built for staging has the staging address inside it, so it cannot be copied to production as it is. Teams that want one build for every environment load the settings at run time instead, for example by fetching a small `config.json` when the page starts. Second, every value that ends up in the client bundle is public. That includes anything that looks like a password or a key.

This lesson starts from the tracker as it was at the end of [lesson 4](04-webpack-plugins-and-dev-server.md) (webpack) and [lesson 5](05-first-vite-project.md) (Vite). Neha adds one line at the end of each `main.js`, and later a few more.

## 2. webpack: `mode` and `process.env.NODE_ENV`

Neha adds this line to the webpack version's `src/main.js`:

```js
console.log('Loading expenses from', process.env.API_URL);
```

The production build succeeded, and the bundle still contained `process.env.API_URL` exactly as written. In Chrome the list rendered, and then the page threw `process is not defined`. Webpack 5 does not add Node's `process` object to browser code, so any `process.env.X` that webpack does not replace fails at run time.

There is one value webpack does replace on its own: `process.env.NODE_ENV`, taken from `mode`. Neha tries it with a debug message:

```js
if (process.env.NODE_ENV !== 'production') {
  console.log('Rendered', expenses.length, 'rows');
}
```

In a development build (with `--devtool false`, so the code is readable), the condition was already worked out, and the bundle said `if (true) {`. In the production build, the condition became `false` and the minifier removed the whole block. Searching `dist/main.js` for `Rendered` found nothing. Libraries use the same check. React, for example, chooses its development or production code with `process.env.NODE_ENV`, so a build without `--mode production` ships React's slower development version with all its warnings.

The replacement happens only inside the bundle. Neha put `console.log('config sees NODE_ENV =', process.env.NODE_ENV)` in `webpack.config.js`, and with both `--mode production` and `--mode development` it printed `config sees NODE_ENV = undefined`. The config file and the loaders run in Node, and `--mode` does not set Node's own `process.env.NODE_ENV`. Inside the config, read the mode from `argv.mode`, as in [lesson 4](04-webpack-plugins-and-dev-server.md) §3. [Lesson 12](12-typescript-and-jsx.md) shows a real bug that comes from this.

## 3. DefinePlugin replaces text

For any other value, webpack has **DefinePlugin**, which comes with webpack. Neha keeps the three addresses in the config, and picks one with `--env target=staging`. Webpack passes `--env` values to the config function as its first argument, `env`. A separate `target` is needed because `mode` can only be `development`, `production` or `none`, and a staging build is a production build with a different address.

```js
const API_URLS = {
  development: 'http://localhost:4000/api',
  staging: 'https://staging-api.example.com',
  production: 'https://api.example.com',
};

// inside the config function from lesson 4
const target = env.target ?? argv.mode;

// in its plugins list
new webpack.DefinePlugin({
  'process.env.API_URL': API_URLS[target],
}),
```

The production build failed:

```
ERROR in ./src/main.js + 39 modules
Unexpected token (25:42)
| }
| 
| console.log('Loading expenses from', https://api.example.com);
| 
while analyzing module …/expense-tracker/src/main.js for concatenation
…
webpack 5.112.2 compiled with 1 error in 708 ms
```

The error shows exactly what DefinePlugin did. The value is pasted into the source as code, not as a string. In the config, `'https://api.example.com'` is a string, but its contents are the characters `https://api.example.com` with no quotes, and that is not valid JavaScript. With a value such as `'staging'`, the build would pass and the page would fail with `staging is not defined`, because the pasted word is read as a variable name. The fix is `JSON.stringify`, which adds the quotes:

```js
'process.env.API_URL': JSON.stringify(API_URLS[target]),
```

`npx webpack --mode production --env target=staging` then built, the bundle contained `"https://staging-api.example.com"` in place of `process.env.API_URL`, and the page logged `Loading expenses from https://staging-api.example.com`. The `mode` option sets `process.env.NODE_ENV` with this same plugin.

## 4. webpack: `.env` files

Keeping the addresses in the config works, but the usual place for them is a `.env` file, one `NAME=value` per line. Older webpack setups load these files with the `dotenv` package and pass the values to DefinePlugin by hand. Webpack 5.112 has a `dotenv` option that does both. With `dotenv: true` in the config, it reads `.env`, `.env.local`, `.env.[mode]` and `.env.[mode].local`, where `[mode]` is webpack's mode. It exposes only variables whose names start with `WEBPACK_`, as both `process.env.WEBPACK_…` and `import.meta.env.WEBPACK_…`. Its `prefix` and `template` options change the prefix and the file names. Neha writes two files:

```
# .env
WEBPACK_API_URL=http://localhost:4000/api
DB_PASSWORD=hunter2

# .env.production
WEBPACK_API_URL=https://api.example.com
```

and changes the line in `main.js` to `console.log('Loading expenses from', process.env.WEBPACK_API_URL, process.env.DB_PASSWORD)`. The production bundle contained:

```
Loading expenses from","https://api.example.com",process.env.DB_PASSWORD)
```

`.env.production` overrode `.env`, as it should. `DB_PASSWORD` was left alone because it has no `WEBPACK_` prefix, and `hunter2` appeared nowhere in `dist/`. The prefix is the safety catch: only variables that someone named for the browser get in. The untouched `process.env.DB_PASSWORD` would still throw `process is not defined` in the browser.

Because `[mode]` is only `development` or `production`, a staging build needs its value from somewhere else. A variable set in the shell wins over the files, which is how CI systems usually provide it:

```
$ WEBPACK_API_URL=https://staging-api.example.com npx webpack --mode production
$ grep -o 'Loading expenses from[^;]*' dist/main.js
Loading expenses from","https://staging-api.example.com",process.env.DB_PASSWORD)})()
```

## 5. Vite: `.env` files and `import.meta.env`

Vite reads `.env` files with no setup. In the Vite version, the values arrive on `import.meta.env`, and only variables whose names start with `VITE_` are exposed. Neha writes four files:

```
# .env
VITE_API_URL=http://localhost:4000/api
DB_PASSWORD=hunter2

# .env.production
VITE_API_URL=https://api.example.com

# .env.staging
VITE_API_URL=https://staging-api.example.com

# .env.local
VITE_API_URL=http://localhost:5000/api
```

`.env.local` is Neha's personal override, because Neha runs the API on port 5000. The `.gitignore` that create-vite wrote contains `*.local`, so `.env.local` and `.env.production.local` stay out of git. That makes `*.local` files the place for values that differ per developer.

At the end of `src/main.js`:

```js
console.log('Loading expenses from', import.meta.env.VITE_API_URL);
console.log('DB_PASSWORD is', import.meta.env.DB_PASSWORD);
console.log(JSON.stringify(import.meta.env));
```

The dev server's page logged:

```
Loading expenses from http://localhost:5000/api
DB_PASSWORD is undefined
{"BASE_URL":"/expense-tracker/","DEV":true,"MODE":"development","PROD":false,"SSR":false,"VITE_API_URL":"http://localhost:5000/api"}
```

**`VITE_API_URL` came from `.env.local`.** A `.local` file wins over the plain file for the same mode. When Neha created `.env.local`, the dev server printed `.env.local changed, restarting server...`, because env values are read when the server starts.

**`DB_PASSWORD` is undefined.** It is in `.env`, but it has no `VITE_` prefix, so Vite kept it out of the browser code. This is the same safety catch as webpack's `WEBPACK_` prefix.

**Vite adds a few values of its own.** `MODE` is the mode name. `DEV` and `PROD` are true or false. `BASE_URL` comes from the `base` option that [lesson 5](05-first-vite-project.md) §6 set.

`npm run build` uses the `production` mode, and this time the built code had `https://api.example.com`: `.env.production` won over `.env.local`. The order, from strongest to weakest, is `.env.[mode].local`, `.env.[mode]`, `.env.local`, `.env`. A variable already set in the shell beats all of them: `VITE_API_URL=https://ci-override.example.com npx vite build` put `https://ci-override.example.com` into the bundle.

For staging, Neha runs `npx vite build --mode staging`. The built code contained:

```
Loading expenses from`,`https://staging-api.example.com`),console.log(`DB_PASSWORD is`,void 0),console.log(JSON.stringify({BASE_URL:`/expense-tracker/`,DEV:!1,MODE:`staging`,PROD:!0,SSR:!1,VITE_API_URL:`https://staging-api.example.com`}));
```

`--mode staging` chose `.env.staging`, and `MODE` became `staging`. `DB_PASSWORD` became `void 0`, which is `undefined`. The last call shows that `import.meta.env` used as a whole object is inlined as a whole object, with every `VITE_` variable in it. `PROD` is still true, and the code is still minified. In Vite the mode name only chooses which env files to load. Whether the build is optimised for production is a separate setting, and `vite build` always is unless told otherwise.

## 6. When the config file needs a value: `loadEnv`, and `define`

Sometimes the config itself needs a value from `.env`. A common case is the dev server's proxy, which forwards `/api` requests to a local server. Neha adds `API_PROXY_TARGET=http://localhost:4000` to `.env` and tries to read it in `vite.config.js`:

```js
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  console.log('process.env has', process.env.API_PROXY_TARGET);
  const env = loadEnv(mode, process.cwd(), '');
  console.log('loadEnv has', env.API_PROXY_TARGET);
  return {
    base: '/expense-tracker/',
    server: { proxy: { '/api': env.API_PROXY_TARGET } },
  };
});
```

```
process.env has undefined
loadEnv has http://localhost:4000
```

Vite reads the config file first, and loads `.env` files for the app afterwards, so the config cannot find them on `process.env`. `loadEnv` reads the files for a given mode. The third argument is the prefix filter. The empty string means "every variable", which is safe here because the config runs on Neha's machine and the values go only where the config puts them.

For a value that is not in an env file, Vite has `define`, which is its DefinePlugin. It is the same text replacement, with the same rule. Neha wrote `define: { __APP_VERSION__: '1.4.0' }`, and the build stopped at once:

```
[INVALID_DEFINE_CONFIG] The define value `1.4.0` for key `__APP_VERSION__` is not a valid expression: Unexpected token
```

`JSON.stringify('1.4.0')` fixes it, as in §3. Vite checks the values before building, so the mistake shows up as a clear message rather than a parse error in someone's code.

## 7. The leaked secret

A teammate adds currency conversion. A rates service gives the team a secret key, and the teammate calls the service straight from the browser. `RATES_KEY` in `.env` came out as `undefined`, so the teammate renamed it to `VITE_RATES_KEY`, and it worked:

```js
// .env has VITE_RATES_KEY=rk_live_fake_51Hx9Q2
fetch('https://rates.example.com/latest?base=INR', {
  headers: { Authorization: `Bearer ${import.meta.env.VITE_RATES_KEY}` },
})
  .then((res) => res.json())
  .then((rates) => console.log('1 INR =', rates.USD, 'USD'));
```

After `npm run build`, a search of the output found the key:

```
$ grep -ro 'Bearer [^`]*' dist/
dist/assets/index-B8-MCeaI.js:Bearer rk_live_fake_51Hx9Q2
```

Anyone who visits the site can run the same search, or read the key in the Network panel of the developer tools. Minifying does not hide strings. The `VITE_` prefix does not mean "safe". It means "I agree that this value is public". The prefix stopped the accident with `RATES_KEY`, and renaming the variable turned the check off.

The webpack version has a worse form of the same leak. Some older configs pass the whole environment to DefinePlugin:

```js
new webpack.DefinePlugin({
  'process.env': JSON.stringify(process.env),
}),
```

When the code read `process.env.API_URL` directly, webpack inlined only that one value. But Neha's code now reads it with `const { API_URL } = process.env;`, which uses `process.env` as an object, so webpack pasted the whole object. The build ran with a deploy token in the environment, as a CI job would have, and the bundle contained it, although no code mentions it:

```
$ API_URL=https://api.example.com DEPLOY_TOKEN=ghp_fake_7Qm2xK9 npm run build
$ grep -o 'DEPLOY_TOKEN:"[^"]*"' dist/main.js
DEPLOY_TOKEN:"ghp_fake_7Qm2xK9"
```

The same object held `PATH`, `HOME`, the folder the build ran in, and every variable npm sets. On a CI machine it would hold every secret the job can see.

Some keys are made to be public. A payment provider's publishable key or a maps key restricted to one domain is meant to sit in the browser. A secret key is not. It stays on a server: the browser calls Neha's own `/api/rates`, and the server adds the key before it calls the rates service. A check in CI that searches `dist/` for known key patterns catches the rest.
