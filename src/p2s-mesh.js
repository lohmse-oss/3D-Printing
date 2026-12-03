/*
 * p2s-mesh.js – schneller Vertex-Scanner fuer 3MF-Modelldateien (ohne DOM).
 *
 * scanMeshXml() ist bewusst vollstaendig selbststaendig (keine Abhaengigkeiten ausserhalb der
 * Funktion), damit es per Function.prototype.toString() in einen Web Worker eingebettet werden
 * kann – das Tool bleibt eine einzelne HTML-Datei. Es ersetzt den DOMParser, der bei 80-MB-Meshes
 * den Main-Thread blockiert (und im Worker nicht verfuegbar ist).
 *
 * Eingabe : Uint8Array/ArrayBuffer oder String mit dem Inhalt der .model-Datei
 * Ausgabe : { objects: { [id]: { pts: Float64Array([x,y,z,...]), total: Anzahl Vertices,
 *             volume: Volumen mm³, area: Oberflaeche mm²,
 *             meshCheck: { triangles, openEdges, nonManifoldEdges } (null bei > 4 Mio. Dreiecken),
 *             normals: Float32Array([nx,ny,nz,flaeche, ...]) – Oberflaechenflaeche nach Richtung (Würfel-Raster
 *               6x24x24 Zellen, mittlere Normale je Zelle, nach aussen gerichtet) fuer die Flanken-Analyse,
 *             comps: [{ objectid, path, transform }] } } }
 * pts enthaelt eine gleichmaessige Stichprobe (<= maxPts) PLUS die 6 Extrempunkte
 * (min/max X, Y, Z) – dadurch ist die Bounding-Box exakt, auch bei Stichprobe.
 */
'use strict';

