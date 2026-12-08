// =========================================================================
// DRUCK-COACH: vereinfachte Oberflaeche (Urteil, Ziel-Auswahl, Befunde, Empfehlungen, Footer)
// Nutzt die Engine aus p2s-app.js (runOptimization, buildSlicerChecks, buildEffectiveSettings)
// und die reine Logik aus p2s-core.js.
// =========================================================================

const verdictCard = document.getElementById('verdictCard');
const findingsList = document.getElementById('findingsList');
const recoList = document.getElementById('recoList');
const findingsCount = document.getElementById('findingsCount');
const recoCount = document.getElementById('recoCount');
const purposeHint = document.getElementById('purposeHint');
const actionTitle = document.getElementById('actionTitle');
const actionSub = document.getElementById('actionSub');

const FINDINGS_PREVIEW = 4;
const RECOS_PREVIEW = 5;

// --- Befunde einsammeln (Layout + Slicer) ---
function collectFindings(plates, cfg) {
  const out = [];
  plates.forEach(p => p.objects.forEach(o => o.issues.forEach(iss => {
    out.push({
      level: iss.severity,
      badge: iss.severity === 'crit' ? 'Layout-Fehler' : 'Layout-Hinweis',
      title: plates.length > 1 ? `${o.name} (Platte ${p.id})` : o.name,
      desc: iss.msg
    });
  })));
  // Mesh-Qualität: Fehlerkanten stammen aus dem 3D-Modell selbst (nicht aus den Einstellungen)
  plates.forEach(p => p.objects.forEach(o => {
    const nm = o.meshNonManifoldEdges || 0, open = o.meshOpenEdges || 0;
    if (nm + open > 0) {
      const parts = [];
      if (nm) parts.push(`${nm} nicht-mannigfaltige Kante${nm === 1 ? '' : 'n'}`);
      if (open) parts.push(`${open} offene Kante${open === 1 ? '' : 'n'}`);
      out.push({
        level: nm + open > 50 ? 'warn' : 'info', badge: 'Mesh',
        title: `Mesh-Qualität: ${o.name}`,
        desc: `${parts.join(' und ')} im 3D-Modell (bei ${(o.meshTriangles || 0).toLocaleString('de-DE')} Dreiecken). Das sind winzige Fehlstellen im Modell selbst – nicht durch den Coach entstanden, das Mesh bleibt beim Speichern unverändert. Wenige Kanten sind meist unkritisch (Bambu Studio repariert sie beim Slicen); bei vielen das Modell in Bambu Studio über „Fehler reparieren“ oder einem Reparaturwerkzeug bereinigen.`
      });
    }
  }));

  // Filigrane Struktur + riskante Einstellungen -> Warnung (verschwindet, sobald die Werte entschärft sind)
  const fil = plates.flatMap(p => p.objects).filter(isFiligree);
  if (fil.length) {
    const acc = toNum(asArray(getVal(cfg, 'default_acceleration'))[0], 0);
    const spd = toNum(asArray(getVal(cfg, 'outer_wall_speed'))[0], 0);
    const walls = toNum(getVal(cfg, 'wall_loops'), 2);
    if (acc > 3500 || spd > 140 || walls < 3) {
      const o = fil[0];
      const t = meanThickness(o.volumeMm3, o.areaMm2);
      out.push({
        level: 'warn', badge: 'Struktur', title: `Filigrane Struktur: ${o.name}`,
        desc: `Mittlere Dicke nur ${t.toFixed(1).replace('.', ',')} mm bei ${o.size.z.toFixed(0)} mm Höhe. Mit ${walls} Wand/Wänden, Außenwand ${spd || '?'} mm/s und Beschleunigung ${acc || '?'} mm/s² kann das Teil schwingen und mitten im Druck abbrechen (Filamentknäuel).`
      });
    }
  }
  // Flanken: gerundete/geneigte Flaechen mit duenner Haut ueber grobem Infill -> Muster scheint durch ("durchbrochen")
  {
    const inp = flankInputs((k, fb) => { const v = getVal(cfg, k); return v === null || v === undefined ? fb : v; });
    const hits = plates.flatMap(p => p.objects).map(o => ({ o, r: flankRisk(o, inp) })).filter(x => x.r && x.r.risky);
    if (hits.length) {
      hits.sort((a, b) => a.r.ratio - b.r.ratio);
      const { o, r } = hits[0], f = n => n.toFixed(1).replace('.', ',');
      out.push({
        level: 'warn', badge: 'Oberfläche', title: `Flanken können durchbrochen wirken: ${o.name}`,
        desc: `${Math.round(r.share * 100)} % der Oberfläche sind gerundet oder geneigt (15–75°). Dort liegt nur eine ${f(r.skin)} mm dünne Haut (${inp.wallLoops} Wand/Wände, ${r.nTop}/${r.nBot} Deck-/Bodenschichten) über Infill-Linien mit ${f(r.spacing)} mm Abstand – das Füllmuster zeichnet sich ab. Abhilfe: mehr Wände bzw. Deck-/Bodenschichten oder engeres Infill.`
      });
    }
  }
  return out.concat(buildSlicerChecks(cfg));
}

function applyPurposeSuggestion() {
  const names = appState.originalPlates.flatMap(p => p.objects.map(o => o.name));
  const sug = suggestPurpose(appState.fileName, names, detectMaterialCategory(appState.settings).code);
  appState.purposeSuggestion = sug;
  appState.selectedProfile = sug.profile;
  appState.precise = !!sug.precise;
}

// Geschaetzte Druckzeit je Ziel-Feld (ohne Platten-Packen – das aendert die Zeit nicht)
function goalCellEstimates() {
  const mat = currentMaterialCode(appState.settings);
  const snap = { profile: appState.selectedProfile, diffs: appState.paramDiffs, adv: appState.materialAdvisories,
    opt: appState.optimizedPlates, work: appState.workPlates, si: appState.scaleInfo };
  const out = {};
  try {
    const cal = slicerCalibration(estimateState(appState.settings, appState.originalPlates, 'balanced', mat));
    for (const id of Object.keys(PURPOSES)) {
      appState.selectedProfile = id;
      runOptimization(true, { skipLayout: true });
      const est = estimateState(buildEffectiveSettings(), appState.optimizedPlates, id, mat);
      if (!est.any) return null;
      out[id] = { seconds: est.total.seconds * cal.t, grams: est.total.grams * cal.g };
    }
  } finally {
    appState.selectedProfile = snap.profile; appState.paramDiffs = snap.diffs; appState.materialAdvisories = snap.adv;
    appState.optimizedPlates = snap.opt; appState.workPlates = snap.work; appState.scaleInfo = snap.si;
  }
  return out;
}

