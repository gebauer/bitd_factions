export const MOD = "bitd_factions";
/** Id up to version 0.1.2. Exports from those versions can still be imported. */
export const OLD_MOD = "bitd-factions";

export const CATEGORIES = [
  { id: "underworld", label: "Unterwelt" },
  { id: "institution", label: "Institutionen" },
  { id: "labor", label: "Arbeit & Handel" },
  { id: "fringe", label: "Randgruppen" },
  { id: "custom", label: "Eigene Fraktionen" }
];

export const HOLDS = [{ id: "strong", label: "stark" }, { id: "weak", label: "schwach" }];

export const SOURCES = { score: "Score", round: "Fraktionsrunde", manual: "Eintrag der SL", import: "Import" };

export const CLOCK_SIZES = [4, 6, 8, 10, 12];

export const STATUS_LABELS = {
  3: "Verbündet", 2: "Freundlich", 1: "Hilfreich", 0: "Neutral", "-1": "Störend", "-2": "Feindlich", "-3": "Krieg"
};

/** Printed page numbers in the core rulebook. */
export const PAGES = { clocks: 17, fortune: 34, tier: 44, hold: 45, status: 46, downtime: 158, list: 282 };

const ROMAN = ["0", "I", "II", "III", "IV", "V", "VI"];
export const tierLabel = (t) => ROMAN[t] ?? String(t);
export const holdLabel = (h) => HOLDS.find((x) => x.id === h)?.label ?? "";
export const statusLabel = (s) => STATUS_LABELS[s] ?? "";
/** Signed number with a real minus sign: +2, 0, −1. */
export const signed = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");

