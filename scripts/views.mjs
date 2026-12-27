/* ------------------------------------------------------------------
 * Display data for the windows, built from gmView() or playerView().
 * Plain functions, no Foundry access. Templates escape all text; only
 * clock.svg and rule links are HTML, and they contain numbers only.
 * ------------------------------------------------------------------ */
import { CATEGORIES, CLOCK_SIZES, HOLDS, PAGES, SOURCES, holdLabel, signed, statusLabel, tierLabel } from "./data.mjs";
import { effective, idleRounds, isAtWar, STATUS_MAX, STATUS_MIN, TIER_MAX } from "./rules.mjs";

/** Clock as SVG: filled segments start at the top and run clockwise. */
export function clockSVG(size, value) {
  const R = 46, C = 50;
  const at = (i) => {
    const a = (i / size) * 2 * Math.PI - Math.PI / 2;
    return `${(C + R * Math.cos(a)).toFixed(2)} ${(C + R * Math.sin(a)).toFixed(2)}`;
  };
  let parts = "";
  for (let i = 0; i < size; i++) parts += `<path class="${i < value ? "on" : "off"}" d="M${C} ${C}L${at(i)}A${R} ${R} 0 0 1 ${at(i + 1)}Z"/>`;
  return `<svg class="bitdf-clock" viewBox="0 0 100 100" aria-hidden="true">${parts}<circle cx="${C}" cy="${C}" r="${R}"/></svg>`;
}

const clockView = (c) => ({ ...c, svg: clockSVG(c.size, c.value), full: c.value >= c.size, label: `${c.value}/${c.size}`, canReset: !!c.repeating && c.value >= c.size });

const scale = (status) => Array.from({ length: STATUS_MAX - STATUS_MIN + 1 }, (_, i) => {
  const n = STATUS_MIN + i;
  return { text: signed(n), label: statusLabel(n), current: n === status, tone: n < 0 ? "bad" : n > 0 ? "good" : "zero" };
});

export function strengthLabel(f) {
  if (f.tier === undefined) return "";
  const show = (x) => `${tierLabel(x.tier)} ${holdLabel(x.hold)}`;
  const eff = effective(f);
  return eff.war ? `${show(f)} (Krieg: ${show(eff)})` : show(f);
}

function factionView(view, f) {
  const byId = new Map(view.factions.map((x) => [x.id, x]));
  const active = f.clocks.filter((c) => c.active !== false);
  const out = {
    id: f.id, name: f.name, img: f.img, page: f.page, status: f.status, favorite: f.favorite,
    statusText: signed(f.status), statusLabel: statusLabel(f.status),
    tone: f.status < 0 ? "bad" : f.status > 0 ? "good" : "zero",
    scale: scale(f.status), strength: strengthLabel(f),
    crewWar: f.status === STATUS_MIN,
    wars: (f.atWarWith ?? []).map((id) => byId.get(id)?.name).filter(Boolean).join(", "),
    clocks: active.map(clockView)
  };
  if (view.gm) {
    out.hidden = !f.visible;
    out.archived = f.archived;
    out.idle = idleRounds(view.round, f);
    out.idleText = out.idle === 1 ? "1 Runde untätig" : `${out.idle} Runden untätig`;
    // Something changed that the crew doesn't know about yet (ADR-0006).
    out.unseen = !f.visible && view.log.some((e) => e.changes.some((c) => c.factionId === f.id));
    out.canUp = f.status < STATUS_MAX;
    out.canDown = f.status > STATUS_MIN;
  }
  return out;
}

export const byName = (a, b) => a.name.replace(/^The /, "").localeCompare(b.name.replace(/^The /, ""), "de");
const strength = (f) => (f.tier ?? 0) * 2 + (f.hold === "strong" ? 1 : 0);
export const SORTS = {
  name: { label: "Name", fn: byName },
  status: { label: "Status", fn: (a, b) => b.status - a.status || byName(a, b) },
  tier: { label: "Tier", fn: (a, b) => strength(b) - strength(a) || byName(a, b) }
};

/**
 * Quick filters. Within "category" and "status" one match is enough; the groups
 * and all marks are combined with "and". They only read the given view, so a
 * player's filter can't hint at anything hidden.
 */
const almostFull = (c) => c.active !== false && c.value > 0 && c.size - c.value <= 2;
export const FILTERS = [
  ...CATEGORIES.map((c) => ({ id: `cat-${c.id}`, group: "category", label: c.label, test: (f) => f.category === c.id })),
  { id: "bad", group: "status", label: "Status −", test: (f) => f.status < 0 },
  { id: "zero", group: "status", label: "Status 0", test: (f) => f.status === 0 },
  { id: "good", group: "status", label: "Status +", test: (f) => f.status > 0 },
  { id: "favorite", group: "mark", label: "★ Favoriten", test: (f) => f.favorite },
  { id: "war", group: "mark", label: "Im Krieg", test: (f) => isAtWar(f) },
  { id: "clocks", group: "mark", label: "Mit Uhren", test: (f) => f.clocks.some((c) => c.active !== false) },
  { id: "full", group: "mark", label: "Uhr fast voll", test: (f) => f.clocks.some(almostFull) },
  { id: "hidden", group: "mark", label: "Verdeckt", gm: true, test: (f) => !f.visible },
  { id: "idle", group: "mark", label: "Untätig (2+ Runden)", gm: true, test: (f, view) => idleRounds(view.round, f) >= 2 }
];