// --- Rendering ---
function renderCoach() {
  const origPlates = appState.originalPlates;
  const optPlates = appState.optimizedPlates.length ? appState.optimizedPlates : origPlates;

  const before = collectFindings(origPlates, appState.settings);
  const after = collectFindings(optPlates, buildEffectiveSettings());
  const annotated = annotateFindings(before, after);
  // Probleme, die erst durch die Größenänderung entstehen
  const beforeKeys = new Set(before.map(findingKey));
  after.filter(f => (f.level === 'crit' || f.level === 'warn') && !beforeKeys.has(findingKey(f)))
    .forEach(f => annotated.push(Object.assign({}, f, { resolved: false, isNew: true })));
  appState.findings = { before: annotated, after };

  const sBefore = computeAuditScore(before);
  const sAfter = computeAuditScore(after);
  renderVerdict(annotated, sBefore, sAfter);
  renderPurposeAndChoices();
  renderGoalGauges();
  renderFindings(annotated);
  renderRecos();
  renderScaleHint();
  renderTools();
}

function ringClass(score) { return score >= 85 ? 'ok' : (score >= 60 ? 'warn' : 'crit'); }

function renderVerdict(annotated, sBefore, sAfter) {
  const problems = annotated.filter(f => f.level === 'crit' || f.level === 'warn');
  const fixed = problems.filter(f => f.resolved).length;
  const open = problems.length - fixed;

  let verdict;
  if (problems.length === 0) {
    verdict = computeVerdict(sBefore);
  } else if (open === 0) {
    verdict = { level: 'ok', title: 'Probleme behoben – bereit zum Druck',
      text: `${fixed} ${fixed === 1 ? 'Punkt wird' : 'Punkte werden'} durch die Optimierung gelöst.` };
  } else {
    const v = computeVerdict(sAfter);
    verdict = { level: v.level, title: v.title,
      text: `${problems.length} ${problems.length === 1 ? 'Punkt' : 'Punkte'} gefunden, ${fixed} behoben, ${open} ${open === 1 ? 'bleibt' : 'bleiben'} offen – Details unten.` };
  }

  const cfg = buildEffectiveSettings();
  const plates = appState.originalPlates;
  const objCount = plates.reduce((n, p) => n + p.objects.length, 0);
  const nozzle = asArray(getVal(cfg, 'nozzle_diameter'))[0] || '0.4';
  const layer = asArray(getVal(cfg, 'layer_height'))[0] || '?';
  const matLabel = appState.selectedMaterial === 'auto'
    ? detectMaterialCategory(appState.settings).label
    : appState.selectedMaterial.toUpperCase().replace('_', '-');
  const slice = plates.map(p => p.slice).find(Boolean);
  const facts = [
    ['Datei', appState.fileName],
    ['Bauteile', `${objCount} auf ${plates.length} Platte${plates.length === 1 ? '' : 'n'}`],
    ['Material', matLabel],
    ['Düse / Schicht', `${nozzle} mm / ${layer} mm`]
  ];
  if (appState.scalePercent !== 100) facts.splice(1, 0, ['Größe', `${appState.scalePercent} %`]);
  if (slice && slice.predictionSec) facts.push(['Druckzeit (alt)', `${formatDuration(slice.predictionSec)} · ${slice.weightG.toFixed(0)} g`]);

  const changed = sAfter.score !== sBefore.score;
  verdictCard.className = `verdict-card ${verdict.level}`;
  verdictCard.innerHTML = `
    <div class="score-pair" title="Qualitätswert vor und nach der Optimierung">
      <div class="score-ring ${ringClass(sBefore.score)}" style="--p:${sBefore.score}"><span>${sBefore.score}<small>vorher</small></span></div>
      ${changed ? `<span class="score-arrow">→</span>
      <div class="score-ring ${ringClass(sAfter.score)}" style="--p:${sAfter.score}"><span>${sAfter.score}<small>nachher</small></span></div>` : ''}
    </div>
    <div>
      <h2 class="verdict-title">${esc(verdict.title)}</h2>
      <p class="verdict-text">${esc(verdict.text)}</p>
      <div class="facts">${facts.map(([k, v]) => `<span class="fact">${esc(k)}: <b>${esc(String(v))}</b></span>`).join('')}</div>
    </div>
    <div></div>`;
}

function renderPurposeAndChoices() {
  const sug = appState.purposeSuggestion;
  const selAx = goalAxes(appState.selectedProfile);
  profileCards.querySelectorAll('.gm-col').forEach(h => h.classList.toggle('active', h.dataset.look === selAx.look));
  profileCards.querySelectorAll('.gm-row').forEach(h => h.classList.toggle('active', h.dataset.strength === selAx.strength));
  const preciseEl = document.getElementById('preciseToggle');
  if (preciseEl) preciseEl.checked = !!appState.precise;
  let cells = null;
  try { cells = appState.fileName ? goalCellEstimates() : null; } catch (_) { cells = null; }
  const times = cells ? Object.values(cells).map(c => c.seconds) : [];
  const tMin = times.length ? Math.min(...times) : 0, tMax = times.length ? Math.max(...times) : 0;
  profileCards.querySelectorAll('.purpose-card').forEach(card => {
    const prof = card.dataset.profile;
    card.classList.toggle('selected', prof === normalizeProfile(appState.selectedProfile).profile);
    const tEl = card.querySelector('.cell-time');
    if (tEl) {
      const c = cells && cells[prof];
      tEl.textContent = c ? `≈ ${formatDuration(c.seconds)}` : '';
      // 0 = schnellstes, 1 = langsamstes Feld (Farbverlauf)
      const rel = c && tMax > tMin ? (c.seconds - tMin) / (tMax - tMin) : 0;
      tEl.style.setProperty('--t', rel.toFixed(2));
      tEl.title = c ? `Geschätzte Druckzeit mit diesem Ziel, ca. ${Math.round(c.grams)} g Filament` : '';
    }
    const old = card.querySelector('.tag');
    if (old) old.remove();
    if (sug && sug.reason && sug.profile === prof) {
      card.insertAdjacentHTML('afterbegin', '<span class="tag">Vorschlag</span>');
    }
  });
  let hint = sug && sug.reason
    ? `<strong>Vorschlag:</strong> ${esc(PURPOSES[sug.profile].label)}${sug.precise ? ' + Passgenau' : ''} – ${esc(sug.reason)}. Du kannst jederzeit ein anderes Feld wählen.`
    : '';
  // Volumenstrom-Engpass: dickere Schichten sparen kaum Zeit, wenn das Filament-Profil den Durchfluss begrenzt
  if (cells && cells.quick && cells.saver && cells.saver.seconds > 0 && (cells.saver.seconds - cells.quick.seconds) / cells.saver.seconds < 0.08) {
    const mvs = toNum(asArray(getVal(appState.settings, 'filament_max_volumetric_speed'))[0], 0);
    const prof = String(asArray(getVal(appState.settings, 'filament_settings_id'))[0] || '');
    hint += `${hint ? '<br>' : ''}<strong>Warum „egal“ hier kaum schneller ist:</strong> dein Filament-Profil${prof ? ` (${esc(prof)})` : ''} begrenzt den Durchfluss auf ${mvs ? String(mvs).replace('.', ',') + ' mm³/s' : 'einen niedrigen Wert'} – die Düse schmilzt nicht schneller, egal wie dick die Schicht ist. Mit einem schnelleren Profil (z. B. Bambu PLA Basic, ca. 21 mm³/s) bringen dicke Schichten deutlich mehr.`;
  }
  purposeHint.innerHTML = hint;

  materialPills.querySelectorAll('.chip').forEach(c => c.classList.toggle('selected', c.dataset.mat === appState.selectedMaterial));
  optMaterialExpert.value = appState.selectedMaterial;

  document.querySelectorAll('.seg[data-target]').forEach(seg => {
    const val = document.getElementById(seg.dataset.target).value;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.value === val));
  });
}

