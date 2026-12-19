# REHOME · Fireworks Ultra-fast Buildathon

[Open the exchange](https://rehome-uhm5.onrender.com) · [Run it yourself](../README.md)

A household has space for a 70 cm chair. A neighbour has a 100 cm chair to give away. Someone else can take the big chair and pass on a 68 cm one. REHOME connects the three households and waits for everyone to agree.

## Try the isolated demo

[Browse 36 examples](https://rehome-uhm5.onrender.com/demo) in a separate, account-free practice area. The [filters and rotation check](../public/demo/match.js) and [tests](../test/demo-match.test.mjs) were written with Fireworks Nexus Auto. Sample measurements, locations and AI-generated product images are illustrative. The main exchange still requires real member listings for any reservation.

## Try a group exchange

Use a fresh local database and three separate browser profiles. These measurements are test inputs you enter yourself. No furniture or accounts are preloaded.

1. In the same city, list two free chairs with permission to use their photos. The first measures 100 × 85 cm and the second 68 × 85 cm.
2. In My listings, the first household starts a group with the larger chair. Share the code privately with the other two households.
3. The second household offers the smaller chair and has 115 × 88 cm available. The last has 70 × 88 cm and offers nothing.
4. The first household proposes the exchange. Inspect the two handoffs. Every participant must approve before the pieces are held. The second leg waits for receipt on the first.
5. For a direct handoff, request an available listing. Agree on pickup and delivery, invite a trusted volunteer and try grouping loads with measured vehicle dimensions. Exchange one-time codes in person. The recipient confirms receipt.

Dimensions describe a rectangular envelope. Doorways, stairs, lifting limits and vehicle safety require a physical check. A route link is a planning aid. No carriers, payments or background dispatch are provided.

## Development record

We used the Codex coding agent with Fireworks Nexus Auto during the event. The [matcher](../src/real-match.mjs) ranks listings. The [group planner](../src/chain.mjs) converts household offers and room limits into solver inputs. Its [tests](../test/chain.test.mjs) exercise which exchanges can run. The [load planner](../src/van.mjs) checks vehicle constraints.

Nexus also contributed [handoff codes](../src/presence.mjs), [photo and pricing hints](../public/community/signals.js), [stop ordering](../public/community/roads.js) and [updates](../public/community/updates.js). We used Codex separately for integration, review, interface work, tests, documentation and deployment. Nexus runs during development. No visitor needs a Nexus account.

The project began with a separate [planning lab](../README-lab.md) during the buildathon. Its fictional examples and earlier recording don't represent the public exchange. The current server uses member listings and stores handoffs in PostgreSQL. It reuses the lab's solver. Browser inference uses pretrained CLIP and MiniLM. The main chair illustration is AI-generated. See the [README](../README.md) for dependencies, model links and operational limits.
