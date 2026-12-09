Here are 20 HTML questions that commonly come up at the senior level — these tend to focus less on basic syntax and more on semantics, performance, accessibility, and browser behavior, since that's what differentiates senior candidates.

Glossary: [glossary.md](glossary.md)

**Semantics & Structure** — notes: [overview](semantics/01-semantics-and-structure.md) · [sectioning elements](semantics/02-sectioning-elements.md) · [text-level semantics](semantics/03-text-level-semantics.md) · [a11y & SEO](semantics/04-semantics-for-a11y-and-seo.md)

1. What's the difference between `<div>`/`<span>` and semantic elements like `<article>`, `<section>`, `<aside>`? When would you use `<section>` vs `<div>`?
2. What's the difference between `<article>` and `<section>`? Can they be nested?
3. Why does semantic HTML matter for SEO and accessibility, beyond just "best practice"?
4. When would you use `<b>` vs `<strong>`, or `<i>` vs `<em>`? What's actually different under the hood?

**Forms** — notes: [what a form is](forms/01-forms-and-submission.md) · [native validation](forms/02-native-validation.md) · [button types](forms/03-button-types.md) · [labelling controls](forms/04-labelling-form-controls.md)

1. How does form validation work natively (required, pattern, min/max) vs. via JS? What are the pros/cons of relying on native validation?
2. What's the difference between `<button type="submit">`, `type="button"`, and `type="reset"`? What happens if you omit `type` inside a `<form>`?
3. How do you handle accessible labeling for form inputs (`<label for>` vs wrapping vs `aria-label`)?

**Performance & Loading** — notes: [render-blocking & first paint](performance/01-render-blocking-and-first-paint.md) · [async & defer](performance/02-async-and-defer.md) · [preload scanner & hints](performance/03-preload-scanner-and-resource-hints.md) · [lazy loading](performance/04-lazy-loading-images.md)

1. Difference between `async` and `defer` on `<script>` tags, and how each affects parsing/execution order.
2. How does the browser's preload scanner work, and how do `<link rel="preload">`, `preconnect`, and `prefetch` differ?
3. How does lazy loading images work natively (`loading="lazy"`), and what are its limitations?
4. What's the impact of render-blocking resources (CSS in `<head>`, synchronous scripts) on First Contentful Paint?

**Accessibility (a11y)** — notes: [accessibility tree](accessibility/01-the-accessibility-tree.md) · [ARIA vs native](accessibility/02-aria-and-native-semantics.md) · [keyboard & focus](accessibility/03-keyboard-and-focus.md) · [modal dialogs](accessibility/04-modal-dialogs.md) · [dropdowns](accessibility/05-dropdowns.md)

1. How do ARIA roles/attributes interact with native HTML semantics? When should you *not* use ARIA ("no ARIA is better than bad ARIA")?
2. How do you make a custom component (like a dropdown or modal) keyboard-accessible and screen-reader friendly using HTML/ARIA?
3. What's the accessibility tree, and how does it differ from the DOM?

**Browser Rendering & Parsing** — notes: [HTML to pixels](rendering/01-from-html-to-pixels.md) · [when the page changes](rendering/02-when-the-page-changes.md) · [malformed HTML](rendering/03-malformed-html.md) · [iframe sandbox](rendering/04-iframe-sandbox.md) · [iframe risks](rendering/05-iframe-risks.md)

1. Walk through what happens between the browser receiving HTML and painting the page (parsing, DOM construction, CSSOM, render tree, layout, paint).
2. How does the browser handle malformed/invalid HTML (tag soup, unclosed tags)? What's the error-recovery algorithm roughly doing?
3. What's the difference between `iframe` sandboxing attributes, and what security risks do iframes introduce (clickjacking, etc.)?

**Metadata & Misc** — notes: [meta viewport](metadata/01-meta-viewport.md) · [data attributes](metadata/02-data-attributes.md) · [shadow DOM](metadata/03-shadow-dom.md)

1. What's the purpose of the `<meta viewport>` tag, and what happens without it on mobile?
2. How do `data-*` attributes work, and when would you prefer them over classes or other means of storing state in the DOM?
3. What's the Shadow DOM, and how does it relate to native HTML (e.g. how `<video>` controls or `<input type="date">` are implemented)?

A few of these (Browser Rendering & Parsing 1 and 2, Metadata & Misc 3) tend to be the ones that actually separate senior candidates from mid-level — interviewers use them to probe whether you understand *why* HTML behaves the way it does, not just what the tags do.

