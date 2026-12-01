/*
 * tests/p2s-core.test.js – Mini-Testharness (ohne Abhängigkeiten).
 * Aufruf: node tests/p2s-core.test.js
 */
'use strict';

const path = require('path');
const C = require(path.join(__dirname, '..', 'src', 'p2s-core.js'));

let passed = 0;
let failed = 0;

function ok(cond, name) {
  if (cond) { passed++; console.log(`  ok   ${name}`); }
  else { failed++; console.error(`  FAIL ${name}`); }
}

function approx(a, b, eps, name) {
  ok(Math.abs(a - b) <= (eps || 1e-9), `${name} (erwartet ~${b}, ist ${a})`);
}

// --- escapeHtml ---
console.log('escapeHtml');
ok(C.escapeHtml('<img src=x onerror=alert(1)>') === '&lt;img src=x onerror=alert(1)&gt;', 'escaped < >');
ok(C.escapeHtml('"a" & \'b\'') === '&quot;a&quot; &amp; &#39;b&#39;', 'escaped quotes & amp');

// --- Helpers ---
console.log('getVal/toNum/asArray/formatDuration');
ok(C.getVal({ a: 1 }, 'a') === 1 && C.getVal({}, 'a', 5) === 5, 'getVal');
ok(C.toNum(['25%']) === 25 && C.toNum('x', 7) === 7 && C.toNum(null, 3) === 3, 'toNum');
ok(C.asArray('PLA').length === 1 && C.asArray(null).length === 0 && C.asArray([1, 2]).length === 2, 'asArray');
ok(C.formatDuration(0) === '–' && C.formatDuration(3660) === '1 Std. 1 Min.', 'formatDuration');

