import test from "node:test";
import assert from "node:assert/strict";
import { gmView, playerView } from "../scripts/model.mjs";
import { buildOverview, filterGroups } from "../scripts/views.mjs";
import { suggestFactions } from "../scripts/round.mjs";
import { fac, run, seeded } from "./helpers.mjs";

const state = () => {
  const s = seeded(["updateFaction", { id: "the-crows", patch: { visible: true } }], ["updateFaction", { id: "bluecoats", patch: { visible: true } }],
    ["addEntry", { changes: [{ faction: "the-crows", delta: -3 }, { faction: "bluecoats", delta: 1 }, { faction: "the-hive", delta: -1 }] }],
    ["tickClock", { factionId: "the-hive", clockId: "the-hive-2", delta: 5 }]);
  s.round = 2;
  fac(s, "the-hive").lastActiveRound = 1;
  return s;
};
const names = (view, ...ids) => buildOverview(view, { filters: new Set(ids) }).groups.flatMap((g) => g.factions.map((f) => f.id)).sort();

test("filters widen within a group and narrow across groups", () => {
  const v = gmView(state());
  assert.equal(names(v).length, 48);
  assert.deepEqual(names(v, "bad"), ["the-crows", "the-hive"]);
  assert.deepEqual(names(v, "bad", "good"), ["bluecoats", "the-crows", "the-hive"]);
  assert.deepEqual(names(v, "bad", "good", "cat-institution"), ["bluecoats"]);
  assert.deepEqual(names(v, "bad", "hidden"), ["the-hive"]);
  assert.deepEqual(names(v, "war"), ["the-crows"]);
  assert.deepEqual(names(v, "full"), ["the-hive"]);
  assert.ok(!names(v, "idle").includes("the-hive") && names(v, "idle").length === 47);
});

test("players get no GM filters, and those have no effect", () => {
  const v = playerView(state());
  const ids = filterGroups(v, new Set()).flatMap((g) => g.buttons.map((b) => b.id));
  assert.deepEqual(ids, ["cat-underworld", "cat-institution", "bad", "zero", "good", "favorite", "war", "clocks", "full"]);
  assert.deepEqual(names(v, "hidden", "idle"), ["bluecoats", "the-crows"]);
  assert.deepEqual(names(v, "clocks"), []);
});

test("favourites come first in their category, for players too", () => {
  const s = run(state(), ["updateFaction", { id: "ulf-ironborn", patch: { favorite: true, visible: true } }], ["updateFaction", { id: "the-hive", patch: { favorite: true } }]);
  const first = (v) => buildOverview(v, { sort: "status" }).groups[0].factions[0].id;
  assert.equal(first(playerView(s)), "ulf-ironborn");
  assert.deepEqual(names(gmView(s), "favorite"), ["the-hive", "ulf-ironborn"]);
  assert.deepEqual(names(playerView(s), "favorite"), ["ulf-ironborn"]);
  assert.ok(suggestFactions(s).find((x) => x.id === "ulf-ironborn").reasons.includes("★ Favorit"));
});
