import { CLOCK_SIZES, MOD, HOLDS, PAGES, signed, tierLabel } from "./data.mjs";
import { openDetail } from "./detail-app.mjs";
import { changedSinceRound, gmView, leakedNames, roundSummary } from "./model.mjs";
import { FULL, MANEUVERS, MAX_MANEUVERS, STEPS, cardLine, fullClocks, normalizeDraft, plannedValue, roundClocks, suggestFactions } from "./round.mjs";
import { diceToRoll, effective, evaluateRoll, idleRounds, reduceHold } from "./rules.mjs";
import { ruleLink } from "./rulebook.mjs";
import { env, getState, tryCommit } from "./store.mjs";
import { KeepState, confirmDialog, esc, toggleFavorite } from "./ui-common.mjs";
import { byName, clockSVG, filterGroups, findFactions, strengthLabel } from "./views.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const change = (action, args = {}) => tryCommit("draft", { action, ...args });
const viewOptions = () => ({ showTier: game.settings.get(MOD, "showTier") });

/** Private faction round with one card per faction (ADR-0031). All input is stored in the draft. */
export class RoundApp extends KeepState(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    id: `${MOD}-round`,
    classes: ["bitdf", "bitdf-round"],
    window: { title: "Fraktionsrunde (nur SL)", icon: "fa-solid fa-chess", resizable: true },
    position: { width: 860, height: 800 },
    actions: {
      goto: RoundApp.#goto,
      pick: (ev, t) => change("pick", { id: t.dataset.faction }),
      drop: (ev, t) => change("pick", { id: t.dataset.faction }),
      toggleFavorite,
      filter: RoundApp.#filter,
      clearFilters: RoundApp.#clearFilters,
      maneuver: (ev, t) => change("maneuver", { id: t.dataset.faction, value: t.dataset.value }),
      card: (ev, t) => (t.getAttribute("aria-expanded") === "true" ? change("close") : change("open", { id: t.dataset.faction })),
      done: (ev, t) => change("done", { id: t.dataset.faction }),
      open: (ev, t) => openDetail(t.dataset.faction),
      nudge: (ev, t) => change("nudge", { id: t.dataset.faction, clockId: t.dataset.clock, delta: Number(t.dataset.delta) }),
      roll: RoundApp.#roll,
      newClock: RoundApp.#newClock,
      dropClock: (ev, t) => change("dropClock", { id: t.dataset.faction, clockId: t.dataset.clock }),
      unroll: (ev, t) => change("unroll", { id: t.dataset.faction, rollId: t.dataset.roll }),
      reset: (ev, t) => change("reset", { id: t.dataset.faction, clockId: t.dataset.clock }),
      weaken: RoundApp.#weaken,
      addOther: RoundApp.#addOther,
      removeOther: (ev, t) => change("other", { id: t.dataset.faction, on: false }),
      addWar: RoundApp.#addWar,
      toggleWar: (ev, t) => change("war", { id: t.dataset.faction, b: t.dataset.enemy, on: t.dataset.on === "true" }),
      discard: RoundApp.#discard,
      finish: RoundApp.#finish
    }
  };

  static PARTS = {
    nav: { template: `modules/${MOD}/templates/round-nav.hbs` },
    main: { template: `modules/${MOD}/templates/round.hbs`, scrollable: [""] }
  };

  /** Extra dice for the next roll, by clock. Not worth storing. */
  mods = {};
  /** Search and quick filters of step 1. */
  search = "";
  filters = new Set();

  async _prepareContext() {
    const state = getState(), d = normalizeDraft(state);
    if (!d) return { none: true };
    const step = STEPS[d.step], byId = new Map(state.factions.map((f) => [f.id, f]));
    const ctx = {
      date: d.date, nextRound: state.round + 1, [step.id]: true, count: d.picks.length,
      steps: STEPS.map((s, i) => ({ ...s, i, n: i + 1, active: i === d.step, done: i < d.step })),
      prev: d.step - 1, next: d.step + 1, hasPrev: d.step > 0, hasNext: d.step < STEPS.length - 1,
      canGo: d.picks.length > 0, rule: ruleLink(PAGES.downtime)
    };
    if (step.id === "pick") {
      const all = suggestFactions(state).map((s) => {
        const f = byId.get(s.id);
        return { id: f.id, name: f.name, img: f.img, hidden: !f.visible, strength: strengthLabel(f), reasons: s.reasons.join(" · "), favorite: f.favorite, picked: d.picks.includes(f.id) };
      });
      const view = gmView(state);
      ctx.search = this.search;
      ctx.filterGroups = filterGroups(view, this.filters);
      ctx.filtered = this.filters.size > 0 || !!this.search.trim();
      ctx.picked = d.picks.map((id) => ({ id, name: byId.get(id).name }));
      if (ctx.filtered) {
        const hits = new Set(findFactions(view, this).map((f) => f.id));
        const rows = all.filter((x) => hits.has(x.id));
        ctx.lists = [{ title: rows.length ? `${rows.length} Treffer` : "Keine Fraktion passt zu Suche und Filter.", rows }];
      } else {
        const rest = all.filter((x) => !x.favorite), top = new Set(rest.slice(0, 8).map((x) => x.id));
        ctx.lists = [
          { title: "★ Favoriten", rows: all.filter((x) => x.favorite) },
          { title: "Vorschläge", rows: rest.filter((x) => top.has(x.id)) },
          { title: "Alle anderen", rows: rest.filter((x) => !top.has(x.id)).sort(byName) }
        ].filter((l) => l.rows.length);
      }
      ctx.countHint = d.picks.length < 3 ? "Üblich sind 3 bis 5." : d.picks.length > 5 ? "Mehr als die üblichen 3 bis 5." : "";
      return ctx;
    }
    if (step.id === "finish") {
      if (d.picks.length) {
        const mark = (rows) => rows.map((text) => ({ text, full: text.endsWith(FULL) }));
        const { players, gmOnly } = roundSummary(state, env, viewOptions());
        ctx.summary = { players: mark(players), gmOnly: mark(gmOnly) };
      }
      ctx.full = fullClocks(state, d);
      ctx.undone = [...d.picks, ...d.others].filter((id) => !d.parts[id].done).map((id) => byId.get(id).name).join(", ");
      const ids = state.factions.map((f) => f.id);
      ctx.leaks = [...d.picks, ...d.others].filter((id) => !d.parts[id].secret).map((id) => {
        // A faction revealed in this round is no secret afterwards.
        const names = leakedNames(state, ids.filter((x) => !d.parts[x]?.reveal), `${d.parts[id].rumour} ${d.parts[id].from}`);
        return names.length ? `${byId.get(id).name}: nennt ${names.join(", ")}` : null;
      }).filter(Boolean);
      return ctx;
    }
    const ids = [...d.picks, ...d.others];
    ctx.doneCount = ids.filter((id) => d.parts[id].done).length;
    ctx.total = ids.length;
    ctx.fortuneRule = ruleLink(PAGES.fortune);
    ctx.factions = ids.map((id) => {
      const f = byId.get(id), idle = idleRounds(state.round, f), line = cardLine(state, d, id), done = d.parts[id].done;
      const head = {
        id, name: f.name, img: f.img, hidden: !f.visible, strength: strengthLabel(f), status: signed(f.status), other: d.others.includes(id),
        idle: idle === 1 ? "1 Runde ohne Aktivierung" : `${idle} Runden ohne Aktivierung`, done, line: line || (done ? "Keine Änderung" : "Noch offen")
      };
      return d.open === id ? { ...this.#faction(state, d, f), ...head, open: true } : head;
    });
    ctx.others = state.factions.filter((f) => !f.archived && !d.parts[f.id]).sort(byName).map((f) => ({ id: f.id, name: f.name }));
    return ctx;
  }

  #faction(state, d, f) {
    const p = d.parts[f.id], eff = effective(f), idle = idleRounds(state.round, f);
    const tier = p.tier ?? f.tier, hold = p.hold ?? f.hold;
    const war = (a, b) => d.wars.find((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));
    const enemies = state.factions.filter((x) => x.id !== f.id && !x.archived);
    return {
      ...p,
      maneuverList: MANEUVERS.map((m) => ({ ...m, on: p.maneuvers.includes(m.id), off: p.maneuvers.length >= MAX_MANEUVERS && !p.maneuvers.includes(m.id) })),
      basePool: tierLabel(eff.tier), idleHint: idle >= 2 ? `Seit ${idle} Runden untätig: Für Nachholwürfe einfach mehrmals würfeln.` : "",
      outcomes: p.tier !== null || p.hold !== null || p.delta !== 0 || p.reveal || !!p.gmNote.trim() || d.wars.some((w) => w.a === f.id || w.b === f.id),
      sizes: CLOCK_SIZES.map((n) => ({ n, selected: n === 8 })),
      clocks: roundClocks(f, p).map((c) => {
        const now = plannedValue(p, c), mod = this.mods[c.id] ?? 0, pool = Math.max(0, eff.tier + mod);
        return {
          id: c.id, name: c.name, size: c.size, secret: !c.visible, fresh: p.newClocks.includes(c), svg: clockSVG(c.size, now), from: c.value, now, full: now >= c.size, empty: now <= 0, changed: now !== c.value,
          mod, pool, diceText: pool ? `${pool}W6, höchster zählt` : "2W6, niedrigster zählt",
          rolls: p.rolls.filter((r) => r.clockId === c.id).map((r) => {
            const ev = evaluateRoll(r.pool, r.dice);
            return { id: r.id, dice: r.dice.join(" · "), result: ev.crit ? "Kritisch" : String(ev.value), suggested: ev.ticks, ticks: r.ticks };
          }),
          repeating: c.repeating, resetOn: p.resets.includes(c.id)
        };
      }),
      tiers: [0, 1, 2, 3, 4, 5, 6].map((t) => ({ value: t, label: tierLabel(t), selected: t === tier })),
      holds: HOLDS.map((h) => ({ ...h, selected: h.id === hold })),
      changedBase: tier !== f.tier || hold !== f.hold,
      deltas: [-3, -2, -1, 0, 1, 2, 3].map((n) => ({ n, label: n ? signed(n) : "bleibt", selected: n === p.delta })),
      wars: enemies.filter((x) => war(f.id, x.id)?.on ?? f.atWarWith.includes(x.id)).map((x) => ({ id: x.id, name: x.name, fresh: !f.atWarWith.includes(x.id) })),
      ended: enemies.filter((x) => f.atWarWith.includes(x.id) && war(f.id, x.id)?.on === false).map((x) => ({ id: x.id, name: x.name })),
      enemies: enemies.filter((x) => !f.atWarWith.includes(x.id)).sort(byName).map((x) => ({ id: x.id, name: x.name }))
    };
  }

  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    this.element.addEventListener("input", (ev) => {
      if (ev.target.name !== "search") return;
      this.search = ev.target.value;
      this.render({ parts: ["main"] });
    });
    this.element.addEventListener("change", (ev) => {
      const el = ev.target, { field, faction, clock, roll } = el.dataset;
      if (el.name === "date") return change("date", { value: el.value });
      if (el.name === "mod") { this.mods[clock] = Math.trunc(Number(el.value)) || 0; return this.render({ parts: ["main"] }); }
      if (roll) return change("ticks", { id: faction, rollId: roll, value: el.value });
      if (!field) return;
      const value = el.type === "checkbox" ? el.checked : ["tier", "delta"].includes(field) ? Number(el.value) : el.value;
      change("set", { id: faction, field, value });
    });
    // Leaving a text field saves and redraws. Between press and release of a button that would swallow the click.
    this.element.addEventListener("pointerdown", () => { this._pressed = true; }, true);
    this._release = () => setTimeout(() => {
      this._pressed = false;
      if (this._stale) this.#refresh();
    });
    for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, this._release, true);
    this._hook = Hooks.on(`${MOD}.changed`, () => this.#refresh());
  }

  #refresh() {
    this._stale = this._pressed;
    if (!this._pressed && this.rendered) this.render();
  }

  /** Bring a newly opened card into view. */
  async _onRender(context, options) {
    await super._onRender(context, options);
    const card = this.element.querySelector(".bitdf-play.is-open"), id = card?.dataset.card ?? null;
    if (id && id !== this._shown) {
      const box = card.closest(".bitdf-page").getBoundingClientRect(), { top } = card.getBoundingClientRect();
      if (top < box.top || top > box.bottom - 250) card.scrollIntoView({ block: "start" });
      if (document.activeElement === document.body) card.querySelector(".bitdf-head").focus({ preventScroll: true });
    }
    this._shown = id;
  }

  _onClose(options) {
    super._onClose(options);
    for (const type of ["pointerup", "pointercancel"]) window.removeEventListener(type, this._release, true);
    this._pressed = this._stale = false;
    this._shown = null;
    Hooks.off(`${MOD}.changed`, this._hook);
  }

  static #filter(ev, t) {
    const id = t.dataset.filter;
    if (!this.filters.delete(id)) this.filters.add(id);
    this.render({ parts: ["main"] });
  }

  static #clearFilters() {
    this.filters.clear();
    this.search = "";
    this.element.querySelector("[name=search]").value = "";
    this.render({ parts: ["main"] });
  }

  static async #goto(ev, t) {
    this.element.querySelector("[data-application-part=main]").scrollTop = 0;   // a new step starts at the top
    await change("step", { value: Number(t.dataset.step) });
  }

  /** Secret roll: nothing is sent to the chat. */
  static async #roll(ev, t) {
    const { faction: id, clock: clockId } = t.dataset;
    const f = getState().factions.find((x) => x.id === id);
    if (!f) return;
    const pool = Math.max(0, effective(f).tier + (this.mods[clockId] ?? 0));
    const roll = await new Roll(`${diceToRoll(pool)}d6`).evaluate();
    await change("roll", { id, clockId, pool, dice: roll.dice[0].results.map((r) => r.result) });
  }

  /** Only planned: the clock is created when the round is finished. */
  static async #newClock(ev, t) {
    const field = (name) => this.element.querySelector(`[name=${name}]`);
    const value = { name: field("clockName").value, size: Number(field("clockSize").value), visible: field("clockVisible").checked };
    if (await change("newClock", { id: t.dataset.faction, value }) === undefined) return;
    if (field("clockName")) { field("clockName").value = ""; field("clockVisible").checked = false; }
  }

  static async #weaken(ev, t) {
    const id = t.dataset.faction, f = getState().factions.find((x) => x.id === id), p = normalizeDraft(getState())?.parts[id];
    if (!f || !p) return;
    const next = reduceHold({ tier: p.tier ?? f.tier, hold: p.hold ?? f.hold });
    await change("set", { id, field: "tier", value: next.tier });
    await change("set", { id, field: "hold", value: next.hold });
  }

  static async #addOther() {
    const id = this.element.querySelector("[name=other]").value;
    if (id) await change("other", { id });
  }

  static async #addWar(ev, t) {
    const b = t.parentElement.querySelector("[name=enemy]").value;
    if (b) await change("war", { id: t.dataset.faction, b, on: true });
  }

  static async #discard() {
    if (await confirmDialog("Runde verwerfen", "<p>Alle Eingaben dieser Fraktionsrunde verwerfen? An den Fraktionen ändert sich nichts.</p>", { yes: "Verwerfen" })
      && await change("discard") !== undefined) this.close();
  }

  static async #finish() {
    if (!(await confirmDialog("Runde abschließen", "<p>Alle Änderungen jetzt übernehmen? Was unter „Spieler sehen“ steht, wird sofort sichtbar.</p>", { yes: "Abschließen" }))) return;
    const summary = roundSummary(getState(), env, viewOptions());
    const round = await tryCommit("finishRound");
    if (round === undefined) return;
    this.close();
    ui.notifications.info(`Fraktionen: Runde ${round} ist abgeschlossen.`);
    try {
      const page = await writeJournal(round, summary);
      await tryCommit("setUndoJournal", { uuid: page.uuid });
    } catch (err) {
      console.error(`${MOD} |`, err);
      ui.notifications.error("Fraktionen: Die Runde ist gespeichert, aber die Journalseite konnte nicht angelegt werden.");
    }
  }
}

