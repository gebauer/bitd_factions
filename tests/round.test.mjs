import test from "node:test";
import assert from "node:assert/strict";
import { applyOp, changedSinceRound, playerView, roundSummary } from "../scripts/model.mjs";
import { FULL, cardLine, fullClocks, normalizeDraft, plannedValue, suggestFactions } from "../scripts/round.mjs";
import { idleRounds } from "../scripts/rules.mjs";
import { env, fac, run, seeded } from "./helpers.mjs";

const d = (action, args = {}) => ["draft", { action, ...args }];
const lost = { id: "the-lost", clockId: "the-lost-1" };
const base = () => seeded(["updateFaction", { id: "the-crows", patch: { visible: true } }], ["updateFaction", { id: "the-lost", patch: { visible: true } }]);
const planned = () => run(base(), d("start"), d("pick", { id: "the-crows" }), d("pick", { id: "the-lost" }), d("pick", { id: "the-hive" }),
  d("maneuver", { id: "the-crows", value: "enemy" }), d("roll", { ...lost, pool: 2, dice: [6, 6] }),
  d("reset", lost), d("set", { id: "the-crows", field: "delta", value: -1 }), d("set", { id: "the-crows", field: "rumour", value: "Unruhe" }), d("set", { id: "the-crows", field: "from", value: "Nyryx" }),
  d("set", { id: "the-hive", field: "gmNote", value: "GEHEIM" }), d("other", { id: "gondoliers" }), d("set", { id: "gondoliers", field: "hold", value: "weak" }),
  d("war", { id: "the-crows", b: "the-hive", on: true }));

test("nothing but the draft changes before the round is finished", () => {
  const a = base(), b = planned();
  assert.deepEqual({ ...b, draft: null }, a);
  assert.deepEqual(playerView(b), playerView(a));
});

test("finishing applies everything at once", () => {
  const s = run(planned(), ["finishRound"]);
  assert.equal(s.round, 1);
  assert.equal(s.draft, null);
  for (const f of s.factions) assert.equal(idleRounds(s.round, f), ["the-crows", "the-lost", "the-hive"].includes(f.id) ? 0 : 1, f.id);
  const c = fac(s, "the-lost").clocks[0];
  assert.deepEqual([c.value, c.timesFilled], [0, 1]);
  assert.equal(fac(s, "the-crows").status, -1);
  assert.equal(fac(s, "gondoliers").hold, "weak");
  assert.deepEqual(fac(s, "the-hive").atWarWith, ["the-crows"]);
  const e = s.log.find((x) => x.factionIds[0] === "the-crows");
  assert.equal(e.playerText, "Unruhe\n– Nyryx");
  assert.equal(e.source, "round");
  assert.ok(!JSON.stringify(playerView(s)).match(/GEHEIM|Hive|hive|Manöver/));
});

test("undo restores the state and the draft, and notices later changes", () => {
  const before = planned();
  const s = run(before, ["finishRound"]);
  assert.equal(changedSinceRound(s), false);
  assert.equal(changedSinceRound(run(s, ["setUndoJournal", { uuid: "x" }])), false);
  assert.equal(changedSinceRound(run(s, ["tickClock", { factionId: "the-crows", clockId: "the-crows-1", delta: 1 }])), true);
  assert.deepEqual(run(s, ["undoRound"]), before);
  assert.throws(() => run(before, ["undoRound"]));
});

test("summary separates what players see", () => {
  const { players, gmOnly } = roundSummary(planned(), env);
  assert.ok(players.includes("The Crows: Status 0 → −1"));
  assert.ok(!players.join().match(/Hive|GEHEIM|Gondoliers/));
  assert.ok(gmOnly.some((x) => x.includes("GEHEIM")) && gmOnly.some((x) => x.includes("Gondoliers")));
  assert.ok(!gmOnly.includes("The Crows: Status 0 → −1"));
});

test("revealing during the round happens only at the end", () => {
  const s = run(planned(), d("set", { id: "the-hive", field: "reveal", value: true }));
  assert.equal(fac(s, "the-hive").visible, false);
  assert.ok(roundSummary(s, env).players.some((x) => x.startsWith("The Hive wird aufgedeckt")));
  assert.equal(fac(run(s, ["finishRound"]), "the-hive").visible, true);
});

