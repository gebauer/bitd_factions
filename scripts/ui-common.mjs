/* Shared helpers for the windows. */
import { leakedNames } from "./model.mjs";
import { commit, getState, tryCommit } from "./store.mjs";

const { DialogV2 } = foundry.applications.api;
export const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

/**
 * Open a DialogV2 ("confirm", "prompt" or "wait"). Escape all user text in html first.
 * Foundry only accepts a plain div without attributes as content, so our class sits on
 * an inner element. If the element is refused all the same, pass the HTML as text.
 */
async function openDialog(kind, title, html, options, width = 480) {
  const inner = `<div class="bitdf-dialog">${html}</div>`;
  const open = (content) => DialogV2[kind]({
    classes: ["bitdf", "bitdf-dlg"], window: { title }, position: { width }, rejectClose: false, modal: true, ...options, content
  });
  try {
    const div = document.createElement("div");
    div.innerHTML = inner;
    return await open(div);
  } catch (err) {
    console.warn("bitd_factions | Dialog als Element abgelehnt, neuer Versuch als Text.", err);
  }
  try { return await open(inner); }
  catch (err) {
    console.error("bitd_factions |", err);
    ui.notifications.error(`Fraktionen: Der Dialog „${title}“ ließ sich nicht öffnen: ${err.message}`);
    return null;
  }
}

export const confirmDialog = (title, html, { yes = "Ja", no = "Abbrechen" } = {}) =>
  openDialog("confirm", title, html, { yes: { label: yes, default: false }, no: { label: no, default: true } });

/** Form dialog. Resolves to read(form.elements), or null if it was closed. */
export const formDialog = (title, html, read, { ok = "Speichern", width = 480 } = {}) =>
  openDialog("prompt", title, html, { ok: { label: ok, callback: (ev, button) => read(button.form.elements) } }, width);

/** ADR-0006: after a status change, offer to reveal the hidden factions involved. */
export async function askReveal(ids) {
  const hidden = getState().factions.filter((f) => ids.includes(f.id) && !f.visible && !f.archived);
  if (!hidden.length) return;
  const rows = hidden.map((f) => `<label class="bitdf-check"><input type="checkbox" name="reveal" value="${esc(f.id)}" ${hidden.length === 1 ? "checked" : ""}> ${esc(f.name)}</label>`).join("");
  const text = `<p>Der Status einer verdeckten Fraktion hat sich geändert. Beim Aufdecken sehen die Spieler Status und bisherige Einträge.</p>${rows}`;
  const picked = await openDialog("wait", "Fraktion jetzt aufdecken?", text, {
    buttons: [
      { action: "yes", label: "Aufdecken", callback: (ev, button) => [...button.form.querySelectorAll("[name=reveal]:checked")].map((i) => i.value) },
      { action: "no", label: "Verdeckt lassen", default: true, callback: () => [] }
    ]
  });
  for (const id of Array.isArray(picked) ? picked : []) await tryCommit("updateFaction", { id, patch: { visible: true } });
}

/** True if the text is fine or the GM accepts that it names a hidden faction. */
export async function confirmLeaks(factionIds, playerText) {
  const names = leakedNames(getState(), factionIds, playerText);
  if (!names.length) return true;
  return !!(await confirmDialog("Verdeckte Fraktion im Gerücht", `<p>Der Spielertext nennt verdeckte Fraktionen: <strong>${names.map(esc).join(", ")}</strong>.</p><p>Trotzdem speichern?</p>`, { yes: "Trotzdem speichern" }));
}

/** Log entry with all checks: warning about hidden names, then the reveal question. */
export async function addEntry(data) {
  const state = getState();
  const refs = [...(data.changes ?? []).map((c) => c.faction ?? c.factionId), ...(data.factionIds ?? [])];
  const ids = refs.map((r) => state.factions.find((f) => f.id === r || f.name.toLowerCase() === String(r).trim().toLowerCase())?.id).filter(Boolean);
  if (!(await confirmLeaks(ids, data.playerText))) return null;
  const id = await commit("addEntry", data);
  const entry = getState().log.find((e) => e.id === id);
  if (entry?.changes.length) await askReveal(entry.changes.map((c) => c.factionId));
  return id;
}

