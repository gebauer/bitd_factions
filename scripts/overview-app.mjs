import { CATEGORIES, HOLDS, MOD, tierLabel } from "./data.mjs";
import { ruleLink } from "./rulebook.mjs";
import { clearBeamer, showOnBeamer } from "./beamer.mjs";
import { getState, getView, preview, tryCommit } from "./store.mjs";
import { linkByName } from "./compendium.mjs";
import { openQuick } from "./quick-app.mjs";
import { openRound, undoLastRound } from "./round-app.mjs";
import { KeepState, bindClockRightClick, changeStatus, formDialog, tick, toggleFavorite, toggleVisible } from "./ui-common.mjs";
import { SORTS, buildOverview, filterGroups } from "./views.mjs";
import { openDetail } from "./detail-app.mjs";
import { openSetup } from "./setup-app.mjs";
import { exportToFile, importDialog } from "./transfer-ui.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Overview for players, projector and GM. */
export class OverviewApp extends KeepState(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    id: "bitd_factions-overview",
    classes: ["bitdf", "bitdf-overview"],
    window: { title: "Fraktionen", icon: "fa-solid fa-people-group", resizable: true },
    position: { width: 1120, height: 820 },
    actions: {
      open: (ev, t) => openDetail(t.dataset.faction),
      tick, toggleVisible, toggleFavorite, changeStatus,
      preview: () => preview.toggle(),
      archived: OverviewApp.#archived,
      filter: OverviewApp.#filter,
      clearFilters: OverviewApp.#clearFilters,
      add: OverviewApp.#add,
      exportData: () => exportToFile(),
      importData: () => importDialog(),
      setup: () => openSetup(),
      round: () => openRound(),
      quick: () => openQuick(),
      undo: () => undoLastRound(),
      beamer: () => showOnBeamer(),
      beamerOff: () => clearBeamer()
    }
  };

  static PARTS = {
    toolbar: { template: `modules/${MOD}/templates/overview-toolbar.hbs` },
    list: { template: `modules/${MOD}/templates/overview-list.hbs`, scrollable: [""] }
  };

  search = "";
  sort = "name";
  showArchived = false;
  /** Ids of the active quick filters. */
  filters = new Set();

  async _prepareContext() {
    const view = getView();
    const ctx = buildOverview(view, this);
    return {
      ...ctx, search: this.search, showArchived: this.showArchived, filterGroups: filterGroups(view, this.filters), filtered: this.filters.size > 0,
      isGM: game.user.isGM, hasDraft: view.gm && !!getState().draft, hasUndo: view.gm && !!getState().undo, preview: preview.on,
      needsSetup: game.user.isGM && !game.settings.get(MOD, "setupDone"),
      sorts: Object.entries(SORTS).filter(([id]) => id !== "tier" || view.showTier).map(([id, s]) => ({ id, label: s.label, selected: id === this.sort })),
      warRule: ruleLink(ctx.warPage)
    };
  }

  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    this.element.addEventListener("input", (ev) => {
      if (ev.target.name !== "search") return;
      this.search = ev.target.value;
      this.render({ parts: ["list"] });
    });
    this.element.addEventListener("change", (ev) => {
      if (ev.target.name !== "sort") return;
      this.sort = ev.target.value;
      this.render({ parts: ["list"] });
    });
    bindClockRightClick(this.element);
    this._hook = Hooks.on(`${MOD}.changed`, () => { if (this.rendered) this.render(); });
  }

  _onClose(options) {
    super._onClose(options);
    Hooks.off(`${MOD}.changed`, this._hook);
  }

  static #filter(ev, t) {
    const id = t.dataset.filter;
    if (!this.filters.delete(id)) this.filters.add(id);
    this.render();
  }

  static #clearFilters() {
    this.filters.clear();
    this.render();
  }

  static #archived() {
    this.showArchived = !this.showArchived;
    this.render();
  }

  static async #add() {
    const data = await formDialog("Neue Fraktion", `
      <label>Name <input type="text" name="fname" maxlength="200" required autofocus></label>
      <label>Kategorie <select name="category">${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === "custom" ? "selected" : ""}>${c.label}</option>`).join("")}</select></label>
      <label>Tier <select name="tier">${[0, 1, 2, 3, 4, 5, 6].map((t) => `<option value="${t}">${tierLabel(t)}</option>`).join("")}</select></label>
      <label>Hold <select name="hold">${HOLDS.map((h) => `<option value="${h.id}">${h.label}</option>`).join("")}</select></label>
      <p class="bitdf-hint">Neue Fraktionen sind zuerst verdeckt.</p>`,
    (el) => ({ name: el.fname.value, category: el.category.value, tier: Number(el.tier.value), hold: el.hold.value }), { ok: "Anlegen" });
    if (!data) return;
    const id = await tryCommit("addFaction", { data });
    if (!id) return;
    // Make sure the new faction isn't filtered out of the list.
    this.search = "";
    this.filters.clear();
    const box = this.element?.querySelector("[name=search]");
    if (box) box.value = "";
    if (this.rendered) this.render();
    await linkByName().catch((err) => console.warn(`${MOD} |`, err));
    openDetail(id);
  }
}

let app = null;
export function openOverview() {
  if (!app) {
    // Players and the projector get a large window straight away.
    const big = !game.user.isGM;
    app = new OverviewApp(big ? { position: { width: Math.min(1840, window.innerWidth - 60), height: window.innerHeight - 60 } } : {});
  }
  app.render({ force: true });
  return app;
}
export const closeOverview = () => (app?.rendered ? app.close() : null);
