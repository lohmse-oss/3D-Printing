

// DOM Referenzen
const dropzone = document.getElementById('dropzone');
const fileInput = document.getElementById('fileInput');
const loadedFileBadge = document.getElementById('loadedFileBadge');
const errorBanner = document.getElementById('errorBanner');
const noticeBanner = document.getElementById('noticeBanner');
const busyOverlay = document.getElementById('busyOverlay');
const busyText = document.getElementById('busyText');
const busySub = document.getElementById('busySub');
const busyTime = document.getElementById('busyTime');
const emptyState = document.getElementById('emptyState');
const resultsEl = document.getElementById('results');
const guideSection = document.getElementById('guideSection');
const guideGrid = document.getElementById('guideGrid');
const guideSearchInput = document.getElementById('guideSearchInput');
const guideCatFilters = document.getElementById('guideCatFilters');
const guideCountBadge = document.getElementById('guideCountBadge');

const rawTableBody = document.getElementById('rawTableBody');
const searchInput = document.getElementById('searchInput');
const plateTabs = document.getElementById('plateTabs');
const buildPlateViewer = document.getElementById('buildPlateViewer');
const objectsTableBody = document.getElementById('objectsTableBody');
const objectCountBadge = document.getElementById('objectCountBadge');
const tooltip = document.getElementById('tooltip');
const paramModal = document.getElementById('paramModal');
const paramModalCard = document.getElementById('paramModalCard');

const layoutViewToggle = document.getElementById('layoutViewToggle');
const profileCards = document.getElementById('profileCards');
const materialPills = document.getElementById('materialPills');
const detectedMatTag = document.getElementById('detectedMatTag');

const optMaterialExpert = document.getElementById('optMaterialExpert');
const optNozzleEl = document.getElementById('optNozzle');
const optLoadFocusEl = document.getElementById('optLoadFocus');
const optSupportModeEl = document.getElementById('optSupportMode');
const optAdhesionModeEl = document.getElementById('optAdhesionMode');
const optPlateTypeEl = document.getElementById('optPlateType');
const layoutStrategyEl = document.getElementById('layoutStrategy');
const partGapInput = document.getElementById('partGapInput');
const optAllowRotate = document.getElementById('optAllowRotate');
const optAvoidAuxFan = document.getElementById('optAvoidAuxFan');
const liveMetricsBar = document.getElementById('liveMetricsBar');

const btnDownload3mf = document.getElementById('btnDownload3mf');
const btnDownloadJson = document.getElementById('btnDownloadJson');

const esc = escapeHtml;

let appState = {
  scalePercent: 100,
  fitMode: 'none',
  symptoms: [],
  costPrefs: { pricePerKg: 20, remainingG: 0 },
  workPlates: [],
  scaleInfo: null,
  view: 'coach',          // 'coach' | 'guide'
  purposeSuggestion: null,
  findings: { before: [], after: [] },
  showAllFindings: false,
  showAllRecos: false,
  layoutView: 'original', // 'original' | 'optimized'
  selectedProfile: 'balanced', // eines der 9 Ziele (PURPOSES): Optik × Festigkeit
  precise: false,              // Schalter „Passgenau“
  selectedMaterial: 'auto',
  guideCategory: 'all',
  fileName: '',
  is3mf: false,
  rawZip: null,
  rootModelXml: '',
  modelSettingsXml: '',
  settings: {},
  originalPlates: [],
  optimizedPlates: [],
  paramDiffs: [],
  materialAdvisories: [],
  activePlateIdx: 0,
  sliceInfo: {}
};


// --- Lade-/Arbeitsanzeige und Hinweise ---
// Lange Schritte (Entpacken, Mesh-Auswertung, Export) zeigen Text + laufende Sekunden: man sieht, dass die App arbeitet.
let busyTimer = null, busyStart = 0;
function nextPaint() { return new Promise(r => requestAnimationFrame(() => setTimeout(r, 20))); }
async function busy(text, sub) {
  busyText.textContent = text;
  busySub.textContent = sub || '';
  if (busyOverlay.classList.contains('hidden')) {
    busyStart = Date.now();
    busyTime.textContent = '0 s';
    busyOverlay.classList.remove('hidden');
    busyTimer = setInterval(() => { busyTime.textContent = Math.round((Date.now() - busyStart) / 1000) + ' s'; }, 500);
  }
  await nextPaint();
}
function busyDone() {
  clearInterval(busyTimer);
  busyOverlay.classList.add('hidden');
}
let noticeTimer = null;
function showNotice(text, kind) {
  noticeBanner.textContent = text;
  noticeBanner.className = 'notice-banner ' + (kind || 'ok');
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => noticeBanner.classList.add('hidden'), kind === 'err' ? 15000 : 9000);
}
// Ergebnis des nativen Speicherns (Android-App ruft das auf)
window.__p2sSaveResult = function (ok, message) { showNotice(message, ok ? 'ok' : 'err'); };

// --- GLOBAL DELEGATED HOVER TOOLTIP & CLICK MODAL FOR [data-kb] ---
function resolveKbEntry(kbKey) {
  if (!kbKey) return null;
  if (PARAM_KB[kbKey]) return PARAM_KB[kbKey];
  // Material-Pills auf filament_type mappen
  if (kbKey.startsWith('mat_')) return PARAM_KB.filament_type;
  // Verwandte Keys mappen
  const aliasMap = {
    outer_wall_line_width: 'nozzle_diameter',
    inner_wall_line_width: 'nozzle_diameter',
    line_width: 'nozzle_diameter',
    sparse_infill_speed: 'inner_wall_speed',
    top_surface_speed: 'outer_wall_speed',
    detect_overhang_wall: 'bridge_speed',
    support_interface_spacing: 'support_interface_top_layers',
    support_interface_bottom_layers: 'support_interface_top_layers',
    support_style: 'support_type',
    support_threshold_angle: 'support_type',
    top_shell_thickness: 'top_shell_layers',
    bottom_shell_thickness: 'bottom_shell_layers',
    filament_max_volumetric_speed: 'max_volumetric_speed',
    max_volumetric_speed: 'max_volumetric_speed',
    flow_ratio: 'flow_ratio',
    filament_flow_ratio: 'flow_ratio',
    retract_length: 'retract_length',
    retraction_length: 'retract_length',
    retract_speed: 'retract_length',
    wipe: 'retract_length',
    nozzle_temperature: 'nozzle_temperature',
    nozzle_temperature_initial_layer: 'nozzle_temperature',
    bed_temperature: 'bed_temperature',
    bed_temperature_initial_layer: 'bed_temperature',
    textured_plate_temp: 'bed_temperature', textured_plate_temp_initial_layer: 'bed_temperature',
    hot_plate_temp: 'bed_temperature', hot_plate_temp_initial_layer: 'bed_temperature',
    eng_plate_temp: 'bed_temperature', eng_plate_temp_initial_layer: 'bed_temperature',
    cool_plate_temp: 'bed_temperature', cool_plate_temp_initial_layer: 'bed_temperature',
    supertack_plate_temp: 'bed_temperature', supertack_plate_temp_initial_layer: 'bed_temperature',
    reduce_crossing_wall: 'avoid_crossing_wall',
    chamber_temperature: 'chamber_enclosure',
    scarf_joint_speed: 'scarf_seam',
    scarf_seam: 'scarf_seam',
    initial_layer_print_speed: 'initial_layer_speed',
    first_layer_speed: 'initial_layer_speed',
    infill_speed: 'inner_wall_speed',
    travel_speed: 'outer_wall_speed',
    raft_layers: 'brim_type'
  };
  if (aliasMap[kbKey]) return PARAM_KB[aliasMap[kbKey]];
  // Fuzzy-Fallback: laengsten passenden KB-Key per Teilstring finden (ab 4 Zeichen)
  const norm = String(kbKey).toLowerCase();
  if (norm.length >= 4) {
    let best = null, bestLen = 0;
    for (const k of Object.keys(PARAM_KB)) {
      if (k.startsWith('ui_')) continue;
      if (norm.includes(k) || (norm.length >= 6 && k.includes(norm))) {
        if (k.length > bestLen) { best = k; bestLen = k.length; }
      }
    }
    if (best) return PARAM_KB[best];
  }
  return null;
}

document.addEventListener('mouseover', (e) => {
  const target = e.target.closest('[data-kb]');
  if (!target) return;
  const entry = resolveKbEntry(target.dataset.kb);
  if (!entry) return;

  tooltip.innerHTML = `
    <div style="font-weight:750;font-size:0.84rem;color:#fff;margin-bottom:0.2rem;">${esc(entry.title)}</div>
    <div class="tt-row"><span class="tt-tag-what">Was:</span> ${esc(entry.what)}</div>
    <div class="tt-row"><span class="tt-tag-effect">Wirkung:</span> ${esc(entry.effect)}</div>
    <div class="tt-row"><span class="tt-tag-pitfall">Fehler:</span> ${esc(entry.pitfalls)}</div>
    <div class="tt-row"><span class="tt-tag-good">Gut:</span> ${esc(entry.bestPractice)}</div>
    <div style="margin-top:0.35rem;font-size:0.71rem;color:#93a0b8;">Klicken für Vollansicht im Guide</div>
  `;
  tooltip.classList.remove('hidden');
  positionTooltip(e);
});

document.addEventListener('mousemove', (e) => {
  if (!tooltip.classList.contains('hidden') && e.target.closest('[data-kb]')) {
    positionTooltip(e);
  }
});

document.addEventListener('mouseout', (e) => {
  if (e.target.closest('[data-kb]')) {
    tooltip.classList.add('hidden');
  }
});

document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-kb]');
  if (!target) return;
  // Bei Profil-Karten & Material-Pills nur bei Klick direkt auf das i-Icon Modal öffnen, damit normale Auswahl weiter funktioniert
  if ((target.classList.contains('profile-card') || target.classList.contains('mat-pill')) && !e.target.classList.contains('info-tip')) {
    return;
  }
  const entry = resolveKbEntry(target.dataset.kb);
  if (entry) {
    e.preventDefault();
    e.stopPropagation();
    tooltip.classList.add('hidden');
    openParamModal(entry);
  }
});

function positionTooltip(e) {
  const pad = 14;
  const rect = tooltip.getBoundingClientRect();
  let left = e.clientX + pad;
  let top = e.clientY + pad;
  if (left + rect.width > window.innerWidth - 10) {
    left = Math.max(10, e.clientX - rect.width - pad);
  }
  if (top + rect.height > window.innerHeight - 10) {
    top = Math.max(10, e.clientY - rect.height - pad);
  }
  tooltip.style.left = left + 'px';
  tooltip.style.top = top + 'px';
}

function openParamModal(entry) {
  let currentFileBanner = '';
  if (appState.fileName && !entry.key.startsWith('ui_')) {
    const origVal = appState.settings[entry.key];
    const effVal = buildEffectiveSettings()[entry.key];
    const fmt = (v) => v === undefined ? '(Standard)' : (Array.isArray(v) ? v.join(', ') : String(v));
    currentFileBanner = `
      <div style="background:var(--surface-2);border:1px solid var(--border);border-radius:8px;padding:0.6rem 0.85rem;margin-bottom:0.9rem;font-size:0.82rem;display:flex;flex-wrap:wrap;gap:1rem;justify-content:space-between;">
        <span><strong>In deiner Datei (${esc(appState.fileName)}):</strong> <span class="val-old">${esc(fmt(origVal))}</span></span>
        <span><strong>Optimierter Zielwert:</strong> <span class="val-new">${esc(fmt(effVal))}</span></span>
      </div>
    `;
  }

  paramModalCard.innerHTML = `
    <div class="modal-head">
      <div>
        <span class="badge" style="margin-bottom:0.35rem;display:inline-block;">${esc(entry.catLabel)}</span>
        <h3 style="margin:0;font-size:1.18rem;">${esc(entry.title)}</h3>
        <span class="guide-card-key">${esc(entry.key)}</span>
      </div>
      <button class="modal-close" id="closeModalBtn">Schließen ✕</button>
    </div>
    ${currentFileBanner}
    <div class="guide-quad">
      <div class="quad-box what">
        <span class="quad-label">1. Was macht der Parameter?</span>
        ${esc(entry.what)}
      </div>
      <div class="quad-box effect">
        <span class="quad-label">2. Wie wirkt er sich aus?</span>
        ${esc(entry.effect)}
      </div>
      <div class="quad-box pitfall">
        <span class="quad-label">3. Was kann man falsch machen?</span>
        ${esc(entry.pitfalls)}
      </div>
      <div class="quad-box good">
        <span class="quad-label">4. Was ist gut? (P2S-Empfehlung)</span>
        ${esc(entry.bestPractice)}
      </div>
    </div>
  `;
  paramModal.classList.remove('hidden');
  document.getElementById('closeModalBtn').addEventListener('click', () => paramModal.classList.add('hidden'));
}

paramModal.addEventListener('click', (e) => {
  if (e.target === paramModal) paramModal.classList.add('hidden');
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') paramModal.classList.add('hidden');
});

// --- EVENT LISTENERS ---
dropzone.addEventListener('click', () => fileInput.click());
dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
});
fileInput.addEventListener('change', (e) => {
  if (e.target.files.length) handleFile(e.target.files[0]);
});
searchInput.addEventListener('input', () => {
  renderRawTable(buildEffectiveSettings(), searchInput.value);
});

document.getElementById('btnOpenGuide').addEventListener('click', () => showView('guide'));
document.getElementById('btnFooterGuide').addEventListener('click', () => showView('guide'));
document.getElementById('btnCloseGuide').addEventListener('click', () => showView('coach'));

guideSearchInput.addEventListener('input', () => renderGuide());
guideCatFilters.querySelectorAll('.guide-cat-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    guideCatFilters.querySelectorAll('.guide-cat-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    appState.guideCategory = btn.dataset.cat;
    renderGuide();
  });
});

layoutViewToggle.querySelectorAll('button').forEach(btn => {
  btn.addEventListener('click', () => {
    appState.layoutView = btn.dataset.view;
    appState.activePlateIdx = 0;
    syncViewToggleUI();
    renderPlateTabs();
    renderActivePlate();
  });
});

// Ziel-Matrix: Spalten = Optik, Zeilen = Festigkeit (aus PURPOSES, eine Quelle fuer Labels)
profileCards.innerHTML = '<div class="gm-corner"><span>Festigkeit ↓</span><span>Optik →</span></div>'
  + GOAL_LOOKS.map(l => `<div class="gm-head gm-col" data-look="${l.id}"><b>${escapeHtml(l.label)}</b><span>${escapeHtml(l.hint)}</span></div>`).join('')
  + GOAL_STRENGTHS.map(st => `<div class="gm-head gm-row" data-strength="${st.id}"><b>${escapeHtml(st.label)}</b><span>${escapeHtml(st.hint)}</span></div>`
    + GOAL_LOOKS.map(l => {
      const id = profileFromAxes(l.id, st.id), pu = PURPOSES[id];
      return `<button class="purpose-card" data-profile="${id}" data-look="${l.id}" data-strength="${st.id}" title="Optik ${escapeHtml(l.label)} · Festigkeit ${escapeHtml(st.label)}"><b>${escapeHtml(pu.label)}</b><span>${escapeHtml(pu.desc)}</span><em class="cell-time"></em></button>`;
    }).join('')).join('');
profileCards.addEventListener('click', (e) => {
  const card = e.target.closest('.purpose-card');
  if (!card) return;
  appState.selectedProfile = card.dataset.profile;
  recomputeAndRefresh();
});
const preciseToggle = document.getElementById('preciseToggle');
preciseToggle.addEventListener('change', () => {
  appState.precise = preciseToggle.checked;
  recomputeAndRefresh();
});

materialPills.querySelectorAll('.chip').forEach(pill => {
  pill.addEventListener('click', () => {
    appState.selectedMaterial = pill.dataset.mat;
    recomputeAndRefresh();
  });
});
optMaterialExpert.addEventListener('change', () => {
  appState.selectedMaterial = optMaterialExpert.value;
  recomputeAndRefresh();
});

[
  optNozzleEl, optLoadFocusEl, optSupportModeEl, optAdhesionModeEl,
  optPlateTypeEl, layoutStrategyEl, partGapInput, optAllowRotate, optAvoidAuxFan
].forEach(el => {
  el.addEventListener('change', () => {
    if (layoutStrategyEl.value === 'sequential' && parseFloat(partGapInput.value) < 48) {
      partGapInput.value = 50;
    }
    recomputeAndRefresh();
  });
});


btnDownload3mf.addEventListener('click', () => exportOptimized3mf());
btnDownloadJson.addEventListener('click', () => exportOptimizedJson());
document.getElementById('btnReport').addEventListener('click', () => exportAuditReport());

function recomputeAndRefresh() {
  if (!appState.fileName) return;
  runOptimization();
  renderAll();
}

// Von der Android-App aufgerufen (Zurück-Taste): true = verarbeitet, false = App darf schließen
window.__p2sBack = function () {
  if (appState.view === 'guide') { showView('coach'); return true; }
  if (!paramModal.classList.contains('hidden')) { paramModal.classList.add('hidden'); return true; }
  const rm = document.getElementById('releaseModal');
  if (rm && !rm.classList.contains('hidden')) { rm.classList.add('hidden'); return true; }
  return false;
};

function showView(view) {
  appState.view = view;
  const guide = view === 'guide';
  guideSection.classList.toggle('hidden', !guide);
  dropzone.classList.toggle('hidden', guide);
  emptyState.classList.toggle('hidden', guide || !!appState.fileName);
  resultsEl.classList.toggle('hidden', guide || !appState.fileName);
  if (guide) renderGuide();
  window.scrollTo({ top: 0 });
}

function syncViewToggleUI() {
  layoutViewToggle.querySelectorAll('button').forEach(b => {
    b.classList.toggle('active', b.dataset.view === appState.layoutView);
  });
}

