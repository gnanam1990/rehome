# Fireworks Ultra-fast Buildathon

REHOME is an independent project for the [Fireworks Ultra-fast Buildathon](https://ultra-fast-buildathon.fireworks.ai/), December 14–20, 2026.

Our volunteer has a donated desk that is too large for the only empty workspace. Two households can voluntarily exchange desks in sequence so that the final desk fits. Compare the original layout to the proposal, decline an exchange and try a different size. The results are from an illustrative scenario with three fictional homes.

We use Codex with Fireworks Nexus Auto during development. The solver and scene run without credentials. See the README for AI contributions and the [event rules](https://ultra-fast-buildathon.fireworks.ai/rules) for the distinction between a public demo and private usage evidence.

## A second demo for version 0.4

Open the furniture market and show the same four households with three delivery vehicles. Switch from the van to the cargo bike. Which requests would go unfilled? Switch back, inspect the two van trips, and save the inventory. Reserve the pieces. Show Maple the $58 receipt, including the $12 delivery fee. Accept all four offers, create the route and mark Cedar missed. After the other deliveries, replan. Only Cedar should remain on the driver’s list.

The starting van example covers 32 blocks instead of 90 for nine separate round trips. Both figures come from the fictional street grid. No real delivery or field trial took place. Nexus Auto helped implement the route search and household receipt. The [screenshots and test results](../evidence/) use sample data.

## A missing desk after four approvals

Start with a fresh practice inventory. The steps below use the running server.

1. Open Furniture market. Edit Pine study desk, set it to Awaiting pickup and enter 09:00–10:00 with a backup of 13:00–14:00. Mark the pickup missed. The backup replaces the original window. One more miss requires rescheduling. Choose Collected from donor when it arrives.
2. Add a desk called Spare desk. Set width to 140 cm, depth to 65 cm and price to $41. Maple still gets the $40 Walnut writing desk.
3. In Delivery choose Review with households, Save inventory, then Reserve matches. Open each household link separately and accept all four offers.
4. A check at the depot finds the Walnut writing desk is damaged. Report it unavailable on Maple’s receipt. Three approvals remain. Route creation is paused. The old Maple link no longer works.
5. Give Maple the new link. Check the dimensions and cost before accepting. Create the route and open the driver view. Mark the first delivery missed and finish the rest. Replan once and confirm the one remaining stop.

This exercise uses real edits and saved decisions on a simulated inventory. No shipment is booked. The location bar, clipboard, private links, account information and Nexus analytics should stay out of any public recording.
