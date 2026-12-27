import { MOD } from "./data.mjs";
import { openDetail } from "./detail-app.mjs";
import { openOverview } from "./overview-app.mjs";
import { registerRulebookLinks } from "./rulebook.mjs";
import { openSetup } from "./setup-app.mjs";
import { getState, getView, initializeData, invalidate, registerSocket } from "./store.mjs";
import { exportState } from "./transfer.mjs";
import { importWithPreview } from "./transfer-ui.mjs";
import { addEntry } from "./ui-common.mjs";

Hooks.once("init", () => {
  const reg = (key, data) => game.settings.register(MOD, key, data);
  reg("data", { scope: "world", config: false, type: Object, default: {}, onChange: invalidate });
  reg("setupDone", { scope: "world", config: false, type: Boolean, default: false, onChange: invalidate });
  reg("showTier", {
    name: "Tier und Hold für Spieler", hint: "Spieler sehen Tier und Hold aufgedeckter Fraktionen.",
    scope: "world", config: true, type: Boolean, default: true, onChange: invalidate
  });
  reg("rulebookUuid", {
    name: "Regelbuch: UUID der PDF-Seite",
    hint: "UUID der PDF-Journalseite. Leer: Die Einstellung aus dem Score-Wizard (bitd-score) wird verwendet, falls er aktiv ist; sonst gibt es keine 📖-Links.",
    scope: "world", config: true, type: String, default: "", onChange: invalidate
  });
  reg("rulebookOffset", {
    name: "Regelbuch: Seitenversatz", hint: "PDF-Seite = gedruckte Seite + Versatz. Gilt nur zusammen mit einer eigenen UUID.",
    scope: "world", config: true, type: Number, default: 8
  });
  reg("rulebookOpen", {
    name: "Regelbuch öffnen in", scope: "client", config: true, type: String, default: "foundry",
    choices: { foundry: "Foundry (Journal / PDF Pager)", tab: "Neuer Browser-Tab" }
  });
});

function requireGM() {
  if (!game.user.isGM) throw new Error("Fraktionen: Nur für die SL.");
}

Hooks.once("ready", async () => {
  registerSocket();
  registerRulebookLinks();
  game.modules.get(MOD).api = {
    open: (factionId) => (factionId ? openDetail(factionId) : openOverview()),
    addEntry: async (data) => { requireGM(); return addEntry(data); },
    getFactions: () => getView().factions,
    exportData: () => { requireGM(); return exportState(getState()); },
    importData: async (json, options) => { requireGM(); return importWithPreview(json, options); }
  };
  try {
    await initializeData();
    if (game.user === game.users.activeGM && !game.settings.get(MOD, "setupDone")) openSetup();
  } catch (err) {
    console.error(`${MOD} |`, err);
    if (game.user.isGM) ui.notifications.error(`Fraktionen: ${err.message}`, { permanent: true });
  }
});

Hooks.on("renderJournalDirectory", (app, html) => {
  const root = html instanceof HTMLElement ? html : html[0];
  const header = root?.querySelector(".header-actions, .directory-header .action-buttons");
  if (!header || header.querySelector(".bitdf-open")) return;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "bitdf-open";
  btn.innerHTML = `<i class="fa-solid fa-people-group"></i> Fraktionen`;
  btn.addEventListener("click", () => openOverview());
  header.append(btn);
});

Hooks.on("getSceneControlButtons", (controls) => {
  const tools = controls.tokens?.tools;
  if (!tools) return;
  tools.bitdFactions = {
    name: "bitdFactions", title: "Fraktionen", icon: "fa-solid fa-people-group",
    order: Object.keys(tools).length + 1, button: true, visible: true, onChange: () => openOverview()
  };
});