// --- GUIDE RENDERING ---
function renderGuide() {
  const q = guideSearchInput.value.trim().toLowerCase();
  const cat = appState.guideCategory;
  const items = Object.values(PARAM_KB).filter(entry => {
    if (cat !== 'all' && entry.category !== cat) return false;
    if (!q) return true;
    const hay = `${entry.key} ${entry.title} ${entry.catLabel} ${entry.what} ${entry.effect} ${entry.pitfalls} ${entry.bestPractice}`.toLowerCase();
    return hay.includes(q);
  });

  guideCountBadge.textContent = `${items.length} Einträge`;

  if (items.length === 0) {
    guideGrid.innerHTML = `<div class="panel" style="color:var(--muted);">Keine Parameter-Erklärungen für diesen Suchbegriff gefunden.</div>`;
    return;
  }

  guideGrid.innerHTML = items.map(entry => `
    <div class="guide-card">
      <div class="guide-card-head">
        <div>
          <h3 class="guide-card-title">${esc(entry.title)}</h3>
          <span class="guide-card-key">${esc(entry.key)}</span>
        </div>
        <span class="badge">${esc(entry.catLabel)}</span>
      </div>
      <div class="guide-quad">
        <div class="quad-box what">
          <span class="quad-label">1. Was macht er?</span>
          ${esc(entry.what)}
        </div>
        <div class="quad-box effect">
          <span class="quad-label">2. Wie wirkt er?</span>
          ${esc(entry.effect)}
        </div>
        <div class="quad-box pitfall">
          <span class="quad-label">3. Was kann man falsch machen?</span>
          ${esc(entry.pitfalls)}
        </div>
        <div class="quad-box good">
          <span class="quad-label">4. Was ist gut? (P2S)</span>
          ${esc(entry.bestPractice)}
        </div>
      </div>
    </div>
  `).join('');
}



// --- FILE LOADING ---
async function handleFile(file) {
  try {
    loadedFileBadge.classList.remove('hidden');
    loadedFileBadge.textContent = 'Lese Datei…';
    await busy('Datei wird gelesen…', `${file.name} · ${(file.size / 1048576).toFixed(1)} MB`);
    const lower = file.name.toLowerCase();
    const is3mf = lower.endsWith('.3mf');
    (appState.originalPlates || []).forEach(pl => { if (pl.thumbnailUrl) URL.revokeObjectURL(pl.thumbnailUrl); });

    if (!is3mf) {
      const text = await file.text();
      appState.fileName = file.name;
      appState.is3mf = false;
      appState.rawZip = null;
      appState.rawBytes = null;
      appState.settings = JSON.parse(text);
      appState.originalPlates = [{ id: 1, name: 'Platte 1', objects: [], thumbnailUrl: null }];
      appState.optimizedPlates = [];
      appState.activePlateIdx = 0;
      appState.sliceInfo = {};
    } else {
      const rawBytes = new Uint8Array(await file.arrayBuffer());
      await busy('Archiv wird entpackt…', 'Große Dateien brauchen auf dem Handy etwas Geduld');
      const zip = await JSZip.loadAsync(rawBytes);
      const cfgFile = zip.file('Metadata/project_settings.config');
      const settings = cfgFile ? JSON.parse(await cfgFile.async('string')) : {};
      const sliceInfo = await parseSliceInfo(zip);
      const modelSettingsFile = zip.file('Metadata/model_settings.config');
      const modelSettingsXml = modelSettingsFile ? await modelSettingsFile.async('string') : '';
      const modelMeta = parseModelSettingsXml(modelSettingsXml);
      for (const k in modelDataCache) delete modelDataCache[k];
      const rootModelFile = zip.file('3D/3dmodel.model');
      let rootModelXml = '';   // nur der <build>-Abschnitt (klein) – die Datei selbst kann 80 MB gross sein
      if (rootModelFile) {
        const rootBytes = await rootModelFile.async('uint8array');
        const loc = locateBuild(rootBytes);
        rootModelXml = loc ? loc.xml : '';
        // dieselben Bytes gehen direkt in den Worker (kein zweites Entpacken, kein DOMParser)
        modelDataCache['3D/3dmodel.model'] = scanModelBytes(rootBytes);
      }

      await busy('Bauteile werden ausgewertet…', 'Geometrie, Volumen und Platzbedarf');
      const plates = await parse3mfPlates(zip, rootModelXml, modelMeta, sliceInfo, settings);

      appState.fileName = file.name;
      appState.is3mf = true;
      appState.rawZip = zip;
      appState.rawBytes = rawBytes;
      appState.rootModelXml = rootModelXml;   // <build>-Abschnitt
      appState.modelSettingsXml = modelSettingsXml;
      appState.settings = settings;
      appState.originalPlates = plates;
      appState.activePlateIdx = 0;
      appState.sliceInfo = sliceInfo;
    }

    const det = detectMaterialCategory(appState.settings);
    detectedMatTag.textContent = det.label;
    appState.selectedMaterial = 'auto';

    dropzone.classList.add('compact');
    loadedFileBadge.classList.remove('hidden');
    btnDownload3mf.disabled = !appState.is3mf;
    btnDownload3mf.style.opacity = appState.is3mf ? '1' : '0.45';
    appState.showAllFindings = false;
    appState.showAllRecos = false;

    errorBanner.classList.add('hidden');
    appState.scalePercent = 100;
    appState.fitMode = 'none';
    appState.symptoms = [];
    await busy('Optimierung wird berechnet…', 'Layout, Einstellungen und Prüfung');
    applyPurposeSuggestion();
    runOptimization();
    appState.layoutView = 'optimized';
    syncViewToggleUI();
    renderAll();
    loadedFileBadge.textContent = 'Neue Datei laden…';
    busyDone();
  } catch (err) {
    busyDone();
    console.error(err);
    loadedFileBadge.textContent = 'Neue Datei laden…';
    errorBanner.textContent = 'Die Datei konnte nicht gelesen werden (' + err.message + '). Bitte eine .3mf aus Bambu Studio oder eine project_settings.config als .json laden.';
    errorBanner.classList.remove('hidden');
  }
}

// --- 3MF PARSING ---
async function parseSliceInfo(zip) {
  const f = zip.file('Metadata/slice_info.config');
  if (!f) return {};
  const xmlStr = await f.async('string');
  const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
  const platesMap = {};
  doc.querySelectorAll('plate').forEach((pEl) => {
    const meta = {};
    pEl.querySelectorAll(':scope > metadata').forEach(m => {
      meta[m.getAttribute('key')] = m.getAttribute('value');
    });
    const idx = parseInt(meta.index || '1', 10);
    platesMap[idx] = {
      predictionSec: parseInt(meta.prediction || '0', 10),
      weightG: parseFloat(meta.weight || '0')
    };
  });
  return platesMap;
}

function parseModelSettingsXml(xmlStr) {
  const objectNames = {};
  const plates = [];
  if (!xmlStr) return { objectNames, plates };

  const doc = new DOMParser().parseFromString(xmlStr, 'application/xml');
  doc.querySelectorAll('config > object').forEach(objEl => {
    const id = objEl.getAttribute('id');
    let name = `Objekt #${id}`;
    objEl.querySelectorAll(':scope > metadata').forEach(m => {
      if (m.getAttribute('key') === 'name' && m.getAttribute('value')) {
        name = m.getAttribute('value');
      }
    });
    objectNames[id] = name;
  });

  doc.querySelectorAll('config > plate').forEach(plateEl => {
    const meta = {};
    plateEl.querySelectorAll(':scope > metadata').forEach(m => {
      meta[m.getAttribute('key')] = m.getAttribute('value');
    });
    const instances = [];
    plateEl.querySelectorAll('model_instance').forEach(instEl => {
      const im = {};
      instEl.querySelectorAll('metadata').forEach(m => {
        im[m.getAttribute('key')] = m.getAttribute('value');
      });
      if (im.object_id) {
        instances.push({
          objectId: im.object_id,
          instanceId: parseInt(im.instance_id || '0', 10),
          identifyId: im.identify_id || ''
        });
      }
    });
    plates.push({
      id: parseInt(meta.plater_id || String(plates.length + 1), 10),
      name: meta.plater_name || `Platte ${meta.plater_id || plates.length + 1}`,
      thumbnailFile: meta.thumbnail_file || `Metadata/plate_${meta.plater_id || plates.length + 1}.png`,
      instances
    });
  });

  return { objectNames, plates };
}


// --- MESH-SCAN (Web Worker, in die Single-HTML eingebettet) ---
// scanMeshXml() (p2s-mesh.js) wird per toString() in einen Blob-Worker kopiert: kein DOMParser,
// kein Main-Thread-Freeze bei grossen Meshes. Fallback: direkter Aufruf im Main-Thread.
let meshWorker = null;
let meshWorkerSeq = 0;
const meshWorkerPending = new Map();
const modelDataCache = {};

function getMeshWorker() {
  if (meshWorker !== null) return meshWorker || null;
  try {
    const src = scanMeshXml.toString() +
      ';self.onmessage=function(e){var d=e.data;try{var r=scanMeshXml(d.bytes,d.maxPts);' +
      'var t=[];for(var k in r.objects)t.push(r.objects[k].pts.buffer);' +
      'self.postMessage({id:d.id,result:r},t);}catch(err){self.postMessage({id:d.id,error:String(err&&err.message||err)});}};';
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    meshWorker = new Worker(url);
    URL.revokeObjectURL(url);
    meshWorker.onmessage = (e) => {
      const p = meshWorkerPending.get(e.data.id);
      if (!p) return;
      meshWorkerPending.delete(e.data.id);
      if (e.data.error) p.reject(new Error(e.data.error)); else p.resolve(e.data.result);
    };
    meshWorker.onerror = () => {
      meshWorkerPending.forEach(p => p.reject(new Error('Worker-Fehler')));
      meshWorkerPending.clear();
      meshWorker = false;
    };
  } catch (_) {
    meshWorker = false;
  }
  return meshWorker || null;
}

function scanModelBytes(bytes) {
  const w = getMeshWorker();
  if (!w) return Promise.resolve(scanMeshXml(bytes, 15000));
  return new Promise((resolve, reject) => {
    const id = ++meshWorkerSeq;
    meshWorkerPending.set(id, { resolve, reject });
    w.postMessage({ id, bytes, maxPts: 15000 }, [bytes.buffer]);
  }).catch(() => scanMeshXml(bytes, 15000));
}

function loadModelData(zip, path) {
  const cleanPath = path.replace(/^\/+/, '');
  if (!modelDataCache[cleanPath]) {
    modelDataCache[cleanPath] = (async () => {
      const f = zip.file(cleanPath);
      if (!f) return null;
      const bytes = await f.async('uint8array');
      return scanModelBytes(bytes);
    })();
  }
  return modelDataCache[cleanPath];
}

async function extractObjectVertices(zip, data, objectId, currentPath, depth = 0) {
  if (!data || depth > 8) return [];
  const obj = data.objects[String(objectId)];
  if (!obj) return [];

  const pts = [];
  for (let i = 0; i + 2 < obj.pts.length; i += 3) pts.push([obj.pts[i], obj.pts[i + 1], obj.pts[i + 2]]);

  for (const comp of obj.comps) {
    const extPath = comp.path || currentPath;
    const compMatrix = parseMatrix(comp.transform);
    const subData = await loadModelData(zip, extPath);
    const subPts = await extractObjectVertices(zip, subData, comp.objectid, extPath, depth + 1);
    for (const p of subPts) pts.push(applyTransform(p, compMatrix));
  }
  return pts;
}

async function objectMeshStats(zip, data, objectId, currentPath, depth = 0) {
  if (!data || depth > 8) return { vol: 0, area: 0, open: 0, nm: 0, tris: 0, normals: [] };
  const obj = data.objects[String(objectId)];
  if (!obj) return { vol: 0, area: 0, open: 0, nm: 0, tris: 0, normals: [] };
  let vol = obj.volume || 0, area = obj.area || 0;
  let open = obj.meshCheck ? obj.meshCheck.openEdges : 0, nm = obj.meshCheck ? obj.meshCheck.nonManifoldEdges : 0;
  let tris = obj.meshCheck ? obj.meshCheck.triangles : 0;
  let normals = obj.normals ? Array.from(obj.normals) : [];
  for (const comp of obj.comps) {
    const extPath = comp.path || currentPath;
    const cm = parseMatrix(comp.transform);
    const det = Math.abs(transformDet(cm));
    const sub = await objectMeshStats(zip, await loadModelData(zip, extPath), comp.objectid, extPath, depth + 1);
    vol += sub.vol * det;
    area += sub.area * Math.pow(det, 2 / 3);
    open += sub.open; nm += sub.nm; tris += sub.tris;
    normals = normals.concat(transformNormals(sub.normals, cm));
  }
  return { vol, area, open, nm, tris, normals };
}

async function parse3mfPlates(zip, rootModelXml, modelMeta, sliceInfo, settings) {
  if (!rootModelXml) return [{ id: 1, name: 'Platte 1', objects: [], thumbnailUrl: null }];

  const rootData = await loadModelData(zip, '3D/3dmodel.model');

  const buildItems = parseBuildItems(rootModelXml);
  const itemsByObjectId = {};
  buildItems.forEach((item, globalIdx) => {
    const oid = item.objectid;
    if (!itemsByObjectId[oid]) itemsByObjectId[oid] = [];
    itemsByObjectId[oid].push({
      globalIdx,
      objectId: oid,
      transform: parseMatrix(item.transform),
      printable: item.printable !== '0'
    });
  });

  let plateDefs = modelMeta.plates;
  if (!plateDefs || plateDefs.length === 0) {
    const allInstances = [];
    Object.entries(itemsByObjectId).forEach(([oid, arr]) => {
      arr.forEach((_, idx) => allInstances.push({ objectId: oid, instanceId: idx, identifyId: '' }));
    });
    plateDefs = [{
      id: 1,
      name: 'Platte 1',
      thumbnailFile: 'Metadata/plate_1.png',
      instances: allInstances
    }];
  }

  const baseVertsCache = {};
  const meshStatsCache = {};
  const resolvedPlates = [];

  for (const pDef of plateDefs) {
    let thumbnailUrl = null;
    const thumbFile = zip.file(pDef.thumbnailFile.replace(/^\/+/, ''));
    if (thumbFile) {
      const blob = await thumbFile.async('blob');
      thumbnailUrl = URL.createObjectURL(blob);
    }

    let plateJson = null;
    const pjFile = zip.file(`Metadata/plate_${pDef.id}.json`);
    if (pjFile) {
      try { plateJson = JSON.parse(await pjFile.async('string')); } catch (_) {}
    }

    const objects = [];
    for (const inst of pDef.instances) {
      loadedFileBadge.textContent = `Analysiere… Platte ${pDef.id}, Objekt ${objects.length + 1}/${pDef.instances.length}`;
      busyText.textContent = `Bauteil ${objects.length + 1} von ${pDef.instances.length} wird ausgewertet…`;
      await new Promise(r => setTimeout(r, 0));
      const arr = itemsByObjectId[inst.objectId] || [];
      const buildItem = arr[inst.instanceId] || arr[0];
      if (!buildItem || !buildItem.printable) continue;

      if (!baseVertsCache[inst.objectId]) {
        baseVertsCache[inst.objectId] = await extractObjectVertices(
          zip, rootData, inst.objectId, '3D/3dmodel.model'
        );
      }

      const rawVerts = baseVertsCache[inst.objectId];
      if (!rawVerts || rawVerts.length === 0) continue;

      let minX = Infinity, maxX = -Infinity;
      let minY = Infinity, maxY = -Infinity;
      let minZ = Infinity, maxZ = -Infinity;
      const worldVerts = new Array(rawVerts.length);

      for (let i = 0; i < rawVerts.length; i++) {
        const w = applyTransform(rawVerts[i], buildItem.transform);
        worldVerts[i] = w;
        if (w[0] < minX) minX = w[0];
        if (w[0] > maxX) maxX = w[0];
        if (w[1] < minY) minY = w[1];
        if (w[1] > maxY) maxY = w[1];
        if (w[2] < minZ) minZ = w[2];
        if (w[2] > maxZ) maxZ = w[2];
      }

      let footMinX = Infinity, footMaxX = -Infinity;
      let footMinY = Infinity, footMaxY = -Infinity;
      const zThresh = minZ + 0.4;
      const xyPoints = [];

      for (let i = 0; i < worldVerts.length; i++) {
        const w = worldVerts[i];
        xyPoints.push([w[0], w[1]]);
        if (w[2] <= zThresh) {
          if (w[0] < footMinX) footMinX = w[0];
          if (w[0] > footMaxX) footMaxX = w[0];
          if (w[1] < footMinY) footMinY = w[1];
          if (w[1] > footMaxY) footMaxY = w[1];
        }
      }

      if (!isFinite(footMinX)) {
        footMinX = minX; footMaxX = maxX;
        footMinY = minY; footMaxY = maxY;
      }

      const hull = computeConvexHull(xyPoints);
      if (!meshStatsCache[inst.objectId]) {
        meshStatsCache[inst.objectId] = await objectMeshStats(zip, rootData, inst.objectId, '3D/3dmodel.model');
      }
      const detB = Math.abs(transformDet(buildItem.transform));
      const meshStats = meshStatsCache[inst.objectId];
      const baseName = modelMeta.objectNames[inst.objectId] || `Objekt #${inst.objectId}`;
      const displayName = arr.length > 1 ? `${baseName} (${inst.instanceId + 1})` : baseName;

      objects.push({
        objectId: inst.objectId,
        instanceId: inst.instanceId,
        identifyId: inst.identifyId || '',
        globalBuildIdx: buildItem.globalIdx,
        origTransform: [...buildItem.transform],
        newTransform: [...buildItem.transform],
        rotated90: false,
        name: displayName,
        bounds: { minX, maxX, minY, maxY, minZ, maxZ },
        origWorldBounds: { minX, maxX, minY, maxY, minZ, maxZ },
        size: { x: maxX - minX, y: maxY - minY, z: maxZ - minZ },
        footprint: {
          minX: footMinX, maxX: footMaxX,
          minY: footMinY, maxY: footMaxY,
          x: Math.max(0.5, footMaxX - footMinX),
          y: Math.max(0.5, footMaxY - footMinY)
        },
        hull,
        meshOpenEdges: meshStats.open,
        meshNonManifoldEdges: meshStats.nm,
        meshTriangles: meshStats.tris,
        volumeMm3: meshStats.vol * detB,
        areaMm2: meshStats.area * Math.pow(detB, 2 / 3),
        flank: flankStats(meshStats.normals, buildItem.transform),
        issues: [],
        severity: 'ok'
      });
    }

    if (objects.length > 0) {
      let shiftX = 0;
      let shiftY = 0;
      if (plateJson && Array.isArray(plateJson.bbox_objects) && plateJson.bbox_objects.length > 0) {
        const pjMinX = arrMin(plateJson.bbox_objects, b => b.bbox[0]);
        const pjMinY = arrMin(plateJson.bbox_objects, b => b.bbox[1]);
        const meshMinX = arrMin(objects, o => o.bounds.minX);
        const meshMinY = arrMin(objects, o => o.bounds.minY);
        if (Math.abs(meshMinX - pjMinX) > 20) shiftX = meshMinX - pjMinX;
        if (Math.abs(meshMinY - pjMinY) > 20) shiftY = meshMinY - pjMinY;
      } else if (pDef.id > 1) {
        const meshMinX = arrMin(objects, o => o.bounds.minX);
        if (meshMinX > P2S_BED_X) {
          shiftX = Math.floor(meshMinX / P2S_BED_X) * BAMBU_PLATE_STRIDE_X;
        }
      }
      if (shiftX !== 0 || shiftY !== 0) {
        objects.forEach(o => {
          o.bounds.minX -= shiftX; o.bounds.maxX -= shiftX;
          o.bounds.minY -= shiftY; o.bounds.maxY -= shiftY;
          o.footprint.minX -= shiftX; o.footprint.maxX -= shiftX;
          o.footprint.minY -= shiftY; o.footprint.maxY -= shiftY;
          o.hull = o.hull.map(pt => [pt[0] - shiftX, pt[1] - shiftY]);
        });
      }
    }

    evaluatePlateLayout(objects, settings);

    resolvedPlates.push({
      id: pDef.id,
      name: pDef.name,
      thumbnailUrl,
      objects,
      slice: sliceInfo[pDef.id] || null
    });
  }

  return resolvedPlates;
}



