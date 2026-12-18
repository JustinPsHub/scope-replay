# Scope Replay

**The bill changed. See why.** Scope Replay helps homeowners and small contractors reconcile an original quote, approved changes, and the final invoice without replacing their existing paperwork.

[Open the live workbench](https://justinpshub.github.io/scope-replay/) · [See the sample project](https://justinpshub.github.io/scope-replay/#workbench)

## Start with the porch demo

The quote is **$8,420**. The final bill is **$9,060**. Of the **$640** increase, **$480** traces to approved extra framing and **$160** on deck boards and trim still needs explaining. Open the deck-board line to find the exact references you would bring into that conversation. All sample figures and document IDs are fictional.

## Use it on your own job

1. Start a job and enter the amounts for each comparable line across your quote, approvals, and invoice. Enter a negative approved change for a reduction and a negative invoice amount for a credit. Use total invoiced charges before deposits or previous payments, not the remaining balance due. Add page or line references to the original paperwork.
2. Filter the review to unresolved items. Each line compares the invoice against **quote + approved change**. Positive and negative differences are shown separately so a credit cannot hide a separate overage.
3. Download a spreadsheet-ready review or a versioned JSON backup. Restore that backup from the workbench to continue on another device.

This is a **manual, USD-only comparison** tool. It doesn't upload documents, scan PDFs, certify charges, send messages, or take payments. There's no account, analytics, API key, or backend. One workspace per browser is saved in local storage; it isn't encrypted or synced, so back it up before clearing site data and use your own device for sensitive projects. When another tab saves first, a stale tab warns and leaves the newer saved work intact. The app won't send local data, but the website host still receives ordinary requests for static assets.

## Run locally

Requires an active LTS release of Node.js. No packages to install.

```sh
npm test
npm start
```

Open http://127.0.0.1:8080. Use `node serve.mjs 8081` if that port is busy.

## Implementation

- `engine.mjs` keeps all money in bounded integer cents, validates saved rows, and neutralizes spreadsheet formulas in exported text cells.
- `app.mjs` owns the browser workspace and UI. Imported text is rendered as text, and restores are validated before replacing the active workspace.
- `index.html` and `style.css` form the static UI, with mobile layouts, native disclosure and dialog controls, and reduced-motion support.
- `engine.test.mjs` covers the fixture, cent math, credits, offsetting variances, invalid inputs, and exports.

Deploy the files unchanged on a static server. GitHub Pages serves the project from this repository.
