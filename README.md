# REHOME

Willow has room for a 100 cm desk. The only donation is 140 cm wide. Maple can take it and pass a 120 cm desk to Birch. Birch can then offer its 100 cm desk to Willow.

A furniture bank can compare that proposal with a direct donation, see all three rooms in 3D, and collect each household’s decision before sending a van. In this fictional example, one donation makes **one additional workspace** possible.

![Three proposed workspaces](evidence/overview.jpg)

## Run the demo

Use Node 22.13 or later with npm. Tested on Node 22.24.0. The shared server uses the built-in SQLite module, which emits an experimental warning on this Node release.

~~~sh
npm ci
npm test
npm run build
npm start
~~~

Open [localhost on port 3200](http://localhost:3200/). Rebuild after client changes. For the single-person simulation, you can also open the built file `dist/REHOME.html` offline in a WebGL2 browser. No AI key or dedicated GPU is required to run the app.

## Try a handoff

1. Switch between **Current** and **Proposed**. Drag a room to rotate it. The measurements describe the desk and available space in centimetres.
2. Use **Review handoffs** to play every role in the simulation. To coordinate across browsers instead, choose **Start shared plan** first. Save the resulting organizer URL privately and then choose **Review handoffs**.
3. Copy each household’s link into a separate browser profile. Each link shows only that household’s part of the exchange. Accept or decline. The organizer’s view refreshes while open. A household can withdraw before the first delivery.
4. If everyone agrees, confirm each stop in order. Close the tab or restart the server, then reopen the saved link to check progress.
5. Try declining as Birch. The original desks stay put and earlier approvals clear. Try the suggested 100 cm desk as a different donation. Willow can receive it directly. New review rounds replace earlier invites.

<img src="evidence/invite.jpg" width="310" alt="Maple sees its incoming and outgoing desks and can accept or decline">

## How the prototype works

The solver memoizes assignments for up to seven households and eight desks. It maximizes homes served, minimizes exchanges, then minimizes unused width. The demo uses three fixed rooms and editable donation dimensions. It checks width and depth in a fixed orientation. Doorways, condition, loading and driving distances need separate checks. Delivery is recorded manually in exchange order. No messages or transport bookings are sent.

The organizer and household URLs are bearer links. Anyone with a link can act in that role. The organizer can see the invitations. This is not identity verification. The server stores state and hashed link identifiers under `private/`. Links expire seven days after creation and expired records are removed on new plan creation. A stale response cannot replace a newer revision. Use fictional data and a trusted environment. Keep links out of screenshots and use HTTPS on a remote host.

## Verification and development

[Results](evidence/results.txt) include 488 generated width and opt-out cases compared with an independent brute-force search, plus consent, persistence, delivery, fallback and access tests. Browser checks used Chromium with software rendering. These are simulated scenarios. No household outcomes are claimed.

Built with Codex and Fireworks Nexus Auto. Nexus drafted the test oracle, replacement-size helper and role-specific commands and views. We reviewed and integrated those modules, corrected a duplicate assignment edge case in the test oracle and added withdrawal handling. The primary Codex session developed the solver, interface, 3D rooms, persistence and remaining tests. The earlier Luma prototype is separate.

[Buildathon notes](docs/BUILDATHON.md) · [Roadmap](docs/NEXT.md)
