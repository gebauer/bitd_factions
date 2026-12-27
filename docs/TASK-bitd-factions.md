# Task: build the Foundry VTT module `bitd_factions` (v0.1.0)

You are building a new, standalone Foundry VTT module for a *Blades in the Dark* campaign. It tracks every faction, its status with the crew and its clocks, gives players an overview with a logbook, and guides the GM through a private faction round during downtime.

Read the whole file first. The accepted decisions in `docs/adr/` are settled: implement them, don't reopen them. If something can't be done as written, stop and say why before choosing another way.

## 1. Context

- Foundry VTT **v14** (`felddy/foundryvtt:14`), system `blades-in-the-dark` (repo `Dez384/foundryvtt-blades-in-the-dark`).
- Sister module: `bitd-score` (repo `gebauer/bitd-score`), a score wizard with a GM window and a projector view. **If its source is available, read it first** and follow its structure, naming, visual language (red accent, Alegreya / Alegreya SC / Oswald) and rulebook links.
- Table setup: the GM has one PC. A projector PC is logged in as its own observer user, with a shared mouse and keyboard for the players. Players have accounts but rarely use them.
- Code comments and docs may be English. **All UI text is German.** Faction names stay English, as in the book.
- Rules: **core rulebook v8.2 only**, not Deep Cuts.

## 2. Design decisions

The decisions are in [`docs/adr/`](adr/README.md), one file each. Read all of them before you start.

- **Accepted:** implement as written.
- **Proposed (default):** implement, but keep it easy to change.
- **Open:** ask the GM about ADR-0023 and ADR-0024 together, once, before you start. Then update both files.

If you have to make a new design decision along the way, add an ADR for it with the status "Proposed (default)".

## 3. Rules to implement

Printed page numbers. The PDF page is the printed page + 8.

| Rule | Page |
|---|---|
| Fortune roll | 34 |
| Tier and hold | 44 |
| Reducing hold, status changes | 45 |
| Status levels, war | 46 |
| Faction clocks | 17 |
| NPC and faction downtime | 158 |
| Faction list and entries | 282-297 |

- **Status levels:** +3 Allies, +2 Friendly, +1 Helpful, 0 Neutral, -1 Interfering, -2 Hostile, -3 War. Use German labels, e.g. Verbündet, Freundlich, Hilfreich, Neutral, Störend, Feindlich, Krieg.
- **Clock roll:** roll d6 equal to the faction's effective Tier and keep the highest. At Tier 0, roll 2d6 and keep the lowest; this can't be a critical. Two or more 6s are a critical. Suggested ticks: 1-3 = **1**, 4/5 = **2**, 6 = **3**, critical = **5**. The GM can add or remove dice before rolling, for opposition or circumstances.
- **Reducing hold:** strong becomes weak. If it is already weak, the faction loses 1 Tier and stays weak. Tier never goes below 0.
- **War:** at status -3, or when the GM marks a faction as at war with another faction, its effective hold is one lower by the rule above. Show base and effective values, e.g. "II schwach (Krieg: I schwach)".
- **Crew reminders at -3:** +1 heat from scores, temporarily -1 hold, only one downtime action per PC. This is display only; don't change the crew sheet.

Link to the rulebook the way `bitd-score` does, with configurable UUID and offset. Don't copy rule text from the book into the module.

## 4. Data model

Store everything in one world setting (`config: false`) with a schema version and a migration function.

```js
{
  schema: 1,
  round: 0,                      // number of completed faction rounds
  factions: [{
    id, name,
    category: "underworld" | "institution" | "labor" | "fringe" | "custom",
    tier: 2, hold: "strong" | "weak",      // base values, without war effects
    status: 0,                             // -3..3
    visible: false,
    archived: false,
    atWarWith: [],                         // ids of other factions
    lastActiveRound: 0,
    page: 294,                             // rulebook page, or null
    img: null, journalUuid: null, gmNotes: "",
    clocks: [{
      id, name, playerName: "", size: 8, value: 0,
      visible: false, active: true, repeating: false, timesFilled: 0
    }]
  }],
  log: [{
    id, round, createdAt, date: "",        // free text for the in-game date
    source: "score" | "round" | "manual" | "import",
    changes: [{ factionId, from, to }],    // status changes; may be empty
    factionIds: [],                        // every faction the entry belongs to
    playerText: "", gmNote: "", playerVisible: true
  }],
  draft: null,                             // unfinished faction round
  undo: null                               // snapshot from before the last finished round
}
```

