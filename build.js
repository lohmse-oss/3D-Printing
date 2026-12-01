/*
 * build.js – baut aus src/ die eigenstaendige Single-File-HTML (kein Netzwerk, keine Nachbardateien).
 * Aufruf: node build.js            -> schreibt bambu-p2s-setup-checker-v4.html
 *         node build.js --check    -> prueft nur, ob die Datei aktuell ist (Exit 1 wenn nicht)
 */
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
const OUT = path.join(__dirname, 'bambu-p2s-setup-checker-v4.html');
const read = (f) => fs.readFileSync(path.join(SRC, f), 'utf8');

const parts = {
  JSZIP: read('vendor/jszip.min.js'),
  CSS: read('styles.css'),
  CORE: read('p2s-core.js'),
  MESH: read('p2s-mesh.js'),
  GUIDE: read('p2s-guide.js'),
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
  if (cur !== html) { console.error('bambu-p2s-setup-checker-v4.html ist nicht aktuell – "node build.js" ausfuehren.'); process.exit(1); }
  console.log('aktuell');
} else {
  fs.writeFileSync(OUT, html);
  console.log(`geschrieben: ${path.basename(OUT)} (${(html.length / 1024).toFixed(0)} KB)`);
}
