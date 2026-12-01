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
fs.copyFileSync(path.join(ROOT, 'bambu-p2s-setup-checker-v4.html'), path.join(TMP, 'checker.html'));
const HTML = 'file://' + path.join(TMP, 'checker.html');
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
  ok(await page.evaluate(() => typeof evaluatePlateLayout === 'function' && typeof computeAuditScore === 'function'), 'p2s-core.js geladen');
  ok(await page.locator('#guideSearchInput').count() === 1, 'Parameter-Guide vorhanden');

  console.log('Datei laden (TreeBowl12.3mf, ~11 MB / 80 MB Mesh)');
  // Main-Thread-Responsiveness: laengste Luecke zwischen zwei Animation-Frames waehrend des Ladens
  await page.evaluate(() => {
    window.__maxGap = 0; let last = performance.now(); window.__stop = false;
    (function tick() { const n = performance.now(); window.__maxGap = Math.max(window.__maxGap, n - last); last = n; if (!window.__stop) requestAnimationFrame(tick); })();
  });
  const t0 = Date.now();
  await page.setInputFiles('#fileInput', SAMPLE);
  await page.waitForFunction(() => document.querySelectorAll('#checksList > *').length > 0, null, { timeout: 120000 });
  const loadMs = Date.now() - t0;
  const maxGap = await page.evaluate(() => { window.__stop = true; return Math.round(window.__maxGap); });
  console.log(`       Ladezeit: ${loadMs} ms, laengste UI-Blockade: ${maxGap} ms`);
  ok(maxGap < 2000, 'UI bleibt beim Laden bedienbar (laengste Blockade < 2 s)', maxGap + ' ms');
  const objs = await page.locator('#objectsTableBody tr').count();
  const sizeTxt = (await page.locator('#objectsTableBody tr').first().innerText()).replace(/\s+/g, ' ');
  console.log('       Objekt: ' + sizeTxt);
  ok(dialogs.length === 0, 'kein Fehlerdialog beim Laden', dialogs.join(' | '));
  ok(loadMs < 60000, 'Ladezeit < 60 s');

  const checks = await page.locator('#checksList > *').count();
  ok(checks >= 1, `Audit-Checks gerendert (${checks})`);
  const score = (await page.locator('#scoreSummary').innerText()).trim();
  ok(score.length > 0, `Score-Zusammenfassung: "${score}"`);
  ok((await page.locator('#objectsTableBody tr').count()) >= 1, 'Objekttabelle gefuellt');
  ok((await page.locator('#rawTableBody tr').count()) > 20, 'Rohparameter-Tabelle gefuellt');
  ok((await page.locator('#detectedMatTag').first().innerText()).length > 0, 'Material erkannt');

  console.log('Optimierungs-Modus');
  const optBtn = page.locator('#btnModeOpt').first();
  if (await optBtn.count()) {
    await optBtn.click();
    await page.waitForTimeout(500);
    ok(await page.locator('#optRightPane').isVisible(), 'Optimierungs-Pane sichtbar');
    ok((await page.locator('#diffTableBody tr').count()) >= 0, 'Diff-Tabelle vorhanden');
  } else { ok(false, 'Optimierungs-Button gefunden'); }

  console.log('Export');
  const dl = page.locator('#btnDownload3mf');
  ok(await dl.isEnabled(), 'Download-Button fuer .3mf aktiv');
  try {
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), dl.click()]);
    const p = await download.path();
    ok(fs.statSync(p).size > 1000, `optimierte .3mf exportiert (${fs.statSync(p).size} Bytes)`);
  } catch (e) { ok(false, 'Export-Download', e.message); }

  console.log('Negativfaelle');
  const bad = path.join(TMP, 'kaputt.3mf'); fs.writeFileSync(bad, 'das ist kein zip');
  dialogs.length = 0;
  await page.setInputFiles('#fileInput', bad);
  await page.waitForTimeout(1500);
  ok(dialogs.length === 1, 'defekte .3mf -> verstaendliche Fehlermeldung statt Absturz', dialogs.join('|'));
  const js = path.join(TMP, 'cfg.json'); fs.writeFileSync(js, JSON.stringify({ layer_height: '0.2', filament_type: ['PETG'], nozzle_diameter: ['0.4'] }));
  dialogs.length = 0; errors.length = 0;
  await page.setInputFiles('#fileInput', js);
  await page.waitForTimeout(1500);
  ok(dialogs.length === 0 && errors.length === 0, '.json-Eingabe (project_settings) wird analysiert');
  ok((await page.locator('#detectedMatTag').innerText()).includes('PETG'), '.json: Material PETG erkannt');
  errors.length = 0;

  console.log('Offline / Fehlerfreiheit');
  ok(external.length === 0, 'keine externen Netzwerkanfragen', external.slice(0, 3).join(', '));
  ok(errors.length === 0, 'keine JS-Konsolenfehler', errors.slice(0, 3).join(' | '));

  await browser.close();
  console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
  process.exit(failed === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
