/*
 * tests/e2e.test.js – End-to-End-Test mit Playwright (Chromium).
 * Laedt testdata/TreeBowl12.3mf in den Checker und prueft Audit, Optimierung und Export.
 * Aufruf: node tests/e2e.test.js   (benoetigt: npm i playwright)
 */
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const fs = require('fs');
const os = require('os');
// Standalone-Test: die HTML wird ALLEIN in ein leeres Verzeichnis kopiert (keine Nachbardateien).
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'p2s-standalone-'));
fs.copyFileSync(path.join(ROOT, 'p2s-druck-coach.html'), path.join(TMP, 'coach.html'));
const HTML = 'file://' + path.join(TMP, 'coach.html');
const SAMPLE = path.join(ROOT, 'testdata', 'TreeBowl12.3mf');

let passed = 0, failed = 0;
function ok(cond, name, extra) {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.error(`  FAIL ${name}${extra ? ' -> ' + extra : ''}`); }
}

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [], dialogs = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', async d => { dialogs.push(d.message()); await d.dismiss(); });
  page.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url()); });

  console.log('Start');
  await page.goto(HTML);
  ok(await page.evaluate(() => typeof JSZip !== 'undefined'), 'JSZip eingebettet');
  ok(await page.evaluate(() => typeof evaluatePlateLayout === 'function' && typeof computeVerdict === 'function'), 'Kernlogik eingebettet');
  ok((await page.title()).includes('Druck-Coach'), 'Titel: P2S Druck-Coach');
  ok(await page.locator('#appFooter').isVisible(), 'Footer auch ohne Datei sichtbar');

  // App-Shell (ab 5.7.0): Arbeitsschritte liegen in getrennten Panes, Navigation ueber die Menueleiste
  // Werkzeug-Panels: Kosten und Doktor sind seit 5.7.0 standardmaessig offen -> nur oeffnen, nie zuklappen
  const openTool = async (sel) => { if (!(await page.locator(sel).evaluate(e => e.open))) await page.click(sel + ' > summary'); };
  const go = async (step) => { await page.click(`.nav-item[data-step="${step}"]`); await page.waitForTimeout(150); };
  console.log('Datei laden (TreeBowl12.3mf, ~11 MB / 80 MB Mesh)');
  // Main-Thread-Responsiveness: laengste Luecke zwischen zwei Animation-Frames waehrend des Ladens
  await page.evaluate(() => {
    window.__maxGap = 0; let last = performance.now(); window.__stop = false;
    (function tick() { const n = performance.now(); window.__maxGap = Math.max(window.__maxGap, n - last); last = n; if (!window.__stop) requestAnimationFrame(tick); })();
  });
  const t0 = Date.now();
  await page.setInputFiles('#fileInput', SAMPLE);
  await page.waitForSelector('#busyOverlay:not(.hidden)', { timeout: 5000 });
  ok(true, 'Ladeanzeige erscheint beim Laden: "' + (await page.locator('#busyText').innerText()) + '"');
  await page.waitForFunction(() => document.querySelectorAll('#findingsList > *').length > 0, null, { timeout: 120000 });
  const loadMs = Date.now() - t0;
  ok(await page.locator('#busyOverlay').isHidden(), 'Ladeanzeige verschwindet nach dem Laden');
  const maxGap = await page.evaluate(() => { window.__stop = true; return Math.round(window.__maxGap); });
  console.log(`       Ladezeit: ${loadMs} ms, laengste UI-Blockade: ${maxGap} ms`);
  ok(maxGap < 2000, 'UI bleibt beim Laden bedienbar (laengste Blockade < 2 s)', maxGap + ' ms');
  const objs = await page.locator('#objectsTableBody tr').count();
  const sizeTxt = (await page.locator('#objectsTableBody tr').first().innerText()).replace(/\s+/g, ' ');
  ok(dialogs.length === 0, 'kein Fehlerdialog beim Laden', dialogs.join(' | '));
  ok(loadMs < 60000, 'Ladezeit < 60 s');

  console.log('Oberflaeche (vereinfacht)');
  ok((await page.locator('#verdictCard').innerText()).length > 20, 'Gesamturteil sichtbar');
  const verdict = (await page.locator('.verdict-title').innerText()).trim();
  console.log(`       Urteil: ${verdict}`);
  ok(await page.locator('.score-ring').count() >= 1, 'Score-Ring vorhanden');
  ok((await page.locator('.goal-matrix .purpose-card').count()) === 9, 'Ziel-Matrix: 3 × 3 Felder (Optik × Festigkeit)');
  ok(await page.locator('.purpose-card.selected[data-profile="deco"]').count() === 1, 'Zielvorschlag fuer "TreeBowl" = Deko & Figur');
  ok((await page.locator('.purpose-card .cell-time').allInnerTexts()).filter(t => /Min|Std/.test(t)).length === 9, 'jedes Feld zeigt die geschaetzte Druckzeit');
  ok(await page.locator('.gm-col.active[data-look="fine"]').count() === 1 && await page.locator('.gm-row.active[data-strength="light"]').count() === 1, 'Achsen-Kopf markiert Optik/Festigkeit des Feldes');
  ok(await page.locator('.purpose-card .tag').count() === 1, 'Vorschlag-Markierung sichtbar');
  ok((await page.locator('#materialPills .chip').count()) <= 6, 'Material: max. 6 Auswahlchips');
  ok((await page.locator('#detectedMatTag').innerText()).trim() === 'PLA', 'Material-Label ohne Duplikate');
  ok(await page.locator('[data-pane="expert"]').evaluate(e => e.classList.contains('hidden')), 'Experten-Bereich ist ein eigener Schritt und standardmaessig nicht im Blick');

  // Ueberladung: sichtbare Befunde + Empfehlungen im Standard begrenzt
  const visibleItems = await page.locator('#findingsList .finding, #recoList .finding').count();
  ok(visibleItems <= 14, `Standardansicht begrenzt (${visibleItems} Eintraege)`);
  ok((await page.locator('.finding-title:has-text("wall_loops")').count()) === 0, 'keine rohen Parameter-Keys in der Standardansicht');

  // Intelligenz: Probleme werden als behoben markiert
  const fixedTags = await page.locator('.state-tag.fixed').count();
  const openTags = await page.locator('.state-tag.open').count();
  console.log(`       Befunde: ${fixedTags} behoben, ${openTags} offen`);
  ok(fixedTags >= 1, 'Optimierung behebt mind. einen Befund');
  const ringTexts = await page.locator('.score-ring').allInnerTexts();
  ok(ringTexts.length === 2, 'Vorher/Nachher-Score angezeigt', ringTexts.join('|'));

  // Ziel wechseln -> Empfehlungen aendern sich
  const recosBefore = await page.locator('#recoList').innerText();
  await page.click('.purpose-card[data-profile="strength"]');
  await page.waitForTimeout(300);
  const recosAfter = await page.locator('#recoList').innerText();
  ok(recosBefore !== recosAfter, 'Zielwechsel veraendert Empfehlungen');
  ok(/Wandlinien/.test(await page.locator('#recoList').innerText()) || (await page.locator('#more-reco, [data-act="recos-more"]').count()) > 0, 'Festigkeit: Wandlinien-Empfehlung vorhanden/erreichbar');

  // Empfehlung abschalten
  await go('audit');
  const cntBefore = (await page.locator('#recoCount').innerText());
  await page.locator('.switch').first().click();
  ok((await page.locator('#recoCount').innerText()) !== cntBefore, 'Empfehlung abschaltbar (Zaehler aktualisiert)');

  // "Mehr anzeigen"
  if (await page.locator('[data-act="recos-more"]').count()) {
    const n0 = await page.locator('#recoList .finding').count();
    await page.click('[data-act="recos-more"]');
    ok((await page.locator('#recoList .finding').count()) > n0, 'weitere Empfehlungen aufklappbar');
  }

  // Segmente: Anordnung nicht veraendern (Feinabstimmung im Pane "Optimieren")
  await go('optimize');
  await page.click('.seg[data-target="layoutStrategy"] button[data-value="keep_original"]');
  await page.waitForTimeout(300);
  ok(!/Anordnung auf der Platte/.test(await page.locator('#recoList').innerText()), 'Anordnung "nicht veraendern" blendet Layout-Empfehlung aus');
  await page.click('.seg[data-target="layoutStrategy"] button[data-value="consolidate"]');

  // Material per Chip (Pane "Optimieren")
  await go('optimize');
  await page.click('#materialPills .chip[data-mat="petg"]');
  await page.waitForTimeout(300);
  ok(/PETG/.test(await page.locator('.verdict-card').innerText()), 'Materialwechsel (PETG) im Urteil sichtbar');
  await page.click('#materialPills .chip[data-mat="auto"]');

  // Mesh-Pruefung
  const meshInfo = await page.evaluate(() => { const o = appState.originalPlates[0].objects[0]; return { nm: o.meshNonManifoldEdges, open: o.meshOpenEdges, tris: o.meshTriangles }; });
  ok(meshInfo.tris > 100000 && meshInfo.nm >= 0 && meshInfo.open >= 0, `Mesh-Pruefung liefert Werte (${meshInfo.tris} Dreiecke, ${meshInfo.nm} nicht-mannigfaltig, ${meshInfo.open} offen)`);

  // Skalierung mit Neuberechnung
  console.log('Skalierung');
  await page.fill('#scalePercent', '150'); await page.press('#scalePercent', 'Enter'); await page.waitForTimeout(500);
  ok(/→/.test(await page.locator('#scaleHint').innerText()), 'Skalierung 150 %: neue Abmessungen/Wandstaerke angezeigt');
  ok(/neu durch Größe/.test(await page.locator('#findingsList').innerText()), '150 %: Bauraum-Ueberschreitung als "neu durch Groesse" gemeldet');
  ok(/Passt nicht mehr aufs Druckbett/.test(await page.locator('#recoList').innerText()), '150 %: Hinweis "passt nicht mehr aufs Druckbett"');
  const wallTxt = await page.evaluate(() => appState.paramDiffs.map(d => d.key + ':' + d.newDisplay).join(' '));
  ok(/wall_loops:[4-8]/.test(wallTxt) && /top_shell_layers:/.test(wallTxt), 'Skalierung 150 %: Wandlinien und Deckschichten neu berechnet', wallTxt);
  await page.click('#btnFitBed'); await page.waitForTimeout(500);
  ok(Number(await page.inputValue('#scalePercent')) === 123, 'Aufs Bett einpassen = 123 %');
  ok(/bereit zum Druck/.test(await page.locator('.verdict-title').innerText()), 'eingepasst: keine Bauraum-Verletzung mehr');
  await page.fill('#scalePercent', '50'); await page.press('#scalePercent', 'Enter'); await page.waitForTimeout(500);
  ok(!/Cutter/.test(await page.locator('#findingsList').innerText()), '50 %: kleines Bauteil landet nicht in der Cutter-Sperrzone');
  const si = await page.evaluate(() => appState.scaleInfo);
  ok(si && si.loopsTo < si.loopsFrom && si.wallTo < si.wallFrom, `50 %: Wandstaerke reduziert (${si && si.loopsFrom} -> ${si && si.loopsTo} Waende)`);
  const dims = await page.evaluate(() => { const o = appState.optimizedPlates[0].objects[0]; return [o.size.x, o.size.z]; });
  ok(dims[1] > 95 && dims[1] < 110, 'optimiertes Bauteil ist auf ~50 % skaliert (Hoehe ' + dims[1].toFixed(0) + ' mm)');
  await page.click('#scaleChips .chip[data-scale="100"]'); await page.waitForTimeout(400);
  ok(Number(await page.inputValue('#scalePercent')) === 100, 'Zurueck auf 100 %');

  // Werkzeuge: Kosten, Varianten, Passung
  console.log('Werkzeuge');
  await go('tools');
  ok(/g/.test(await page.locator('#costSummary').innerText()) && /€/.test(await page.locator('#costSummary').innerText()), 'Kosten-Kurzinfo (g, €) im Kopf des Werkzeugs');
  await openTool('#toolCost');
  const costTxt = await page.locator('#costTable').innerText();
  ok(/Filament/.test(costTxt) && /Druckzeit/.test(costTxt) && /Kosten/.test(costTxt), 'Kostentabelle: Filament, Kosten, Druckzeit');
  const vol = await page.evaluate(() => appState.originalPlates[0].objects[0].volumeMm3);
  ok(vol > 50000 && vol < 400000, `Mesh-Volumen aus der Datei gelesen (${Math.round(vol)} mm3)`);
  await page.fill('#costRemain', '5'); await page.press('#costRemain', 'Enter'); await page.waitForTimeout(200);
  ok(/reicht nicht/.test(await page.locator('#costTable').innerText()), 'Spulen-Check: 5 g Rest reichen nicht');
  await page.fill('#costRemain', '5000'); await page.press('#costRemain', 'Enter'); await page.waitForTimeout(200);
  ok(/Restmenge reicht/.test(await page.locator('#costTable').innerText()), 'Spulen-Check: 5000 g reichen');
  await page.fill('#costPrice', '40'); await page.press('#costPrice', 'Enter'); await page.waitForTimeout(200);
  ok(/40,00 €\/kg/.test(await page.locator('#costTable').innerText()), 'Spulenpreis wirkt auf Kosten');

  await openTool('#toolVariants'); await page.waitForTimeout(500);
  ok((await page.locator('#variantsBody tbody tr').count()) === 9, 'Varianten-Vergleich: 9 Zeilen');
  await page.click('#variantsBody [data-act="pick-profile"][data-profile="quick"]'); await page.waitForTimeout(500);
  ok(await page.locator('.purpose-card.selected[data-profile="quick"]').count() === 1, 'Variante uebernehmen setzt das Ziel');

  await openTool('#toolFit');
  await page.click('#fitSeg button[data-value="thread"]'); await page.waitForTimeout(500);
  ok(/0,30 mm/.test(await page.locator('#fitHint').innerText()), 'Passung Gewinde: Spiel 0,30 mm (PLA, 0,4 mm)');
  const fitKeys = await page.evaluate(() => appState.paramDiffs.map(d => d.key).join(' '));
  ok(/precise_outer_wall/.test(fitKeys) && /xy_hole_compensation/.test(fitKeys), 'Passung: Bohrungs-Ausgleich und praezise Aussenwand');
  await go('optimize');
  await page.click('#materialPills .chip[data-mat="abs_asa"]'); await page.waitForTimeout(500);
  ok(/schwindet/.test(await page.locator('#recoList').innerText()) && (await page.locator('[data-act="apply-scale"]').count()) === 1, 'ABS + Passung: Schwindungs-Hinweis mit Skalieren-Button');
  await go('audit');
  await page.click('[data-act="apply-scale"]'); await page.waitForTimeout(500);
  await go('optimize');
  ok(Number(await page.inputValue('#scalePercent')) === 100.7, 'Schwindungsausgleich setzt 100,7 %');
  await page.click('#scaleChips .chip[data-scale="100"]');
  await page.click('#materialPills .chip[data-mat="auto"]');
  await go('tools');
  await page.click('#fitSeg button[data-value="none"]'); await page.waitForTimeout(300);

  // Problem-Doktor
  console.log('Problem-Doktor');
  await openTool('#toolDoctor');
  ok((await page.locator('#doctorChips .chip').count()) === 14, 'Doktor: 14 Symptome');
  await page.click('#doctorChips .chip[data-symptom="stringing"]'); await page.waitForTimeout(500);
  const docKeys = await page.evaluate(() => appState.paramDiffs.map(d => d.key).join(' '));
  ok(/retraction_length|wipe/.test(docKeys), 'Doktor "Faeden": Rueckzug/Wischen in den Aenderungen', docKeys);
  ok(/Gegen „Fäden/.test(await page.locator('#recoList').innerText()) || (await page.locator('[data-act="recos-more"]').count()) > 0, 'Doktor: Ursache/Tipps als Hinweis erreichbar');
  ok(/Fäden/.test(await page.locator('#doctorSummary').innerText()), 'Doktor: Auswahl in der Kurzinfo');
  await page.click('#doctorChips .chip[data-symptom="stringing"]'); await page.waitForTimeout(400);
  ok(!/retraction_length/.test(await page.evaluate(() => appState.paramDiffs.map(d => d.key).join(' '))), 'Doktor: Abwaehlen nimmt die Korrekturen zurueck');

  // Plate, Objekte, Experte
  ok((await page.locator('#objectsTableBody tr').count()) >= 1, 'Objekttabelle gefuellt');
  await go('expert');
  ok(await page.locator('#expertPanel').evaluate(e => e.open), 'Experte: Panel im eigenen Schritt geoeffnet');
  ok((await page.locator('#rawTableBody tr').count()) > 20, 'Experte: Rohparameter-Tabelle gefuellt');

  // Parameter-Lexikon
  await page.click('#btnOpenGuide');
  ok(await page.locator('#guideSection').isVisible() && (await page.locator('#guideGrid > *').count()) >= 40, 'Parameter-Lexikon (>= 40 Eintraege)');
  await page.click('#btnCloseGuide');
  ok(await page.locator('#guideSection').isHidden() && await page.locator('.nav-item.active:not(#btnOpenGuide)').count() === 1, 'Zurueck zum Coach (letzter Arbeitsschritt)');

  // Footer: Versions- und Release-Info
  const pkg = require(path.join(ROOT, 'package.json'));
  ok((await page.locator('#footVersion').innerText()) === 'v' + pkg.version, `Footer zeigt Version v${pkg.version}`);
  ok(/Release \d{4}-\d{2}-\d{2}/.test(await page.locator('#footRelease').innerText()), 'Footer zeigt Release-Datum');
  await page.click('#btnReleaseNotes');
  ok(await page.locator('#releaseModal').isVisible() && (await page.locator('.rel-entry').count()) >= 3, 'Release-Notes-Modal mit Versionshistorie');
  await page.keyboard.press('Escape');
  ok(await page.locator('#releaseModal').isHidden(), 'Release-Notes per Escape schliessbar');

  console.log('Export');
  const dl = page.locator('#btnDownload3mf');
  ok(await dl.isEnabled(), 'Download-Button fuer .3mf aktiv');
  try {
    const tExp = Date.now();
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), dl.click()]);
    const p = await download.path();
    const expMs = Date.now() - tExp;
    const size = fs.statSync(p).size;
    console.log(`       Export: ${expMs} ms, ${(size / 1048576).toFixed(1)} MB`);
    ok(size > 1000, `optimierte .3mf exportiert (${size} Bytes)`);
    ok(expMs < 8000, `Export schnell (ZIP-Patch, ${expMs} ms)`);
    ok(Math.abs(size - fs.statSync(SAMPLE).size) < 300000, 'Export ist etwa so gross wie das Original (kein Neu-Komprimieren)');
    ok(await page.locator('#noticeBanner:not(.hidden)').count() === 1, 'Erfolgs-Hinweis nach dem Export');
    // Inhalt pruefen: gueltiges ZIP, geaenderte Einstellungen, unveraendertes Mesh
    const { execFileSync } = require('child_process');
    try {
      execFileSync('unzip', ['-tqq', p], { stdio: 'pipe' });
      ok(true, 'exportierte .3mf: unzip -t ohne Fehler');
      const cfg = JSON.parse(execFileSync('unzip', ['-p', p, 'Metadata/project_settings.config'], { maxBuffer: 1e8 }).toString());
      ok(cfg.wall_loops !== undefined && cfg.sparse_infill_pattern !== 'grid', `exportierte Einstellungen sind optimiert (Infill: ${cfg.sparse_infill_pattern})`);
      const orig = execFileSync('unzip', ['-l', SAMPLE], { maxBuffer: 1e8 }).toString();
      const outl = execFileSync('unzip', ['-l', p], { maxBuffer: 1e8 }).toString();
      ok(/Objects\/object_1\.model/.test(outl) && /80225102/.test(outl), 'Mesh-Datei (80 MB) unveraendert enthalten');
      ok(!/slice_info/.test(outl) && /slice_info/.test(orig), 'slice_info.config entfernt (alte Slice-Daten ungueltig)');
    } catch (e) { ok(e.code === 'ENOENT', 'unzip-Pruefung', e.code === 'ENOENT' ? 'unzip nicht installiert' : e.message); }
  } catch (e) { ok(false, 'Export-Download', e.message); }

  console.log('Negativfaelle');
  const bad = path.join(TMP, 'kaputt.3mf'); fs.writeFileSync(bad, 'das ist kein zip');
  dialogs.length = 0;
  await page.setInputFiles('#fileInput', bad);
  await page.waitForTimeout(1500);
  ok(await page.locator('#errorBanner').isVisible() && dialogs.length === 0, 'defekte .3mf -> verstaendliche Fehlermeldung im Banner statt Dialog');
  const js = path.join(TMP, 'cfg.json'); fs.writeFileSync(js, JSON.stringify({ layer_height: '0.2', filament_type: ['PETG'], nozzle_diameter: ['0.4'] }));
  dialogs.length = 0; errors.length = 0;
  await page.setInputFiles('#fileInput', js);
  await page.waitForTimeout(1500);
  ok(dialogs.length === 0 && errors.length === 0, '.json-Eingabe (project_settings) wird analysiert');
  ok((await page.locator('#detectedMatTag').innerText()).includes('PETG'), '.json: Material PETG erkannt');
  ok(await page.locator('#errorBanner').isHidden(), 'Fehlerbanner verschwindet nach gueltiger Datei');
  errors.length = 0;

  console.log('Android-Bruecke (simuliert)');
  {
    const apk = await browser.newPage();
    await apk.addInitScript(() => {
      window.__saved = { chunks: [], name: null, mime: null, ended: false };
      window.P2SNative = {
        beginSave(n, m) { window.__saved = { chunks: [], name: n, mime: m, ended: false }; },
        appendChunk(b) { window.__saved.chunks.push(b); },
        endSave() { window.__saved.ended = true; }
      };
    });
    await apk.goto(HTML);
    await apk.setInputFiles('#fileInput', SAMPLE);
    await apk.waitForFunction(() => document.querySelectorAll('#findingsList > *').length > 0, null, { timeout: 120000 });
    await apk.click('#btnDownload3mf');
    await apk.waitForFunction(() => window.__saved.ended, null, { timeout: 120000 });
    const res = await apk.evaluate(() => ({ name: window.__saved.name, n: window.__saved.chunks.length, b64: window.__saved.chunks.join('') }));
    const bytes = Buffer.from(res.b64, 'base64');
    ok(/_P2S_optimiert\.3mf$/.test(res.name), 'Bruecke: Dateiname ' + res.name);
    ok(res.n >= 2 && bytes.slice(0, 2).toString() === 'PK' && bytes.length > 1e6, `Bruecke: ${res.n} Etappen, ${bytes.length} Bytes, ZIP-Signatur "PK"`);
    ok(await apk.evaluate(() => window.__p2sBack() === false), 'Zurueck-Handler: ohne offenes Lexikon/Dialog = false (App darf schliessen)');
    await apk.click('#btnOpenGuide');
    ok(await apk.evaluate(() => window.__p2sBack() === true) && await apk.locator('#guideSection').isHidden(), 'Zurueck-Handler schliesst das Lexikon');
    await apk.close();
  }

  console.log('Ziel-Wirkung (alle Einsatzziele, echte Parameter)');
  {
    const BOX = path.join(ROOT, 'testdata', 'Halter-Box.3mf');
    const zp = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    zp.on('pageerror', e => errors.push(e.message));
    await zp.goto(HTML);
    const GOALS = ['quick', 'saver', 'deco', 'proto', 'balanced', 'quality', 'workshop', 'strength', 'premium'];
    const GRID = { light: ['quick', 'saver', 'deco'], normal: ['proto', 'balanced', 'quality'], strong: ['workshop', 'strength', 'premium'] }; // Zeile = Festigkeit, Spalte = Optik egal/ordentlich/schoen
    const measure = async (file, mats) => {
      await zp.setInputFiles('#fileInput', file);
      await zp.waitForFunction(() => document.querySelectorAll('#findingsList > *').length > 0, null, { timeout: 120000 });
      await zp.waitForTimeout(300);
      const out = {};
      for (const mat of mats) {
        await zp.click(`#materialPills .chip[data-mat="${mat}"]`); await zp.waitForTimeout(250);
        for (const pr of GOALS) {
          await zp.click(`.purpose-card[data-profile="${pr}"]`); await zp.waitForTimeout(250);
          out[mat + '/' + pr] = await zp.evaluate(() => {
            const eff = buildEffectiveSettings(), mat = currentMaterialCode(appState.settings);
            const eo = estimateState(appState.settings, appState.originalPlates, 'balanced', mat);
            const en = estimateState(eff, appState.optimizedPlates, appState.selectedProfile, mat);
            return { tO: eo.total.seconds, t: en.total.seconds, gO: eo.total.grams, g: en.total.grams, r: ratingsOf(eff), r0: ratingsOf(appState.settings),
              unknown: appState.paramDiffs.map(d => d.key).filter(k => !(k in appState.settings)) };
          });
        }
      }
      await zp.click(`#materialPills .chip[data-mat="auto"]`);
      return out;
    };
    const B = await measure(BOX, ['auto']);
    const b = (p) => B['auto/' + p];
    const pct = (x, y) => ((y / x - 1) * 100).toFixed(0) + ' %';
    console.log('       Halter-Box: ' + GOALS.map(p => `${p} ${pct(b(p).tO, b(p).t)} Zeit / ${pct(b(p).gO, b(p).g)} Mat. / O ${b(p).r.surface} / F ${b(p).r.strength}`).join(' | '));
    ok(b('quick').t < b('quick').tO && b('quick').g < b('quick').gO, `Quick & Dirty: Standardteil wird schneller und leichter (${pct(b('quick').tO, b('quick').t)} Zeit, ${pct(b('quick').gO, b('quick').g)} Material)`);
    const rows = Object.values(GRID), cols = [0, 1, 2].map(i => rows.map(r => r[i]));
    ok(rows.every(([r, n, f]) => b(r).t <= b(n).t * 1.02 && b(n).t < b(f).t), 'Zeit je Zeile: Optik egal ≤ ordentlich < schön');
    ok(rows.every(([r, n, f]) => b(r).r.surface <= b(n).r.surface && b(n).r.surface < b(f).r.surface), 'Oberfläche je Zeile: egal ≤ ordentlich < schön');
    ok(cols.every(([l, n, st]) => b(l).g < b(n).g && b(n).g < b(st).g), 'Material je Spalte: leicht < normal < fest');
    ok(cols.every(([l, n, st]) => b(l).r.strength < b(n).r.strength && b(n).r.strength < b(st).r.strength), 'Festigkeit je Spalte: leicht < normal < fest');
    ok(b('quick').t === Math.min(...GOALS.map(p => b(p).t)) && b('premium').t === Math.max(...GOALS.map(p => b(p).t)), 'Quick & Dirty am schnellsten, Fest & schön am langsamsten');
    // Passgenau-Schalter: kombinierbar, setzt Mass-Ausgleich
    await zp.click('.purpose-card[data-profile="workshop"]'); await zp.check('#preciseToggle'); await zp.waitForTimeout(300);
    const pk = await zp.evaluate(() => appState.paramDiffs.map(d => d.key));
    ok(pk.includes('precise_outer_wall') && pk.includes('xy_hole_compensation') && pk.includes('wall_loops'), 'Passgenau + Werkstatt: präzise Außenwand und Bohrungs-Ausgleich zusätzlich');
    await zp.uncheck('#preciseToggle'); await zp.waitForTimeout(300);
    ok(!(await zp.evaluate(() => appState.paramDiffs.some(d => d.key === 'precise_outer_wall'))), 'Passgenau aus nimmt die Mass-Korrekturen zurueck');

    // Muster je Matrixfeld (Infill nach Festigkeit, Deck-/Unterseite nach Optik und Form)
    const pats = async (goal, precise) => {
      await zp.click(`.purpose-card[data-profile="${goal}"]`);
      if (precise) await zp.check('#preciseToggle'); else await zp.uncheck('#preciseToggle');
      await zp.waitForTimeout(250);
      return zp.evaluate(() => {
        const e = buildEffectiveSettings(), f = k => String(Array.isArray(e[k]) ? e[k][0] : e[k]);
        return { infill: f('sparse_infill_pattern'), top: f('top_surface_pattern'), bottom: f('bottom_surface_pattern') };
      });
    };
    const setPlate = (v) => zp.evaluate((v) => { const el = document.getElementById('optPlateType'); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, v);
    const bq = await pats('quick'), bb = await pats('balanced'), bs = await pats('strength'), bQ = await pats('quality');
    ok(bq.infill === 'lightning' && bb.infill === 'crosshatch' && bs.infill === 'gyroid', `Infill je Festigkeit: leicht Lightning / normal Crosshatch / fest Gyroid (${bq.infill} / ${bb.infill} / ${bs.infill})`);
    ok((await pats('quick', true)).infill === 'crosshatch', 'leicht + Passgenau: Crosshatch statt Lightning');
    ok(bQ.top === 'monotonicline' && bQ.bottom !== 'archimedeanchords', `Quader, Optik schön: Deckfläche monoton, keine Spirale (${bQ.top} / ${bQ.bottom})`);
    ok(await zp.evaluate(() => [...document.querySelectorAll('.pat-row')].filter(r => r.offsetParent).length >= 3), 'Musterzeilen mit Bildern in den Gauges sichtbar');

    // Runde Dose: radiale Deckfläche bei Optik schön, Unterseite nur auf glatter Platte
    await zp.setInputFiles('#fileInput', path.join(ROOT, 'testdata', 'Rund-Dose.3mf'));
    await zp.waitForFunction(() => document.querySelectorAll('#findingsList > *').length > 0 && /Dose/i.test(appState.fileName || ''), null, { timeout: 120000 });
    await zp.waitForTimeout(300);
    const dQ = await pats('quality'), dB = await pats('balanced'), dP = await pats('premium');
    ok(dQ.top === 'archimedeanchords' && dP.top === 'archimedeanchords', `Runde Dose, Optik schön: Spirale auf der Deckfläche (${dQ.top})`);
    ok(dB.top !== 'archimedeanchords', `Runde Dose, Optik ordentlich: keine Spirale (${dB.top})`);
    ok(dQ.bottom !== 'archimedeanchords', 'Texturplatte: Unterseite bleibt linear (Textur bestimmt die Optik)');
    await setPlate('High Temp Plate');
    ok((await pats('quality')).bottom === 'archimedeanchords', 'glatte Platte: Spirale auch auf der Unterseite');
    await setPlate('auto');

    const T = await measure(SAMPLE, ['auto', 'petg']);
    const tw = (p) => T['auto/' + p];
    ok(tw('quick').t < tw('balanced').t && tw('balanced').t < tw('quality').t && tw('quality').t < tw('premium').t, 'TreeBowl (filigran): Quick < Alltag < Sichtteil < Fest & schön');
    const unknown = [...new Set(Object.values(B).concat(Object.values(T)).flatMap(v => v.unknown))];
    ok(unknown.length === 0, 'alle geschriebenen Parameter existieren in Bambu Studio (Projektdatei)', unknown.join(', '));
    await zp.close();
  }

  console.log('Mobil (390 px)');
  const mob = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mob.goto(HTML);
  await mob.setInputFiles('#fileInput', SAMPLE);
  await mob.waitForFunction(() => document.querySelectorAll('#findingsList > *').length > 0, null, { timeout: 120000 });
  await mob.evaluate(() => document.querySelectorAll('details.tool').forEach(d => { d.open = true; }));
  for (const step of ['optimize', 'audit', 'tools', 'expert']) {
    await mob.click(`.nav-item[data-step="${step}"]`);
    await mob.waitForTimeout(300);
    ok(!(await mob.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), `kein horizontales Scrollen auf dem Handy (${step})`);
  }
  await mob.close();

  console.log('Offline / Fehlerfreiheit');
  ok(external.length === 0, 'keine externen Netzwerkanfragen', external.slice(0, 3).join(', '));
  ok(errors.length === 0, 'keine JS-Konsolenfehler', errors.slice(0, 3).join(' | '));

  await browser.close();
  console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
  process.exit(failed === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
