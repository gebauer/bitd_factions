# ADR-0025: Book factions start hidden until the first-run dialog is confirmed

- **Status:** Proposed (default)
- **Date:** 2026-12-27

## Context

A new world needs its 48 factions at once, but the GM may close the first-run dialog without answering.

## Decision

Store all factions hidden straight away. The dialog comes back at the next start, and through the button "Einrichten", until it is confirmed.

## Consequences

- Players never see a faction by accident.
- A separate world setting, `setupDone`, remembers the confirmation. It is not part of the export.
