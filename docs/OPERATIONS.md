# Running REHOME

## Development storage

Open [the exchange](http://127.0.0.1:3200). Without a database URL the server uses a single PGlite store in `private/community`. Keep that directory on durable storage, limit access to the service account and use one process. Set `REHOME_DATA` to change the directory. The test suite creates its own disposable data stores.

## Deploy with PostgreSQL

- Configure a dedicated PostgreSQL database. Save its connection string as the service secret `DATABASE_URL`. The app verifies TLS for remote connections. The database role needs permission to create the tables and indexes at startup.
- Use a Node web service with `npm ci && npm run build` and `npm start`. Set `PUBLIC_ORIGIN` to the exact HTTPS origin for a custom domain. Render otherwise supplies its public origin, port and host binding. For a different proxy, set `BIND_ALL=1` and terminate HTTPS at the proxy.
- The health check is `/healthz`. Render startup stops if the database URL is absent. Do not use temporary container storage for member data.
- Before accepting public uploads, verify a restore from backup, monitor available database storage and configure abuse protection at the edge. Check the reports table and assign an operator to handle reports and erasure requests. There is no automated moderation, identity screening or payment service. Session and upload throttles are per process.
- Smoke test with consenting members. Check that the listing and photo survive a service restart and that a signed-out visitor cannot access a reserved photo. Confirm the exact HTTPS origin before opening registration to others.

## Optional settings and privacy

- Set both `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` to enable Google sign-in. Register the exact HTTPS callback path `/auth/google/callback` on the service origin. Keep both settings on the server. OAuth state lives on one instance for five minutes.
- Set `REHOME_ADMIN_ID` to the UUID of the designated member who handles reports and closure requests. Until an operator is assigned, requests queue for review. Never share the database connection or recovery keys.
- Place an approximate neighbourhood pin only if you want it shown publicly. Loading the map contacts OpenStreetMap tile servers via Leaflet. Opening directions shares the stops with Google Maps. Coordinates allow a distance-based ordering estimate without traffic data.
- Private delivery messages are stored on the server. Keep passwords, pickup codes and contact details out of messages. Updates refresh while the page is open. Photo checks and asking-price comparisons are estimates. A person must check the condition and fit.

## Holds and recovery

An unanswered request or missed pickup returns to the exchange after 24 hours. A scheduled pickup that never starts expires 24 hours after its slot. Cleanup runs at startup and every five minutes. Furniture already in transit remains reserved. Damage retires the piece. A saved search can find a replacement on the next refresh.

Use separate browser profiles for a restart check. Open a listing, stop the server and restart with the same storage. Verify the account, photo and handoff are still visible to the expected participants. Test restoration against an isolated copy before changing any live data.
