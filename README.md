# 3D-Printing

## Bambu Lab P2S Setup-Checker (`bambu-p2s-setup-checker-v4.html`)

Single-File-Web-Tool (deutsches UI), das komplett **lokal und offline** im Browser läuft –
JSZip ist eingebettet (vendored), es gibt keine CDN-/Netzwerk-Abhängigkeit.

**Nutzung:** Datei `bambu-p2s-setup-checker-v4.html` direkt im Browser öffnen und eine
Bambu-Studio-`.3mf`-Projektdatei (oder `project_settings.config` als `.json`) per Drag & Drop laden.
`p2s-core.js` muss im selben Verzeichnis liegen.

### Funktionen

- **Analyse & Audit:** parst `.3mf` (Slicer-Settings, Meshes, Plattenbelegung), prüft Layout
  (Cutter-/Purge-/Aux-Lüfter-Zonen, Kollisionen, Kippgefahr) und Slicer-Parameter
  (u. a. Schichthöhe vs. Düse, Volumenstrom-Limit, Flow-Faktor, Retraction, Düsen-/Bett-Temperatur
  vs. erkanntem Material) – mit gewichtigem **Score (0–100)** und **Audit-Report-Export** (HTML).
- **Optimierungs-Modus:** heuristischer Optimierer mit Zielprofilen, Material-Regeln
  (inkl. Temperaturen & Volumenstrom), 2D-Bin-Packing mit Hüll-Kollisionsprüfung, Export der
  optimierten `.3mf` / JSON.
- **Parameter-Guide:** 50 erklärende Einträge (Was/Wirkung/Fehler/Best Practice) mit Tooltips,
  Alias- und Fuzzy-Mapping für Slicer-Keys.

### Aufbau

- `bambu-p2s-setup-checker-v4.html` – Tool (UI + App-Logik, JSZip inline)
- `p2s-core.js` – reine Kernlogik (Geometrie, Layout-Evaluation, Material-Erkennung, Score) ohne DOM;
  wird im Browser als globales Script und in Node für Tests verwendet
- `tests/p2s-core.test.js` – Tests ohne Abhängigkeiten: `node tests/p2s-core.test.js`

### Tests

- Unit-Tests: `node tests/p2s-core.test.js` (31 Checks, keine Abhängigkeiten)
- E2E-Test: `npm i && npx playwright install chromium && node tests/e2e.test.js` –
  lädt `testdata/TreeBowl12.3mf` (11 MB, 80 MB Mesh) in den Checker und prüft Audit, Optimierungs-Modus,
  `.3mf`-Export, fehlende externe Netzwerkanfragen und JS-Konsolenfehler (16 Checks)

### Review-Ergebnis & Optimierungspotenzial

Geprüft: Code-Review, E2E-Lauf (TreeBowl12: Laden ca. 9 s, Score 86/100, Export 12 MB, keine Konsolenfehler,
keine Netzwerkzugriffe) und Sicherheits-Check der `innerHTML`-Stellen (Dateinamen, Objekt- und Parameterwerte werden überall mit `esc()` escaped).

Behoben:
- Reste einer Browser-Erweiterung (`history-jump`-Style/Markup, ProtonPass-Element) aus dem gespeicherten Seitenquelltext entfernt
- Blob-URLs der Vorschaubilder wurden beim Laden einer neuen Datei nicht freigegeben (`URL.revokeObjectURL`)
- `p2s-core.js` wird jetzt relativ eingebunden (vorher Pfad des Browser-„Seite speichern“-Ordners)

Offen / Empfehlungen:
1. **Performance:** Das 80-MB-Mesh wird im Main-Thread geparst (UI friert ca. 9 s ein) – Parsing in einen Web Worker auslagern und Fortschritt anzeigen
2. **Wartbarkeit:** `app`-Script hat ca. 3.400 Zeilen inline – in `p2s-app.js` und `p2s-guide.js` aufteilen, Kernlogik weiter nach `p2s-core.js` verlagern (mehr Unit-Test-Abdeckung für Optimierer/Bin-Packing)
3. **Robustheit:** `Math.min(...array)` bei sehr vielen Objekten (> ca. 100k Argumente) kann einen Stack-Fehler auslösen – durch `reduce` ersetzen
4. **Tests:** `tests/e2e.test.js` um Negativfälle ergänzen (defekte `.3mf`, `.json`-Eingabe, mehrere Platten)