// --- Wirkung des Ziels als Regler: Original (○) -> Vorschlag (●) fuer die zielbestimmenden Werte ---
const GAUGES = [
  { key: 'layer_height', label: 'Schichthöhe', min: 0.08, max: 0.32, unit: ' mm', dec: 2, arr: true, fb: 0.2, hint: 'kleiner = feiner, aber länger' },
  { key: 'wall_loops', label: 'Wände', min: 1, max: 8, unit: '', dec: 0, fb: 2, hint: 'mehr = stabiler & dichter' },
  { key: 'sparse_infill_density', label: 'Infill-Dichte', min: 0, max: 50, unit: ' %', dec: 0, fb: 15, hint: 'mehr = fester, mehr Material' },
  { key: 'top_shell_layers', label: 'Deckschichten', min: 2, max: 10, unit: '', dec: 0, fb: 5, hint: 'mehr = geschlossenere Oberseite' },
  { key: 'outer_wall_speed', label: 'Außenwand-Tempo', min: 40, max: 300, unit: ' mm/s', dec: 0, arr: true, fb: 200, hint: 'langsamer = sauberere Optik' }
];

function renderGoalGauges() {
  const box = document.getElementById('goalGauges');
  if (!box) return;
  const a = appState.settings, b = buildEffectiveSettings();
  const num = (cfg, g) => toNum(g.arr ? asArray(getVal(cfg, g.key))[0] : getVal(cfg, g.key), g.fb);
  const fmt = (v, g) => v.toFixed(g.dec).replace('.', ',') + g.unit;
  const pos = (v, g) => Math.max(0, Math.min(100, (v - g.min) / (g.max - g.min) * 100));
  const rows = GAUGES.map(g => {
    const o = num(a, g), n = num(b, g), po = pos(o, g), pn = pos(n, g), changed = Math.abs(o - n) > 1e-9;
    return `<div class="gauge-row" title="${esc(g.hint)}">
      <span>${esc(g.label)}</span>
      <div class="gauge-track" role="img" aria-label="${esc(g.label)}: ${esc(fmt(o, g))} → ${esc(fmt(n, g))}">
        ${changed ? `<div class="gauge-fill" style="left:${Math.min(po, pn)}%;width:${Math.abs(pn - po)}%"></div>` : ''}
        ${changed ? `<div class="gauge-dot orig" style="left:${po}%"></div>` : ''}
        <div class="gauge-dot new" style="left:${pn}%"></div>
      </div>
      <span class="gauge-val">${changed ? `${esc(fmt(o, g))} → <b>${esc(fmt(n, g))}</b>` : `<b>${esc(fmt(n, g))}</b> (gleich)`}</span>
    </div>`;
  }).join('');

  // Muster: Infill, Deckflaeche, Unterseite – mit Bild, vorher → nachher
  const patRows = [['sparse_infill_pattern', 'Infill-Muster', 'Füllung innen: bestimmt Festigkeit, Zeit und Material'],
    ['top_surface_pattern', 'Deckfläche', 'Muster der obersten Schicht: bestimmt Glanz und Struktur'],
    ['bottom_surface_pattern', 'Unterseite', 'Muster der ersten Schicht (auf glatter Platte sichtbar)']]
    .filter(([k]) => getVal(a, k) !== null || getVal(b, k) !== null)
    .map(([k, label, hint]) => {
      const o = asArray(getVal(a, k))[0], n = asArray(getVal(b, k))[0], changed = String(o) !== String(n);
      return `<div class="gauge-row pat-row" title="${esc(hint)}"><span>${esc(label)}</span>
        <div class="pat-pair">${changed ? `<span class="pat-old">${patternIcon(o)}</span><span class="pat-arrow">→</span>` : ''}<span class="pat-new">${patternIcon(n)}</span></div>
        <span class="gauge-val">${changed ? `${esc(patternLabel(o))} → <b>${esc(patternLabel(n))}</b>` : `<b>${esc(patternLabel(n))}</b> (gleich)`}</span></div>`;
    }).join('');
  let eff = '';
  const ra = ratingsOf(a), rb = ratingsOf(b);
  const rChip = (label, x, y, hint) => {
    const d = y - x, cls = Math.abs(d) < 0.15 ? '' : (d > 0 ? 'good' : 'bad');
    return `<span class="metric-chip ${cls}" title="${esc(hint)}">${label}: ${ratingDots(y)} <strong>${x.toFixed(1).replace('.', ',')} → ${y.toFixed(1).replace('.', ',')}</strong></span>`;
  };
  const ratingsHtml = `<div class="gauge-eff">${rChip('Oberfläche', ra.surface, rb.surface, 'Aus Schichthöhe, Außenwand-Tempo und -Beschleunigung, Bügeln und Naht (1–5)')}${rChip('Festigkeit', ra.strength, rb.strength, 'Aus Wandstärke, Infill und Deck-/Bodenschichten (1–5)')}</div>`;
  try {
    const mat = currentMaterialCode(a);
    const eo = estimateState(a, appState.originalPlates, 'balanced', mat);
    if (eo.any) {
      const en = estimateState(b, appState.optimizedPlates.length ? appState.optimizedPlates : appState.originalPlates, appState.selectedProfile, mat);
      const chip = (label, x, y) => {
        const rel = x > 0 ? (y - x) / x * 100 : 0;
        const cls = Math.abs(rel) < 1 ? '' : (rel < 0 ? 'good' : 'bad');
        return `<span class="metric-chip ${cls}">${label}: <strong>${Math.abs(rel) < 1 ? '±0 %' : (rel > 0 ? '+' : '−') + Math.abs(rel).toFixed(0) + ' %'}</strong></span>`;
      };
      eff = `<div class="gauge-eff">${chip('Druckzeit', eo.total.seconds, en.total.seconds)}${chip('Filament', eo.total.grams, en.total.grams)}<span class="metric-chip">Schätzwerte</span></div>`;
    }
  } catch (_) { /* Schaetzung optional */ }

  box.innerHTML = `<h3><span>So verändert dein Ziel die Einstellungen</span><span>○ Original &nbsp;● Vorschlag</span></h3>${rows}${patRows}${ratingsHtml}${eff}`;
}