// --- MULTI-CRITERIA OPTIMIZER ---
function runOptimization(dry, opts) {
  const orig = appState.settings;
  const sf = Math.max(0.1, Math.min(5, (appState.scalePercent || 100) / 100));
  const scaled = Math.abs(sf - 1) >= 0.005;
  const workPlates = scaled
    ? appState.originalPlates.map(p => Object.assign({}, p, { objects: p.objects.map(o => scaledObjectCopy(o, sf)) }))
    : appState.originalPlates;
  appState.workPlates = workPlates;
  appState.scaleInfo = null;
  const { profile, precise: legacyPrecise } = normalizeProfile(appState.selectedProfile);
  const { look: lookAx, strength: strengthAx } = goalAxes(profile);
  const precise = !!appState.precise || legacyPrecise;
  const matChoice = appState.selectedMaterial === 'auto'
    ? detectMaterialCategory(orig).code
    : appState.selectedMaterial;

  const nozzleChoice = optNozzleEl.value;
  const loadFocus = optLoadFocusEl.value;
  const supportMode = optSupportModeEl.value;
  const adhesionMode = optAdhesionModeEl.value;
  const plateChoice = optPlateTypeEl.value;
  const strategy = layoutStrategyEl.value;
  const gap = Math.max(1, parseFloat(partGapInput.value) || 5);
  const allowRot = optAllowRotate.checked;
  const avoidAux = optAvoidAuxFan.checked;

  const plan = {};
  const advisories = [];

  const getScalarOrig = (key, fallback) => {
    const v = orig[key];
    if (Array.isArray(v)) return v[0] !== undefined ? v[0] : fallback;
    return v !== undefined ? v : fallback;
  };

  const formatLikeOrig = (key, scalarVal) => {
    const origVal = orig[key];
    const strVal = String(scalarVal);
    if (Array.isArray(origVal)) {
      const len = Math.max(1, origVal.length);
      return new Array(len).fill(strVal);
    }
    return strVal;
  };

  // Bambu Studio kennt "bed_temperature" und "avoid_crossing_wall" nicht – Regeln schreiben in die echten Schluessel
  const bedTypeEff = plateChoice !== 'auto' ? plateChoice : null;
  const KEY_ALIAS = {
    bed_temperature: bedTempKey(orig, bedTypeEff, false),
    bed_temperature_initial_layer: bedTempKey(orig, bedTypeEff, true),
    avoid_crossing_wall: 'reduce_crossing_wall'
  };
  const realKey = (k) => KEY_ALIAS[k] || k;
  // Obergrenzen aus Material-, Sicherheits- und Physik-Regeln: ein Ziel darf sie beim Anheben nie ueberschreiten
  const caps = {};

  const applyRule = (key0, targetVal, reason, mode = 'set') => {
    const key = realKey(key0);
    const curNum = toNum(plan[key] ? plan[key].scalar : getScalarOrig(key, targetVal), NaN);
    const tgtNum = toNum(targetVal, NaN);
    if (mode === 'max' && !isNaN(tgtNum)) caps[key] = Math.min(caps[key] === undefined ? Infinity : caps[key], tgtNum);

    let finalVal = targetVal;
    if (mode === 'min' && !isNaN(curNum) && !isNaN(tgtNum)) {
      if (curNum >= tgtNum) return;
      finalVal = typeof targetVal === 'string' && targetVal.endsWith('%') ? `${tgtNum}%` : String(tgtNum);
    } else if (mode === 'max' && !isNaN(curNum) && !isNaN(tgtNum)) {
      if (curNum <= tgtNum) return;
      finalVal = typeof targetVal === 'string' && targetVal.endsWith('%') ? `${tgtNum}%` : String(tgtNum);
    }

    if (!plan[key]) {
      plan[key] = { scalar: finalVal, reasons: [reason] };
    } else {
      plan[key].scalar = finalVal;
      if (!plan[key].reasons.includes(reason)) {
        plan[key].reasons.push(reason);
      }
    }
  };

  // 1. Einsatzziel = zwei Achsen: Optik (Schichthöhe, Außenwand, Naht, Bügeln) × Festigkeit (Wände, Infill, Schalen, Temperatur)
  const goalName = (PURPOSES[profile] || PURPOSES.balanced).label;
  // Optik
  if (lookAx === 'rough') {
    applyRule('layer_height', '0.28', `${goalName}: dicke Schichten (0,28 mm) – rund 25 % weniger Schichten als 0,20 mm, sichtbare Treppenstufen sind egal.`, 'min');
    if (String(getScalarOrig('ironing_type', 'no ironing')) !== 'no ironing') {
      applyRule('ironing_type', 'no ironing', `${goalName}: Bügeln kostet viel Zeit und bringt hier nichts.`);
    }
    if (strengthAx !== 'strong' && getScalarOrig('infill_combination', undefined) !== undefined) {
      applyRule('infill_combination', '1', `${goalName}: Infill nur jede zweite Schicht (doppelt hoch) – spart Zeit, Wände und Oberflächen bleiben gleich.`);
    }
  } else if (lookAx === 'normal') {
    applyRule('layer_height', '0.2', `${goalName}: Standard-Schichthöhe 0,20 mm – guter Kompromiss aus Optik und Zeit.`, 'max');
    if (String(getScalarOrig('seam_position', 'aligned')) === 'random') {
      applyRule('seam_position', 'aligned', 'Bündelt die Z-Naht sauber entlang einer Kante.');
    }
  } else {
    applyRule('layer_height', '0.16', `${goalName}: feinere Schichten (0,16 mm) machen Treppenstufen an Rundungen kaum sichtbar.`, 'max');
    applyRule('outer_wall_speed', '90', `${goalName}: ruhige Außenwand (≤ 90 mm/s) gegen Ringing und feine Wellen (VFA).`, 'max');
    applyRule('outer_wall_acceleration', '3000', `${goalName}: sanfte Außenwand-Beschleunigung – weniger Nachschwingen an Kanten.`, 'max');
    applyRule('top_surface_speed', '100', `${goalName}: gleichmäßiger Glanz auf Deckflächen.`, 'max');
    // Deck-/Bodenmuster: runde Teile mit flacher Flaeche bekommen ein Spiralmuster, alles andere Monoton (keine Streifen)
    const objsNow = workPlates.flatMap(p => p.objects);
    if (radialSurfaceFit(objsNow, 'top')) {
      applyRule('top_surface_pattern', 'archimedeanchords', `${goalName}: runde Deckfläche – das Spiralmuster (Archimedes) folgt der Rundung, ohne Richtungsstreifen und mit gleichmäßigem Glanz.`);
    } else {
      applyRule('top_surface_pattern', 'monotonicline', 'Einheitliche Extrusionsrichtung ohne Streifenbildung.');
    }
    const bedNow = plateChoice !== 'auto' ? plateChoice : String(getScalarOrig('curr_bed_type', ''));
    if (!/textured/i.test(bedNow) && getScalarOrig('bottom_surface_pattern', undefined) !== undefined && radialSurfaceFit(objsNow, 'bottom')) {
      applyRule('bottom_surface_pattern', 'archimedeanchords', `${goalName}: runde Unterseite auf glatter Platte – die Unterseite glänzt und zeigt das Spiralmuster statt Linien.`);
    }
    applyRule('ironing_type', 'top', 'Glättet die oberste Deckfläche mit heißer Düse.');
    applyRule('seam_position', 'aligned', 'Versteckt die Z-Naht an einer Bauteilkante.');
    if (String(getScalarOrig('seam_slope_type', '')) === 'none') {
      applyRule('seam_slope_type', 'external', 'Scarf-Naht: Anfang und Ende der Außenwand überlappen schräg – die Z-Naht ist kaum noch sichtbar.');
    }
  }
  // Festigkeit
  if (strengthAx === 'light') {
    applyRule('wall_loops', '2', `${goalName}: 2 Wände genügen für unbelastete Teile.`, 'max');
    applyRule('sparse_infill_density', '10%', `${goalName}: 10 % Infill spart Material und Zeit.`, 'max');
    if (chooseInfillPattern('light', getScalarOrig('sparse_infill_pattern', 'grid'), { precise }) === 'lightning') {
      applyRule('sparse_infill_pattern', 'lightning', `${goalName}: Blitz-Infill (Lightning) stützt nur die Oberseiten – rund zwei Drittel weniger Infill. Für unbelastete Teile ideal, trägt aber keine Last.`);
    } else {
      applyRule('sparse_infill_pattern', 'crosshatch', `${goalName} + Passgenau: Crosshatch statt Lightning – die Wände brauchen für Maßhaltigkeit Halt von innen.`);
    }
    applyRule('top_shell_layers', '4', `${goalName}: 4 Deckschichten schließen die Oberseite.`, 'max');
    applyRule('top_shell_thickness', '0.8', `${goalName}: Mindest-Deckschichtdicke 0,8 mm statt mehr Schichten.`, 'max');
    applyRule('bottom_shell_layers', '3', `${goalName}: 3 Bodenschichten.`, 'max');
  } else if (strengthAx === 'normal') {
    applyRule('wall_loops', '3', `${goalName}: 3 Wände – Wände bringen pro Gramm mehr Stabilität als Infill.`, 'min');
    applyRule('sparse_infill_density', '15%', `${goalName}: solide Basis-Fülldichte.`, 'min');
    const patN = chooseInfillPattern('normal', getScalarOrig('sparse_infill_pattern', 'grid'));
    if (patN !== String(getScalarOrig('sparse_infill_pattern', 'grid')).toLowerCase()) {
      applyRule('sparse_infill_pattern', patN, `${goalName}: Crosshatch statt kreuzendem Muster – die Düse rattert nicht über eigene Linien und bleibt zügiger als Gyroid.`);
    }
  } else {
    applyRule('wall_loops', '5', `${goalName}: 5 Wände – der wirksamste Hebel für Festigkeit (mehr als Infill).`, 'min');
    applyRule('sparse_infill_density', '25%', `${goalName}: 25 % Infill stützt die Wände; mehr bringt kaum zusätzliche Festigkeit.`, 'min');
    applyRule('sparse_infill_pattern', 'gyroid', `${goalName}: Gyroid ist in alle Richtungen gleich fest – kostet aber etwas Zeit (kurze, kurvige Wege).`);
    applyRule('top_shell_layers', '5', 'Verstärkte Deckschichten gegen Durchbiegen.', 'min');
    applyRule('bottom_shell_layers', '4', 'Verstärkte Bodenschichten.', 'min');
    applyRule('outer_wall_speed', '120', 'Etwas langsamer: längere Schmelzzeit verbessert die Schichthaftung.', 'max');
    applyRule('inner_wall_speed', '160', 'Stabile Verschmelzung der Innenwände.', 'max');
    advisories.push({
      level: 'info', badge: 'Festigkeit', title: 'Ausrichtung beachten: Teile brechen zwischen den Schichten',
      desc: 'Die Druckrichtung ist oft wichtiger als jede Einstellung. Bauteil in Bambu Studio so drehen, dass die Hauptlast entlang der Schichten wirkt – nicht so, dass sie die Schichten auseinanderzieht (z. B. Haken liegend statt stehend drucken).'
    });
  }
  // Passgenau (Schalter, mit jedem Ziel kombinierbar)
  if (precise) {
    applyRule('precise_outer_wall', '1', 'Passgenau: präzise Außenwand – Außenmaße werden genauer.');
    applyRule('xy_hole_compensation', '0.1', 'Passgenau: Bohrungen werden gedruckt etwas zu klein – +0,1 mm Ausgleich.', 'min');
    applyRule('elefant_foot_compensation', '0.15', 'Passgenau: gleicht den Elefantenfuß der ersten Schicht aus.', 'min');
    applyRule('outer_wall_speed', '140', 'Passgenau: ruhigere Außenwand verringert Maßabweichungen an Ecken.', 'max');
    applyRule('wall_loops', '3', 'Passgenau: mindestens 3 Wände halten das Maß stabil.', 'min');
  }

  // Kreuzende Füllmuster rattern bei CoreXY-Speed – profilunabhängig entschärfen
  {
    const pat0 = String(getScalarOrig('sparse_infill_pattern', 'grid')).toLowerCase();
    if (['grid', 'triangles', 'stars', 'cubic'].includes(pat0) && !plan['sparse_infill_pattern']) {
      applyRule('sparse_infill_pattern', 'crosshatch', 'Kreuzungsfreies Muster verhindert Düsenrattern bei CoreXY-Speed.');
    }
  }

  // 2. Material-spezifische Regeln
  const matLabelsMap = {
    pla: 'PLA', pla_cf: 'PLA-CF', petg: 'PETG', petg_cf: 'PETG-CF',
    abs_asa: 'ABS', tpu: 'TPU', pa_cf: 'PA-CF', pc: 'PC'
  };

  if (appState.selectedMaterial !== 'auto' && matLabelsMap[matChoice]) {
    applyRule('filament_type', matLabelsMap[matChoice], `Ziel-Material explizit auf ${matLabelsMap[matChoice]} gesetzt.`);
  }

  let forceAuxFanProtection = false;

  // Volumenstrom: der Wert stammt aus dem Filament-Profil der Datei (von Bambu je Filament kalibriert) und wird nur
  // gesetzt, wenn er fehlt oder das Material gewechselt wurde – sonst nur gedeckelt, wenn er unrealistisch hoch ist.
  const MVS_CEIL = { pla: 24, pla_cf: 16, petg: 18, petg_cf: 12, abs_asa: 24, tpu: 3.6, pa_cf: 10, pc: 16 };
  const fileMatCode = detectMaterialCategory(orig).code;
  const limitMvs = (generic, label) => {
    const cur = toNum(getScalarOrig('filament_max_volumetric_speed', NaN), NaN);
    if (isNaN(cur) || cur <= 0 || matChoice !== fileMatCode) {
      applyRule('filament_max_volumetric_speed', String(generic), `${label}: Volumenstrom-Limit ${generic} mm³/s (Richtwert für das Material).`);
    } else {
      const ceil = MVS_CEIL[matChoice] || generic;
      applyRule('filament_max_volumetric_speed', String(ceil), `${label}: ${cur} mm³/s liegt über dem sicheren Maximum – auf ${ceil} mm³/s gedeckelt gegen Unterextrusion.`, 'max');
    }
  };

  if (matChoice === 'pla') {
    applyRule('fan_max_speed', '100', 'PLA benötigt maximale Bauteilkühlung für saubere Überhänge & Kanten.', 'min');
    applyRule('fan_min_speed', '80', 'Hohe Dauerkühlung für scharfe Details.', 'min');
    applyRule('overhang_fan_speed', '100', 'Volle Überhang-Kühlung für PLA.', 'min');
    applyRule('additional_cooling_fan_speed', '70', 'P2S Aux-Lüfter unterstützt schnelle PLA-Schichtzeiten.');
    applyRule('elefant_foot_compensation', '0.15', 'Verhindert Übermaß in der 1. Schicht.', 'min');
    applyRule('nozzle_temperature', '220', 'PLA: Düsentemperatur 220 °C.');
    applyRule('nozzle_temperature_initial_layer', '225', 'PLA: erste Schicht 225 °C für Haftung.');
    applyRule('bed_temperature', '60', 'PLA: Bett 60 °C.');
    applyRule('bed_temperature_initial_layer', '65', 'PLA: erste Schicht Bett 65 °C.');
    applyRule('initial_layer_speed', '40', 'Solide erste Schicht.');
    limitMvs(12, 'PLA');
  } else if (matChoice === 'pla_cf') {
    applyRule('fan_max_speed', '90', 'Starke Kühlung für PLA-CF bei gleichzeitig sauberer Layerbindung.');
    applyRule('outer_wall_speed', '110', 'Gleichmäßige Außenwand-Speed erzeugt eine homogene, matte Faser-Optik.', 'max');
    applyRule('elefant_foot_compensation', '0.15', 'Saubere erste Schicht für Passungen.', 'min');
    applyRule('nozzle_temperature', '230', 'PLA-CF: 230 °C (Faser-Pigmente brauchen etwas mehr Temperatur).');
    applyRule('nozzle_temperature_initial_layer', '235', 'PLA-CF: erste Schicht 235 °C.');
    applyRule('bed_temperature', '65', 'PLA-CF: Bett 65 °C.');
    applyRule('bed_temperature_initial_layer', '70', 'PLA-CF: erste Schicht Bett 70 °C.');
    limitMvs(10, 'PLA-CF');
    advisories.push({
      level: 'warn',
      badge: 'Düse & Material',
      title: 'PLA-CF / Matte: Gehärtete Stahldüse erforderlich',
      desc: 'Kohlefaser- und Matt-Pigmente verschleißen Edelstahl-/Messingdüsen schnell. Im P2S eine gehärtete Stahldüse (Hardened Steel, ideal 0,4–0,6 mm) nutzen.'
    });
  } else if (matChoice === 'petg') {
    applyRule('fan_max_speed', '40', 'PETG: Gedrosselte Bauteilkühlung verhindert spröde Schichten & Delamination.', 'max');
    applyRule('fan_min_speed', '20', 'Minimale Grundkühlung für maximale Layerhaftung.', 'max');
    applyRule('additional_cooling_fan_speed', '0', 'P2S Aux-Lüfter deaktiviert, um einseitiges Verziehen (Warping) bei PETG zu verhindern.');
    applyRule('outer_wall_speed', '120', 'Reduzierte Außenwand-Speed verhindert Mattwerden und Fädenziehen bei PETG.', 'max');
    applyRule('avoid_crossing_wall', '1', 'Vermeidet Leerfahrten über Außenwände (reduziert PETG-Stringing deutlich).');
    applyRule('elefant_foot_compensation', '0.2', 'PETG neigt zu stärkerem Quetschen in der ersten Schicht.', 'min');
    applyRule('nozzle_temperature', '250', 'PETG: 250 °C für gute Layerhaftung.');
    applyRule('nozzle_temperature_initial_layer', '255', 'PETG: erste Schicht 255 °C.');
    applyRule('bed_temperature', '80', 'PETG: Bett 80 °C.');
    applyRule('bed_temperature_initial_layer', '85', 'PETG: erste Schicht Bett 85 °C.');
    applyRule('initial_layer_speed', '30', 'Langsame PETG-Erstschicht gegen Ablösen.');
    limitMvs(10, 'PETG');
    forceAuxFanProtection = true;
    advisories.push({
      level: 'info',
      badge: 'PETG-Hinweis',
      title: 'PETG-Trennschicht auf glatten Platten beachten',
      desc: 'Auf Textured PEI haftet PETG ideal. Auf glatten PEI-/High-Temp-Platten unbedingt Klebestift/3DLac als Trennschicht auftragen.'
    });
  } else if (matChoice === 'petg_cf') {
    applyRule('fan_max_speed', '35', 'PETG-CF: Wenig Kühlung für maximale Zwischenschicht-Festigkeit.', 'max');
    applyRule('additional_cooling_fan_speed', '0', 'Aux-Lüfter aus für spannungsfreien Druck.');
    applyRule('outer_wall_speed', '110', 'Saubere, matte Faserstruktur ohne Stringing.', 'max');
    applyRule('avoid_crossing_wall', '1', 'Saubere Verfahrwege innerhalb des Bauteils.');
    applyRule('nozzle_temperature', '255', 'PETG-CF: 255 °C.');
    applyRule('nozzle_temperature_initial_layer', '260', 'PETG-CF: erste Schicht 260 °C.');
    applyRule('bed_temperature', '85', 'PETG-CF: Bett 85 °C.');
    applyRule('bed_temperature_initial_layer', '90', 'PETG-CF: erste Schicht Bett 90 °C.');
    limitMvs(8, 'PETG-CF');
    forceAuxFanProtection = true;
    advisories.push({
      level: 'warn',
      badge: 'Düse & Material',
      title: 'PETG-CF / GF: Gehärtete Düse + trockenes Filament',
      desc: 'Gehärtete Stahldüse verwenden und PETG-CF vorab trocknen (65 °C, 6–8 Std.) gegen Bläschenbildung.'
    });
  } else if (matChoice === 'abs_asa') {
    applyRule('fan_max_speed', '20', 'ABS/ASA: Minimale Bauteilkühlung verhindert Spannungsrisse (Layer-Splitting).', 'max');
    applyRule('fan_min_speed', '0', 'Kühlung nur bei kurzen Layerzeiten aktivieren.', 'max');
    applyRule('additional_cooling_fan_speed', '0', 'P2S Aux-Lüfter komplett aus gegen Verzug (Warping).');
    applyRule('outer_wall_speed', '130', 'Gleichmäßige Abkühlung im geschlossenen P2S-Bauraum.', 'max');
    applyRule('initial_layer_speed', '25', 'Langsame erste Schicht für maximale Betthaftung bei ABS/ASA.', 'max');
    applyRule('nozzle_temperature', '250', 'ABS/ASA: 250 °C.');
    applyRule('nozzle_temperature_initial_layer', '255', 'ABS/ASA: erste Schicht 255 °C.');
    applyRule('bed_temperature', '100', 'ABS/ASA: Bett 100 °C (P2S-Bett vorheizen!).');
    applyRule('bed_temperature_initial_layer', '105', 'ABS/ASA: erste Schicht Bett 105 °C.');
    limitMvs(12, 'ABS/ASA');
    if (adhesionMode === 'auto') {
      applyRule('brim_type', 'outer_only', 'ABS/ASA neigt zu starkem Eck-Warping – Außen-Brim schützt die Ecken.');
      applyRule('brim_width', '8', '8 mm Brim-Breite für zuverlässige Bodenhaftung.', 'min');
    }
    forceAuxFanProtection = true;
    advisories.push({
      level: 'info',
      badge: 'ABS / ASA Bauraum',
      title: 'Geschlossener P2S-Bauraum & Vorheizen empfohlen',
      desc: 'Tür und Deckel des P2S geschlossen halten und das Druckbett vor dem Start 5–10 Min. auf 95–100 °C vorheizen.'
    });
  } else if (matChoice === 'tpu') {
    applyRule('outer_wall_speed', '45', 'TPU (Flexibel): Niedrige Geschwindigkeit verhindert Filamentstau und Unterextrusion.', 'max');
    applyRule('inner_wall_speed', '50', 'Konstanter Düsendruck für elastisches Filament.', 'max');
    applyRule('sparse_infill_speed', '55', 'Gleichmäßige Extrusion im Infill.', 'max');
    applyRule('top_surface_speed', '45', 'Saubere Deckflächen ohne Fäden.', 'max');
    applyRule('initial_layer_speed', '20', 'TPU: langsame erste Schicht (20 mm/s) verhindert Dehnen und Ablösen.', 'max');
    applyRule('nozzle_temperature', '230', 'TPU: 230 °C.');
    applyRule('nozzle_temperature_initial_layer', '235', 'TPU: erste Schicht 235 °C.');
    applyRule('bed_temperature', '50', 'TPU: Bett 50 °C.');
    applyRule('bed_temperature_initial_layer', '55', 'TPU: erste Schicht Bett 55 °C.');
    limitMvs(3.5, 'TPU');
    applyRule('avoid_crossing_wall', '1', 'Pflicht für TPU: Vermeidet Leerfahrten über Außenkonturen gegen starkes Stringing.');
    applyRule('ironing_type', 'no ironing', 'Ironing für TPU deaktiviert (würde die elastische Oberfläche verkleben).');
    if (adhesionMode === 'auto') {
      applyRule('brim_type', 'no_brim', 'TPU haftet extrem stark auf PEI – kein Brim nötig (lässt sich schwer abschneiden).');
    }
    advisories.push({
      level: 'warn',
      badge: 'TPU-Zuführung',
      title: 'TPU direkt / reibungsarm zuführen (kein Standard-AMS)',
      desc: 'Weiches TPU 95A nicht über das normale AMS fördern, sondern über die externe Spulenhalterung direkt zuführen.'
    });
  } else if (matChoice === 'pa_cf') {
    applyRule('fan_max_speed', '15', 'PA/PA-CF (Nylon): Fast ohne Bauteilkühlung drucken für maximale Zähigkeit.', 'max');
    applyRule('fan_min_speed', '0', 'Keine Dauerkühlung bei Nylon.', 'max');
    applyRule('additional_cooling_fan_speed', '0', 'Aux-Lüfter aus gegen Warping.');
    applyRule('outer_wall_speed', '85', 'Langsame Extrusion für optimale Verschmelzung der Nylon-Ketten.', 'max');
    applyRule('inner_wall_speed', '100', 'Gleichmäßiger Schmelzfluss.', 'max');
    applyRule('avoid_crossing_wall', '1', 'Reduziert Fädenziehen bei hygroskopischem Nylon.');
    applyRule('nozzle_temperature', '300', 'PA-CF: 300 °C für optimale Nylon-Verschmelzung.');
    applyRule('nozzle_temperature_initial_layer', '305', 'PA-CF: erste Schicht 305 °C.');
    applyRule('bed_temperature', '100', 'PA-CF: Bett 100 °C.');
    applyRule('bed_temperature_initial_layer', '105', 'PA-CF: erste Schicht Bett 105 °C.');
    limitMvs(6, 'PA-CF');
    if (adhesionMode === 'auto') {
      applyRule('brim_type', 'outer_only', 'PA/PA-CF hat hohe Schwindung – breiter Brim verhindert Ablösen.');
      applyRule('brim_width', '10', '10 mm Brim-Breite für Nylon-Bauteile.', 'min');
    }
    forceAuxFanProtection = true;
    advisories.push({
      level: 'warn',
      badge: 'PA / PA-CF Pflicht',
      title: 'Gehärtete Stahldüse & aktiv getrocknetes Nylon',
      desc: 'PA-CF zieht extrem schnell Feuchtigkeit (vorher 80 °C trocknen) und erfordert eine gehärtete Stahldüse + Klebestift auf der Platte.'
    });
  } else if (matChoice === 'pc') {
    applyRule('fan_max_speed', '15', 'PC (Polycarbonat): Minimale Kühlung gegen Spannungsrisse.', 'max');
    applyRule('additional_cooling_fan_speed', '0', 'Aux-Lüfter aus.');
    applyRule('outer_wall_speed', '90', 'Hohe Schmelztemperatur & langsame Geschwindigkeit für maximale Schlagzähigkeit.', 'max');
    applyRule('nozzle_temperature', '280', 'PC: 280 °C.');
    applyRule('nozzle_temperature_initial_layer', '285', 'PC: erste Schicht 285 °C.');
    applyRule('bed_temperature', '110', 'PC: Bett 110 °C (starkes Warping-Risiko ohne Hitze!).');
    applyRule('bed_temperature_initial_layer', '115', 'PC: erste Schicht Bett 115 °C.');
    limitMvs(8, 'PC');
    if (adhesionMode === 'auto') {
      applyRule('brim_type', 'outer_only', 'PC erfordert einen breiten Brim gegen starkes Warping.');
      applyRule('brim_width', '10', '10 mm Brim-Breite.', 'min');
    }
    forceAuxFanProtection = true;
  }

  // 2b. Festigkeit: heißer drucken verbessert die Schichthaftung (innerhalb des Material-Fensters)
  if (strengthAx === 'strong') {
    const th = MATERIAL_THERMAL[matChoice] || MATERIAL_THERMAL.pla;
    const curT = toNum(plan.nozzle_temperature ? plan.nozzle_temperature.scalar : getScalarOrig('nozzle_temperature', th.nozzleInit), th.nozzleInit);
    const tgtT = Math.min(th.nozzle[1], curT + 10);
    if (tgtT > curT) applyRule('nozzle_temperature', String(tgtT), `Festigkeit: +${tgtT - curT} °C – die Schichten verschmelzen besser (höhere Layerhaftung).`, 'min');
    applyRule('infill_wall_overlap', '25%', 'Festigkeit: Infill greift tiefer in die Wände und verzahnt beides.', 'min');
  }

  // 3. Düsendurchmesser & physikalische Schichthöhen-Schranken
  const activeNozzle = nozzleChoice === 'auto'
    ? toNum(getScalarOrig('nozzle_diameter', 0.4), 0.4)
    : parseFloat(nozzleChoice);

  if (nozzleChoice !== 'auto') {
    applyRule('nozzle_diameter', nozzleChoice, `Düsendurchmesser auf ${nozzleChoice} mm eingestellt.`);
  }

  if (activeNozzle === 0.2) {
    applyRule('layer_height', '0.10', '0,2-mm-Düse: Feinere Schichthöhe (0,10 mm) für maximale Detailtreue.', 'max');
    applyRule('line_width', '0.22', 'Angepasste Linienbreite für 0,2-mm-Düse.');
    applyRule('outer_wall_line_width', '0.21', 'Präzise Außenkontur für 0,2-mm-Düse.');
    applyRule('wall_loops', '5', 'Kompensiert die dünnere Wandbreite bei 0,2-mm-Düse.', 'min');
  } else if (activeNozzle === 0.6) {
    if (lookAx !== 'fine') {
      applyRule('layer_height', '0.24', '0,6-mm-Düse: Nutzt den höheren Durchfluss für kürzere Druckzeiten.', 'min');
    }
    applyRule('line_width', '0.62', 'Optimale Extrusionsbreite für 0,6-mm-Düse.');
    applyRule('outer_wall_line_width', '0.60', 'Stabile Außenwand für 0,6-mm-Düse.');
    applyRule('inner_wall_line_width', '0.65', 'Schnelle Innenwände mit 0,6-mm-Düse.');
    if (strengthAx === 'strong') {
      applyRule('wall_loops', '4', '4 Wände × 0,6 mm ergeben bereits ~2,4 mm massive Wandstärke.');
    }
  } else if (activeNozzle === 0.8) {
    applyRule('layer_height', '0.32', '0,8-mm-Düse: Dicke, extrem stabile Schichten.', 'min');
    applyRule('line_width', '0.84', 'Angepasste Extrusionsbreite für 0,8-mm-Düse.');
    applyRule('outer_wall_line_width', '0.82', 'Massive Außenwand.');
    applyRule('wall_loops', '3', '3 Wände × 0,8 mm = ~2,45 mm Wandstärke.');
  }

  // Harte Düsen-Grenzen für Schichthöhe (25 % – 75 % des Düsendurchmessers)
  {
    const minNozzleLh = +(activeNozzle * 0.25).toFixed(2);
    const maxNozzleLh = +(activeNozzle * 0.75).toFixed(2);
    const curLh = toNum(plan.layer_height ? plan.layer_height.scalar : getScalarOrig('layer_height', 0.2), 0.2);
    if (curLh < minNozzleLh) {
      applyRule('layer_height', String(minNozzleLh), `Mindest-Schichthöhe für ${activeNozzle}-mm-Düse (≥ 25 % Düsendurchmesser).`, 'min');
    } else if (curLh > maxNozzleLh) {
      applyRule('layer_height', String(maxNozzleLh), `Max. Schichthöhe für ${activeNozzle}-mm-Düse (≤ 75 % Düsendurchmesser für sichere Layerhaftung).`, 'max');
    }
  }

  // 3b. Feinere Schichten: Deck-/Bodenschichten mitziehen, damit die Schalendicke in mm erhalten bleibt
  {
    const lhOrig = toNum(getScalarOrig('layer_height', 0.2), 0.2);
    const lhNew = toNum(plan.layer_height ? plan.layer_height.scalar : lhOrig, lhOrig);
    if (lhNew < lhOrig - 1e-6) {
      [['top_shell_layers', 5, 'Deck'], ['bottom_shell_layers', 3, 'Boden']].forEach(([k, fb, name]) => {
        const nOrig = toNum(getScalarOrig(k, fb), fb);
        const need = Math.ceil(nOrig * lhOrig / lhNew - 1e-6);
        applyRule(k, String(need), `Feinere Schichten (${lhNew} mm): ${need} ${name}schichten halten die bisherige ${name}dicke von ${(nOrig * lhOrig).toFixed(2).replace('.', ',')} mm.`, 'min');
      });
    }
  }

  // 4. Mechanik- & Geometrie-Fokus
  if (loadFocus === 'bending') {
    applyRule('wall_loops', '5', 'Zug-/Biege-Fokus: 5 Wandlinien entlang der Kraftlinien.', 'min');
    applyRule('infill_wall_overlap', '25%', 'Erhöhte Überlappung (25 %) verzahnt Infill und Wände unter Biege-/Zuglast.', 'min');
    applyRule('alternate_extra_wall', '1', 'Zusätzliche wechselnde Innenwand verankert das Infill mechanisch.');
    applyRule('sparse_infill_pattern', 'gyroid', 'Isotrope Lastverteilung ohne Sollbruch-Ebenen.');
  } else if (loadFocus === 'precision') {
    applyRule('precise_outer_wall', '1', 'Passungs-Fokus: Exakte Außenwand-Geometrie.');
    applyRule('xy_hole_compensation', '0.12', 'Kompensiert Schrumpfung in Bohrungen (+0,12 mm) für Schrauben & Lager.', 'min');
    applyRule('elefant_foot_compensation', '0.18', 'Verhindert Gratbildung an der Bodenkante.', 'min');
    applyRule('outer_wall_speed', '100', 'Geringere Geschwindigkeit verhindert Eck-Überschwinger (Bulging).', 'max');
  } else if (loadFocus === 'thin_walls') {
    applyRule('wall_generator', 'arachne', 'Arachne-Engine passt Linienbreiten variabel an dünne Stege & Schalen an.');
    applyRule('detect_thin_wall', '1', 'Erkennt und druckt feine Einzelwände zuverlässig.');
  }

  // 5. Überhang- & Stützstrategie
  const curSupportEnabled = String(getScalarOrig('enable_support', '0')) === '1';
  if (supportMode === 'support_free') {
    applyRule('enable_support', '0', 'Stützfrei-Modus: Stützstrukturen deaktiviert.');
    applyRule('overhang_fan_speed', '100', 'Maximale Lüfterleistung bei Überhängen & Brücken.', 'min');
    applyRule('bridge_speed', '35', 'Langsame Brückengeschwindigkeit für sauberes Überspannen ohne Stützen.', 'max');
    applyRule('detect_overhang_wall', '1', 'Aktiviert automatische Überhang-Erkennung & -Abbremsung.');
  } else if (supportMode === 'clean_interface') {
    applyRule('enable_support', '1', 'Aktiviert Stützstrukturen mit optimierter Trennschicht.');
    applyRule('support_type', 'tree(auto)', 'Organische Baum-Stützen für leichtes Entfernen.');
    applyRule('support_on_build_plate_only', '1', 'Schützt sichtbare Bauteiloberflächen.');
    applyRule('support_interface_top_layers', '3', '3 dichte Schnittstellen-Schichten für glatte Überhang-Unterseiten.', 'min');
    applyRule('support_interface_spacing', '0', 'Geschlossene Trennschicht für saubere Kontaktfläche.');
  } else if (supportMode === 'heavy_support') {
    applyRule('enable_support', '1', 'Maximale Stützsicherheit für schwere, flache Überhänge.');
    applyRule('support_type', 'normal(auto)', 'Klassisches Stützgitter für hohe Tragfähigkeit.');
    applyRule('support_interface_top_layers', '3', 'Stabile Auflagefläche.', 'min');
  } else if (supportMode === 'auto' && curSupportEnabled) {
    applyRule('support_type', 'tree(auto)', 'Baum-Stützen sparen Material und lassen sich leichter lösen.');
    applyRule('support_on_build_plate_only', '1', 'Vermeidet Stützen auf sichtbaren Modellflächen.');
  }

  // 5b. Skalierung: Wandstärke, Deckschichten, Schichthöhe & Infill an die neue Größe anpassen
  if (scaled) {
    const pct = +(sf * 100).toFixed(1);
    const allObjs = appState.originalPlates.flatMap(p => p.objects);
    const minDim = allObjs.length ? arrMin(allObjs, o => Math.min(o.size.x, o.size.y, o.size.z)) : 50;
    const planned = (key, fb) => toNum(plan[key] ? plan[key].scalar : getScalarOrig(key, fb), fb);

    // Schichthöhe: kleine Teile feiner (Details), sehr große Teile gröber (Zeit)
    if (sf <= 0.6 && activeNozzle <= 0.4) {
      applyRule('layer_height', '0.16', `Auf ${pct} % verkleinert: feinere Schichten erhalten Details und Rundungen.`, 'max');
    } else if (sf >= 1.6 && activeNozzle >= 0.4 && lookAx !== 'fine') {
      applyRule('layer_height', String(Math.min(0.24, +(activeNozzle * 0.6).toFixed(2))), `Auf ${pct} % vergrößert: gröbere Schichten sparen Druckzeit, ohne sichtbar zu leiden.`, 'min');
    }
    const layerH = planned('layer_height', 0.2);

    // Wandlinien: Wandstärke wächst nur ~s^0.6, nie > 25 % der kleinsten Kante
    const lw = planned('line_width', +(activeNozzle * 1.05).toFixed(2));
    const baseLoops = planned('wall_loops', 2);
    const loops = computeScaledWalls({ scale: sf, wallLoops: baseLoops, lineWidth: lw, minDim });
    const wallFrom = baseLoops * lw, wallTo = loops * lw;
    if (loops !== baseLoops) {
      applyRule('wall_loops', String(loops),
        `Auf ${pct} % skaliert: Wandstärke ${wallFrom.toFixed(1)} → ${wallTo.toFixed(1)} mm (${loops} Wände) – passend zur neuen Größe, ohne dünne Teile komplett zu füllen.`);
    }

    // Deck-/Bodenschichten: Dicke in mm wächst ~s^0.5
    const topBase = planned('top_shell_layers', 5);
    const botBase = planned('bottom_shell_layers', 4);
    const topNew = computeScaledShell(topBase, layerH, sf);
    const botNew = computeScaledShell(botBase, layerH, sf);
    if (topNew !== topBase) applyRule('top_shell_layers', String(topNew), `Auf ${pct} % skaliert: Deckschicht ~${(topNew * layerH).toFixed(1)} mm bleibt tragfähig und dicht.`);
    if (botNew !== botBase) applyRule('bottom_shell_layers', String(botNew), `Auf ${pct} % skaliert: Bodenschicht ~${(botNew * layerH).toFixed(1)} mm.`);

    // Infill: große Teile sparen Material, sehr kleine brauchen Mindest-Stabilität
    if (sf >= 1.5 && strengthAx !== 'strong') {
      applyRule('sparse_infill_density', '12%', `Auf ${pct} % vergrößert: Materialverbrauch wächst ~hoch drei – 12 % Infill genügt für Sicht-/Alltagsteile.`, 'max');
    } else if (sf <= 0.5) {
      applyRule('sparse_infill_density', '15%', `Auf ${pct} % verkleinert: kleine Teile haben wenig Volumen – 15 % Infill sichert Stabilität.`, 'min');
    }

    // Hinweise
    const eff = estimateScaleEffort(sf);
    const sliceBase = appState.originalPlates.map(pl => pl.slice).find(Boolean);
    const absTxt = sliceBase && sliceBase.predictionSec
      ? ` (alt ${formatDuration(sliceBase.predictionSec)} → ca. ${formatDuration(sliceBase.predictionSec * eff.time)})` : '';
    const dimTxt = (o) => `${o.size.x.toFixed(0)}×${o.size.y.toFixed(0)}×${o.size.z.toFixed(0)}`;
    const biggest = allObjs.slice().sort((a, b) => b.size.x * b.size.y * b.size.z - a.size.x * a.size.y * a.size.z)[0];
    appState.scaleInfo = {
      pct, loopsFrom: baseLoops, loopsTo: loops, wallFrom, wallTo,
      biggestFrom: biggest ? dimTxt(biggest) : '', biggestTo: biggest ? dimTxt(scaledObjectCopy(biggest, sf)) : ''
    };
    if (Math.abs(sf - 1) >= 0.03) advisories.push({
      level: 'info', badge: 'Größe', title: `Größe ${pct} %: Aufwand grob ×${eff.time.toFixed(1)} Zeit, ×${eff.material.toFixed(1)} Material`,
      desc: `Richtwert aus der Skalierung${absTxt}. Genaue Werte liefert Bambu Studio nach dem neuen Slicen.`
    });
    const smallest = minDim * sf;
    if (smallest < 4) {
      advisories.push({
        level: 'warn', badge: 'Größe', title: `Kleinste Kante nur ${smallest.toFixed(1)} mm`,
        desc: 'Feine Details unter ca. 0,8 mm (z. B. dünne Stege, kleine Schrift) werden mit einer 0,4-mm-Düse nicht sauber gedruckt.'
      });
    }
    const over = workPlates.flatMap(p => p.objects).filter(o => Math.max(o.size.x, o.size.y) > P2S_BED_X - 10 || o.size.z > P2S_MAX_Z - 5);
    if (over.length) {
      advisories.push({
        level: 'crit', badge: 'Größe', title: 'Passt nicht mehr aufs Druckbett',
        desc: `Maximal ${maxFitScalePercent(appState.originalPlates.flatMap(p => p.objects))} % möglich (Bauraum 256×256×256 mm). Mit „Aufs Bett einpassen“ wird das automatisch gesetzt.`
      });
    }
  }

  // 5c. Passung & Toleranz (Steckverbindung, Gewinde, Presspassung)
  if (appState.fitMode !== 'none') {
    const fm = appState.fitMode;
    const tag = { snap: 'Steckverbindung/Deckel', thread: 'Gewinde/Schraube', press: 'Presspassung' }[fm];
    applyRule('precise_outer_wall', '1', `Passung (${tag}): präzise Außenwand für maßhaltige Kanten.`);
    applyRule('wall_sequence', 'inner wall/outer wall', `Passung (${tag}): erst innen, dann außen – die Außenfläche bestimmt das Maß.`);
    applyRule('xy_hole_compensation', { snap: '0.1', thread: '0.15', press: '0.05' }[fm],
      `Passung (${tag}): Bohrungen werden gedruckt etwas zu klein – Ausgleich.`, 'min');
    applyRule('elefant_foot_compensation', '0.15', `Passung (${tag}): gleicht den Elefantenfuß aus, damit Bauteile plan aufeinander sitzen.`, 'min');
    applyRule('wall_loops', '3', `Passung (${tag}): mindestens 3 Wände halten das Maß stabil.`, 'min');
    if (fm === 'thread') {
      applyRule('layer_height', '0.16', 'Gewinde: feine Schichten bilden die Flanken sauber ab.', 'max');
      applyRule('outer_wall_speed', '100', 'Gewinde: langsame Außenwand für exakte Flanken.', 'max');
    } else {
      applyRule('outer_wall_speed', '120', `Passung (${tag}): ruhige Außenwand verbessert die Maßhaltigkeit.`, 'max');
    }
    const clr = fitClearance(fm, matChoice, activeNozzle);
    advisories.push({
      level: 'info', badge: 'Passung', title: `Empfohlenes Spiel in der Konstruktion: ${clr.toFixed(2).replace('.', ',')} mm pro Seite`,
      desc: `Für ${tag} mit ${matChoice.toUpperCase().replace('_', '-')} und ${activeNozzle}-mm-Düse. Das Spiel gehört ins CAD-Modell – der Coach sorgt dafür, dass der Drucker die Maße trifft.`
    });
    const shr = shrinkPercent(matChoice);
    if (shr >= 0.4) {
      advisories.push({
        level: 'info', badge: 'Passung', title: `${matChoice.toUpperCase().replace('_', '-')} schwindet ca. ${String(shr).replace('.', ',')} %`,
        desc: 'Bei großen oder eng tolerierten Teilen hilft ein Maßausgleich durch leichtes Vergrößern.',
        action: { type: 'apply-scale', pct: +(100 + shr).toFixed(1), label: `Auf ${(100 + shr).toFixed(1).replace('.', ',')} % skalieren` }
      });
    }
  }

  // 5d. Problem-Doktor: gewählte Symptome in Parameter-Korrekturen und Praxistipps übersetzen
  if (appState.symptoms.length) {
    const therm = MATERIAL_THERMAL[matChoice] || MATERIAL_THERMAL.pla;
    const dctx = {
      mat: matChoice, nozzle: activeNozzle, therm,
      get: (key0, fb) => { const key = realKey(key0); return toNum(plan[key] ? plan[key].scalar : getScalarOrig(key, fb), fb); },
      temp: (delta) => {
        const cur = toNum(plan.nozzle_temperature ? plan.nozzle_temperature.scalar : getScalarOrig('nozzle_temperature', therm.nozzleInit), therm.nozzleInit);
        return Math.round(Math.max(therm.nozzle[0], Math.min(therm.nozzle[1] + 5, cur + delta)));
      }
    };
    SYMPTOMS.filter(sy => appState.symptoms.includes(sy.id)).forEach(sy => {
      sy.rules.forEach(r => {
        if (r.when && !r.when(dctx)) return;
        applyRule(r.k, typeof r.v === 'function' ? r.v(dctx) : r.v, r.why, r.m || 'set');
      });
      advisories.push({
        level: 'info', badge: 'Doktor', title: `Gegen „${sy.label}“`,
        desc: `${sy.cause} Praxistipps: ${sy.tips(dctx).join(' · ')}.`
      });
    });
  }

  // 5e. Filigrane Strukturen (dünn + hoch): Beschleunigung, Geschwindigkeit, Kühlung, Z-Hub entschärfen
  {
    const fil = workPlates.flatMap(p => p.objects).filter(isFiligree);
    if (fil.length) {
      const tMin = Math.min(...fil.map(o => meanThickness(o.volumeMm3, o.areaMm2)));
      const tag = `Filigrane Struktur (Ø ${tMin.toFixed(1).replace('.', ',')} mm dick)`;
      applyRule('wall_loops', '3', `${tag}: 3 Wände geben dünnen Stegen Halt.`, 'min');
      applyRule('outer_wall_speed', '120', `${tag}: langsamere Außenwand – weniger Schwingen und Anstoßen.`, 'max');
      applyRule('default_acceleration', '3000', `${tag}: sanftere Beschleunigung, damit hohe dünne Teile nicht brechen.`, 'max');
      applyRule('outer_wall_acceleration', '2500', `${tag}: sanfte Außenwand-Beschleunigung.`, 'max');
      applyRule('slow_down_layer_time', '10', `${tag}: längere Schichtzeit lässt dünne Spitzen aushärten.`, 'min');
      applyRule('z_hop', '0.6', `${tag}: größerer Z-Hub verhindert Anstoßen an hochgezogene Kanten.`, 'min');
      if (matChoice === 'pla' || matChoice === 'pla_cf') {
        applyRule('fan_max_speed', '100', `${tag}: volle Kühlung für PLA.`, 'min');
      }
      advisories.push({
        level: 'info', badge: 'Struktur', title: `Filigrane Struktur erkannt (mittlere Dicke ${tMin.toFixed(1).replace('.', ',')} mm)`,
        desc: 'Dünne, hohe Teile (Spiralen, Bäume, Gitter) schwingen bei hoher Beschleunigung und brechen an der schwächsten Stelle – dann druckt der Drucker ins Leere (Filamentknäuel). Der Coach bremst Beschleunigung und Außenwand, erhöht Wände, Kühlung und Z-Hub.'
      });
    }
  }

  // 5f. Flanken: gerundete/geneigte Flaechen bekommen nur eine duenne Haut ueber dem Infill -> Muster scheint durch
  {
    const cur = (k, fb) => (plan[k] ? plan[k].scalar : getScalarOrig(k, fb));
    workPlates.flatMap(p => p.objects).forEach(o => {
      const inp = flankInputs(cur);
      const risk = flankRisk(o, inp);
      if (!risk || !risk.risky) return;
      const tag = `Flanken (${Math.round(risk.share * 100)} % der Oberfläche gerundet/geneigt)`;
      if (lookAx === 'rough') {
        // Rein optisch – bei Optik „egal“ nur hinweisen statt Waende/Schichten aufzustocken
        if (!advisories.some(a => a.badge === 'Flanken')) advisories.push({
          level: 'info', badge: 'Flanken',
          title: `${goalName}: Infill kann an gerundeten Flanken durchscheinen`,
          desc: `${tag}. Bei Optik „egal“ meist unwichtig. Für Sichtteile Optik „ordentlich“ oder „schön“ wählen – dann werden Wände und Deckschichten passend erhöht.`
        });
        return;
      }
      // Lightning stuetzt Flanken nicht flaechig – dort helfen nur Waende/Schichten, nicht mehr Dichte
      const fix = planFlankFix(o, inp, { keepDensity: String(cur('sparse_infill_pattern', '')).toLowerCase() === 'lightning' });
      applyRule('wall_loops', String(fix.wall_loops), `${tag}: mehr Wände machen die Haut über dem Infill dicker – das Füllmuster scheint nicht mehr durch.`, 'min');
      applyRule('top_shell_layers', String(fix.top_shell_layers), `${tag}: mehr Deckschichten schließen geneigte Flächen nach oben.`, 'min');
      applyRule('bottom_shell_layers', String(fix.bottom_shell_layers), `${tag}: mehr Bodenschichten schließen geneigte Flächen nach unten (Unterseite der Rundungen).`, 'min');
      applyRule('sparse_infill_density', `${fix.sparse_infill_density}%`, `${tag}: engeres Infill (bisher ${risk.spacing.toFixed(1).replace('.', ',')} mm Linienabstand) stützt die Haut, statt sie über große Lücken zu spannen.`, 'min');
    });
  }

  // 6. Druckbetthaftung, Anti-Warping & Schlankheits-Kühlung
  const allOrigObjects = workPlates.flatMap(p => p.objects);
  const hasTallSlenderPart = allOrigObjects.some(o => {
    const minFoot = Math.min(o.footprint.x, o.footprint.y);
    return o.size.z > 25 && (o.size.z / minFoot) > 3.0;
  });

  if (hasTallSlenderPart) {
    applyRule('slow_down_layer_time', '8', 'Hohe/schlanke Geometrie: mindestens 8 s pro Schicht, damit schmale Querschnitte vor der nächsten Schicht auskühlen.', 'min');
  }

  if (adhesionMode === 'none') {
    applyRule('brim_type', 'no_brim', 'Brim auf Benutzerwunsch deaktiviert.');
  } else if (adhesionMode === 'standard_brim') {
    applyRule('brim_type', 'outer_only', 'Sicherer Außen-Brim für verlässliche Bodenhaftung.');
    applyRule('brim_width', '5', '5 mm Brim-Breite.', 'min');
    applyRule('initial_layer_speed', '30', 'Langsame erste Schicht für optimale Haftung.', 'max');
  } else if (adhesionMode === 'anti_warp_max') {
    applyRule('brim_type', 'outer_only', 'Anti-Warping Maximum: Umlaufender Außen-Brim gegen Eck-Verzug.');
    applyRule('brim_width', '10', '10 mm breiter Rand gegen Ablösen.', 'min');
    applyRule('initial_layer_speed', '25', 'Sehr langsame 1. Schicht für maximale Verschmelzung mit der Platte.', 'max');
    applyRule('close_fan_the_first_x_layers', '3', 'Erste 3 Schichten ohne Bauteilkühlung für spannungsfreie Haftung.', 'min');
  } else if (adhesionMode === 'auto' && hasTallSlenderPart && !plan['brim_type']) {
    if (['no_brim', 'auto_brim'].includes(String(getScalarOrig('brim_type', 'auto_brim')))) {
      applyRule('brim_type', 'outer_only', 'Auto-Schutz: Hohe/schlanke Bauteile gegen Umkippen auf dem P2S sichern.');
      applyRule('brim_width', '5', '5 mm Außen-Brim für Kippstabilität.', 'min');
    }
  }

  // 7. Druckplatten-Typ & Stütz-Z-Abstand
  if (plateChoice !== 'auto') {
    applyRule('curr_bed_type', plateChoice, `Druckplatte auf "${plateChoice}" gesetzt.`);
    if (plateChoice === 'High Temp Plate' && ['petg', 'petg_cf', 'tpu'].includes(matChoice)) {
      advisories.push({
        level: 'crit',
        badge: 'Platten-Schutz!',
        title: `Warnung: ${matLabelsMap[matChoice]} auf glatter High Temp / Smooth PEI Platte`,
        desc: 'Diese Kombination haftet extrem stark und kann die PEI-Folie beschädigen. Unbedingt Klebestift/3DLac verwenden oder auf Textured PEI wechseln!'
      });
    }
  }

  if (strategy === 'sequential') {
    applyRule('print_sequence', 'by object', 'Sequenzieller Druck Objekt-für-Objekt (weniger Leerfahrten & Stringing; Teile nach Höhe sortiert).');
  }

  // 7b. Optik „egal“: zu langsam eingestellte Dateien auf P2S-Standardtempo anheben – nie über eine Obergrenze
  //     (Material, Filigran-Schutz, Passung …); den Rest begrenzt danach der Volumenstrom-Deckel.
  if (lookAx === 'rough') {
    const P2S_STD = { outer_wall_speed: 200, inner_wall_speed: 300, sparse_infill_speed: 270, internal_solid_infill_speed: 250, top_surface_speed: 200 };
    Object.entries(P2S_STD).forEach(([k, v]) => {
      const tgt = Math.min(v, caps[k] === undefined ? Infinity : caps[k]);
      const cur = toNum(plan[k] ? plan[k].scalar : getScalarOrig(k, v), v);
      if (cur < tgt) applyRule(k, String(tgt), `${goalName}: Tempo von ${cur} auf ${tgt} mm/s (P2S-Standard) – die Datei war langsamer eingestellt.`, 'min');
    });
  }

  // 8. Physikalische Kopplung: Stütz-Z-Abstand & Volumenstrom-Speed-Deckel
  {
    const effLh = toNum(plan.layer_height ? plan.layer_height.scalar : getScalarOrig('layer_height', 0.2), 0.2);
    const effLw = toNum(plan.line_width ? plan.line_width.scalar : getScalarOrig('line_width', +(activeNozzle * 1.05).toFixed(2)), +(activeNozzle * 1.05).toFixed(2));
    const supportActive = String(plan.enable_support ? plan.enable_support.scalar : getScalarOrig('enable_support', '0')) === '1';

    if (supportActive) {
      const baseZ = ['petg', 'petg_cf', 'tpu', 'pa_cf'].includes(matChoice) ? 0.24 : 0.20;
      const zDist = Math.max(effLh, baseZ).toFixed(2);
      applyRule('support_top_z_distance', zDist, `Stütz-Z-Abstand (${zDist} mm, abgestimmt auf Schichthöhe & ${matChoice.toUpperCase().replace('_', '-')}): verhindert Verschweißen der Stützen.`, 'min');
    }

    const activeMvs = toNum(
      plan.filament_max_volumetric_speed
        ? plan.filament_max_volumetric_speed.scalar
        : getScalarOrig('filament_max_volumetric_speed', (MATERIAL_THERMAL[matChoice] || MATERIAL_THERMAL.pla).mvs),
      (MATERIAL_THERMAL[matChoice] || MATERIAL_THERMAL.pla).mvs
    );
    if (activeMvs > 0 && effLh > 0 && effLw > 0) {
      // Jede Linienart mit ihrer eigenen Breite (Infill/Innenwand sind meist breiter als die Außenwand)
      const lwOf = (k) => {
        const raw = plan[k] ? plan[k].scalar : getScalarOrig(k, 0);
        const v = String(raw).endsWith('%') ? activeNozzle * toNum(raw, 0) / 100 : toNum(raw, 0);
        return v > 0 ? v : effLw;
      };
      [['sparse_infill_speed', 'sparse_infill_line_width', 'Infill'], ['inner_wall_speed', 'inner_wall_line_width', 'Innenwand'],
       ['outer_wall_speed', 'outer_wall_line_width', 'Außenwand']].forEach(([k, lk, name]) => {
        const w = lwOf(lk);
        const vCap = Math.max(25, Math.floor(activeMvs / (effLh * w)));
        applyRule(k, String(vCap), `Volumenstrom-Deckel (${activeMvs} mm³/s bei ${effLh}×${w} mm): begrenzt ${name}-Tempo auf ${vCap} mm/s – schneller kann die Düse nicht schmelzen.`, 'max');
      });
    }
  }

  const proposals = [];
  Object.entries(plan).forEach(([key, entry]) => {
    const oldRaw = orig[key];
    const newRaw = formatLikeOrig(key, entry.scalar);
    const normOld = Array.isArray(oldRaw) ? JSON.stringify(oldRaw) : (oldRaw === undefined ? '(Standard)' : String(oldRaw));
    const normNew = Array.isArray(newRaw) ? JSON.stringify(newRaw) : String(newRaw);

    if (normOld !== normNew) {
      proposals.push({
        key,
        oldRaw,
        newRaw,
        oldDisplay: normOld,
        newDisplay: normNew,
        reason: entry.reasons.join(' '),
        enabled: true
      });
    }
  });

  appState.paramDiffs = proposals;
  appState.materialAdvisories = advisories;

  const effCfg = buildEffectiveSettings();
  const effectiveAvoidAux = avoidAux || forceAuxFanProtection;
  appState.optimizedPlates = (opts && opts.skipLayout) ? workPlates : optimizePlatesLayout(
    workPlates,
    effCfg,
    { strategy, gap, allowRot, avoidAux: effectiveAvoidAux }
  );

  if (!dry) renderLiveMetrics(effCfg, activeNozzle, matChoice);
}

