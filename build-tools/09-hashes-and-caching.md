# Lesson 9 — Content hashes and caching

Level: intermediate. Why a fixed file name such as `main.js` and the browser's cache work against each other, how webpack and Vite put a content hash in each file name, which names change after an edit, and the `Cache-Control` headers that go with hashed files. Examples use webpack 5.112 with mini-css-extract-plugin 2.10, Vite 8.4, Node 22 and Chrome 158.

## 1. The problem with `main.js`

This lesson starts from the tracker as it was at the end of [lesson 4](04-webpack-plugins-and-dev-server.md) (webpack) and [lesson 5](05-first-vite-project.md) (Vite). The webpack version still writes `main.js` and `main.css`, with the same names on every build.

Browsers keep copies of the files they download, in the **HTTP cache**. The server says for how long, with a `Cache-Control` response header. Neha's host sends this header with every file:

```
Cache-Control: max-age=31536000
```

It means "you may use your copy for 31,536,000 seconds without asking again". That is one year. A puppeteer script opened the page, then Neha added a fourth expense (Coffee, ₹120), built, and deployed the new `dist/` folder. The script then opened the page again in the same browser, and printed each response and whether it came from the cache:

```
--- visit 1: Total: ₹5,660.00
200              http://localhost:5761/
200              http://localhost:5761/main.css
200              http://localhost:5761/main.js
200              http://localhost:5761/dac65e51de4dc8e321b7.png
--- visit 2: Total: ₹5,660.00
200 (from cache) http://localhost:5761/
200 (from cache) http://localhost:5761/main.css
200 (from cache) http://localhost:5761/main.js
200 (from cache) http://localhost:5761/dac65e51de4dc8e321b7.png
```

The new `main.js` was on the server, with the coffee in it. But the browser had been told its copy was good for a year, so it never asked. Nothing Neha does on the server can reach that copy. Everyone who visited before the deploy keeps the old app until the year is over or they clear their cache.

The other choice is to make the browser check every time. With `Cache-Control: no-cache` the browser may keep a copy, but must ask the server before using it. The server also sends an `ETag`, a fingerprint of the file. The browser sends it back in an `If-None-Match` header, and if the file is unchanged, the server answers `304 Not Modified` with no body. The same test with that header, after the same first visit:

```
…
--- visit 2: Total: ₹5,780.00
304              http://localhost:5761/
304              http://localhost:5761/main.css
200              http://localhost:5761/main.js
304              http://localhost:5761/dac65e51de4dc8e321b7.png
```

The total is right. But every file cost a round trip to the server, including the three that had not changed, and the page cannot be drawn until the answers for its stylesheet and script are back. With a fixed name, you choose between fast but possibly stale, and always correct but always asking.

## 2. Names that change when the content changes

The browser's cache is keyed by address. If every new version of a file gets a new address, a stale copy is impossible: the browser has never seen the new address, so it has to download it. And the copy under the old address can be kept forever, because nothing at that address will ever change.

A **content hash** gives each file such an address. The build computes a short fingerprint from the file's bytes and puts it into the file name, as in `main.431c37c1d148c6203f41.js`. The same bytes always give the same name. Change one byte and the name changes. In the publishing house, this is an edition stamp on the spine. The reader's shelf keeps a book with a given stamp for good, and fetches a new copy only when the stamp changes.

One file cannot be renamed: `index.html`. Its address is the one people type and bookmark. So `index.html` becomes the list of current names. It is the file the browser must check on every visit (§6), and every other file can be cached for a year.

## 3. Hashes in webpack

Before building, Neha adds an Export CSV button that loads a small file only when it is clicked. [Lesson 7](07-code-splitting.md) covers this kind of lazy loading. Here it gives the build a second JavaScript file. `src/export.js` exports a four-line `toCsv(list)` function that turns the expenses into CSV text, starting with the header `'date,note,amount'`. `src/main.js` loads it on click:

```js
document.querySelector('#export').addEventListener('click', async () => {
  const { toCsv } = await import('./export.js');
  console.log(toCsv(expenses));
});
```

The hashes go into the `output` settings and the CSS plugin:

```js
output: {
  path: path.resolve(__dirname, 'dist'),
  filename: production ? '[name].[contenthash].js' : '[name].js',
  chunkFilename: production ? '[name].[contenthash].js' : '[name].js',
  assetModuleFilename: '[name].[contenthash][ext]',
  clean: true,
},
…
production && new MiniCssExtractPlugin({ filename: '[name].[contenthash].css' }),
```

