/* ------------------------------------------------------------------
 * Export and import. Plain functions, no Foundry access.
 * planImport() never touches the current state: it returns a complete
 * new state or a list of errors, so no import is ever half applied.
 * ------------------------------------------------------------------ */
import { CATEGORIES, CLOCK_SIZES, MOD, OLD_MOD } from "./data.mjs";
import { SCHEMA, emptyState, leakedNames, migrate, normalizeClock, normalizeEntry, normalizeFaction, symmetrizeWars } from "./model.mjs";
import { STATUS_MAX, STATUS_MIN, TIER_MAX } from "./rules.mjs";

export const exportState = (state) => JSON.stringify({ module: MOD, ...state }, null, 2);

const norm = (s) => String(s ?? "").trim().toLowerCase();
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const validId = (v) => typeof v === "string" && /^[\w-]{1,64}$/.test(v);

/** Accepts JSON text or an object, and also a bare list of factions. */
function parse(json) {
  let data = json;
  if (typeof json === "string") {
    try { data = JSON.parse(json); } catch (err) { throw new Error(`Kein gültiges JSON: ${err.message}`); }
  }
  if (Array.isArray(data)) data = { factions: data };
  if (!isObj(data)) throw new Error("Erwartet wird ein Objekt mit „factions“.");
  return structuredClone(data);
}

function validate(data, errors, warnings) {
  const intIn = (o, k, lo, hi, where) => {
    if (o[k] !== undefined && !(Number.isInteger(o[k]) && o[k] >= lo && o[k] <= hi)) errors.push(`${where}: „${k}“ muss eine ganze Zahl von ${lo} bis ${hi} sein.`);
  };
  const type = (o, keys, t, label, where) => {
    for (const k of keys) if (o[k] != null && typeof o[k] !== t) errors.push(`${where}: „${k}“ muss ${label} sein.`);
  };
  const id = (o, where) => { if (o.id !== undefined && !validId(o.id)) errors.push(`${where}: ungültige „id“ (nur Buchstaben, Ziffern, - und _).`); };
  const unique = (list, key, what) => {
    const seen = new Set();
    for (const o of list) {
      if (!isObj(o) || o[key] == null) continue;
      const k = key === "name" ? norm(o[key]) : o[key];
      if (seen.has(k)) errors.push(`${what} doppelt: ${o[key]}`);
      seen.add(k);
    }
  };

  if (data.module !== undefined && ![MOD, OLD_MOD].includes(data.module)) errors.push("Die Datei gehört zu einem anderen Modul.");
  if (data.schema !== undefined && !Number.isInteger(data.schema)) errors.push("„schema“ ist ungültig.");
  if (data.schema > SCHEMA) errors.push("Die Datei stammt aus einer neueren Version des Moduls.");
  intIn(data, "round", 0, 100000, "Datei");
  if (data.factions !== undefined && !Array.isArray(data.factions)) { errors.push("„factions“ muss eine Liste sein."); data.factions = []; }
  if (data.log !== undefined && !Array.isArray(data.log)) { errors.push("„log“ muss eine Liste sein."); data.log = []; }
  for (const k of ["draft", "undo"]) if (data[k] != null && !isObj(data[k])) errors.push(`„${k}“ ist ungültig.`);
  if (!data.factions?.length && !data.log?.length) errors.push("Die Datei enthält weder Fraktionen noch Einträge.");

  (data.factions ?? []).forEach((f, i) => {
    const where = isObj(f) && f.name ? String(f.name) : `Fraktion ${i + 1}`;
    if (!isObj(f)) return errors.push(`${where}: kein Objekt.`);
    if (f.id === undefined && !norm(f.name)) errors.push(`${where}: braucht „id“ oder „name“.`);
    id(f, where);
    type(f, ["name", "img", "journalUuid", "itemUuid", "gmNotes"], "string", "ein Text", where);
    type(f, ["visible", "archived", "favorite"], "boolean", "true oder false", where);
    intIn(f, "tier", 0, TIER_MAX, where);
    intIn(f, "status", STATUS_MIN, STATUS_MAX, where);
    intIn(f, "lastActiveRound", 0, 100000, where);
    if (f.page != null) intIn(f, "page", 1, 10000, where);
    if (f.hold !== undefined && !["strong", "weak"].includes(f.hold)) errors.push(`${where}: „hold“ muss "strong" oder "weak" sein.`);
    if (f.category !== undefined && !CATEGORIES.some((c) => c.id === f.category)) errors.push(`${where}: unbekannte „category“.`);
    if (f.atWarWith !== undefined && !Array.isArray(f.atWarWith)) { errors.push(`${where}: „atWarWith“ muss eine Liste sein.`); f.atWarWith = []; }
    if (f.clocks !== undefined && !Array.isArray(f.clocks)) { errors.push(`${where}: „clocks“ muss eine Liste sein.`); f.clocks = []; }
    (f.clocks ?? []).forEach((c, j) => {
      const at = `${where}, Uhr ${j + 1}`;
      if (!isObj(c)) return errors.push(`${at}: kein Objekt.`);
      if (c.id === undefined && !norm(c.name)) errors.push(`${at}: braucht „id“ oder „name“.`);
      id(c, at);
      type(c, ["name", "playerName"], "string", "ein Text", at);
      type(c, ["visible", "active", "repeating"], "boolean", "true oder false", at);
      if (c.size !== undefined && !CLOCK_SIZES.includes(c.size)) errors.push(`${at}: „size“ muss 4, 6, 8, 10 oder 12 sein.`);
      intIn(c, "value", 0, 12, at);
      intIn(c, "timesFilled", 0, 100000, at);
      if (c.size !== undefined && c.value > c.size) warnings.push(`${at}: Wert ${c.value} wird auf ${c.size} begrenzt.`);
    });
    unique(f.clocks ?? [], "id", `${where}: Uhr-id`);
  });
  unique(data.factions ?? [], "id", "Fraktions-id");
  unique(data.factions ?? [], "name", "Fraktion");

  (data.log ?? []).forEach((e, i) => {
    const where = `Eintrag ${i + 1}`;
    if (!isObj(e)) return errors.push(`${where}: kein Objekt.`);
    id(e, where);
    type(e, ["date", "playerText", "gmNote", "source"], "string", "ein Text", where);
    type(e, ["playerVisible"], "boolean", "true oder false", where);
    intIn(e, "round", 0, 100000, where);
    for (const k of ["changes", "factionIds"]) if (e[k] !== undefined && !Array.isArray(e[k])) { errors.push(`${where}: „${k}“ muss eine Liste sein.`); e[k] = []; }
    for (const c of e.changes ?? []) {
      if (!isObj(c)) { errors.push(`${where}: ungültige Statusänderung.`); continue; }
      for (const k of ["from", "to"]) if (c[k] === undefined) errors.push(`${where}: „${k}“ fehlt.`); else intIn(c, k, STATUS_MIN, STATUS_MAX, where);
    }
    if (e.playerVisible === false && e.changes?.length) warnings.push(`${where}: enthält eine Statusänderung und kann nicht nur für die SL sein.`);
  });
  unique(data.log ?? [], "id", "Eintrags-id");
}

