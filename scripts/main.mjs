import { MOD } from "./data.mjs";
import { registerBeamer, showOnBeamer } from "./beamer.mjs";
import { linkByName } from "./compendium.mjs";
import { closeDetail, openDetail } from "./detail-app.mjs";
import { closeOverview, openOverview } from "./overview-app.mjs";
import { openQuick } from "./quick-app.mjs";
import { openRound } from "./round-app.mjs";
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
  reg("itemsLinked", { scope: "world", config: false, type: Boolean, default: false });
  reg("showTier", {
    name: "Tier und Hold für Spieler", hint: "Spieler sehen Tier und Hold aufgedeckter Fraktionen.",
    scope: "world", config: true, type: Boolean, default: true, onChange: invalidate
  });
  reg("rulebookUuid", {
    name: "Regelbuch: UUID",
    hint: "UUID des Journals mit dem PDF oder der PDF-Seite darin. Leer: Die Einstellung aus dem Score-Wizard (bitd-score) wird verwendet, falls er aktiv ist; sonst gibt es keine 📖-Links.",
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

// The list of users is not available before setup.
Hooks.once("setup", () => {
  const choices = { "": "– wie im Score-Wizard, sonst keiner –" };
  for (const u of game.users) if (!u.isGM) choices[u.id] = u.name;
  game.settings.register(MOD, "beamerUser", {
    name: "Beamer-Benutzer", hint: "Bei diesem Benutzer öffnet „Auf Beamer zeigen“ die Übersicht oder eine Fraktion.",
    scope: "world", config: true, type: String, choices, default: ""
  });
});

function requireGM() {
  if (!game.user.isGM) throw new Error("Fraktionen: Nur für die SL.");
}

Hooks.once("ready", async () => {
  registerSocket();
  registerBeamer({ overview: openOverview, detail: openDetail, close: () => { closeDetail(); closeOverview(); } });
  registerRulebookLinks();
  game.modules.get(MOD).api = {
    open: (factionId) => (factionId ? openDetail(factionId) : openOverview()),
    showOnBeamer: (factionId) => { requireGM(); return showOnBeamer(factionId); },
    openRound: async () => { requireGM(); return openRound(); },
    addEntry: async (data) => { requireGM(); return addEntry(data); },
    getFactions: () => getView().factions,
    exportData: () => { requireGM(); return exportState(getState()); },
    importData: async (json, options) => { requireGM(); return importWithPreview(json, options); }
  };
  try {
    await initializeData();
    // Once per world: icons and links from the system's faction compendium.
    if (game.user === game.users.activeGM && !game.settings.get(MOD, "itemsLinked")) {
      const n = await linkByName();
      await game.settings.set(MOD, "itemsLinked", true);
      if (n) ui.notifications.info(`Fraktionen: ${n} Fraktionen mit dem Kompendium verknüpft.`);
    }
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
  const add = (name, title, icon, visible, open) => {
    tools[name] = { name, title, icon, order: Object.keys(tools).length + 1, button: true, visible, onChange: () => open() };
  };
  add(MOD, "Fraktionen", "fa-solid fa-people-group", true, openOverview);
  add(`${MOD}-round`, "Fraktionsrunde", "fa-solid fa-chess", game.user.isGM, openRound);
  add(`${MOD}-quick`, "Nach dem Score", "fa-solid fa-bolt", game.user.isGM, openQuick);
});