- `idle = round - lastActiveRound`. A new custom faction starts with `lastActiveRound = round`.
- An entry containing a status change is always visible to players once the faction is visible (ADR-0004). `playerVisible: false` is allowed only for entries without a status change.
- If one entry covers several factions, players must not see the hidden ones in it. While a hidden faction is part of the entry, warn the GM if `playerText` contains that faction's name.
- Create **one** function that builds the player's view of the data and use it for every player and projector window. It removes hidden factions, secret clocks, `gmNote`, `gmNotes`, `draft`, `undo` and the real name of any clock that has a `playerName`.
- Only the GM writes. If several GMs are online, only the active GM processes a change.

## 5. Screens

### 5.1 Overview (players, projector, GM)

- Grouped by category, with search and sorting by name, status and Tier.
- Each faction: name, optional image, exact status with a -3..+3 scale, Tier and hold (ADR-0023), visible clocks.
- The GM also sees hidden factions (clearly marked), secret clocks, idle rounds, and quick buttons for reveal/hide, status and clock ticks.
- The GM can switch to "Spieleransicht" to check what players see. It must use the same function as the real player view.
- It must be readable on a projector at 1920×1080. Status must not rely on colour alone.

### 5.2 Faction detail with logbook

- Header with status, Tier, hold and clocks. Below it, the log, newest first: in-game date or round, change such as `0 → −1`, rumour.
- The GM also sees private notes and can edit entries, clocks, Tier, hold, notes and visibility.
- Clocks are SVG with 4, 6, 8, 10 or 12 segments. Click +1, right-click -1, GM only.

### 5.3 Quick entry after a score

- Select several factions and set +1, -1, -2 or a custom value for each. The result is limited to -3..+3.
- Shared rumour, shared GM note, optional in-game date. Then ask the question from ADR-0006 for hidden factions.

### 5.4 Private faction round (GM only)

The progress is saved in `draft`, so the window can be closed and resumed.

1. **Fraktionen wählen:** pick 3-5. Suggest factions by status of -2 or below, active clocks, clocks close to full, and idle rounds. Show the reason for each suggestion.
2. **Manöver:** choose one or two for each faction:
   - seize a claim or strengthen hold
   - make an enemy vulnerable or reduce its hold
   - gather information on the PCs or another subject
   - achieve a short-term goal
   - acquire an asset
   - call in a favour
   - apply political pressure or threats
   - free text
3. **Uhren:** choose the clocks and roll secretly. Show dice and suggested ticks; the GM can change them. If a faction has been idle for several rounds, offer extra catch-up rolls. The GM chooses how many.
4. **Folgen:** list full clocks, and changes to Tier, hold, status and wars. A full repeating clock can be reset, which increases `timesFilled`.
5. **Gerüchte:** for each faction, what the crew hears, from whom, and the GM's private note. An empty rumour stays private.
6. **Abschluss:** summary with separate lists for "Spieler sehen" and "Nur SL". On confirmation:
   - save the undo snapshot
   - apply all changes together
   - increase `round` by 1
   - set `lastActiveRound` to the new `round` for the chosen factions
   - write the log entries
   - save a private GM journal page

Before step 6 is confirmed, no live data changes. "Letzte Runde rückgängig" restores the snapshot. If anything was changed after that round, warn that those changes will be lost too.

### 5.5 Access

- A button in the Journal directory for everyone and a scene control. GM additions: "Fraktionsrunde", "Nach dem Score", "Auf Beamer zeigen".
- Setting for the projector user. If it is empty and `bitd-score` is active, use that module's `beamerUser` setting.

## 6. API and import

```js
const api = game.modules.get("bitd_factions").api;
api.open(factionId?);
api.openRound();                 // GM
api.addEntry({ changes, playerText, gmNote, date, source });   // GM
api.getFactions();               // filtered for players
api.exportData();                // GM
api.importData(json, { mode: "merge" | "replace" });           // GM
```