`[name]` is the chunk's name, `main` for the entry. `[contenthash]` is the fingerprint of that one file's content. `filename` is for files the page loads directly, and `chunkFilename` is for files loaded later through `import()`. `assetModuleFilename` was already hashed by default (`[hash][ext][query]`, which gave the logo's name in lesson 4). Adding `[name].` only makes it readable. The hashes are only useful for files that go to real users, so development keeps plain names. `npx webpack --mode production` wrote:

```
68.324013bbb841a4edd3b5.js
index.html
logo.dac65e51de4dc8e321b7.png
main.431c37c1d148c6203f41.js
main.a6136705a42971e744b4.css
```

The export file is called `68` because it has no name of its own, so webpack used its chunk id. HtmlWebpackPlugin wrote the current names into the page, which is why a hashed build needs it: `<script defer src=main.431c37c1d148c6203f41.js></script><link href=main.a6136705a42971e744b4.css rel=stylesheet>`.

Neha adds the coffee to `expenses.js` again and rebuilds:

```
68.324013bbb841a4edd3b5.js
index.html
logo.dac65e51de4dc8e321b7.png
main.a6136705a42971e744b4.css
main.c0d766abac62092551dc.js
```

Only `main.js` got a new name, because `expenses.js` is bundled into it. The CSS, the logo and the export file kept their names, so a returning visitor's browser still has them. It downloads the new `index.html` and the new `main.js`, and nothing else.

Webpack has two other hash placeholders, and interviewers sometimes ask how they differ. Neha tried both with the same edit. With `[chunkhash]`, the hash is computed per chunk, so `main.js` and `main.css` shared one hash, and the JavaScript edit renamed the unchanged CSS too (`main.20b0354bde113275c1d4.css` became `main.4a8e054a8610561f0e14.css`). With `[fullhash]`, one hash covers the whole build, and every file got a new name, the export file included. `[contenthash]` is the one that renames only what changed.

## 4. Hashes in Vite

Vite needs no setting. As [lesson 5](05-first-vite-project.md) §5 showed, every file it builds goes into `dist/assets/` with an 8-character hash. With the same Export button added, `npm run build` printed:

```
dist/index.html                  0.63 kB │ gzip: 0.36 kB
dist/assets/logo-CorlkoSS.png    9.05 kB
dist/assets/index-Bu38RQxo.css   0.12 kB │ gzip: 0.13 kB
dist/assets/export-BY6KuZJp.js   0.11 kB │ gzip: 0.11 kB
dist/assets/index-Bgli2J6K.js   22.54 kB │ gzip: 6.96 kB
```

After the coffee edit, the build listed the same five files with one new name: `index-Bgli2J6K.js` became `index-h7CMVWuW.js` (22.59 kB). The result matches webpack's. The entry file changed, and `index.html` changed with it, because it names the entry. The stylesheet, the logo and the export file kept their names. Files in `public/`, such as `favicon.svg`, are copied with their names unchanged, so they get no hash.

## 5. One edit, two new names

Next, Neha changes the CSV header in `export.js` from `'date,note,amount'` to `'Date,Note,Amount'`. Only that file changed, but the webpack build renamed two:

```
68.bcfc13f98f85f2e62e28.js
index.html
logo.dac65e51de4dc8e321b7.png
main.6b4b321a4cb7410d7f03.js
main.a6136705a42971e744b4.css
```

`main.js` has to know the export file's name to load it, and the name is written inside `main.js`, in webpack's runtime code (the code that loads chunks):

```js
n.u=t=>t+".bcfc13f98f85f2e62e28.js"
```

A new hash for the export file changes the text of `main.js`, so `main.js` gets a new hash too. A 231-byte change made every returning visitor download the 21.9 KiB main file again. Webpack can move its runtime into a file of its own:

```js
optimization: {
  runtimeChunk: 'single',
},
```

The build now has a `runtime.017f7fc737dc8c819184.js` of 2,872 bytes, and `index.html` loads it before `main.js`. The same `export.js` edit then renamed the export file and the runtime (`runtime.0756291d2c63cf406b27.js`), and `main.03010e8c33948b69eb00.js` kept its name. The small runtime file absorbs the change.

Vite showed the same cascade. The edit renamed `export-BY6KuZJp.js` to `export-lbvYuWCJ.js`, and `index-Bgli2J6K.js` to `index-C48Lw7Hf.js`, because the entry file loads the export file by name:

```js
await import(`./export-BY6KuZJp.js`)
```

The cascade only goes upwards, from a file to the files that load it. The coffee edit in §3 and §4 renamed the entry, but not the export file, which does not mention the entry. The same reasoning is why many projects put library code from `node_modules` in a file of its own: everyday edits to the app then leave the library file's name, and its cached copy, alone.

## 6. The headers that go with hashes

Hashed names only help if the server sends the right header for each kind of file. Neha's small server for the Vite build sends a one-year header for everything in `assets/`, and `no-cache` for everything else:

```js
// imports of http, fs, path and crypto, and a `types` table of Content-Type values, left out
const [root, port, prefix = ''] = process.argv.slice(2);

http.createServer((req, res) => {
  let file = new URL(req.url, 'http://x').pathname.slice(prefix.length);
  if (file.endsWith('/')) file += 'index.html';
  fs.readFile(path.join(root, file), (err, body) => {
    if (err) { res.writeHead(404); return res.end(); }
    const etag = `"${crypto.createHash('sha1').update(body).digest('hex')}"`;
    res.setHeader('ETag', etag);
    res.setHeader('Cache-Control', file.startsWith('/assets/')
      ? 'public, max-age=31536000, immutable'
      : 'no-cache');
    if (req.headers['if-none-match'] === etag) { res.writeHead(304); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] });
    res.end(body);
  });
}).listen(port);
```

`max-age=31536000` is one year. `immutable` says the file will never change at this address, so the browser should not check it even when the user reloads. `public` says shared caches, such as a CDN, may keep it too. `no-cache` does not mean "do not cache". It means "keep it, but ask before each use", which is what `index.html` needs. The header that forbids storing at all is `no-store`.

`node cache-server.mjs dist 5762 /expense-tracker` served the build (the `/expense-tracker` prefix is the `base` from lesson 5 §6). The same script made three visits, with a coffee deploy after the first and nothing between the second and third:

```
--- visit 1: Total: ₹5,660.00
200              http://localhost:5762/expense-tracker/
200              http://localhost:5762/expense-tracker/assets/index-Bu38RQxo.css
200              http://localhost:5762/expense-tracker/assets/index-Bgli2J6K.js
200              http://localhost:5762/expense-tracker/assets/logo-CorlkoSS.png
--- visit 2: Total: ₹5,780.00
200              http://localhost:5762/expense-tracker/
200 (from cache) http://localhost:5762/expense-tracker/assets/index-Bu38RQxo.css
200              http://localhost:5762/expense-tracker/assets/index-h7CMVWuW.js
200 (from cache) http://localhost:5762/expense-tracker/assets/logo-CorlkoSS.png
--- visit 3: Total: ₹5,780.00
304              http://localhost:5762/expense-tracker/
200 (from cache) http://localhost:5762/expense-tracker/assets/index-Bu38RQxo.css
200 (from cache) http://localhost:5762/expense-tracker/assets/index-h7CMVWuW.js
200 (from cache) http://localhost:5762/expense-tracker/assets/logo-CorlkoSS.png
```

**Visit 1.** Nothing was cached, so all four files were downloaded.

**Visit 2, after the deploy.** The browser asked about `index.html`, and the server sent the new page, because its ETag had changed. The page names `index-h7CMVWuW.js`, an address the browser had never seen, so it downloaded it. The stylesheet and logo came from the cache without any request.

**Visit 3, nothing changed.** One request: `index.html` came back as a 304 with no body. Everything else came from the cache.

This gives both halves of §1: a deploy shows up on the next visit, and an unchanged file is never fetched or even checked.

The rule for `index.html` matters as much as the rule for the hashed files. Neha ran the same test with the one-year header on every file, `index.html` included:

```
--- visit 2: Total: ₹5,660.00
200 (from cache) http://localhost:5762/expense-tracker/
200 (from cache) http://localhost:5762/expense-tracker/assets/index-Bu38RQxo.css
200 (from cache) http://localhost:5762/expense-tracker/assets/index-Bgli2J6K.js
200 (from cache) http://localhost:5762/expense-tracker/assets/logo-CorlkoSS.png
```

This is §1 again, now with the page itself. The cached page still names `index-Bgli2J6K.js`, a file the deploy had already replaced on the server. Hashing the other files cannot help a user whose `index.html` is a year old, and if the browser drops the old script from its cache, the page asks for a file that no longer exists. Files from `public/`, such as `favicon.svg`, have fixed names too, so they get `no-cache` like `index.html`. A CDN in front of the server reads the same headers, so the hashed files can stay on its servers for good, and a deploy only has to make sure the CDN serves the new `index.html`.

## 7. Old files and open tabs

A deploy that replaces the whole folder deletes the old hashed files. That breaks people who have the app open. Neha opened the Vite build, deployed the `export.js` change from §5, and then clicked Export CSV in the open tab:

```
404 http://localhost:5762/expense-tracker/assets/export-BY6KuZJp.js
[pageerror] Failed to fetch dynamically imported module: http://localhost:5762/expense-tracker/assets/export-BY6KuZJp.js
```

The page in the tab was loaded before the deploy, so it asked for the old export file, and the server no longer had it. The webpack build fails the same way, with its own error:

```
404 http://localhost:5763/68.324013bbb841a4edd3b5.js
[pageerror] ChunkLoadError: Loading chunk 68 failed.
(error: http://localhost:5763/68.324013bbb841a4edd3b5.js)
```

Two fixes are common, and many teams use both. The first is to keep the previous deploy's files on the server for a while, by uploading new files next to the old ones instead of replacing the folder. Hashed names make that safe, since old and new files never share a name. The second is to catch the error and reload the page, which fetches the new `index.html`. Vite dispatches a `vite:preloadError` event on `window` when a lazy import fails, so `window.addEventListener('vite:preloadError', () => location.reload())` is enough there. With webpack, the `import()` promise rejects with the `ChunkLoadError` above, and the code that calls it can reload.
