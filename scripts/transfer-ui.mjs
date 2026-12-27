import { linkByName } from "./compendium.mjs";
import { MOD } from "./data.mjs";
import { commit, env, getState } from "./store.mjs";
import { exportState, planImport } from "./transfer.mjs";
import { confirmDialog, esc, formDialog } from "./ui-common.mjs";

const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");

export function exportToFile(kind = "export") {
  foundry.utils.saveDataToFile(exportState(getState()), "application/json", `${MOD}-${kind}-${stamp()}.json`);
}

const list = (title, items, cls) => items.length ? `<h4>${title}</h4><ul class="${cls}">${items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : "";

/**
 * Check the data, show a preview, then import everything or nothing.
 * Resolves to true if it was imported.
 */
export async function importWithPreview(json, { mode = "merge" } = {}) {
  const plan = planImport(getState(), json, { mode }, env);
  if (!plan.ok) {
    await formDialog("Import nicht möglich", `<p>Es wurde nichts geändert.</p>${list("Fehler", plan.errors, "bitdf-errors")}`, () => true, { ok: "Schließen", width: 560 });
    return false;
  }
  const ok = await confirmDialog("Import prüfen", `
    <p><strong>${mode === "replace" ? "Alle bisherigen Daten werden ersetzt. Vorher wird eine Sicherung heruntergeladen." : "Die Datei wird mit den bisherigen Daten zusammengeführt."}</strong></p>
    ${list("Änderungen", plan.summary, "")}${list("Hinweise", plan.warnings, "bitdf-errors")}`, { yes: "Importieren" });
  if (!ok) return false;
  if (mode === "replace") exportToFile("sicherung");
  await commit("import", { json: typeof json === "string" ? json : JSON.stringify(json), mode });
  if (mode === "replace") await game.settings.set(MOD, "setupDone", true);
  // Files from before the compendium links have none at all: add them again.
  if (!getState().factions.some((f) => f.itemUuid)) await linkByName().catch((err) => console.warn(`${MOD} |`, err));
  ui.notifications.info("Fraktionen: Import abgeschlossen.");
  return true;
}

export async function importDialog() {
  const input = await formDialog("Fraktionen importieren", `
    <label>JSON-Datei <input type="file" name="file" accept=".json,application/json"></label>
    <label>oder JSON einfügen <textarea name="json" rows="8" class="bitdf-code"></textarea></label>
    <label>Modus <select name="mode"><option value="merge">Zusammenführen</option><option value="replace">Alles ersetzen (mit Sicherung)</option></select></label>`,
  (el) => ({ file: el.file.files[0] ?? null, text: el.json.value, mode: el.mode.value }), { ok: "Prüfen", width: 600 });
  if (!input) return;
  try {
    const json = input.file ? await foundry.utils.readTextFromFile(input.file) : input.text;
    if (json.trim()) await importWithPreview(json, { mode: input.mode });
  } catch (err) { ui.notifications.error(`Fraktionen: ${err.message}`); }
}