/**
 * Work out an import.
 * Returns { ok, errors, warnings, summary, state } – state only when ok.
 */
export function planImport(current, json, { mode = "merge" } = {}, env) {
  const errors = [], warnings = [], summary = [];
  const fail = () => ({ ok: false, errors, warnings, summary, state: null });
  if (!["merge", "replace"].includes(mode)) { errors.push("Unbekannter Import-Modus."); return fail(); }
  let data;
  try { data = parse(json); } catch (err) { errors.push(err.message); return fail(); }
  validate(data, errors, warnings);
  if (errors.length) return fail();

  const replace = mode === "replace";
  if (replace && !data.factions?.length) { errors.push("Zum Ersetzen muss die Datei Fraktionen enthalten."); return fail(); }
  const next = replace ? emptyState() : structuredClone(current);
  const round = data.round ?? next.round;
  const idMap = new Map();      // id or lower-case name in the file → id in the new state
  const touched = [];

  for (const f of data.factions ?? []) {
    // Replacing keeps the ids of factions the file only names.
    const pool = replace ? current.factions : next.factions;
    const match = (f.id && pool.find((x) => x.id === f.id)) || (f.name && pool.find((x) => norm(x.name) === norm(f.name))) || null;
    if (!match && !norm(f.name)) { errors.push(`Unbekannte Fraktion ohne Namen: ${f.id}`); continue; }
    const id = replace ? f.id ?? match?.id ?? env.id() : match?.id ?? f.id ?? env.id();
    if (f.id) idMap.set(f.id, id);
    if (f.name) idMap.set(norm(f.name), id);
    const base = replace ? { name: match?.name, lastActiveRound: round } : match ?? { lastActiveRound: round };
    const clocks = replace ? [] : structuredClone(match?.clocks ?? []);
    for (const c of f.clocks ?? []) {
      const old = clocks.find((x) => x.id === c.id) ?? (c.name && clocks.find((x) => norm(x.name) === norm(c.name)));
      if (!old && !norm(c.name)) { errors.push(`${f.name ?? match?.name}: unbekannte Uhr ohne Namen (${c.id}).`); continue; }
      if (old) Object.assign(old, normalizeClock({ ...old, ...c, id: old.id }));
      else clocks.push(normalizeClock(c, env.id()));
    }
    const merged = normalizeFaction({ ...base, ...f, id, clocks }, id);
    merged.name = merged.name.trim();
    if (match && !replace) next.factions[next.factions.indexOf(match)] = merged;
    else { next.factions.push(merged); if (!match) summary.push(`Neu: ${merged.name}`); }
    touched.push({ file: f, faction: merged, before: replace ? null : match });
  }
  next.round = round;

  // Resolve references: id first, then name.
  const resolve = (ref) => idMap.get(ref) ?? idMap.get(norm(ref))
    ?? next.factions.find((x) => x.id === ref || norm(x.name) === norm(ref))?.id ?? null;
  for (const { file, faction } of touched) {
    if (!file.atWarWith) continue;
    faction.atWarWith = file.atWarWith.map((ref) => {
      const id = resolve(ref);
      if (!id) warnings.push(`${faction.name}: unbekannter Kriegsgegner „${ref}“ wird ausgelassen.`);
      return id;
    }).filter(Boolean);
  }
  if (!replace) for (const { file, faction, before } of touched) {
    // A war that the file drops ends on both sides.
    if (file.atWarWith && before) for (const id of before.atWarWith) if (!faction.atWarWith.includes(id)) {
      const other = next.factions.find((x) => x.id === id);
      if (other && !touched.some((t) => t.faction === other && t.file.atWarWith)) other.atWarWith = other.atWarWith.filter((x) => x !== faction.id);
    }
  }
  symmetrizeWars(next.factions);

  const names = new Set();
  for (const f of next.factions) {
    if (names.has(norm(f.name))) errors.push(`Nach dem Import gäbe es die Fraktion „${f.name}“ doppelt.`);
    names.add(norm(f.name));
  }

  let added = 0;
  const imported = [];
  (data.log ?? []).forEach((e, i) => {
    const changes = [], factionIds = [];
    for (const c of e.changes ?? []) {
      const id = resolve(c.factionId ?? c.faction);
      if (id) changes.push({ ...c, factionId: id }); else warnings.push(`Eintrag ${i + 1}: unbekannte Fraktion „${c.factionId ?? c.faction}“ wird ausgelassen.`);
    }
    for (const ref of e.factionIds ?? []) {
      const id = resolve(ref);
      if (id) factionIds.push(id); else warnings.push(`Eintrag ${i + 1}: unbekannte Fraktion „${ref}“ wird ausgelassen.`);
    }
    const entry = normalizeEntry({ createdAt: env.now(), source: "import", round, ...e, changes, factionIds }, env.id());
    if (!entry.factionIds.length) { warnings.push(`Eintrag ${i + 1}: gehört zu keiner bekannten Fraktion und wird ausgelassen.`); return; }
    const at = next.log.findIndex((x) => x.id === entry.id);
    if (at >= 0) next.log[at] = entry; else { next.log.push(entry); added++; }
    imported.push(entry);
    const leaks = leakedNames(next, entry.factionIds, entry.playerText);
    if (leaks.length) warnings.push(`Eintrag ${i + 1}: Der Spielertext nennt verdeckte Fraktionen (${leaks.join(", ")}).`);
  });

  if (replace) {
    next.draft = data.draft ?? null;
    next.undo = data.undo ?? null;
    const gone = current.factions.filter((f) => !next.factions.some((x) => x.id === f.id)).map((f) => f.name);
    if (gone.length) warnings.push(`Diese Fraktionen entfallen: ${gone.join(", ")}`);
  } else {
    if (data.draft || data.undo) warnings.push("Rundenentwurf und Rückgängig-Stand werden beim Zusammenführen nicht übernommen.");
    // Every status change needs a log entry (ADR-0011), unless the file already explains it.
    for (const { faction, before } of touched) {
      const from = before?.status ?? 0;
      if (faction.status === from) continue;
      if (before) summary.push(`${faction.name}: Status ${from} → ${faction.status}`);
      if (imported.some((e) => e.changes.some((c) => c.factionId === faction.id && c.to === faction.status))) continue;
      next.log.push(normalizeEntry({ round, createdAt: env.now(), source: "import", changes: [{ factionId: faction.id, from, to: faction.status }] }, env.id()));
    }
  }

  summary.unshift(`${touched.length} Fraktionen und ${imported.length} Einträge in der Datei, davon ${added} neue Einträge.`);
  if (next.round !== current.round) summary.push(`Runde ${current.round} → ${next.round}`);
  if (errors.length) return fail();
  return { ok: true, errors, warnings, summary, state: migrate(next) };
}
