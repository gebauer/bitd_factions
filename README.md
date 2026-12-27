# BitD Fraktionen (Claude)

Foundry-VTT-Modul für *Blades in the Dark*: alle Fraktionen aus dem Regelbuch mit ihrem Status zur Crew, Uhren und Logbuch. Spieler und Beamer sehen, was die Crew weiß. Die SL führt damit die Fraktionsrunde in der Downtime.

- Foundry VTT **v14**, System `blades-in-the-dark`
- Regeln: Grundregelwerk v8.2, nicht Deep Cuts
- Funktioniert allein oder neben dem Score-Wizard (`bitd-score`)

## Installation

In Foundry unter **Add-on Modules → Install Module** diese Manifest-URL einfügen und das Modul danach in der Welt aktivieren:

```
https://github.com/gebauer/bitd_factions/releases/latest/download/module.json
```

> Bis Version 0.1.2 hieß das Modul `bitd-factions`. Für Foundry ist `bitd_factions` ein anderes Modul. Alte Daten zuerst exportieren und dann hier importieren.

## Einrichtung

1. **Ersteinrichtung:** Beim ersten Start fragt das Modul die SL, welche Fraktionen die Crew schon kennt. Bis dahin sind alle verdeckt.
2. **Kompendium:** Fraktionen werden einmal über den Namen mit den Fraktions-Gegenständen der Welt und des Systems verknüpft und bekommen deren Icons. Ändern lässt sich das unter *Fraktion bearbeiten → Aus dem Kompendium*.
3. **Moduleinstellungen:**

| Einstellung | Bedeutung |
|---|---|
| Tier und Hold für Spieler | Ob Spieler Tier und Hold aufgedeckter Fraktionen sehen (Standard: ja) |
| Beamer-Benutzer | Wo „Auf Beamer zeigen“ das Fenster öffnet. Leer: Einstellung aus dem Score-Wizard |
| Regelbuch: UUID | Für 📖-Links: UUID des Journals mit dem PDF oder der PDF-Seite darin. Leer: Einstellung aus dem Score-Wizard |
| Regelbuch: Seitenversatz | PDF-Seite = gedruckte Seite + Versatz; nur mit eigener UUID |
| Regelbuch öffnen in | Foundry oder neuer Browser-Tab |

## Benutzung

**Öffnen:** Knopf „Fraktionen“ im Journal-Verzeichnis oder bei den Token-Werkzeugen links.

**Übersicht:** Ein Klick auf den Namen öffnet Status, Uhren und Logbuch der Fraktion. Die SL sieht zusätzlich verdeckte Fraktionen (gestrichelt), geheime Uhren und untätige Runden. „Spieleransicht“ zeigt genau das, was die Spieler sehen.

**Schnellfilter:** Die Knöpfe unter der Suche filtern nach Kategorie, Status und Merkmalen wie „Im Krieg“ oder „Uhr fast voll“, bei der SL auch „Verdeckt“ und „Untätig“. Mehrere Kategorien oder mehrere Status erweitern die Auswahl, alles andere grenzt sie weiter ein. Der Filter gilt nur für den eigenen Bildschirm.

**Favoriten:** Mit dem Stern markiert die SL die wichtigsten Fraktionen der Kampagne. Sie stehen in ihrer Kategorie oben, lassen sich mit „★ Favoriten“ filtern und werden in der Fraktionsrunde eher vorgeschlagen. Spieler sehen den Stern bei aufgedeckten Fraktionen, können ihn aber nicht ändern.

**Uhren (SL):** Klick +1, Rechtsklick −1. Geheime Uhren haben einen gestrichelten Rand. Jede Uhr ist geheim, bis „Spieler sehen sie“ angehakt ist. Mit „Name für Spieler“ sehen die Spieler nur den Fortschritt und nicht das wahre Ziel.

**Status:** Jede Änderung kommt ins Logbuch. Bei aufgedeckten Fraktionen sehen die Spieler sie sofort. Bei verdeckten fragt das Modul, ob sie aufgedeckt werden sollen.

**Nach dem Score:** ändert den Status mehrerer Fraktionen mit einem gemeinsamen Eintrag.

**Fraktionsrunde:** führt durch die Downtime der Fraktionen. Bei der Auswahl helfen Vorschläge, Favoriten, Suche und Schnellfilter. Danach hat jede Fraktion eine Karte:

- *Was tun sie?* Bis zu zwei Manöver und Einzelheiten
- *Wie weit bringt sie das?* Uhren mit + und − oder mit einem Wurf auf den Tier bewegen; das Ergebnis lässt sich ändern. Neue Uhren lassen sich hier vormerken; sie entstehen beim Abschluss der Runde
- *Was hört die Crew?* Gerücht und Quelle. Mit „bleibt geheim“ landet es nur in der SL-Notiz
- *Weitere Folgen:* Tier, Hold, Status, Krieg und Notiz

