/* ------------------------------------------------------------------
 * Faction items from the world and its compendiums. Read only (ADR-0020).
 * ------------------------------------------------------------------ */
import { MOD } from "./data.mjs";
import { commit, getState } from "./store.mjs";

const TYPE = "faction";

/** [{ name, uuid, img, source }] – the world's own items first, the system's compendium last. */
export async function listItems() {
  const out = game.items.filter((i) => i.type === TYPE).map((i) => ({ name: i.name, uuid: i.uuid, img: i.img, source: "Welt" }));
  const rank = (p) => (p.metadata.packageType === "world" ? 0 : p.metadata.packageType === "module" ? 1 : 2);
  const packs = game.packs.filter((p) => p.documentName === "Item").sort((a, b) => rank(a) - rank(b));
  for (const pack of packs) {
    try {
      for (const e of await pack.getIndex()) if (e.type === TYPE) out.push({ name: e.name, uuid: e.uuid ?? pack.getUuid(e._id), img: e.img, source: pack.title });
    } catch (err) { console.warn(`${MOD} | Kompendium ${pack.collection} nicht lesbar`, err); }
  }
  return out;
}

/** Link all factions that have no item yet. Returns how many were linked. */
export async function linkByName() {
  const items = await listItems();
  return items.length ? commit("linkItems", { items }) : 0;
}

const FIELDS = [["description", "Beschreibung"], ["situation", "Lage"], ["turf", "Revier"], ["assets", "Mittel"], ["notables", "Wichtige Personen"], ["quirks", "Besonderheiten"], ["allies", "Verbündete"], ["enemies", "Feinde"]];
const plain = (v) => new DOMParser().parseFromString(String(v ?? ""), "text/html").body.textContent.trim();

/** Texts of the linked item, for the GM only. null if there is none. */
export async function itemInfo(factionId) {
  const uuid = getState().factions.find((f) => f.id === factionId)?.itemUuid;
  if (!uuid) return null;
  const item = await fromUuid(uuid).catch(() => null);
  if (!item) return { missing: true };
  return { name: item.name, rows: FIELDS.map(([k, label]) => ({ label, text: plain(item.system?.[k]) })).filter((r) => r.text) };
}

export async function openItem(factionId) {
  const uuid = getState().factions.find((f) => f.id === factionId)?.itemUuid;
  const item = uuid ? await fromUuid(uuid).catch(() => null) : null;
  if (!item) return ui.notifications.warn("Fraktionen: Der verknüpfte Gegenstand wurde nicht gefunden.");
  item.sheet.render(true);
}
