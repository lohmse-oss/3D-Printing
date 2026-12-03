// =========================================================================
// PROBLEM-DOKTOR: Symptom -> Ursache, Parameter-Regeln und Praxistipps (reine Daten, ohne DOM)
// ctx: { mat, nozzle, therm, get(key, fallback) -> Zahl, temp(delta) -> Duesentemperatur (begrenzt) }
// Regel: { k: Slicer-Key, v: Wert (String) oder ctx => String, m: 'set'|'min'|'max', why: Begruendung, when?: ctx => bool }
// =========================================================================
const SYMPTOMS = [
  {
    id: 'stringing', label: 'Fäden / Stringing',
    cause: 'Schmelze sickert beim Verfahren aus der Düse – meist zu heiß, zu wenig Rückzug oder feuchtes Filament.',
    rules: [
      { k: 'retraction_length', v: '1.0', m: 'min', why: 'Fäden: etwas mehr Rückzug zieht die Schmelze aus der Düse.' },
      { k: 'wipe', v: '1', m: 'set', why: 'Fäden: Abwischen vor dem Verfahren entfernt Restschmelze.' },
      { k: 'wipe_distance', v: '2', m: 'min', why: 'Fäden: 2 mm Wischstrecke.' },
      { k: 'nozzle_temperature', v: c => String(c.temp(-5)), m: 'set', why: 'Fäden: 5 °C kühler – die Schmelze wird zäher und sickert weniger.' }
    ],
    tips: c => ['Filament trocknen (feuchtes Material fadet stark)'].concat(
      c.mat === 'petg' || c.mat === 'petg_cf' ? ['PETG fadet von Natur aus – Temperatur nicht zu weit senken, sonst Schichthaftung leidet'] : [],
      c.mat === 'tpu' ? ['TPU: Rückzug eher klein halten, sonst verstopft der Extruder'] : [])
  },
  {
    id: 'warping', label: 'Ecken lösen sich / Warping',
    cause: 'Das Teil schrumpft beim Abkühlen und zieht sich an den Ecken hoch – Temperaturunterschied und Zugluft sind die Haupttreiber.',
    rules: [
      { k: 'brim_type', v: 'outer_only', m: 'set', why: 'Warping: Außen-Brim hält die Ecken am Bett.' },
      { k: 'brim_width', v: '8', m: 'min', why: 'Warping: 8 mm Brim-Breite.' },
      { k: 'initial_layer_speed', v: '30', m: 'max', why: 'Warping: langsame erste Schicht haftet besser.' },
      { k: 'close_fan_the_first_x_layers', v: '3', m: 'min', why: 'Warping: erste Schichten ohne Bauteilkühlung.' },
      { k: 'fan_max_speed', v: '40', m: 'max', why: 'Warping: schwächere Bauteilkühlung verringert Spannungen.', when: c => ['abs_asa', 'pc', 'pa_cf', 'petg', 'petg_cf'].includes(c.mat) },
      { k: 'draft_shield', v: 'enabled', m: 'set', why: 'Warping: Windschutz hält Zugluft und Wärme am Teil.', when: c => ['abs_asa', 'pc', 'pa_cf'].includes(c.mat) }
    ],
    tips: c => ['Druckplatte mit Spülmittel/IPA reinigen', 'Zugluft vermeiden, bei ABS/ASA/PC/Nylon Gehäuse geschlossen halten']
  },
  {
    id: 'elephant', label: 'Unterste Schicht quillt aus (Elefantenfuß)',
    cause: 'Die erste Schicht wird durch Bettwärme und Gewicht breit gedrückt.',
    rules: [
      { k: 'elefant_foot_compensation', v: '0.2', m: 'min', why: 'Elefantenfuß: 0,2 mm Ausgleich schrumpft die erste Schicht nach innen.' },
      { k: 'bed_temperature_initial_layer', v: c => String(Math.max(c.therm.bed[0], c.get('bed_temperature_initial_layer', c.therm.bedInit) - 5)), m: 'set', why: 'Elefantenfuß: 5 °C weniger Bettwärme lässt die erste Schicht weniger fließen.' }
    ],
    tips: c => ['Z-Offset/Bettkalibrierung prüfen – zu nahe Düse quetscht die erste Schicht']
  },
  {
    id: 'overhang', label: 'Überhänge sehen schlecht aus',
    cause: 'Die Schmelze kühlt an freien Flächen zu langsam ab und hängt durch.',
    rules: [
      { k: 'enable_overhang_speed', v: '1', m: 'set', why: 'Überhänge: automatisch langsamer drucken.' },
      { k: 'overhang_fan_speed', v: '100', m: 'min', why: 'Überhänge: volle Kühlung an freien Flächen.', when: c => c.mat !== 'abs_asa' && c.mat !== 'pc' },
      { k: 'slow_down_layer_time', v: '6', m: 'min', why: 'Überhänge: kleine Schichten bekommen genug Abkühlzeit.' },
      { k: 'detect_overhang_wall', v: '1', m: 'set', why: 'Überhänge: erkennt überhängende Wände für gezielte Drosselung.' }
    ],
    tips: c => ['Bauteil drehen: Flächen steiler als 45° bleiben stützfrei sauber', 'Bei starken Überhängen lieber Stützen („Saubere Fläche“) wählen']
  },
  {
    id: 'seam', label: 'Z-Naht stört optisch',
    cause: 'An der Stelle, wo jede Schicht startet und endet, bleibt eine sichtbare Linie.',
    rules: [
      { k: 'seam_position', v: 'aligned', m: 'set', why: 'Naht: alle Nähte auf einer Linie wirken ruhiger als verstreute.' },
      { k: 'outer_wall_speed', v: '120', m: 'max', why: 'Naht: ruhigere Außenwand zeichnet die Nahtstelle sauberer.' }
    ],
    tips: c => ['In Bambu Studio die Naht mit dem Pinsel auf eine Kante oder die Rückseite malen']
  },
  {
    id: 'delamination', label: 'Risse / Schichten trennen sich',
    cause: 'Die Schichten verschweißen nicht ausreichend – zu kalt, zu viel Kühlung oder feuchtes Filament.',
    rules: [
      { k: 'nozzle_temperature', v: c => String(c.temp(+5)), m: 'set', why: 'Schichttrennung: 5 °C wärmer verbessert die Verschmelzung.' },
      { k: 'fan_max_speed', v: '60', m: 'max', why: 'Schichttrennung: weniger Kühlung hält die Schichten warm.', when: c => c.mat !== 'pla' && c.mat !== 'pla_cf' },
      { k: 'fan_min_speed', v: '40', m: 'max', why: 'Schichttrennung: Grundkühlung reduzieren.', when: c => c.mat !== 'pla' && c.mat !== 'pla_cf' },
      { k: 'wall_loops', v: '3', m: 'min', why: 'Schichttrennung: mehr Wände verteilen die Last.' }
    ],
    tips: c => ['Filament trocknen', 'Bei ABS/ASA/PC/Nylon Gehäuse geschlossen halten', 'Schichthöhe höchstens 70 % des Düsendurchmessers']
  },
  {
    id: 'ringing', label: 'Wellen hinter Kanten (Ringing)',
    cause: 'Schnelle Richtungswechsel bringen Rahmen und Kopf zum Schwingen – das Muster zeichnet sich in der Wand ab.',
    rules: [
      { k: 'outer_wall_speed', v: '100', m: 'max', why: 'Ringing: langsamere Außenwand dämpft das Schwingen.' },
      { k: 'outer_wall_acceleration', v: '3000', m: 'max', why: 'Ringing: sanftere Beschleunigung an den Kanten.' },
      { k: 'default_acceleration', v: '5000', m: 'max', why: 'Ringing: moderate Grundbeschleunigung.' }
    ],
    tips: c => ['Drucker fest und schwingungsarm aufstellen (kein wackeliger Tisch)', 'Spulenhalter und Zubehör nicht am Gerät schwingen lassen']
  },
  {
    id: 'topgaps', label: 'Lücken in Deckflächen',
    cause: 'Zu wenig tragende Schichten oder zu wenig Infill unter der Deckfläche.',
    rules: [
      { k: 'top_shell_layers', v: '6', m: 'min', why: 'Deckflächen: 6 Schichten schließen Lücken sicher.' },
      { k: 'sparse_infill_density', v: '15%', m: 'min', why: 'Deckflächen: genug Infill stützt die Deckschichten.' },
      { k: 'top_surface_pattern', v: 'monotonicline', m: 'set', why: 'Deckflächen: gleichmäßige Linienrichtung ohne Streifen.' }
    ],
    tips: c => ['Bei 0,12–0,16 mm Schichthöhe sind eher 7–8 Deckschichten sinnvoll']
  },
  {
    id: 'flanks', label: 'Flanken wirken durchbrochen (Infill scheint durch)',
    cause: 'An gerundeten oder schrägen Flächen liegt nur eine dünne Haut aus Wänden und Deck-/Bodenschichten über grobem Infill – die Linien des Füllmusters zeichnen sich ab oder die Haut hängt dazwischen durch.',
    rules: [
      { k: 'wall_loops', v: '3', m: 'min', why: 'Flanken: 3 Wände machen die Haut über dem Infill dicker.' },
      { k: 'bottom_shell_layers', v: c => String(Math.ceil(0.8 / c.get('layer_height', 0.2) - 1e-6)), m: 'min', why: 'Flanken: mehr Bodenschichten schließen die Unterseite von Rundungen.' },
      { k: 'top_shell_layers', v: c => String(Math.ceil(1.0 / c.get('layer_height', 0.2) - 1e-6)), m: 'min', why: 'Flanken: ausreichend Deckschichten schließen geneigte Flächen nach oben.' },
      { k: 'sparse_infill_density', v: '20%', m: 'min', why: 'Flanken: engeres Infill (≈ 4,5 mm statt 6 mm Linienabstand) stützt die Haut.' }
    ],
    tips: c => ['Bei Bedarf Infill 25–30 % oder 4 Wände: kostet mehr Material, macht die Flanken aber sicher geschlossen', 'Gyroid/Cubic verteilen die Stützpunkte gleichmäßiger als Grid – ein feineres Raster hilft aber mehr als das Muster']
  },
  {
    id: 'blobs', label: 'Raue / pickelige Oberfläche',
    cause: 'Ungleichmäßiger Materialfluss an Ecken und Starts – meist Druckaufbau in der Düse oder zu hohe Wandgeschwindigkeit.',
    rules: [
      { k: 'enable_pressure_advance', v: '1', m: 'set', why: 'Pickel: Pressure Advance gleicht den Druckaufbau in der Düse aus.' },
      { k: 'outer_wall_speed', v: '120', m: 'max', why: 'Pickel: ruhigere Außenwand.' },
      { k: 'nozzle_temperature', v: c => String(c.temp(-5)), m: 'set', why: 'Pickel: 5 °C kühler vermindert Nachlaufen.' }
    ],
    tips: c => ['Flussraten-/Pressure-Advance-Kalibrierung in Bambu Studio durchführen', 'Filament trocknen']
  },
  {
    id: 'adhesion', label: 'Teil löst sich vom Druckbett',
    cause: 'Die erste Schicht haftet nicht ausreichend – Platte, Temperatur oder Abstand.',
    rules: [
      { k: 'brim_type', v: 'outer_only', m: 'set', why: 'Haftung: Außen-Brim vergrößert die Klebefläche.' },
      { k: 'brim_width', v: '6', m: 'min', why: 'Haftung: 6 mm Brim.' },
      { k: 'initial_layer_speed', v: '30', m: 'max', why: 'Haftung: langsame erste Schicht.' },
      { k: 'bed_temperature_initial_layer', v: c => String(Math.min(c.therm.bed[1], Math.max(c.get('bed_temperature_initial_layer', 0), c.therm.bedInit))), m: 'set', why: 'Haftung: Bettwärme auf Materialempfehlung anheben.' }
    ],
    tips: c => ['Druckplatte mit Spülmittel oder IPA reinigen und nicht mit den Fingern berühren', 'Zu glatter Boden? Strukturierte PEI-Seite verwenden']
  },
  {
    id: 'bridges', label: 'Brücken hängen durch',
    cause: 'Frei gespannte Linien kühlen zu langsam ab oder werden zu dick extrudiert.',
    rules: [
      { k: 'bridge_speed', v: '30', m: 'max', why: 'Brücken: langsamer gespannt, straffer.' },
      { k: 'bridge_flow', v: '0.85', m: 'max', why: 'Brücken: weniger Material pro Linie spannt besser.' },
      { k: 'overhang_fan_speed', v: '100', m: 'min', why: 'Brücken: volle Kühlung.', when: c => c.mat !== 'abs_asa' && c.mat !== 'pc' }
    ],
    tips: c => ['Kurze Brücken (< 30 mm) gelingen meist ohne Stützen', 'Lange Brücken mit einer Stütze unterteilen']
  },
  {
    id: 'underextrusion', label: 'Löcher / dünne Wände (Unterextrusion)',
    cause: 'Die Düse bekommt nicht genug Schmelze – zu schnell, zu kalt oder Düse/Extruder teilweise zu.',
    rules: [
      { k: 'filament_max_volumetric_speed', v: c => String(Math.round(c.therm.mvs * 0.85 * 10) / 10), m: 'max', why: 'Unterextrusion: Volumenstrom auf 85 % des Materialrichtwerts begrenzen.' },
      { k: 'nozzle_temperature', v: c => String(c.temp(+5)), m: 'set', why: 'Unterextrusion: 5 °C wärmer verbessert den Fluss.' },
      { k: 'outer_wall_speed', v: '150', m: 'max', why: 'Unterextrusion: moderate Außenwandgeschwindigkeit.' }
    ],
    tips: c => ['Filament trocknen', 'Düse und Extruder auf Verstopfung prüfen (Kaltzug, Düsentausch)']
  },
  {
    id: 'breakoff', label: 'Teil bricht ab / Filamentknäuel',
    cause: 'Ein dünnes oder frei stehendes Stück löst sich, wird angestoßen oder bricht – danach druckt der Drucker ins Leere und es entsteht ein Knäuel.',
    rules: [
      { k: 'wall_loops', v: '3', m: 'min', why: 'Abbruch: mehr Wände machen dünne Stege belastbarer.' },
      { k: 'outer_wall_speed', v: '120', m: 'max', why: 'Abbruch: langsamere Außenwand schwingt und stößt weniger.' },
      { k: 'default_acceleration', v: '3000', m: 'max', why: 'Abbruch: sanfte Beschleunigung schont hohe dünne Teile.' },
      { k: 'outer_wall_acceleration', v: '2500', m: 'max', why: 'Abbruch: sanfte Außenwand-Beschleunigung.' },
      { k: 'slow_down_layer_time', v: '10', m: 'min', why: 'Abbruch: längere Schichtzeit lässt dünne Spitzen aushärten.' },
      { k: 'z_hop', v: '0.6', m: 'min', why: 'Abbruch: größerer Z-Hub vermeidet Anstoßen an hochgezogene Kanten („Knacken“).' },
      { k: 'fan_max_speed', v: '100', m: 'min', why: 'Abbruch: volle Kühlung verhindert Curling an Überhängen.', when: c => c.mat === 'pla' || c.mat === 'pla_cf' },
      { k: 'overhang_fan_speed', v: '100', m: 'min', why: 'Abbruch: volle Kühlung an Überhängen.', when: c => c.mat !== 'abs_asa' && c.mat !== 'pc' },
      { k: 'brim_type', v: 'outer_only', m: 'set', why: 'Abbruch: Brim hält das Teil sicher am Bett.' },
      { k: 'brim_width', v: '6', m: 'min', why: 'Abbruch: 6 mm Brim.' },
      { k: 'initial_layer_speed', v: '30', m: 'max', why: 'Abbruch: langsame erste Schicht haftet besser.' }
    ],
    tips: c => [
      'Schau, wo es passiert: Bruch an einer dünnen Stelle = Struktur/Beschleunigung · Teil löst sich vom Bett = Haftung (Platte reinigen) · Knacken ohne Bruch = Düse stößt an hochgezogene Kanten',
      'Fehlererkennung (Spaghetti-Erkennung) des Druckers aktivieren, damit er bei Knäueln stoppt',
      'Bei sehr filigranen Modellen: erst mit halber Geschwindigkeit testen oder das Teil teilen und kleben'
    ]
  }
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SYMPTOMS };
}
