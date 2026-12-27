/* ------------------------------------------------------------------
 * Rules (core rulebook v8.2) as plain functions, no Foundry access.
 * ------------------------------------------------------------------ */

export const STATUS_MIN = -3;
export const STATUS_MAX = 3;
export const TIER_MAX = 6;

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export const clampStatus = (n) => clamp(Math.trunc(Number(n) || 0), STATUS_MIN, STATUS_MAX);
export const clampTier = (n) => clamp(Math.trunc(Number(n) || 0), 0, TIER_MAX);

/** How many dice to roll. A pool of 0 or less rolls two and keeps the lowest. */
export const diceToRoll = (pool) => (pool > 0 ? pool : 2);

/** Fortune roll: { value, crit, zero, ticks }. */
export function evaluateRoll(pool, dice) {
  if (!Array.isArray(dice) || dice.length !== diceToRoll(pool)) throw new Error("Falsche Anzahl Würfel.");
  if (!dice.every((d) => Number.isInteger(d) && d >= 1 && d <= 6)) throw new Error("Ungültiger Würfelwert.");
  const zero = pool <= 0;
  const value = zero ? Math.min(...dice) : Math.max(...dice);
  const crit = !zero && dice.filter((d) => d === 6).length >= 2;
  return { value, crit, zero, ticks: suggestedTicks(value, crit) };
}

export function suggestedTicks(value, crit = false) {
  if (crit) return 5;
  if (value === 6) return 3;
  return value >= 4 ? 2 : 1;
}

/** Strong becomes weak; weak loses one Tier and stays weak. Tier never drops below 0. */
export function reduceHold({ tier, hold }) {
  if (hold === "strong") return { tier, hold: "weak" };
  return { tier: Math.max(0, tier - 1), hold: "weak" };
}

/** At war with the crew (status -3) or with any other faction. */
export const isAtWar = (f) => f.status === STATUS_MIN || (f.atWarWith?.length ?? 0) > 0;

/** Effective Tier and hold. Calculated, never stored (ADR-0015). */
export function effective(f) {
  const base = { tier: f.tier, hold: f.hold };
  return isAtWar(f) ? { ...reduceHold(base), war: true } : { ...base, war: false };
}

export const idleRounds = (round, f) => Math.max(0, round - (f.lastActiveRound ?? 0));

/** Add ticks, staying within 0..size. */
export const tickValue = (clock, delta) => clamp(clock.value + Math.trunc(Number(delta) || 0), 0, clock.size);
