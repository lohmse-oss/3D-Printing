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
ok(C.suggestPurpose('TreeBowl12.3mf', ['TreeBowl1.stl']).profile === 'deco', 'Vorschlag: Bowl -> Deko & Figur');
ok(C.suggestPurpose('Wandhalter.3mf', []).profile === 'strength', 'Vorschlag: Halter -> Robust');
ok(C.suggestPurpose('Gewinde-Deckel.3mf', []).profile === 'balanced' && C.suggestPurpose('Gewinde-Deckel.3mf', []).precise === true, 'Vorschlag: Gewinde -> Alltag + Passgenau');
ok(C.suggestPurpose('Bohrlehre.3mf', []).profile === 'workshop' && C.suggestPurpose('calibration-cube.3mf', []).profile === 'quick', 'Vorschlag: Lehre -> Werkstatt, Kalibrierung -> Quick & Dirty');
// Ziel-Matrix: 9 Felder aus Optik × Festigkeit, alte Ziele weiter verstanden
ok(Object.keys(C.PURPOSES).length === 9 && C.GOAL_LOOKS.length === 3 && C.GOAL_STRENGTHS.length === 3, 'Ziel-Matrix 3 × 3');
ok(C.GOAL_LOOKS.every(l => C.GOAL_STRENGTHS.every(st => { const id = C.profileFromAxes(l.id, st.id); const a = C.goalAxes(id); return a.look === l.id && a.strength === st.id; })), 'jedes Feld eindeutig: Achsen <-> Ziel');
ok(C.normalizeProfile('speed').profile === 'quick' && C.normalizeProfile('stiffness').precise === true && C.normalizeProfile('unbekannt').profile === 'balanced', 'alte Ziele (speed, stiffness) werden umgedeutet');
ok(C.suggestPurpose('xyz.3mf', ['Teil1']).profile === 'balanced' && C.suggestPurpose('xyz.3mf', ['Teil1']).reason === null, 'Vorschlag: neutral ohne Begruendung');
ok(C.shortValue('["0.2","0.2","0.2"]') === '0.2' && C.shortValue('"abc"') === '"abc"', 'shortValue Arrays zusammengefasst');
ok(C.shortValue('x'.repeat(60)).length === 28, 'shortValue kuerzt');
ok(C.friendlyParamName('wall_loops', 'Wandlinien / Außenkonturen (Wall Loops)') === 'Wandlinien / Außenkonturen', 'friendlyParamName mit KB-Titel');
ok(C.friendlyParamName('brim_width') === 'Brim width', 'friendlyParamName ohne KB-Titel');
ok(C.paramRank('sparse_infill_density') < C.paramRank('nozzle_temperature_initial_layer'), 'Rang: zielbestimmende Werte (Infill) vor Temperatur');
ok(C.paramRank('wall_loops') === 0 && C.paramRank('layer_height') === 0 && C.paramRank('nozzle_temperature_initial_layer') === 1, 'Rang: Waende/Schichthoehe zuerst, Temperatur danach');
const bf = [{ level: 'warn', badge: 'Infill', title: 'Kreuzendes Muster (grid)', desc: 'A 5 mm' }, { level: 'crit', badge: 'Layout-Fehler', title: 'Teil', desc: 'Kollision 2.5 mm' }, { level: 'ok', badge: 'OK', title: 'x', desc: 'y' }];
const af = [{ level: 'crit', badge: 'Layout-Fehler', title: 'Teil', desc: 'Kollision 3.1 mm' }];
const an = C.annotateFindings(bf, af);
ok(an[0].resolved === true && an[1].resolved === false && an[2].resolved === false, 'annotateFindings: behoben/offen (Zahlen normalisiert)');
ok(Object.keys(C.PURPOSES).every(k => C.PURPOSES[k].label && C.PURPOSES[k].desc), 'alle Ziele mit Name und Beschreibung');

