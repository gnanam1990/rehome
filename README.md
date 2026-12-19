# REHOME

**A neighbour has a 100 cm chair. You have 70 cm of space. Who gets the chair?**

The family next door can take it. In return, they can pass their 68 cm chair to you. REHOME finds that sequence, asks each household to agree and holds the second pickup until the first delivery is confirmed.

[Open the exchange](https://rehome-uhm5.onrender.com) · [Explore Demo](https://rehome-uhm5.onrender.com/demo) · [Try the three-home example](#try-the-three-home-example) · [Run the app](#run-the-app) · [Guide for coding agents](AGENTS.md) · [Fireworks build notes](docs/BUILDATHON.md)

```mermaid
flowchart LR
  A["Lou<br/>Moving out"] -->|"100 cm chair"| B["Mira<br/>115 cm available"]
  B -->|"68 cm chair, after receipt"| C["Jo<br/>70 cm available"]
```

## Try it without an account

[Explore Demo](https://rehome-uhm5.onrender.com/demo) has 36 fictional listings across six cities. Open **Cloud armchair** in Toronto, enter an 85 × 88 × 95 cm space and turn the chair sideways. Try a pickup in the city car, then switch to the small van and confirm a practice delivery.

The demo uses AI-generated pictures and the exchange’s vehicle planner. Its filters and room checks were developed with Fireworks Nexus Auto. Saved pieces and practice trips stay in the tab. **Reset demo** clears them. The demo never contacts a driver, takes payment or writes to member inventory.

## From a listing to a front door

Most exchanges only need one donor and one recipient. A group is useful when the piece someone can give away is the wrong size for the person who needs it.

| If you’re… | Start here | What happens next |
| --- | --- | --- |
| Giving furniture away | Upload a photo, dimensions, city and any lifting notes. Set the price to zero to donate. | One request holds the piece. Suggest a time and a meeting point. |
| Looking for furniture | Save a search with your room size and budget. Rotate the measured box in the fit checker. | Review a match, request it and accept a pickup time or ask for another. |
| Helping with a van | Join an invitation and enter the cargo dimensions and payload. | See which loads fit, open directions and verify each stop with a separate code. |
| Organising a group | Start with a free listing and privately invite neighbours. | Review the proposed sequence together. Everyone approves before reservations begin. |

A good match can still make a bad trip. An **88 cm** chair fits a **105 cm** space but fails the check for an **80 cm** van. Change the van width to **120 cm** and the [load planner](src/van.mjs) can include it, provided the other dimensions, weight and time also work.

The planner packs one row without stacking. The 3D preview shows the measured envelope. Check doorways, stair turns and lifting arrangements in person. Members arrange transport and any payment themselves.

## Try the three-home example

With Node.js 22.13+ installed, these commands run the actual solver from a clean checkout. The example reads no member data and creates no reservations.

```sh
git clone https://github.com/gnanam1990/rehome.git
cd rehome
node examples/three-homes.mjs
```

```json
[
  { "from": "Lou", "to": "Mira", "piece": "wide-chair" },
  { "from": "Mira", "to": "Jo", "piece": "reading-chair" }
]
```

Try changing Jo’s available width from 70 to 65 in [the example](examples/three-homes.mjs). An empty array means neither chair fits. [Run the same exchange in three browser profiles](docs/BUILDATHON.md#try-a-group-exchange) to see how approvals work.

## Run the app

From the repository root, use npm with Node.js 22.13 or newer.

```sh
npm ci
npm run build
npm test
npm start
```

Open [localhost on port 3200](http://127.0.0.1:3200). The exchange starts empty. Create a username and password, save the recovery key privately and list a piece. Use separate browser profiles for the recipient and volunteer. The [walkthrough](docs/DEMO.md) covers a complete handoff.

Local development uses PGlite in `private/community`. The hosted exchange uses PostgreSQL. No model key is required to list, match or deliver furniture. See [deployment and recovery](docs/OPERATIONS.md) before running a public instance.

## What stays private

- Buyers and donors can see public listing photos, approximate neighbourhood pins and descriptions. Keep street addresses and personal details out of them.
- The assigned volunteer can see both meeting points. Pickup and drop-off use different codes. The recipient confirms receipt. Completion clears the meeting points and delivery chat, while the activity history remains.
- A driver may share a temporary position during a delivery. Older positions disappear after two minutes. Map tiles come from OpenStreetMap. Opening directions sends the stops to Google Maps.
- Optional [MiniLM](https://huggingface.co/Xenova/all-MiniLM-L6-v2) search and [CLIP](https://huggingface.co/Xenova/clip-vit-base-patch32) photo suggestions run in the browser after a model download. Publishing uploads the photo to the server. Treat wear and asking-price estimates as hints.

## Find the code

| Question | Implementation | Check |
| --- | --- | --- |
| Which listings fit my space and budget? | [Offer ranking](src/real-match.mjs) | [Price and fit](test/real-match.test.mjs) |
| Can a third household unlock a match? | [Chain planner](src/chain.mjs) · [Group consent](src/circles.mjs) | [Chains](test/chain.test.mjs) |
| Can two people reserve the same chair? | [Transactions and holds](src/community.mjs) | [Exchange integration](test/community.test.mjs) |
| Can a van carry this load? | [Capacity](src/van.mjs) · [Stops](public/community/roads.js) | [Load tests](test/van.test.mjs) · [Routes](test/roads.test.mjs) |
| Who can confirm a handoff? | [Codes](src/presence.mjs) · [Role checks](src/handoff-tools.mjs) | [Timing and verification](test/presence.test.mjs) |

## Built for the Fireworks Ultra-fast Buildathon

We used **Fireworks Nexus Auto with Codex** for matching, exchange planning, load checks, handoff codes, route ordering, photo hints and updates. The [build record](docs/BUILDATHON.md) links those contributions and explains the additional coding assistance. The blue chair on the homepage is an AI-generated illustration. It never creates a listing.

The [earlier planning lab](README-lab.md) is separate. Its fictional inventory and walkthrough belong to that experiment. The hosted exchange only shows listings created by members.

## License

REHOME’s original code and documentation are available under the [MIT License](LICENSE). Keep the copyright and permission notice with copies or substantial portions of the software.

Third-party libraries, fonts, map data and model weights retain their own terms. This license does not cover member photos, listings or private delivery data.
