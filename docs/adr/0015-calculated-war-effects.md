# ADR-0015: Calculate war effects

- **Status:** Proposed (default)
- **Date:** 2026-12-27

## Context

War lowers hold only temporarily, and may lower Tier with it.

## Decision

Calculate effective Tier and hold. Don't store them.

## Consequences

- Base values are never overwritten, so they are correct again when the war ends.
- The interface shows both base and effective values.
