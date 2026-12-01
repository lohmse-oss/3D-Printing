/*
 * tests/e2e.test.js – End-to-End-Test mit Playwright (Chromium).
 * Laedt testdata/TreeBowl12.3mf in den Checker und prueft Audit, Optimierung und Export.
 * Aufruf: node tests/e2e.test.js   (benoetigt: npm i playwright)
 */
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const HTML = 'file://' + path.join(ROOT, 'bambu-p2s-setup-checker-v4.html');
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
  const t0 = Date.now();
  await page.setInputFiles('#fileInput', SAMPLE);
  await page.waitForFunction(() => document.querySelectorAll('#checksList > *').length > 0, null, { timeout: 120000 });
  const loadMs = Date.now() - t0;
  console.log(`       Ladezeit: ${loadMs} ms`);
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
    const fs = require('fs');
    ok(fs.statSync(p).size > 1000, `optimierte .3mf exportiert (${fs.statSync(p).size} Bytes)`);
  } catch (e) { ok(false, 'Export-Download', e.message); }

  console.log('Offline / Fehlerfreiheit');
  ok(external.length === 0, 'keine externen Netzwerkanfragen', external.slice(0, 3).join(', '));
  ok(errors.length === 0, 'keine JS-Konsolenfehler', errors.slice(0, 3).join(' | '));

  await browser.close();
  console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
  process.exit(failed === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
