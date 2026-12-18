# Rehome

Find nearby furniture that fits your space, list a piece for free or set a price, and arrange delivery with someone you trust.

The exchange starts empty. The blue armchair on the home page is an illustration of the product, generated for this page. It never appears as stock. Published listings come from members.

## Run the exchange

Use Node 22.13 or later and npm. From the repository root, run:

```sh
npm ci
npm run build
npm test
npm start
```

Open [the exchange](http://127.0.0.1:3200). Without a database URL the server uses a single PGlite store in `private/community`. Keep that directory on durable storage, limit access to the service account and use one process. Set `REHOME_DATA` to change the directory. The test suite creates its own disposable data stores.

## List, request and deliver

1. Create a username and password. Save the recovery key somewhere private. Resetting the password invalidates old sessions and rotates the key.
2. Choose **List furniture**. Add a clear photo and measured dimensions in centimetres. Check the background for names, faces and street addresses. A photo suggestion can help pick a category.
3. In a separate account, browse by city or save a search with a category, room dimensions and spending limit. **My requests** shows matches on refresh, ordered by price and fit. Prices use the selected currency. No money changes hands on Rehome.
4. Request a piece. One request holds it at a time. The owner proposes a pickup time and meeting point. The recipient accepts with a destination or asks for another time.
5. Either person can privately invite a trusted third person. The single-use code expires in 24 hours. The driver selects **Volunteer**, joins with the code and can open the two stops in [Google Maps](https://developers.google.com/maps/documentation/urls/get-started). A driver may share a temporary position while the delivery page is open. Positions older than two minutes are hidden and cleared in the cleanup cycle.
6. The driver enters a one-time code from the donor at pickup and a different code from the recipient at delivery. The recipient confirms receipt. The activity log records each step. Completion, cancellation, damage and rescheduling clear the meeting addresses from the active record.

An unanswered request or missed pickup returns to the exchange after 24 hours. A scheduled pickup that never starts expires 24 hours after its slot. Cleanup runs at startup and every five minutes. Furniture already in transit remains reserved. Damage retires the piece. A saved search can find a replacement on the next refresh.

## What runs on the device

**Ask Rehome** matches a question against available listings, the member’s active deliveries and help topics with [MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2). **Suggest a category** uses [CLIP](https://huggingface.co/Xenova/clip-vit-base-patch32). The first use downloads the selected model from Hugging Face, approximately 23 MB for text or 154 MB for photos, plus the browser runtime. Inference runs in the browser. Publishing sends the image to the exchange server for validation, re-encoding and storage. Check measurements, condition and prices yourself.

Read the [Fireworks Nexus build notes](docs/BUILDATHON.md) for group exchanges and development credits. Fireworks Nexus contributed the matching function in [real-match.mjs](src/real-match.mjs) and its [tests](test/real-match.test.mjs) during development. Running the exchange requires no Nexus credentials. The interface uses self-hosted Source Sans 3 and respects reduced motion.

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

## Earlier planning lab

The [planning lab](README-lab.md) contains the fictional Oak Park scenarios, fleet solver, three-household exchange, OpenUI experiments and the earlier video. Run it separately with `npm run lab`. Its fixtures and routes are excluded from the exchange server.