// --- Mesh: Volumen & Flaeche (Wuerfel 10x20x30) ---
const cubeXml = '<model><resources><object id="1"><mesh><vertices>' +
  [[0,0,0],[10,0,0],[10,20,0],[0,20,0],[0,0,30],[10,0,30],[10,20,30],[0,20,30]].map(v => `<vertex x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('') +
  '</vertices><triangles>' +
  [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]].map(t => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('') +
  '</triangles></mesh></object></resources></model>';
const cube = scanMeshXml(cubeXml, 100).objects['1'];
approx(cube.volume, 6000, 1e-6, 'Mesh-Volumen Quader = 6000 mm3');
approx(cube.area, 2 * (200 + 300 + 600), 1e-6, 'Mesh-Oberflaeche Quader = 2200 mm2');

// --- Mesh-Pruefung ---
console.log('Mesh-Pruefung');
approx(cube.meshCheck.openEdges + cube.meshCheck.nonManifoldEdges, 0, 0, 'geschlossener Quader: 0 Fehlerkanten');
const tris = [[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],[1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]];
const mkCube = (list, extraV) => '<model><resources><object id="1"><mesh><vertices>' +
  [[0,0,0],[10,0,0],[10,20,0],[0,20,0],[0,0,30],[10,0,30],[10,20,30],[0,20,30]].concat(extraV || []).map(v => `<vertex x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('') +
  '</vertices><triangles>' + list.map(t => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('') + '</triangles></mesh></object></resources></model>';
const open1 = scanMeshXml(mkCube(tris.slice(1)), 100).objects['1'].meshCheck;   // ein Dreieck fehlt
ok(open1.openEdges === 3 && open1.nonManifoldEdges === 0, `fehlendes Dreieck -> 3 offene Kanten (${open1.openEdges})`);
const nm1 = scanMeshXml(mkCube(tris.concat([[0, 1, 8]]), [[5, -10, 0]]), 100).objects['1'].meshCheck;   // Fremddreieck an Kante 0-1
ok(nm1.nonManifoldEdges === 1, `drittes Dreieck an einer Kante -> 1 nicht-mannigfaltige Kante (${nm1.nonManifoldEdges})`);
// ungeschweisste Eckpunkte (STL-Stil): gleiche Position, andere Indizes -> darf KEINE Fehlerkanten ergeben
const dupV = tris.map(t => t.map(i => [[0,0,0],[10,0,0],[10,20,0],[0,20,0],[0,0,30],[10,0,30],[10,20,30],[0,20,30]][i]));
const flat = [].concat(...dupV);
const dupXml = '<model><resources><object id="1"><mesh><vertices>' + flat.map(v => `<vertex x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('') + '</vertices><triangles>' +
  tris.map((t, i) => `<triangle v1="${i * 3}" v2="${i * 3 + 1}" v3="${i * 3 + 2}"/>`).join('') + '</triangles></mesh></object></resources></model>';
const dupC = scanMeshXml(dupXml, 100).objects['1'].meshCheck;
ok(dupC.openEdges === 0 && dupC.nonManifoldEdges === 0, 'ungeschweisste Eckpunkte werden verschweisst (keine Fehlalarme)');

// --- Flanken-Durchscheinen (Richtungsverteilung der Oberflaeche + Risikomodell) ---
console.log('Flanken');
const nrmOf = (xml) => scanMeshXml(xml, 100).objects['1'].normals;
const sumA = (n) => { let a = 0; for (let i = 3; i < n.length; i += 4) a += n[i]; return a; };
ok(sumA(cube.normals) > 2199.9 && sumA(cube.normals) < 2200.1, 'Normalen-Raster erhaelt die Gesamtflaeche (Quader 2200 mm2)');
const cubeFl = C.flankStats(Array.from(cube.normals));
ok(cubeFl && cubeFl.share === 0, 'Quader: kein Flankenanteil (nur 0°/90°)');
// UV-Kugel r=20: Archimedes -> |nz| gleichverteilt -> 15–75° ≈ 70,7 % der Flaeche, je zur Haelfte oben/unten
function uvSphere(rev) {
  const R = 20, nu = 48, nv = 24, V = [], T = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < nu; i++) {
    const th = Math.PI * j / nv, ph = 2 * Math.PI * i / nu;
    V.push([R * Math.sin(th) * Math.cos(ph), R * Math.sin(th) * Math.sin(ph), R * Math.cos(th)]);
  }
  const id = (i, j) => j * nu + (i % nu);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = id(i, j), b = id(i + 1, j), c = id(i + 1, j + 1), d = id(i, j + 1);
    if (j > 0) T.push(rev ? [a, c, b] : [a, b, c]);
    if (j < nv - 1) T.push(rev ? [a, d, c] : [a, c, d]);
  }
  return '<model><resources><object id="1"><mesh><vertices>' + V.map(v => `<vertex x="${v[0]}" y="${v[1]}" z="${v[2]}"/>`).join('') +
    '</vertices><triangles>' + T.map(t => `<triangle v1="${t[0]}" v2="${t[1]}" v3="${t[2]}"/>`).join('') + '</triangles></mesh></object></resources></model>';
}
const sphA = C.flankStats(Array.from(nrmOf(uvSphere(false)))), sphB = C.flankStats(Array.from(nrmOf(uvSphere(true))));
ok(sphA.share > 0.66 && sphA.share < 0.75, `Kugel: Flankenanteil ~71 % (${(sphA.share * 100).toFixed(1)} %)`);
ok(Math.abs(sphA.up - sphA.down) < 0.03, 'Kugel: oben/unten ausgeglichen');
ok(Math.abs(sphA.share - sphB.share) < 0.01 && Math.abs(sphA.up - sphB.up) < 0.01, 'umgekehrte Dreiecksreihenfolge liefert dieselben Flanken (Normalen werden nach aussen gedreht)');
// Quader um X um 45° kippen: +-y/+-z-Flaechen werden 45°-Flanken (4 von 6 Flaechen), +-x bleiben senkrecht
const c45 = Math.SQRT1_2, tilt = [1, 0, 0, 0, c45, c45, 0, -c45, c45, 0, 0, 0];
approx(C.flankStats(Array.from(cube.normals), tilt).share, 1000 / 2200, 1e-6, 'um X gekippter Quader (10x20x30): y-/z-Flaechen werden 45°-Flanken, x-Flaechen bleiben senkrecht');
const scaledN = C.transformNormals([0, 0, 1, 10], [2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0]);
approx(scaledN[3], 40, 1e-9, 'Skalierung x2 -> Flaeche x4');
const egg = { flank: { up: .107, down: .106, share: .213 }, volumeMm3: 384277, areaMm2: 87067 };
const cfgGet = (o) => (k, fb) => (o[k] !== undefined ? o[k] : fb);
const eggCfg = { wall_loops: 2, outer_wall_line_width: .42, inner_wall_line_width: .45, sparse_infill_line_width: .45, line_width: .42, layer_height: .2,
  top_shell_layers: 5, top_shell_thickness: 1, bottom_shell_layers: 3, bottom_shell_thickness: 0, sparse_infill_density: '15%', sparse_infill_pattern: 'grid' };
const eggIn = C.flankInputs(cfgGet(eggCfg));
const eggR = C.flankRisk(egg, eggIn);
ok(eggR && eggR.risky && eggR.spacing === 6 && Math.abs(eggR.wallWidth - 0.87) < 1e-9, 'Egg-Dispenser (2 Wände, 15 % Grid, 5/3 Schichten): Risiko erkannt');
const eggFix = C.planFlankFix(egg, eggIn);
ok(eggFix.ok && eggFix.wall_loops === 3 && eggFix.bottom_shell_layers === 4 && eggFix.sparse_infill_density === 20, 'Korrektur: 3 Wände, 4 Bodenschichten, 20 % Infill');
ok(!C.flankRisk(egg, Object.assign({}, eggIn, { wallLoops: eggFix.wall_loops, botLayers: eggFix.bottom_shell_layers, density: eggFix.sparse_infill_density })).risky, 'nach der Korrektur kein Risiko mehr');
const eggKeep = C.planFlankFix(egg, eggIn, { keepDensity: true });
ok(eggKeep.ok && eggKeep.sparse_infill_density === 15 && eggKeep.wall_loops >= 4, 'ohne Infill-Aenderung: stattdessen mehr Waende/Schichten');
ok(!C.flankRisk(egg, Object.assign({}, eggIn, { wallLoops: 4, density: 35, pattern: 'crosshatch' })).risky, 'Profil "Steifigkeit" (4 Waende, 35 %) ist unkritisch');
ok(C.flankRisk(Object.assign({}, egg, { flank: { up: 0, down: 0, share: 0 } }), eggIn) === null, 'ohne Flanken (Quader): nicht relevant');
ok(C.flankRisk(Object.assign({}, egg, { volumeMm3: 5000 }), eggIn) === null, 'duenne Schale (Dicke < 4 mm): kein Infill zum Durchscheinen');
ok(C.flankRisk(egg, Object.assign({}, eggIn, { spiral: true })) === null, 'Vasenmodus: nicht relevant');
ok(C.flankRisk(egg, Object.assign({}, eggIn, { density: 0 })) === null, 'Infill 0 %: nicht relevant');
ok(C.flankRisk(Object.assign({}, egg, { flank: { up: .2, down: .02, share: .22 } }), eggIn).weakest === 'top', 'ohne nennenswerte Unterseiten zaehlt nur die Deckschicht');
ok(C.flankRisk(egg, Object.assign({}, eggIn, { pattern: 'rectilinear' })).spacing === 3, 'einrichtungs-Muster: halber Linienabstand');
ok(C.flankInputs(cfgGet({ sparse_infill_density: ['25%'], wall_loops: ['3'] })).density === 25, 'flankInputs liest Arrays und Prozentwerte');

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

// --- Kosten / Passung ---
console.log('Kosten & Passung');
const est = C.estimatePrint({ volume: 125000, area: 15000, height: 50, wallLoops: 3, lineWidth: 0.42, topLayers: 5, bottomLayers: 4, layerHeight: 0.2, infillDensity: 0.15, materialCode: 'pla' });
ok(est.grams > 30 && est.grams < 55, `Schaetzung 50-mm-Wuerfel PLA plausibel (${est.grams.toFixed(0)} g)`);
ok(est.seconds > 3600 && est.seconds < 4 * 3600, `Zeit plausibel (${(est.seconds / 3600).toFixed(1)} h)`);
const est2 = C.estimatePrint({ volume: 125000, area: 15000, height: 50, wallLoops: 5, lineWidth: 0.42, topLayers: 5, bottomLayers: 4, layerHeight: 0.2, infillDensity: 0.25, materialCode: 'pla' });
ok(est2.grams > est.grams && est2.seconds > est.seconds, 'mehr Waende/Infill = mehr Material und Zeit');
const est3 = C.estimatePrint({ volume: 125000, area: 15000, height: 50, wallLoops: 3, lineWidth: 0.42, topLayers: 5, bottomLayers: 4, layerHeight: 0.2, infillDensity: 0.15, materialCode: 'abs_asa' });
ok(est3.grams < est.grams, 'ABS leichter als PLA bei gleichem Volumen');
ok(C.estimatePrint({ volume: 10, area: 1000, height: 5, wallLoops: 3, lineWidth: 0.42, topLayers: 5, bottomLayers: 4, layerHeight: 0.2, infillDensity: 0.15, materialCode: 'pla' }).mm3 <= 10, 'Verbrauch nie groesser als das Bauteilvolumen');
// Zeit aus echten Parametern (Tempo, Volumenstrom, Bügeln) statt pauschalem Ziel-Faktor
const P0 = { volume: 125000, area: 15000, height: 50, wallLoops: 2, lineWidth: 0.42, topLayers: 5, bottomLayers: 3, layerHeight: 0.2, infillDensity: 0.15, materialCode: 'pla',
  speeds: { outer: 200, inner: 300, infill: 270, top: 200, solid: 250 }, mvs: 21 };
const eBase = C.estimatePrint(P0);
ok(eBase.seconds > 0 && eBase.effSpeeds && eBase.effSpeeds.infill <= 21 / (0.2 * 0.42) + 1e-9, `Volumenstrom deckelt das Infill-Tempo (${eBase.effSpeeds.infill.toFixed(0)} mm/s)`);
ok(C.estimatePrint(Object.assign({}, P0, { mvs: 12 })).seconds > eBase.seconds, 'kleinerer Volumenstrom = laengere Druckzeit');
ok(C.estimatePrint(Object.assign({}, P0, { speeds: Object.assign({}, P0.speeds, { outer: 60 }) })).seconds > eBase.seconds, 'langsamere Aussenwand = laengere Druckzeit');
ok(C.estimatePrint(Object.assign({}, P0, { ironing: { speed: 30, spacing: 0.15 } })).seconds > eBase.seconds, 'Bügeln kostet Zeit');
const eFast = C.estimatePrint(Object.assign({}, P0, { layerHeight: 0.24, infillDensity: 0.10, topLayers: 4 }));
const eFine = C.estimatePrint(Object.assign({}, P0, { layerHeight: 0.16, wallLoops: 3, speeds: Object.assign({}, P0.speeds, { outer: 90, top: 100 }), ironing: { speed: 30, spacing: 0.15 } }));
ok(eFast.seconds < eBase.seconds && eBase.seconds < eFine.seconds, `Schnell < Standard < Optik (${(eFast.seconds / 60).toFixed(0)} / ${(eBase.seconds / 60).toFixed(0)} / ${(eFine.seconds / 60).toFixed(0)} min)`);
ok(eFast.grams < eBase.grams, 'Schnell spart Material');
// Muster in der Schaetzung: kurze Gyroid-Wege bremsen bei geringer Beschleunigung, Lightning spart Material
{
  const lowAcc = Object.assign({}, P0, { accel: { def: 2000, infill: 2000 } });
  const eGrid = C.estimatePrint(Object.assign({}, lowAcc, { pattern: 'grid' }));
  const eGyr = C.estimatePrint(Object.assign({}, lowAcc, { pattern: 'gyroid' }));
  const eLight = C.estimatePrint(Object.assign({}, lowAcc, { pattern: 'lightning' }));
  ok(eGyr.seconds > eGrid.seconds, `Gyroid langsamer als Gitter (${(eGyr.seconds / 60).toFixed(0)} / ${(eGrid.seconds / 60).toFixed(0)} min)`);
  ok(eLight.grams < eGrid.grams && eLight.seconds < eGrid.seconds, 'Lightning spart Material und Zeit');
  ok(C.estimatePrint(Object.assign({}, lowAcc, { pattern: 'unbekannt' })).seconds > 0, 'unbekanntes Muster -> Standardwerte');
}
// Muster-Auswahl je Festigkeit
ok(C.chooseInfillPattern('strong', 'grid') === 'gyroid', 'fest -> Gyroid');
ok(C.chooseInfillPattern('light', 'grid') === 'lightning', 'leicht -> Lightning');
ok(C.chooseInfillPattern('light', 'grid', { precise: true }) === 'crosshatch', 'leicht + passgenau -> Crosshatch (Lightning traegt keine Waende)');
ok(C.chooseInfillPattern('normal', 'grid') === 'crosshatch' && C.chooseInfillPattern('normal', 'cubic') === 'crosshatch', 'normal: kreuzendes Muster -> Crosshatch');
ok(C.chooseInfillPattern('normal', 'gyroid') === 'gyroid', 'normal: kreuzungsfreies Muster bleibt');
ok(C.patternLabel('archimedeanchords') === 'Spirale (Archimedes)' && C.patternLabel('gyroid') === 'Gyroid' && C.patternLabel('xyz') === 'xyz', 'patternLabel');
// Rundheit und radiale Deck-/Unterseite
{
  const circle = Array.from({ length: 96 }, (_, i) => [30 * Math.cos(i * Math.PI / 48), 30 * Math.sin(i * Math.PI / 48)]);
  const square = [[0, 0], [40, 0], [40, 40], [0, 40]];
  approx(C.hullCircularity(circle), 1, 0.01, 'Rundheit Kreis');
  approx(C.hullCircularity(square), Math.PI / 4, 0.001, 'Rundheit Quadrat');
  ok(C.hullCircularity([[0, 0], [1, 1]]) === 0, 'Rundheit: zu wenige Punkte -> 0');
  const disc = { hull: circle, flank: { flatUp: 0.3, flatDown: 0.3 } };
  ok(C.radialSurfaceFit([disc], 'top') && C.radialSurfaceFit([disc], 'bottom'), 'runde Dose -> radial oben und unten');
  ok(!C.radialSurfaceFit([{ hull: square, flank: { flatUp: 0.3, flatDown: 0.3 } }], 'top'), 'Quader -> nicht radial');
  ok(!C.radialSurfaceFit([{ hull: circle, flank: { flatUp: 0.01, flatDown: 0.3 } }], 'top'), 'Kugelkappe ohne Deckflaeche -> nicht radial');
  ok(!C.radialSurfaceFit([disc, { hull: square, flank: { flatUp: 0.3 } }], 'top'), 'gemischte Platte -> nicht radial');
  ok(!C.radialSurfaceFit([], 'top'), 'leere Platte -> nicht radial');
}
// flankStats: waagerechte Flaechen getrennt nach oben/unten (je Dreieck: Normale x,y,z + Flaeche)
{
  const flat = [0, 0, 1, 10,  0, 0, -1, 6,  1, 0, 0, 4];
  const fs = C.flankStats(flat, null);
ok(fs && Math.abs(fs.flatUp - 0.5) < 1e-9 && Math.abs(fs.flatDown - 0.3) < 1e-9 && fs.share === 0, `flankStats: Deckel und Boden erkannt (${fs && fs.flatUp.toFixed(2)} / ${fs && fs.flatDown.toFixed(2)})`);
}
// Bett-Temperatur-Schluessel je Platte (Bambu kennt kein "bed_temperature")
ok(C.bedTempKey({ curr_bed_type: 'Textured PEI Plate', textured_plate_temp: ['55'] }) === 'textured_plate_temp', 'Bett-Temperatur: Textured PEI -> textured_plate_temp');
ok(C.bedTempKey({ curr_bed_type: 'Textured PEI Plate' }, 'High Temp Plate', true) === 'hot_plate_temp_initial_layer', 'Bett-Temperatur: gewaehlte Platte + erste Schicht');
ok(C.bedTempKey({ bed_temperature: '60' }) === 'bed_temperature', 'Bett-Temperatur: .json mit bed_temperature bleibt');
// Kennzahlen Oberflaeche/Festigkeit
const rStd = C.goalRatings({ layerHeight: 0.2, nozzle: 0.4, outerSpeed: 200, outerAccel: 5000, wallMm: 0.87, topMm: 1, bottomMm: 0.6, infill: 15, pattern: 'grid' });
const rFine = C.goalRatings({ layerHeight: 0.16, nozzle: 0.4, outerSpeed: 90, outerAccel: 3000, ironing: true, scarf: true, wallMm: 1.32, topMm: 1.1, bottomMm: 0.64, infill: 15, pattern: 'gyroid' });
const rFast = C.goalRatings({ layerHeight: 0.24, nozzle: 0.4, outerSpeed: 200, outerAccel: 5000, wallMm: 0.87, topMm: 0.96, bottomMm: 0.72, infill: 10, pattern: 'crosshatch' });
const rStrong = C.goalRatings({ layerHeight: 0.2, nozzle: 0.4, outerSpeed: 120, outerAccel: 5000, wallMm: 2.22, topMm: 1, bottomMm: 0.8, infill: 25, pattern: 'gyroid' });
ok(rFine.surface > rStd.surface && rStd.surface > rFast.surface, `Oberflaeche: Optik > Standard > Schnell (${rFine.surface} / ${rStd.surface} / ${rFast.surface})`);
ok(rStrong.strength > rStd.strength && rStd.strength >= rFast.strength, `Festigkeit: stark > Standard >= Schnell (${rStrong.strength} / ${rStd.strength} / ${rFast.strength})`);
ok([rStd, rFine, rFast, rStrong].every(r => r.surface >= 1 && r.surface <= 5 && r.strength >= 1 && r.strength <= 5), 'Kennzahlen im Bereich 1–5');
ok(C.fitClearance('snap', 'pla', 0.4) === 0.2 &&C.fitClearance('thread', 'pla', 0.4) === 0.3 && C.fitClearance('press', 'pla', 0.4) === 0.05, 'Spiel PLA/0,4: 0,20 / 0,30 / 0,05');
ok(C.fitClearance('snap', 'abs_asa', 0.4) > C.fitClearance('snap', 'pla', 0.4), 'ABS braucht mehr Spiel als PLA');
ok(C.fitClearance('snap', 'pla', 0.6) > C.fitClearance('snap', 'pla', 0.4) && C.fitClearance('none', 'pla', 0.4) === null, 'groessere Duese = mehr Spiel; "none" = null');
ok(C.shrinkPercent('abs_asa') > C.shrinkPercent('pla'), 'ABS schwindet staerker');
ok(Math.abs(C.transformDet([2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0]) - 8) < 1e-9, 'transformDet');
const vScaled = C.scaledObjectCopy(Object.assign(mkObj('V', 10, 10, 10, 10, 10), { origWorldBounds: { minX: 10, maxX: 20, minY: 10, maxY: 20, minZ: 0, maxZ: 10 }, origTransform: [1,0,0,0,1,0,0,0,1,0,0,0], footprint: { minX: 10, maxX: 20, minY: 10, maxY: 20, x: 10, y: 10 }, volumeMm3: 1000, areaMm2: 600 }), 2);
ok(vScaled.volumeMm3 === 8000 && vScaled.areaMm2 === 2400, 'Volumen/Flaeche skalieren mit s^3 / s^2');

// --- Problem-Doktor Katalog ---
console.log('Problem-Doktor');
const { SYMPTOMS } = require(path.join(__dirname, '..', 'src', 'p2s-doctor.js'));
ok(SYMPTOMS.length === 14 && new Set(SYMPTOMS.map(s => s.id)).size === 14, '14 Symptome mit eindeutiger ID');
const dctx = (mat, cur) => ({ mat, nozzle: 0.4, therm: C.MATERIAL_THERMAL[mat], get: (k, fb) => fb,
  temp: d => Math.round(Math.max(C.MATERIAL_THERMAL[mat].nozzle[0], Math.min(C.MATERIAL_THERMAL[mat].nozzle[1] + 5, cur + d))) });
let catalogOk = true, catalogMsg = '';
for (const sy of SYMPTOMS) {
  if (!sy.label || !sy.cause || !sy.rules.length || typeof sy.tips !== 'function') { catalogOk = false; catalogMsg = sy.id + ': Pflichtfelder'; }
  for (const mat of Object.keys(C.MATERIAL_THERMAL)) {
    const c = dctx(mat, C.MATERIAL_THERMAL[mat].nozzleInit);
    if (!sy.tips(c).length) { catalogOk = false; catalogMsg = sy.id + ': keine Tipps'; }
    for (const r of sy.rules) {
      if (r.when && !r.when(c)) continue;
      const v = typeof r.v === 'function' ? r.v(c) : r.v;
      if (typeof v !== 'string' || v === '' || /NaN|undefined/.test(v)) { catalogOk = false; catalogMsg = `${sy.id}/${r.k}/${mat}: Wert ${v}`; }
      if (!['set', 'min', 'max'].includes(r.m) || !r.why || !r.k) { catalogOk = false; catalogMsg = `${sy.id}/${r.k}: Regelformat`; }
    }
  }
}
ok(catalogOk, 'Katalog: alle Regeln/Tipps fuer alle 8 Materialien gueltig', catalogMsg);
const strRule = SYMPTOMS.find(s => s.id === 'stringing').rules.find(r => r.k === 'nozzle_temperature');
ok(strRule.v(dctx('pla', 220)) === '215' && strRule.v(dctx('pla', 210)) === '210', 'Fäden: -5 °C, aber nie unter den Materialbereich');
const delRule = SYMPTOMS.find(s => s.id === 'delamination').rules.find(r => r.k === 'nozzle_temperature');
ok(Number(delRule.v(dctx('pla', 238))) <= C.MATERIAL_THERMAL.pla.nozzle[1] + 5, 'Schichttrennung: +5 °C bleibt begrenzt');
const warpFan = SYMPTOMS.find(s => s.id === 'warping').rules.find(r => r.k === 'fan_max_speed');
ok(warpFan.when(dctx('abs_asa', 255)) === true && warpFan.when(dctx('pla', 225)) === false, 'Warping-Kühlregel nur fuer warp-anfaellige Materialien');


// --- ZIP-Patch ---
console.log('patchZip');
const JSZip = require(path.join(__dirname, '..', 'src', 'vendor', 'jszip.min.js'));
const { execFileSync } = require('child_process');
(async () => {
  async function mkZip(streamFiles) {
    const z = new JSZip();
    z.file('[Content_Types].xml', '<xml/>');
    z.file('big.model', 'v'.repeat(500000) + 'ende');
    z.file('Metadata/project_settings.config', '{"a":1}');
    z.file('Metadata/slice_info.config', 'x');
    z.file('Metadata/plate_1.png', Buffer.from([1, 2, 3, 4]));
    z.file('ünï.txt', 'umlaut');
    return new Uint8Array(await z.generateAsync({ type: 'uint8array', compression: 'DEFLATE', streamFiles }));
  }
  for (const stream of [false, true]) {
    const orig = await mkZip(stream);
    const res = C.patchZip(orig, {
      'Metadata/project_settings.config': new TextEncoder().encode('{"a":2,"neu":"ä"}'),
      'Metadata/slice_info.config': null,
      'Metadata/plate_1.png': null,
      'neu/datei.txt': new TextEncoder().encode('frisch')
    });
    const out = Buffer.concat(res.parts.map(p => Buffer.from(p)));
    ok(out.length === res.size, `patchZip${stream ? ' (Data-Descriptor)' : ''}: Groesse konsistent`);
    const z2 = await JSZip.loadAsync(out);
    ok((await z2.file('Metadata/project_settings.config').async('string')) === '{"a":2,"neu":"ä"}', `patchZip${stream ? ' (DD)' : ''}: Datei ersetzt`);
    ok(z2.file('Metadata/slice_info.config') === null && z2.file('Metadata/plate_1.png') === null, `patchZip${stream ? ' (DD)' : ''}: Eintraege entfernt`);
    ok((await z2.file('neu/datei.txt').async('string')) === 'frisch', `patchZip${stream ? ' (DD)' : ''}: neue Datei angehaengt`);
    ok((await z2.file('big.model').async('string')).endsWith('ende') && (await z2.file('ünï.txt').async('string')) === 'umlaut', `patchZip${stream ? ' (DD)' : ''}: unveraenderte Eintraege (inkl. Umlaut-Name) intakt`);
    ok(res.size < orig.length + 200, `patchZip${stream ? ' (DD)' : ''}: kaum groesser als das Original (${res.size} vs ${orig.length} Bytes)`);
    try {
      const tmp = path.join(require('os').tmpdir(), `p2s-patch-${stream}.zip`);
      require('fs').writeFileSync(tmp, out);
      execFileSync('unzip', ['-tqq', tmp], { stdio: 'pipe' });
      ok(true, `patchZip${stream ? ' (DD)' : ''}: unzip -t meldet keine Fehler`);
    } catch (e) { ok(e.code === 'ENOENT', `patchZip: unzip -t (${e.code === 'ENOENT' ? 'unzip nicht installiert, uebersprungen' : String(e.stdout || e.message).slice(0, 80)})`); }
  }

  // vordeflatete Ersatz-Eintraege + Build-Abschnitt
  {
    const zlib = require('zlib');
    const orig = await mkZip(false);
    const payload = new TextEncoder().encode('<model>' + 'x'.repeat(200000) + '</model>');
    const defl = zlib.deflateRawSync(Buffer.from(payload));
    const res = C.patchZip(orig, { 'big.model': { deflated: new Uint8Array(defl), crc: C.crc32(payload), size: payload.length } });
    const out = Buffer.concat(res.parts.map(p => Buffer.from(p)));
    const z3 = await JSZip.loadAsync(out);
    ok((await z3.file('big.model').async('string')) === new TextDecoder().decode(payload), 'patchZip: vordeflateter Eintrag (Methode 8) lesbar');
    ok(res.size < orig.length + 2000, `patchZip: vordeflateter Eintrag bleibt klein (${res.size} Bytes)`);
  }
  {
    const enc = new TextEncoder();
    const buildXml = '<build><item objectid="2" p:UUID="abc" transform="1 0 0 0 1 0 0 0 1 5 5 0" printable="1"/><item objectid="3" printable="0"></item></build>';
    const model = '<?xml version="1.0"?><model xmlns:p="x"><resources>' + '<vertex x="ä"/>'.repeat(50000) + '</resources>' + buildXml + '</model>';
    const bytes = enc.encode(model);
    const loc = C.locateBuild(bytes);
    ok(loc && loc.xml === buildXml && new TextDecoder().decode(bytes.subarray(loc.start, loc.end)) === buildXml, 'locateBuild: Byte-Offsets exakt (auch mit Umlauten davor)');
    const items = C.parseBuildItems(loc.xml);
    ok(items.length === 2 && items[0].objectid === '2' && items[0].transform === '1 0 0 0 1 0 0 0 1 5 5 0' && items[1].printable === '0', 'parseBuildItems (mit p:UUID-Praefix)');
    const patched = C.patchBuildItems(buildXml, { 0: '2 0 0 0 2 0 0 0 2 9 9 0', 1: '1 0 0 0 1 0 0 0 1 1 1 1' });
    ok(patched.includes('p:UUID="abc"') && patched.includes('transform="2 0 0 0 2 0 0 0 2 9 9 0"') && /<item objectid="3" printable="0" transform="1 0 0 0 1 0 0 0 1 1 1 1"><\/item>/.test(patched), 'patchBuildItems: Transform ersetzt/ergaenzt, Rest unveraendert');
    ok(C.locateBuild(enc.encode('<model><build/></model>')).xml === '<build/>', 'locateBuild: selbstschliessendes <build/>');
    ok(C.locateBuild(enc.encode('<model></model>')) === null, 'locateBuild: ohne Build -> null');
  }
  let threw = false; try { C.patchZip(new Uint8Array(10), {}); } catch (e) { threw = true; }
  ok(threw, 'patchZip: ungueltiges ZIP -> Fehler');
  ok(C.crc32(new TextEncoder().encode('123456789')) === 0xCBF43926, 'crc32 Pruefwert');
  ok(C.meanThickness(38746, 24968) > 3 && C.meanThickness(0, 1) === null, 'meanThickness 2V/A');
  ok(C.isFiligree({ volumeMm3: 38746, areaMm2: 24968, size: { z: 165 } }) === true && C.isFiligree({ volumeMm3: 1e6, areaMm2: 1e5, size: { z: 100 } }) === false && C.isFiligree({ volumeMm3: 100, areaMm2: 200, size: { z: 30 } }) === false, 'isFiligree: duenn+hoch ja, massiv/niedrig nein');
  console.log(`\n${passed} bestanden, ${failed} fehlgeschlagen`);
  process.exit(failed === 0 ? 0 : 1);
})();