Alles ist optional. „Erledigt“ klappt die Karte auf eine Zeile zusammen und öffnet die nächste. Die Würfe erscheinen nicht im Chat. Die Runde lässt sich unterbrechen. Erst der Abschluss ändert etwas. Davor zeigt die Zusammenfassung getrennt, was Spieler sehen und was nur die SL sieht, und hebt volle Uhren hervor. Zu jeder Runde entsteht eine Seite im privaten Journal „Fraktionsrunden (SL)“.

**Letzte Runde rückgängig:** stellt den Stand vor dem letzten Abschluss wieder her. Spätere Änderungen gehen dabei verloren; das Modul warnt vorher.

**Auf Beamer zeigen:** öffnet beim Beamer-Benutzer die Übersicht oder die gerade offene Fraktion. „Beamer schließen“ schließt die Fenster dort wieder.

## Geheimhaltung

„Geheim“ heißt: in der Oberfläche verborgen. Foundry schickt Weltdaten an alle verbundenen Browser. Wer die Browser-Konsole benutzt, kann verdeckte Fraktionen, geheime Uhren und SL-Notizen auslesen.

## Export und Import

Export und Import stehen in der Übersicht. Vor dem Import zeigt eine Vorschau alle Änderungen und Hinweise. Enthält die Datei Fehler, wird nichts geändert.

- **Zusammenführen:** ändert nur, was in der Datei steht.
- **Alles ersetzen:** ersetzt alle Daten. Vorher wird automatisch eine Sicherung heruntergeladen.

Fraktionen werden zuerst über `id`, dann über `name` zugeordnet (Groß- und Kleinschreibung egal). Für den Stand einer laufenden Kampagne reicht eine kurze Datei:

```json
{
  "round": 3,
  "factions": [
    { "name": "The Crows", "status": -1, "visible": true,
      "clocks": [{ "name": "Tier-Aufstieg", "value": 2, "visible": true }] },
    { "name": "Lambent Circle", "category": "custom", "tier": 1, "hold": "weak", "status": 1 }
  ],
  "log": [
    { "round": 2, "date": "3. Mendar",
      "changes": [{ "faction": "The Crows", "from": 0, "to": -1 }],
      "playerText": "Die Crows geben euch die Schuld.", "gmNote": "Sie haben recht." }
  ]
}
```

| Feld der Fraktion | Werte |
|---|---|
| `name` oder `id` | mindestens eines davon |
| `category` | `underworld`, `institution`, `labor`, `fringe`, `custom` |
| `tier`, `hold` | 0 bis 6; `strong` oder `weak` (Grundwerte ohne Krieg) |
| `status` | −3 bis 3 |
| `visible`, `archived`, `favorite` | `true` oder `false` |
| `atWarWith` | Liste von Namen oder ids |
| `lastActiveRound`, `page` | ganze Zahlen |
| `img`, `journalUuid`, `itemUuid`, `gmNotes` | Text |
| `clocks` | `name`, `playerName`, `size` (4, 6, 8, 10, 12), `value`, `visible`, `active`, `repeating`, `timesFilled` |

## API für Makros und andere Module

```js
const api = game.modules.get("bitd_factions").api;
api.open();                     // Übersicht
api.open("the-crows");          // eine Fraktion
api.getFactions();              // für Spieler gefiltert

// Nur SL:
api.openRound();
api.showOnBeamer("the-crows");  // ohne id: Übersicht
api.addEntry({ changes: [{ faction: "The Crows", delta: -1 }], playerText: "…", gmNote: "…", date: "", source: "score" });
api.exportData();               // JSON-Text
api.importData(json, { mode: "merge" });   // mit Vorschau
```

## Entwicklung

Kein Build-Schritt, keine Abhängigkeiten. Tests der Regeln und Daten mit `npm test` (Node 22).

Release: Version in `module.json` erhöhen, committen, dann:

```sh
git archive --format=zip -o bitd_factions.zip HEAD module.json README.md scripts styles templates fonts
gh release create vX.Y.Z module.json bitd_factions.zip
```

Die Entscheidungen stehen in [docs/adr](docs/adr/README.md).

## Rechtliches

Inoffizielles Fan-Modul. Es enthält keine Texte aus dem Regelbuch. Hintergrundtexte und Icons kommen zur Laufzeit aus dem installierten System. Die Schriften Alegreya, Alegreya SC und Oswald stehen unter der SIL Open Font License (Lizenztexte in `fonts/`).
