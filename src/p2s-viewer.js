// --- WEB COMPONENT: <build-plate-viewer> (Embedded & Standalone) ---

class BuildPlateViewer extends HTMLElement {
  static get observedAttributes() {
    return ['bed-width', 'bed-depth', 'preset', 'embedded'];
  }

  static SEVERITY_COLORS = {
    ok:   { fill: '#10b981', stroke: '#10b981' },
    warn: { fill: '#f59e0b', stroke: '#f59e0b' },
    crit: { fill: '#ef4444', stroke: '#ef4444' }
  };

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.state = {
      bedWidth: Number(this.getAttribute('bed-width')) || 256,
      bedDepth: Number(this.getAttribute('bed-depth')) || 256,
      fileName: null,
      layoutView: 'original',
      plate: { id: 1, name: 'Platte 1', thumbnailUrl: null, objects: [] },
      items: [],
      primeTower: null,
      selectedIndex: null,
      layers: {
        hull: true,
        bbox: true,
        dimensions: true,
        exclusions: true,
        thumbnail: true,
        grid: true
      },
      zoom: 1,
      panX: 0,
      panY: 0,
      isPanning: false,
      didPanMove: false,
      panStart: { x: 0, y: 0 }
    };
    this._renderShell();
    this._bindEvents();
    this._renderView();
  }

  loadSetupPlates({ fileName, layoutView, plate, primeTower }) {
    this.state.fileName = fileName || 'projekt.3mf';
    this.state.layoutView = layoutView || 'original';
    this.state.plate = plate || { id: 1, name: 'Platte 1', thumbnailUrl: null, objects: [] };
    this.state.primeTower = primeTower || null;
    this.state.selectedIndex = null;
    this._computeMetrics();
    this._renderView();
  }

  selectObjectByIndex(idx) {
    this.state.selectedIndex = (idx === null || idx === undefined || this.state.selectedIndex === idx) ? null : idx;
    this._renderView();
    this.dispatchEvent(new CustomEvent('object-selected', {
      bubbles: true,
      composed: true,
      detail: { index: this.state.selectedIndex }
    }));
  }

  _computeMetrics() {
    const bw = this.state.bedWidth;
    const bd = this.state.bedDepth;
    const bedArea = bw * bd;
    const objs = this.state.plate.objects || [];

    const items = objs.map((o, idx) => {
      const b = o.bounds;
      const width = Math.max(0.5, b.maxX - b.minX);
      const depth = Math.max(0.5, b.maxY - b.minY);
      const bboxArea = width * depth;
      const hullArea = (o.hull && o.hull.length >= 3)
        ? ViewerGeometry2D.polygonArea(o.hull)
        : bboxArea;
      return {
        index: idx,
        raw: o,
        name: o.name,
        rotated90: !!o.rotated90,
        severity: o.severity || 'ok',
        issues: o.issues || [],
        minX: b.minX,
        maxX: b.maxX,
        minY: b.minY,
        maxY: b.maxY,
        width,
        depth,
        height: o.size ? o.size.z : (b.maxZ - b.minZ),
        hull: o.hull || [],
        bboxArea,
        hullArea,
        minClearance: Infinity,
        colliding: false
      };
    });

    let totalBboxArea = 0;
    let totalHullArea = 0;
    let collisionCount = 0;
    let critCount = 0;
    let warnCount = 0;
    let globalMinGap = Infinity;

    for (let i = 0; i < items.length; i++) {
      totalBboxArea += items[i].bboxArea;
      totalHullArea += items[i].hullArea;
      if (items[i].severity === 'crit') critCount++;
      else if (items[i].severity === 'warn') warnCount++;

      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        const gapX = Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX));
        const gapY = Math.max(0, Math.max(a.minY - b.maxY, b.minY - a.maxY));
        const gap = Math.hypot(gapX, gapY);

        let overlap = false;
        if (gap === 0) {
          if (a.hull.length >= 3 && b.hull.length >= 3) {
            overlap = ViewerGeometry2D.polygonsIntersect(a.hull, b.hull);
          } else {
            overlap = true;
          }
        }
        if (overlap) {
          a.colliding = true;
          b.colliding = true;
          a.minClearance = 0;
          b.minClearance = 0;
          collisionCount++;
          globalMinGap = 0;
        } else {
          a.minClearance = Math.min(a.minClearance, gap);
          b.minClearance = Math.min(b.minClearance, gap);
          globalMinGap = Math.min(globalMinGap, gap);
        }
      }
    }

    this.state.items = items;
    this.state.metrics = {
      partCount: items.length,
      totalBboxArea,
      totalHullArea,
      bboxUtilPct: bedArea > 0 ? (totalBboxArea / bedArea) * 100 : 0,
      hullUtilPct: bedArea > 0 ? (totalHullArea / bedArea) * 100 : 0,
      collisionCount,
      critCount,
      warnCount,
      globalMinGap
    };
  }

  _renderShell() {
    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
          color: #e8ecf4;
        }
        .viewer-shell {
          background: #10141c;
          border: 1px solid #2a3242;
          border-radius: 10px;
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }
        .viewer-toolbar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
          padding: 7px 9px;
          background: #181e29;
          border-bottom: 1px solid #2a3242;
        }
        .layer-pills {
          display: flex;
          flex-wrap: wrap;
          gap: 4px;
        }
        button.v-btn {
          background: #222937;
          color: #93a0b8;
          border: 1px solid #2e384b;
          border-radius: 5px;
          padding: 3px 7px;
          font-size: 11px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.12s;
        }
        button.v-btn:hover {
          color: #e8ecf4;
          border-color: #475569;
        }
        button.v-btn.active {
          background: rgba(0, 174, 66, 0.16);
          border-color: rgba(0, 174, 66, 0.55);
          color: #6ee7b7;
        }
        button.v-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }
        .stage {
          position: relative;
          width: 100%;
          aspect-ratio: 1 / 1;
          background: radial-gradient(circle at center, #171d29 0%, #0e1219 100%);
          overflow: hidden;
          user-select: none;
        }
        svg#bedSvg {
          width: 100%;
          height: 100%;
          display: block;
          cursor: grab;
        }
        svg#bedSvg:active { cursor: grabbing; }
        .hud-coords {
          position: absolute;
          left: 8px;
          bottom: 8px;
          background: rgba(15, 19, 28, 0.86);
          border: 1px solid #2a3242;
          border-radius: 5px;
          padding: 2px 7px;
          font-size: 10.5px;
          color: #93a0b8;
          font-variant-numeric: tabular-nums;
          pointer-events: none;
        }
        .zoom-bar {
          position: absolute;
          right: 8px;
          bottom: 8px;
          display: flex;
          gap: 3px;
        }
        .kpi-strip {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 6px;
          padding: 8px;
          background: #141820;
          border-top: 1px solid #2a3242;
        }
        @media (max-width: 520px) {
          .kpi-strip { grid-template-columns: repeat(2, 1fr); }
        }
        .kpi-box {
          background: #1b212c;
          border: 1px solid #2a3242;
          border-radius: 6px;
          padding: 5px 7px;
        }
        .kpi-lbl {
          font-size: 10px;
          color: #93a0b8;
        }
        .kpi-val {
          font-size: 12.5px;
          font-weight: 700;
          margin-top: 1px;
          font-variant-numeric: tabular-nums;
        }
        .kpi-sub {
          font-size: 9.5px;
          color: #93a0b8;
        }
        .legend-mini {
          display: flex;
          flex-wrap: wrap;
          gap: 8px 12px;
          padding: 6px 9px;
          background: #12161f;
          border-top: 1px solid #2a3242;
          font-size: 10.5px;
          color: #93a0b8;
        }
        .legend-mini span {
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .dot {
          width: 8px;
          height: 8px;
          border-radius: 2px;
          display: inline-block;
        }
      </style>

      <div class="viewer-shell">
        <div class="viewer-toolbar">
          <div class="layer-pills">
            <button class="v-btn active" data-layer="hull">Kontur</button>
            <button class="v-btn active" data-layer="bbox">BBox</button>
            <button class="v-btn active" data-layer="dimensions">Maße</button>
            <button class="v-btn active" data-layer="exclusions">P2S-Zonen</button>
            <button class="v-btn active" data-layer="thumbnail" id="btnThumbLayer">Vorschau</button>
          </div>
          <button class="v-btn" id="btnSvgExport" title="Druckbett als SVG speichern">SVG ↓</button>
        </div>

        <div class="stage" id="stage">
          <svg id="bedSvg" xmlns="http://www.w3.org/2000/svg"></svg>
          <div class="hud-coords" id="hudCoords">Cursor: – , – mm | (0,0) unten links</div>
          <div class="zoom-bar">
            <button class="v-btn" id="btnZoomOut">−</button>
            <button class="v-btn" id="btnZoomReset">100%</button>
            <button class="v-btn" id="btnZoomIn">+</button>
          </div>
        </div>

        <div class="kpi-strip">
          <div class="kpi-box">
            <div class="kpi-lbl">Flächennutzung</div>
            <div class="kpi-val" id="kpiUtil">0.0 %</div>
            <div class="kpi-sub" id="kpiUtilSub">BBox: 0.0 %</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-lbl">Belegte Fläche</div>
            <div class="kpi-val" id="kpiArea">0.0 cm²</div>
            <div class="kpi-sub">von 655.4 cm²</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-lbl">Min. Abstand</div>
            <div class="kpi-val" id="kpiGap">–</div>
            <div class="kpi-sub">Teile-Clearance</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-lbl">Platten-Status</div>
            <div class="kpi-val" id="kpiStatus">–</div>
            <div class="kpi-sub" id="kpiStatusSub">Prüfung</div>
          </div>
        </div>

        <div class="legend-mini">
          <span><i class="dot" style="background:#10b981;"></i> OK</span>
          <span><i class="dot" style="background:#f59e0b;"></i> Hinweis / Aux-Zone</span>
          <span><i class="dot" style="background:#ef4444;"></i> Kollision / Sperrzone</span>
          <span><i class="dot" style="background:#38bdf8;"></i> Aux-Lüfter &amp; Purge</span>
        </div>
      </div>
    `;
  }

  _bindEvents() {
    const sr = this.shadowRoot;
    const svg = sr.getElementById('bedSvg');
    const stage = sr.getElementById('stage');

    sr.querySelectorAll('[data-layer]').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-layer');
        this.state.layers[key] = !this.state.layers[key];
        btn.classList.toggle('active', this.state.layers[key]);
        this._renderView();
      });
    });

    sr.getElementById('btnZoomIn').addEventListener('click', () => {
      this.state.zoom = Math.min(6, this.state.zoom * 1.25);
      this._renderView();
    });
    sr.getElementById('btnZoomOut').addEventListener('click', () => {
      this.state.zoom = Math.max(0.5, this.state.zoom / 1.25);
      this._renderView();
    });
    sr.getElementById('btnZoomReset').addEventListener('click', () => {
      this.state.zoom = 1;
      this.state.panX = 0;
      this.state.panY = 0;
      this._renderView();
    });

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      this.state.zoom = Math.min(6, Math.max(0.5, this.state.zoom * factor));
      this._renderView();
    }, { passive: false });

    svg.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-part-idx]')) return;
      this.state.isPanning = true;
      this.state.didPanMove = false;
      this.state.panStart = { x: e.clientX - this.state.panX, y: e.clientY - this.state.panY };
      svg.setPointerCapture(e.pointerId);
    });

    svg.addEventListener('pointermove', (e) => {
      this._updateHud(e);
      if (!this.state.isPanning) return;
      const nextPanX = e.clientX - this.state.panStart.x;
      const nextPanY = e.clientY - this.state.panStart.y;
      if (Math.hypot(nextPanX - this.state.panX, nextPanY - this.state.panY) > 2) {
        this.state.didPanMove = true;
      }
      this.state.panX = nextPanX;
      this.state.panY = nextPanY;
      this._renderView();
    });

    svg.addEventListener('pointerup', () => {
      if (this.state.isPanning && !this.state.didPanMove && this.state.selectedIndex !== null) {
        this.selectObjectByIndex(null);
      }
      this.state.isPanning = false;
    });

    sr.getElementById('btnSvgExport').addEventListener('click', () => {
      const source = new XMLSerializer().serializeToString(svg);
      const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(this.state.fileName || 'p2s-platte').replace(/\.3mf$/i, '')}-${this.state.layoutView}-platte-${this.state.plate.id || 1}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  _updateHud(e) {
    const svg = this.shadowRoot.getElementById('bedSvg');
    const hud = this.shadowRoot.getElementById('hudCoords');
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const pad = 22;
    const bw = this.state.bedWidth;
    const bd = this.state.bedDepth;
    const vbW = bw + pad * 2;
    const vbH = bd + pad * 2;
    const scale = Math.min(rect.width / vbW, rect.height / vbH);
    const offsetX = (rect.width - vbW * scale) / 2;
    const offsetY = (rect.height - vbH * scale) / 2;
    const svgX = (e.clientX - rect.left - offsetX) / scale;
    const svgY = (e.clientY - rect.top - offsetY) / scale;
    const cx = vbW / 2;
    const cy = vbH / 2;
    const worldX = (svgX - cx - this.state.panX * 0.45) / this.state.zoom + cx;
    const worldY = (svgY - cy - this.state.panY * 0.45) / this.state.zoom + cy;
    const bedX = worldX - pad;
    const bedY = bd - (worldY - pad);

    if (bedX >= 0 && bedX <= bw && bedY >= 0 && bedY <= bd) {
      hud.textContent = `Cursor: X ${bedX.toFixed(1)} mm , Y ${bedY.toFixed(1)} mm`;
    } else {
      hud.textContent = `Cursor: außerhalb (${bedX.toFixed(0)}, ${bedY.toFixed(0)} mm)`;
    }
  }

  _renderView() {
    const sr = this.shadowRoot;
    const bw = this.state.bedWidth;
    const bd = this.state.bedDepth;
    const pad = 22;
    const vbW = bw + pad * 2;
    const vbH = bd + pad * 2;
    const cx = vbW / 2;
    const cy = vbH / 2;

    sr.getElementById('btnZoomReset').textContent = `${Math.round(this.state.zoom * 100)}%`;

    const hasThumb = !!(this.state.plate.thumbnailUrl && this.state.layoutView === 'original');
    const thumbBtn = sr.getElementById('btnThumbLayer');
    thumbBtn.disabled = !hasThumb;
    thumbBtn.title = hasThumb ? 'Bambu-Vorschaubild ein-/ausblenden' : 'Nur in der Original-Ansicht verfügbar';

    const svg = sr.getElementById('bedSvg');
    svg.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);

    const toSvgX = (x) => pad + x;
    const toSvgY = (y) => pad + (bd - y);

    let gridSvg = '';
    if (this.state.layers.grid) {
      for (let g = 0; g <= bw; g += 16) {
        const major = g % 64 === 0 || g === bw;
        const stroke = major ? 'rgba(255,255,255,0.13)' : 'rgba(255,255,255,0.045)';
        gridSvg += `<line x1="${toSvgX(g)}" y1="${pad}" x2="${toSvgX(g)}" y2="${pad + bd}" stroke="${stroke}" stroke-width="${major ? 0.5 : 0.3}" />`;
        gridSvg += `<line x1="${pad}" y1="${toSvgY(g)}" x2="${pad + bw}" y2="${toSvgY(g)}" stroke="${stroke}" stroke-width="${major ? 0.5 : 0.3}" />`;
        if (major) {
          gridSvg += `<text x="${toSvgX(g)}" y="${pad + bd + 9}" fill="#6e7a90" font-size="6" text-anchor="middle">${g}</text>`;
          gridSvg += `<text x="${pad - 4}" y="${toSvgY(g) + 2}" fill="#6e7a90" font-size="6" text-anchor="end">${g}</text>`;
        }
      }
    }

    let thumbSvg = '';
    if (this.state.layers.thumbnail && hasThumb) {
      thumbSvg = `<image href="${this.state.plate.thumbnailUrl}" x="${pad}" y="${pad}" width="${bw}" height="${bd}" opacity="0.32" preserveAspectRatio="xMidYMid slice" />`;
    }

    let zonesSvg = '';
    if (this.state.layers.exclusions) {
      zonesSvg += `<rect x="${toSvgX(0)}" y="${pad}" width="${AUX_FAN_ZONE_X}" height="${bd}" fill="rgba(56, 189, 248, 0.08)" stroke="rgba(56, 189, 248, 0.38)" stroke-width="0.55" stroke-dasharray="3,2" />`;
      zonesSvg += `<text x="${toSvgX(4.5)}" y="${pad + bd / 2}" fill="rgba(125, 211, 252, 0.8)" font-size="5.8" transform="rotate(-90 ${toSvgX(4.5)} ${pad + bd / 2})" text-anchor="middle">AUX-LÜFTER ZONE</text>`;

      zonesSvg += `<rect x="${toSvgX(0)}" y="${toSvgY(PURGE_ZONE_Y)}" width="${bw}" height="${PURGE_ZONE_Y}" fill="rgba(245, 158, 11, 0.10)" stroke="rgba(245, 158, 11, 0.42)" stroke-width="0.55" stroke-dasharray="3,2" />`;
      zonesSvg += `<text x="${toSvgX(142)}" y="${toSvgY(5.5)}" fill="rgba(253, 224, 71, 0.82)" font-size="5.6" text-anchor="middle">VORNE · PURGE / KALIBRIERUNG</text>`;

      zonesSvg += `<rect x="${toSvgX(0)}" y="${toSvgY(CUTTER_ZONE.y1)}" width="${CUTTER_ZONE.x1}" height="${CUTTER_ZONE.y1}" fill="url(#hatchCrit)" stroke="rgba(239, 68, 68, 0.72)" stroke-width="0.7" />`;
      zonesSvg += `<text x="${toSvgX(14)}" y="${toSvgY(15)}" fill="#fca5a5" font-size="4.8" text-anchor="middle">CUTTER</text>`;
      zonesSvg += `<text x="${toSvgX(14)}" y="${toSvgY(9)}" fill="#fca5a5" font-size="4.8" text-anchor="middle">SPERRE</text>`;

      if (this.state.primeTower) {
        const { x, y, w } = this.state.primeTower;
        zonesSvg += `<rect x="${toSvgX(x - w / 2)}" y="${toSvgY(y + w / 2)}" width="${w}" height="${w}" fill="rgba(168, 85, 247, 0.22)" stroke="#c084fc" stroke-width="0.75" stroke-dasharray="2,2" />`;
        zonesSvg += `<text x="${toSvgX(x)}" y="${toSvgY(y)}" fill="#e9d5ff" font-size="5" text-anchor="middle">PRIME TOWER</text>`;
      }
    }

    const itemsSvg = this.state.items.map((item) => {
      const isSel = this.state.selectedIndex === item.index;
      const col = BuildPlateViewer.SEVERITY_COLORS[item.severity] || BuildPlateViewer.SEVERITY_COLORS.ok;
      const stroke = isSel ? '#ffffff' : col.stroke;
      const strokeW = isSel ? 1.5 : 1.05;

      const bx = toSvgX(item.minX);
      const by = toSvgY(item.maxY);
      const midX = toSvgX((item.minX + item.maxX) / 2);
      const midY = toSvgY((item.minY + item.maxY) / 2);

      let hullMarkup = '';
      if (this.state.layers.hull && item.hull.length >= 3) {
        const pts = item.hull.map(p => `${toSvgX(p[0]).toFixed(2)},${toSvgY(p[1]).toFixed(2)}`).join(' ');
        hullMarkup = `<polygon points="${pts}" fill="${col.fill}" fill-opacity="${isSel ? 0.46 : 0.34}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" />`;
      }

      let bboxMarkup = '';
      if (this.state.layers.bbox || !hullMarkup) {
        const dash = hullMarkup && this.state.layers.hull ? 'stroke-dasharray="2,1.5"' : '';
        bboxMarkup = `<rect x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${item.width.toFixed(2)}" height="${item.depth.toFixed(2)}" fill="${hullMarkup ? 'none' : col.fill}" fill-opacity="${hullMarkup ? 0 : 0.34}" stroke="${stroke}" stroke-width="${hullMarkup ? 0.55 : strokeW}" opacity="${hullMarkup ? 0.78 : 1}" ${dash} />`;
      }

      let dimMarkup = '';
      if (this.state.layers.dimensions && (item.width >= 18 || isSel)) {
        dimMarkup = `<text x="${midX.toFixed(2)}" y="${(by - 2).toFixed(2)}" fill="#cbd5e1" font-size="5" font-family="monospace" text-anchor="middle" pointer-events="none">${item.width.toFixed(1)}×${item.depth.toFixed(1)}</text>`;
      }

      const rotMark = item.rotated90 ? '↻' : '';
      const labelMarkup = `
        <text x="${midX.toFixed(2)}" y="${(midY + 2.2).toFixed(2)}" fill="#ffffff" font-size="6.8" font-weight="bold" text-anchor="middle" paint-order="stroke" stroke="#0f172a" stroke-width="1.4" pointer-events="none">#${item.index + 1}${rotMark}</text>
      `;

      return `<g data-part-idx="${item.index}" style="cursor:pointer;">${bboxMarkup}${hullMarkup}${dimMarkup}${labelMarkup}</g>`;
    }).join('');

    const transform = `translate(${this.state.panX * 0.45} ${this.state.panY * 0.45}) translate(${cx} ${cy}) scale(${this.state.zoom}) translate(${-cx} ${-cy})`;

    svg.innerHTML = `
      <defs>
        <pattern id="hatchCrit" width="4" height="4" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
          <line x1="0" y1="0" x2="0" y2="4" stroke="#ef4444" stroke-width="1.2" stroke-opacity="0.45" />
        </pattern>
      </defs>
      <g transform="${transform}">
        <rect x="${pad}" y="${pad}" width="${bw}" height="${bd}" fill="#121722" stroke="#475569" stroke-width="1.1" />
        ${thumbSvg}
        ${gridSvg}
        ${zonesSvg}
        ${itemsSvg}
        <circle cx="${pad}" cy="${pad + bd}" r="2" fill="#00ae42" />
        <text x="${pad + bw / 2}" y="${pad + bd + 17}" fill="#94a3b8" font-size="6" font-weight="600" letter-spacing="1" text-anchor="middle">BAMBU LAB P2S · VORNE (${bw} × ${bd} mm)</text>
      </g>
    `;

    // Hover Tooltip & Klick-Selektion an Host-Tooltip anbinden
    svg.querySelectorAll('[data-part-idx]').forEach(el => {
      const idx = parseInt(el.getAttribute('data-part-idx'), 10);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.selectObjectByIndex(idx);
      });
      el.addEventListener('mousemove', (e) => {
        const item = this.state.items[idx];
        if (!item || typeof tooltip === 'undefined') return;
        const issuesHtml = item.issues.length
          ? `<div style="margin-top:4px;color:#fcd34d;">• ${item.issues.map(i => esc(i.msg)).join('<br>• ')}</div>`
          : `<div style="margin-top:4px;color:#6ee7b7;">Platzierung unkritisch</div>`;
        const gapStr = Number.isFinite(item.minClearance) ? `${item.minClearance.toFixed(1)} mm` : 'Einzelteil';
        tooltip.innerHTML = `
          <strong>#${idx + 1} ${esc(item.name)}</strong>${item.rotated90 ? ' (90° gedreht)' : ''}<br/>
          Maße: ${item.width.toFixed(1)} × ${item.depth.toFixed(1)} × ${item.height.toFixed(1)} mm<br/>
          Position: X=${item.minX.toFixed(1)}..${item.maxX.toFixed(1)}, Y=${item.minY.toFixed(1)}..${item.maxY.toFixed(1)}<br/>
          Konturfläche: ${(item.hullArea / 100).toFixed(2)} cm² · Abstand: ${gapStr}
          ${issuesHtml}
        `;
        tooltip.style.left = (e.clientX + 14) + 'px';
        tooltip.style.top = (e.clientY + 14) + 'px';
        tooltip.classList.remove('hidden');
      });
      el.addEventListener('mouseleave', () => {
        if (typeof tooltip !== 'undefined') tooltip.classList.add('hidden');
      });
    });

    // KPI-Leiste aktualisieren
    const m = this.state.metrics || { partCount: 0, hullUtilPct: 0, bboxUtilPct: 0, totalHullArea: 0, globalMinGap: Infinity, critCount: 0, warnCount: 0 };
    sr.getElementById('kpiUtil').textContent = `${m.hullUtilPct.toFixed(1)} %`;
    sr.getElementById('kpiUtilSub').textContent = `BBox: ${m.bboxUtilPct.toFixed(1)} %`;
    sr.getElementById('kpiArea').textContent = `${(m.totalHullArea / 100).toFixed(1)} cm²`;
    sr.getElementById('kpiGap').textContent = m.partCount <= 1 ? '–' : `${m.globalMinGap.toFixed(1)} mm`;

    const stEl = sr.getElementById('kpiStatus');
    const stSub = sr.getElementById('kpiStatusSub');
    if (m.partCount === 0) {
      stEl.textContent = 'Leer';
      stEl.style.color = '#93a0b8';
      stSub.textContent = 'Keine Teile';
    } else if (m.critCount > 0) {
      stEl.textContent = 'Kritisch';
      stEl.style.color = '#ef4444';
      stSub.textContent = `${m.critCount} Konflikt(e)`;
    } else if (m.warnCount > 0) {
      stEl.textContent = 'Hinweis';
      stEl.style.color = '#f59e0b';
      stSub.textContent = `${m.warnCount} Warnung(en)`;
    } else {
      stEl.textContent = 'Druckbereit';
      stEl.style.color = '#10b981';
      stSub.textContent = 'Alle Zonen OK';
    }
  }
}

customElements.define('build-plate-viewer', BuildPlateViewer);
