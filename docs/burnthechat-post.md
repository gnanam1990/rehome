# Burn The Chat post draft: Rehome desk matcher

DRAFT. Not posted. Record the video and fill in the placeholders first.

- **Name:** Rehome desk matcher
- **One-liner:** Ask a furniture bank's planning desk a question in plain words and get the screen that answers it. OpenUI arranges the screen, and Rehome's solver supplies every fact.
- **Track:** Application
- **Repo:** https://github.com/gnanam1990/rehome
- **Video:** _link to add_
- **Teammates:** _@handle placeholder: add teammates or remove this line_

## What is new for Burn The Chat

Rehome was built for the Fireworks Ultra-fast Buildathon. That entry covers the desk exchange, the furniture market, shared household reviews and the driver handoff. None of that is part of this entry. Burn The Chat is the new **Ask the desk** screen (`?ask`):

- A question becomes an OpenUI Lang program built from seven Rehome components: listing card, match list, unfilled reasons, trip plan, vehicle comparison, receipt and note.
- Programs carry ids only. Every name, size, price and distance comes from the existing matching solver, route planner and receipt builder.
- Live mode (Thesys) is checked by the OpenUI parser and by Rehome's own validator before it is shown. Anything invalid falls back to a code-built screen, with a visible reason.
- Replay mode needs no key and also works from the offline single-file build.
- Generated buttons can only open a market screen. They never match, reserve or book.

Before posting, check whether the same work may be entered in both events. The plan lists this as an open question.

## 1-minute video script (replay mode, fictional Oak Park sample)

- **0–5 s:** "A furniture bank volunteer has four households, nine pieces and three vehicles. Which screen answers the question they actually have?"
- **5–45 s:** Open `localhost:3200/?ask` and ask three questions. Each gets a different screen.
  1. "Who can take the Walnut writing desk?" shows the listing card. Maple gets it; Birch and Willow are too narrow; Cedar did not ask for a desk.
  2. "What if we only have the cargo bike?" shows the vehicle comparison: 6 of 9 items instead of 9 of 9, plus the three unfilled requests and why.
  3. "Plan deliveries with the van" shows two depot trips on the street map, 32 blocks in total.
- **45–55 s:** Point at the **Replay** and **Fictional sample data** badges, open "View OpenUI Lang", and say: "The model only arranges ids. It cannot book, reserve or invent a number." Click **Open delivery →** to show that it only navigates.
- **55–60 s:** "OpenUI does: one screen per question. Rehome does: every fact. github.com/gnanam1990/rehome"

Keep the location bar on localhost and record no real people, addresses or keys.
