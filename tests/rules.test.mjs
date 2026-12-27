import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../scripts/rules.mjs";

test("fortune roll: ticks for each result", () => {
  for (const [d, t] of [[1, 1], [2, 1], [3, 1], [4, 2], [5, 2], [6, 3]]) assert.equal(R.evaluateRoll(1, [d]).ticks, t);
  assert.deepEqual(R.evaluateRoll(3, [2, 6, 6]), { value: 6, crit: true, zero: false, ticks: 5 });
  assert.equal(R.evaluateRoll(3, [2, 6, 4]).ticks, 3);
});

test("Tier 0 rolls two dice, keeps the lowest and is never a critical", () => {
  assert.equal(R.diceToRoll(0), 2);
  assert.equal(R.diceToRoll(-2), 2);
  assert.deepEqual(R.evaluateRoll(0, [6, 6]), { value: 6, crit: false, zero: true, ticks: 3 });
  assert.equal(R.evaluateRoll(0, [6, 2]).ticks, 1);
});

test("wrong dice are rejected", () => {
  assert.throws(() => R.evaluateRoll(2, [3]));
  assert.throws(() => R.evaluateRoll(1, [7]));
});

test("reducing hold", () => {
  assert.deepEqual(R.reduceHold({ tier: 2, hold: "strong" }), { tier: 2, hold: "weak" });
  assert.deepEqual(R.reduceHold({ tier: 2, hold: "weak" }), { tier: 1, hold: "weak" });
  assert.deepEqual(R.reduceHold({ tier: 0, hold: "weak" }), { tier: 0, hold: "weak" });
});

test("war lowers hold once and leaves base values alone", () => {
  const f = Object.freeze({ tier: 2, hold: "weak", status: -3, atWarWith: ["a", "b"] });
  assert.deepEqual(R.effective(f), { tier: 1, hold: "weak", war: true });
  assert.deepEqual(R.effective({ ...f, hold: "strong", status: 0 }), { tier: 2, hold: "weak", war: true });
  assert.deepEqual(R.effective({ ...f, status: -2, atWarWith: [] }), { tier: 2, hold: "weak", war: false });
});

test("status limits, idle rounds and ticks", () => {
  assert.equal(R.clampStatus(-9), -3);
  assert.equal(R.clampStatus(9), 3);
  assert.equal(R.idleRounds(5, { lastActiveRound: 2 }), 3);
  assert.equal(R.tickValue({ value: 7, size: 8 }, 5), 8);
  assert.equal(R.tickValue({ value: 0, size: 8 }, -1), 0);
});
