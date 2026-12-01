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
    var tStart = body.indexOf('<triangles');
    if (tStart >= 0 && total > 0) {
      var tRe = /<triangle\s+v1="(\d+)"\s+v2="(\d+)"\s+v3="(\d+)"/g, tm;
      tRe.lastIndex = tStart;
      while ((tm = tRe.exec(body)) !== null) {
        var a = +tm[1] * 3, b = +tm[2] * 3, c = +tm[3] * 3;
        if (a >= allV.length || b >= allV.length || c >= allV.length) continue;
        var ax = allV[a], ay = allV[a + 1], az = allV[a + 2];
        var bx = allV[b], by = allV[b + 1], bz = allV[b + 2];
        var cx = allV[c], cy = allV[c + 1], cz = allV[c + 2];
        var cxp = by * cz - bz * cy, cyp = bz * cx - bx * cz, czp = bx * cy - by * cx;
        volume += ax * cxp + ay * cyp + az * czp;
        var ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
        var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        area += Math.sqrt(nx * nx + ny * ny + nz * nz);
      }
      volume = Math.abs(volume) / 6;
      area = area / 2;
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
    objects[id] = { pts: new Float64Array(pts), total: total, volume: volume, area: area, comps: comps };
  }
  return { objects: objects };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { scanMeshXml };
}
