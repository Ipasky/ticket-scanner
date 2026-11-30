# Enable Banking relay (Cloudflare Worker)

Enable Banking's API does not allow browser (CORS) requests, so the serverless
version of ticket-scanner talks to this tiny Worker, which forwards each request
to `https://api.enablebanking.com` unchanged.

- Stores nothing. No logs of bodies, no keys.
- Your private key never leaves your phone: the app signs a 1-hour JWT locally
  and only that token travels through here.
- Only answers the origins you list and only the API paths the app uses.
- Adds `Psu-Ip-Address` / `Psu-User-Agent`, so reads made while you use the app
  count as "user present" and don't eat the bank's daily quota.

## Deploy (dashboard, ~5 minutes, free plan)

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Create Worker**
   → name it (e.g. `ticket-scanner-banco`) → **Deploy**.
2. **Edit code** → replace everything with `worker.js` → **Deploy**.
3. **Settings → Variables and Secrets** → add:
   - `ORIGENES_PERMITIDOS` = your app's origin, e.g. `https://<user>.github.io`
     (no path, no trailing slash; several separated by commas).
   - `APP_URL` *(optional, normally not needed)*: only if you want to register
     `https://<worker>.workers.dev/vuelta` as the redirect URL instead of the
     app's own `…/vuelta.html` (e.g. to test from `http://localhost`).
4. Copy the Worker URL (`https://<name>.<account>.workers.dev`) into the app's
   settings.

CLI alternative: edit `wrangler.toml` and run `npx wrangler deploy`.