/** Same element after a re-render: identified by tag, name and data attributes. */
const keyOf = (el) => `${el.tagName}|${el.name ?? ""}|${JSON.stringify(el.dataset)}`;
const isText = (el) => el.matches("textarea, input:not([type=checkbox], [type=radio], [type=file])");

/**
 * Keeps focus, cursor, half-typed text, forms marked [data-keep] and open
 * <details> across a re-render. Scrolling is handled by PARTS.scrollable.
 */
export const KeepState = (Base) => class extends Base {
  _preSyncPartState(partId, newElement, priorElement, state) {
    super._preSyncPartState(partId, newElement, priorElement, state);
    const kept = (state.bitdf = { values: new Map(), open: new Map(), focus: null });
    for (const el of priorElement.querySelectorAll("[data-keep] :is(input, select, textarea)")) kept.values.set(keyOf(el), el.type === "checkbox" ? el.checked : el.value);
    for (const el of priorElement.querySelectorAll("details")) kept.open.set(keyOf(el), el.open);
    const a = document.activeElement;
    if (a && priorElement.contains(a)) kept.focus = { key: keyOf(a), text: isText(a) ? a.value : null, start: a.selectionStart, end: a.selectionEnd };
  }
  _syncPartState(partId, newElement, priorElement, state) {
    super._syncPartState(partId, newElement, priorElement, state);
    const kept = state.bitdf;
    if (!kept) return;
    for (const el of newElement.querySelectorAll("details")) if (kept.open.has(keyOf(el))) el.open = kept.open.get(keyOf(el));
    for (const el of newElement.querySelectorAll("[data-keep] :is(input, select, textarea)")) {
      const v = kept.values.get(keyOf(el));
      if (v === undefined) continue;
      if (el.type === "checkbox") el.checked = v; else el.value = v;
    }
    if (!kept.focus) return;
    const el = [...newElement.querySelectorAll("button, input, select, textarea, summary, a")].find((x) => keyOf(x) === kept.focus.key);
    if (!el) return;
    if (kept.focus.text !== null) el.value = kept.focus.text;
    el.focus({ preventScroll: true });
    try { el.setSelectionRange(kept.focus.start, kept.focus.end); } catch { /* not every field supports this */ }
  }
};

/** Right click on a clock takes one segment back. Left click is a normal action. */
export function bindClockRightClick(root) {
  root.addEventListener("contextmenu", (ev) => {
    const t = ev.target.closest("[data-action=tick]");
    if (!t) return;
    ev.preventDefault();
    tryCommit("tickClock", { factionId: t.dataset.faction, clockId: t.dataset.clock, delta: -1 });
  });
}
export const tick = (ev, t) => tryCommit("tickClock", { factionId: t.dataset.faction, clockId: t.dataset.clock, delta: 1 });
export const toggleVisible = (ev, t) => {
  const f = getState().factions.find((x) => x.id === t.dataset.faction);
  return f && tryCommit("updateFaction", { id: f.id, patch: { visible: !f.visible } });
};
/** Campaign-wide star for the factions that matter most. */
export const toggleFavorite = (ev, t) => {
  const f = getState().factions.find((x) => x.id === t.dataset.faction);
  return f && tryCommit("updateFaction", { id: f.id, patch: { favorite: !f.favorite } });
};
export async function changeStatus(ev, t) {
  try { await addEntry({ changes: [{ faction: t.dataset.faction, delta: Number(t.dataset.delta) }] }); }
  catch (err) { ui.notifications.error(`Fraktionen: ${err.message}`); }
}
