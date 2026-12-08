# P2S Druck-Coach

**Prüfen & Optimieren für den Bambu Lab P2S** – eine einzige, eigenständige HTML-Datei:
[`p2s-druck-coach.html`](p2s-druck-coach.html) (deutsches UI, **komplett lokal und offline**, keine Nachbardateien,
kein CDN, kein Upload).

**Nutzung:** Datei im Browser öffnen → `.3mf` aus Bambu Studio hineinziehen → Ziel wählen → optimierte `.3mf` herunterladen
und in Bambu Studio neu slicen.

## Android-App (APK)

Dieselbe App als installierbare Android-App (ab Android 10, ohne Internet-Berechtigung, alles lokal):
[`releases/p2s-druck-coach-5.5.1.apk`](releases/p2s-druck-coach-5.5.1.apk) – auf dem Handy öffnen und „Aus unbekannter Quelle installieren“ erlauben.
Dateien lädst du über die Android-Dateiauswahl, Ergebnisse landen in `Downloads/P2S-Druck-Coach`.

Selbst bauen: `export ANDROID_HOME=…` (SDK mit `platforms;android-34`, `build-tools;34.0.0`), dann `npm run build:apk`.
Für Updates ohne Neuinstallation immer mit demselben Schlüssel signieren:
`P2S_KEYSTORE=/pfad/schluessel.jks P2S_KEYSTORE_PASSWORD=… npm run build:apk` (Schlüssel einmalig mit `keytool -genkeypair …` erzeugen und
sicher aufbewahren, **nicht** ins Repository legen). Aufbau: `android/` = minimale WebView-Hülle (`MainActivity.java`), die `p2s-druck-coach.html`
als Asset über `WebViewAssetLoader` lädt; Downloads gehen über die Brücke `P2SNative` in den Downloads-Ordner.

## Oberfläche (ab 5.7.0)

Linke Menübar mit den Arbeitsschritten *Datei → Optimieren → Prüfung → Werkzeuge → Experte* (Live-Badges für Empfehlungen/Befunde,
dauerhafter Export-Button) und rechts eine fixierte **Live-Druckplatte** (Taste `V` wechselt Vorher/Nachher). Das Parameter-Lexikon ist ein eigener Schritt.

## Bedienung in drei Schritten

1. **Wofür druckst du?** Zwei Fragen – *Wie schön?* (egal · ordentlich · schön) und *Wie fest?* (leicht · normal · fest) – ergeben
   eine 3×3-Matrix mit neun Zielen, jedes Feld mit geschätzter Druckzeit für die geladene Datei:

   | | Optik egal | ordentlich | schön |
   |---|---|---|---|
   | **leicht** | Quick & Dirty | Sparsam | Deko & Figur |
   | **normal** | Prototyp | Alltag | Sichtteil |
   | **fest** | Werkstatt | Robust | Fest & schön |

   Optik steuert Schichthöhe (0,28 / 0,20 / 0,16 mm), Außenwand-Tempo/-Beschleunigung, Naht und Bügeln; Festigkeit steuert Wände
   (2 / 3 / 5), Infill (10 / 15 / 25 %), Deck-/Bodenschichten, Temperatur und das Infill-Muster (leicht = Lightning,
   normal = Crosshatch, fest = Gyroid). Bei Optik „schön“ bekommen runde Teile eine spiralförmige (radiale) Deckfläche, auf
   glatter Platte auch eine radiale Unterseite; eckige Teile bleiben monoton. **Passgenau** (präzise Außenwand, Bohrungs- und
   Elefantenfuß-Ausgleich) ist ein eigener Schalter und mit jedem Feld kombinierbar. Der Coach schlägt anhand von Datei- und
   Bauteilnamen selbst ein Feld vor.
2. **Welches Filament?** Automatisch aus der Datei, oder PLA / PETG / ABS-ASA / TPU.
3. **Feinabstimmung:** Stützen, Haftung am Druckbett, Anordnung auf der Platte – je 2–3 Voreinstellungen.
4. **Größe anpassen (optional):** 10–500 % oder „Aufs Bett einpassen“. Der Coach rechnet Wandlinien, Deck-/Bodenschichten,
   Schichthöhe und Infill passend zur neuen Größe neu (Wandstärke wächst nur ~s^0,6, nie > 25 % der kleinsten Kante) und meldet
   Aufwand, zu kleine Details und Bauraum-Überschreitungen.

Der Coach zeigt oben ein **Gesamturteil mit Score vorher → nachher**, darunter *Das habe ich gefunden* (mit „wird behoben“ /
„bleibt offen“) und *Das würde ich ändern* (Klartext, nach Wichtigkeit sortiert, einzeln abschaltbar).
Alle Detail-Einstellungen, die vollständige Parametertabelle und das **Parameter-Lexikon** (50 erklärte Parameter) liegen im
zugeklappten *Experten-Bereich* bzw. hinter dem Button im Kopf.

## Werkzeuge (unter dem Ergebnis, zugeklappt)

- **Kosten & Material:** Filament (g/m), Kosten und Druckzeit vorher/nachher – aus dem echten Mesh-Volumen, kalibriert auf Slicer-Werte
  der Datei (falls vorhanden); Spulenpreis/Restmenge werden lokal im Browser gemerkt
- **Varianten vergleichen:** alle neun Ziele nebeneinander (Zeit, Filament, Kosten, Oberfläche, Festigkeit) – per Klick übernehmen
- **Problem-Doktor:** 14 typische Symptome (Fäden, Teil bricht ab, Warping, Elefantenfuß, Überhänge, Z-Naht, Schichttrennung, Ringing, Deckflächen-Lücken, durchbrochene Flanken,
  raue Oberfläche, Haftung, Brücken, Unterextrusion) → materialabhängige Korrekturen plus Ursache und Praxistipps