/** One private page per round in a journal that only GMs can open. */
async function writeJournal(round, { players, gmOnly }) {
  const { NONE } = CONST.DOCUMENT_OWNERSHIP_LEVELS;
  const journal = game.journal.find((j) => j.getFlag(MOD, "rounds"))
    ?? await JournalEntry.create({ name: "Fraktionsrunden (SL)", ownership: { default: NONE }, flags: { [MOD]: { rounds: true } } });
  const block = (title, rows) => `<h2>${title}</h2>${rows.length ? `<ul>${rows.map((x) => `<li>${x.endsWith(FULL) ? `<strong>${esc(x)}</strong>` : esc(x)}</li>`).join("")}</ul>` : "<p>–</p>"}`;
  const [page] = await journal.createEmbeddedDocuments("JournalEntryPage", [{
    name: `Runde ${round}`, type: "text", ownership: { default: NONE }, sort: round * 1000,
    text: { format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML, content: block("Spieler sehen", players) + block("Nur SL", gmOnly) }
  }]);
  return page;
}

let app = null;
export async function openRound() {
  if (!game.user.isGM) return null;
  if (!getState().draft && await change("start") === undefined) return null;
  app ??= new RoundApp();
  app.render({ force: true });
  return app;
}

export async function undoLastRound() {
  const state = getState();
  if (!state.undo) return;
  const lost = [];
  if (changedSinceRound(state)) lost.push("Seit dieser Runde wurden weitere Änderungen gemacht. <strong>Auch sie gehen verloren.</strong>");
  if (state.draft) lost.push("Die gerade begonnene neue Runde wird <strong>verworfen</strong>.");
  const ok = await confirmDialog("Letzte Runde rückgängig", `<p>Runde ${state.round} zurücknehmen? Danach gilt wieder der Stand davor, und du kannst die Runde weiter bearbeiten.</p>${lost.map((x) => `<p class="bitdf-errors">${x}</p>`).join("")}`, { yes: "Rückgängig machen" });
  if (!ok) return;
  const page = state.undo.journalUuid;
  if (await tryCommit("undoRound") === undefined) return;
  const doc = page ? await fromUuid(page).catch(() => null) : null;
  await doc?.update({ name: `${doc.name} (rückgängig gemacht)` });
  ui.notifications.info("Fraktionen: Die letzte Runde wurde rückgängig gemacht.");
}
