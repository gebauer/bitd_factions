/* ------------------------------------------------------------------
 * The private faction round. Plain functions, no Foundry access.
 * Until finishRound() everything lives in state.draft only.
 * ------------------------------------------------------------------ */
import { CLOCK_SIZES, holdLabel, signed, statusLabel, tierLabel } from "./data.mjs";
import { clampStatus, clampTier, diceToRoll, effective, evaluateRoll, idleRounds, tickValue } from "./rules.mjs";

export const STEPS = [{ id: "pick", label: "Auswahl" }, { id: "play", label: "Fraktionen" }, { id: "finish", label: "Zusammenfassung" }];

export const MAX_MANEUVERS = 2;
export const MANEUVERS = [
  { id: "claim", short: "Claim oder Hold", label: "Claim an sich reißen oder Hold stärken" },
  { id: "enemy", short: "Feind schwächen", label: "Feind angreifbar machen oder dessen Hold schwächen" },
  { id: "info", short: "Informationen sammeln", label: "Informationen sammeln (über die SC oder anderes)" },
  { id: "goal", short: "Kurzfristiges Ziel", label: "Kurzfristiges Ziel erreichen" },
  { id: "asset", short: "Etwas beschaffen", label: "Etwas Wertvolles beschaffen" },
  { id: "favour", short: "Gefallen einfordern", label: "Gefallen einfordern" },
  { id: "pressure", short: "Druck oder Drohungen", label: "Politischer Druck oder Drohungen" }
];

const str = (v, max = 20000) => String(v ?? "").slice(0, max);
const list = (v) => (Array.isArray(v) ? v : []);
const intOr = (v, d) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? d : Math.trunc(Number(v)));
const clampTo = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

const emptyPart = () => ({
  maneuvers: [], maneuverText: "", newClocks: [], rolls: [], adjust: {}, resets: [], tier: null, hold: null, delta: 0, reveal: false,
  rumour: "", from: "", secret: false, gmNote: "", done: false
});

/** A clock planned in the round. It is created when the round is finished and starts secret (ADR-0008). */
const plannedClock = (c) => ({
  id: str(c.id, 64), name: str(c.name, 200).trim(), playerName: "", size: CLOCK_SIZES.includes(Number(c.size)) ? Number(c.size) : 8,
  value: 0, visible: c.visible === true, active: true, repeating: false, timesFilled: 0
});

/** The clocks a faction can work on in this round: its active ones and the newly planned ones. */
export const roundClocks = (faction, part) => [...faction.clocks.filter((c) => c.active), ...part.newClocks];

/** Repair a draft: drops factions and clocks that no longer exist. null if there is none. */
export function normalizeDraft(state) {
  const d = state.draft;
  if (!d || typeof d !== "object") return null;
  const byId = new Map(state.factions.filter((f) => !f.archived).map((f) => [f.id, f]));
  const known = (ids) => [...new Set(list(ids))].filter((id) => byId.has(id));
  const picks = known(d.picks), others = known(d.others).filter((id) => !picks.includes(id));
  const parts = {};
  for (const id of [...picks, ...others]) {
    const p = { ...emptyPart(), ...(d.parts?.[id] ?? {}) };
    const newClocks = list(p.newClocks).filter((c) => c?.id && str(c.name).trim()).map(plannedClock);
    const clocks = new Set(roundClocks(byId.get(id), { newClocks }).map((c) => c.id));
    parts[id] = {
      maneuvers: list(p.maneuvers).filter((m) => MANEUVERS.some((x) => x.id === m)),
      maneuverText: str(p.maneuverText), newClocks,
      rolls: list(p.rolls).filter((r) => clocks.has(r?.clockId)).map((r) => ({ id: str(r.id, 64), clockId: r.clockId, pool: intOr(r.pool, 0), dice: list(r.dice).map(Number), ticks: clampTo(intOr(r.ticks, 0), 0, 12) })),
      adjust: Object.fromEntries(Object.entries(p.adjust ?? {}).filter(([c]) => clocks.has(c)).map(([c, n]) => [c, clampTo(intOr(n, 0), -12, 12)]).filter(([, n]) => n)),
      resets: list(p.resets).filter((c) => clocks.has(c)),
      tier: p.tier === null ? null : clampTier(p.tier), hold: ["strong", "weak"].includes(p.hold) ? p.hold : null,
      delta: clampTo(intOr(p.delta, 0), -6, 6), reveal: p.reveal === true,
      rumour: str(p.rumour), from: str(p.from, 200), secret: p.secret === true, gmNote: str(p.gmNote), done: p.done === true
    };
  }
  const wars = list(d.wars).filter((w) => w && w.a !== w.b && byId.has(w.a) && byId.has(w.b)).map((w) => ({ a: w.a, b: w.b, on: w.on !== false }));
  // Drafts from before the cards (ADR-0031) had six steps and no "open".
  const step = "open" in d ? intOr(d.step, 0) : [0, 1, 1, 1, 1, 2][intOr(d.step, 0)] ?? 0;
  return { step: clampTo(step, 0, STEPS.length - 1), open: parts[d.open] ? d.open : null, date: str(d.date, 200), picks, others, parts, wars };
}

