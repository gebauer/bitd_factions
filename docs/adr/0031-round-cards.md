# ADR-0031: One card per faction in the faction round

- **Status:** Accepted
- **Date:** 2026-12-27
- **Supersedes:** [ADR-0013](0013-private-round.md), and the order of steps 2 to 5 in section 5.4 of the task

## Context

The step-by-step guide went through all chosen factions once per topic: manoeuvres, clocks, outcomes, rumours. The GM thinks about one faction at a time and had to jump back and forth.

## Decision

The round stays private to the GM and has three parts: choose factions, one card per faction, summary.

- A card shows from top to bottom: head (icon, name, Tier/hold, status, idle rounds), manoeuvres, clocks, rumour.
- Only one card is open. A closed card shows what is planned in one line.
- Everything is optional. At most two manoeuvres can be chosen; the free text is for details and doesn't count.
- Clocks move by hand or by an optional fortune roll. The rolled ticks go into the plan and can be changed.
- New clocks can be planned on the card. They are created when the round is finished, and start secret unless the GM ticks "Spieler sehen sie".
- A rumour marked "bleibt geheim" goes into the GM note, not into the player text.
- Live data is written only after the summary, as one log entry per faction. The summary highlights full clocks.

## Consequences

- Nothing appears on player screens or in public chat before the end, and then only what the GM chose (unchanged from ADR-0013).
- Added by the implementer, easy to change: Tier, hold, status, wars and the GM note sit in a collapsed section "Weitere Folgen" at the end of the card, so that no function is lost. Other affected factions get a card without manoeuvres and clocks.
- Several catch-up rolls are made by rolling several times; the field for the number of rolls is gone.
- A round begun in the old layout continues on the cards.
