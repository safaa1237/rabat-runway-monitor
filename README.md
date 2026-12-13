# Rabat–Salé airspace monitor

Next.js App Router frontend and Node.js backend with TypeScript, Leaflet / OpenStreetMap, and adsb.fi aircraft positions within 65 NM (120.38 km) of RBA / GMME.

## Run locally

Use Node.js 24 LTS (`nvm install` followed by `nvm use`).

```sh
nvm use
npm install
npm run dev
```

Open http://127.0.0.1:3000. Backend routes: `/api/health` and `/api/flights`.

## adsb.fi feed

The active local feed uses the public adsb.fi radius endpoint with no API key. It refreshes every 20 seconds while the dashboard is open, coalesces requests per Node process, filters the exact 65 NM circle, and respects rate-limit retry delays. Ground speed is in knots, altitude in feet and vertical rate in ft/min. Registration is shown when available. Origin and destination are unavailable from this feed.

Data source: https://adsb.fi. Public data is for personal, non-commercial use; see https://github.com/adsbfi/opendata for current terms. Receiver coverage, particularly on the runway, must be assessed before occupancy analysis. Database and background collection are not yet connected.

## Checks

```sh
node tests/flights.cjs
npm run build
```

Map tiles need internet access and use the standard OpenStreetMap tile service. Review its usage policy before production traffic. Airport coordinates are for map centering, not a runway geofence. OpenSky requires consent for commercial use and licensing for continued operational use; this integration is a prototype. See https://opensky-network.org/about/faq.

## First Vercel deployment

Import this GitHub repository at https://vercel.com/new using the Next.js preset, repository root, and default build settings. Node.js 24 is selected through package.json. The adsb.fi feed does not require credentials. Never commit .env.local.

In-memory request coalescing is per serverless instance. A shared cache and scheduled collector will be needed for multi-user collection and daily runway analytics.

## Local low-altitude recording

Keep `npm run dev` running on port 3000 and run `npm run collect` in another terminal. The collector continues with the browser closed; stopping the local server or computer stops collection. Only one collector can run at a time.

The first iteration records fresh reported positions below 3,000 barometric feet within 65 NM, with ground speed above zero. Only a descending observation starts a visit; once started, level or climbing observations can continue it while the other limits remain satisfied. A fresh zero-speed report ends the visit at that observation (counting the final interval only if at most 60 seconds). Unknown speed ends tracking without assuming the aircraft stopped. Movement after stopping starts a new visit. This is low-altitude activity, NOT runway occupancy. Intervals between consecutive qualifying positions up to 60 seconds apart are counted; missing data stops accumulation. Visits split at UTC day boundaries and after gaps. Midnight intervals are omitted conservatively. Single observations count zero seconds. These are estimates, not actual runway-use measurements.

`data/activity.json` stores resumable records; `data/activity-YYYY-MM-DD.csv` contains daily Excel-compatible exports. Files are written atomically, excluded from Git, and retained locally until you remove them. Back them up. On a crash, remove the collector lock only after ensuring the collector is stopped. Restart closes previously active visits. The table shows visits for the selected UTC day and aircraft-minutes (overlapping aircraft count separately).

This file recorder is local-only; Vercel cannot retain these records. Durable hosted storage and verified runway boundaries remain future work.

## MongoDB Atlas

Create an Atlas cluster, a database user with readWrite access to `rabat_monitor`, and a network access entry for the machine running the collector. No local MongoDB server is needed. Copy `.env.example` to `.env.local` and set `MONGODB_URI` from Atlas Connect / Drivers, with the database user's password properly URI-encoded. Set `MONGODB_DB=rabat_monitor`. Keep the URI out of Git and chat.

Restart Next.js and the collector after configuring credentials. Both automatically use MongoDB when MONGODB_URI is set; local files remain a fallback only when it is absent. Existing file records are not automatically imported or deleted. With MongoDB configured, connection failures are reported rather than silently writing to files.

Atlas stores one document per visit in `visits`, indexed by UTC day and first observation, and a collector heartbeat in `collector_status`. A database lease prevents competing collectors; transactions commit visits and heartbeat together. A stopped/crashed collector's lease expires after two minutes. Atlas supports the transactions used here; a standalone local mongod would require replica-set configuration.

On Vercel, add the same MONGODB_URI and MONGODB_DB as server environment variables and redeploy. Configure Atlas network access for the deployment's egress through your hosting/network setup. The table reads Atlas and CSV is generated on download; there are no CSV files on Vercel. The history endpoint remains public like the dashboard, so use a separate database dedicated to these shareable aircraft records.

Collection still runs via `npm run collect` on an always-on machine with the local Next.js server on port 3000. Atlas does not schedule collection, and Vercel does not run this background process. Hosted independent collection is a separate step. Data storage is durable, but actual runway occupancy still requires a verified runway boundary.
