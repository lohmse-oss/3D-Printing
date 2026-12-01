/*
 * build.js – baut aus src/ die eigenstaendige Single-File-HTML (kein Netzwerk, keine Nachbardateien).
 * Aufruf: node build.js            -> schreibt p2s-druck-coach.html
 *         node build.js --check    -> prueft nur, ob die Datei aktuell ist (Exit 1 wenn nicht)
 */
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
const OUT = path.join(__dirname, 'p2s-druck-coach.html');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf8'));
const notes = JSON.parse(read('release-notes.json'));
if (notes[0].version !== pkg.version) throw new Error(`Version ${pkg.version} (package.json) passt nicht zu release-notes.json (${notes[0].version})`);
// Deterministisch (kein Zeitstempel/Commit), damit "--check" stabil bleibt
const buildInfo = `const P2S_BUILD = ${JSON.stringify({ version: pkg.version, date: notes[0].date, notes })};`;

const parts = {
  BUILDINFO: buildInfo,
  COACH: read('p2s-coach.js'),
  JSZIP: read('vendor/jszip.min.js'),
  CSS: read('styles.css'),
  CORE: read('p2s-core.js'),
  MESH: read('p2s-mesh.js'),
  GUIDE: read('p2s-guide.js'),
  DOCTOR: read('p2s-doctor.js'),
  APP: read('p2s-app.js'),
  VIEWER: read('p2s-viewer.js')
};

let html = read('template.html');
for (const [key, val] of Object.entries(parts)) {
  const marker = `/*@@${key}@@*/`;
  if (!html.includes(marker)) throw new Error('Platzhalter fehlt: ' + marker);
  // Funktion statt String, damit "$&" o. ae. im Quelltext nicht als Ersetzungsmuster wirkt
  html = html.replace(marker, () => val.replace(/<\/script/gi, '<\\/script'));
}

if (/<script[^>]+src=/i.test(html) || /<link[^>]+href=/i.test(html)) {
  throw new Error('Single-File verletzt: externe script/link-Referenz gefunden');
}

if (process.argv.includes('--check')) {
  const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (cur !== html) { console.error('p2s-druck-coach.html ist nicht aktuell – "node build.js" ausfuehren.'); process.exit(1); }
  console.log('aktuell');
} else {
  fs.writeFileSync(OUT, html);
  console.log(`geschrieben: ${path.basename(OUT)} (${(html.length / 1024).toFixed(0)} KB)`);
}