- **Passung & Toleranz:** Steck-/Deckelpassung, Gewinde, Presspassung – empfohlenes CAD-Spiel je Material/Düse, Ausgleich für Bohrungen,
  Elefantenfuß und Außenwand, optionaler Schwindungsausgleich per Skalierung

## Was die Intelligenz im Tool macht

- Layout-Prüfung: Cutter-/Purge-/Aux-Lüfter-Zonen, Kollisionen, Kippgefahr, Überstand; 2D-Bin-Packing mit Convex-Hull-Nesting (Best-of-3-Sortierung, Brim-Breite und Druckkopf-Abstand 48 mm bei „Nach Objekt“ eingerechnet, Bauteile aufsteigend nach Höhe)
- Volumenstrom-Deckel: Infill-/Wandtempo werden über V_max / (Schichthöhe × Linienbreite) begrenzt, Schichthöhe nur im Düsenfenster 25–75 %
- Ziel-Wirkung: Zeit/Filament aus den echten Parametern (Tempo je Linienart, Volumenstrom, Beschleunigung, Bügeln) plus Kennzahlen **Oberfläche** und **Festigkeit** (1–5) – Sicherheits- und Materialgrenzen haben Vorrang vor dem Ziel
- Mesh-Prüfung: nicht-mannigfaltige und offene Kanten (wie Slicer sie melden) mit Erklärung
- Flanken-Check: Anteil gerundeter/geneigter Flächen (15–75°) aus der Mesh-Geometrie + Haut-Dicke (Wände, Deck-/Bodenschichten) im Verhältnis zum Infill-Linienabstand → warnt, wenn sich das Füllmuster abzeichnet („durchbrochene“ Flanken), und hebt Wände/Schichten/Infill minimal an
- Slicer-Prüfung: Schichthöhe vs. Düse, Volumenstrom, Temperaturen je Material, Infill-Muster, Brim, Stützen u. a.
- Zielvorschlag aus Namen, Material-Regeln, automatischer Brim bei schlanken/hohen Teilen, Anti-Warping bei ABS/ASA/PA/PC
- Bewertung **vor und nach** der Optimierung – inklusive Aussage, welche Befunde die Optimierung tatsächlich löst
- Exakte Bounding-Box aus allen Vertices; Mesh-Auswertung im Web Worker (80-MB-Datei in < 1 s)

## Entwicklung: Quellcode → Single-File

Die HTML-Datei wird **generiert**. Bearbeitet wird `src/`, danach `npm run build` (`node build.js`):

| Datei | Inhalt |
|---|---|
| `src/template.html` | HTML-Gerüst mit Platzhaltern |
| `src/styles.css` | Styles |
| `src/p2s-core.js` | reine Logik (Geometrie, Layout, Material, Score, Urteil, Zielvorschlag), ohne DOM, in Node testbar |
| `src/p2s-mesh.js` | Vertex-Scanner für `.model`-Dateien (läuft im eingebetteten Web Worker) |
| `src/p2s-guide.js` | Wissensdatenbank des Parameter-Lexikons |
| `src/p2s-doctor.js` | Symptom-Katalog des Problem-Doktors (Ursache, Regeln, Tipps) |
| `src/p2s-app.js` | Engine: Parsing, Optimierer, Packer, Export |
| `src/p2s-coach.js` | vereinfachte Oberfläche: Urteil, Auswahl, Befunde, Empfehlungen, Footer |
| `src/p2s-viewer.js` | `<build-plate-viewer>` Web Component |
| `src/release-notes.json` | Versionshistorie (Quelle für Footer & „Neuigkeiten“) |
| `src/vendor/jszip.min.js` | JSZip 3.10.2 (MIT) |
| `build.js` | fügt alles zur Single-HTML zusammen; `--check` prüft Aktualität; bricht bei externen Referenzen ab |

### Release-Prozess

1. Version in `package.json` erhöhen und **oben** in `src/release-notes.json` einen Eintrag ergänzen (Build prüft, dass beide übereinstimmen)
2. `npm run build`, `npm test`, `npm run test:e2e`
3. `p2s-druck-coach.html` mit committen – Footer zeigt Version, Release-Datum und die Historie

## Tests

```bash
npm test                 # build-Check + Unit-Tests (nur Node)
npm i && npx playwright install chromium
npm run test:e2e         # baut neu und testet die Single-HTML im Browser
```

Zusätzlich spielt der E2E-Test mit `testdata/Halter-Box.3mf` (Standardteil, 15 % Infill) alle neun Ziele durch und prüft entlang beider Achsen: je Zeile wird es mit mehr Optik langsamer und schöner, je Spalte mit mehr Festigkeit schwerer und fester; dazu den Passgenau-Schalter, das Infill-Muster je Feld, und dass alle geschriebenen Parameter in Bambu Studio existieren. `testdata/Rund-Dose.3mf` (Zylinder Ø 60 × 20 mm) prüft die radiale Deck- und Unterseite für runde Teile.

Der E2E-Test kopiert die HTML **allein** in ein leeres Verzeichnis (Standalone-Beweis), lädt `testdata/TreeBowl12.3mf`
(11 MB, 80 MB Mesh) und prüft Urteil, Zielvorschlag, Befunde/Empfehlungen, Bedienelemente, Lexikon, Footer/Release-Notes,
`.3mf`-Export, Responsiveness, Negativfälle (defekte `.3mf`, `.json`), keine externen Netzwerkanfragen, keine JS-Fehler.

## Hinweis

Nicht mit Bambu Lab verbunden. Empfehlungen sind Heuristiken – maßgeblich bleibt das Ergebnis in Bambu Studio.