// --- Matrizen ---
console.log('parseMatrix/formatMatrix/applyTransform');
const ident = C.parseMatrix('');
ok(JSON.stringify(ident) === JSON.stringify([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 'parseMatrix Default = Identität');
const t = C.parseMatrix('1 0 0 0 1 0 0 0 1 10 20 0');
const p = C.applyTransform([1, 2, 3], t);
ok(p[0] === 11 && p[1] === 22 && p[2] === 3, 'applyTransform Translation');
approx(C.parseMatrix(C.formatMatrix(t))[9], 10, 1e-9, 'format/parse roundtrip');

// --- Geometrie ---
console.log('Geometrie');
const square = [[0, 0], [10, 0], [10, 10], [0, 10], [5, 5]];
const hull = C.computeConvexHull(square);
ok(hull.length === 4, 'ConvexHull Quadrat hat 4 Ecken (Innenpunkt entfernt)');
ok(C.pointInPolygon([5, 5], hull) === true && C.pointInPolygon([15, 5], hull) === false, 'pointInPolygon');
approx(C.hullDistance([[0, 0], [10, 0], [10, 10], [0, 10]], [[13, 0], [23, 0], [23, 10], [13, 10]]), 3, 1e-9, 'hullDistance Abstand 3 mm');
ok(C.hullDistance([[0, 0], [10, 0], [10, 10], [0, 10]], [[5, 5], [15, 5], [15, 15], [5, 15]]) === 0, 'hullDistance Überlappung = 0');
approx(C.ViewerGeometry2D.polygonArea(hull), 100, 1e-9, 'polygonArea Quadrat = 100');
ok(C.ViewerGeometry2D.polygonsIntersect(hull, [[5, 5], [15, 5], [15, 15], [5, 15]]) === true, 'polygonsIntersect true');
ok(C.ViewerGeometry2D.polygonsIntersect(hull, [[20, 20], [30, 20], [30, 30], [20, 30]]) === false, 'polygonsIntersect false');

// --- evaluatePlateLayout ---
console.log('evaluatePlateLayout');
function mkObj(name, minX, minY, w, d, z) {
  const hullPts = [[minX, minY], [minX + w, minY], [minX + w, minY + d], [minX, minY + d]];
  return {
    name,
    bounds: { minX, maxX: minX + w, minY, maxY: minY + d, minZ: 0, maxZ: z },
    size: { x: w, y: d, z },
    footprint: { x: w, y: d },
    hull: hullPts,
    issues: [],
    severity: 'ok'
  };
}
const cfg = { brim_type: 'auto_brim', filament_type: ['PLA'] };
let objs = [mkObj('A', 50, 50, 10, 10, 5)];
C.evaluatePlateLayout(objs, cfg);
ok(objs[0].severity === 'ok', 'einzelnes sauberes Teil = ok');

objs = [mkObj('Cutter', 2, 2, 10, 10, 5)];
C.evaluatePlateLayout(objs, cfg);
ok(objs[0].severity === 'crit' && objs[0].issues.some(i => i.msg.includes('Cutter')), 'Cutter-Zone = crit');

objs = [mkObj('Schwebend', 50, 50, 10, 10, 5)];
objs[0].bounds.minZ = 3; objs[0].bounds.maxZ = 8;
C.evaluatePlateLayout(objs, cfg);
ok(objs[0].issues.some(i => i.msg.includes('Druckbett')), 'schwebendes Teil = crit');

objs = [mkObj('A', 50, 50, 20, 20, 5), mkObj('B', 55, 50, 20, 20, 5)];
C.evaluatePlateLayout(objs, cfg);
ok(objs[0].severity === 'crit' && objs[1].severity === 'crit', 'Kollision zweier Teile = crit bei beiden');

objs = [mkObj('A', 50, 50, 20, 20, 5), mkObj('B', 90, 50, 20, 20, 5)];
C.evaluatePlateLayout(objs, cfg);
ok(objs[0].severity === 'ok', 'Abstand 20 mm = ok');

objs = [mkObj('Turm', 100, 100, 10, 10, 60)];
C.evaluatePlateLayout(objs, { brim_type: 'no_brim', filament_type: ['PLA'] });
ok(objs[0].severity === 'warn' && objs[0].issues.some(i => i.msg.includes('Kippgefahr')), 'hoher schlanker Turm ohne Brim = warn');

// --- detectMaterialCategory ---
console.log('detectMaterialCategory');
ok(C.detectMaterialCategory({ filament_type: ['PETG'] }).code === 'petg', 'PETG erkannt');
ok(C.detectMaterialCategory({ filament_settings_id: ['Bambu PA-CF'] }).code === 'pa_cf', 'PA-CF erkannt');
ok(C.detectMaterialCategory({ filament_type: ['TPU 95A'] }).code === 'tpu', 'TPU erkannt');
ok(C.detectMaterialCategory({}).code === 'pla', 'Fallback PLA');
ok(C.detectMaterialCategory({ filament_type: ['PLA', 'PLA', 'PLA'] }).label === 'PLA', 'Material-Label ohne Duplikate');

// --- computeAuditScore ---
console.log('computeAuditScore');
const s0 = C.computeAuditScore([{ level: 'ok' }, { level: 'ok' }]);
ok(s0.score === 100 && s0.crit === 0, 'alles ok = 100');
const s1 = C.computeAuditScore([{ level: 'crit' }, { level: 'warn' }, { level: 'warn' }, { level: 'info' }]);
ok(s1.score === 100 - 25 - 14 - 2 && s1.crit === 1 && s1.warn === 2 && s1.info === 1, 'Gewichtung crit/warn/info');
const s2 = C.computeAuditScore(Array.from({ length: 10 }, () => ({ level: 'crit' })));
ok(s2.score === 0, 'Score begrenzt auf 0');

// --- MATERIAL_THERMAL ---
console.log('MATERIAL_THERMAL');
ok(C.MATERIAL_THERMAL.tpu.mvs === 3.5 && C.MATERIAL_THERMAL.abs_asa.enclosure === true, 'TPU/ABS-Werte vorhanden');
ok(Object.keys(C.MATERIAL_THERMAL).length === 8, '8 Materialkategorien');


// --- arrMin/arrMax (ohne Spread) ---
console.log('arrMin/arrMax');
ok(C.arrMin([{ v: 3 }, { v: 1 }, { v: 2 }], o => o.v) === 1 && C.arrMax([{ v: 3 }, { v: 1 }], o => o.v) === 3, 'arrMin/arrMax');
const big = Array.from({ length: 300000 }, (_, i) => i);
ok(C.arrMin(big, v => v) === 0 && C.arrMax(big, v => v) === 299999, 'arrMin/arrMax mit 300k Elementen (kein Stack-Fehler)');

// --- Mesh-Scanner ---
console.log('scanMeshXml');
const { scanMeshXml } = require(path.join(__dirname, '..', 'src', 'p2s-mesh.js'));
const verts = [];
for (let i = 0; i < 1000; i++) verts.push(`<vertex x="${i}" y="${i % 7}" z="${i % 11}"/>`);
const xml = `<model><resources><object id="2" type="model"><mesh><vertices>${verts.join('')}</vertices></mesh></object>` +
  `<object id="5"><components><component p:path="/3D/Objects/o.model" objectid="2" transform="1 0 0 0 1 0 0 0 1 5 6 7"/></components></object></resources></model>`;
const r = scanMeshXml(xml, 100);
ok(r.objects['2'].total === 1000, 'Vertex-Anzahl');
ok(r.objects['2'].pts.length / 3 < 150 && r.objects['2'].pts.length / 3 >= 100, 'Stichprobe begrenzt (~100 + 6 Extrema)');
let maxX = -Infinity; for (let i = 0; i < r.objects['2'].pts.length; i += 3) maxX = Math.max(maxX, r.objects['2'].pts[i]);
ok(maxX === 999, 'Extrempunkt (max X) bleibt trotz Stichprobe exakt');
ok(r.objects['5'].comps.length === 1 && r.objects['5'].comps[0].path === '/3D/Objects/o.model' && r.objects['5'].comps[0].objectid === '2', 'Komponente + externer Pfad');
const rg = scanMeshXml('<model><object id="1"><mesh><vertices><vertex z="3" y="2" x="1"/></vertices></mesh></object></model>', 100);
ok(rg.objects['1'].pts[0] === 1 && rg.objects['1'].pts[2] === 3, 'abweichende Attribut-Reihenfolge (Fallback)');
ok(scanMeshXml(new TextEncoder().encode(xml), 100).objects['2'].total === 1000, 'Uint8Array-Eingabe');

// --- Coach-Logik ---
console.log('Coach: Urteil / Vorschlag / Anzeige');
ok(C.computeVerdict({ score: 100, crit: 0, warn: 0, info: 0 }).level === 'ok', 'Urteil ok');
ok(C.computeVerdict({ score: 86, crit: 0, warn: 2, info: 1 }).level === 'warn', 'Urteil warn');
ok(C.computeVerdict({ score: 60, crit: 1, warn: 0, info: 0 }).level === 'crit', 'Urteil crit');
ok(C.suggestPurpose('TreeBowl12.3mf', ['TreeBowl1.stl']).profile === 'quality', 'Vorschlag: Bowl -> Optik');
ok(C.suggestPurpose('Wandhalter.3mf', []).profile === 'strength', 'Vorschlag: Halter -> Festigkeit');
ok(C.suggestPurpose('Gewinde-Deckel.3mf', []).profile === 'stiffness', 'Vorschlag: Gewinde -> Passgenau');
ok(C.suggestPurpose('xyz.3mf', ['Teil1']).profile === 'balanced' && C.suggestPurpose('xyz.3mf', ['Teil1']).reason === null, 'Vorschlag: neutral ohne Begruendung');
ok(C.shortValue('["0.2","0.2","0.2"]') === '0.2' && C.shortValue('"abc"') === '"abc"', 'shortValue Arrays zusammengefasst');
ok(C.shortValue('x'.repeat(60)).length === 28, 'shortValue kuerzt');
ok(C.friendlyParamName('wall_loops', 'Wandlinien / Außenkonturen (Wall Loops)') === 'Wandlinien / Außenkonturen', 'friendlyParamName mit KB-Titel');
ok(C.friendlyParamName('brim_width') === 'Brim width', 'friendlyParamName ohne KB-Titel');
ok(C.paramRank('nozzle_temperature_initial_layer') < C.paramRank('sparse_infill_density'), 'Rang: Temperatur vor Infill');
const bf = [{ level: 'warn', badge: 'Infill', title: 'Kreuzendes Muster (grid)', desc: 'A 5 mm' }, { level: 'crit', badge: 'Layout-Fehler', title: 'Teil', desc: 'Kollision 2.5 mm' }, { level: 'ok', badge: 'OK', title: 'x', desc: 'y' }];
const af = [{ level: 'crit', badge: 'Layout-Fehler', title: 'Teil', desc: 'Kollision 3.1 mm' }];
const an = C.annotateFindings(bf, af);
ok(an[0].resolved === true && an[1].resolved === false && an[2].resolved === false, 'annotateFindings: behoben/offen (Zahlen normalisiert)');
ok(Object.keys(C.PURPOSES).length === 5, '5 Einsatzziele');

// --- Skalierung ---
console.log('Skalierung');
const so = mkObj('S', 100, 100, 40, 20, 60);
so.origWorldBounds = { minX: 100, maxX: 140, minY: 100, maxY: 120, minZ: 0, maxZ: 60 };
so.origTransform = [1, 0, 0, 0, 1, 0, 0, 0, 1, 120, 110, 0];
so.footprint = { minX: 100, maxX: 140, minY: 100, maxY: 120, x: 40, y: 20 };
const scl2 = C.scaledObjectCopy(so, 2);
approx(scl2.size.x, 80, 1e-9, 'Groesse x verdoppelt');
approx(scl2.size.z, 120, 1e-9, 'Hoehe verdoppelt');
approx((scl2.bounds.minX + scl2.bounds.maxX) / 2, 120, 1e-9, 'Mittelpunkt X bleibt');
ok(scl2.bounds.minZ === 0, 'Z-Unterkante bleibt auf dem Bett');
approx(scl2.origTransform[0], 2, 1e-9, 'Transform linear x2');
approx(scl2.origTransform[9], 120, 1e-9, 'Transform-Translation um Mitte (Pivot) korrekt');
// Konsistenz: transformierter Ursprung-Eckpunkt entspricht den skalierten Bounds
const cornerOrig = C.applyTransform([-20, -10, 0], so.origTransform); // Objektlokal: Mitte bei Translation (120,110)
const cornerNew = C.applyTransform([-20, -10, 0], scl2.origTransform);
approx(cornerNew[0] - 120, 2 * (cornerOrig[0] - 120), 1e-9, 'Skalierung konsistent mit Transform (X)');
ok(Math.abs(C.scaledObjectCopy(so, 1).size.x - 40) < 1e-9, 'Faktor 1 = unveraendert');
ok(C.maxFitScalePercent([{ size: { x: 100, y: 50, z: 100 } }]) === 246 || C.maxFitScalePercent([{ size: { x: 100, y: 50, z: 100 } }]) === 246, 'maxFitScale: 246 % bei 100 mm Kantenlaenge');
ok(C.maxFitScalePercent([{ size: { x: 100, y: 50, z: 200 } }]) === 125, 'maxFitScale begrenzt durch Hoehe (251/200)');
ok(C.computeScaledWalls({ scale: 1, wallLoops: 3, lineWidth: 0.42, minDim: 50 }) === 3, 'Wandlinien bei 100 % unveraendert');
ok(C.computeScaledWalls({ scale: 2, wallLoops: 3, lineWidth: 0.42, minDim: 50 }) === 5, 'Wandlinien 3 -> 5 bei 200 %');
ok(C.computeScaledWalls({ scale: 0.5, wallLoops: 3, lineWidth: 0.42, minDim: 50 }) === 2, 'Wandlinien 3 -> 2 bei 50 %');
ok(C.computeScaledWalls({ scale: 0.2, wallLoops: 5, lineWidth: 0.42, minDim: 10 }) === 2, 'Minimum 2 Wandlinien');
ok(C.computeScaledWalls({ scale: 4, wallLoops: 6, lineWidth: 0.42, minDim: 100 }) <= 8, 'Maximum 8 Wandlinien');
ok(C.computeScaledWalls({ scale: 1.5, wallLoops: 4, lineWidth: 0.42, minDim: 6 }) <= Math.max(2, Math.floor(0.25 * 6 * 1.5 / 0.42)), 'Waende nie > 25 % der kleinsten Kante');
ok(C.computeScaledShell(5, 0.2, 1) === 5 && C.computeScaledShell(5, 0.2, 4) === 10 && C.computeScaledShell(5, 0.2, 0.25) === 3, 'Deckschichten wachsen/schrumpfen begrenzt');
ok(C.estimateScaleEffort(2).material > 4 && C.estimateScaleEffort(0.5).time < 0.5, 'Aufwandsschaetzung monoton');

console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed === 0 ? 0 : 1);
