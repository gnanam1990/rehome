# REHOME planning lab

REHOME helps a furniture bank decide who can use each piece and how to deliver it. Try two fictional Oak Park scenarios. Plan a delivery for four households in the market, or see how one donated desk can unlock a three-home exchange.

![Furniture available and matches for each home](docs/ui/after/market-inventory-1280.png)

## What if a desk disappears after everyone says yes?

[Watch the silent walkthrough](evidence/walkthrough.mp4) · [Demo guide](docs/DEMO.md)

[Run this walkthrough](docs/BUILDATHON.md#a-missing-desk-after-four-approvals) to see what changes for one household and what stays put for the other three. The coordinator can report a missing or damaged piece before dispatch. Changed offers need new decisions. A household with no replacement is flagged and left off the route.

## Try the market

After starting the server, open [Furniture market](http://localhost:3200/?market). The sample matches all nine requests across four homes for $134, including a $4 delivery fee per item. Sending the van out and back for each piece would take 90 grid blocks. Sharing the load takes **two trips and 32 blocks** on this simulated map.

**Try a donor pickup.** Edit the Pine study desk, choose **Awaiting pickup** and enter 09:00 to 10:00. Add an optional backup from 13:00 to 14:00. Save to see eight matches instead of nine. Choose **Mark pickup missed** to use the backup once. A second miss prompts you to reschedule. When the desk arrives, choose **Collected from donor** to restore the ninth match. Holds still apply.

Pickup windows describe one simulated local day. Times are saved in this browser. Shared reviews snapshot availability when created and omit donor times. Editing the market does not change an existing review or book a real collection.

1. Put a listing on hold and see who loses a match. Undo the change or add a replacement.
2. In **Households**, choose **Edit needs**. Lower a budget or change the maximum dimensions. Check which requests are still open and why. A donated piece still incurs the delivery fee.
3. In **Delivery**, compare the cargo bike, van and truck. Check the matched count as well as distance. The bike can carry only six of the nine requested pieces in this sample. Select a trip to inspect its load and stops.
4. With the server running, choose **Review with households** and **Save inventory**. Keep the coordinator link private. Open it in two tabs and choose **Reserve matches** in one. Both coordinators now see the same offers.
5. Copy each household link into a separate browser profile. Review the dimensions, furniture subtotal and delivery cost. Try declining one offer. Accepted bundles stay put. If another offer changes, the old link expires and the coordinator must share the updated one.
6. Once every offer has a response and at least one family has agreed, choose **Create approved route**. Open the driver link in another browser. Mark a stop missed and finish the others. As coordinator choose **Replan missed stops**. The same driver link now shows the remaining cargo.

![Household decisions](docs/ui/after/review-owner-1280.png)

<img src="docs/ui/after/review-household-375.png" width="300" alt="Maple can accept or decline the $58 offer"> <img src="evidence/driver.jpg" width="300" alt="Driver can confirm a stop or mark it missed">

[See the two simulated van trips](docs/ui/after/market-delivery-1280.png). The market saves edits in the browser. **Try two reviews.** Reserve the nine sample pieces. In another tab of the same browser, reopen the market and save the inventory again. Choose **Start a linked review** and try reserving. All nine pieces are busy. Cancel the first plan and retry in the second tab. The nine pieces are free again.

Linked reviews use the same browser inventory key. New listings get random IDs that survive edits and reloads. Removing and re-adding a listing creates a new piece. Pending, accepted and delivered pieces stay unavailable to linked reviews until released or the owning review expires. Cancelling a route keeps confirmed deliveries protected. Starting a separate simulation creates independent stock. Later browser edits leave the saved offers unchanged. Reporting a piece unavailable also blocks that piece in linked reviews until the reporting review expires. The browser inventory is separate, so put the physical listing on hold there too. The server discards stale updates. Check the latest offer before retrying.

Anyone with a link can act in its role. The coordinator can copy invitations. A household can withdraw until route creation. Drivers see delivery labels, grid locations and cargo dimensions. Keep links private, use fictional names and save the coordinator URL before closing it. Links last 24 hours. Expired snapshots are cleared when new ones are created. Offline mode supports planning only.

## Ask the desk (OpenUI)

After starting the server, open [Ask the desk](http://localhost:3200/?ask). Ask a question about the fictional Oak Park sample in your own words and get back a screen built for that question:

- "Who can take the Walnut writing desk?" shows the listing and why each household can or cannot take it.
- "Plan deliveries with the van" shows the depot trips on the street map.
- "What if we only have the cargo bike?" compares the three vehicles and lists the requests the bike leaves unfilled.
- "Why didn't Birch get a shelf on the cargo bike?" explains one unfilled request.
- "Show Maple's receipt" shows the proposed items and the delivered cost.

![Ask the desk: verdict, plan figures, then the listing beside who gets what](docs/ui/after/ask-q1-1280.png)

**What OpenUI does here.** OpenUI arranges the screen. It picks components (`ItemCard`, `MatchList`, `MissingReasons`, `TripPlan`, `VehicleCompare`, `ReceiptCard` and `Note`) and decides their order. Each component holds ids only. The page looks up every name, size, price, trip and distance from the same solver, route planner and receipt builder the market uses (`src/openui/facts.mjs`). Generated buttons can only open a fixed market screen. They never match, reserve, book or save anything.

**Modes.**
- **Replay** is the default and needs no key. Code reads the question, finds the item, household and vehicle it names, and builds the screen.
- **Live**: set `GENERATION_MODE=live`, `THESYS_API_KEY` and `MODEL_NAME` before `npm run lab`. `MODEL_BASE_URL` is optional and must use https; the default is `https://api.thesys.dev/v1`. The model gets the question inside `<untrusted>` tags plus ids and kinds only: no names, sizes or prices. Its reply must pass the OpenUI parser and Rehome's own checks:
  - known components and ids only, and ids that belong to the vehicle named
  - one navigation action per component, to the right screen
  - no digits or links in its text
  - at most 12,000 characters, 40 nodes and 6 levels deep

  If the reply fails those checks, the provider fails, or the live budget is spent (30 calls per 10 minutes per server), the page shows the code-built screen and says why. A badge always shows **Replay** or **Live model**.
- **Offline**: opened from `dist/REHOME.html` as a file, or when the server cannot be reached, the page builds the replay screen in the browser.

**Limits.**
- Ask always uses the fictional sample. Edits you make in the market (saved in your browser) do not change its answers.
- Replay understands the five kinds of question above. Anything else gets the overview.
- The server checks the whole live reply before sending any of it, so the page receives it in one piece rather than token by token.
- Live mode has only been tested against a mocked provider. No real Thesys call was made while building this.
- In live mode the model writes the title and note sentences. The checks block digits, names in markup and links, but they do not prove a sentence agrees with the facts. The figures always come from the solver.
- The route has no login because it reads only the built-in sample. The live budget is per process and in memory, so anyone who can reach the server can use it up; after that, answers fall back to replay.
- React, OpenUI and zod make the single-file build larger (about 1.4 MB).

## Try the three-home exchange

Willow has room for a 100 cm desk. The only donation is 140 cm wide. Maple can take it and pass a 120 cm desk to Birch. Birch can then offer its 100 cm desk to Willow.

A furniture bank can compare that proposal with a direct donation, see all three rooms in 3D, and collect each household’s decision before sending a van. In this fictional example, one donation makes **one additional workspace** possible.

![Three proposed workspaces](docs/ui/after/home-1280.png)

## Run the demo

Use Node 22.13 or later with npm. Tested on Node 22.24.0. The shared server uses the built-in SQLite module, which emits an experimental warning on this Node release.

~~~sh
npm ci
npm test
npm run build:lab
npm run lab
~~~

Open [localhost on port 3200](http://localhost:3200/). Rebuild after client changes. For the single-person simulation, you can also open the built file `dist/REHOME.html` offline in a WebGL2 browser. No AI key or dedicated GPU is required to run the app.

## Try a handoff

1. Switch between **Current** and **Proposed**. Drag a room to rotate it. The measurements describe the desk and available space in centimetres.
2. Use **Review handoffs** to play every role in the simulation. To coordinate across browsers instead, choose **Start shared plan** first. Save the resulting organizer URL privately and then choose **Review handoffs**.
3. Copy each household’s link into a separate browser profile. Each link shows only that household’s part of the exchange. Accept or decline. The organizer’s view refreshes while open. A household can withdraw before the first delivery.
4. If everyone agrees, confirm each stop in order. Close the tab or restart the server, then reopen the saved link to check progress.
5. Try declining as Birch. The original desks stay put and earlier approvals clear. Try the suggested 100 cm desk as a different donation. Willow can receive it directly. New review rounds replace earlier invites.

<img src="evidence/invite.jpg" width="310" alt="Maple sees its incoming and outgoing desks and can accept or decline">

## How matching and delivery work

**Market.** Four households can request one of each kind of furniture from up to 12 listings. Each piece must fit its individual space and the selected vehicle. All pieces assigned to one household must fit its delivered budget. The solver compares the fraction of requests filled for each home, starting with the least served. If those fractions tie, it prefers more pieces and then lower cost.

For that allocation, the planner minimizes depot trips first and grid distance second. It checks individual dimensions, combined weight and volume. A volunteer still needs to check packing, doorways and access. The map assumes all cargo starts at the depot and streets run in a grid.

**Desk exchange.** The solver memoizes assignments for up to seven households and eight desks. It maximizes homes served, minimizes exchanges, then minimizes unused width. The demo uses three fixed rooms and editable donation dimensions. It checks width and depth in a fixed orientation. Doorways, condition, loading and driving distances need separate checks. Delivery is recorded manually in exchange order. No messages or transport bookings are sent.

The desk organizer and household URLs are bearer links. Anyone with a link can act in that role. The organizer can see the invitations. This is not identity verification. The server stores state and hashed link identifiers under `private/`. Links expire seven days after creation and expired records are removed on new plan creation. A stale response cannot replace a newer revision. Use fictional data and a trusted environment. Keep links out of screenshots and use HTTPS on a remote host.

## Verification and development

[Results](evidence/results.txt) include 488 generated width and opt-out cases compared with an independent brute-force search, 80 small market scenarios checked against exhaustive assignments, a 12-piece case, and consent, persistence, delivery, fallback and access tests. Browser checks used Chromium with software rendering. These are simulated scenarios. No household outcomes are claimed.

Built with Codex and Fireworks Nexus Auto. Nexus drafted the [missed pickup helper](src/pickup.mjs), the [reservation checks](src/holds.mjs) and their unit tests, the test oracle, replacement-size helper, role-specific commands and views, the [household receipt](src/receipt.mjs), and the shortest grid loop in [route.mjs](src/route.mjs). We reviewed and integrated those modules, corrected a duplicate assignment edge case in the test oracle and added withdrawal handling. The primary Codex session developed the household matching, trip grouping, interface, 3D rooms, persistence and remaining tests. The earlier Luma prototype is separate.

[Buildathon notes](docs/BUILDATHON.md) · [Roadmap](docs/NEXT.md)