function renderLiveMetrics(effCfg, nozzleMm, matCode) {
  const walls = toNum(asArray(effCfg.wall_loops)[0], 2);
  const lineW = toNum(asArray(effCfg.line_width)[0], nozzleMm);
  const wallThickness = (walls * lineW).toFixed(2);
  const outerSpd = toNum(asArray(effCfg.outer_wall_speed)[0], 200);
  const maxFan = toNum(asArray(effCfg.fan_max_speed)[0], 100);
  const auxFan = toNum(asArray(effCfg.additional_cooling_fan_speed)[0], 70);
  const brimType = String(asArray(effCfg.brim_type)[0] || 'auto_brim');
  const brimW = toNum(asArray(effCfg.brim_width)[0], 5);
  const brimLabel = brimType === 'no_brim' ? 'Aus' : (brimType === 'auto_brim' ? 'Auto' : `${brimW} mm`);

  liveMetricsBar.innerHTML = `
    <span><strong>Aktives Ziel-Setup:</strong></span>
    <span class="metric-chip">Material: <strong>${esc(matCode.toUpperCase().replace('_', '-'))}</strong></span>
    <span class="metric-chip">Düse: <strong>${nozzleMm} mm</strong></span>
    <span class="metric-chip">Wandstärke: <strong>~${wallThickness} mm</strong> (${walls} Wände)</span>
    <span class="metric-chip">Außenwand-Speed: <strong>${outerSpd} mm/s</strong></span>
    <span class="metric-chip">Kühlung / Aux: <strong>${maxFan}% / ${auxFan}%</strong></span>
    <span class="metric-chip">Brim: <strong>${esc(brimLabel)}</strong></span>
  `;
}

