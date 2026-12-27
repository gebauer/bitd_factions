# ADR-0026: What else the player view leaves out

- **Status:** Proposed (default)
- **Date:** 2026-12-27

## Context

The task lists what must be removed from the player view. A few cases were not covered.

## Decision

Players also don't see archived factions, paused clocks, idle rounds, wars with a hidden faction, and entries without a status change that have no player text.

## Consequences

- The effective hold shown to players ignores wars with hidden factions, because it would give them away.
- The player view lists allowed fields, so new fields stay private until they are added there.
