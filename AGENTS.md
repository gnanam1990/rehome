# REHOME contributor guide

The live product is the furniture exchange. The earlier planning lab shares the solver but has its own entry point, fixtures and UI. Trace the active route before making changes.

## Start with a reproducible check

Use Node.js 22.13+ from the repository root. `node examples/three-homes.mjs` should emit two transfers. That command only runs the planner. Consent and reservations happen in a database transaction.

```sh
npm ci
npm run build
node --test test/chain.test.mjs test/van.test.mjs test/community.test.mjs
npm test
npm start
```

The build command syntax-checks the main entry points. The test suite also exercises the planning lab. Use a fresh development store for interactive tests. Keep production credentials, member data and recordings with private codes out of commits and logs.

## Choose the right entry point

| Work | Start in | Verify with |
| --- | --- | --- |
| HTTP, cookies, static asset allowlist | [Server](src/community-server.mjs) | [Exchange tests](test/community.test.mjs) |
| Authentication, holds, reservations and cleanup | [Domain](src/community.mjs) · [Database](src/community-db.mjs) | Restart the same test database and check both roles |
| Group proposals and unanimous consent | [Circles](src/circles.mjs) · [Plan](src/chain.mjs) · [Solver](src/solver.mjs) | [Three households](examples/three-homes.mjs) · [Chain tests](test/chain.test.mjs) |
| Delivery codes, position, messages and reviews | [Handoff tools](src/handoff-tools.mjs) · [Presence](src/presence.mjs) | [Code tests](test/presence.test.mjs) and a three-profile handoff |
| Forms and UI | [HTML](public/community/index.html) · [Exchange](public/community/exchange.js) · [Styles](public/community/theme.css) · [Additional styles](public/community/extras.css) | Narrow and wide viewports, both themes, keyboard focus, reduced motion |
| Maps, 3D, vehicle limits and stops | [Studio](public/community/studio.js) · [Loads](src/van.mjs) · [Roads](public/community/roads.js) | [Vehicle](test/van.test.mjs) · [Routing](test/roads.test.mjs) |
| Browser inference and alerts | [Models](public/community/models.js) · [Signals](public/community/signals.js) · [Updates](public/community/updates.js) | [Signals](test/signals.test.mjs) · [Updates](test/updates.test.mjs) |

## Read the running service

These are application endpoints. Use a local server for development.

```sh
curl -fsS http://127.0.0.1:3200/healthz
curl -fsS "http://127.0.0.1:3200/api/board?city=Paris&page=0"
curl -fsS http://127.0.0.1:3200/api/inventory
```

- Health checks query the database. A healthy response is `{"ok":true}`.
- The board returns `entries`, `more` and `user`. A guest has a null user. Board pages start at zero and contain at most 60 listings. Signed-in members also see their own activity.
- Inventory returns up to 200 available listings ordered by UUID. When `more` is true, pass the last entry’s ID as `?cursor=` on the next request.
- The browser sends same-origin JSON to `POST /api/account` and authenticated `POST /api/change`. Read the matching handlers and [integration tests](test/community.test.mjs) before changing an action. A failed code can return `pinError` so the attempted verification is recorded. Check the response body.

## Protect these behaviours

1. The main handoff path is `requested → offered → ready → assigned → moving → arrived → complete`. Only the recipient confirms receipt. Exercise missed, damaged and cancelled paths too.
2. Competing requests cannot both hold a piece. A group plan reserves nothing until everyone agrees. Validate listing revisions and preserve the preceding delivery check.
3. Keep owner and participant checks on the server, including photos. The assigned volunteer needs both meeting points. Clear private delivery data when the handoff ends.
4. Dimensions are centimetres, weights are kilograms and the form encodes prices as integers scaled by 100. Do not compare paid items across currencies. Treat model outputs as suggestions.
5. New static files need a route in the server allowlist. Keep the lab fixtures outside that list. Test schema changes on an empty store and a copy of the previous schema.

[Operations](docs/OPERATIONS.md) · [Manual walkthrough](docs/DEMO.md) · [Buildathon record](docs/BUILDATHON.md)
