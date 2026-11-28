# Clickjacking lab

A runnable version of the [clickjacking note](../../04-clickjacking.md). Mini Bank has an account settings page with a **Delete my account** button. The evil site shows a **Claim my prize** button and loads the bank's settings page in an invisible iframe on top of it. The iframe is lined up so the delete button sits exactly over the prize button.

```bash
cd node/web-security/practice/clickjacking
npm start
```

**The attack.** Open http://bank.localhost:3004 and log in as Alice. Then open http://evil.localhost:4004 and click **Claim my prize**. Nothing seems to happen, but the bank tab now says the account was deleted. Drag the opacity slider to the right to show what was over the button all along.

**What the bank saw.** The bank shows that the delete request came with `Sec-Fetch-Site: same-origin` and `Sec-Fetch-Dest: iframe`. It says same-origin because the click happened on the bank's own page, inside the frame. So `Sec-Fetch-Site` can't tell a hijacked click from a real one.

**Why 0.0001.** The iframe is at `opacity: 0.0001`, not `0`. When I tested at exactly `0` in Chrome 158 (headless), the click never reached the bank's page. At 0.0001 the frame looks just as invisible, and the click goes through.

**SameSite=Lax.** Switch the cookie to Lax and apply, which sets the cookie again. Reload the evil page and drag the slider: the framed page now says "Not logged in", because a page framed by another site doesn't get Lax cookies. The click lands on nothing. So SameSite partly helps: it protects pages that need a login, but not `SameSite=None` cookies or actions that need no login.

**Refuse to be framed.** Switch back to None and tick this. The bank now sends `Content-Security-Policy: frame-ancestors 'none'` and `X-Frame-Options: DENY`, and Chrome won't show it inside the frame. The console says the framing `violates the following Content Security Policy directive: "frame-ancestors 'none'"`.