export const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** [name, category, tier, hold, public at start, page, [[clock, size, repeating?]]] – section 8 of the task file. */
const SEED = [
  // Underworld
  ["The Hive", "underworld", 4, "strong", false, 291, [["Schmuggelmarkt beherrschen", 8], ["Rorics Mord rächen", 6]]],
  ["The Unseen", "underworld", 4, "strong", false, 297, [["Spirit Wardens unterwandern", 8], ["In andere Städte ausbreiten", 8]]],
  ["The Circle of Flame", "underworld", 3, "strong", false, 286, [["Alle Artefakte Kotars beschaffen", 8]]],
  ["Lord Scurlock", "underworld", 3, "strong", false, 294, [["Schuld bei Setarra begleichen", 12], ["Arkane Geheimnisse erlangen", 6, true]]],
  ["The Silver Nails", "underworld", 3, "strong", true, 295, [["Geister im Lost District vernichten", 8], ["Lost District kontrollieren", 8]]],
  ["The Billhooks", "underworld", 2, "weak", true, 285, [["Magistrate einschüchtern, Begnadigungen erzwingen", 8]]],
  ["The Crows", "underworld", 2, "weak", true, 287, [["Crow's Foot zurückgewinnen", 6], ["Tier-Aufstieg", 6]]],
  ["The Dimmer Sisters", "underworld", 2, "strong", true, 288, [["Geisterhandel beherrschen", 6], ["Arkane Geheimnisse erlangen", 4, true]]],
  ["The Gray Cloaks", "underworld", 2, "strong", true, 290, [["Six Towers als Revier sichern", 8], ["Rauswurf rächen", 8]]],
  ["The Grinders", "underworld", 2, "weak", true, 290, [["Mannschaft anheuern, Kriegsschiff stehlen", 12], ["Kriegskasse füllen", 12]]],
  ["The Lampblacks", "underworld", 2, "weak", true, 291, [["Red Sashes vernichten", 8], ["Ward Boss von Crow's Foot werden", 8]]],
  ["The Red Sashes", "underworld", 2, "weak", true, 294, [["Lampblacks vernichten", 8], ["Ward Boss von Crow's Foot werden", 8]]],
  ["The Wraiths", "underworld", 2, "weak", false, 297, [["Meisterdiebe anwerben", 8], ["Arkanen Verbündeten gewinnen", 6]]],
  ["The Fog Hounds", "underworld", 1, "weak", true, 289, [["Rivalisierende Schmuggler ausschalten", 8], ["Festen Patron finden", 6]]],
  ["The Lost", "underworld", 1, "weak", true, 292, [["Grausame Arbeitshäuser zerstören", 4, true]]],
  ["Ulf Ironborn", "underworld", 1, "strong", true, 296, [["Gang-Revier erobern", 6], ["Tier-Aufstieg", 4]]],
  // Institutions
  ["Imperial Military", "institution", 6, "strong", true, 284, []],
  ["City Council", "institution", 5, "strong", true, 287, [["Strangford aus dem Rat entfernen", 6], ["Strangford beseitigt Bedrohungen", 8]]],
  ["Leviathan Hunters", "institution", 5, "strong", true, 292, [["Neue Jagdgründe finden", 12], ["Vorräte gehen aus", 12]]],
  ["Ministry of Preservation", "institution", 5, "strong", true, 293, [["Kontrolle über die Leviathan Hunters", 12]]],
  ["Ironhook Prison", "institution", 4, "strong", true, 284, []],
  ["Sparkwrights", "institution", 4, "strong", true, 295, [["Alternativen Treibstoff entwickeln", 12]]],
  ["Spirit Wardens", "institution", 4, "strong", true, 296, [["Unterwanderer enttarnen", 8]]],
  ["Bluecoats", "institution", 3, "strong", true, 285, [["Mehr Budget und Militärausrüstung beschaffen", 8]]],
  ["Inspectors", "institution", 3, "strong", true, 284, []],
  ["Iruvian Consulate", "institution", 3, "strong", true, 282, []],
  ["Skovlan Consulate", "institution", 3, "weak", true, 282, []],
  ["The Brigade", "institution", 2, "strong", true, 283, []],
  ["Dagger Isles Consulate", "institution", 1, "strong", true, 282, []],
  ["Severosi Consulate", "institution", 1, "strong", true, 282, []],
  // Labor & Trade
  ["The Foundation", "labor", 4, "strong", true, 283, []],
  ["Dockers", "labor", 3, "strong", true, 283, []],
  ["Gondoliers", "labor", 3, "strong", true, 289, [["Geschändete Hollows untersuchen", 8], ["Geisterquellen zerstören", 4, true]]],
  ["Laborers", "labor", 3, "weak", true, 282, []],
  ["Sailors", "labor", 3, "weak", true, 284, []],
  ["Cabbies", "labor", 2, "weak", true, 283, []],
  ["Cyphers", "labor", 2, "strong", true, 283, []],
  ["Ink Rakes", "labor", 2, "weak", true, 284, []],
  ["Rail Jacks", "labor", 2, "weak", true, 284, []],
  ["Servants", "labor", 2, "weak", true, 282, []],
  // The Fringe
  ["The Church of Ecstasy", "fringe", 4, "strong", true, 286, [["Geheimnis des Aufstiegs entschlüsseln", 12], ["The Reconciled vernichten", 12]]],
  ["The Forgotten Gods", "fringe", 3, "weak", false, 283, []],
  ["The Horde", "fringe", 3, "strong", false, 283, []],
  ["The Path of Echoes", "fringe", 3, "strong", false, 284, []],
  ["The Reconciled", "fringe", 3, "strong", false, 293, [["City Council unterwandern", 8], ["Church of Ecstasy unterwandern", 8]]],
  ["Skovlander Refugees", "fringe", 3, "weak", true, 284, []],
  ["Deathlands Scavengers", "fringe", 2, "weak", true, 288, [["Begnadigungen erlangen", 8, true]]],
  ["The Weeping Lady", "fringe", 2, "weak", true, 284, []],
];

/** Fresh copies of all book factions, every one hidden. */
export function seedFactions() {
  return SEED.map(([name, category, tier, hold, , page, clocks]) => {
    const id = slug(name);
    return {
      id, name, category, tier, hold, status: 0, visible: false, archived: false, favorite: false, atWarWith: [],
      lastActiveRound: 0, page, img: null, journalUuid: null, itemUuid: null, gmNotes: "",
      clocks: clocks.map(([label, size, repeating = false], i) => ({
        id: `${id}-${i + 1}`, name: label, playerName: "", size, value: 0,
        visible: false, active: true, repeating, timesFilled: 0
      }))
    };
  });
}

/** Ids of the factions suggested as publicly known (ADR-0024). */
export const suggestedPublicIds = () => SEED.filter((r) => r[4]).map((r) => slug(r[0]));
