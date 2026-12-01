# 3D-Printing

## Bambu Lab P2S Setup-Checker (`bambu-p2s-setup-checker-v4.html`)

**Eine einzige, eigenständige HTML-Datei** (deutsches UI) – läuft komplett **lokal und offline** im Browser.
JSZip, Kernlogik, Mesh-Scanner (Web Worker) und Styles sind eingebettet; es gibt keine Nachbardateien
und keine CDN-/Netzwerk-Abhängigkeit. Die Datei kann einzeln kopiert, verschickt oder per Doppelklick geöffnet werden.

**Nutzung:** `bambu-p2s-setup-checker-v4.html` im Browser öffnen und eine Bambu-Studio-`.3mf`-Projektdatei
(oder `project_settings.config` als `.json`) per Drag & Drop laden.

### Funktionen

- **Analyse & Audit:** parst `.3mf` (Slicer-Settings, Meshes, Plattenbelegung), prüft Layout
  (Cutter-/Purge-/Aux-Lüfter-Zonen, Kollisionen, Kippgefahr) und Slicer-Parameter
  (u. a. Schichthöhe vs. Düse, Volumenstrom-Limit, Flow-Faktor, Retraction, Düsen-/Bett-Temperatur
  vs. erkanntem Material) – mit gewichtetem **Score (0–100)** und **Audit-Report-Export** (HTML).
- **Optimierungs-Modus:** heuristischer Optimierer mit Zielprofilen, Material-Regeln
  (inkl. Temperaturen & Volumenstrom), 2D-Bin-Packing mit Hüll-Kollisionsprüfung, Export der
  optimierten `.3mf` / JSON.
- **Parameter-Guide:** 50 erklärende Einträge (Was/Wirkung/Fehler/Best Practice) mit Tooltips,
  Alias- und Fuzzy-Mapping für Slicer-Keys.

### Entwicklung: Quellcode → Single-File

Die HTML-Datei wird **generiert**. Bearbeitet wird `src/`, danach `node build.js`:

| Datei | Inhalt |
|---|---|
| `src/template.html` | HTML-Gerüst mit Platzhaltern |
| `src/styles.css` | Styles |
| `src/p2s-core.js` | reine Kernlogik (Geometrie, Layout-Evaluation, Material-Erkennung, Score), ohne DOM, in Node testbar |
| `src/p2s-mesh.js` | Vertex-Scanner für `.model`-Dateien; läuft im **Web Worker** (per `toString()` als Blob eingebettet) |
| `src/p2s-guide.js` | Wissensdatenbank des Parameter-Guides |
| `src/p2s-app.js` | App-Logik (UI, Parsing, Optimierer, Packer, Export) |
| `src/p2s-viewer.js` | `<build-plate-viewer>` Web Component |
| `src/vendor/jszip.min.js` | JSZip 3.10.2 (vendored) |
| `build.js` | fügt alles zur Single-HTML zusammen (`--check` prüft, ob sie aktuell ist; bricht bei externen `<script src>`/`<link>` ab) |

### Tests

```bash
npm test                 # build-Check + 39 Unit-Tests (keine Abhängigkeiten außer Node)
npm i && npx playwright install chromium
npm run test:e2e         # baut neu und testet die Single-HTML im Browser
```

Der E2E-Test kopiert die HTML **allein** in ein leeres Verzeichnis (Standalone-Beweis), lädt
`testdata/TreeBowl12.3mf` (11 MB, 80 MB Mesh) und prüft Audit, Optimierungs-Modus, `.3mf`-Export,
Responsiveness (längste UI-Blockade), Negativfälle (defekte `.3mf`, `.json`), keine externen Netzwerkanfragen
und keine JS-Konsolenfehler (20 Checks).

### Änderungen gegenüber der ersten Version (Review-Ergebnis)

- **Standalone:** `p2s-core.js` & Co. sind wieder in die HTML eingebettet (Build aus `src/`)
- **Performance:** Mesh-Parsing im Web Worker ohne DOMParser – TreeBowl12: Laden **9,1 s → 0,9 s**,
  längste UI-Blockade **53 ms** (vorher ~9 s Freeze)
- **Genauigkeit:** Bounding-Box wird jetzt aus *allen* Vertices exakt bestimmt (Stichprobe + 6 Extrempunkte);
  vorher bei großen Meshes unterschätzt (TreeBowl12: Höhe 202,35 → 203,2 mm)
- **Robustheit:** `Math.min/max(...array)` durch `arrMin/arrMax` ersetzt (kein Stack-Fehler bei vielen Objekten);
  Blob-URLs der Vorschaubilder werden freigegeben; Browser-Erweiterungs-Reste aus der HTML entfernt
- **Wartbarkeit:** Quelltext in Module aufgeteilt; Mesh-Scanner und Hilfsfunktionen unit-getestet

### Offene Ideen

- Optimierer/Bin-Packing (`p2s-app.js`) nach `p2s-core.js` verlagern und unit-testen
- E2E: mehrere Platten, Mehrfach-Instanzen, `.3mf` mit externen Komponenten
- Hüllen-Berechnung mit mehr Stichprobenpunkten für sehr komplexe Teile (Rendering/Performance abwägen)