const EDITABLE = ["maneuverText", "tier", "hold", "delta", "reveal", "rumour", "from", "secret", "gmNote"];

/** Open the first card that isn't done; none if all are. */
const openNext = (d) => { d.open = [...d.picks, ...d.others].find((id) => !d.parts[id].done) ?? null; };

/** One change to the draft. Works on the given (already copied) state. */
export function changeDraft(state, { action, id, value, field, clockId, rollId, pool, dice, delta, b, on } = {}, env) {
  if (action === "start") {
    if (!state.draft) state.draft = { step: 0, open: null, date: "", picks: [], others: [], parts: {}, wars: [] };
    return;
  }
  if (action === "discard") { state.draft = null; return; }
  const d = normalizeDraft(state);
  if (!d) throw new Error("Es läuft keine Fraktionsrunde.");
  state.draft = d;
  if (action === "step") { d.step = clampTo(intOr(value, 0), 0, STEPS.length - 1); if (d.step === 1 && !d.open) openNext(d); return; }
  if (action === "close") { d.open = null; return; }
  if (action === "date") { d.date = str(value, 200); return; }

  const faction = state.factions.find((f) => f.id === id && !f.archived);
  if (!faction) throw new Error("Fraktion nicht gefunden.");
  if (action === "pick") {
    if (d.picks.includes(id)) { d.picks = d.picks.filter((x) => x !== id); delete d.parts[id]; if (d.open === id) d.open = null; }
    else { d.others = d.others.filter((x) => x !== id); d.picks.push(id); d.parts[id] ??= emptyPart(); }
    return;
  }
  if (action === "other") {
    if (on === false) { d.others = d.others.filter((x) => x !== id); delete d.parts[id]; if (d.open === id) d.open = null; }
    else if (!d.parts[id]) { d.others.push(id); d.parts[id] = emptyPart(); d.open = id; }
    return;
  }
  if (action === "war") {
    if (id === b || !state.factions.some((f) => f.id === b && !f.archived)) throw new Error("Ungültiger Kriegsgegner.");
    const same = (w) => (w.a === id && w.b === b) || (w.a === b && w.b === id);
    d.wars = d.wars.filter((w) => !same(w));
    if (faction.atWarWith.includes(b) !== on) d.wars.push({ a: id, b, on });   // only real changes
    return;
  }
  const part = d.parts[id];
  if (!part) throw new Error("Die Fraktion ist nicht Teil dieser Runde.");
  const toggle = (arr, x) => (arr.includes(x) ? arr.filter((y) => y !== x) : [...arr, x]);
  switch (action) {
    case "open": d.open = id; return;
    case "done": part.done = true; openNext(d); return;
    case "maneuver":
      if (!MANEUVERS.some((m) => m.id === value)) throw new Error("Unbekanntes Manöver.");
      if (!part.maneuvers.includes(value) && part.maneuvers.length >= MAX_MANEUVERS) throw new Error("Höchstens zwei Manöver je Fraktion.");
      part.maneuvers = toggle(part.maneuvers, value); return;
    case "newClock":
      if (!str(value?.name).trim()) throw new Error("Eine Uhr braucht einen Namen.");
      part.newClocks.push(plannedClock({ ...value, id: env.id() })); return;
    case "dropClock":
      part.newClocks = part.newClocks.filter((c) => c.id !== clockId); state.draft = normalizeDraft(state); return;   // also drops its rolls
    case "nudge": {   // by hand, on top of any rolls
      const c = roundClocks(faction, part).find((x) => x.id === clockId);
      if (!c) throw new Error("Uhr nicht gefunden.");
      const target = tickValue({ value: plannedValue(part, c), size: c.size }, delta);
      part.adjust[clockId] = target - rolledValue(part, c); return;
    }
    case "roll": {
      if (!roundClocks(faction, part).some((c) => c.id === clockId)) throw new Error("Uhr nicht gefunden.");
      part.rolls.push({ id: env.id(), clockId, pool, dice, ticks: evaluateRoll(pool, dice).ticks }); return;
    }
    case "ticks": {
      const r = part.rolls.find((x) => x.id === rollId);
      if (r) r.ticks = clampTo(intOr(value, 0), 0, 12);
      return;
    }
    case "unroll": part.rolls = part.rolls.filter((r) => r.id !== rollId); return;
    case "reset": part.resets = toggle(part.resets, clockId); return;
    case "set":
      if (!EDITABLE.includes(field)) throw new Error("Unbekanntes Feld.");
      part[field] = value; state.draft = normalizeDraft(state); return;
    default: throw new Error(`Unbekannte Aktion: ${action}`);
  }
}