- `addEntry` takes `changes: [{ faction: "<id or name>", delta: -1 }]`, so `bitd-score` can use it later. Connecting `bitd-score` is **not** part of this task.
- Import matches factions by id, then by name, ignoring case. Validate first and show a preview with warnings. Never apply half an import. Export a backup automatically before "replace".

## 7. Technical requirements

- ES modules, `ApplicationV2` with `HandlebarsApplicationMixin`, no build step, no external dependencies. Check v14 APIs in the Foundry documentation instead of relying on memory.
- `module.json`: id `bitd_factions`, compatibility minimum and verified 14, relationship to the system `blades-in-the-dark`. Manifest: `https://github.com/gebauer/bitd_factions/releases/latest/download/module.json`; download: `bitd_factions.zip` from the same release.
- Escape all text entered by users. Keep focus and scroll position when a window re-renders.
- Keep the rules (dice result, ticks, hold, war, idle rounds, player view, import) in plain functions without Foundry dependencies, and test them with `node --test`.
- German README: installation, setup, use, import format, and the note from ADR-0019.
- Don't bundle the Kirsty font, artwork from the Foundry template or text from the rulebook.

## 8. Seed data

Clock labels are short German working titles. "R" = repeating. The "Public" column is only a suggestion for ADR-0024. The clocks were assigned from the PDF's extracted text, not from the page layout. If the GM spots a mistake, correct it here first.

### Underworld

| Faction | Tier | Hold | Public | Page | Clocks |
|---|---|---|---|---|---|
| The Hive | 4 | strong | no | 291 | Schmuggelmarkt beherrschen 8; Rorics Mord rächen 6 |
| The Unseen | 4 | strong | no | 297 | Spirit Wardens unterwandern 8; In andere Städte ausbreiten 8 |
| The Circle of Flame | 3 | strong | no | 286 | Alle Artefakte Kotars beschaffen 8 |
| Lord Scurlock | 3 | strong | no | 294 | Schuld bei Setarra begleichen 12; Arkane Geheimnisse erlangen 6 R |
| The Silver Nails | 3 | strong | yes | 295 | Geister im Lost District vernichten 8; Lost District kontrollieren 8 |
| The Billhooks | 2 | weak | yes | 285 | Magistrate einschüchtern, Begnadigungen erzwingen 8 |
| The Crows | 2 | weak | yes | 287 | Crow's Foot zurückgewinnen 6; Tier-Aufstieg 6 |
| The Dimmer Sisters | 2 | strong | yes | 288 | Geisterhandel beherrschen 6; Arkane Geheimnisse erlangen 4 R |
| The Gray Cloaks | 2 | strong | yes | 290 | Six Towers als Revier sichern 8; Rauswurf rächen 8 |
| The Grinders | 2 | weak | yes | 290 | Mannschaft anheuern, Kriegsschiff stehlen 12; Kriegskasse füllen 12 |
| The Lampblacks | 2 | weak | yes | 291 | Red Sashes vernichten 8; Ward Boss von Crow's Foot werden 8 |
| The Red Sashes | 2 | weak | yes | 294 | Lampblacks vernichten 8; Ward Boss von Crow's Foot werden 8 |
| The Wraiths | 2 | weak | no | 297 | Meisterdiebe anwerben 8; Arkanen Verbündeten gewinnen 6 |
| The Fog Hounds | 1 | weak | yes | 289 | Rivalisierende Schmuggler ausschalten 8; Festen Patron finden 6 |
| The Lost | 1 | weak | yes | 292 | Grausame Arbeitshäuser zerstören 4 R |
| Ulf Ironborn | 1 | strong | yes | 296 | Gang-Revier erobern 6; Tier-Aufstieg 4 |

### Institutions