function findingHtml(f) {
  const icon = { crit: '!', warn: '!', ok: '✓', info: 'i' }[f.level] || 'i';
  const tag = (f.level === 'crit' || f.level === 'warn')
    ? (f.resolved ? '<span class="state-tag fixed">wird behoben</span>' : (f.isNew ? '<span class="state-tag open">neu durch Größe</span>' : '<span class="state-tag open">bleibt offen</span>'))
    : '';
  const info = f.kbKey && resolveKbEntry(f.kbKey) ? ` <span class="info-tip" data-kb="${esc(f.kbKey)}">i</span>` : '';
  return `<div class="finding ${f.level}">
    <span class="ico">${icon}</span>
    <div><div class="finding-title">${esc(f.title)}${info}</div><p class="finding-desc">${esc(f.desc)}</p></div>
    ${tag}
  </div>`;
}

function renderFindings(annotated) {
  const rank = { crit: 0, warn: 1, info: 2, ok: 3 };
  const sorted = annotated.slice().sort((a, b) => (rank[a.level] ?? 4) - (rank[b.level] ?? 4));
  const problems = sorted.filter(f => f.level === 'crit' || f.level === 'warn');
  const rest = sorted.filter(f => !(f.level === 'crit' || f.level === 'warn'));
  const fixed = problems.filter(f => f.resolved).length;
  findingsCount.textContent = problems.length ? `${problems.length} Punkte · ${fixed} behoben` : 'alles in Ordnung';

  const pinned = rest.filter(f => f.badge === 'Mesh'); // Mesh-Hinweise immer sichtbar (Slicer-Warnungen anderer Apps erklären)
  const shown = appState.showAllFindings ? sorted : problems.slice(0, FINDINGS_PREVIEW).concat(pinned);
  let html = problems.length === 0 && pinned.length === 0 && !appState.showAllFindings
    ? '<div class="empty-ok">✓ Keine Probleme gefunden – Layout und Einstellungen passen zum P2S.</div>'
    : shown.map(findingHtml).join('');
  const hidden = appState.showAllFindings ? 0 : (problems.length - Math.min(problems.length, FINDINGS_PREVIEW)) + rest.length - pinned.length;
  if (appState.showAllFindings) {
    html += '<button class="more-btn" data-act="findings-less">Weniger anzeigen</button>';
  } else if (hidden > 0) {
    html += `<button class="more-btn" data-act="findings-more">${hidden} weitere Prüfungen anzeigen</button>`;
  }
  findingsList.innerHTML = html;
}

function recoItemHtml(d, idx) {
  const entry = resolveKbEntry(d.key);
  const name = friendlyParamName(d.key, entry && entry.title);
  const link = entry ? ` <span class="info-tip" data-kb="${esc(d.key)}">i</span>` : '';
  const reason = d.reason.length > 220 ? d.reason.slice(0, 219) + '…' : d.reason;
  return `<div class="finding reco">
    <div>
      <div class="finding-title">${esc(name)}${link}</div>
      <p class="finding-desc">${esc(reason)}</p>
      <div class="chg"><span class="val-old" title="${esc(d.oldDisplay)}">${esc(shortValue(d.oldDisplay))}</span> → <span class="val-new" title="${esc(d.newDisplay)}">${esc(shortValue(d.newDisplay))}</span></div>
    </div>
    <label class="switch" title="Änderung ein-/ausschalten"><input type="checkbox" class="reco-cb" data-idx="${idx}" ${d.enabled ? 'checked' : ''}><span></span></label>
  </div>`;
}

function renderRecos() {
  const diffs = appState.paramDiffs.map((d, idx) => ({ d, idx }))
    .sort((a, b) => paramRank(a.d.key) - paramRank(b.d.key));
  const enabled = diffs.filter(x => x.d.enabled).length;
  recoCount.textContent = diffs.length ? `${enabled} von ${diffs.length} aktiv` : '';

  const origCount = appState.originalPlates.filter(p => p.objects.length > 0).length || appState.originalPlates.length;
  const optCount = appState.optimizedPlates.length;
  const rotated = appState.optimizedPlates.flatMap(p => p.objects).filter(o => o.rotated90).length;
  const layoutOn = layoutStrategyEl.value !== 'keep_original';
  let html = '';

  if (layoutOn && appState.originalPlates.some(p => p.objects.length)) {
    const origIssues = appState.originalPlates.flatMap(p => p.objects.flatMap(o => o.issues)).length;
    const optIssues = appState.optimizedPlates.flatMap(p => p.objects.flatMap(o => o.issues)).length;
    html += `<div class="finding ${optIssues === 0 ? 'ok' : 'warn'}">
      <span class="ico">▦</span>
      <div><div class="finding-title">Anordnung auf der Platte</div>
      <p class="finding-desc">${origCount} → ${optCount} Platte${optCount === 1 ? '' : 'n'}, Layout-Warnungen ${origIssues} → ${optIssues}${rotated ? `, ${rotated} Bauteil${rotated === 1 ? '' : 'e'} gedreht` : ''}. Sperrzonen von Cutter, Purge-Linie und Zusatzlüfter sind berücksichtigt.</p></div>
      <span></span></div>`;
  }

  html += appState.materialAdvisories.map(adv => `<div class="finding ${adv.level}">
      <span class="ico">${adv.level === 'crit' || adv.level === 'warn' ? '!' : 'i'}</span>
      <div><div class="finding-title">${esc(adv.title)}</div><p class="finding-desc">${esc(adv.desc)}</p>${adv.action ? `<button class="btn btn-secondary btn-sm adv-act" data-act="${esc(adv.action.type)}" data-pct="${esc(String(adv.action.pct))}">${esc(adv.action.label)}</button>` : ''}</div><span></span></div>`).join('');

  if (diffs.length === 0) {
    html += '<div class="empty-ok">✓ Die Slicer-Einstellungen passen bereits zu deinem Ziel.</div>';
  } else {
    const shown = appState.showAllRecos ? diffs : diffs.slice(0, RECOS_PREVIEW);
    html += shown.map(x => recoItemHtml(x.d, x.idx)).join('');
    if (appState.showAllRecos) {
      html += '<button class="more-btn" data-act="recos-less">Weniger anzeigen</button>';
    } else if (diffs.length > RECOS_PREVIEW) {
      html += `<button class="more-btn" data-act="recos-more">${diffs.length - RECOS_PREVIEW} weitere Änderungen anzeigen</button>`;
    }
  }
  recoList.innerHTML = html;

  const layoutNote = layoutOn ? 'neue Anordnung' : 'Anordnung unverändert';
  actionTitle.textContent = appState.is3mf ? 'Optimierte Datei bereit' : 'Einstellungen bereit';
  actionSub.textContent = appState.is3mf
    ? `${enabled} Einstellungs-Änderung${enabled === 1 ? '' : 'en'} + ${layoutNote}. Danach in Bambu Studio neu slicen.`
    : `${enabled} Einstellungs-Änderung${enabled === 1 ? '' : 'en'} – für den .3mf-Export bitte eine .3mf laden.`;
}

// --- Skalierung ---
const scaleRange = document.getElementById('scaleRange');
const scalePercent = document.getElementById('scalePercent');
const scaleHint = document.getElementById('scaleHint');
let scaleTimer = null;