const rolledValue = (part, clock) => part.rolls.filter((r) => r.clockId === clock.id).reduce((v, r) => tickValue({ value: v, size: clock.size }, r.ticks), clock.value);

/** Clock value after the planned rolls and the changes by hand, before any reset. */
export const plannedValue = (part, clock) => tickValue({ value: rolledValue(part, clock), size: clock.size }, part.adjust[clock.id] ?? 0);

const shorten = (text, max = 40) => { const t = text.trim().replace(/\s+/g, " "); return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t; };

/** What is planned for a faction, in one line for its closed card. Empty if nothing is. */
export function cardLine(state, d, id) {
  const f = state.factions.find((x) => x.id === id), p = d.parts[id], out = p.maneuvers.map((m) => MANEUVERS.find((x) => x.id === m).short);
  if (!out.length && p.maneuverText.trim()) out.push(shorten(p.maneuverText));
  for (const c of roundClocks(f, p)) {
    const now = plannedValue(p, c), fresh = p.newClocks.includes(c);
    if (fresh && now === c.value) out.push(`Neue Uhr: ${c.name}`);
    if (now !== c.value) out.push(`${fresh ? "Neue Uhr: " : ""}${c.name} ${c.value} → ${now}${now >= c.size ? " (voll)" : ""}`);
  }
  if ((p.tier ?? f.tier) !== f.tier || (p.hold ?? f.hold) !== f.hold) out.push(`${tierLabel(p.tier ?? f.tier)} ${holdLabel(p.hold ?? f.hold)}`);
  if (p.delta) out.push(`Status ${signed(p.delta)}`);
  for (const w of d.wars) if (w.a === id || w.b === id) out.push(`Krieg mit ${state.factions.find((x) => x.id === (w.a === id ? w.b : w.a)).name}${w.on ? "" : " beendet"}`);
  if (p.reveal) out.push("wird aufgedeckt");
  if (p.rumour.trim()) out.push(`${p.secret ? "Geheim" : "Gerücht"}: ${shorten(p.from) || shorten(p.rumour)}`);
  if (p.gmNote.trim()) out.push("Notiz");
  return out.join(" · ");
}

/** Clocks that are full after the round, before any reset. */
export const fullClocks = (state, d) => [...d.picks, ...d.others].flatMap((id) => {
  const f = state.factions.find((x) => x.id === id), p = d.parts[id];
  return roundClocks(f, p).filter((c) => plannedValue(p, c) >= c.size)
    .map((c) => ({ factionId: id, faction: f.name, id: c.id, name: c.name, size: c.size, repeating: c.repeating, resetOn: p.resets.includes(c.id) }));
});

