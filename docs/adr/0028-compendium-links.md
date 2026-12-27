# ADR-0028: Link factions with compendium items

- **Status:** Proposed (default)
- **Date:** 2026-12-27

## Context

The Blades system ships faction items with icons and background texts. The GM wants to reuse them.

## Decision

Store the item's UUID (`itemUuid`) with each faction and copy only the image path into `img`. Link by name once per world, ignoring "The"; the GM can change every link by hand. Texts are read from the item when needed and shown to the GM only.

## Consequences

- Nothing is written to the items or compendiums (ADR-0020), and no book text is stored in the module.
- Players see the icon, but not the texts or the link, because the texts contain secrets.
- An image set by the GM is never replaced.
- Status, Tier, hold and clocks stay in this module; the item's own values are ignored.
