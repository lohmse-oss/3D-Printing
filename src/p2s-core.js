/*
 * p2s-core.js – Pure Kernlogik des Bambu P2S Setup-Checkers (ohne DOM/JSZip).
 * Wird im Browser als klassisches Script vor dem Haupt-Script geladen
 * (stellt die Funktionen als globale Konstanten/Funktionen bereit) und
 * in Node.js von tests/p2s-core.test.js ueber module.exports getestet.
 */
'use strict';

// Bambu Lab P2S Bauraum-Konstanten (mm)
const P2S_BED_X = 256;
const P2S_BED_Y = 256;
const P2S_MAX_Z = 256;
const BAMBU_PLATE_STRIDE_X = 286;

// P2S Sperr- und Einflusszonen
const CUTTER_ZONE = { x0: 0, y0: 0, x1: 28, y1: 28 };
const PURGE_ZONE_Y = 16;
const AUX_FAN_ZONE_X = 38;

// Thermische Richtwerte pro Materialkategorie (P2S-Hotend)
const MATERIAL_THERMAL = {
  pla:     { nozzle: [210, 230], nozzleInit: 225, bed: [55, 65],   bedInit: 65,  mvs: 12 },
  pla_cf:  { nozzle: [220, 240], nozzleInit: 235, bed: [60, 70],   bedInit: 70,  mvs: 10 },
  petg:    { nozzle: [240, 260], nozzleInit: 255, bed: [75, 85],   bedInit: 85,  mvs: 10 },
  petg_cf: { nozzle: [245, 265], nozzleInit: 260, bed: [80, 90],   bedInit: 90,  mvs: 8 },
  abs_asa: { nozzle: [240, 260], nozzleInit: 255, bed: [95, 110],  bedInit: 105, mvs: 12, enclosure: true },
  tpu:     { nozzle: [220, 240], nozzleInit: 235, bed: [45, 60],   bedInit: 55,  mvs: 3.5 },
  pa_cf:   { nozzle: [290, 310], nozzleInit: 305, bed: [95, 110],  bedInit: 105, mvs: 6,  enclosure: true },
  pc:      { nozzle: [270, 290], nozzleInit: 285, bed: [105, 120], bedInit: 115, mvs: 8,  enclosure: true }
};

