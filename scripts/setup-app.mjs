import { CATEGORIES, MOD, suggestedPublicIds } from "./data.mjs";
import { getState, tryCommit } from "./store.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** First run: which factions do the players know? (ADR-0024) */
export class SetupApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    id: "bitd-factions-setup",
    classes: ["bitdf", "bitdf-setup"],
    window: { title: "Fraktionen einrichten", icon: "fa-solid fa-eye", resizable: true },
    position: { width: 760, height: 760 },
    actions: { apply: SetupApp.#apply, all: SetupApp.#all, none: SetupApp.#none }
  };

  static PARTS = { main: { template: `modules/${MOD}/templates/setup.hbs`, scrollable: [".bitdf-scroll"] } };

  async _prepareContext() {
    const pub = new Set(suggestedPublicIds());
    const factions = getState().factions.filter((f) => !f.archived);
    return {
      groups: CATEGORIES.map((c) => ({
        label: c.label,
        factions: factions.filter((f) => f.category === c.id).map((f) => ({ id: f.id, name: f.name, checked: f.visible || pub.has(f.id) }))
      })).filter((g) => g.factions.length)
    };
  }

  #boxes() { return [...this.element.querySelectorAll("input[type=checkbox]")]; }
  static #all() { for (const b of this.#boxes()) b.checked = true; }
  static #none() { for (const b of this.#boxes()) b.checked = false; }

  static async #apply() {
    const ids = this.#boxes().filter((b) => b.checked).map((b) => b.value);
    if (await tryCommit("setVisible", { ids }) === undefined) return;
    await game.settings.set(MOD, "setupDone", true);
    ui.notifications.info(`Fraktionen: ${ids.length} Fraktionen sind jetzt für die Spieler sichtbar.`);
    this.close();
  }
}

let app = null;
export function openSetup() {
  app ??= new SetupApp();
  app.render({ force: true });
}
