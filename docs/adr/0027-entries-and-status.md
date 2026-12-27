# ADR-0027: Editing the logbook doesn't change the status

- **Status:** Proposed (default)
- **Date:** 2026-12-27

## Context

The GM can edit and delete log entries. An entry may contain a status change.

## Decision

Editing covers texts, date and visibility only. Deleting an entry leaves the current status as it is, and the dialog says so.

## Consequences

- To correct a status, add a new entry.
- A status change through import creates its own entry, unless the file already contains a matching one.