test("ticks can be changed, rolls removed, and bad input is refused", () => {
  let s = run(base(), d("start"), d("pick", { id: "the-lost" }), d("roll", { ...lost, pool: 0, dice: [6, 6] }));
  const r = s.draft.parts["the-lost"].rolls[0];
  assert.equal(r.ticks, 3);
  s = run(s, d("ticks", { id: "the-lost", rollId: r.id, value: 1 }));
  assert.equal(fac(run(s, ["finishRound"]), "the-lost").clocks[0].value, 1);
  assert.equal(run(s, d("unroll", { id: "the-lost", rollId: r.id })).draft.parts["the-lost"].rolls.length, 0);
  assert.throws(() => run(s, d("roll", { ...lost, pool: 2, dice: [1] })));
  assert.throws(() => run(base(), d("start"), ["finishRound"]));
  assert.throws(() => applyOp(base(), "finishRound", {}, env));
});

test("a draft survives broken or outdated content", () => {
  const s = { ...base(), draft: { picks: ["weg", "the-crows"], parts: { "the-crows": { rolls: [{ clockId: "weg" }], hold: 7 } }, wars: [{ a: "weg", b: "the-crows" }], step: 99 } };
  assert.equal(run(s, ["finishRound"]).round, 1);
});

test("suggestions name their reasons", () => {
  const s = seeded(["addEntry", { changes: [{ faction: "bluecoats", delta: -2 }] }], ["tickClock", { factionId: "the-crows", clockId: "the-crows-1", delta: 5 }]);
  s.round = 3; fac(s, "bluecoats").lastActiveRound = 3; fac(s, "the-crows").lastActiveRound = 3;
  const by = Object.fromEntries(suggestFactions(s).map((x) => [x.id, x.reasons.join("|")]));
  assert.match(by.bluecoats, /Status −2/);
  assert.match(by["the-crows"], /fast voll \(5\/6\)/);
  assert.match(by.cabbies, /seit 3 Runden untätig/);
});

test("compendium items are linked by name without overwriting anything", () => {
  const s = seeded(["updateFaction", { id: "the-hive", patch: { img: "eigen.png" } }], ["linkItems", { items: [
    { name: "Path of Echoes", uuid: "U1", img: "a.png" }, { name: "the hive", uuid: "U2", img: "b.png" }, { name: "Citizenry", uuid: "U3", img: "c.png" }] }]);
  assert.deepEqual([fac(s, "the-path-of-echoes").itemUuid, fac(s, "the-path-of-echoes").img], ["U1", "a.png"]);
  assert.deepEqual([fac(s, "the-hive").itemUuid, fac(s, "the-hive").img], ["U2", "eigen.png"]);
  assert.ok(!JSON.stringify(playerView(run(s, ["updateFaction", { id: "the-hive", patch: { visible: true } }]))).includes("U2"));
});

test("clocks move by hand, with or without a roll, and stay within their size", () => {
  const val = (s) => plannedValue(s.draft.parts["the-lost"], fac(s, "the-lost").clocks[0]);
  const by = (delta) => d("nudge", { ...lost, delta });
  let s = run(base(), d("start"), d("pick", { id: "the-lost" }), by(1), by(1));
  assert.equal(val(s), 2);
  s = run(s, d("roll", { ...lost, pool: 1, dice: [6] }));
  assert.equal(val(s), 4);
  s = run(s, by(-1));
  assert.equal(val(s), 4 - 1);
  s = run(s, d("unroll", { id: "the-lost", rollId: s.draft.parts["the-lost"].rolls[0].id }), by(-1), by(-1), by(-1), by(1));
  assert.equal(val(s), 1);
  assert.equal(fac(s, "the-lost").clocks[0].value, 0);
  assert.equal(fac(run(s, ["finishRound"]), "the-lost").clocks[0].value, 1);
});

test("a secret rumour never reaches the players", () => {
  const s = run(planned(), d("set", { id: "the-crows", field: "secret", value: true }));
  assert.ok(!roundSummary(s, env).players.join().includes("Unruhe"));
  assert.ok(roundSummary(s, env).gmOnly.join().includes("Bleibt geheim: Unruhe"));
  const after = run(s, ["finishRound"]);
  assert.ok(!JSON.stringify(playerView(after)).includes("Unruhe"));
  assert.equal(after.log.filter((e) => e.factionIds.includes("the-crows")).length, 1);
});