function setScale(pct, immediate) {
  pct = Math.max(10, Math.min(500, Math.round((Number(pct) || 100) * 10) / 10));
  appState.scalePercent = pct;
  scaleRange.value = Math.min(300, Math.max(20, pct));
  scalePercent.value = pct;
  clearTimeout(scaleTimer);
  if (!appState.fileName) return;
  if (immediate) recomputeAndRefresh();
  else scaleTimer = setTimeout(recomputeAndRefresh, 120);
}

function renderScaleHint() {
  document.querySelectorAll('#scaleChips .chip[data-scale]').forEach(c =>
    c.classList.toggle('selected', Number(c.dataset.scale) === appState.scalePercent));
  scaleRange.value = Math.min(300, Math.max(20, appState.scalePercent));
  scalePercent.value = appState.scalePercent;
  const info = appState.scaleInfo;
  const all = appState.originalPlates.flatMap(p => p.objects);
  if (!all.length) { scaleHint.textContent = ''; return; }
  if (!info) {
    const fit = maxFitScalePercent(all);
    scaleHint.innerHTML = `Original-Größe. Maximal <strong>${fit} %</strong> passen aufs Druckbett.`;
    return;
  }
  const wall = info.loopsFrom !== info.loopsTo
    ? `Wandstärke <strong>${info.wallFrom.toFixed(1)} → ${info.wallTo.toFixed(1)} mm</strong> (${info.loopsFrom} → ${info.loopsTo} Wände)`
    : `Wandstärke bleibt <strong>${info.wallTo.toFixed(1)} mm</strong>`;
  scaleHint.innerHTML = `Größtes Bauteil: ${esc(info.biggestFrom)} → <strong>${esc(info.biggestTo)} mm</strong><br>${wall} – Deckschichten und Infill werden mitgerechnet.`;
}

scaleRange.addEventListener('input', () => setScale(scaleRange.value, false));
scalePercent.addEventListener('change', () => setScale(scalePercent.value, true));
document.getElementById('scaleChips').addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  if (b.id === 'btnFitBed') {
    const all = appState.originalPlates.flatMap(p => p.objects);
    if (all.length) setScale(maxFitScalePercent(all), true);
  } else if (b.dataset.scale) {
    setScale(b.dataset.scale, true);
  }
});

// --- Interaktion ---
recoList.addEventListener('change', (e) => {
  if (!e.target.classList.contains('reco-cb')) return;
  appState.paramDiffs[parseInt(e.target.dataset.idx, 10)].enabled = e.target.checked;
  renderCoach();
  renderActivePlate();
  renderRawTable(buildEffectiveSettings(), searchInput.value);
});
document.addEventListener('click', (e) => {
  const act = e.target.closest && e.target.closest('[data-act]');
  if (!act) return;
  const a = act.dataset.act;
  if (a === 'findings-more') appState.showAllFindings = true;
  else if (a === 'findings-less') appState.showAllFindings = false;
  else if (a === 'recos-more') appState.showAllRecos = true;
  else if (a === 'recos-less') appState.showAllRecos = false;
  else if (a === 'pick-profile') { appState.selectedProfile = act.dataset.profile; recomputeAndRefresh(); return; }
  else if (a === 'apply-scale') { setScale(Number(act.dataset.pct), true); return; }
  else return;
  renderCoach();
});
document.querySelectorAll('.seg[data-target]').forEach(seg => {
  seg.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const sel = document.getElementById(seg.dataset.target);
    sel.value = btn.dataset.value;
    sel.dispatchEvent(new Event('change'));
  });
});

// =========================================================================
// WERKZEUGE: Kosten & Material, Varianten-Vergleich, Passung & Toleranz
// =========================================================================
const costPrice = document.getElementById('costPrice');
const costRemain = document.getElementById('costRemain');
const costTable = document.getElementById('costTable');
const costSummary = document.getElementById('costSummary');
const variantsBody = document.getElementById('variantsBody');
const toolVariants = document.getElementById('toolVariants');
const toolCost = document.getElementById('toolCost');
const fitSeg = document.getElementById('fitSeg');
const fitHint = document.getElementById('fitHint');
const fitSummary = document.getElementById('fitSummary');

const fmtEuro = (n) => n.toFixed(2).replace('.', ',') + ' €';
const fmtG = (n) => (n >= 100 ? n.toFixed(0) : n.toFixed(1)).replace('.', ',') + ' g';
const fmtM = (n) => (n >= 100 ? n.toFixed(0) : n.toFixed(1)).replace('.', ',') + ' m';

// Persistente Komfort-Einstellungen (Spulenpreis/Rest) – nur lokal im Browser
try {
  const saved = JSON.parse(localStorage.getItem('p2s-druck-coach.prefs') || '{}');
  if (saved.pricePerKg > 0) appState.costPrefs.pricePerKg = saved.pricePerKg;
  if (saved.remainingG > 0) appState.costPrefs.remainingG = saved.remainingG;
} catch (_) { /* Speicher nicht verfügbar */ }
costPrice.value = appState.costPrefs.pricePerKg;
costRemain.value = appState.costPrefs.remainingG || '';
function savePrefs() {
  try { localStorage.setItem('p2s-druck-coach.prefs', JSON.stringify(appState.costPrefs)); } catch (_) { /* ignorieren */ }
}

function currentMaterialCode(cfgOriginal) {
  return appState.selectedMaterial === 'auto' ? detectMaterialCategory(cfgOriginal).code : appState.selectedMaterial;
}

