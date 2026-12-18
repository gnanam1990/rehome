# UI evidence (ui/polish)

Screens from the running server in replay mode (no model key), fictional Oak Park sample only.

- `before/`: `main` before the redesign. `after/`: this branch, light theme. `after-dark/`: a dark-theme sample.
- Widths 375×812 and 1280×800. `report.json` in each folder lists every shot with its horizontal-overflow check and console errors.
  - `before` and `after`: 0 overflow at both widths. The only console errors in `after` are the forced failures in the `state-error` and `state-fallback` shots.
- `state-loading-*`: the answer skeleton (the API is delayed 4 s). `state-error-*`: a 503 from `/api/ask` with Retry. `state-fallback-*`: the API is unreachable, so the page builds the replay screen in the browser and says so.
- `review-owner-*`, `review-household-*`: the shared review flow, driven through the real server.
- `axe-report.json`: axe-core on home, market (three tabs), Ask (empty and three answers), light and dark, 375 and 1280.
  - 0 serious or critical violations.
  - The four Ask figure cards are all 82 px tall.
  - No touch target under 44 px at 375 on Ask or the market.

## Re-run

```
PORT=3312 npm start
node docs/ui/shots.cjs docs/ui/after
node docs/ui/review-flow.cjs docs/ui/after
node docs/ui/axe.cjs > docs/ui/axe-report.json
```

Playwright and axe-core are not dependencies of this repo. Point `PLAYWRIGHT` and `AXE` at an install, or run with `NODE_PATH` set.