const usable = (view) => FILTERS.filter((x) => (view.gm || !x.gm) && (x.group !== "category" || view.factions.some(x.test)));

/** Filter buttons for this view, in groups. */
export function filterGroups(view, active) {
  return ["category", "status", "mark"].map((g) => ({
    buttons: usable(view).filter((x) => x.group === g).map((x) => ({ id: x.id, label: x.label, on: active.has(x.id) }))
  })).filter((g) => g.buttons.length);
}

function passes(view, active) {
  const on = usable(view).filter((x) => active.has(x.id));
  const any = (g) => on.filter((x) => x.group === g);
  const marks = any("mark"), either = [any("category"), any("status")].filter((l) => l.length);
  return (f) => either.every((l) => l.some((x) => x.test(f, view))) && marks.every((x) => x.test(f, view));
}

/** Factions of a view that match the search text and the quick filters. */
export function findFactions(view, { search = "", filters = new Set() } = {}) {
  const q = search.trim().toLowerCase();
  return view.factions.filter((f) => !q || f.name.toLowerCase().includes(q)).filter(passes(view, filters));
}

export function buildOverview(view, { search = "", sort = "name", showArchived = false, filters = new Set() } = {}) {
  const q = search.trim().toLowerCase();
  const order = SORTS[sort === "tier" && !view.showTier ? "name" : sort] ?? SORTS.name;
  const list = findFactions(view, { search, filters })
    .filter((f) => !f.archived || showArchived)
    .sort((a, b) => b.favorite - a.favorite || order.fn(a, b));   // favourites first within their category
  const groups = CATEGORIES
    .map((c) => ({ id: c.id, label: c.label, factions: list.filter((f) => f.category === c.id).map((f) => factionView(view, f)) }))
    .filter((g) => g.factions.length);
  const atWar = view.factions.filter((f) => !f.archived && f.status === STATUS_MIN).sort(byName);
  return {
    gm: view.gm, round: view.round, groups, empty: !groups.length, searching: !!q || filters.size > 0, shown: list.length,
    crewWar: atWar.map((f) => f.name + (view.gm && !f.visible ? " (verdeckt)" : "")).join(", "),
    warPage: PAGES.status
  };
}

/** null if the faction doesn't exist in this view. publicLog: the log of playerView(), GM only. */
export function buildDetail(view, id, { publicLog = [] } = {}) {
  const f = view.factions.find((x) => x.id === id);
  if (!f) return null;
  const byId = new Map(view.factions.map((x) => [x.id, x]));
  const known = new Set(publicLog.filter((e) => e.factionIds.includes(id)).map((e) => e.id));
  const log = view.log
    .map((e, i) => ({ e, i }))
    .filter(({ e }) => e.factionIds.includes(id))
    .sort((a, b) => b.e.round - a.e.round || b.e.createdAt - a.e.createdAt || b.i - a.i)
    .map(({ e }) => {
      const own = e.changes.find((c) => c.factionId === id);
      const text = e.playerText.trim();
      const delta = own ? own.to - own.from : 0;
      return {
        id: e.id, when: e.date.trim() || (e.round ? `Runde ${e.round}` : "Beginn"),
        round: e.date.trim() && e.round ? `Runde ${e.round}` : "",
        source: SOURCES[e.source] ?? "",
        change: own ? `${signed(own.from)} → ${signed(own.to)}` : "",
        tone: delta < 0 ? "bad" : "good",
        text: text || (own ? `Status ${signed(delta)}, Grund unbekannt` : ""), rumour: !!text,
        others: e.factionIds.filter((x) => x !== id && byId.has(x)).map((x) => {
          const c = e.changes.find((y) => y.factionId === x);
          return byId.get(x).name + (c ? ` ${signed(c.from)} → ${signed(c.to)}` : "");
        }).join(", "),
        gmNote: view.gm ? e.gmNote : "", secret: view.gm && !known.has(e.id)
      };
    });
  const out = { gm: view.gm, faction: factionView(view, f), log, pages: PAGES };
  if (view.gm) {
    out.edit = {
      ...f,
      categories: CATEGORIES.map((c) => ({ ...c, selected: c.id === f.category })),
      tiers: Array.from({ length: TIER_MAX + 1 }, (_, t) => ({ value: t, label: tierLabel(t), selected: t === f.tier })),
      holds: HOLDS.map((h) => ({ ...h, selected: h.id === f.hold })),
      clocks: f.clocks.map((c) => ({ ...clockView(c), sizes: CLOCK_SIZES.map((n) => ({ n, selected: n === c.size })) })),
      wars: f.atWarWith.map((x) => ({ id: x, name: byId.get(x)?.name ?? x })),
      enemies: view.factions.filter((x) => x.id !== id && !x.archived && !f.atWarWith.includes(x.id)).sort(byName).map((x) => ({ id: x.id, name: x.name }))
    };
    out.hasItem = !!f.itemUuid;
    out.deltas = [-3, -2, -1, 0, 1, 2, 3].map((n) => ({ n, label: n ? signed(n) : "Status bleibt", selected: n === 0 }));
    out.newSizes = CLOCK_SIZES.map((n) => ({ n, selected: n === 8 }));
  }
  return out;
}
