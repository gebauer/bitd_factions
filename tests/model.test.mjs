import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyOp, leakedNames, migrate, playerView, seededState } from "../scripts/model.mjs";
import { suggestedPublicIds } from "../scripts/data.mjs";
import { effective } from "../scripts/rules.mjs";
import { env, fac, run, seeded } from "./helpers.mjs";

test("seed matches the task file", () => {
  const s = seededState();
  assert.equal(s.factions.length, 48);
  assert.equal(new Set(s.factions.map((f) => f.id)).size, 48);
  assert.ok(s.factions.every((f) => !f.visible && f.status === 0));
  assert.ok(s.factions.flatMap((f) => f.clocks).every((c) => c.active && c.value === 0 && !c.visible));
  const doc = readFileSync(new URL("../docs/TASK-bitd-factions.md", import.meta.url), "utf8");
  for (const f of s.factions) assert.match(doc, new RegExp(`\\| ${f.name} \\| ${f.tier} \\| ${f.hold} \\| (yes|no) \\| ${f.page} \\|`));
  assert.equal(suggestedPublicIds().length, (doc.match(/\| yes \|/g) ?? []).length);
  assert.deepEqual(migrate(s), s);
});

test("status changes are limited and logged; no-ops are not", () => {
  const s = seeded(["addEntry", { changes: [{ faction: "the crows", delta: -9 }, { faction: "gondoliers", delta: 1 }] }]);
  assert.equal(fac(s, "the-crows").status, -3);
  assert.deepEqual(s.log[0].changes.map((c) => [c.from, c.to]), [[0, -3], [0, 1]]);
  assert.equal(run(s, ["addEntry", { changes: [{ faction: "the-crows", delta: -1 }] }]).log.length, 1);
});

test("an invalid change leaves the state untouched", () => {
  const s = seededState(), before = structuredClone(s);
  assert.throws(() => applyOp(s, "addEntry", { changes: [{ faction: "the-crows", delta: 1 }, { faction: "Niemand", delta: 1 }] }, env));
  assert.throws(() => applyOp(s, "toString", {}, env));
  assert.deepEqual(s, before);
});

test("a status change can't be hidden from players", () => {
  let s = seeded(["addEntry", { changes: [{ faction: "the-crows", delta: 1 }], playerVisible: false }]);
  s = run(s, ["updateEntry", { id: s.log[0].id, patch: { playerVisible: false } }]);
  assert.equal(s.log[0].playerVisible, true);
});

test("repeating clocks reset only when full and count", () => {
  const at = { factionId: "the-lost", clockId: "the-lost-1" };
  assert.throws(() => seeded(["resetClock", at]));
  const c = fac(seeded(["tickClock", { ...at, delta: 9 }], ["resetClock", at]), "the-lost").clocks[0];
  assert.deepEqual([c.value, c.timesFilled], [0, 1]);
  assert.throws(() => seeded(["tickClock", { factionId: "the-crows", clockId: "the-crows-1", delta: 9 }], ["resetClock", { factionId: "the-crows", clockId: "the-crows-1" }]));
});

test("wars exist on both sides; new factions start with no idle rounds", () => {
  let s = seeded(["setWar", { a: "the-lampblacks", b: "the-red-sashes" }]);
  assert.deepEqual(fac(s, "the-red-sashes").atWarWith, ["the-lampblacks"]);
  s = run(s, ["setWar", { a: "the-red-sashes", b: "the-lampblacks", on: false }]);
  assert.deepEqual(fac(s, "the-lampblacks").atWarWith, []);
  s = run({ ...s, round: 4 }, ["addFaction", { data: { name: "Lambent Circle" } }]);
  assert.equal(s.factions.at(-1).lastActiveRound, 4);
  assert.throws(() => run(s, ["addFaction", { data: { name: "lambent circle" } }]));
});

test("player view leaks nothing", () => {
  const s = seeded(
    ["updateFaction", { id: "the-crows", patch: { visible: true, gmNotes: "GEHEIM-notes" } }],
    ["updateFaction", { id: "gondoliers", patch: { visible: true, archived: true } }],
    ["updateClock", { factionId: "the-crows", clockId: "the-crows-1", patch: { visible: true, name: "GEHEIM-echt", playerName: "Unruhe" } }],
    ["updateClock", { factionId: "the-crows", clockId: "the-crows-2", patch: { name: "GEHEIM-uhr" } }],
    ["updateClock", { factionId: "the-hive", clockId: "the-hive-1", patch: { visible: true, name: "GEHEIM-hive" } }],
    ["setWar", { a: "the-crows", b: "the-hive" }],
    ["addEntry", { changes: [{ faction: "the-crows", delta: -1 }, { faction: "the-hive", delta: -2 }], playerText: "Gerücht", gmNote: "GEHEIM-note" }],
    ["addEntry", { factionIds: ["the-crows"], playerText: "GEHEIM-privat", playerVisible: false }],
    ["addEntry", { factionIds: ["the-crows"], gmNote: "GEHEIM-ohne-Text" }],
    ["addEntry", { changes: [{ faction: "the-hive", delta: 1 }], playerText: "GEHEIM-hive" }]
  );
  s.draft = { x: "GEHEIM-draft" }; s.undo = { x: "GEHEIM-undo" };
  const v = playerView(s), text = JSON.stringify(v);
  assert.deepEqual(v.factions.map((f) => f.id), ["the-crows"]);
  for (const secret of ["GEHEIM", "hive", "Hive", "draft", "undo", "gmNote", "lastActiveRound", "gondoliers"]) assert.ok(!text.includes(secret), secret);
  assert.deepEqual(v.factions[0].clocks.map((c) => c.name), ["Unruhe"]);
  assert.equal(v.log.length, 1);
  assert.equal(effective(v.factions[0]).war, false, "a war with a hidden faction must not show");
});

test("revealing a faction reveals its status and earlier entries", () => {
  let s = seeded(["addEntry", { changes: [{ faction: "the-hive", delta: -2 }], playerText: "Rauch" }]);
  assert.equal(playerView(s).log.length, 0);
  s = run(s, ["updateFaction", { id: "the-hive", patch: { visible: true } }]);
  const v = playerView(s);
  assert.equal(v.factions[0].status, -2);
  assert.equal(v.log[0].playerText, "Rauch");
});

test("Tier and hold can be withheld, the status can't", () => {
  const [f] = playerView(seeded(["updateFaction", { id: "the-crows", patch: { visible: true } }]), { showTier: false }).factions;
  assert.ok(!("tier" in f) && !("hold" in f) && f.status === 0);
});

test("names of hidden factions in the rumour are found", () => {
  const s = seeded(["updateFaction", { id: "the-crows", patch: { visible: true } }]);
  assert.deepEqual(leakedNames(s, ["the-crows", "the-hive"], "Crows und hive streiten"), ["The Hive"]);
});

test("migration refuses newer data and repairs old data", () => {
  assert.throws(() => migrate({ schema: 99, factions: [] }));
  assert.equal(migrate({}).factions.length, 0);
  assert.equal(migrate({ factions: [{ name: "X", status: 7 }] }).factions[0].status, 3);
});
