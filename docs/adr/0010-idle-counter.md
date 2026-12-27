# ADR-0010: Faction round counter

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

The GM needs to know how long a faction has not been activated.

## Decision

Count faction rounds and show for each faction how many rounds it has been idle.

## Consequences

- `idle = round - lastActiveRound`
- Idle factions are suggested in step 1 of the faction round.
