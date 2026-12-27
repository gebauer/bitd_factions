import { applyOp, seededState } from "../scripts/model.mjs";
let n = 0;
export const env = { id: () => `test-${++n}`, now: () => 1000 + ++n };
/** Run several ops in a row on a state. */
export const run = (state, ...ops) => ops.reduce((s, [op, args]) => applyOp(s, op, args, env).state, state);
export const seeded = (...ops) => run(seededState(), ...ops);
export const fac = (s, id) => s.factions.find((f) => f.id === id);
