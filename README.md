# REHOME · One desk, three homes

A volunteer coordinating furniture donations can help a family even when the donated desk is too big for its room. This prototype uses a chain of voluntary exchanges. Everyone who already had a desk keeps a usable one. The additional household gets the smallest desk.

## Try it
Open dist/REHOME.html in a WebGL2 browser. It is a self-contained file after the build. The prototype has no external service or key requirement at runtime. Use the Current and Proposed controls, drag a room to rotate it, and edit the donated desk dimensions. The character of a room and furniture finishes are illustrative.

1. Leave the 140 × 60 cm desk in place and choose Review handoffs. View each affected household's offer.
2. Accept as Maple, Birch and Willow. Confirm each simulated stop. Maple gets the new desk and releases its 120 cm desk. Birch takes that one, freeing its 100 cm desk for Willow.
3. Reset. Decline as Birch. The existing allocations stand. Try the suggested size for a different donation suitable for Willow.
4. Try 150 × 70 cm. The engine recommends a different desk of at most 140 × 65 for this sample. A 95 × 55 desk works directly with no exchanges.

## Build and verification
Node 22, npm, Three.js, esbuild. Run npm ci, npm test, npm run build, then npm start for an HTTP preview on port 3200. Source edits require a rebuild. The prebuilt HTML is included in the private milestone archive. The Three.js MIT notice is embedded in it.

The solver uses memoized assignment over up to seven households and eight desks. It prioritizes homes served, then fewer changes to existing owners, then less unused width. Fixed orientation, positive whole cm dimensions, at most one desk per household. The route follows ownership of outgoing items. It is a handoff sequence, not a road-distance optimizer.

The test suite compares 61 widths and 8 opt-out sets to a separate brute-force search and covers consent, input errors, fallback dimensions and delivery order. Desktop and mobile previews in evidence/ use fictional scenarios. A simulated approval is not evidence of real household consent. Refreshing clears the single-browser session. No private addresses, messages, transactions or live dispatch.

## Buildathon and AI assistance
Created for the Fireworks Ultra-fast Buildathon. Codex with Fireworks Nexus Auto generated the proposed regression oracle and the replacement-dimension module, reviewed and integrated in test/exhaustive.test.mjs and src/suggest.mjs. We corrected handling of desks already assigned to locked households in the test oracle. The main solver, interface, scene and workflow were authored using the primary Codex session. No model is needed to compute an allocation. The Luma prototype is separate. This is a new codebase. No private dashboard proof belongs here.

## Next validation
Test the workflow with a furniture-bank volunteer. Check how often they have measurements and prior willingness to swap. Before a field trial add independent invitations, expiry and consent withdrawal, durable reservations, eligibility and condition checks, budget and transport windows. Do not treat a width/depth match as a doorway or delivery guarantee.

![Three rooms in the proposed exchange](evidence/overview.jpg)

[Event and development notes](docs/BUILDATHON.md)