| Faction | Tier | Hold | Public | Page | Clocks |
|---|---|---|---|---|---|
| Imperial Military | 6 | strong | yes | 284 | |
| City Council | 5 | strong | yes | 287 | Strangford aus dem Rat entfernen 6; Strangford beseitigt Bedrohungen 8 |
| Leviathan Hunters | 5 | strong | yes | 292 | Neue Jagdgründe finden 12; Vorräte gehen aus 12 |
| Ministry of Preservation | 5 | strong | yes | 293 | Kontrolle über die Leviathan Hunters 12 |
| Ironhook Prison | 4 | strong | yes | 284 | |
| Sparkwrights | 4 | strong | yes | 295 | Alternativen Treibstoff entwickeln 12 |
| Spirit Wardens | 4 | strong | yes | 296 | Unterwanderer enttarnen 8 |
| Bluecoats | 3 | strong | yes | 285 | Mehr Budget und Militärausrüstung beschaffen 8 |
| Inspectors | 3 | strong | yes | 284 | |
| Iruvian Consulate | 3 | strong | yes | 282 | |
| Skovlan Consulate | 3 | weak | yes | 282 | |
| The Brigade | 2 | strong | yes | 283 | |
| Dagger Isles Consulate | 1 | strong | yes | 282 | |
| Severosi Consulate | 1 | strong | yes | 282 | |

### Labor & Trade

| Faction | Tier | Hold | Public | Page | Clocks |
|---|---|---|---|---|---|
| The Foundation | 4 | strong | yes | 283 | |
| Dockers | 3 | strong | yes | 283 | |
| Gondoliers | 3 | strong | yes | 289 | Geschändete Hollows untersuchen 8; Geisterquellen zerstören 4 R |
| Laborers | 3 | weak | yes | 282 | |
| Sailors | 3 | weak | yes | 284 | |
| Cabbies | 2 | weak | yes | 283 | |
| Cyphers | 2 | strong | yes | 283 | |
| Ink Rakes | 2 | weak | yes | 284 | |
| Rail Jacks | 2 | weak | yes | 284 | |
| Servants | 2 | weak | yes | 282 | |

### The Fringe

| Faction | Tier | Hold | Public | Page | Clocks |
|---|---|---|---|---|---|
| The Church of Ecstasy | 4 | strong | yes | 286 | Geheimnis des Aufstiegs entschlüsseln 12; The Reconciled vernichten 12 |
| The Forgotten Gods | 3 | weak | no | 283 | |
| The Horde | 3 | strong | no | 283 | |
| The Path of Echoes | 3 | strong | no | 284 | |
| The Reconciled | 3 | strong | no | 293 | City Council unterwandern 8; Church of Ecstasy unterwandern 8 |
| Skovlander Refugees | 3 | weak | yes | 284 | |
| Deathlands Scavengers | 2 | weak | yes | 288 | Begnadigungen erlangen 8 R |
| The Weeping Lady | 2 | weak | yes | 284 | |

## 9. Order of work

1. Read `bitd-score`, ask ADR-0023 and ADR-0024 together, then show a short plan with the file structure.
2. Rules functions, seed data and tests.
3. Storage, player view, API, import and export.
4. Overview and logbook. **Stop here and let the GM test in Foundry.**
5. Quick entry and the private round.
6. Projector button, undo, styling, README, release files.

Commit after each step. Say plainly what you could not test inside Foundry.

## 10. Done when

- [ ] A new world contains 48 factions; all preloaded clocks are active, at 0 and secret.
- [ ] A player never sees a hidden faction, secret clock or GM note in any window, search result or chat message.
- [ ] Every visible faction shows its exact status. The interface offers no way to hide only the status.
- [ ] A hidden faction's status can change. After it is revealed, players see its status and the earlier log entries.
- [ ] Clicking a faction shows how its status came about.
- [ ] A round can be interrupted, resumed, finished and undone. Nothing is public before the final step.
- [ ] Chosen factions show 0 idle rounds after a round; all others go up by 1.
- [ ] Tests cover Tier 0 rolls, criticals, status limits, war with weak hold, repeating clocks, idle rounds and the player view.
- [ ] Export followed by import with "replace" gives the same state.
- [ ] No actor, system item or compendium was changed.

## 11. Not in this version

Automatic link with `bitd-score`, a relationship map, automatic faction decisions, Deep Cuts rules, and changes to the crew sheet.