/** Who should act? Highest score first, each with its reasons. */
export function suggestFactions(state) {
  return state.factions.filter((f) => !f.archived).map((f) => {
    const reasons = [];
    let score = 0;
    const add = (n, text) => { score += n; reasons.push(text); };
    if (f.favorite) add(2, "★ Favorit");
    if (f.status <= -2) add(3 - (f.status + 2), `Status ${signed(f.status)} (${statusLabel(f.status)})`);
    const active = f.clocks.filter((c) => c.active);
    const close = active.filter((c) => c.value > 0 && c.size - c.value <= 2);
    for (const c of close) add(3, `Uhr „${c.name}“ ${c.value >= c.size ? "voll" : "fast voll"} (${c.value}/${c.size})`);
    if (active.length > close.length) add(1, active.length === 1 ? "1 aktive Uhr" : `${active.length} aktive Uhren`);
    if (f.atWarWith.length) add(1, "im Krieg");
    const idle = idleRounds(state.round, f);
    if (idle >= 2) add(Math.min(idle, 5) - 1, `seit ${idle} Runden untätig`);
    return { id: f.id, score, reasons };
  }).sort((a, b) => b.score - a.score);
}

const manoeuvreText = (p) => [...p.maneuvers.map((m) => MANEUVERS.find((x) => x.id === m).label), p.maneuverText.trim()].filter(Boolean).join("; ");

/** Apply the draft to a (copied) state in one go. ops: the normal change functions of the model. */
export function finishRound(state, ops, env, fingerprint) {
  const d = normalizeDraft(state);
  if (!d) throw new Error("Es läuft keine Fraktionsrunde.");
  if (!d.picks.length) throw new Error("Es ist keine Fraktion gewählt.");
  const snapshot = structuredClone({ round: state.round, factions: state.factions, log: state.log, draft: d });
  const get = (id) => state.factions.find((f) => f.id === id);
  const notes = new Map();
  const note = (id, text) => notes.set(id, [...(notes.get(id) ?? []), text]);

  state.round += 1;
  for (const id of [...d.picks, ...d.others]) {
    const f = get(id), p = d.parts[id];
    const m = manoeuvreText(p);
    if (m) note(id, `Manöver: ${m}`);
    for (const c of p.newClocks) { f.clocks.push({ ...c }); note(id, `Neue Uhr „${c.name}“ (${c.size} Segmente)`); }
    for (const c of f.clocks) {
      const before = c.value;
      c.value = plannedValue(p, c);
      if (c.value !== before) note(id, `Uhr „${c.name}“ ${before} → ${c.value}/${c.size}${c.value >= c.size ? " (voll)" : ""}`);
      if (p.resets.includes(c.id) && c.repeating && c.value >= c.size) { ops.resetClock(state, { factionId: id, clockId: c.id }); note(id, `Uhr „${c.name}“ zurückgesetzt`); }
    }
    const old = `${tierLabel(f.tier)} ${holdLabel(f.hold)}`;
    if (p.tier !== null) f.tier = p.tier;
    if (p.hold !== null) f.hold = p.hold;
    const now = `${tierLabel(f.tier)} ${holdLabel(f.hold)}`;
    if (old !== now) note(id, `Tier/Hold: ${old} → ${now}`);
    if (p.reveal) f.visible = true;
  }
  for (const w of d.wars) {
    ops.setWar(state, w);
    note(w.a, `Krieg mit ${get(w.b).name} ${w.on ? "begonnen" : "beendet"}`);
    note(w.b, `Krieg mit ${get(w.a).name} ${w.on ? "begonnen" : "beendet"}`);
  }
  for (const id of d.picks) get(id).lastActiveRound = state.round;
  for (const id of new Set([...d.picks, ...d.others, ...notes.keys()])) {
    const p = d.parts[id] ?? emptyPart();
    const told = p.rumour.trim() && p.from.trim() ? `${p.rumour.trim()}\n– ${p.from.trim()}` : p.rumour.trim();
    if (told && p.secret) note(id, `Bleibt geheim: ${told}`);
    ops.addEntry(state, {
      changes: p.delta ? [{ faction: id, delta: p.delta }] : [], factionIds: [id], date: d.date, source: "round",
      playerText: p.secret ? "" : told,
      gmNote: [...(notes.get(id) ?? []), p.gmNote.trim()].filter(Boolean).join("\n")
    }, env);
  }
  state.draft = null;
  state.undo = { snapshot, after: fingerprint(state), journalUuid: null };
  return state.round;
}

