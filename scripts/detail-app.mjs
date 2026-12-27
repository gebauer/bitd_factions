import { MOD } from "./data.mjs";
import { showOnBeamer } from "./beamer.mjs";
import { itemInfo, listItems, openItem } from "./compendium.mjs";
import { ruleLink } from "./rulebook.mjs";
import { getPlayerView, getState, getView, tryCommit } from "./store.mjs";
import { KeepState, addEntry, bindClockRightClick, changeStatus, confirmDialog, confirmLeaks, esc, formDialog, tick, toggleFavorite, toggleVisible } from "./ui-common.mjs";
import { buildDetail } from "./views.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** One faction: header, clocks and logbook; for the GM also everything to edit. */
export class DetailApp extends KeepState(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    id: "bitd_factions-detail",
    classes: ["bitdf", "bitdf-detail"],
    window: { title: "Fraktion", icon: "fa-solid fa-book-open", resizable: true },
    position: { width: 760, height: 780 },
    actions: {
      tick, toggleVisible, toggleFavorite, changeStatus,
      addEntry: DetailApp.#addEntry,
      editEntry: DetailApp.#editEntry,
      removeEntry: DetailApp.#removeEntry,
      addClock: DetailApp.#addClock,
      resetClock: (ev, t) => tryCommit("resetClock", { factionId: t.dataset.faction, clockId: t.dataset.clock }),
      removeClock: DetailApp.#removeClock,
      addWar: DetailApp.#addWar,
      endWar: (ev, t) => tryCommit("setWar", { a: t.dataset.faction, b: t.dataset.enemy, on: false }),
      openJournal: DetailApp.#openJournal,
      openItem: DetailApp.#openItem,
      beamer: DetailApp.#beamer
    }
  };

  static PARTS = { main: { template: `modules/${MOD}/templates/detail.hbs`, scrollable: [""] } };

  factionId = null;

  async _prepareContext() {
    const view = getView();
    const ctx = buildDetail(view, this.factionId, { publicLog: view.gm ? getPlayerView().log : [] });
    if (!ctx) return { missing: true };
    if (view.gm) {
      this.items ??= await listItems();
      const current = ctx.edit.itemUuid;
      ctx.items = this.items.map((i) => ({ ...i, selected: i.uuid === current })).sort((a, b) => a.name.localeCompare(b.name));
      ctx.info = await itemInfo(this.factionId);
      // Keep a link visible even if its compendium is switched off.
      if (current && !this.items.some((i) => i.uuid === current)) ctx.items.unshift({ uuid: current, name: "Verknüpfter Gegenstand", source: "nicht gefunden", selected: true });
    }
    return {
      ...ctx,
      rule: { faction: ruleLink(ctx.faction.page), tier: ruleLink(ctx.pages.tier), status: ruleLink(ctx.pages.status), clocks: ruleLink(ctx.pages.clocks) }
    };
  }

  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    this.element.addEventListener("change", (ev) => this.#saveField(ev.target));
    bindClockRightClick(this.element);
    this._hook = Hooks.on(`${MOD}.changed`, () => {
      if (!this.rendered) return;
      if (getView().factions.some((f) => f.id === this.factionId)) this.render(); else this.close();
    });
  }

  _onClose(options) {
    super._onClose(options);
    Hooks.off(`${MOD}.changed`, this._hook);
    this.items = null;   // read the compendiums again next time
  }

  /** Fields with [data-field] are saved as soon as they change. */
  async #saveField(el) {
    const { field, clock, faction } = el.dataset ?? {};
    if (!field) return;
    let value = el.type === "checkbox" ? el.checked : el.value;
    if (["tier", "size", "page"].includes(field)) value = value === "" ? null : Number(value);
    const patch = { [field]: value };
    if (field === "itemUuid") {
      // Bring the new item's image along, unless the GM has set an own one.
      const f = getState().factions.find((x) => x.id === faction), img = (uuid) => this.items?.find((i) => i.uuid === uuid)?.img ?? null;
      if (f && (!f.img || f.img === img(f.itemUuid))) patch.img = img(value);
    }
    const done = clock
      ? await tryCommit("updateClock", { factionId: faction, clockId: clock, patch })
      : await tryCommit("updateFaction", { id: faction, patch });
    if (done === undefined && this.rendered) this.render();   // rejected: show the stored value again
  }

  static async #addEntry(ev, target) {
    const box = target.closest("[data-keep]");
    const el = (name) => box.querySelector(`[name=${name}]`);
    const delta = Number(el("delta").value);
    const id = this.factionId;
    try {
      const entry = await addEntry({
        changes: delta ? [{ faction: id, delta }] : [], factionIds: [id],
        playerText: el("playerText").value, gmNote: el("gmNote").value, date: el("date").value,
        playerVisible: el("playerVisible").checked
      });
      if (!entry) return ui.notifications.info("Fraktionen: Es wurde nichts eingetragen.");
      // The form may have been re-rendered in the meantime, so look the fields up again.
      for (const [n, empty] of [["playerText", ""], ["gmNote", ""], ["delta", "0"]]) {
        const field = this.element?.querySelector(`[data-keep] [name=${n}]`);
        if (field) field.value = empty;
      }
    } catch (err) { ui.notifications.error(`Fraktionen: ${err.message}`); }
  }

  static async #editEntry(ev, target) {
    const e = getState().log.find((x) => x.id === target.dataset.entry);
    if (!e) return;
    const patch = await formDialog("Eintrag bearbeiten", `
      <label>Datum im Spiel <input type="text" name="date" value="${esc(e.date)}"></label>
      <label>Gerücht (Spieler) <textarea name="playerText" rows="4">${esc(e.playerText)}</textarea></label>
      <label>Notiz (nur SL) <textarea name="gmNote" rows="4">${esc(e.gmNote)}</textarea></label>
      ${e.changes.length ? `<p class="bitdf-hint">Einträge mit Statusänderung sehen die Spieler immer, sobald die Fraktion aufgedeckt ist.</p>`
        : `<label class="bitdf-check"><input type="checkbox" name="playerVisible" ${e.playerVisible ? "checked" : ""}> Für Spieler sichtbar</label>`}`,
    (el) => ({ date: el.date.value, playerText: el.playerText.value, gmNote: el.gmNote.value, ...(el.playerVisible ? { playerVisible: el.playerVisible.checked } : {}) }), { width: 560 });
    if (patch && await confirmLeaks(e.factionIds, patch.playerText)) await tryCommit("updateEntry", { id: e.id, patch });
  }

  static async #removeEntry(ev, target) {
    const ok = await confirmDialog("Eintrag löschen", "<p>Diesen Eintrag löschen? Er verschwindet bei allen beteiligten Fraktionen.</p><p>Der aktuelle Status ändert sich dadurch <strong>nicht</strong>.</p>", { yes: "Löschen" });
    if (ok) await tryCommit("removeEntry", { id: target.dataset.entry });
  }

  static async #addClock(ev, target) {
    const box = target.closest("[data-keep]");
    const name = box.querySelector("[name=clockName]");
    const id = await tryCommit("addClock", { factionId: this.factionId, data: { name: name.value, size: Number(box.querySelector("[name=clockSize]").value) } });
    const now = this.element?.querySelector("[name=clockName]");
    if (id && now) now.value = "";
  }

  static async #removeClock(ev, target) {
    const ok = await confirmDialog("Uhr löschen", "<p>Diese Uhr endgültig löschen?</p>", { yes: "Löschen" });
    if (ok) await tryCommit("removeClock", { factionId: target.dataset.faction, clockId: target.dataset.clock });
  }

  static async #addWar(ev, target) {
    const b = this.element.querySelector("[name=enemy]").value;
    if (b) await tryCommit("setWar", { a: this.factionId, b, on: true });
  }

  static #beamer() { showOnBeamer(this.factionId); }
  static #openItem() { return openItem(this.factionId); }

  static async #openJournal() {
    const uuid = getState().factions.find((f) => f.id === this.factionId)?.journalUuid;
    const doc = uuid ? await fromUuid(uuid).catch(() => null) : null;
    if (!doc) return ui.notifications.warn("Fraktionen: Journal nicht gefunden.");
    (doc.parent?.documentName === "JournalEntry" ? doc.parent : doc).sheet?.render(true, { pageId: doc.id });
  }
}

let app = null;
export function openDetail(id) {
  if (!getView().factions.some((f) => f.id === id)) return null;
  // Players and the projector get a large window with large type.
  app ??= new DetailApp(game.user.isGM ? {} : { position: { width: Math.min(1560, window.innerWidth - 120), height: window.innerHeight - 100 } });
  app.factionId = id;
  app.render({ force: true });
  return app;
}
export const closeDetail = () => (app?.rendered ? app.close() : null);
