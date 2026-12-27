# ADR-0001: Separate module

- **Status:** Proposed (default)
- **Date:** 2026-12-27

## Context

The score wizard `bitd-score` already exists. Factions could be added to it or live on their own.

## Decision

Build a standalone module, `bitd-factions`.

## Consequences

- It works without `bitd-score`.
- It offers an API that `bitd-score` can call later.