function buildEffectiveSettings() {
  const merged = JSON.parse(JSON.stringify(appState.settings));
  appState.paramDiffs.forEach(d => {
    if (d.enabled) {
      merged[d.key] = d.newRaw;
    }
  });
  return merged;
}

// --- 2D PLATE PACKER (Multi-Start Convex-Hull Nesting + Brim/Seq-aware Gap) ---
function cloneObjectForPacking(obj) {
  return {
    objectId: obj.objectId,
    instanceId: obj.instanceId,
    identifyId: obj.identifyId,
    globalBuildIdx: obj.globalBuildIdx,
    origTransform: [...obj.origTransform],
    newTransform: [...obj.origTransform],
    rotated90: false,
    name: obj.name,
    bounds: { ...obj.bounds },
    origWorldBounds: { ...obj.origWorldBounds },
    size: { ...obj.size },
    footprint: { ...obj.footprint },
    hull: obj.hull.map(p => [...p]),
    meshOpenEdges: obj.meshOpenEdges || 0,
    meshNonManifoldEdges: obj.meshNonManifoldEdges || 0,
    meshTriangles: obj.meshTriangles || 0,
    volumeMm3: obj.volumeMm3 || 0,
    areaMm2: obj.areaMm2 || 0,
    flank: obj.flank || null,
    issues: [],
    severity: 'ok'
  };
}