function scanMeshXml(input, maxPts) {
  maxPts = maxPts || 15000;
  var xml = typeof input === 'string' ? input : new TextDecoder('utf-8').decode(input);
  var objects = {};
  var objRe = /<object\b([^>]*)>/g;
  var m;

  function attr(s, name) {
    var r = new RegExp('(?:^|\\s)' + name + '="([^"]*)"').exec(s);
    return r ? r[1] : '';
  }

  while ((m = objRe.exec(xml)) !== null) {
    if (m[1].charAt(m[1].length - 1) === '/') continue; // leeres <object .../>
    var id = attr(m[1], 'id');
    var start = objRe.lastIndex;
    var end = xml.indexOf('</object>', start);
    if (end < 0) end = xml.length;
    var body = xml.substring(start, end);
    objRe.lastIndex = end;

    // 1) Vertices zaehlen (indexOf ist deutlich schneller als Regex)
    var total = 0, pos = body.indexOf('<vertex ');
    while (pos >= 0) { total++; pos = body.indexOf('<vertex ', pos + 8); }
    var step = total > maxPts ? Math.ceil(total / maxPts) : 1;

    // 2) Alle Vertices lesen: Stichprobe + exakte Extrempunkte
    var allV = new Float64Array(total * 3);
    var pts = [];
    var ext = [null, null, null, null, null, null]; // minX,maxX,minY,maxY,minZ,maxZ
    var vRe = /<vertex\s+x="([^"]*)"\s+y="([^"]*)"\s+z="([^"]*)"/g;
    var i = 0, vm, seen = 0;
    var generic = false;
    while ((vm = vRe.exec(body)) !== null) {
      seen++;
      var x = +vm[1], y = +vm[2], z = +vm[3];
      if (seen <= total) { allV[(seen - 1) * 3] = x; allV[(seen - 1) * 3 + 1] = y; allV[(seen - 1) * 3 + 2] = z; }
      if (i % step === 0) pts.push(x, y, z);
      if (ext[0] === null || x < ext[0][0]) ext[0] = [x, y, z];
      if (ext[1] === null || x > ext[1][0]) ext[1] = [x, y, z];
      if (ext[2] === null || y < ext[2][1]) ext[2] = [x, y, z];
      if (ext[3] === null || y > ext[3][1]) ext[3] = [x, y, z];
      if (ext[4] === null || z < ext[4][2]) ext[4] = [x, y, z];
      if (ext[5] === null || z > ext[5][2]) ext[5] = [x, y, z];
      i++;
    }
    if (seen < total) generic = true;
    if (generic) { // abweichende Attribut-Reihenfolge -> langsamer Fallback
      pts = []; ext = [null, null, null, null, null, null]; i = 0;
      var gRe = /<vertex\b([^>]*)>/g, gm;
      while ((gm = gRe.exec(body)) !== null) {
        var x2 = +attr(gm[1], 'x'), y2 = +attr(gm[1], 'y'), z2 = +attr(gm[1], 'z');
        if (i < total) { allV[i * 3] = x2; allV[i * 3 + 1] = y2; allV[i * 3 + 2] = z2; }
        if (i % step === 0) pts.push(x2, y2, z2);
        if (ext[0] === null || x2 < ext[0][0]) ext[0] = [x2, y2, z2];
        if (ext[1] === null || x2 > ext[1][0]) ext[1] = [x2, y2, z2];
        if (ext[2] === null || y2 < ext[2][1]) ext[2] = [x2, y2, z2];
        if (ext[3] === null || y2 > ext[3][1]) ext[3] = [x2, y2, z2];
        if (ext[4] === null || z2 < ext[4][2]) ext[4] = [x2, y2, z2];
        if (ext[5] === null || z2 > ext[5][2]) ext[5] = [x2, y2, z2];
        i++;
      }
    }
    for (var e = 0; e < 6; e++) if (ext[e]) pts.push(ext[e][0], ext[e][1], ext[e][2]);

    // 2b) Volumen (vorzeichenbehaftet) und Oberflaeche aus den Dreiecken
    var volume = 0, area = 0;
    var triIdx = [];   // Dreiecksindizes fuer die Mesh-Pruefung
    var meshCheck = null;
    var NG = 24, cellN = NG * NG * 6, orient = 1;
    var cA = new Float64Array(cellN), cX = new Float64Array(cellN), cY = new Float64Array(cellN), cZ = new Float64Array(cellN);
    var tStart = body.indexOf('<triangles');
    if (tStart >= 0 && total > 0) {
      var tRe = /<triangle\s+v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"/g, tm;
      tRe.lastIndex = tStart;
      while ((tm = tRe.exec(body)) !== null) {
        var a = +tm[1] * 3, b = +tm[2] * 3, c = +tm[3] * 3;
        if (a >= allV.length || b >= allV.length || c >= allV.length) continue;
        triIdx.push(a / 3, b / 3, c / 3);
        var ax = allV[a], ay = allV[a + 1], az = allV[a + 2];
        var bx = allV[b], by = allV[b + 1], bz = allV[b + 2];
        var cx = allV[c], cy = allV[c + 1], cz = allV[c + 2];
        var cxp = by * cz - bz * cy, cyp = bz * cx - bx * cz, czp = bx * cy - by * cx;
        volume += ax * cxp + ay * cyp + az * czp;
        var ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        var nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
        area += nl;
        if (nl > 0) { // Fläche nach Normalenrichtung einsortieren (Würfel-Raster: dominante Achse + 2 Koordinaten)
          var anx = Math.abs(nx), any = Math.abs(ny), anz = Math.abs(nz), face, su, sv, dd;
          if (anx >= any && anx >= anz) { face = nx > 0 ? 0 : 1; su = ny; sv = nz; dd = anx; }
          else if (any >= anz) { face = ny > 0 ? 2 : 3; su = nx; sv = nz; dd = any; }
          else { face = nz > 0 ? 4 : 5; su = nx; sv = ny; dd = anz; }
          var iu = Math.min(NG - 1, Math.floor((su / dd * 0.5 + 0.5) * NG)), iv = Math.min(NG - 1, Math.floor((sv / dd * 0.5 + 0.5) * NG));
          var ci = (face * NG + iu) * NG + iv, wa = nl / 2;
          cA[ci] += wa; cX[ci] += nx / nl * wa; cY[ci] += ny / nl * wa; cZ[ci] += nz / nl * wa;
        }
      }
      orient = volume < 0 ? -1 : 1; // umgekehrte Dreiecksreihenfolge -> Normalen nach aussen drehen
      volume = Math.abs(volume) / 6;
      area = area / 2;

      // Mesh-Pruefung: Kanten nach dem Verschweissen gleicher Eckpunkte (1e-4 mm) zaehlen.
      // 1 Dreieck an einer Kante = offene Kante, > 2 = nicht-mannigfaltig (wie Slicer sie melden).
      if (triIdx.length > 0 && triIdx.length / 3 <= 4000000) {
        var qv = new Int32Array(total * 3), order = new Uint32Array(total);
        for (var vi = 0; vi < total; vi++) {
          qv[vi * 3] = Math.round(allV[vi * 3] * 1e4); qv[vi * 3 + 1] = Math.round(allV[vi * 3 + 1] * 1e4); qv[vi * 3 + 2] = Math.round(allV[vi * 3 + 2] * 1e4);
          order[vi] = vi;
        }
        order.sort(function (p, q) {
          return (qv[p * 3] - qv[q * 3]) || (qv[p * 3 + 1] - qv[q * 3 + 1]) || (qv[p * 3 + 2] - qv[q * 3 + 2]);
        });
        var weld = new Uint32Array(total), wid = 0;
        for (var oi = 0; oi < total; oi++) {
          var cur = order[oi];
          if (oi > 0) {
            var prev = order[oi - 1];
            if (qv[cur * 3] !== qv[prev * 3] || qv[cur * 3 + 1] !== qv[prev * 3 + 1] || qv[cur * 3 + 2] !== qv[prev * 3 + 2]) wid++;
          }
          weld[cur] = wid;
        }
        var nW = wid + 1, nT = triIdx.length / 3;
        var ekeys = new Float64Array(nT * 3), en = 0;
        for (var ti = 0; ti < nT; ti++) {
          var w0 = weld[triIdx[ti * 3]], w1 = weld[triIdx[ti * 3 + 1]], w2 = weld[triIdx[ti * 3 + 2]];
          if (w0 === w1 || w1 === w2 || w0 === w2) continue; // entartetes Dreieck
          ekeys[en++] = (w0 < w1 ? w0 : w1) * nW + (w0 < w1 ? w1 : w0);
          ekeys[en++] = (w1 < w2 ? w1 : w2) * nW + (w1 < w2 ? w2 : w1);
          ekeys[en++] = (w2 < w0 ? w2 : w0) * nW + (w2 < w0 ? w0 : w2);
        }
        ekeys = ekeys.subarray(0, en); ekeys.sort();
        var openE = 0, nonMan = 0;
        for (var ei = 0; ei < en;) {
          var ej = ei; while (ej < en && ekeys[ej] === ekeys[ei]) ej++;
          var cnt = ej - ei;
          if (cnt === 1) openE++; else if (cnt > 2) nonMan++;
          ei = ej;
        }
        meshCheck = { triangles: nT, openEdges: openE, nonManifoldEdges: nonMan };
      }
    }

    // 3) Komponenten (verschachtelte Objekte, ggf. aus externer Datei)
    var comps = [];
    var cRe = /<component\b([^>]*)>/g, cm;
    while ((cm = cRe.exec(body)) !== null) {
      comps.push({
        objectid: attr(cm[1], 'objectid'),
        path: attr(cm[1], '(?:\\w+:)?path'),
        transform: attr(cm[1], 'transform')
      });
    }
    var nrm = [];
    for (var ni = 0; ni < cellN; ni++) {
      if (cA[ni] <= 0) continue;
      var ml = Math.sqrt(cX[ni] * cX[ni] + cY[ni] * cY[ni] + cZ[ni] * cZ[ni]);
      if (ml > 0) nrm.push(orient * cX[ni] / ml, orient * cY[ni] / ml, orient * cZ[ni] / ml, cA[ni]);
    }
    objects[id] = { pts: new Float64Array(pts), total: total, volume: volume, area: area, meshCheck: meshCheck, normals: new Float32Array(nrm), comps: comps };
  }
  return { objects: objects };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { scanMeshXml };
}
