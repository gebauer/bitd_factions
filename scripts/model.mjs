/* ------------------------------------------------------------------
 * State, changes and the player view. Plain functions, no Foundry access.
 * ------------------------------------------------------------------ */
import { CATEGORIES, CLOCK_SIZES, SOURCES, seedFactions } from "./data.mjs";
import { clampStatus, clampTier, tickValue, TIER_MAX } from "./rules.mjs";
import { changeDraft, describeChanges, finishRound, undoRound } from "./round.mjs";

export const SCHEMA = 1;

export const emptyState = () => ({ schema: SCHEMA, round: 0, factions: [], log: [], draft: null, undo: null });
export const seededState = () => ({ ...emptyState(), factions: seedFactions() });

const clone = (o) => structuredClone(o);
const str = (v, max = 20000) => String(v ?? "").slice(0, max);
const strOrNull = (v) => (v == null || String(v).trim() === "" ? null : String(v).trim());
const int = (v, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.trunc(Number(v)) : d);
const norm = (s) => String(s ?? "").trim().toLowerCase();

/* ---------------- Normalising and migration ---------------- */

export function normalizeClock(c = {}, id) {
  const size = CLOCK_SIZES.includes(Number(c.size)) ? Number(c.size) : 8;
  return {
    id: str(c.id ?? id, 64), name: str(c.name, 200), playerName: str(c.playerName, 200), size,
    value: Math.max(0, Math.min(size, int(c.value))),
    visible: c.visible === true, active: c.active !== false, repeating: c.repeating === true,
    timesFilled: Math.max(0, int(c.timesFilled))
  };
}

export function normalizeFaction(f = {}, id) {
  return {
    id: str(f.id ?? id, 64), name: str(f.name, 200),
    category: CATEGORIES.some((c) => c.id === f.category) ? f.category : "custom",
    tier: clampTier(f.tier), hold: f.hold === "strong" ? "strong" : "weak",
    status: clampStatus(f.status), visible: f.visible === true, archived: f.archived === true, favorite: f.favorite === true,
    atWarWith: [...new Set(Array.isArray(f.atWarWith) ? f.atWarWith.map(String) : [])],
    lastActiveRound: Math.max(0, int(f.lastActiveRound)),
    page: int(f.page) > 0 ? int(f.page) : null,
    img: strOrNull(f.img), journalUuid: strOrNull(f.journalUuid), itemUuid: strOrNull(f.itemUuid), gmNotes: str(f.gmNotes),
    clocks: (Array.isArray(f.clocks) ? f.clocks : []).map((c, i) => normalizeClock(c, `${f.id ?? id}-${i + 1}`))
  };
}

export function normalizeEntry(e = {}, id) {
  const changes = (Array.isArray(e.changes) ? e.changes : [])
    .map((c) => ({ factionId: String(c.factionId), from: clampStatus(c.from), to: clampStatus(c.to) }));
  const factionIds = [...new Set([...(Array.isArray(e.factionIds) ? e.factionIds.map(String) : []), ...changes.map((c) => c.factionId)])];
  return {
    id: str(e.id ?? id, 64), round: Math.max(0, int(e.round)), createdAt: int(e.createdAt), date: str(e.date, 200),
    source: e.source in SOURCES ? e.source : "manual",
    changes, factionIds, playerText: str(e.playerText), gmNote: str(e.gmNote),
    // A status change can never be kept from the players (ADR-0004).
    playerVisible: changes.length ? true : e.playerVisible !== false
  };
}

/** Wars always exist on both sides and only between known factions. */
export function symmetrizeWars(factions) {
  const byId = new Map(factions.map((f) => [f.id, f]));
  for (const f of factions) f.atWarWith = f.atWarWith.filter((id) => id !== f.id && byId.has(id));
  for (const f of factions) for (const id of f.atWarWith) {
    const other = byId.get(id);
    if (!other.atWarWith.includes(f.id)) other.atWarWith.push(f.id);
  }
  return factions;
}

/** Bring stored data of any older version to the current schema. */
export function migrate(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.factions)) return emptyState();
  if (int(raw.schema) > SCHEMA) throw new Error("Die Daten stammen aus einer neueren Version von bitd_factions. Bitte das Modul aktualisieren.");
  const s = clone(raw);
  // Future steps: if (s.schema < 2) { … }
  return {
    schema: SCHEMA,
    round: Math.max(0, int(s.round)),
    factions: symmetrizeWars(s.factions.map((f, i) => normalizeFaction(f, `faction-${i + 1}`))),
    log: (Array.isArray(s.log) ? s.log : []).map((e, i) => normalizeEntry(e, `entry-${i + 1}`)),
    draft: s.draft ?? null,
    undo: s.undo ?? null
  };
}

/* ---------------- Lookups ---------------- */

export const getFaction = (state, id) => state.factions.find((f) => f.id === id) ?? null;

/** By id first, then by name, ignoring case. */
export const findFaction = (state, ref) =>
  getFaction(state, ref) ?? state.factions.find((f) => norm(f.name) === norm(ref)) ?? null;