function placeCloneAt(clone, targetMinX, targetMinY, rot90, plateIndex1Based) {
  const ob = clone.origWorldBounds;
  const m = clone.origTransform;
  const origW = ob.maxX - ob.minX;
  const origD = ob.maxY - ob.minY;

  let localMinX, localMaxX, localMinY, localMaxY;
  let newM;

  if (!rot90) {
    const dx = targetMinX - ob.minX;
    const dy = targetMinY - ob.minY;
    localMinX = targetMinX;
    localMaxX = targetMinX + origW;
    localMinY = targetMinY;
    localMaxY = targetMinY + origD;

    const worldShiftX = (plateIndex1Based - 1) * BAMBU_PLATE_STRIDE_X;
    newM = [
      m[0], m[1], m[2],
      m[3], m[4], m[5],
      m[6], m[7], m[8],
      m[9] + dx + worldShiftX,
      m[10] + dy,
      m[11]
    ];

    const curLocalMinX = clone.bounds.minX;
    const curLocalMinY = clone.bounds.minY;
    const ldx = targetMinX - curLocalMinX;
    const ldy = targetMinY - curLocalMinY;
    clone.hull = clone.hull.map(p => [p[0] + ldx, p[1] + ldy]);
    clone.footprint.minX += ldx; clone.footprint.maxX += ldx;
    clone.footprint.minY += ldy; clone.footprint.maxY += ldy;
  } else {
    const dx = targetMinX + ob.maxY;
    const dy = targetMinY - ob.minX;
    localMinX = targetMinX;
    localMaxX = targetMinX + origD;
    localMinY = targetMinY;
    localMaxY = targetMinY + origW;

    const worldShiftX = (plateIndex1Based - 1) * BAMBU_PLATE_STRIDE_X;
    newM = [
      -m[1], m[0], m[2],
      -m[4], m[3], m[5],
      -m[7], m[6], m[8],
      -m[10] + dx + worldShiftX,
      m[9] + dy,
      m[11]
    ];

    const curMaxY = clone.bounds.maxY;
    const curMinX = clone.bounds.minX;
    const hdx = targetMinX + curMaxY;
    const hdy = targetMinY - curMinX;
    clone.hull = clone.hull.map(p => [-p[1] + hdx, p[0] + hdy]);
    const oldFootX = clone.footprint.x;
    clone.footprint.x = clone.footprint.y;
    clone.footprint.y = oldFootX;
    clone.footprint.minX = localMinX; clone.footprint.maxX = localMaxX;
    clone.footprint.minY = localMinY; clone.footprint.maxY = localMaxY;
  }

  clone.rotated90 = rot90;
  clone.newTransform = newM;
  clone.bounds.minX = localMinX;
  clone.bounds.maxX = localMaxX;
  clone.bounds.minY = localMinY;
  clone.bounds.maxY = localMaxY;
  clone.size.x = localMaxX - localMinX;
  clone.size.y = localMaxY - localMinY;
}