test("one card is open at a time; done opens the next; a third manoeuvre is refused", () => {
  let s = run(planned(), d("close"), d("step", { value: 1 }));
  assert.equal(s.draft.open, "the-crows");
  s = run(s, d("done", { id: "the-crows" }));
  assert.equal(s.draft.open, "the-lost");
  s = run(s, d("open", { id: "the-crows" }), d("done", { id: "the-crows" }), d("done", { id: "the-lost" }), d("done", { id: "the-hive" }), d("done", { id: "gondoliers" }));
  assert.equal(s.draft.open, null);
  s = run(s, d("maneuver", { id: "the-crows", value: "info" }));
  assert.throws(() => run(s, d("maneuver", { id: "the-crows", value: "goal" })), /Höchstens zwei/);
});

test("the closed card sums up the plan in one line", () => {
  const s = run(base(), d("start"), d("pick", { id: "the-lost" }), d("maneuver", { id: "the-lost", value: "info" }), d("nudge", { ...lost, delta: 2 }),
    d("set", { id: "the-lost", field: "rumour", value: "Es brodelt" }), d("set", { id: "the-lost", field: "from", value: "Tesslyn" }));
  assert.equal(cardLine(s, s.draft, "the-lost"), `Informationen sammeln · ${fac(s, "the-lost").clocks[0].name} 0 → 2 · Gerücht: Tesslyn`);
});

test("full clocks are marked, also when they are reset", () => {
  const s = planned();
  assert.deepEqual(fullClocks(s, s.draft).map((c) => [c.factionId, c.resetOn]), [["the-lost", true]]);
  assert.ok(roundSummary(s, env).gmOnly.some((x) => x.includes("zurückgesetzt") && x.endsWith(FULL)));
  assert.ok(roundSummary(run(s, d("reset", lost)), env).gmOnly.some((x) => x.includes("0 → 4/4") && x.endsWith(FULL)));
});

test("a draft from the six-step version continues on the cards", () => {
  const s = planned();
  for (const [old, now] of [[0, 0], [1, 1], [4, 1], [5, 2]]) {
    const { open, ...rest } = s.draft;
    const parts = Object.fromEntries(Object.entries(rest.parts).map(([k, { adjust, secret, done, ...p }]) => [k, p]));
    const n = normalizeDraft({ ...s, draft: { ...rest, parts, step: old } });
    assert.deepEqual([n.step, n.parts["the-crows"].rumour, n.parts["the-lost"].rolls.length], [now, "Unruhe", 1]);
  }
});

test("a clock planned on the card is created when the round is finished", () => {
  const add = (value) => d("newClock", { id: "the-crows", value });
  let s = run(base(), d("start"), d("pick", { id: "the-crows" }), add({ name: "Geheimplan", size: 6 }), add({ name: "Offener Plan", size: 4, visible: true }));
  const [a, b] = s.draft.parts["the-crows"].newClocks, n = fac(base(), "the-crows").clocks.length;
  s = run(s, d("nudge", { id: "the-crows", clockId: a.id, delta: 2 }), d("roll", { id: "the-crows", clockId: b.id, pool: 1, dice: [6] }));
  assert.equal(fac(s, "the-crows").clocks.length, n);
  assert.equal(cardLine(s, s.draft, "the-crows"), "Neue Uhr: Geheimplan 0 → 2 · Neue Uhr: Offener Plan 0 → 3");
  const { players, gmOnly } = roundSummary(s, env);
  assert.deepEqual(players, ["The Crows: Neue Uhr „Offener Plan“ 3/4"]);
  assert.deepEqual(gmOnly, ["The Crows: Neue Uhr „Geheimplan“ 2/6"]);
  const after = run(s, ["finishRound"]);
  assert.deepEqual(fac(after, "the-crows").clocks.slice(n).map((c) => [c.id, c.name, c.value, c.visible]), [[a.id, "Geheimplan", 2, false], [b.id, "Offener Plan", 3, true]]);
  assert.ok(!JSON.stringify(playerView(after)).includes("Geheimplan"));
  assert.deepEqual(run(after, ["undoRound"]), s);
  const dropped = run(s, d("dropClock", { id: "the-crows", clockId: a.id })).draft.parts["the-crows"];
  assert.deepEqual([dropped.newClocks.length, dropped.adjust], [1, {}]);
  assert.throws(() => run(s, add({ name: " " })), /Namen/);
});
