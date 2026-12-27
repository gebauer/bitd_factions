import { MOD, signed, statusLabel } from "./data.mjs";
import { clampStatus } from "./rules.mjs";
import { getState } from "./store.mjs";
import { KeepState, addEntry } from "./ui-common.mjs";
import { byName } from "./views.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Quick entry after a score: one entry for several factions (ADR-0016). */
export class QuickApp extends KeepState(HandlebarsApplicationMixin(ApplicationV2)) {
  static DEFAULT_OPTIONS = {
    id: `${MOD}-quick`,
    classes: ["bitdf", "bitdf-quick"],
    window: { title: "Nach dem Score", icon: "fa-solid fa-bolt", resizable: true },
    position: { width: 640, height: 640 },
    actions: {
      delta: (ev, t) => app.setDelta(t.dataset.faction, Number(t.dataset.delta)),
      remove: (ev, t) => { app.rows.delete(t.dataset.faction); app.render(); },
      save: () => app.save()
    }
  };

  static PARTS = { main: { template: `modules/${MOD}/templates/quick.hbs`, scrollable: [""] } };

  /** faction id → status change */
  rows = new Map();

  setDelta(id, n) {
    this.rows.set(id, Math.max(-6, Math.min(6, Math.trunc(n) || 0)));
    this.render();
  }

  async _prepareContext() {
    const all = getState().factions.filter((f) => !f.archived);
    const byId = new Map(all.map((f) => [f.id, f]));
    for (const id of this.rows.keys()) if (!byId.has(id)) this.rows.delete(id);
    return {
      rows: [...this.rows].map(([id, delta]) => {
        const f = byId.get(id), to = clampStatus(f.status + delta);
        return {
          id, name: f.name, hidden: !f.visible, delta, preview: `${signed(f.status)} → ${signed(to)}`, label: statusLabel(to),
          buttons: [-2, -1, 1].map((n) => ({ n, text: signed(n), on: n === delta }))
        };
      }),
      choices: all.filter((f) => !this.rows.has(f.id)).sort(byName).map((f) => ({ id: f.id, name: f.name + (f.visible ? "" : " (verdeckt)") }))
    };
  }

  _onFirstRender(context, options) {
    super._onFirstRender(context, options);
    this.element.addEventListener("change", (ev) => {
      if (ev.target.name === "add" && ev.target.value) this.setDelta(ev.target.value, -1);
      if (ev.target.name === "custom") this.setDelta(ev.target.dataset.faction, Number(ev.target.value));
    });
    this._hook = Hooks.on(`${MOD}.changed`, () => { if (this.rendered) this.render(); });
  }

  _onClose(options) {
    super._onClose(options);
    Hooks.off(`${MOD}.changed`, this._hook);
  }

  async save() {
    if (!this.rows.size) return ui.notifications.warn("Fraktionen: Bitte zuerst eine Fraktion wählen.");
    const val = (n) => this.element.querySelector(`[name=${n}]`).value;
    try {
      const id = await addEntry({
        changes: [...this.rows].filter(([, d]) => d).map(([faction, delta]) => ({ faction, delta })), factionIds: [...this.rows.keys()],
        playerText: val("playerText"), gmNote: val("gmNote"), date: val("date"), source: "score"
      });
      if (!id) return ui.notifications.info("Fraktionen: Es wurde nichts eingetragen.");
      this.rows.clear();
      ui.notifications.info("Fraktionen: Eintrag gespeichert.");
      this.close();
    } catch (err) { ui.notifications.error(`Fraktionen: ${err.message}`); }
  }
}

let app = null;
export function openQuick() {
  if (!game.user.isGM) return null;
  app ??= new QuickApp();
  app.render({ force: true });
  return app;
}
