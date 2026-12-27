import test from "node:test";
import assert from "node:assert/strict";
import { exportState, planImport } from "../scripts/transfer.mjs";
import { seededState } from "../scripts/model.mjs";
import { env, fac, seeded } from "./helpers.mjs";

const busy = () => {
  const s = seeded(
    ["addFaction", { data: { name: "Lambent Circle", tier: 1, gmNotes: "<b>x</b>" } }],
    ["setWar", { a: "the-crows", b: "the-hive" }],
    ["tickClock", { factionId: "the-crows", clockId: "the-crows-1", delta: 3 }],
    ["addEntry", { changes: [{ faction: "Lambent Circle", delta: -2 }], playerText: "Ä „x“", gmNote: "n", date: "3. Mendar" }]
  );
  return { ...s, round: 3, draft: { step: 2 }, undo: { any: 1 } };
};

test("export then replace gives the same state", () => {
  const s = busy();
  const plan = planImport(seededState(), exportState(s), { mode: "replace" }, env);
  assert.deepEqual(plan.errors, []);
  assert.deepEqual(plan.state, s);
});

test("merge matches by name ignoring case, keeps the rest and logs the change", () => {
  const cur = busy();
  const plan = planImport(cur, [{ name: "THE CROWS", status: -1, clocks: [{ name: "tier-aufstieg", value: 2 }] }, { name: "Neu" }], {}, env);
  assert.ok(plan.ok);
  const f = fac(plan.state, "the-crows");
  assert.deepEqual([f.status, f.tier, f.clocks.length, f.clocks[0].value, f.clocks[1].value], [-1, 2, 2, 3, 2]);
  assert.deepEqual(plan.state.log.at(-1).changes, [{ factionId: "the-crows", from: 0, to: -1 }]);
  assert.equal(plan.state.factions.at(-1).lastActiveRound, 3);
  assert.deepEqual(plan.state.draft, cur.draft);
});

test("merging the module's own export changes nothing", () => {
  const s = busy();
  assert.deepEqual(planImport(s, exportState(s), {}, env).state, s);
});

test("merge can end a war", () => {
  const plan = planImport(busy(), [{ name: "The Crows", atWarWith: [] }], {}, env);
  assert.deepEqual(fac(plan.state, "the-hive").atWarWith, []);
});

test("log entries may refer to factions by name", () => {
  const plan = planImport(seededState(), { factions: [{ name: "The Crows", status: -1 }], log: [{ changes: [{ faction: "the crows", from: 0, to: -1 }], playerText: "Hive" , factionIds: ["The Hive"] }] }, {}, env);
  assert.equal(plan.state.log.length, 1);
  assert.deepEqual(plan.state.log[0].factionIds, ["the-hive", "the-crows"]);
  assert.ok(plan.warnings.some((w) => w.includes("The Hive")));
});

test("bad files produce errors and no state", () => {
  const bad = ["{", "7", [], { factions: "x" }, { schema: 9, factions: [{ name: "A" }] }, { module: "x", factions: [{ name: "A" }] },
    [{ name: "A" }, { name: "a" }], [{ name: "A", status: 4 }], [{ name: "A", clocks: [{ name: "c", size: 5 }] }],
    [{ id: "a b", name: "A" }], [{ name: "The Crows" }, null], [{ id: "unbekannt" }], [{ name: "A", visible: "ja" }]];
  for (const b of bad) {
    const plan = planImport(seededState(), b, {}, env);
    assert.equal(plan.state, null, JSON.stringify(b));
    assert.ok(plan.errors.length);
  }
});

test("replace warns about factions that disappear", () => {
  const plan = planImport(seededState(), [{ name: "The Crows" }], { mode: "replace" }, env);
  assert.ok(plan.warnings.some((w) => w.includes("The Hive")));
  assert.equal(plan.state.factions[0].id, "the-crows");
});

test("exports from before the id change can still be imported", () => {
  const s = busy();
  const old = JSON.stringify({ ...JSON.parse(exportState(s)), module: "bitd-factions" });
  assert.equal(JSON.parse(exportState(s)).module, "bitd_factions");
  assert.deepEqual(planImport(seededState(), old, { mode: "replace" }, env).state, s);
});
