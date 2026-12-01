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
  return out.concat(buildSlicerChecks(cfg));
}

function applyPurposeSuggestion() {
  const names = appState.originalPlates.flatMap(p => p.objects.map(o => o.name));
  const sug = suggestPurpose(appState.fileName, names, detectMaterialCategory(appState.settings).code);
  appState.purposeSuggestion = sug;
  appState.selectedProfile = sug.profile;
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
  renderFindings(annotated);
  renderRecos();
  renderScaleHint();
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
  profileCards.querySelectorAll('.purpose-card').forEach(card => {
    const prof = card.dataset.profile;
    card.classList.toggle('selected', prof === appState.selectedProfile);
    const old = card.querySelector('.tag');
    if (old) old.remove();
    if (sug && sug.reason && sug.profile === prof) {
      card.insertAdjacentHTML('afterbegin', '<span class="tag">Vorschlag</span>');
    }
  });
  purposeHint.innerHTML = sug && sug.reason
    ? `<strong>Vorschlag:</strong> ${esc(PURPOSES[sug.profile].label)} – ${esc(sug.reason)}. Du kannst jederzeit ein anderes Ziel wählen.`
    : '';

  materialPills.querySelectorAll('.chip').forEach(c => c.classList.toggle('selected', c.dataset.mat === appState.selectedMaterial));
  optMaterialExpert.value = appState.selectedMaterial;

  document.querySelectorAll('.seg').forEach(seg => {
    const val = document.getElementById(seg.dataset.target).value;
    seg.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.value === val));
  });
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

  const shown = appState.showAllFindings ? sorted : problems.slice(0, FINDINGS_PREVIEW);
  let html = problems.length === 0 && !appState.showAllFindings
    ? '<div class="empty-ok">✓ Keine Probleme gefunden – Layout und Einstellungen passen zum P2S.</div>'
    : shown.map(findingHtml).join('');
  const hidden = appState.showAllFindings ? 0 : (problems.length - Math.min(problems.length, FINDINGS_PREVIEW)) + rest.length;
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
      <div><div class="finding-title">${esc(adv.title)}</div><p class="finding-desc">${esc(adv.desc)}</p></div><span></span></div>`).join('');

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
  pct = Math.max(10, Math.min(500, Math.round(Number(pct) || 100)));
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
  else return;
  renderCoach();
});
document.querySelectorAll('.seg').forEach(seg => {
  seg.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const sel = document.getElementById(seg.dataset.target);
    sel.value = btn.dataset.value;
    sel.dispatchEvent(new Event('change'));
  });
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