/** Restore everything from before the last finished round, including its draft. */
export function undoRound(state) {
  const s = state.undo?.snapshot;
  if (!s) throw new Error("Es gibt keine Runde, die sich rückgängig machen lässt.");
  Object.assign(state, structuredClone(s), { undo: null });
}

/** Lines finishRound() writes into the note by itself. */
const AUTO_NOTE = /^(Neue Uhr „.*“ \(\d+ Segmente\)|Uhr „.*“ (\d+ → \d+\/\d+( \(voll\))?|zurückgesetzt)|Tier\/Hold: .* → .*|Krieg mit .* (begonnen|beendet))$/;

/** Ending of a summary line about a full clock. The window and the journal highlight these lines. */
export const FULL = " – VOLL";

/** Differences between two views of the same kind, as sentences. Used for the summary. */
export function describeChanges(before, after) {
  const out = [], old = new Map(before.factions.map((f) => [f.id, f])), oldLog = new Set(before.log.map((e) => e.id));
  const strength = (f) => {
    if (f.tier === undefined) return "";
    const e = effective(f);
    return `${tierLabel(f.tier)} ${holdLabel(f.hold)}${e.war ? ` (Krieg: ${tierLabel(e.tier)} ${holdLabel(e.hold)})` : ""}`;
  };
  const names = new Map(after.factions.map((f) => [f.id, f.name]));
  for (const f of after.factions) {
    const o = old.get(f.id);
    if (!o || (after.gm && f.visible && !o.visible)) out.push(`${f.name} wird aufgedeckt (Status ${signed(f.status)})`);
    if (!o) continue;
    if (o.status !== f.status) out.push(`${f.name}: Status ${signed(o.status)} → ${signed(f.status)}`);
    if (strength(o) !== strength(f)) out.push(`${f.name}: Tier/Hold ${strength(o)} → ${strength(f)}`);
    for (const id of f.atWarWith) if (!o.atWarWith.includes(id) && f.id < id) out.push(`${f.name} und ${names.get(id)} sind im Krieg`);
    for (const id of o.atWarWith) if (!f.atWarWith.includes(id) && f.id < id) out.push(`${f.name} und ${names.get(id)} beenden ihren Krieg`);
    for (const c of f.clocks) {
      const x = o.clocks.find((y) => y.id === c.id);
      if (!x) out.push(`${f.name}: Neue Uhr „${c.name}“ ${c.value}/${c.size}${c.value >= c.size ? FULL : ""}`);
      else if (x.timesFilled !== c.timesFilled) out.push(`${f.name}: Uhr „${c.name}“ ${x.value} → ${c.size}/${c.size}, zurückgesetzt${FULL}`);
      else if (x.value !== c.value) out.push(`${f.name}: Uhr „${c.name}“ ${x.value} → ${c.value}/${c.size}${c.value >= c.size ? FULL : ""}`);
    }
  }
  for (const e of after.log) if (!oldLog.has(e.id)) {
    const who = e.factionIds.map((id) => names.get(id)).join(", ");
    if (e.playerText.trim()) out.push(`${who}: „${e.playerText.trim()}“`);
    else if (!after.gm && e.changes.length && before.factions.some((f) => f.id === e.factionIds[0])) out.push(`${who}: Statusänderung, „Grund unbekannt“`);
    // Clocks, Tier and wars are already listed above; keep manoeuvres and the GM's own words.
    const note = after.gm ? e.gmNote.split("\n").filter((x) => x.trim() && !AUTO_NOTE.test(x)).join(" · ") : "";
    if (note) out.push(`${who}: ${note}`);
  }
  return out;
}

export { clampStatus, diceToRoll };
