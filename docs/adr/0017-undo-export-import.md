# ADR-0017: Undo, export and import

- **Status:** Proposed (default)
- **Date:** 2026-12-27

## Context

Mistakes happen, and the campaign is already running.

## Decision

Undo the last faction round. Export and import everything as JSON.

## Consequences

- Import is also how the existing campaign state gets in.
- Undo needs a snapshot from before the last round.
