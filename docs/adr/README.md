# Architecture decision records

| Status | Meaning |
|---|---|
| Accepted | Settled by the GM. Implement as written. |
| Proposed (default) | Suggested, and the GM didn't object. Implement it, but keep it easy to change. |
| Open | Ask the GM before starting. |
| Superseded | Replaced by a newer ADR, which is linked. |

To change a decision, add a new ADR and mark the old one as superseded. When the GM answers an open question, update that ADR and set it to Accepted.

| ADR | Decision | Status |
|---|---|---|
| [0001](0001-separate-module.md) | Separate module | Proposed (default) |
| [0002](0002-all-book-factions.md) | Ship all book factions, allow custom ones | Accepted |
| [0003](0003-exact-status.md) | Show the exact status number | Accepted |
| [0004](0004-visible-faction-visible-status.md) | A visible faction always has a visible status | Accepted |
| [0005](0005-hidden-faction-status.md) | A hidden faction can have a status | Accepted |
| [0006](0006-reveal-prompt.md) | Ask about revealing when a hidden faction's status changes | Proposed (default) |
| [0007](0007-preloaded-clocks.md) | Preload book goals as active clocks | Accepted |
| [0008](0008-clock-visibility.md) | Visibility is set for each clock | Accepted |
| [0009](0009-clock-player-name.md) | Optional player-facing clock name | Proposed (default) |
| [0010](0010-idle-counter.md) | Faction round counter | Accepted |
| [0011](0011-overview-logbook.md) | Overview with logbook | Accepted |
| [0012](0012-public-text-private-note.md) | Player text and private note in each log entry | Proposed (default) |
| [0013](0013-private-round.md) | The faction round is guided and private | Superseded by [0031](0031-round-cards.md) |
| [0014](0014-suggest-only.md) | Suggest, never decide | Proposed (default) |
| [0015](0015-calculated-war-effects.md) | Calculate war effects | Proposed (default) |
| [0016](0016-quick-entry.md) | Quick entry after a score | Proposed (default) |
| [0017](0017-undo-export-import.md) | Undo, export and import | Proposed (default) |
| [0018](0018-window-and-projector.md) | Normal window plus projector button | Proposed (default) |
| [0019](0019-ui-level-secrecy.md) | Secrecy at interface level | Proposed (default) |
| [0020](0020-no-writes-to-system.md) | Never write to actors or system data | Proposed (default) |
| [0021](0021-ui-german.md) | German interface | Accepted |
| [0022](0022-core-rules.md) | Core rules only | Accepted |
| [0023](0023-tier-hold-for-players.md) | Do players see Tier and hold? | Accepted |
| [0024](0024-initially-visible.md) | Which factions are visible at the start? | Accepted |
| [0025](0025-first-run-hidden.md) | Book factions start hidden until the first-run dialog is confirmed | Proposed (default) |
| [0026](0026-player-view-omissions.md) | What else the player view leaves out | Proposed (default) |
| [0027](0027-entries-and-status.md) | Editing the logbook doesn't change the status | Proposed (default) |
| [0028](0028-compendium-links.md) | Link factions with compendium items | Proposed (default) |
| [0029](0029-round-details.md) | Details of the faction round | Proposed (default) |
| [0030](0030-favourites.md) | Favourites belong to the campaign | Proposed (default) |
| [0031](0031-round-cards.md) | One card per faction in the faction round | Accepted |