function need(state, ref) {
  const f = findFaction(state, ref);
  if (!f) throw new Error(`Fraktion nicht gefunden: ${ref}`);
  return f;
}
function needClock(f, id) {
  const c = f.clocks.find((x) => x.id === id);
  if (!c) throw new Error("Uhr nicht gefunden.");
  return c;
}
function needEntry(state, id) {
  const e = state.log.find((x) => x.id === id);
  if (!e) throw new Error("Eintrag nicht gefunden.");
  return e;
}

/** Detects whether anything was changed since a round was finished. */
export function fingerprint(state) {
  const text = JSON.stringify([state.round, state.factions, state.log]);
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677);
  }
  return `${text.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
}
export const changedSinceRound = (state) => !!state.undo && state.undo.after !== fingerprint(state);

/** Same faction under slightly different spellings: "The Path of Echoes" = "Path of Echoes". */
export const nameKey = (name) => norm(name).replace(/^the /, "").replace(/[^\p{L}\p{N}]/gu, "");

/** Hidden factions of an entry whose name appears in the text players will read. */
export function leakedNames(state, factionIds, playerText) {
  const text = norm(playerText);
  if (!text) return [];
  return factionIds.map((id) => getFaction(state, id))
    .filter((f) => f && !f.visible)
    .filter((f) => text.includes(norm(f.name)) || text.includes(norm(f.name).replace(/^the /, "")))
    .map((f) => f.name);
}

/* ---------------- Changes ---------------- */

const FACTION_FIELDS = ["name", "category", "tier", "hold", "visible", "archived", "favorite", "page", "img", "journalUuid", "itemUuid", "gmNotes"];
const CLOCK_FIELDS = ["name", "playerName", "size", "value", "visible", "active", "repeating"];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o && k in o).map((k) => [k, o[k]]));

function requireName(name, what) {
  if (!String(name ?? "").trim()) throw new Error(`${what} braucht einen Namen.`);
}
function requireUnique(state, name, exceptId = null) {
  if (state.factions.some((f) => f.id !== exceptId && norm(f.name) === norm(name))) throw new Error(`Es gibt schon eine Fraktion „${name}“.`);
}

const OPS = {
  addFaction(s, { data = {} }, env) {
    requireName(data.name, "Eine Fraktion");
    requireUnique(s, data.name);
    const f = normalizeFaction({ category: "custom", ...pick(data, FACTION_FIELDS), lastActiveRound: s.round }, env.id());
    f.name = f.name.trim();
    s.factions.push(f);
    return f.id;
  },
  updateFaction(s, { id, patch = {} }) {
    const f = need(s, id);
    if ("name" in patch) { requireName(patch.name, "Eine Fraktion"); requireUnique(s, patch.name, f.id); }
    Object.assign(f, normalizeFaction({ ...f, ...pick(patch, FACTION_FIELDS) }));
    f.name = f.name.trim();
  },
  /** First-run setup: exactly these factions are visible. */
  setVisible(s, { ids = [] }) {
    for (const f of s.factions) f.visible = ids.includes(f.id);
  },
  setWar(s, { a, b, on = true }) {
    const x = need(s, a), y = need(s, b);
    if (x === y) throw new Error("Eine Fraktion kann nicht mit sich selbst im Krieg sein.");
    for (const [f, o] of [[x, y], [y, x]]) {
      f.atWarWith = f.atWarWith.filter((id) => id !== o.id);
      if (on) f.atWarWith.push(o.id);
    }
  },
  addClock(s, { factionId, data = {} }, env) {
    requireName(data.name, "Eine Uhr");
    const c = normalizeClock(pick(data, CLOCK_FIELDS), env.id());
    need(s, factionId).clocks.push(c);
    return c.id;
  },
  updateClock(s, { factionId, clockId, patch = {} }) {
    if ("name" in patch) requireName(patch.name, "Eine Uhr");
    const c = needClock(need(s, factionId), clockId);
    Object.assign(c, normalizeClock({ ...c, ...pick(patch, CLOCK_FIELDS) }));
  },
  tickClock(s, { factionId, clockId, delta }) {
    const c = needClock(need(s, factionId), clockId);
    c.value = tickValue(c, delta);
  },
  /** Empty a full repeating clock and count that it was filled. */
  resetClock(s, { factionId, clockId }) {
    const c = needClock(need(s, factionId), clockId);
    if (!c.repeating || c.value < c.size) throw new Error("Nur volle, wiederkehrende Uhren lassen sich zurücksetzen.");
    c.value = 0;
    c.timesFilled += 1;
  },
  removeClock(s, { factionId, clockId }) {
    const f = need(s, factionId);
    needClock(f, clockId);
    f.clocks = f.clocks.filter((c) => c.id !== clockId);
  },
  /** changes: [{ faction: id or name, delta }]. Every status change ends up in the log (ADR-0011). */
  addEntry(s, { changes = [], factionIds = [], playerText = "", gmNote = "", date = "", source = "manual", playerVisible = true }, env) {
    if (!Array.isArray(changes) || !Array.isArray(factionIds)) throw new Error("„changes“ und „factionIds“ müssen Listen sein.");
    const ids = new Set(factionIds.map((r) => need(s, r).id));
    const done = new Map();
    for (const c of changes) {
      const f = need(s, c.faction ?? c.factionId);
      if (!Number.isInteger(Number(c.delta)) || c.delta === null || c.delta === "") throw new Error(`Ungültige Statusänderung für ${f.name}.`);
      ids.add(f.id);
      const from = done.get(f.id)?.from ?? f.status;
      f.status = clampStatus(f.status + Number(c.delta));
      done.set(f.id, { factionId: f.id, from, to: f.status });
    }
    if (!ids.size) throw new Error("Der Eintrag gehört zu keiner Fraktion.");
    const real = [...done.values()].filter((c) => c.from !== c.to);
    if (!real.length && !str(playerText).trim() && !str(gmNote).trim()) return null;   // nothing happened
    const entry = normalizeEntry({
      round: s.round, createdAt: env.now(), date, source, changes: real, factionIds: [...ids],
      playerText: str(playerText).trim(), gmNote: str(gmNote).trim(), playerVisible
    }, env.id());
    s.log.push(entry);
    return entry.id;
  },
  /** Texts and visibility only; recorded status changes stay as they are. */
  updateEntry(s, { id, patch = {} }) {
    const e = needEntry(s, id);
    Object.assign(e, normalizeEntry({ ...e, ...pick(patch, ["date", "playerText", "gmNote", "playerVisible"]) }));
  },
  /** Connect factions with compendium items of the same name. Never overwrites a link or an image. */
  linkItems(s, { items = [] }) {
    const byName = new Map();
    for (const it of items) if (it?.uuid && it.name && !byName.has(nameKey(it.name))) byName.set(nameKey(it.name), it);
    let n = 0;
    for (const f of s.factions) {
      const it = byName.get(nameKey(f.name));
      if (!it || f.itemUuid) continue;
      f.itemUuid = String(it.uuid);
      f.img ??= strOrNull(it.img);
      n++;
    }
    return n;
  },
  draft: (s, args, env) => changeDraft(s, args, env),
  finishRound: (s, args, env) => finishRound(s, OPS, env, fingerprint),
  undoRound: (s) => undoRound(s),
  setUndoJournal(s, { uuid }) {
    if (s.undo) s.undo.journalUuid = strOrNull(uuid);
  },
  removeEntry(s, { id }) {
    needEntry(s, id);
    s.log = s.log.filter((e) => e.id !== id);
  }
};

/**
 * Apply one change to a copy of the state. Throws without side effects if it is invalid.
 * env: { id(): string, now(): number }
 */
export function applyOp(state, op, args, env) {
  if (!Object.hasOwn(OPS, op)) throw new Error(`Unbekannte Änderung: ${op}`);
  const next = clone(state);
  const result = OPS[op](next, args ?? {}, env);
  return { state: next, result: result ?? null };   // never undefined: that means "failed" to the windows
}

/* ---------------- Views ---------------- */

/** Everything, for the GM. */
export const gmView = (state) => ({ ...clone(state), gm: true, showTier: true });

/**
 * The ONLY source of data for player and projector windows. It builds new objects
 * from a list of allowed fields, so a new field stays private until it is added here.
 */
export function playerView(state, { showTier = true } = {}) {
  const seen = new Set(state.factions.filter((f) => f.visible && !f.archived).map((f) => f.id));
  const factions = state.factions.filter((f) => seen.has(f.id)).map((f) => ({
    id: f.id, name: f.name, category: f.category, status: f.status, img: f.img, page: f.page, favorite: f.favorite,
    ...(showTier ? { tier: f.tier, hold: f.hold } : {}),
    // Wars with hidden factions are left out, so the effective hold can't give them away.
    atWarWith: f.atWarWith.filter((id) => seen.has(id)),
    clocks: f.clocks.filter((c) => c.visible && c.active).map((c) => ({
      id: c.id, name: c.playerName.trim() || c.name, size: c.size, value: c.value
    }))
  }));
  const log = state.log.map((e) => ({
    id: e.id, round: e.round, createdAt: e.createdAt, date: e.date, source: e.source,
    changes: e.changes.filter((c) => seen.has(c.factionId)).map((c) => ({ ...c })),
    factionIds: e.factionIds.filter((id) => seen.has(id)),
    playerText: e.playerText,
    allowed: e.playerVisible || e.changes.length > 0
  })).filter((e) => e.allowed && e.factionIds.length && (e.changes.length || e.playerText.trim()))
    .map(({ allowed, ...e }) => e);
  return { schema: state.schema, round: state.round, gm: false, showTier, factions, log };
}

/** What would finishing the round do? Compares the views before and after, so it can't differ from the real thing. */
export function roundSummary(state, env, options) {
  const after = applyOp(state, "finishRound", {}, env).state;
  const players = describeChanges(playerView(state, options), playerView(after, options));
  const all = describeChanges(gmView(state), gmView(after));
  const known = new Set(players);
  return { players, gmOnly: all.filter((x) => !known.has(x)) };
}

export { TIER_MAX };