function optimizePlatesLayout(originalPlates, effCfg, opts) {
  if (opts.strategy === 'keep_original') {
    return originalPlates.map((p, idx) => {
      const clones = p.objects.map(o => {
        const c = cloneObjectForPacking(o);
        placeCloneAt(c, o.bounds.minX, o.bounds.minY, false, idx + 1);
        return c;
      });
      evaluatePlateLayout(clones, effCfg);
      return { id: idx + 1, name: `Platte ${idx + 1}`, thumbnailUrl: null, objects: clones, slice: null };
    });
  }

  const filaments = asArray(getVal(effCfg, 'filament_type'));
  const hasWarpProne = filaments.some(f => /^(ABS|ASA|PC|PA|PETG)/i.test(String(f)));
  const primeEnabled = String(getVal(effCfg, 'prime_tower_enable', '0')) === '1' && filaments.length > 1;
  const primeW = toNum(getVal(effCfg, 'prime_tower_width'), 35);

  // Effektiver Sicherheitsabstand: berücksichtigt Brim-Breite (2× Brim + 1.5 mm) und sequenziellen Druckkopf-Abstand
  const brimType = String(getVal(effCfg, 'brim_type', 'auto_brim'));
  const brimWidth = toNum(getVal(effCfg, 'brim_width'), 5);
  const hasExplicitBrim = brimType !== 'no_brim' && brimType !== 'auto_brim';
  const isSequential = opts.strategy === 'sequential' || String(getVal(effCfg, 'print_sequence', 'by layer')) === 'by object';
  const effectiveGap = Math.max(
    opts.gap,
    hasExplicitBrim ? (brimWidth * 2 + 1.5) : 2.5,
    isSequential ? 48 : 0
  );

  const safeMinY = PURGE_ZONE_Y + 2;
  const safeMaxY = P2S_BED_Y - 4;
  const safeMaxX = P2S_BED_X - 4;

  const primeBox = primeEnabled
    ? { x0: P2S_BED_X - primeW - 14, y0: P2S_BED_Y - primeW - 14, x1: P2S_BED_X, y1: P2S_BED_Y }
    : null;

  const hullAtCandidate = (item, x, y, rot) => {
    if (!rot) {
      const dx = x - item.bounds.minX;
      const dy = y - item.bounds.minY;
      return item.hull.map(p => [p[0] + dx, p[1] + dy]);
    }
    const hdx = x + item.bounds.maxY;
    const hdy = y - item.bounds.minX;
    return item.hull.map(p => [-p[1] + hdx, p[0] + hdy]);
  };

  const overlapsPrimeBox = (x, y, w, d, margin) => {
    if (!primeBox) return false;
    return (x - margin < primeBox.x1 && x + w + margin > primeBox.x0 &&
            y - margin < primeBox.y1 && y + d + margin > primeBox.y0);
  };

  // Packt eine sortierte Liste auf eine oder mehrere Platten mit echtem Convex-Hull-Nesting
  const packOrderedItems = (sortedItems, startPlateId, centerBias) => {
    const platesOut = [];
    let remaining = sortedItems;
    let plateNum = startPlateId;

    while (remaining.length > 0) {
      const notPlaced = [];
      const placedOnThisPlate = [];

      for (const item of remaining) {
        const w0 = item.origWorldBounds.maxX - item.origWorldBounds.minX;
        const d0 = item.origWorldBounds.maxY - item.origWorldBounds.minY;

        const needsAuxMargin = opts.avoidAux && (hasWarpProne || Math.max(w0, d0) > 75);
        const itemMinX = needsAuxMargin ? (AUX_FAN_ZONE_X + 2) : 10;

        const orientations = [{ rot: false, w: w0, d: d0 }];
        if (opts.allowRot && Math.abs(w0 - d0) > 2) {
          orientations.push({ rot: true, w: d0, d: w0 });
        }

        const candidates = [];
        const scanStep = Math.max(2, Math.min(4, Math.floor(effectiveGap / 2)));

        for (const ori of orientations) {
          if (itemMinX + ori.w > safeMaxX || safeMinY + ori.d > safeMaxY) continue;

          // Exakte Tangenten-Koordinaten platzierter Bauteile + Ankerpunkte + feines Nesting-Raster
          const candX = new Set([
            itemMinX,
            Math.max(itemMinX, Math.min(safeMaxX - ori.w, (P2S_BED_X - ori.w) / 2)),
            safeMaxX - ori.w
          ]);
          const candY = new Set([
            safeMinY,
            Math.max(safeMinY, Math.min(safeMaxY - ori.d, (P2S_BED_Y - ori.d) / 2)),
            safeMaxY - ori.d
          ]);

          placedOnThisPlate.forEach(p => {
            if (p.bounds.maxX + effectiveGap <= safeMaxX - ori.w) candX.add(p.bounds.maxX + effectiveGap);
            if (p.bounds.minX - ori.w - effectiveGap >= itemMinX) candX.add(p.bounds.minX - ori.w - effectiveGap);
            if (p.bounds.maxY + effectiveGap <= safeMaxY - ori.d) candY.add(p.bounds.maxY + effectiveGap);
            if (p.bounds.minY - ori.d - effectiveGap >= safeMinY) candY.add(p.bounds.minY - ori.d - effectiveGap);
          });

          for (let gx = itemMinX; gx <= safeMaxX - ori.w; gx += scanStep) candX.add(gx);
          for (let gy = safeMinY; gy <= safeMaxY - ori.d; gy += scanStep) candY.add(gy);

          const xs = Array.from(candX).sort((a, b) => a - b);
          const ys = Array.from(candY).sort((a, b) => a - b);

          for (const y of ys) {
            if (y < safeMinY || y + ori.d > safeMaxY) continue;
            for (const x of xs) {
              if (x < itemMinX || x + ori.w > safeMaxX) continue;
              if (x < CUTTER_ZONE.x1 && y < CUTTER_ZONE.y1) continue;
              if (overlapsPrimeBox(x, y, ori.w, ori.d, effectiveGap / 2)) continue;

              const cx = x + ori.w / 2;
              const cy = y + ori.d / 2;
              let score;
              if (centerBias) {
                score = Math.hypot(cx - 145, cy - 136);
              } else if (isSequential) {
                score = y * 10 + x;
              } else {
                // Kompakt nach vorne-links packen (anschließende Gruppen-Zentrierung rückt das Paket in die Bettmitte)
                score = y * 1.8 + x;
              }

              candidates.push({ x, y, rot: ori.rot, w: ori.w, d: ori.d, score });
            }
          }
        }

        // Nach Score sortieren -> der erste kollisionsfreie Treffer ist global optimal
        candidates.sort((a, b) => a.score - b.score);

        let bestFit = null;
        for (const cand of candidates) {
          let hullOk = true;
          let testHull = null;

          for (const placed of placedOnThisPlate) {
            // Schnelles Bounding-Box-Pruning: bei AABB-Abstand >= effectiveGap ist keine Hull-Prüfung nötig
            const dx = Math.max(0, cand.x - placed.bounds.maxX, placed.bounds.minX - (cand.x + cand.w));
            const dy = Math.max(0, cand.y - placed.bounds.maxY, placed.bounds.minY - (cand.y + cand.d));
            if (Math.hypot(dx, dy) >= effectiveGap) continue;

            // Exakte Convex-Hull-Distanz erlaubt echtes Verschachteln diagonaler/L-förmiger Bauteile
            if (!testHull) testHull = hullAtCandidate(item, cand.x, cand.y, cand.rot);
            if (hullDistance(testHull, placed.hull) < effectiveGap) {
              hullOk = false;
              break;
            }
          }

          if (hullOk) {
            bestFit = cand;
            break;
          }
        }

        if (bestFit) {
          const clone = cloneObjectForPacking(item);
          placeCloneAt(clone, bestFit.x, bestFit.y, bestFit.rot, plateNum);
          placedOnThisPlate.push(clone);
        } else if (placedOnThisPlate.length === 0) {
          // Einzelbauteil größer als sicherer Innenbereich -> mittig platzieren (wird durch evaluatePlateLayout markiert)
          const clone = cloneObjectForPacking(item);
          const fallbackX = Math.max(CUTTER_ZONE.x1 + 1, (P2S_BED_X - w0) / 2);
          const fallbackY = Math.max(safeMinY, (P2S_BED_Y - d0) / 2);
          placeCloneAt(clone, fallbackX, fallbackY, false, plateNum);
          placedOnThisPlate.push(clone);
        } else {
          // Passt nicht kollisionsfrei auf diese Platte -> sauber auf nächste Platte verschieben
          notPlaced.push(item);
        }
      }

      // Gesamte Bauteilgruppe auf der Platte richtung Bett-Mitte zentrieren (unter Wahrung aller Sperrzonen)
      if (placedOnThisPlate.length > 0 && !isSequential) {
        const grpMinX = arrMin(placedOnThisPlate, o => o.bounds.minX);
        const grpMaxX = arrMax(placedOnThisPlate, o => o.bounds.maxX);
        const grpMinY = arrMin(placedOnThisPlate, o => o.bounds.minY);
        const grpMaxY = arrMax(placedOnThisPlate, o => o.bounds.maxY);

        const targetCenterX = opts.avoidAux ? 144 : 128;
        const targetCenterY = 136;
        let shiftX = targetCenterX - (grpMinX + grpMaxX) / 2;
        let shiftY = targetCenterY - (grpMinY + grpMaxY) / 2;

        // Alle individuellen Schutzabstände jedes Bauteils einhalten
        let minAllowedShiftX = -Infinity;
        let maxAllowedShiftX = safeMaxX - grpMaxX;
        let minAllowedShiftY = safeMinY - grpMinY;
        let maxAllowedShiftY = safeMaxY - grpMaxY;

        placedOnThisPlate.forEach(o => {
          const partMinX = (opts.avoidAux && (hasWarpProne || Math.max(o.size.x, o.size.y) > 75))
            ? (AUX_FAN_ZONE_X + 2)
            : 10;
          minAllowedShiftX = Math.max(minAllowedShiftX, partMinX - o.bounds.minX);
        });

        shiftX = Math.max(minAllowedShiftX, Math.min(maxAllowedShiftX, shiftX));
        shiftY = Math.max(minAllowedShiftY, Math.min(maxAllowedShiftY, shiftY));

        if (Math.abs(shiftX) > 0.5 || Math.abs(shiftY) > 0.5) {
          const validShift = placedOnThisPlate.every(o => {
            const nx0 = o.bounds.minX + shiftX;
            const ny0 = o.bounds.minY + shiftY;
            if (nx0 < CUTTER_ZONE.x1 && ny0 < CUTTER_ZONE.y1) return false;
            if (overlapsPrimeBox(nx0, ny0, o.size.x, o.size.y, effectiveGap / 2)) return false;
            return true;
          });
          if (validShift) {
            placedOnThisPlate.forEach(o => {
              placeCloneAt(o, o.bounds.minX + shiftX, o.bounds.minY + shiftY, o.rotated90, plateNum);
            });
          }
        }
      }

      evaluatePlateLayout(placedOnThisPlate, effCfg);
      platesOut.push({
        id: plateNum,
        name: `Platte ${plateNum}`,
        thumbnailUrl: null,
        objects: placedOnThisPlate,
        slice: null
      });

      remaining = notPlaced;
      plateNum++;
    }

    return platesOut;
  };

  // Multi-Start Best-of-3 Bin-Packing: vergleicht verschiedene Sortier-Heuristiken und wählt das beste Layout
  const packItemsOntoPlates = (items, startPlateId = 1, centerBias = false) => {
    if (items.length <= 1) {
      return packOrderedItems([...items], startPlateId, centerBias);
    }

    if (isSequential) {
      // Sequenzieller Druck („Nach Objekt“): zwingend nach aufsteigender Höhe Z sortieren (verhindert X-Achsen-Kollision)
      const seqSorted = [...items].sort((a, b) => {
        if (Math.abs(a.size.z - b.size.z) > 1) return a.size.z - b.size.z;
        return (b.size.x * b.size.y) - (a.size.x * a.size.y);
      });
      return packOrderedItems(seqSorted, startPlateId, false);
    }

    const sorters = [
      // 1. Längste Kante absteigend (Longest Edge First)
      (a, b) => {
        const diff = Math.max(b.size.x, b.size.y) - Math.max(a.size.x, a.size.y);
        return Math.abs(diff) > 3 ? diff : (b.size.x * b.size.y) - (a.size.x * a.size.y);
      },
      // 2. Standfläche absteigend (Largest Area First)
      (a, b) => (b.size.x * b.size.y) - (a.size.x * a.size.y),
      // 3. Umfang absteigend (Perimeter First)
      (a, b) => (b.size.x + b.size.y) - (a.size.x + a.size.y)
    ];

    const scoreSolution = (plates) => {
      let issuesCount = 0;
      let spread = 0;
      plates.forEach(pl => {
        if (!pl.objects.length) return;
        pl.objects.forEach(o => { issuesCount += o.issues.length; });
        const spanX = arrMax(pl.objects, o => o.bounds.maxX) - arrMin(pl.objects, o => o.bounds.minX);
        const spanY = arrMax(pl.objects, o => o.bounds.maxY) - arrMin(pl.objects, o => o.bounds.minY);
        spread += spanX + spanY;
      });
      return plates.length * 10000 + issuesCount * 500 + spread;
    };

    let bestPlates = null;
    let bestCost = Infinity;

    for (const cmp of sorters) {
      const candidatePlates = packOrderedItems([...items].sort(cmp), startPlateId, centerBias);
      const cost = scoreSolution(candidatePlates);
      if (cost < bestCost) {
        bestCost = cost;
        bestPlates = candidatePlates;
      }
    }

    return bestPlates;
  };

  if (opts.strategy === 'fix_in_place') {
    const result = [];
    let nextId = 1;
    for (const p of originalPlates) {
      if (p.objects.length === 0) continue;
      const packed = packItemsOntoPlates(p.objects, nextId, false);
      packed.forEach(pl => {
        result.push(pl);
        nextId++;
      });
    }
    return result.length > 0 ? result : [{ id: 1, name: 'Platte 1', thumbnailUrl: null, objects: [], slice: null }];
  } else {
    const allItems = originalPlates.flatMap(p => p.objects);
    if (allItems.length === 0) {
      return [{ id: 1, name: 'Platte 1', thumbnailUrl: null, objects: [], slice: null }];
    }
    return packItemsOntoPlates(allItems, 1, opts.strategy === 'center_thermal');
  }
}

// --- .3MF & JSON EXPORT ---
// Aenderungen fuer die Export-Datei: { Pfad: Uint8Array | null (= entfernen) }
// Raw-Deflate mit dem Browser-Baustein (WebView/Chrome); null, wenn nicht verfügbar
async function deflateRaw(u8) {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const stream = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch (_) { return null; }
}

async function buildExportReplacements() {
  const enc = new TextEncoder();
  const repl = {};
  const keepLayout = layoutStrategyEl.value === 'keep_original';

  repl['Metadata/project_settings.config'] = enc.encode(JSON.stringify(buildEffectiveSettings(), null, 4));
  repl['Metadata/slice_info.config'] = null;
  if (!keepLayout) {
    appState.rawZip.forEach((relPath) => {
      if (/^Metadata\/plate_\d+\.(json|gcode|png)$/i.test(relPath)) repl[relPath] = null;
    });
  }

  if (appState.rootModelXml) {
    // Nur den <build>-Abschnitt ändern (Item-Transforms) – das (ggf. 80 MB grosse) Mesh bleibt Byte für Byte gleich
    const map = {};
    appState.optimizedPlates.flatMap(p => p.objects).forEach(obj => {
      if (obj.newTransform) map[obj.globalBuildIdx] = formatMatrix(obj.newTransform);
    });
    const rootBytes = await appState.rawZip.file('3D/3dmodel.model').async('uint8array');
    const loc = locateBuild(rootBytes);
    if (!loc) throw new Error('Build-Abschnitt in 3dmodel.model nicht gefunden');
    const newBuild = enc.encode(patchBuildItems(loc.xml, map));
    const out = new Uint8Array(loc.start + newBuild.length + (rootBytes.length - loc.end));
    out.set(rootBytes.subarray(0, loc.start), 0);
    out.set(newBuild, loc.start);
    out.set(rootBytes.subarray(loc.end), loc.start + newBuild.length);
    const defl = await deflateRaw(out);
    repl['3D/3dmodel.model'] = defl ? { deflated: defl, crc: crc32(out), size: out.length } : out;
  }

  if (appState.modelSettingsXml && !keepLayout) {
    const msDoc = new DOMParser().parseFromString(appState.modelSettingsXml, 'application/xml');
    const configEl = msDoc.querySelector('config');
    if (configEl) {
      configEl.querySelectorAll(':scope > plate').forEach(p => p.remove());
      const assembleEl = configEl.querySelector(':scope > assemble');
      appState.optimizedPlates.forEach((plate, idx) => {
        const pEl = msDoc.createElement('plate');
        const addMeta = (parent, k, v) => {
          const m = msDoc.createElement('metadata');
          m.setAttribute('key', k);
          m.setAttribute('value', String(v));
          parent.appendChild(m);
        };
        addMeta(pEl, 'plater_id', idx + 1);
        addMeta(pEl, 'plater_name', '');
        addMeta(pEl, 'locked', 'false');
        plate.objects.forEach(obj => {
          const instEl = msDoc.createElement('model_instance');
          addMeta(instEl, 'object_id', obj.objectId);
          addMeta(instEl, 'instance_id', obj.instanceId);
          if (obj.identifyId) addMeta(instEl, 'identify_id', obj.identifyId);
          pEl.appendChild(instEl);
        });
        if (assembleEl) configEl.insertBefore(pEl, assembleEl); else configEl.appendChild(pEl);
      });
      repl['Metadata/model_settings.config'] = enc.encode(new XMLSerializer().serializeToString(msDoc));
    }
  }
  return repl;
}

