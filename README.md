# Rabat–Salé airspace monitor

Next.js App Router frontend and Node.js backend with TypeScript, Leaflet / OpenStreetMap, and OpenSky Network aircraft positions within 65 NM (120.38 km) of RBA / GMME.

## Run locally

Use Node.js 24 LTS (`nvm install` followed by `nvm use`).

```sh
nvm use
npm install
npm run dev
```

Open http://127.0.0.1:3000. Backend routes: `/api/health` and `/api/flights`.

## OpenSky access

Anonymous access works without configuration but has only 400 daily credits. At 30-second polling it lasts about 3 hours 20 minutes, assuming no other usage.

For the free authenticated quota, create an account at https://opensky-network.org and create an API client on the Account page. Copy `.env.example` to `.env.local` and set `OPENSKY_CLIENT_ID` and `OPENSKY_CLIENT_SECRET`, then restart the dev server. These are API client credentials, not your login password. Never prefix secrets with `NEXT_PUBLIC_`.

The server exchanges credentials using OAuth2, caches the token until shortly before expiry, and renews after rejection. It requests a small bounding box (one credit) then filters the exact 65 NM circle. Standard authenticated accounts currently have 4,000 daily credits, covering 2,880 requests per 24 hours at 30-second intervals. Quotas can change; see https://openskynetwork.github.io/opensky-api/rest.html.

The dashboard polls while open. A 30-second cache and in-flight coalescing share requests across tabs in one Node process. Multiple server processes would need shared caching. OpenSky rate-limit retry headers pause upstream calls. Failed updates show an error and fade retained positions. Null state lists mean an empty successful result. Background collection and MongoDB are not connected yet.

Plane icons follow reported track. Negative vertical rate is red, positive is green, zero or unknown is neutral, at every altitude. OpenSky meters, m/s and vertical m/s are converted to feet, knots and ft/min. State-vector identifiers are transponder ICAO24 addresses; registration is unavailable. Coverage is receiver-dependent, especially on the ground; the map is not an authoritative runway occupancy source.

## Checks

```sh
node tests/flights.cjs
npm run build
```

Map tiles need internet access and use the standard OpenStreetMap tile service. Review its usage policy before production traffic. Airport coordinates are for map centering, not a runway geofence. OpenSky requires consent for commercial use and licensing for continued operational use; this integration is a prototype. See https://opensky-network.org/about/faq.

## First Vercel deployment

Import this GitHub repository at https://vercel.com/new using the Next.js preset, repository root, and default build settings. Node.js 24 is selected through package.json. Add OPENSKY_CLIENT_ID and OPENSKY_CLIENT_SECRET as server environment variables before deployment for authenticated access; without them the app uses the limited anonymous tier. Never commit .env.local.

This first deployment is a live-map prototype. In-memory request coalescing is per serverless instance, so it does not guarantee a global 30-second quota across Vercel instances or cold starts. Keep access limited while evaluating it; a shared cache and scheduled collector are needed for reliable multi-user collection and daily runway analytics.