// Kleine Musterbilder (24×24) fuer Infill- und Deckflaechen-Muster
function patternIcon(key) {
  const k = String(key || '').toLowerCase();
  const L = (d) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>`;
  let body;
  if (k === 'grid' || k === 'cubic' || k === 'triangles' || k === 'stars') body = L('M2 8H22M2 16H22M8 2V22M16 2V22');
  else if (k === 'crosshatch' || k === 'crosszag') body = L('M2 6L6 2M2 12L12 2M2 18L18 2M6 22L22 6M12 22L22 12') + L('M2 2L22 22');
  else if (k === 'gyroid' || k === 'tpms-d') body = L('M2 6C6 2 8 10 12 6S18 2 22 6M2 12C6 8 8 16 12 12S18 8 22 12M2 18C6 14 8 22 12 18S18 14 22 18');
  else if (k === 'lightning') body = L('M12 22V13M12 13L6 7M12 13L18 6M6 7L4 2M6 7L9 3M18 6L16 2M18 6L22 4');
  else if (k === 'honeycomb' || k === '3dhoneycomb' || k === 'tri-hexagon') body = L('M7 3L12 3L14.5 7.5L12 12L7 12L4.5 7.5ZM12 12L14.5 16.5L12 21L7 21L4.5 16.5L7 12M14.5 7.5L19.5 7.5L22 12L19.5 16.5L14.5 16.5');
  else if (k === 'adaptivecubic') body = L('M2 12H22M12 2V22M2 6H12M6 2V12M12 17H22M17 12V22');
  else if (k === 'concentric') body = L('M3 3H21V21H3ZM7 7H17V17H7ZM11 11H13V13H11Z');
  else if (k === 'archimedeanchords') body = L('M12 12m-1 0a1 1 0 1 1 2 0a3 3 0 1 1 -6 0a5 5 0 1 1 10 0a7 7 0 1 1 -14 0a9 9 0 1 1 18 0');
  else if (k === 'octagramspiral') body = L('M12 2L14 9L21 7L16 12L21 17L14 15L12 22L10 15L3 17L8 12L3 7L10 9Z');
  else if (k === 'hilbertcurve') body = L('M3 21V15H9V21M15 21V15H21V21M3 3V9H9V3M15 3V9H21V3M9 15H15M9 9H15');
  else if (k === 'monotonic' || k === 'monotonicline') body = L('M2 5H22M2 10H22M2 15H22M2 20H22') + L('M19 2L22 5L19 8');
  else body = L('M2 4L22 4M2 9L22 9M2 14L22 14M2 19L22 19');
  return `<svg class="pat-ico" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${body}</svg>`;
}

// Oberflaeche/Festigkeit (1–5) aus den effektiven Parametern – macht den Tausch Qualitaet ↔ Zeit sichtbar
function ratingsOf(cfg) {
  const first = (k, fb) => toNum(asArray(getVal(cfg, k))[0], fb);
  const nozzle = first('nozzle_diameter', 0.4);
  const lw = (k) => { const v = first(k, 0); return v > 0 ? v : first('line_width', nozzle * 1.05); };
  const lh = first('layer_height', 0.2);
  const loops = toNum(getVal(cfg, 'wall_loops'), 2);
  return goalRatings({
    layerHeight: lh, nozzle,
    outerSpeed: first('outer_wall_speed', 200), outerAccel: first('outer_wall_acceleration', 0),
    ironing: String(asArray(getVal(cfg, 'ironing_type'))[0] || 'no ironing') !== 'no ironing',
    scarf: !['', 'none'].includes(String(asArray(getVal(cfg, 'seam_slope_type'))[0] || 'none')),
    wallMm: lw('outer_wall_line_width') + Math.max(0, loops - 1) * lw('inner_wall_line_width'),
    topMm: Math.max(toNum(getVal(cfg, 'top_shell_layers'), 5) * lh, first('top_shell_thickness', 0)),
    bottomMm: Math.max(toNum(getVal(cfg, 'bottom_shell_layers'), 3) * lh, first('bottom_shell_thickness', 0)),
    infill: toNum(getVal(cfg, 'sparse_infill_density'), 15),
    pattern: asArray(getVal(cfg, 'sparse_infill_pattern'))[0]
  });
}
function ratingDots(v) {
  const full = Math.round(v);
  return `<span class="rating-dots" aria-label="${v.toFixed(1).replace('.', ',')} von 5">${'●'.repeat(full)}${'○'.repeat(5 - full)}</span>`;
}

// Verbrauch/Zeit fuer einen Plattensatz aus Mesh-Volumen und Slicer-Parametern
function estimateState(cfg, plates, profile, matCode) {
  const nozzle = toNum(asArray(getVal(cfg, 'nozzle_diameter'))[0], 0.4);
  const lw = toNum(asArray(getVal(cfg, 'line_width'))[0], +(nozzle * 1.05).toFixed(2));
  const wallLoops = toNum(getVal(cfg, 'wall_loops'), 2);
  const top = toNum(getVal(cfg, 'top_shell_layers'), 5);
  const bot = toNum(getVal(cfg, 'bottom_shell_layers'), 4);
  const lh = toNum(asArray(getVal(cfg, 'layer_height'))[0], 0.2);
  const dens = toNum(getVal(cfg, 'sparse_infill_density'), 15) / 100;
  // Zeit aus den echten Parametern (Tempo je Linienart, Volumenstrom, Beschleunigung, Bügeln, Mindest-Schichtzeit) –
  // kein pauschaler Ziel-Faktor mehr: Schnell/Optik zeigen genau das, was ihre Einstellungen bewirken.
  const first = (k, fb) => toNum(asArray(getVal(cfg, k))[0], fb);
  const lwOf = (k) => {
    const raw = asArray(getVal(cfg, k))[0];
    const v = String(raw).endsWith('%') ? nozzle * toNum(raw, 0) / 100 : toNum(raw, 0);
    return v > 0 ? v : lw;
  };
  const ironing = String(asArray(getVal(cfg, 'ironing_type'))[0] || 'no ironing') !== 'no ironing';
  const common = {
    wallLoops, lineWidth: lw, topLayers: top, bottomLayers: bot, layerHeight: lh, infillDensity: dens, materialCode: matCode,
    pattern: asArray(getVal(cfg, 'sparse_infill_pattern'))[0],
    speeds: { outer: first('outer_wall_speed', 200), inner: first('inner_wall_speed', 300), infill: first('sparse_infill_speed', 270),
      top: first('top_surface_speed', 200), solid: first('internal_solid_infill_speed', 250) },
    lineWidths: { outer: lwOf('outer_wall_line_width'), inner: lwOf('inner_wall_line_width'), infill: lwOf('sparse_infill_line_width'),
      top: lwOf('top_surface_line_width'), solid: lwOf('internal_solid_infill_line_width') },
    mvs: first('filament_max_volumetric_speed', 0),
    accel: { def: first('default_acceleration', 10000), outer: first('outer_wall_acceleration', 0), top: first('top_surface_acceleration', 0),
      infill: (() => { const raw = asArray(getVal(cfg, 'sparse_infill_acceleration'))[0]; const d = first('default_acceleration', 10000);
        return String(raw).endsWith('%') ? d * toNum(raw, 100) / 100 : (toNum(raw, 0) > 0 ? toNum(raw, 0) : d); })() },
    topThickness: first('top_shell_thickness', 0), bottomThickness: first('bottom_shell_thickness', 0),
    ironing: ironing ? { speed: first('ironing_speed', 30), spacing: first('ironing_spacing', 0.15) } : null
  };
  const minLayerTime = first('slow_down_layer_time', 0);
  let any = false;
  const per = plates.map(pl => {
    let grams = 0, meters = 0, sec = 0, maxLayers = 0;
    pl.objects.forEach(o => {
      if (!o.volumeMm3) return;
      any = true;
      const e = estimatePrint(Object.assign({ volume: o.volumeMm3, area: o.areaMm2 || o.volumeMm3 / 5, height: o.size.z }, common));
      const layers = o.size.z / lh;
      grams += e.grams; meters += e.meters; sec += e.seconds - layers * 2.5; maxLayers = Math.max(maxLayers, layers);
    });
    // Mindest-Schichtzeit: kleine Querschnitte werden gebremst, bis jede Schicht so lange dauert
    const seconds = Math.max(sec + maxLayers * 2.5, maxLayers * minLayerTime * 0.6);
    return { grams, meters, seconds };
  });
  const total = per.reduce((a, p) => ({ grams: a.grams + p.grams, meters: a.meters + p.meters, seconds: a.seconds + p.seconds }), { grams: 0, meters: 0, seconds: 0 });
  return { any, per, total };
}

// Kalibrierung auf die echten Slicer-Werte der Originaldatei (falls vorhanden)
function slicerCalibration(estOrig) {
  const sl = appState.originalPlates.map(p => p.slice).filter(Boolean);
  if (!sl.length || sl.length !== appState.originalPlates.filter(p => p.objects.length).length) return { g: 1, t: 1, real: null };
  const w = sl.reduce((a, s) => a + (s.weightG || 0), 0);
  const t = sl.reduce((a, s) => a + (s.predictionSec || 0), 0);
  return {
    g: w > 0 && estOrig.total.grams > 0 ? w / estOrig.total.grams : 1,
    t: t > 0 && estOrig.total.seconds > 0 ? t / estOrig.total.seconds : 1,
    real: { grams: w, seconds: t }
  };
}

function renderCostTool() {
  const mat = currentMaterialCode(appState.settings);
  const estO = estimateState(appState.settings, appState.originalPlates, 'balanced', mat);
  if (!estO.any) {
    costSummary.textContent = 'keine Mesh-Daten in dieser Datei';
    costTable.innerHTML = '<p class="tool-note">Für diese Datei liegen keine Bauteil-Meshes vor (z. B. reine .json-Einstellungen) – eine Schätzung ist nicht möglich.</p>';
    return;
  }
  const cal = slicerCalibration(estO);
  const estN = estimateState(buildEffectiveSettings(), appState.optimizedPlates.length ? appState.optimizedPlates : appState.originalPlates, appState.selectedProfile, mat);
  const price = appState.costPrefs.pricePerKg;
  const rem = appState.costPrefs.remainingG;
  const o = { g: estO.total.grams * cal.g, m: estO.total.meters * cal.g, s: estO.total.seconds * cal.t };
  const n = { g: estN.total.grams * cal.g, m: estN.total.meters * cal.g, s: estN.total.seconds * cal.t };
  const row = (label, a, b, fmt, lowerIsBetter) => {
    const d = b - a;
    const rel = a > 0 ? (d / a) * 100 : 0;
    const cls = Math.abs(rel) < 1 ? '' : ((d < 0) === lowerIsBetter ? 'good' : 'bad');
    return `<tr><td>${label}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td class="${cls}">${Math.abs(rel) < 1 ? '±0 %' : (rel > 0 ? '+' : '−') + Math.abs(rel).toFixed(0) + ' %'}</td></tr>`;
  };
  const perPlate = estN.per.length > 1
    ? `<p class="tool-note">Pro Platte (nachher): ${estN.per.map((p, i) => `Platte ${i + 1}: ${fmtG(p.grams * cal.g)} · ${formatDuration(p.seconds * cal.t)}`).join(' &nbsp;|&nbsp; ')}</p>` : '';
  let spool = '';
  if (rem > 0) {
    spool = n.g <= rem
      ? `<p class="tool-note"><span class="good">✓ Die Restmenge reicht</span> – ${fmtG(rem)} auf der Spule, Bedarf ${fmtG(n.g)} (Reserve ${fmtG(rem - n.g)}).</p>`
      : `<p class="tool-note"><span class="bad">⚠ Die Restmenge reicht nicht</span> – es fehlen ca. ${fmtG(n.g - rem)}. Neue Spule einplanen oder Infill reduzieren.</p>`;
  }
  const basis = cal.real
    ? 'Basis: Slicer-Werte deiner Datei, umgerechnet auf die optimierten Einstellungen.'
    : 'Basis: Schätzung aus dem Bauteilvolumen (keine Slicer-Werte in der Datei) – Richtwert, Abweichung ca. ±25 %.';
  costTable.innerHTML = `<div class="tbl-scroll"><table class="tbl">
    <thead><tr><th></th><th>Vorher</th><th>Nachher</th><th>Änderung</th></tr></thead><tbody>
    ${row('Filament', o.g, n.g, fmtG, true)}
    ${row('Länge (1,75 mm)', o.m, n.m, fmtM, true)}
    ${row(`Kosten (${price.toFixed(2).replace('.', ',')} €/kg)`, o.g / 1000 * price, n.g / 1000 * price, fmtEuro, true)}
    ${row('Druckzeit', o.s, n.s, formatDuration, true)}
    </tbody></table></div>${perPlate}${spool}<p class="tool-note">${basis} Stützen, Brim, Purge und Wechsel sind nicht enthalten.</p>`;
  costSummary.textContent = `nachher ca. ${fmtG(n.g)} · ${formatDuration(n.s)} · ${fmtEuro(n.g / 1000 * price)}`;
}

// --- Varianten-Vergleich ---
const VARIANT_ORDER = ['quick', 'proto', 'saver', 'balanced', 'workshop', 'deco', 'quality', 'strength', 'premium'];
function evaluateVariant(profile) {
  const snap = { profile: appState.selectedProfile, diffs: appState.paramDiffs, adv: appState.materialAdvisories,
    opt: appState.optimizedPlates, work: appState.workPlates, si: appState.scaleInfo };
  try {
    appState.selectedProfile = profile;
    runOptimization(true);
    const cfg = buildEffectiveSettings();
    const plates = appState.optimizedPlates;
    const score = computeAuditScore(collectFindings(plates, cfg));
    const mat = currentMaterialCode(appState.settings);
    return { profile, cfg, score, est: estimateState(cfg, plates, profile, mat), changes: appState.paramDiffs.length };
  } finally {
    appState.selectedProfile = snap.profile; appState.paramDiffs = snap.diffs; appState.materialAdvisories = snap.adv;
    appState.optimizedPlates = snap.opt; appState.workPlates = snap.work; appState.scaleInfo = snap.si;
  }
}

function renderVariants() {
  if (!toolVariants.open) return;
  const mat = currentMaterialCode(appState.settings);
  const cal = slicerCalibration(estimateState(appState.settings, appState.originalPlates, 'balanced', mat));
  const vars = VARIANT_ORDER.map(evaluateVariant);
  const hasEst = vars[0].est.any;
  const minT = Math.min(...vars.map(v => v.est.total.seconds));
  const minG = Math.min(...vars.map(v => v.est.total.grams));
  vars.forEach(v => { v.rating = ratingsOf(v.cfg); });
  const maxSurf = Math.max(...vars.map(v => v.rating.surface)), maxStr = Math.max(...vars.map(v => v.rating.strength));
  const tTie = vars.every(v => v.est.total.seconds === minT);
  const gTie = vars.every(v => v.est.total.grams === minG);
  const price = appState.costPrefs.pricePerKg;
  variantsBody.innerHTML = `<div class="tbl-scroll"><table class="tbl">
    <thead><tr><th>Ziel</th><th>Wände / Infill / Schicht</th>${hasEst ? '<th>Zeit</th><th>Filament</th><th>Kosten</th>' : ''}<th>Oberfläche</th><th>Festigkeit</th><th></th></tr></thead><tbody>
    ${vars.map(v => {
      const c = v.cfg;
      const feat = `${toNum(getVal(c, 'wall_loops'), 2)} / ${toNum(getVal(c, 'sparse_infill_density'), 15)} % / ${asArray(getVal(c, 'layer_height'))[0] || '?'} mm`;
      const t = v.est.total.seconds * cal.t, g = v.est.total.grams * cal.g;
      const sel = v.profile === appState.selectedProfile;
      return `<tr class="${sel ? 'sel' : ''}"><td><b>${esc(PURPOSES[v.profile].label)}</b></td><td>${esc(feat)}</td>
        ${hasEst ? `<td>${formatDuration(t)}${!tTie && v.est.total.seconds === minT ? '<span class="mini-tag">schnellste</span>' : ''}</td>
        <td>${fmtG(g)}${!gTie && v.est.total.grams === minG ? '<span class="mini-tag">sparsamste</span>' : ''}</td><td>${fmtEuro(g / 1000 * price)}</td>` : ''}
        <td>${ratingDots(v.rating.surface)} ${v.rating.surface.toFixed(1).replace('.', ',')}${v.rating.surface === maxSurf ? '<span class="mini-tag">beste</span>' : ''}</td>
        <td>${ratingDots(v.rating.strength)} ${v.rating.strength.toFixed(1).replace('.', ',')}${v.rating.strength === maxStr ? '<span class="mini-tag">stärkste</span>' : ''}</td>
        <td>${sel ? '✓ gewählt' : `<button class="btn btn-secondary btn-sm" data-act="pick-profile" data-profile="${v.profile}">Wählen</button>`}</td></tr>`;
    }).join('')}</tbody></table></div>
    <p class="tool-note">Gleiche Datei, gleiches Material – nur das Ziel wechselt. Zeit und Filament sind ${cal.real ? 'auf deine Slicer-Werte kalibriert' : 'Schätzwerte aus dem Bauteilvolumen'}; „Oberfläche“ und „Festigkeit“ (1–5) folgen aus Schichthöhe, Tempo, Wänden und Infill; die Prüfung (gefundene Probleme) steht im Schritt „Prüfung“.</p>`;
}

// --- Problem-Doktor ---
const doctorChips = document.getElementById('doctorChips');
const doctorHint = document.getElementById('doctorHint');
const doctorSummary = document.getElementById('doctorSummary');
doctorChips.innerHTML = SYMPTOMS.map(s => `<button class="chip" data-symptom="${s.id}">${esc(s.label)}</button>`).join('');
doctorChips.addEventListener('click', (e) => {
  const b = e.target.closest('.chip');
  if (!b) return;
  const id = b.dataset.symptom;
  const i = appState.symptoms.indexOf(id);
  if (i >= 0) appState.symptoms.splice(i, 1); else appState.symptoms.push(id);
  if (appState.fileName) recomputeAndRefresh(); else renderDoctor();
});
function renderDoctor() {
  doctorChips.querySelectorAll('.chip').forEach(c => c.classList.toggle('selected', appState.symptoms.includes(c.dataset.symptom)));
  const n = appState.symptoms.length;
  doctorSummary.textContent = n
    ? `${n} Symptom${n === 1 ? '' : 'e'} gewählt: ${appState.symptoms.map(id => SYMPTOMS.find(s => s.id === id).label).join(', ')}`
    : 'Was stört dich am Druck? Symptom wählen, Coach korrigiert';
  doctorHint.textContent = n
    ? 'Die Korrekturen stehen unter „Das würde ich ändern“, Ursache und Praxistipps (Trocknen, Platte reinigen …) direkt dort als Hinweis.'
    : 'Mehrfachauswahl möglich. Der Coach ändert nur Einstellungen, die zum Symptom und zu deinem Material passen.';
}

// --- Passung & Toleranz ---
function renderFitTool() {
  fitSeg.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.value === appState.fitMode));
  const mat = currentMaterialCode(appState.settings);
  const nozzle = toNum(asArray(getVal(buildEffectiveSettings(), 'nozzle_diameter'))[0], 0.4);
  const clr = fitClearance(appState.fitMode, mat, nozzle);
  const label = { none: '', snap: 'Steck-/Deckelpassung', thread: 'Gewinde', press: 'Presspassung' }[appState.fitMode];
  if (clr === null) {
    fitSummary.textContent = 'für Deckel, Steckverbindungen, Gewinde';
    fitHint.textContent = 'Wähle eine Passungsart: Der Coach gleicht dann Bohrungen, Elefantenfuß und Außenwand für maßhaltigen Druck aus und nennt dir das passende Spiel für deine Konstruktion.';
  } else {
    fitSummary.textContent = `${label} · Spiel ${clr.toFixed(2).replace('.', ',')} mm pro Seite`;
    fitHint.innerHTML = `<strong>${esc(label)}:</strong> Plane im CAD ca. <strong>${clr.toFixed(2).replace('.', ',')} mm Spiel pro Seite</strong> ein (${esc(mat.toUpperCase().replace('_', '-'))}, ${nozzle}-mm-Düse). Der Coach aktiviert präzise Außenwand, Bohrungs- und Elefantenfuß-Ausgleich – Details unter „Das würde ich ändern“.`;
  }
}

function renderTools() {
  renderCostTool();
  renderVariants();
  renderFitTool();
  renderDoctor();
}

costPrice.addEventListener('change', () => {
  const v = parseFloat(costPrice.value);
  if (v > 0) { appState.costPrefs.pricePerKg = v; savePrefs(); renderCostTool(); renderVariants(); }
});
costRemain.addEventListener('change', () => {
  appState.costPrefs.remainingG = Math.max(0, parseFloat(costRemain.value) || 0);
  savePrefs(); renderCostTool();
});
toolVariants.addEventListener('toggle', () => { if (appState.fileName) renderVariants(); });
fitSeg.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  appState.fitMode = b.dataset.value;
  recomputeAndRefresh();
});

// --- Footer & Release-Notes ---
(function initFooter() {
  const B = (typeof P2S_BUILD !== 'undefined') ? P2S_BUILD : { version: '?', date: '', notes: [] };
  document.getElementById('footVersion').textContent = 'v' + B.version;
  document.getElementById('footRelease').textContent = B.date ? 'Release ' + B.date : '';
  document.getElementById('footBuild').textContent =
    `Erstellt für Bambu Lab P2S (256×256×256 mm) · Bambu Studio .3mf · ${B.notes.length ? 'Zuletzt: ' + B.notes[0].title : ''}`;
  const modal = document.getElementById('releaseModal');
  const card = document.getElementById('releaseModalCard');
  document.getElementById('btnReleaseNotes').addEventListener('click', () => {
    card.innerHTML = `
      <div class="modal-head"><h3>Neuigkeiten &amp; Versionshistorie</h3>
        <button class="modal-close" id="closeReleaseBtn">Schließen ✕</button></div>
      ${B.notes.map(n => `<div class="rel-entry"><h4>v${esc(n.version)} – ${esc(n.title)}<small>${esc(n.date)}</small></h4>
        <ul>${n.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('')}`;
    modal.classList.remove('hidden');
    document.getElementById('closeReleaseBtn').addEventListener('click', () => modal.classList.add('hidden'));
  });
  modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') modal.classList.add('hidden'); });
})();