// Langsamer Ersatzweg (alles entpacken + neu komprimieren), falls das ZIP nicht direkt gepatcht werden kann
async function buildExportBlobSlow(repl) {
  const outZip = new JSZip();
  const promises = [];
  appState.rawZip.forEach((relPath, zipEntry) => {
    if (zipEntry.dir || Object.prototype.hasOwnProperty.call(repl, relPath)) return;
    promises.push(zipEntry.async('uint8array').then(data => { outZip.file(relPath, data); }));
  });
  await Promise.all(promises);
  for (const k of Object.keys(repl)) {
    if (repl[k] === null) continue;
    if (repl[k].deflated) {
      // Notfallweg: wieder entpacken (selten, nur ohne CompressionStream/ZIP-Patch)
      const ds = new Blob([repl[k].deflated]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      outZip.file(k, new Uint8Array(await new Response(ds).arrayBuffer()));
    } else {
      outZip.file(k, repl[k]);
    }
  }
  return outZip.generateAsync({ type: 'blob', compression: 'DEFLATE' }, (m) => {
    busyText.textContent = `Datei wird komprimiert… ${Math.round(m.percent)} %`;
  });
}

let exporting = false;
async function exportOptimized3mf() {
  if (!appState.is3mf || !appState.rawZip) {
    showNotice('Bitte zuerst eine .3mf-Datei laden.', 'err');
    return;
  }
  if (exporting) return;
  exporting = true;
  try {
    await busy('Optimierte Datei wird erstellt…', 'Änderungen werden in dein Projekt geschrieben');
    const repl = await buildExportReplacements();
    let blob;
    try {
      const res = patchZip(appState.rawBytes, repl);
      blob = new Blob(res.parts, { type: 'application/octet-stream' });
    } catch (e) {
      console.warn('Direktes ZIP-Patchen nicht möglich, nutze den langsamen Weg:', e);
      await busy('Datei wird komprimiert…', 'Das dauert bei großen Dateien etwas');
      blob = await buildExportBlobSlow(repl);
    }
    const baseName = appState.fileName.replace(/\.3mf$/i, '');
    const outName = `${baseName}_P2S_optimiert.3mf`;
    await busy('Datei wird gespeichert…', `${outName} · ${(blob.size / 1048576).toFixed(1)} MB`);
    await triggerDownload(blob, outName);
  } catch (err) {
    console.error(err);
    showNotice('Export fehlgeschlagen: ' + err.message, 'err');
  } finally {
    exporting = false;
    // Nativ (Android) meldet das Ergebnis selbst; im Browser sofort bestätigen
    if (typeof window.P2SNative === 'undefined') showNotice('Datei erstellt – siehe Downloads deines Browsers.', 'ok');
    busyDone();
  }
}

function exportAuditReport() {
  if (!appState.fileName) {
    showNotice('Bitte zuerst eine .3mf- oder JSON-Datei laden.', 'err');
    return;
  }
  const cfg = appState.settings;
  const plates = appState.originalPlates;
  const slicerChecks = buildSlicerChecks(cfg);
  const layoutChecks = plates.flatMap(p => p.objects.flatMap(o => o.issues.map(iss => ({
    level: iss.severity,
    badge: iss.severity === 'crit' ? 'Layout-Fehler' : 'Layout-Hinweis',
    title: `${o.name} (Platte ${p.id})`,
    desc: iss.msg,
    meta: ''
  }))));
  const all = [...layoutChecks, ...slicerChecks];
  const sc = computeAuditScore(all);
  const when = new Date().toLocaleString('de-DE');
  const scoreColor = sc.score >= 85 ? '#10b981' : (sc.score >= 60 ? '#f59e0b' : '#ef4444');
  const group = (title, items) => `
    <h2>${esc(title)}</h2>
    ${items.length === 0 ? '<p class="muted">– keine Befunde –</p>' : items.map(c => `
      <div class="c ${esc(c.level)}">
        <b>[${esc(c.badge)}]</b> <strong>${esc(c.title)}</strong>
        <p>${esc(c.desc)}</p>
        ${c.meta ? `<small>${esc(c.meta)}</small>` : ''}
      </div>`).join('')}
  `;
  const diffRows = appState.paramDiffs.length
    ? `<h2>Optimierungs-Vorschläge (${appState.paramDiffs.filter(d => d.enabled).length} aktiv)</h2>
       <table><tr><th>Parameter</th><th>Alt</th><th>Neu</th><th>Begründung</th></tr>
       ${appState.paramDiffs.map(d => `<tr><td>${esc(d.key)}</td><td>${esc(d.oldDisplay)}</td><td>${esc(d.newDisplay)}</td><td>${esc(d.reason)}</td></tr>`).join('')}</table>`
    : '';
  const doc = `<!DOCTYPE html>
<html lang="de"><head><meta charset="UTF-8"><title>P2S Audit-Report – ${esc(appState.fileName)}</title>
<style>
body{font-family:system-ui,sans-serif;background:#0c0f14;color:#e8ecf4;max-width:900px;margin:2rem auto;padding:0 1rem;line-height:1.5}
h1{font-size:1.4rem}h2{font-size:1.05rem;color:#bae6fd;margin-top:1.6rem;border-bottom:1px solid #2a3242;padding-bottom:.3rem}
.score{font-size:2.2rem;font-weight:800;color:${scoreColor}}
.meta{color:#93a0b8;font-size:.85rem}
.c{background:#141820;border:1px solid #2a3242;border-radius:8px;padding:.6rem .8rem;margin:.5rem 0}
.c.crit{border-left:4px solid #ef4444}.c.warn{border-left:4px solid #f59e0b}.c.ok{border-left:4px solid #10b981}.c.info{border-left:4px solid #38bdf8}
.c p{margin:.25rem 0}small{color:#93a0b8}table{border-collapse:collapse;width:100%;font-size:.85rem}
td,th{border:1px solid #2a3242;padding:.35rem .5rem;text-align:left}.muted{color:#93a0b8}
</style></head><body>
<h1>Bambu Lab P2S – Audit-Report</h1>
<p class="meta">Datei: <strong>${esc(appState.fileName)}</strong> · erstellt am ${esc(when)} · lokal im Browser erzeugt (bambu-p2s-setup-checker)</p>
<p class="score">${sc.score}/100</p>
<p class="meta">${sc.crit} kritisch · ${sc.warn} Hinweise · ${sc.info} Infos · ${plates.length} Platte(n), ${plates.reduce((n, p) => n + p.objects.length, 0)} Bauteil(e)</p>
${group('1. Druckplatten-Layout & Geometrie (P2S)', layoutChecks)}
${group('2. Slicer- & Material-Parameter', slicerChecks)}
${diffRows}
<p class="meta">Report erzeugt mit bambu-p2s-setup-checker – 100 % lokal, keine Daten übertragen.</p>
</body></html>`;
  const baseName = appState.fileName.replace(/\.(3mf|json|config)$/i, '');
  triggerDownload(new Blob([doc], { type: 'text/html' }), `${baseName}_P2S_audit-report.html`);
}

function exportOptimizedJson() {
  const eff = buildEffectiveSettings();
  const blob = new Blob([JSON.stringify(eff, null, 4)], { type: 'application/json' });
  const baseName = appState.fileName.replace(/\.(3mf|json|config)$/i, '');
  triggerDownload(blob, `${baseName}_P2S_project_settings.json`);
}

// Android-App (WebView): Blob-Downloads funktionieren dort nicht – stattdessen über die native Brücke
// (P2SNative) in Etappen speichern. Im Browser: normaler Download per <a download>.
async function saveViaNative(blob, filename) {
  const CHUNK = 3 * 1024 * 1024; // Vielfaches von 3 Byte -> Base64-Teile lassen sich aneinanderhängen
  P2SNative.beginSave(filename, blob.type || 'application/octet-stream');
  for (let off = 0; off < blob.size; off += CHUNK) {
    const buf = new Uint8Array(await blob.slice(off, off + CHUNK).arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    P2SNative.appendChunk(btoa(bin));
  }
  P2SNative.endSave();
}

function triggerDownload(blob, filename) {
  if (typeof window.P2SNative !== 'undefined') {
    return saveViaNative(blob, filename).catch(err => {
      console.error(err);
      showNotice('Speichern fehlgeschlagen: ' + err.message, 'err');
    });
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// --- UI RENDERING ---

function getDisplayedPlates() {
  return appState.layoutView === 'optimized' && appState.optimizedPlates.length > 0
    ? appState.optimizedPlates
    : appState.originalPlates;
}

function renderAll() {
  renderCoach();
  renderPlateTabs();
  renderActivePlate();
  renderRawTable(buildEffectiveSettings(), searchInput.value);
  emptyState.classList.add('hidden');
  resultsEl.classList.remove('hidden');
}

function renderPlateTabs() {
  const plates = getDisplayedPlates();
  if (plates.length <= 1) {
    plateTabs.innerHTML = '';
    return;
  }
  plateTabs.innerHTML = plates.map((p, idx) => `
    <button class="plate-tab ${idx === appState.activePlateIdx ? 'active' : ''}" data-idx="${idx}">
      ${esc(p.name)} (${p.objects.length})
    </button>
  `).join('');
  plateTabs.querySelectorAll('.plate-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      appState.activePlateIdx = parseInt(btn.dataset.idx, 10);
      renderPlateTabs();
      renderActivePlate();
    });
  });
}

function renderActivePlate() {
  const plates = getDisplayedPlates();
  const plate = plates[appState.activePlateIdx];
  if (!plate) return;

  objectCountBadge.textContent = `${plate.objects.length} Bauteil(e)`;

  const cfg = buildEffectiveSettings();
  const filaments = asArray(getVal(cfg, 'filament_type'));
  const primeEnabled = String(getVal(cfg, 'prime_tower_enable', '0')) === '1' && filaments.length > 1;
  const primeTower = primeEnabled
    ? {
        x: toNum(getVal(cfg, 'prime_tower_position_x'), 215),
        y: toNum(getVal(cfg, 'prime_tower_position_y'), 215),
        w: toNum(getVal(cfg, 'prime_tower_width'), 35)
      }
    : null;

  buildPlateViewer.loadSetupPlates({
    fileName: appState.fileName,
    layoutView: appState.layoutView,
    plate,
    primeTower
  });

  if (plate.objects.length === 0) {
    objectsTableBody.innerHTML = `<tr><td colspan="4" style="color:var(--muted);">Keine druckbaren 3D-Objekte auf dieser Platte.</td></tr>`;
  } else {
    const dotColor = { ok: '#10b981', warn: '#f59e0b', crit: '#ef4444' };
    const statusText = { ok: 'OK', warn: 'Hinweis', crit: 'Kritisch' };
    objectsTableBody.innerHTML = plate.objects.map((o, i) => `
      <tr data-row-idx="${i}">
        <td><strong>#${i + 1}</strong> ${esc(o.name)} ${o.rotated90 ? '<span style="color:#c4b5fd;" title="90° gedreht">↻</span>' : ''}</td>
        <td>${o.size.x.toFixed(0)}×${o.size.y.toFixed(0)}×${o.size.z.toFixed(0)}</td>
        <td>${o.bounds.minX.toFixed(0)}, ${o.bounds.minY.toFixed(0)}</td>
        <td><span class="status-dot" style="background:${dotColor[o.severity]}"></span>${statusText[o.severity]}</td>
      </tr>
    `).join('');

    objectsTableBody.querySelectorAll('tr[data-row-idx]').forEach(tr => {
      tr.addEventListener('click', () => {
        const idx = parseInt(tr.dataset.rowIdx, 10);
        buildPlateViewer.selectObjectByIndex(idx);
      });
    });
  }
}

buildPlateViewer.addEventListener('object-selected', (e) => {
  const selIdx = e.detail ? e.detail.index : null;
  objectsTableBody.querySelectorAll('tr[data-row-idx]').forEach(tr => {
    tr.classList.toggle('selected-row', parseInt(tr.dataset.rowIdx, 10) === selIdx);
  });
});

function formatParamCell(key) {
  const entry = resolveKbEntry(key);
  if (entry) {
    return `<span class="param-link" data-kb="${esc(key)}">${esc(key)} <span class="info-tip">i</span></span>`;
  }
  return esc(key);
}

function buildSlicerChecks(cfg) {
  const slicerChecks = [];
  const wallLoops = toNum(getVal(cfg, 'wall_loops'), 2);
  const infillPattern = String(asArray(getVal(cfg, 'sparse_infill_pattern'))[0] || 'unbekannt');
  const infillDensity = toNum(getVal(cfg, 'sparse_infill_density'), 15);
  const bedType = String(getVal(cfg, 'curr_bed_type', 'Unbekannt'));
  const supportEnabled = String(getVal(cfg, 'enable_support', '0')) === '1';
  const supportType = String(getVal(cfg, 'support_type', 'normal(auto)'));
  const supportBuildPlateOnly = String(getVal(cfg, 'support_on_build_plate_only', '0')) === '1';
  const elephantFoot = toNum(getVal(cfg, 'elefant_foot_compensation'), 0);
  const seamPos = String(getVal(cfg, 'seam_position', 'aligned'));
  const filaments = asArray(getVal(cfg, 'filament_type'));
  const filamentProfiles = asArray(getVal(cfg, 'filament_settings_id'));
  const nozzleTypes = asArray(getVal(cfg, 'nozzle_type'));

  const crossingPatterns = ['grid', 'triangles', 'stars', 'cubic'];
  if (crossingPatterns.includes(infillPattern.toLowerCase())) {
    slicerChecks.push({
      level: 'warn',
      badge: 'Infill',
      kbKey: 'sparse_infill_pattern',
      title: `Kreuzendes Infill-Muster (${infillPattern})`,
      desc: 'Bei hohen CoreXY-Geschwindigkeiten rattert die Düse über kreuzende Linien. Der Coach wechselt auf "gyroid" oder "crosshatch".',
      meta: `sparse_infill_pattern = "${infillPattern}"`
    });
  } else {
    slicerChecks.push({
      level: 'ok',
      badge: 'Infill OK',
      kbKey: 'sparse_infill_pattern',
      title: `Kreuzungsfreies Infill-Muster (${infillPattern})`,
      desc: 'Ideal für hohe Druckgeschwindigkeiten ohne Düsen-Kollisionen im Infill.',
      meta: `sparse_infill_pattern = "${infillPattern}"`
    });
  }

  if (wallLoops <= 2 && infillDensity >= 25) {
    slicerChecks.push({
      level: 'warn',
      badge: 'Stabilität',
      kbKey: 'wall_loops',
      title: `Hohes Infill (${infillDensity}%), aber nur ${wallLoops} Wandlinien`,
      desc: 'Für belastbare Teile bringen 4–5 Wandlinien deutlich mehr Festigkeit als hohes Infill.',
      meta: `wall_loops = ${wallLoops}, sparse_infill_density = ${infillDensity}%`
    });
  } else {
    slicerChecks.push({
      level: 'ok',
      badge: 'Struktur',
      kbKey: 'wall_loops',
      title: `${wallLoops} Wandlinien · ${infillDensity}% Infill`,
      desc: wallLoops >= 4 ? 'Sehr gute Auslegung für mechanisch belastbare Bauteile.' : 'Standardwerte (vom Coach nach Material & Zielprofil anpassbar).',
      meta: `wall_loops = ${wallLoops}, sparse_infill_density = ${infillDensity}%`
    });
  }

  const isSmoothPlate = /smooth|high temp|cool plate/i.test(bedType);
  const stickyFilaments = filaments.filter(f => /^(PETG|TPU|PA|PC)/i.test(f));
  if (isSmoothPlate && stickyFilaments.length > 0) {
    slicerChecks.push({
      level: 'crit',
      badge: 'Platten-Schutz',
      kbKey: 'curr_bed_type',
      title: `Glatte Platte (${bedType}) mit ${stickyFilaments.join(', ')}`,
      desc: 'Unbedingt Klebestift oder 3DLac als Trennschicht auftragen, um die Beschichtung nicht abzureißen!',
      meta: `curr_bed_type = "${bedType}"`
    });
  }

  const isSoftNozzle = nozzleTypes.some(n => /stainless|brass/i.test(n));
  const allProfileText = [...filaments, ...filamentProfiles].join(' ');
  if (isSoftNozzle && /(-CF|-GF|carbon|glass|wood|glow|marble|matte|white|weiß)/i.test(allProfileText)) {
    slicerChecks.push({
      level: 'warn',
      badge: 'Düse',
      kbKey: 'nozzle_diameter',
      title: 'Weiche Düse mit abrasivem / pigmentreichem Material',
      desc: 'Gehärtete Stahldüse (Hardened Steel) für CF/GF-, Matt- oder Weiß-Filamente verwenden.',
      meta: `nozzle_type = ${JSON.stringify(nozzleTypes)}`
    });
  }

  if (supportEnabled && (!/tree/i.test(supportType) || !supportBuildPlateOnly)) {
    slicerChecks.push({
      level: 'warn',
      badge: 'Stützen',
      kbKey: 'support_type',
      title: `Stützstrukturen aktiv (${supportType})`,
      desc: '"tree(auto)" + "Nur auf Druckplatte" spart Material und schont Sichtflächen.',
      meta: `support_type = "${supportType}", support_on_build_plate_only = ${supportBuildPlateOnly}`
    });
  }

  if (elephantFoot === 0) {
    slicerChecks.push({
      level: 'warn',
      badge: 'Passform',
      kbKey: 'elefant_foot_compensation',
      title: 'Elefantenfuß-Kompensation steht auf 0 mm',
      desc: '0,15 mm verhindert Übermaß in der ersten Schicht.',
      meta: `elefant_foot_compensation = 0`
    });
  }

  if (seamPos === 'random') {
    slicerChecks.push({
      level: 'warn',
      badge: 'Optik',
      kbKey: 'seam_position',
      title: 'Z-Naht steht auf "random"',
      desc: '"aligned" oder "back" ergibt deutlich sauberere Außenflächen.',
      meta: `seam_position = "random"`
    });
  }


  // Schichthöhe vs. Düsendurchmesser (max. 0,8×Düse)
  const lh = toNum(getVal(cfg, 'layer_height'), 0);
  const nd = toNum(asArray(getVal(cfg, 'nozzle_diameter'))[0], 0.4);
  if (lh > 0 && nd > 0 && lh > 0.8 * nd) {
    slicerChecks.push({
      level: 'warn',
      badge: 'Schichthöhe',
      kbKey: 'layer_height',
      title: `Schichthöhe ${lh} mm liegt über 80 % des Düsendurchmessers (${nd} mm)`,
      desc: 'Zu dicke Schichten gegenüber der Düse verschlechtern Layerhaftung und Oberfläche. Max. 0,8×Düsendurchmesser empfohlen.',
      meta: `layer_height = ${lh}, nozzle_diameter = ${nd}`
    });
  }

  // Max. Volumenstrom-Limit
  const mvsArr = asArray(getVal(cfg, 'filament_max_volumetric_speed', null));
  if (mvsArr.length > 0 && mvsArr.every(v => toNum(v, 0) <= 0)) {
    slicerChecks.push({
      level: 'warn',
      badge: 'Volumenstrom',
      kbKey: 'max_volumetric_speed',
      title: 'Kein max. Volumenstrom-Limit gesetzt (0 mm³/s)',
      desc: 'Ohne Limit kann der Slicer Geschwindigkeiten wählen, die das Hotend nicht sauber schmelzen kann – Unterextrusion bei hohem Speed.',
      meta: `filament_max_volumetric_speed = ${JSON.stringify(mvsArr)}`
    });
  }

  // Flow-Faktor
  const frArr = asArray(getVal(cfg, 'flow_ratio', null));
  if (frArr.length > 0 && frArr.some(v => toNum(v, 1) <= 0)) {
    slicerChecks.push({
      level: 'crit',
      badge: 'Flow',
      kbKey: 'flow_ratio',
      title: 'Flow-Faktor steht auf 0 – keine Extrusion möglich!',
      desc: 'flow_ratio = 0 stoppt den Materialfluss komplett. Flow-Kalibrierung in Bambu Studio prüfen.',
      meta: `flow_ratio = ${JSON.stringify(frArr)}`
    });
  }

  // Retraction
  const rl = getVal(cfg, 'retract_length', getVal(cfg, 'retraction_length', null));
  if (rl !== null && toNum(rl, 1) <= 0) {
    slicerChecks.push({
      level: 'info',
      badge: 'Retraction',
      kbKey: 'retract_length',
      title: 'Retraction-Länge 0 mm',
      desc: 'Ohne Rückzug entstehen bei den meisten Materialien Fäden (Stringing) an Leerfahrten.',
      meta: `retract_length = ${rl}`
    });
  }

  // Temperaturen vs. erkanntes Material
  const det = detectMaterialCategory(cfg);
  const th = MATERIAL_THERMAL[det.code];
  if (th) {
    const nt = toNum(asArray(getVal(cfg, 'nozzle_temperature'))[0], 0);
    const btKey = bedTempKey(cfg, null, false);
    const bt = toNum(asArray(getVal(cfg, btKey))[0], 0);
    const matLabel = det.code.toUpperCase().replace('_', '-');
    if (nt > 0 && (nt < th.nozzle[0] || nt > th.nozzle[1])) {
      slicerChecks.push({
        level: 'warn',
        badge: 'Düsentemp.',
        kbKey: 'nozzle_temperature',
        title: `Düsentemperatur ${nt} °C außerhalb des ${matLabel}-Fensters (${th.nozzle[0]}–${th.nozzle[1]} °C)`,
        desc: 'Zu kalt: schlechte Layerhaftung, Sprödigkeit. Zu heiß: Stringing, Maßabweichungen. Der Optimierer korrigiert materialgerecht.',
        meta: `nozzle_temperature = ${nt}, Material erkannt: ${det.label}`
      });
    }
    if (bt > 0 && (bt < th.bed[0] || bt > th.bed[1])) {
      slicerChecks.push({
        level: 'warn',
        badge: 'Betttemp.',
        kbKey: 'bed_temperature',
        title: `Betttemperatur ${bt} °C außerhalb des ${matLabel}-Fensters (${th.bed[0]}–${th.bed[1]} °C)`,
        desc: 'Zu kalt: schlechte Haftung, Warping. Zu heiß: Elefantenfuß, Ablöseprobleme.',
        meta: `${btKey} = ${bt}, Material erkannt: ${det.label}`
      });
    }
    if (th.enclosure) {
      slicerChecks.push({
        level: 'info',
        badge: 'Gehäuse',
        kbKey: 'chamber_enclosure',
        title: `${det.label}: P2S-Bauraum geschlossen halten`,
        desc: 'Tür zu, Deckel drauf, Bett vorheizen, Bauteil- und Aux-Lüfter aus – gegen Warping und Layer-Splitting.',
        meta: `Material erkannt: ${det.label}`
      });
    }
  }

  return slicerChecks;
}

function renderRawTable(cfg, filter) {
  const q = filter.trim().toLowerCase();
  const entries = Object.entries(cfg)
    .filter(([k, v]) => !q || k.toLowerCase().includes(q) || JSON.stringify(v).toLowerCase().includes(q))
    .slice(0, 250);

  rawTableBody.innerHTML = entries.map(([k, v]) => `
    <tr>
      <td class="mono">${formatParamCell(k)}</td>
      <td class="mono">${esc(typeof v === 'object' ? JSON.stringify(v) : String(v))}</td>
    </tr>
  `).join('');
}
