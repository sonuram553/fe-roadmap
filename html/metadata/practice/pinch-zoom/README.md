# Pinch-zoom test

A runnable version of [lesson 1](../../01-meta-viewport.md) §4. Priya's page has a red header that is plain `position: fixed`, and a blue panel that a script keeps at the bottom of the screen. The panel prints the numbers from §4's table, and they update as you zoom and move around.

**On a Mac**, open `index.html` in Chrome and pinch with two fingers on the trackpad. Don't use ⌘ + for this. That's browser zoom, which lays the page out again at a narrower width, so `innerWidth` changes too.

**On a phone**, serve the folder from your Mac and open it over the same Wi-Fi:

```bash
cd html/metadata/practice/pinch-zoom
python3 -m http.server 8767
```

`ipconfig getifaddr en0` prints your Mac's address. Open `http://<that address>:8767` on the phone.

Pinch near the top-left corner until the zoom reaches 2. In Chrome 158, emulating a 412-pixel-wide phone, the panel read:

```
zoom (visualViewport.scale)   2.00
innerWidth                    412
clientWidth                   412
visualViewport.width          206
header width                  412
visualViewport.offsetLeft     0
visualViewport.offsetTop      0
```

Only `visualViewport.width` changed. The header still shows "Priya's Bakery", but "Order now →" is past the right edge, because the header is still 412 pixels wide and only 206 pixels of the page fit on screen.

Now drag down the page. `offsetTop` grows, and the header goes off the top of the screen. The blue panel stays at the bottom, at the same size. That's the fix from the end of §4. On every `scroll` and `resize` event of `window.visualViewport`, the script moves the panel by `offsetLeft` and `offsetTop` and shrinks it by `1 / scale`, so it always sits in the visible part of the page.
