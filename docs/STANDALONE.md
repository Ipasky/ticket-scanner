# Standalone version (no server)

The same app, running **entirely in your browser**: no server, no Raspberry Pi,
no Docker. Your receipts, photos, bank transactions and keys are stored only on
your device (in the browser's private storage). Install it on your phone's home
screen like an app.

> Live version: `https://<github-user>.github.io/ticket-scanner/`
> (published automatically from this repository by GitHub Actions).

## What you need

| | Required | Cost |
|---|---|---|
| A **Gemini API key** (reads the receipts) | Yes | Free tier is enough for personal use |
| Google **Places** / **Maps** keys (verify shops, map) | No | Free monthly credit |
| **Enable Banking** app + a **Cloudflare Worker** (live bank sync) | No | Free |

Everything else (statistics, establishments, PDF/Excel bank statement import,
themes, ES/EN) works the same as in the server version.

## 1. Open and install

1. Open the URL above in Chrome (Android) or Safari (iPhone).
2. Install it: Android → menu ⋮ → **Install app** / **Add to home screen**.
   iPhone → Share → **Add to Home Screen**. On iPhone this matters: Safari may
   delete the data of websites you don't open for a while, but not of apps
   added to the home screen.
3. The first time, the **Settings** page opens. Later, it's the small gear
   button in the bottom-left corner.

## 2. Gemini key (required)

1. Go to [Google AI Studio → API keys](https://aistudio.google.com/apikey) and create a key.
2. Paste it in Settings → **Gemini**. Optionally press *See available models*
   and adjust the model list (preferred first).
3. Recommended: in Google Cloud, restrict the key to the *Generative Language API*.

On the free tier Google may use what you send to improve its models.

## 3. Google Maps / Places (optional)

In [Google Cloud](https://console.cloud.google.com/google/maps-apis) enable
*Places API (New)* and *Maps JavaScript API*, create the keys and paste them in
Settings. Restrict the Maps key to your site (HTTP referrer
`https://<github-user>.github.io/*`).

## 4. Live bank sync (optional)

Enable Banking's API can't be called from a web page (the browser blocks it:
CORS), so the app talks to a tiny relay of your own on Cloudflare. It stores
nothing, and **your private key never leaves your phone**: the app signs a
1‑hour token locally and only that token goes through the relay.

1. **Enable Banking**: sign up at [enablebanking.com](https://enablebanking.com),
   create an application (production, *restricted* to your own accounts is
   enough) and download its private key (`<application-id>.pem`).
   Add this **Redirect URL** (Settings shows the exact one):
   `https://<github-user>.github.io/ticket-scanner/vuelta.html`
2. **Cloudflare Worker**: follow
   [`standalone/worker-cloudflare/README.md`](../standalone/worker-cloudflare/README.md)
   (5 minutes, free plan). Set `ORIGENES_PERMITIDOS` to
   `https://<github-user>.github.io`.
3. In the app's Settings → **Bank**: the Worker URL, the Application ID and the
   contents of the `.pem` file. Save, then connect the bank from the app as usual.

Without a server the bank syncs **while the app is open** (on start and every
few hours if you keep it open), instead of in the background.

## Backups (important)

Your data lives only in that browser. If you clear the browser's data or lose
the phone, it's gone. In Settings → **Backup**, download a copy from time to
time (a `.zip` with receipts, photos and bank data — **without** your keys) and
restore it on the same or another device.

The app can be open in **one tab at a time** (the database can't be shared
between tabs).

## Privacy notes

- Nothing goes to a server of ours. Requests go directly from your browser to
  Google (Gemini, Places, Maps), OpenStreetMap (addresses) and, through your own
  Worker, to Enable Banking.
- The keys are kept in the site's private browser storage. All GitHub Pages
  sites of the same GitHub user share that storage (same origin). For full
  isolation, **fork the repository** and publish your own copy (below).

## Publishing your own copy

1. Fork the repository.
2. Settings → Pages → Source: **GitHub Actions**.
3. Push anything to `main` (or run the *Standalone (GitHub Pages)* workflow by
   hand). The site appears at `https://<you>.github.io/<repo>/`.

Build locally:

```bash
npm ci --ignore-scripts
cd standalone && npm ci && BASE=/ node build.js
# then serve standalone/dist with any static server
```

## How it works

The interface is the same `src/public`. The server code (`src/routes`,
`src/controllers`, `src/services`) is bundled into a Web Worker
(`standalone/nucleo/`) with small replacements for what doesn't exist in a
browser: SQLite compiled to WebAssembly on the browser's private file system
(OPFS) instead of `better-sqlite3`, a minimal Express router, and a file store
for photos. A script loaded before the app (`nucleo/cliente.js`) answers the
interface's `fetch` / `XMLHttpRequest` / `EventSource` calls to `/api` from
that worker instead of the network. Any improvement to the server version
reaches the standalone version on the next build.