function escapeHtml(v) {
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getVal(cfg, key, fallback = null) {
  return cfg[key] !== undefined ? cfg[key] : fallback;
}

function toNum(val, fallback = 0) {
  if (val === null || val === undefined) return fallback;
  const raw = Array.isArray(val) ? val[0] : val;
  const n = parseFloat(String(raw).replace('%', ''));
  return isNaN(n) ? fallback : n;
}

function asArray(val) {
  if (Array.isArray(val)) return val;
  if (val === null || val === undefined) return [];
  return [val];
}

// Min/Max ohne Spread (Math.min(...arr) wirft bei sehr grossen Arrays einen Stack-Fehler)
function arrMin(arr, fn) { let m = Infinity; for (let i = 0; i < arr.length; i++) { const v = fn(arr[i]); if (v < m) m = v; } return m; }
function arrMax(arr, fn) { let m = -Infinity; for (let i = 0; i < arr.length; i++) { const v = fn(arr[i]); if (v > m) m = v; } return m; }

function formatDuration(sec) {
  if (!sec || sec <= 0) return '–';
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h > 0 ? `${h} Std. ${m} Min.` : `${m} Min.`;
}

function parseMatrix(str) {
  if (!str) return [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const parts = str.trim().split(/\s+/).map(Number);
  return parts.length === 12 ? parts : [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
}

function formatMatrix(m) {
  return m.map(v => Number.isInteger(v) ? String(v) : v.toFixed(6).replace(/\.?0+$/, '')).join(' ');
}

function applyTransform(v, m) {
  if (!m) return v;
  return [
    m[0] * v[0] + m[3] * v[1] + m[6] * v[2] + m[9],
    m[1] * v[0] + m[4] * v[1] + m[7] * v[2] + m[10],
    m[2] * v[0] + m[5] * v[1] + m[8] * v[2] + m[11]
  ];
}

// --- 2D GEOMETRIE ---
function computeConvexHull(points) {
  if (points.length <= 3) return points;
  const seen = new Set();
  const pts = [];
  for (const p of points) {
    const key = `${Math.round(p[0] * 4)}_${Math.round(p[1] * 4)}`;
    if (!seen.has(key)) {
      seen.add(key);
      pts.push(p);
    }
  }
  pts.sort((a, b) => a[0] === b[0] ? a[1] - b[1] : a[0] - b[0]);
  if (pts.length <= 2) return pts;

  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

function pointToSegmentDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function segmentsIntersect(a, b, c, d) {
  const ccw = (p1, p2, p3) => (p3[1] - p1[1]) * (p2[0] - p1[0]) > (p2[1] - p1[1]) * (p3[0] - p1[0]);
  return (ccw(a, c, d) !== ccw(b, c, d)) && (ccw(a, b, c) !== ccw(a, b, d));
}

function pointInPolygon(pt, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > pt[1]) !== (yj > pt[1])) &&
      (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi + 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function hullDistance(polyA, polyB) {
  if (!polyA.length || !polyB.length) return Infinity;
  if (pointInPolygon(polyA[0], polyB) || pointInPolygon(polyB[0], polyA)) return 0;
  let minD = Infinity;
  for (let i = 0; i < polyA.length; i++) {
    const a1 = polyA[i], a2 = polyA[(i + 1) % polyA.length];
    for (let j = 0; j < polyB.length; j++) {
      const b1 = polyB[j], b2 = polyB[(j + 1) % polyB.length];
      if (segmentsIntersect(a1, a2, b1, b2)) return 0;
      minD = Math.min(
        minD,
        pointToSegmentDist(a1, b1, b2),
        pointToSegmentDist(a2, b1, b2),
        pointToSegmentDist(b1, a1, a2),
        pointToSegmentDist(b2, a1, a2)
      );
    }
  }
  return minD;
}

class ViewerGeometry2D {
  static polygonArea(poly) {
    let area = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      area += x1 * y2 - x2 * y1;
    }
    return Math.abs(area) / 2;
  }

  static polygonsIntersect(polyA, polyB) {
    const polys = [polyA, polyB];
    for (let p = 0; p < 2; p++) {
      const poly = polys[p];
      for (let i = 0; i < poly.length; i++) {
        const p1 = poly[i];
        const p2 = poly[(i + 1) % poly.length];
        const nx = -(p2[1] - p1[1]);
        const ny = p2[0] - p1[0];
        let minA = Infinity, maxA = -Infinity;
        for (const [x, y] of polyA) {
          const proj = nx * x + ny * y;
          if (proj < minA) minA = proj;
          if (proj > maxA) maxA = proj;
        }
        let minB = Infinity, maxB = -Infinity;
        for (const [x, y] of polyB) {
          const proj = nx * x + ny * y;
          if (proj < minB) minB = proj;
          if (proj > maxB) maxB = proj;
        }
        if (maxA <= minB + 0.05 || maxB <= minA + 0.05) return false;
      }
    }
    return true;
  }
}

// --- LAYOUT-EVALUATION ---
function evaluatePlateLayout(objects, cfg) {
  const brimType = String(cfg.brim_type || 'auto_brim');
  const brimWidth = parseFloat(cfg.brim_width || '5') || 5;
  const hasExplicitBrim = brimType !== 'no_brim' && brimType !== 'auto_brim';
  const filaments = asArray(cfg.filament_type);
  const hasWarpProneMaterial = filaments.some(f => /^(ABS|ASA|PC|PA|PETG)/i.test(String(f)));

  const raiseSeverity = (obj, sev, msg) => {
    obj.issues.push({ severity: sev, msg });
    const rank = { ok: 0, warn: 1, crit: 2 };
    if (rank[sev] > rank[obj.severity]) obj.severity = sev;
  };

  objects.forEach((obj) => {
    obj.issues = [];
    obj.severity = 'ok';
    const b = obj.bounds;
    const f = obj.footprint;

    if (b.minX < -0.1 || b.maxX > P2S_BED_X + 0.1 || b.minY < -0.1 || b.maxY > P2S_BED_Y + 0.1 || b.maxZ > P2S_MAX_Z + 0.1) {
      raiseSeverity(obj, 'crit', `Ragt über den P2S-Bauraum (256×256×256 mm) hinaus.`);
    }
    if (b.minZ > 0.25) {
      raiseSeverity(obj, 'crit', `Liegt nicht auf dem Druckbett auf (Z-Start bei ${b.minZ.toFixed(1)} mm) – Stützen erforderlich.`);
    }
    if (b.minX < CUTTER_ZONE.x1 && b.minY < CUTTER_ZONE.y1) {
      raiseSeverity(obj, 'crit', `Ragt in die Filament-Cutter-Zone vorne links (X < ${CUTTER_ZONE.x1} mm, Y < ${CUTTER_ZONE.y1} mm).`);
    } else if (b.minY < PURGE_ZONE_Y) {
      raiseSeverity(obj, 'warn', `Sehr nah an der Vorderkante (Y = ${b.minY.toFixed(1)} mm) – Kollisionsrisiko mit vorderer Purge-/Kalibrierungslinie.`);
    }

    const minFoot = Math.min(f.x, f.y);
    const aspect = obj.size.z / minFoot;
    if (obj.size.z > 35 && aspect > 4.2 && !hasExplicitBrim) {
      raiseSeverity(obj, 'warn', `Hohe Kippgefahr (Höhe ${obj.size.z.toFixed(0)} mm bei ${minFoot.toFixed(1)} mm Standbreite, Faktor ${aspect.toFixed(1)}×) – Brim aktivieren.`);
    } else if (obj.size.z > 25 && aspect > 3.0 && !hasExplicitBrim) {
      raiseSeverity(obj, 'warn', `Schlanke Standfläche (${minFoot.toFixed(1)} mm bei ${obj.size.z.toFixed(0)} mm Höhe) – bei hohem CoreXY-Speed Brim empfohlen.`);
    }

    const maxFoot = Math.max(f.x, f.y);
    if (b.minX < AUX_FAN_ZONE_X && maxFoot > 65 && (hasWarpProneMaterial || maxFoot > 110)) {
      raiseSeverity(obj, 'warn', `Großes Bauteil (${maxFoot.toFixed(0)} mm) direkt im Luftstrom des linken Aux-Lüfters (X = ${b.minX.toFixed(1)} mm) – Warping-Gefahr.`);
    }
  });

  const isSequential = String(cfg.print_sequence || 'by layer') === 'by object';
  const minRecommendedGap = Math.max(
    hasExplicitBrim ? (brimWidth * 2 + 1.5) : 2.5,
    isSequential ? 45 : 0
  );
  for (let i = 0; i < objects.length; i++) {
    for (let j = i + 1; j < objects.length; j++) {
      const a = objects[i], b = objects[j];
      const dx = Math.max(0, a.bounds.minX - b.bounds.maxX, b.bounds.minX - a.bounds.maxX);
      const dy = Math.max(0, a.bounds.minY - b.bounds.maxY, b.bounds.minY - a.bounds.maxY);
      if (Math.hypot(dx, dy) > minRecommendedGap + 5) continue;

      const dist = hullDistance(a.hull, b.hull);
      if (dist < 0.2) {
        raiseSeverity(a, 'crit', `Kollision / Überlappung mit "${b.name}"!`);
        raiseSeverity(b, 'crit', `Kollision / Überlappung mit "${a.name}"!`);
      } else if (dist < minRecommendedGap) {
        const reasonTag = isSequential
          ? `Sequenzieller Druck („Nach Objekt“): Abstand (${dist.toFixed(1)} mm) zu "${b.name}" zu gering für den Druckkopf (≥ 45 mm nötig).`
          : `Sehr geringer Abstand (${dist.toFixed(1)} mm) zu "${b.name}"${hasExplicitBrim ? ` (Brim-Überlappung bei ${brimWidth} mm Brim)` : ''}.`;
        const reasonTagB = isSequential
          ? `Sequenzieller Druck („Nach Objekt“): Abstand (${dist.toFixed(1)} mm) zu "${a.name}" zu gering für den Druckkopf (≥ 45 mm nötig).`
          : `Sehr geringer Abstand (${dist.toFixed(1)} mm) zu "${a.name}"${hasExplicitBrim ? ` (Brim-Überlappung bei ${brimWidth} mm Brim)` : ''}.`;
        raiseSeverity(a, 'warn', reasonTag);
        raiseSeverity(b, 'warn', reasonTagB);
      }
    }
  }
}

// --- MATERIAL RECOGNITION ---
function detectMaterialCategory(cfg) {
  const typeList = asArray(getVal(cfg, 'filament_type'));
  const types = Array.from(new Set(typeList.map(String))).join(' / ');
  const ids = asArray(getVal(cfg, 'filament_settings_id')).join(' ');
  const combined = `${types} ${ids}`.toUpperCase();

  if (/PA-CF|PA12-CF|PA6-CF|PAHT|NYLON/.test(combined)) return { code: 'pa_cf', label: types || 'PA-CF' };
  if (/PETG-CF|PETG-GF/.test(combined)) return { code: 'petg_cf', label: types || 'PETG-CF' };
  if (/PETG/.test(combined)) return { code: 'petg', label: types || 'PETG' };
  if (/ABS|ASA/.test(combined)) return { code: 'abs_asa', label: types || 'ABS/ASA' };
  if (/TPU|TPE|FLEX/.test(combined)) return { code: 'tpu', label: types || 'TPU' };
  if (/\bPC\b|POLYCARBONAT/.test(combined)) return { code: 'pc', label: types || 'PC' };
  if (/PLA-CF|PLA-GF|MATTE|WOOD|MARBLE|GLOW/.test(combined)) return { code: 'pla_cf', label: types || 'PLA-CF/Matte' };
  if (/PLA/.test(combined)) return { code: 'pla', label: types || 'PLA' };
  return { code: 'pla', label: types || 'Unbekannt (PLA-Basis)' };
}

// --- AUDIT-SCORE (0–100, gewichtet) ---
function computeAuditScore(checks) {
  const crit = checks.filter(c => c.level === 'crit').length;
  const warn = checks.filter(c => c.level === 'warn').length;
  const info = checks.filter(c => c.level === 'info').length;
  const score = Math.max(0, Math.min(100, Math.round(100 - crit * 25 - warn * 7 - info * 2)));
  return { score, crit, warn, info };
}


// =========================================================================
// COACH-LOGIK: Urteil, Zielvorschlag, Priorisierung, Anzeige-Helfer (ohne DOM)
// =========================================================================

// Einsatzziele: zwei Fragen – „Wie schön?“ (look) × „Wie fest?“ (strength) – ergeben 9 Ziele.
// Die Achsen steuern getrennte Stellschrauben: Optik = Schichthöhe, Außenwand-Tempo/-Beschleunigung, Naht, Bügeln;
// Festigkeit = Wände, Infill, Deck-/Bodenschichten, Temperatur. „Passgenau“ ist ein eigener Schalter.
const GOAL_LOOKS = [
  { id: 'rough',  label: 'egal',       hint: 'dicke Schichten, volles Tempo' },
  { id: 'normal', label: 'ordentlich', hint: 'Standard-Schichthöhe' },
  { id: 'fine',   label: 'schön',      hint: 'feine Schichten, ruhige Außenwand' }
];
const GOAL_STRENGTHS = [
  { id: 'light',  label: 'leicht', hint: '2 Wände, wenig Infill' },
  { id: 'normal', label: 'normal', hint: '3 Wände, 15–20 % Infill' },
  { id: 'strong', label: 'fest',   hint: '5 Wände, 25 % Infill' }
];
const PURPOSES = {
  quick:    { look: 'rough',  strength: 'light',  label: 'Quick & Dirty', desc: 'Testdrucke, Kalibrierung, Entwürfe.' },
  saver:    { look: 'normal', strength: 'light',  label: 'Sparsam',       desc: 'Organizer, Ablagen, Kleinkram.' },
  deco:     { look: 'fine',   strength: 'light',  label: 'Deko & Figur',  desc: 'Vasen, Figuren, Geschenke.' },
  proto:    { look: 'rough',  strength: 'normal', label: 'Prototyp',      desc: 'Passform testen, Funktionsmuster.' },
  balanced: { look: 'normal', strength: 'normal', label: 'Alltag',        desc: 'Die meisten Drucke.' },
  quality:  { look: 'fine',   strength: 'normal', label: 'Sichtteil',     desc: 'Gehäuse, sichtbare Gebrauchsteile.' },
  workshop: { look: 'rough',  strength: 'strong', label: 'Werkstatt',     desc: 'Halter, Lehren, Vorrichtungen – robust statt schön.' },
  strength: { look: 'normal', strength: 'strong', label: 'Robust',        desc: 'Haken, Klammern, Werkzeug.' },
  premium:  { look: 'fine',   strength: 'strong', label: 'Fest & schön',  desc: 'Sichtbare Funktionsteile – dauert am längsten.' }
};
// Fruehere Ziele (bis 5.8) weiter verstehen
const LEGACY_PROFILES = { speed: { profile: 'quick' }, stiffness: { profile: 'balanced', precise: true } };
function normalizeProfile(id) {
  if (PURPOSES[id]) return { profile: id, precise: false };
  const l = LEGACY_PROFILES[id];
  return l ? { profile: l.profile, precise: !!l.precise } : { profile: 'balanced', precise: false };
}
function goalAxes(id) {
  const p = PURPOSES[normalizeProfile(id).profile];
  return { look: p.look, strength: p.strength };
}
function profileFromAxes(look, strength) {
  return Object.keys(PURPOSES).find(k => PURPOSES[k].look === look && PURPOSES[k].strength === strength) || 'balanced';
}

// Gesamturteil aus einem Audit-Score ({score, crit, warn, info})
function computeVerdict(scoreInfo) {
  const s = scoreInfo || { score: 100, crit: 0, warn: 0, info: 0 };
  if (s.crit > 0) {
    return { level: 'crit', title: 'Vor dem Druck anpassen',
      text: s.crit === 1 ? 'Ein kritisches Problem würde den Druck gefährden.' : `${s.crit} kritische Probleme würden den Druck gefährden.` };
  }
  if (s.warn > 0 || s.score < 90) {
    return { level: 'warn', title: 'Druckbar – mit Hinweisen',
      text: s.warn === 1 ? 'Ein Hinweis kann Qualität oder Zuverlässigkeit verbessern.' : `${s.warn} Hinweise können Qualität oder Zuverlässigkeit verbessern.` };
  }
  return { level: 'ok', title: 'Bereit zum Druck', text: 'Keine Auffälligkeiten – Layout und Einstellungen passen zum P2S.' };
}

// Schluesselfuer den Vorher/Nachher-Vergleich eines Befunds (Zahlen normalisiert)
function findingKey(f) {
  return `${f.badge || ''}|${f.title || ''}|${String(f.desc || '').replace(/[\d.,]+/g, '#')}`;
}

// Markiert Befunde aus "vorher" als behoben, wenn sie "nachher" nicht mehr auftreten
function annotateFindings(before, after) {
  const open = new Set((after || []).filter(f => f.level === 'crit' || f.level === 'warn').map(findingKey));
  return (before || []).map(f => Object.assign({}, f, {
    resolved: (f.level === 'crit' || f.level === 'warn') && !open.has(findingKey(f))
  }));
}

// Erkennt aus Dateiname/Objektnamen den wahrscheinlichen Einsatzzweck
function suggestPurpose(fileName, objectNames, materialCode) {
  const text = [fileName].concat(objectNames || []).join(' ').toLowerCase();
  const rules = [
    ['workshop', false, /lehre|jig|vorrichtung|fixture|spannvorrichtung|bohrschablone|schablone|werkbank/, 'Name deutet auf ein Werkstatt-Hilfsmittel hin – robust statt schön'],
    ['strength', false, /halter|klammer|clip|hook|haken|bracket|mount|gear|zahnrad|hinge|scharnier|handle|griff|tool|werkzeug|spanner|lever|hebel/, 'Name deutet auf ein belastetes Funktionsteil hin'],
    ['balanced', true,  /gewinde|thread|schraube|screw|bolt|mutter|nut|deckel|lid|gehäuse|gehaeuse|case|enclosure|box|adapter|connector|stecker|socket|fit|passung/, 'Name deutet auf Passungen oder ein Gehäuse hin – „Passgenau“ ist eingeschaltet'],
    ['deco',     false, /vase|bowl|schale|figur|figure|statue|deko|decor|lamp|lampe|miniatur|mini|dragon|drache|tree|baum|art|sculpt|skulptur|logo|schild|sign|geschenk|gift/, 'Name deutet auf ein Deko- oder Sichtteil hin'],
    ['proto',    false, /proto|entwurf|muster|mockup/, 'Name deutet auf einen Prototyp hin'],
    ['quick',    false, /test|calib|kalib|benchy|sample|probe|draft/, 'Name deutet auf einen Testdruck hin']
  ];
  for (const [profile, precise, re, why] of rules) {
    if (re.test(text)) return { profile, precise, reason: why };
  }
  if (materialCode === 'tpu') return { profile: 'balanced', precise: false, reason: 'TPU wird mit schonenden Standardwerten gedruckt' };
  return { profile: 'balanced', precise: false, reason: null };
}

// Kurzanzeige fuer Slicer-Werte: ["0.2","0.2"] -> 0.2, lange Werte kuerzen
function shortValue(display, maxLen) {
  maxLen = maxLen || 28;
  let s = String(display === undefined || display === null ? '' : display);
  try {
    const parsed = JSON.parse(s);
    if (Array.isArray(parsed)) {
      const uniq = Array.from(new Set(parsed.map(String)));
      s = uniq.join(' / ');
    }
  } catch (_) { /* kein JSON */ }
  return s.length > maxLen ? s.slice(0, maxLen - 1) + '…' : s;
}

// Lesbarer Parametername: Klammer-Zusatz entfernen, sonst Key huebsch machen
function friendlyParamName(key, kbTitle) {
  if (kbTitle) return String(kbTitle).replace(/\s*\(.*\)\s*$/, '');
  const t = String(key).replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Prioritaet einer Parameteraenderung (kleiner = wichtiger)
function paramRank(key) {
  const k = String(key).toLowerCase();
  // Parameter, die vom gewaehlten Einsatzziel bestimmt werden (Form, Festigkeit, Tempo) zuerst
  if (/^(layer_height|wall_loops|sparse_infill_(density|pattern)|top_shell_layers|bottom_shell_layers|outer_wall_speed|inner_wall_speed|top_surface_(speed|pattern)|ironing_type)$/.test(k)) return 0;
  if (/temperature|temp|fan|cool|flow|volumetric|retract/.test(k)) return 1;
  if (/brim|adhes|bed|plate|first_layer|elefant|skirt/.test(k)) return 2;
  if (/support|tree|bridge|overhang/.test(k)) return 3;
  if (/wall|seam|precise|xy_contour|xy_hole/.test(k)) return 4;
  if (/infill|top_|bottom_|shell/.test(k)) return 5;
  return 6;
}

// =========================================================================
// SKALIERUNG: Geometrie + sinnvolle Neuberechnung von Wandstaerke, Deckschichten usw.
// =========================================================================

// Kopie eines ausgewerteten Bauteils, gleichmaessig skaliert um die Mitte der Grundflaeche
// (Z-Unterkante bleibt auf dem Druckbett). Skaliert Bounds, Huelle, Standflaeche und Build-Transform.
function scaledObjectCopy(o, s) {
  const c = JSON.parse(JSON.stringify(o));
  if (!isFinite(s) || s <= 0 || Math.abs(s - 1) < 1e-9) return c;
  const grow = (v, p) => p + s * (v - p);

  const b = o.bounds;
  const cxL = (b.minX + b.maxX) / 2, cyL = (b.minY + b.maxY) / 2;
  c.bounds = {
    minX: grow(b.minX, cxL), maxX: grow(b.maxX, cxL),
    minY: grow(b.minY, cyL), maxY: grow(b.maxY, cyL),
    minZ: b.minZ, maxZ: b.minZ + s * (b.maxZ - b.minZ)
  };
  c.size = { x: o.size.x * s, y: o.size.y * s, z: o.size.z * s };
  if (o.volumeMm3) c.volumeMm3 = o.volumeMm3 * s * s * s;
  if (o.areaMm2) c.areaMm2 = o.areaMm2 * s * s;
  c.hull = o.hull.map(pt => [grow(pt[0], cxL), grow(pt[1], cyL)]);
  const f = o.footprint;
  c.footprint = {
    minX: grow(f.minX, cxL), maxX: grow(f.maxX, cxL),
    minY: grow(f.minY, cyL), maxY: grow(f.maxY, cyL),
    x: Math.max(0.5, f.x * s), y: Math.max(0.5, f.y * s)
  };

  const w = o.origWorldBounds;
  const cxW = (w.minX + w.maxX) / 2, cyW = (w.minY + w.maxY) / 2;
  c.origWorldBounds = {
    minX: grow(w.minX, cxW), maxX: grow(w.maxX, cxW),
    minY: grow(w.minY, cyW), maxY: grow(w.maxY, cyW),
    minZ: w.minZ, maxZ: w.minZ + s * (w.maxZ - w.minZ)
  };

  const scaleM = (m) => [
    m[0] * s, m[1] * s, m[2] * s, m[3] * s, m[4] * s, m[5] * s, m[6] * s, m[7] * s, m[8] * s,
    s * m[9] + (1 - s) * cxW, s * m[10] + (1 - s) * cyW, s * m[11] + (1 - s) * w.minZ
  ];
  c.origTransform = scaleM(o.origTransform);
  c.newTransform = c.origTransform.slice();
  return c;
}

// Groesster Skalierungsfaktor (in ganzen Prozent), bei dem jedes Bauteil noch aufs P2S-Bett passt
function maxFitScalePercent(objects, margin) {
  margin = margin === undefined ? 5 : margin;
  let best = Infinity;
  for (const o of objects) {
    const longSide = Math.max(o.size.x, o.size.y), z = o.size.z;
    if (longSide > 0) best = Math.min(best, (P2S_BED_X - 2 * margin) / longSide);
    if (z > 0) best = Math.min(best, (P2S_MAX_Z - margin) / z);
  }
  return isFinite(best) ? Math.max(1, Math.floor(best * 100)) : 100;
}

// Wandlinien fuer neue Groesse. Wandstaerke waechst nur ~s^0.6 (nicht proportional), min. 2, max. 8,
// und nie mehr als 25 % der kleinsten Bauteilkante.
function computeScaledWalls(p) {
  const target = p.wallLoops * p.lineWidth * Math.pow(p.scale, 0.6);
  let loops = Math.round(target / p.lineWidth);
  const maxByDim = Math.max(2, Math.floor((0.25 * p.minDim * p.scale) / p.lineWidth));
  loops = Math.max(2, Math.min(8, loops, maxByDim));
  return loops;
}

// Deckschichten fuer neue Groesse: Dicke in mm waechst ~s^0.5, 3..10 Schichten
function computeScaledShell(baseLayers, layerHeight, scale) {
  const shellMm = baseLayers * layerHeight * Math.pow(scale, 0.5);
  return Math.max(3, Math.min(10, Math.ceil(shellMm / layerHeight - 1e-9)));
}

// Grobe Aufwandsschaetzung: Material ~ s^2.6 (Waende ~s^2, Infill ~s^3), Zeit ~ s^2.4
function estimateScaleEffort(scale) {
  return { material: Math.pow(scale, 2.6), time: Math.pow(scale, 2.4) };
}

// =========================================================================
// KOSTEN/MATERIAL, PASSUNG & TOLERANZ
// =========================================================================

// Dichte (g/cm³) und typischer Schwindungsfaktor (%) je Materialkategorie
const MATERIAL_PROPS = {
  pla:     { density: 1.24, shrink: 0.2 },
  pla_cf:  { density: 1.30, shrink: 0.1 },
  petg:    { density: 1.27, shrink: 0.4 },
  petg_cf: { density: 1.30, shrink: 0.2 },
  abs_asa: { density: 1.05, shrink: 0.7 },
  tpu:     { density: 1.21, shrink: 0.0 },
  pa_cf:   { density: 1.20, shrink: 0.5 },
  pc:      { density: 1.20, shrink: 0.7 }
};
const FILAMENT_AREA_MM2 = Math.PI * 1.75 * 1.75 / 4; // 1,75-mm-Filament

// Grobe Verbrauchs-/Zeitschaetzung aus Mesh-Volumen und Slicer-Parametern.
// p: { volume, area (mm³/mm²), height (mm), wallLoops, lineWidth, topLayers, bottomLayers, layerHeight,
//      infillDensity (0..1), materialCode, speedFactor,
//      speeds?: { outer, inner, infill, top, solid } (mm/s aus der Datei), mvs? (mm³/s aus der Datei),
//      lineWidths?: { outer, inner, infill, top, solid }, accel?: { outer, def } (mm/s²),
//      topThickness?, bottomThickness? (mm), ironing?: { speed, spacing } }
// Mit `speeds` rechnet die Zeit je Linienart aus dem echten Tempo, gedeckelt durch den Volumenstrom
// (v_eff = min(v, MVS / (Schichthoehe × Linienbreite))) – Schnell/Optik-Ziele wirken so ueber ihre Parameter,
// nicht ueber einen pauschalen Faktor.
function estimatePrint(p) {
  const props = MATERIAL_PROPS[p.materialCode] || MATERIAL_PROPS.pla;
  const mvsMat = (MATERIAL_THERMAL[p.materialCode] || MATERIAL_THERMAL.pla).mvs;
  const lh = p.layerHeight;
  if (!p.speeds) {
    const wallT = p.wallLoops * p.lineWidth;
    const tbT = ((p.topLayers + p.bottomLayers) / 2) * lh;
    const shell = Math.min(p.volume, p.area * 0.65 * wallT + p.area * 0.35 * tbT);
    const infill = Math.max(0, p.volume - shell) * Math.max(0, Math.min(1, p.infillDensity));
    const mm3 = shell + infill;
    const seconds = mm3 / (0.5 * mvsMat * (p.speedFactor || 1)) + (p.height / lh) * 2.5;
    return { mm3, grams: (mm3 / 1000) * props.density, meters: mm3 / FILAMENT_AREA_MM2 / 1000, seconds };
  }
  const lw = Object.assign({ outer: p.lineWidth, inner: p.lineWidth, infill: p.lineWidth, top: p.lineWidth, solid: p.lineWidth }, p.lineWidths || {});
  const side = p.area * 0.65, hor = p.area * 0.175; // Flanken/Seiten vs. obere bzw. untere Flaechen
  const topT = Math.max(p.topLayers * lh, p.topThickness || 0);
  const botT = Math.max(p.bottomLayers * lh, p.bottomThickness || 0);
  const vol = {
    outer: side * lw.outer,
    inner: side * Math.max(0, p.wallLoops - 1) * lw.inner,
    top: hor * topT,
    solid: hor * botT
  };
  let shell = vol.outer + vol.inner + vol.top + vol.solid;
  if (shell > p.volume) { const k = p.volume / shell; for (const f in vol) vol[f] *= k; shell = p.volume; }
  const pat = INFILL_PATTERNS[String(p.pattern || '').toLowerCase()] || { seg: 15, vol: 1 };
  vol.infill = Math.max(0, p.volume - shell) * Math.max(0, Math.min(1, p.infillDensity)) * pat.vol;
  const mvs = p.mvs > 0 ? p.mvs : mvsMat;
  // Beschleunigung: kurze Segmente (~15 mm) erreichen bei a das Tempo sqrt(a*L) nicht – grob beruecksichtigt
  const acc = p.accel || {};
  const accCap = (a, seg) => (a > 0 ? Math.sqrt(a * (seg || 15)) : Infinity);
  // Infill: Segmentlaenge je Muster – Gyroid/Waben bestehen aus kurzen Kurven und erreichen das Tempo selten
  const capFor = { outer: accCap(acc.outer || acc.def), inner: accCap(acc.def), infill: accCap(acc.infill || acc.def, pat.seg), top: accCap(acc.top || acc.def), solid: accCap(acc.def) };
  let seconds = 0;
  const eff = {};
  for (const f of Object.keys(vol)) {
    const v = p.speeds[f] > 0 ? p.speeds[f] : 150;
    eff[f] = Math.min(v, mvs / (lh * lw[f]), capFor[f]);
    seconds += vol[f] / (eff[f] * lh * lw[f]);
  }
  if (p.ironing) seconds += hor / (Math.max(0.05, p.ironing.spacing || 0.15) * Math.max(5, p.ironing.speed || 30));
  seconds += (p.height / lh) * 2.5;
  const mm3 = vol.outer + vol.inner + vol.top + vol.solid + vol.infill;
  return { mm3, grams: (mm3 / 1000) * props.density, meters: mm3 / FILAMENT_AREA_MM2 / 1000, seconds, effSpeeds: eff };
}

// Rundheit des Grundriss-Umrisses (konvexe Huelle): 4πA/U² – Kreis 1, Quadrat 0,785, 2:1-Rechteck 0,70
function hullCircularity(hull) {
  if (!hull || hull.length < 3) return 0;
  let a = 0, per = 0;
  for (let i = 0; i < hull.length; i++) {
    const [x1, y1] = hull[i], [x2, y2] = hull[(i + 1) % hull.length];
    a += x1 * y2 - x2 * y1;
    per += Math.hypot(x2 - x1, y2 - y1);
  }
  a = Math.abs(a) / 2;
  return per > 0 ? Math.min(1, 4 * Math.PI * a / (per * per)) : 0;
}

// Fuellmuster: Anzeigename, typische Segmentlaenge (mm; kurze, kurvige Wege bremsen ueber die Beschleunigung)
// und Mengenfaktor (Lightning/Adaptive stuetzen nur dort, wo es noetig ist)
const INFILL_PATTERNS = {
  grid:          { label: 'Gitter',          seg: 30, vol: 1 },
  crosshatch:    { label: 'Crosshatch',      seg: 12, vol: 1 },
  gyroid:        { label: 'Gyroid',          seg: 4,  vol: 1 },
  lightning:     { label: 'Blitz (Lightning)', seg: 8, vol: 0.35 },
  cubic:         { label: 'Kubisch',         seg: 25, vol: 1 },
  adaptivecubic: { label: 'Adaptiv kubisch', seg: 20, vol: 0.7 },
  triangles:     { label: 'Dreiecke',        seg: 25, vol: 1 },
  'tri-hexagon': { label: 'Tri-Hexagon',     seg: 20, vol: 1 },
  honeycomb:     { label: 'Waben',           seg: 3,  vol: 1 },
  '3dhoneycomb': { label: '3D-Waben',        seg: 4,  vol: 1 },
  'zig-zag':     { label: 'Zickzack',        seg: 30, vol: 1 },
  line:          { label: 'Linien',          seg: 30, vol: 1 },
  rectilinear:   { label: 'Linien',          seg: 30, vol: 1 },
  alignedrectilinear: { label: 'Linien (ausgerichtet)', seg: 30, vol: 1 },
  concentric:    { label: 'Konzentrisch',    seg: 10, vol: 1 },
  crosszag:      { label: 'Cross Zag',       seg: 20, vol: 1 }
};
const SURFACE_PATTERNS = {
  monotonicline: 'Monoton (Linie)', monotonic: 'Monoton', 'zig-zag': 'Zickzack', rectilinear: 'Linien', alignedrectilinear: 'Linien (ausgerichtet)',
  concentric: 'Konzentrisch', archimedeanchords: 'Spirale (Archimedes)', octagramspiral: 'Sternspirale', hilbertcurve: 'Hilbert-Kurve'
};
function patternLabel(key) {
  const k = String(key || '').toLowerCase();
  return (INFILL_PATTERNS[k] && INFILL_PATTERNS[k].label) || SURFACE_PATTERNS[k] || String(key || '–');
}

// Muster je Festigkeit: leicht = Lightning (stuetzt nur Oberseiten), normal = Crosshatch (kreuzungsfrei, zuegig),
// fest = Gyroid (gleich fest in alle Richtungen). Passgenau/leicht -> Crosshatch (Lightning traegt keine Waende).
function chooseInfillPattern(strengthAxis, origPattern, opts) {
  const o = opts || {};
  const cur = String(origPattern || 'grid').toLowerCase();
  const crossing = ['grid', 'triangles', 'stars', 'cubic'].includes(cur);
  if (strengthAxis === 'strong') return 'gyroid';
  if (strengthAxis === 'light') return o.precise ? 'crosshatch' : 'lightning';
  return crossing ? 'crosshatch' : cur;
}

// Radiales Deck-/Bodenmuster nur fuer runde Teile mit nennenswerter flacher Flaeche (sonst Streifen-/Zentrumsprobleme)
const ROUND = { MIN_CIRC: 0.88, MIN_FLAT: 0.08 };
function radialSurfaceFit(objects, side) {
  const objs = (objects || []).filter(o => o && o.hull);
  if (!objs.length) return false;
  return objs.every(o => {
    const fl = o.flank || {};
    const flat = side === 'bottom' ? fl.flatDown : fl.flatUp;
    return hullCircularity(o.hull) >= ROUND.MIN_CIRC && (flat || 0) >= ROUND.MIN_FLAT;
  });
}

// Bett-Temperatur: Bambu Studio speichert sie je Plattentyp (textured_plate_temp, hot_plate_temp, …),
// einen Schluessel "bed_temperature" gibt es dort nicht. Liefert den Schluessel fuer die aktive Platte.
const BED_TEMP_KEYS = {
  'Textured PEI Plate': 'textured_plate_temp',
  'High Temp Plate': 'hot_plate_temp',
  'Engineering Plate': 'eng_plate_temp',
  'Cool Plate': 'cool_plate_temp',
  'Textured Cool Plate': 'textured_cool_plate_temp',
  'Supertack Plate': 'supertack_plate_temp',
  'Cool Plate SuperTack': 'supertack_plate_temp'
};
function bedTempKey(cfg, bedType, initial) {
  const sfx = initial ? '_initial_layer' : '';
  const has = (k) => cfg && Object.prototype.hasOwnProperty.call(cfg, k);
  const type = String(bedType || getVal(cfg || {}, 'curr_bed_type', '') || '');
  const k = BED_TEMP_KEYS[type];
  if (k && (has(k + sfx) || !has('bed_temperature' + sfx))) return k + sfx;
  if (has('bed_temperature' + sfx)) return 'bed_temperature' + sfx; // z. B. reine .json-Einstellungen anderer Slicer
  return (k || 'textured_plate_temp') + sfx;
}

// Was ein Ziel bewirkt, in zwei Kennzahlen von 1 (schwach) bis 5 (stark) – rein aus den effektiven Parametern.
// p: { layerHeight, nozzle, outerSpeed, outerAccel, ironing (bool), scarf (bool),
//      wallMm, topMm, bottomMm, infill (0..100), pattern }
function goalRatings(p) {
  const clamp = (v) => Math.round(Math.max(1, Math.min(5, v)) * 10) / 10;
  const rel = p.layerHeight / Math.max(0.1, p.nozzle || 0.4); // 0,2/0,4 = 0,5
  let surf = 5 - (rel - 0.25) * 8;                           // 0,1 mm -> 5, 0,16 -> 4,3, 0,2 -> 3, 0,24 -> 2,2, 0,28 -> 1,4
  if (p.outerSpeed > 0) surf -= Math.max(0, Math.min(1, (p.outerSpeed - 100) / 150)); // schnelle Aussenwand: Ringing/VFA
  if (p.outerAccel > 0 && p.outerAccel <= 3000) surf += 0.3;
  if (p.ironing) surf += 0.3;
  if (p.scarf) surf += 0.2;
  const oneDir = SINGLE_DIR_INFILL.includes(String(p.pattern || '').toLowerCase()); // Linien nur in einer Richtung je Schicht
  const str = 1 + Math.min(2, (p.wallMm || 0) / 1.1) + Math.min(1.2, (p.infill || 0) / 25 * 1.2)
    + Math.min(0.5, Math.max(0, ((p.topMm || 0) + (p.bottomMm || 0)) / 2 - 0.6) / 0.8) - (oneDir ? 0.3 : 0);
  return { surface: clamp(surf), strength: clamp(str) };
}

// Empfohlenes Spiel (mm pro Seite) fuer die Konstruktion/CAD je Passungsart, Material und Duese
function fitClearance(mode, materialCode, nozzle) {
  const base = { snap: 0.20, thread: 0.30, press: 0.05 }[mode];
  if (base === undefined) return null;
  const matF = { pla: 1, pla_cf: 1, petg: 1.15, petg_cf: 1.1, abs_asa: 1.3, tpu: 1.5, pa_cf: 1.2, pc: 1.3 }[materialCode] || 1;
  const nozF = nozzle <= 0.2 ? 0.8 : (nozzle >= 0.8 ? 1.5 : (nozzle >= 0.6 ? 1.25 : 1));
  return Number((Math.round((base * matF * nozF) / 0.05) * 0.05).toFixed(2));
}

// Schwindung in Prozent (fuer optionalen Massausgleich per Skalierung)
function shrinkPercent(materialCode) {
  return (MATERIAL_PROPS[materialCode] || MATERIAL_PROPS.pla).shrink;
}

// Determinante der linearen Teilmatrix eines 3MF-Transforms (12 Werte)
function transformDet(m) {
  return m[0] * (m[4] * m[8] - m[7] * m[5]) - m[3] * (m[1] * m[8] - m[7] * m[2]) + m[6] * (m[1] * m[5] - m[4] * m[2]);
}

// =========================================================================
// ZIP-PATCH: einzelne Dateien eines ZIP ersetzen/loeschen, alle anderen Eintraege UNVERAENDERT
// (komprimierte Bytes werden 1:1 kopiert). Exportiert eine 80-MB-.3mf in Millisekunden statt
// alles zu entpacken und neu zu komprimieren (auf dem Handy sonst Minuten/Speicherprobleme).
// =========================================================================
let _crcTable = null;
function crc32(u8) {
  if (!_crcTable) {
    _crcTable = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1;
      _crcTable[n] = c;
    }
  }
  let crc = -1;
  for (let i = 0; i < u8.length; i++) crc = _crcTable[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ -1) >>> 0;
}

// orig: Uint8Array eines ZIP. replace: { name: Uint8Array | null } (null = Eintrag entfernen).
// Rueckgabe: Array von Uint8Array-Teilen (zu einem Blob zusammensetzbar) und Gesamtgroesse.
function patchZip(orig, replace) {
  const dv = new DataView(orig.buffer, orig.byteOffset, orig.byteLength);
  let e = -1;
  for (let i = orig.length - 22; i >= Math.max(0, orig.length - 22 - 65535); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  }
  if (e < 0) throw new Error('Kein gültiges ZIP-Archiv');
  const total = dv.getUint16(e + 10, true), cdOff = dv.getUint32(e + 16, true);
  if (total === 0xFFFF || cdOff === 0xFFFFFFFF) throw new Error('ZIP64 wird nicht unterstützt');

  const dec = new TextDecoder(), enc = new TextEncoder();
  const entries = [];
  let p = cdOff;
  for (let i = 0; i < total; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Beschädigtes ZIP-Verzeichnis');
    const nameLen = dv.getUint16(p + 28, true), extraLen = dv.getUint16(p + 30, true), commentLen = dv.getUint16(p + 32, true);
    const recLen = 46 + nameLen + extraLen + commentLen;
    entries.push({
      name: dec.decode(orig.subarray(p + 46, p + 46 + nameLen)),
      flags: dv.getUint16(p + 8, true), csize: dv.getUint32(p + 20, true), lho: dv.getUint32(p + 42, true),
      rec: orig.subarray(p, p + recLen)
    });
    p += recLen;
  }

  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  const parts = [];
  const central = [];
  let offset = 0;
  const push = (u8) => { parts.push(u8); offset += u8.length; };

  // data: Uint8Array (unkomprimiert gespeichert) ODER { deflated: Uint8Array (raw deflate), crc, size }
  const writeNew = (name, value) => {
    const pre = value && value.deflated ? value : null;
    const data = pre ? pre.deflated : value;
    const method = pre ? 8 : 0;
    const usize = pre ? pre.size : data.length;
    const nb = enc.encode(name);
    const lh = new Uint8Array(30 + nb.length);
    const l = new DataView(lh.buffer);
    const crc = pre ? pre.crc : crc32(data);
    l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(6, 0x0800, true); l.setUint16(8, method, true);
    l.setUint16(10, dosTime, true); l.setUint16(12, dosDate, true); l.setUint32(14, crc, true);
    l.setUint32(18, data.length, true); l.setUint32(22, usize, true); l.setUint16(26, nb.length, true); l.setUint16(28, 0, true);
    lh.set(nb, 30);
    const rec = new Uint8Array(46 + nb.length);
    const r = new DataView(rec.buffer);
    r.setUint32(0, 0x02014b50, true); r.setUint16(4, 20, true); r.setUint16(6, 20, true); r.setUint16(8, 0x0800, true); r.setUint16(10, method, true);
    r.setUint16(12, dosTime, true); r.setUint16(14, dosDate, true); r.setUint32(16, crc, true);
    r.setUint32(20, data.length, true); r.setUint32(24, usize, true); r.setUint16(28, nb.length, true);
    r.setUint32(42, offset, true);
    rec.set(nb, 46);
    push(lh); push(data); central.push(rec);
  };

  const done = new Set();
  for (const en of entries) {
    if (Object.prototype.hasOwnProperty.call(replace, en.name)) {
      done.add(en.name);
      if (replace[en.name] !== null) writeNew(en.name, replace[en.name]);
      continue;
    }
    const nameL = dv.getUint16(en.lho + 26, true), extraL = dv.getUint16(en.lho + 28, true);
    let end = en.lho + 30 + nameL + extraL + en.csize;
    if (en.flags & 8) end += dv.getUint32(end, true) === 0x08074b50 ? 16 : 12; // Data-Descriptor
    const rec = new Uint8Array(en.rec);
    new DataView(rec.buffer).setUint32(42, offset, true);
    push(orig.subarray(en.lho, end));
    central.push(rec);
  }
  Object.keys(replace).forEach(name => { if (!done.has(name) && replace[name] !== null) writeNew(name, replace[name]); });

  const cdStart = offset;
  central.forEach(push);
  const eocd = new Uint8Array(22);
  const x = new DataView(eocd.buffer);
  x.setUint32(0, 0x06054b50, true); x.setUint16(8, central.length, true); x.setUint16(10, central.length, true);
  x.setUint32(12, offset - cdStart, true); x.setUint32(16, cdStart, true);
  push(eocd);
  return { parts, size: offset };
}

// =========================================================================
// FILIGRANE STRUKTUREN (duenne Spiralen, Baeume, Gitter): brechen bei hoher Beschleunigung leicht ab
// =========================================================================
// Mittlere Wandstaerke aus Volumen und Oberflaeche (2V/A) – klein = filigran
function meanThickness(volumeMm3, areaMm2) {
  return volumeMm3 > 0 && areaMm2 > 0 ? (2 * volumeMm3) / areaMm2 : null;
}

// Filigran: dünn (< 6 mm im Mittel) UND hoch (> 60 mm)
function isFiligree(o) {
  const t = meanThickness(o.volumeMm3, o.areaMm2);
  return t !== null && t < 6 && o.size && o.size.z > 60;
}

// =========================================================================
// FLANKEN-DURCHSCHEINEN: gerundete/geneigte Flaechen (15-75° gegen die Horizontale) bekommen nur eine
// duenne Haut (Waende + Deck-/Bodenschichten) ueber dem Infill. Bei grobem Infill (z. B. 15 % Grid = 6 mm Linienabstand)
// zeichnet sich das Fuellmuster ab – die Flanken wirken "durchbrochen". Heuristik, kein Slicer-Ersatz.
// =========================================================================
const FLANK = { MIN_ANGLE: 15, MAX_ANGLE: 75, MIN_SHARE: 0.10, MIN_SIDE: 0.04, MIN_THICKNESS: 4, TARGET: 0.12 };
const SINGLE_DIR_INFILL = ['rectilinear', 'zig-zag', 'line', 'alignedrectilinear', 'concentric', 'lightning'];

// Richtungsverteilung der Oberflaeche ([nx,ny,nz,flaeche,...], Objektkoordinaten) mit einer 3MF-Matrix
// (12 Werte) in Weltkoordinaten drehen. Nur Drehung + gleichmaessige Skalierung (Flaeche ~ |det|^(2/3)).
function transformNormals(flat, matrix) {
  const m = matrix || [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  const a = Math.pow(Math.abs(transformDet(m)) || 1, 2 / 3);
  const out = [];
  for (let i = 0; i + 3 < flat.length; i += 4) {
    const x = flat[i], y = flat[i + 1], z = flat[i + 2];
    const vx = m[0] * x + m[3] * y + m[6] * z, vy = m[1] * x + m[4] * y + m[7] * z, vz = m[2] * x + m[5] * y + m[8] * z;
    const l = Math.sqrt(vx * vx + vy * vy + vz * vz);
    if (l < 1e-12) continue;
    out.push(vx / l, vy / l, vz / l, flat[i + 3] * a);
  }
  return out;
}

// Anteil der Oberflaeche in "Flanken"-Neigung (MIN_ANGLE..MAX_ANGLE gegen die Horizontale), getrennt nach
// nach oben (Deckschichten) und nach unten (Bodenschichten) zeigend -> { up, down, share } (je 0..1) oder null
function flankStats(flat, matrix) {
  if (!flat || !flat.length) return null;
  const n = transformNormals(flat, matrix);
  const cLo = Math.cos(FLANK.MAX_ANGLE * Math.PI / 180), cHi = Math.cos(FLANK.MIN_ANGLE * Math.PI / 180);
  let total = 0, up = 0, down = 0, flatUp = 0, flatDown = 0;
  for (let i = 0; i + 3 < n.length; i += 4) {
    const a = n[i + 3], cz = n[i + 2], ac = Math.abs(cz);
    total += a;
    if (ac >= cLo && ac <= cHi) { if (cz > 0) up += a; else down += a; }
    else if (ac > cHi) { if (cz > 0) flatUp += a; else flatDown += a; } // (fast) waagerechte Deck-/Bodenflaechen
  }
  if (total <= 0) return null;
  return { up: up / total, down: down / total, share: (up + down) / total, flatUp: flatUp / total, flatDown: flatDown / total };
}

// Relevante Slicer-Werte aus einem Getter (Config oder Optimierer-Plan) einsammeln
function flankInputs(get) {
  const num = (k, fb) => toNum(get(k, fb), fb);
  const lw = num('line_width', +(num('nozzle_diameter', 0.4) * 1.05).toFixed(2));
  const pat = asArray(get('sparse_infill_pattern', 'grid'))[0];
  return {
    wallLoops: num('wall_loops', 2),
    outerLw: num('outer_wall_line_width', lw), innerLw: num('inner_wall_line_width', lw), infillLw: num('sparse_infill_line_width', lw),
    layerH: num('layer_height', 0.2),
    topLayers: num('top_shell_layers', 5), topThickness: num('top_shell_thickness', 0),
    botLayers: num('bottom_shell_layers', 3), botThickness: num('bottom_shell_thickness', 0),
    density: num('sparse_infill_density', 15),
    pattern: String(pat === undefined || pat === null ? 'grid' : pat).toLowerCase(),
    spiral: ['1', 'true'].includes(String(asArray(get('spiral_mode', '0'))[0]).toLowerCase())
  };
}

// Haut-Dicke (senkrecht zur Flaeche) im unguenstigsten Neigungswinkel: Wandband (horizontal w) und Schichtband
// (vertikal d = n*h) decken sich ~ max(w*sin a, d*cos a); das Minimum liegt bei tan a = d/w -> w*d/sqrt(w²+d²)
function _skinMin(w, d) { return w * d / Math.sqrt(w * w + d * d); }

// -> null (nicht relevant) oder { risky, ratio, spacing, skin, share, ... }
// ratio = duennste Haut / Infill-Linienabstand: je kleiner, desto eher zeichnet sich das Muster ab
function flankRisk(o, inp) {
  const fl = o && o.flank;
  if (!fl || inp.spiral || !(inp.density > 0)) return null;
  const t = meanThickness(o.volumeMm3, o.areaMm2);
  if (t === null || t < FLANK.MIN_THICKNESS) return null;            // fast massiv aus Waenden: kein Infill zum Durchscheinen
  if (fl.share < FLANK.MIN_SHARE) return null;                       // kaum gerundete Flaechen (z. B. Quader)
  const w = inp.outerLw + Math.max(0, inp.wallLoops - 1) * inp.innerLw;
  const nTop = Math.max(inp.topLayers, Math.ceil(inp.topThickness / inp.layerH - 1e-6));
  const nBot = Math.max(inp.botLayers, Math.ceil(inp.botThickness / inp.layerH - 1e-6));
  const spacing = (SINGLE_DIR_INFILL.includes(inp.pattern) ? 1 : 2) * inp.infillLw / Math.min(1, inp.density / 100);
  const sTop = fl.up >= FLANK.MIN_SIDE ? _skinMin(w, nTop * inp.layerH) : Infinity;
  const sBot = fl.down >= FLANK.MIN_SIDE ? _skinMin(w, nBot * inp.layerH) : Infinity;
  const skin = Math.min(sTop, sBot);
  if (!isFinite(skin)) return null;
  const ratio = skin / spacing;
  return { risky: ratio < FLANK.TARGET, ratio, spacing, skin, share: fl.share, wallWidth: w, nTop, nBot,
    weakest: sTop <= sBot ? 'top' : 'bottom' };
}

// Kleinste sinnvolle Aenderung (nur erhoehen), bis das Risiko weg ist: Waende/Schichten zuerst, dann Infill-Dichte.
// -> { wall_loops, top_shell_layers, bottom_shell_layers, sparse_infill_density, ok } (Zahlen)
function planFlankFix(o, inp, opts) {
  const o2 = opts || {};
  const ladder = [
    { w: 3 }, { w: 3, top: 1.0, bot: 0.8 }, { w: 3, top: 1.0, bot: 0.8, d: 20 },
    { w: 4, top: 1.2, bot: 1.0, d: 20 }, { w: 4, top: 1.2, bot: 1.0, d: 25 }, { w: 4, top: 1.2, bot: 1.0, d: 30 }
  ];
  const mk = (st) => {
    const c = Object.assign({}, inp);
    if (st.w) c.wallLoops = Math.max(inp.wallLoops, st.w);
    if (st.top) c.topLayers = Math.max(inp.topLayers, Math.ceil(st.top / inp.layerH - 1e-6));
    if (st.bot) c.botLayers = Math.max(inp.botLayers, Math.ceil(st.bot / inp.layerH - 1e-6));
    if (st.d && !o2.keepDensity) c.density = Math.max(inp.density, st.d);
    return c;
  };
  let best = inp, ok = false;
  for (const st of ladder) {
    best = mk(st);
    const r = flankRisk(o, best);
    if (!r || !r.risky) { ok = true; break; }
  }
  return { wall_loops: best.wallLoops, top_shell_layers: best.topLayers, bottom_shell_layers: best.botLayers,
    sparse_infill_density: best.density, ok };
}

// =========================================================================
// BUILD-ABSCHNITT der Haupt-Modelldatei ohne DOM (die Datei kann 80 MB gross sein, weil Bambu das Mesh
// manchmal direkt darin ablegt – ein DOMParser braucht dafuer Sekunden und ~1 GB Speicher)
// =========================================================================
function _attrVal(attrs, name) {
  const m = new RegExp('(?:^|\\s)' + name + '="([^"]*)"').exec(attrs);
  return m ? m[1] : '';
}

// Findet <build>…</build> in den Bytes der .model-Datei (steht normalerweise am Ende)
// -> { start, end, xml } (Byte-Offsets) oder null
function locateBuild(bytes) {
  const dec = new TextDecoder('utf-8');
  const enc = new TextEncoder();
  let tailLen = Math.min(bytes.length, 2000000);
  for (let attempt = 0; attempt < 2; attempt++) {
    let from = bytes.length - tailLen;
    while (from < bytes.length && (bytes[from] & 0xC0) === 0x80) from++; // nicht mitten in einem UTF-8-Zeichen starten
    const text = dec.decode(bytes.subarray(from));
    const s = text.lastIndexOf('<build');
    if (s >= 0) {
      let eEnd;
      const close = text.indexOf('</build>', s);
      if (close >= 0) eEnd = close + 8;
      else { const self = text.indexOf('/>', s); eEnd = self >= 0 ? self + 2 : -1; }
      if (eEnd > s) {
        const start = from + enc.encode(text.slice(0, s)).length;
        const xml = text.slice(s, eEnd);
        return { start, end: start + enc.encode(xml).length, xml };
      }
    }
    if (tailLen >= bytes.length) break;
    tailLen = bytes.length; // zweiter Versuch: ganze Datei
  }
  return null;
}

// <item objectid=".." transform=".." printable=".."/> der Reihe nach
function parseBuildItems(buildXml) {
  const items = [];
  const re = /<item\b([^>]*?)\/?>/g;
  let m;
  while ((m = re.exec(buildXml)) !== null) {
    items.push({ objectid: _attrVal(m[1], 'objectid'), transform: _attrVal(m[1], 'transform'), printable: _attrVal(m[1], 'printable') });
  }
  return items;
}

// Setzt transform-Attribute einzelner Items (map: Index -> Transform-String); alles andere bleibt Zeichen fuer Zeichen gleich
function patchBuildItems(buildXml, map) {
  let idx = -1;
  return buildXml.replace(/<item\b([^>]*?)(\/?)>/g, (full, attrs, slash) => {
    idx++;
    if (!Object.prototype.hasOwnProperty.call(map, idx)) return full;
    const t = map[idx];
    if (/(?:^|\s)transform="[^"]*"/.test(attrs)) attrs = attrs.replace(/((?:^|\s))transform="[^"]*"/, `$1transform="${t}"`);
    else attrs += ` transform="${t}"`;
    return `<item${attrs}${slash}>`;
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    P2S_BED_X, P2S_BED_Y, P2S_MAX_Z, BAMBU_PLATE_STRIDE_X,
    CUTTER_ZONE, PURGE_ZONE_Y, AUX_FAN_ZONE_X, MATERIAL_THERMAL,
    escapeHtml, getVal, toNum, asArray, formatDuration, arrMin, arrMax,
    parseMatrix, formatMatrix, applyTransform,
    computeConvexHull, pointToSegmentDist, segmentsIntersect, pointInPolygon, hullDistance,
    ViewerGeometry2D, evaluatePlateLayout, detectMaterialCategory, computeAuditScore,
    crc32, patchZip, locateBuild, parseBuildItems, patchBuildItems, meanThickness, isFiligree, FLANK, transformNormals, flankStats, flankInputs, flankRisk, planFlankFix,
    MATERIAL_PROPS, estimatePrint, hullCircularity, INFILL_PATTERNS, SURFACE_PATTERNS, patternLabel, chooseInfillPattern, ROUND, radialSurfaceFit, bedTempKey, BED_TEMP_KEYS, goalRatings, fitClearance, shrinkPercent, transformDet,
    scaledObjectCopy, maxFitScalePercent, computeScaledWalls, computeScaledShell, estimateScaleEffort,
    PURPOSES, GOAL_LOOKS, GOAL_STRENGTHS, normalizeProfile, goalAxes, profileFromAxes, computeVerdict, findingKey, annotateFindings, suggestPurpose, shortValue, friendlyParamName, paramRank
  };
}
