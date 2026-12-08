// =========================================================================
// WISSENSDATENBANK: WAS MACHT DER PARAMETER · WIRKUNG · FEHLER · WAS IST GUT
// =========================================================================
const PARAM_KB = {
  wall_loops: {
    key: 'wall_loops',
    title: 'Wandlinien / Außenkonturen (Wall Loops)',
    category: 'walls',
    catLabel: 'Wände & Struktur',
    what: 'Legt fest, wie viele geschlossene Umfangslinien (Perimeter) die Düse nebeneinander entlang der Bauteil-Außenkontur druckt, bevor das Infill beginnt.',
    effect: 'Bestimmt maßgeblich die mechanische Biege-, Zug- und Torsionsfestigkeit sowie die Dichtheit des Bauteils. Mehr Wände verhindern zudem, dass das Infill-Muster durch die Außenhaut durchscheint.',
    pitfalls: 'Nur 1–2 Wände bei mechanisch belasteten Haltern oder Gewinden führen zu schnellem Bruch – selbst wenn 50 % Infill eingestellt sind. Zu viele Wände bei dünnen Stegen können dagegen zu Überextrusion führen.',
    bestPractice: '2 Wände für schnelle Deko/Prototypen; 3 Wände als solider Allround-Standard; 4–5 Wände (ca. 1,6–2,2 mm Wandstärke) für funktionale Halterungen, Fahrradteile und Schraubenaufnahmen.'
  },
  sparse_infill_pattern: {
    key: 'sparse_infill_pattern',
    title: 'Füllmuster (Sparse Infill Pattern)',
    category: 'infill',
    catLabel: 'Infill & Kern',
    what: 'Bestimmt die geometrische Innenstruktur, mit der Hohlräume zwischen den Wänden ausgefüllt werden.',
    effect: 'Beeinflusst Druckzeit, Vibrationsverhalten bei hohen CoreXY-Geschwindigkeiten, gleichmäßige Lastverteilung (Isotropie) und die Abstützung der Deckschichten.',
    pitfalls: 'Kreuzende Muster wie "grid", "triangles" oder "cubic" kreuzen sich auf derselben Schichthöhe. Bei hohen P2S-Geschwindigkeiten rattert die Düse über diese Kreuzungspunkte – Gefahr von Schrittverlusten oder abgerissenen Teilen!',
    bestPractice: 'Belastete Teile: "gyroid" – gleich fest in alle Richtungen, aber durch kurze, kurvige Wege langsamer. Alltag: "crosshatch" – kreuzungsfrei und zügig. Unbelastete Deko/Testdrucke: "lightning" – stützt nur die Oberseiten und spart rund zwei Drittel Infill, trägt aber keine Last. "adaptivecubic" spart Material, stützt bei komplexer Geometrie aber teils schlecht.'
  },
  sparse_infill_density: {
    key: 'sparse_infill_density',
    title: 'Fülldichte (Sparse Infill Density)',
    category: 'infill',
    catLabel: 'Infill & Kern',
    what: 'Gibt in Prozent an, wie dicht das innere Stützgitter gedruckt wird (0 % = hohl, 100 % = massiv).',
    effect: 'Stützt Deckflächen von unten ab, erhöht die Druckstabilität gegen Zerdrücken und beeinflusst Gewicht, Filamentverbrauch und Druckzeit.',
    pitfalls: 'Anfänger stellen oft 50–80 % Infill für „stabile Teile“ ein – das kostet massiv Zeit und Material, bringt aber bei Biege- oder Zuglast kaum Mehrwert gegenüber 4–5 Wandlinien. Unter 8 % hängen große Deckflächen oft durch.',
    bestPractice: '10–15 % für Allround- und Sichtteile; 20–30 % für funktionale Bauteile; 35–45 % nur bei Bauteilen, die hohen Druckkräften standhalten müssen.'
  },
  layer_height: {
    key: 'layer_height',
    title: 'Schichthöhe (Layer Height)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Dicke jeder einzelnen gedruckten Kunststoffschicht in Millimetern.',
    effect: 'Steuert das Verhältnis zwischen vertikaler Auflösung (Sichtbarkeit von Treppenstufen an Rundungen/Schrägen) und Gesamtdruckzeit.',
    pitfalls: 'Schichthöhen über 75 % des Düsendurchmessers (z. B. > 0,30 mm bei 0,4-mm-Düse) führen zu runden Würsten ohne Anpressdruck und schlechter Layerhaftung. Zu feine Schichten (< 0,08 mm) können bei Hitze zu Hitzestau (Heat Creep) führen.',
    bestPractice: 'Mit 0,4-mm-Düse: 0,20 mm als Standard, 0,16 mm (oder 0,12 mm) für sichtbare Rundungen/Designobjekte, 0,24–0,28 mm für schnelle Prototypen.'
  },
  outer_wall_speed: {
    key: 'outer_wall_speed',
    title: 'Außenwand-Geschwindigkeit (Outer Wall Speed)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Verfahrgeschwindigkeit des Druckkopfs beim Drucken der sichtbaren äußersten Wandlinie in mm/s.',
    effect: 'Entscheidet über Oberflächenglanz, Maßhaltigkeit an Ecken, Sichtbarkeit feiner vertikaler Riemen-/Motor-Artefakte (VFA) und die Verschmelzung zwischen den Schichten.',
    pitfalls: 'Standardwerte von 200 mm/s erzeugen auf CoreXY-Druckern oft feine Wellenmuster (VFA), ungleichmäßigen Glanz (matt bei schnellen Geraden, glänzend an kurzen Ecken) und schwächere Layerhaftung bei PETG/ABS/PA.',
    bestPractice: '80–100 mm/s für perfekte Sichtqualität und gleichmäßigen Glanz; 110–130 mm/s für hochfeste Funktionsteile; max. 45 mm/s für flexibles TPU.'
  },
  inner_wall_speed: {
    key: 'inner_wall_speed',
    title: 'Innenwand-Geschwindigkeit (Inner Wall Speed)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Geschwindigkeit der nicht sichtbaren inneren Wandlinien zwischen Außenhaut und Infill.',
    effect: 'Spart viel Druckzeit, da Innenwände meist deutlich schneller gedruckt werden können als die sichtbare Außenhaut.',
    pitfalls: 'Zu hohe Werte bei technischen Filamenten (PETG, PA-CF, TPU) überfordern die Schmelzleistung des Hotends (Volumetric Flow) und führen zu Unterextrusion im Bauteilinneren.',
    bestPractice: '160–220 mm/s für PLA; 120–160 mm/s für PETG/ABS; 50 mm/s für TPU.'
  },
  fan_max_speed: {
    key: 'fan_max_speed',
    title: 'Maximale Bauteilkühlung (Part Cooling Fan Max)',
    category: 'cooling_material',
    catLabel: 'Kühlung & Filament',
    what: 'Maximale Drehzahl (in %) des Bauteil-Lüfters am Druckkopf, der die frisch abgelegte Schmelze abkühlt.',
    effect: 'Friert Überhänge, Brücken und feine Spitzen sofort ein, bevor sie absacken – reduziert aber bei hoher Leistung die Verschmelzung zur darunterliegenden Schicht.',
    pitfalls: '100 % Kühlung bei PETG, ABS, ASA oder Nylon führt zu spröden Bauteilen (Delamination), Rissen zwischen den Schichten und starkem Verzug (Warping). Zu wenig Kühlung bei PLA lässt Überhänge schmelzen.',
    bestPractice: 'PLA: 100 % · PETG: 30–40 % · ABS/ASA: 0–20 % · PA-CF/PC: 0–15 %.'
  },
  fan_min_speed: {
    key: 'fan_min_speed',
    title: 'Minimale Bauteilkühlung (Part Cooling Fan Min)',
    category: 'cooling_material',
    catLabel: 'Kühlung & Filament',
    what: 'Grunddrehzahl des Bauteil-Lüfters bei normalen, ausreichend langen Schichten.',
    effect: 'Sorgt bei PLA für durchgehend knackige Konturen, während technische Kunststoffe ohne unnötigen Luftzug spannungsfrei abkühlen können.',
    pitfalls: 'Ein hoher Mindestwert bei ABS/ASA/PC kühlt das Bauteil permanent ab und provoziert Spannungsrisse.',
    bestPractice: 'PLA: 70–80 % · PETG: 15–20 % · ABS/ASA/PA: 0 %.'
  },
  additional_cooling_fan_speed: {
    key: 'additional_cooling_fan_speed',
    title: 'Zusatzlüfter / Aux-Lüfter (P2S Links)',
    category: 'cooling_material',
    catLabel: 'Kühlung & Filament',
    what: 'Steuert den leistungsstarken seitlichen Zusatzlüfter auf der linken Seite des Bambu Lab P2S Bauraums.',
    effect: 'Bläst großflächig Luft von links über das Druckbett und ermöglicht extreme Druckgeschwindigkeiten bei PLA.',
    pitfalls: 'Klassische Fehlerquelle beim P2S: Bei PETG, ABS, ASA oder großen flachen Bauteilen sorgt der einseitige Luftstrom von links dafür, dass sich die linke Bauteilecke vom Druckbett abhebt (Warping)!',
    bestPractice: 'PLA: 60–80 % (große Teile trotzdem rechts/mittig platzieren). Für PETG, ABS, ASA, PA und PC zwingend auf 0 % setzen!'
  },
  overhang_fan_speed: {
    key: 'overhang_fan_speed',
    title: 'Überhang-Lüfterdrehzahl (Overhang Fan Speed)',
    category: 'cooling_material',
    catLabel: 'Kühlung & Filament',
    what: 'Erhöht die Bauteilkühlung gezielt nur in dem Moment, in dem die Düse steile Überhänge oder freitragende Brücken druckt.',
    effect: 'Ermöglicht saubere Überhänge ohne Stützstrukturen, selbst wenn das restliche Bauteil (z. B. aus PETG oder ABS) mit wenig Kühlung gedruckt wird.',
    pitfalls: 'Steht dieser Wert bei PETG/ABS auf 0 %, hängen selbst kleine Brücken und 45°-Schrägen unsauber durch.',
    bestPractice: 'PLA: 100 % · PETG: 70–90 % · ABS/ASA: 40–60 %.'
  },
  close_fan_the_first_x_layers: {
    key: 'close_fan_the_first_x_layers',
    title: 'Lüfter in den ersten X Schichten aus',
    category: 'adhesion_fit',
    catLabel: 'Haftung & Passform',
    what: 'Hält die Bauteilkühlung für die festgelegte Anzahl an Bodenschichten komplett ausgeschaltet.',
    effect: 'Der Kunststoff verbindet sich heißer und spannungsfreier mit der Druckplatten-Oberfläche, bevor die Kühlung einsetzt.',
    pitfalls: 'Läuft der Lüfter bereits ab Schicht 1 oder 2 auf voller Leistung, zieht sich der Boden sofort zusammen und löst sich an den Ecken.',
    bestPractice: 'Mindestens 1–2 Schichten bei PLA, 3–4 Schichten bei PETG, ABS, ASA und Nylon.'
  },
  brim_type: {
    key: 'brim_type',
    title: 'Brim-Typ / Haftungsrand (Brim Type)',
    category: 'adhesion_fit',
    catLabel: 'Haftung & Passform',
    what: 'Druckt einen dünnen, einlagigen Kunststoffkragen rund um die Bodenkontur des Bauteils, um die Auflagefläche auf dem Druckbett zu vergrößern.',
    effect: 'Verhindert das Hochziehen spitzer Ecken (Warping) sowie das Umkippen hoher, schmaler Bauteile bei schnellen Bett-/Druckkopfbewegungen.',
    pitfalls: 'Bei "auto_brim" entscheidet Bambu Studio oft zu konservativ und lässt bei hohen Teilen den Brim weg. Bei TPU hingegen verschmilzt ein Brim extrem fest mit dem Teil und lässt sich kaum sauber abschneiden.',
    bestPractice: '"no_brim" für flache PLA-Teile und TPU; "outer_only" für hohe/schlanke Teile, scharfe Ecken sowie ABS, ASA, PA und PC.'
  },
  brim_width: {
    key: 'brim_width',
    title: 'Brim-Breite (Brim Width)',
    category: 'adhesion_fit',
    catLabel: 'Haftung & Passform',
    what: 'Breite des umlaufenden Haftungsrands in Millimetern.',
    effect: 'Je breiter der Brim, desto höher die Haltekraft gegen thermische Schrumpfspannung.',
    pitfalls: 'Zu schmale Brims (< 3 mm) reißen bei ABS/PC einfach ab. Außerdem muss zwischen mehreren Bauteilen auf der Platte mindestens die doppelte Brim-Breite Abstand bleiben, sonst überlappen die Brims.',
    bestPractice: '5 mm für Kipp-Stabilisierung bei PLA/PETG; 8–12 mm für warpanfällige Materialien wie ABS, ASA, PA-CF oder PC.'
  },
  elefant_foot_compensation: {
    key: 'elefant_foot_compensation',
    title: 'Elefantenfuß-Kompensation',
    category: 'adhesion_fit',
    catLabel: 'Haftung & Passform',
    what: 'Zieht die Außenkontur der allerersten Schicht um den eingestellten Betrag (in mm) leicht nach innen.',
    effect: 'Kompensiert das unvermeidliche Breitquetschen der ersten Schicht auf dem Heizbett, sodass Bauteile unten exakt maßhaltig sind und keine scharfe Grat-Kante entsteht.',
    pitfalls: 'Wert 0 mm führt dazu, dass Passungen, Zahnräder oder Steckverbindungen an der Unterseite klemmen. Zu hohe Werte (> 0,3 mm) können dazu führen, dass feine Stege in Schicht 1 nicht mehr haften.',
    bestPractice: '0,15 mm für PLA/ABS; 0,18–0,20 mm für das stärker quellende PETG.'
  },
  xy_hole_compensation: {
    key: 'xy_hole_compensation',
    title: 'XY-Bohrungskompensation (XY Hole Compensation)',
    category: 'adhesion_fit',
    catLabel: 'Haftung & Passform',
    what: 'Vergrößert ausschließlich Innenkonturen (Bohrungen, Löcher, Innengewinde) in der XY-Ebene um den angegebenen Wert (in mm), ohne die Außenmaße zu verändern.',
    effect: 'Gleicht die physikalische Eigenschaft aus, dass runde Innenlöcher beim FDM-Druck durch Bahnspannung und Schrumpfung immer etwas kleiner werden als im CAD konstruiert.',
    pitfalls: 'Ohne Kompensation müssen M3-, M4- oder Kugellager-Bohrungen oft mühsam aufgebohrt werden. Zu hohe Werte (> 0,25 mm) machen Gewindebohrungen zu locker.',
    bestPractice: '0,00 mm für Deko; +0,10 bis +0,15 mm für technische Teile mit Schraubenlöchern, Wellen oder Passstiften.'
  },
  precise_outer_wall: {
    key: 'precise_outer_wall',
    title: 'Präzise Außenwand (Precise Outer Wall)',
    category: 'adhesion_fit',
    catLabel: 'Haftung & Passform',
    what: 'Optimiert die Überlappung zwischen der äußersten Wandlinie und der dahinterliegenden Innenwand so, dass die Außenkontur exakt auf der Soll-Koordinate liegt.',
    effect: 'Verbessert die Außenmaß-Genauigkeit und reduziert sichtbare Unregelmäßigkeiten durch verdrängtes Material.',
    pitfalls: 'Bei sehr dünnen Wänden oder unterextrudiertem Filament kann die Verbindung zwischen Außen- und Innenwand minimal schwächer ausfallen.',
    bestPractice: 'Für passgenaue Gehäuse, Halterungen und mechanische Baugruppen aktivieren (1).'
  },
  wall_generator: {
    key: 'wall_generator',
    title: 'Wandgenerator: Classic vs. Arachne',
    category: 'walls',
    catLabel: 'Wände & Struktur',
    what: 'Bestimmt den Algorithmus zur Berechnung der Wandlinien: "Classic" nutzt feste Linienbreiten, "Arachne" variiert die Extrusionsbreite dynamisch.',
    effect: 'Arachne füllt spitz zulaufende Ecken, feine Schriften und dünne Stege ohne Lücken oder Mikro-Zickzack-Bewegungen.',
    pitfalls: '"Classic" lässt dünne Wände unterhalb von 2× Linienbreite entweder ganz weg oder füllt sie mit ratternden Mikro-Punkten. Bei sehr glatten Sichtflächen kann Arachne durch wechselnde Linienbreiten manchmal minimale Glanzunterschiede zeigen.',
    bestPractice: '"arachne" als moderner Standard für fast alle Bauteile, insbesondere bei dünnen Wänden, Clips und Schriften.'
  },
  detect_thin_wall: {
    key: 'detect_thin_wall',
    title: 'Dünne Wände erkennen (Detect Thin Wall)',
    category: 'walls',
    catLabel: 'Wände & Struktur',
    what: 'Erlaubt dem Slicer, Stege zu drucken, die schmaler als zwei reguläre Wandlinien sind, indem er sie zu einer Einzellinie zusammenfasst.',
    effect: 'Verhindert, dass feine Rippen, Gitter oder Logos beim Slicen einfach verschwinden.',
    pitfalls: 'Einzelwandige Stege sind mechanisch empfindlich – bei funktionalen Clips im CAD lieber mindestens 1,6 mm Wandstärke konstruieren.',
    bestPractice: 'Aktivieren (1), wenn feine Details oder dünnwandige Gehäuse gedruckt werden.'
  },
  infill_wall_overlap: {
    key: 'infill_wall_overlap',
    title: 'Infill-/Wand-Überlappung (Infill/Wall Overlap)',
    category: 'walls',
    catLabel: 'Wände & Struktur',
    what: 'Gibt in Prozent an, wie weit die Enden der Infill-Linien in die innerste Wandlinie hineinragen.',
    effect: 'Sorgt für eine kraftschlüssige Verbindung zwischen dem inneren Stützkern und der Außenhülle.',
    pitfalls: 'Zu niedrige Werte (< 10 %) lösen den Kern unter Last von der Wand. Zu hohe Werte (> 35 %) drücken durch die Wand nach außen und machen das Infill-Muster auf der Oberfläche sichtbar.',
    bestPractice: '15 % für glatte Sichtflächen; 20–25 % für hochbelastete Hebel und Halterungen.'
  },
  alternate_extra_wall: {
    key: 'alternate_extra_wall',
    title: 'Zusätzliche wechselnde Wand (Alternate Extra Wall)',
    category: 'walls',
    catLabel: 'Wände & Struktur',
    what: 'Druckt in jeder zweiten Schicht eine zusätzliche Innenwand, in die das Infill verzahnt eingreift.',
    effect: 'Erhöht die Delaminations- und Biegefestigkeit erheblich, da sich Wand und Infill wie ein Reißverschluss miteinander verkrallen.',
    pitfalls: 'Erhöht die Druckzeit und den Materialverbrauch leicht.',
    bestPractice: 'Ideal für mechanisch hochbelastete Bauteile (Fokus: Zug & Biegefestigkeit).'
  },
  top_shell_layers: {
    key: 'top_shell_layers',
    title: 'Obere Deckschichten (Top Shell Layers)',
    category: 'walls',
    catLabel: 'Wände & Struktur',
    what: 'Anzahl der massiv gedruckten Schichten, die das Bauteil nach oben hin abschließen.',
    effect: 'Schließt das Infill sauber ab, verhindert Löcher („Pillowing“) und erhöht die Biegesteifigkeit horizontaler Flächen.',
    pitfalls: 'Bei nur 2–3 Deckschichten und 0,16 mm Layerhöhe (< 0,5 mm Decke) sackt der Kunststoff über den Infill-Hohlräumen ein – es entstehen kleine Krater oder durchscheinende Muster.',
    bestPractice: 'Mindestens 0,8–1,0 mm Gesamtdicke anstreben: also 4–5 Schichten bei 0,20 mm Layer, bzw. 5–6 Schichten bei 0,16 mm Layer.'
  },
  bottom_shell_layers: {
    key: 'bottom_shell_layers',
    title: 'Unterschichten (Bottom Shell Layers)',
    category: 'walls',
    catLabel: 'Wände & Struktur',
    what: 'Anzahl der massiven Bodenschichten auf der Druckplatte.',
    effect: 'Bildet eine stabile, dichte Basisfläche und verteilt Kräfte an Verschraubungspunkten.',
    pitfalls: 'Zu dünne Böden (< 3 Schichten) verziehen sich leichter und reißen beim Abnehmen vom Druckbett schneller ein.',
    bestPractice: '3–4 Schichten (ca. 0,6–0,8 mm Bodendicke).'
  },
  seam_position: {
    key: 'seam_position',
    title: 'Z-Naht-Position (Seam Position)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Bestimmt, wo der Drucker jede geschlossene Wandlinie startet und beendet (Start-/Endpunkt der Schicht).',
    effect: 'Da an diesem Punkt die Extrusion neu ansetzt, entsteht eine kleine mikroskopische Naht – die Platzierung entscheidet, ob diese unsichtbar in einer Ecke liegt oder mitten auf einer Rundung.',
    pitfalls: '"random" verteilt Hunderte kleine Pickel über die gesamte Oberfläche (sieht aus wie Pockennarben / Pickel) und erhöht die Druckzeit durch viele Leerfahrten.',
    bestPractice: '"aligned" (richtet die Naht sauber in einer scharfen Bauteilkante aus) oder "back" (versteckt sie auf der Rückseite).'
  },
  ironing_type: {
    key: 'ironing_type',
    title: 'Glätten / Bügeln (Ironing)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Fährt nach dem Drucken der obersten Schicht nochmals mit der heißen Düse und minimalstem Materialfluss (ca. 10 %) in engen Bahnen über die Fläche.',
    effect: 'Erzeugt nahezu spritzgussglatte, matte Deckflächen ohne sichtbare Extrusionslinien.',
    pitfalls: 'Verlängert die Druckzeit bei großen flachen Teilen deutlich. Bei TPU oder sehr weichen Filamenten verklebt die Düse die Oberfläche und reißt sie auf!',
    bestPractice: '"top" (nur oberste Deckfläche) für Sichtteile, Schilder und Gehäuse-Deckel aus PLA/PETG/ASA; bei TPU deaktiviert lassen.'
  },
  top_surface_pattern: {
    key: 'top_surface_pattern',
    title: 'Deckflächen-Muster (Top Surface Pattern)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Legt das Linienmuster der sichtbaren obersten Schicht fest.',
    effect: 'Bestimmt, wie das Licht auf der Oberseite reflektiert wird und ob an Aussparungen/Löchern sichtbare Übergangsnähte entstehen.',
    pitfalls: 'Normales "rectilinear" druckt Teilbereiche aus unterschiedlichen Richtungen – dadurch entstehen hässliche Glanz-Stufen rund um Schraubenlöcher.',
    bestPractice: '"monotonicline" druckt alle Bahnen konsequent in derselben Richtung und liefert ein homogenes Oberflächenbild. Bei runden Teilen mit einer flachen Deckfläche (Deckel, Untersetzer, Dosen) folgt "archimedeanchords" (Spirale) der Rundung – ohne Richtungsstreifen. Radiale Muster zentrieren sich je Teilfläche, für mehrere getrennte Flächen deshalb nicht geeignet.'
  },
  bottom_surface_pattern: {
    key: 'bottom_surface_pattern',
    title: 'Unterseiten-Muster (Bottom Surface Pattern)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Legt das Linienmuster der untersten, auf der Platte liegenden Schicht fest.',
    effect: 'Auf glatten Platten (Smooth PEI, Cool Plate) ist die Unterseite glänzend und zeigt das Muster deutlich; auf Textured PEI überdeckt die Plattenstruktur das Muster.',
    pitfalls: 'Auf Textured PEI bringt ein anderes Muster optisch nichts. Radiale Muster bei eckigen oder mehrteiligen Unterseiten erzeugen mehrere unruhige Zentren.',
    bestPractice: '"monotonic" für eckige Teile. Für runde Unterseiten auf glatter Platte "archimedeanchords" (Spirale) – sieht aus wie gedreht.'
  },
  avoid_crossing_wall: {
    key: 'avoid_crossing_wall',
    title: 'Wand-Überquerung vermeiden (Avoid Crossing Wall)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Zwingt den Druckkopf bei Leerfahrten (Travel Moves), innerhalb der Bauteilkontur zu bleiben, statt auf direktem Weg über offene Lücken und Außenwände zu fahren.',
    effect: 'Reduziert Fädenziehen (Stringing) und kleine Material-Nasen an den Außenwänden drastisch.',
    pitfalls: 'Verlängert die Druckzeit minimal durch leicht längere Umwege im Inneren.',
    bestPractice: 'Pflicht bei PETG, TPU, PA-CF und allen Bauteilen mit vielen freistehenden Türmen oder Aussparungen.'
  },
  enable_support: {
    key: 'enable_support',
    title: 'Stützstrukturen aktivieren (Enable Support)',
    category: 'support_layout',
    catLabel: 'Stützen & P2S-Layout',
    what: 'Generiert temporäre Stützpfeiler unter Überhängen (> ca. 45–55°) und freischwebenden Bereichen, die nach dem Druck entfernt werden.',
    effect: 'Macht komplexe Geometrien mit horizontalen Vorsprüngen überhaupt erst druckbar.',
    pitfalls: 'Unnötig aktivierte Stützen kosten Zeit, Filament und hinterlassen raue Kontaktflächen auf der Modellunterseite.',
    bestPractice: 'Nur aktivieren, wenn Überhänge steiler als ~50–55° sind oder freischwebende Brücken über 25–30 mm überspannt werden müssen.'
  },
  support_type: {
    key: 'support_type',
    title: 'Stützstruktur-Typ: Tree vs. Normal',
    category: 'support_layout',
    catLabel: 'Stützen & P2S-Layout',
    what: 'Wählt zwischen organischen Baum-Stützen ("tree(auto)"), die sich wie Äste zum Überhang verzweigen, und klassischen senkrechten Stützgittern ("normal(auto)").',
    effect: 'Tree-Supports verbrauchen weniger Material, lassen sich oft in einem Stück abbrechen und erreichen Überhänge vom Druckbett aus, ohne auf dem Modell selbst aufzusetzen.',
    pitfalls: 'Bei sehr großen, völlig flachen horizontalen Decken (z. B. Gehäuse-Unterseiten) sind klassische Normal-Stützen oft tragfähiger als dünne Baum-Äste.',
    bestPractice: '"tree(auto)" als Standard für organische Teile, Bohrlöcher und Schrägen; "normal(auto)" für große, schwere Flach-Überhänge.'
  },
  support_on_build_plate_only: {
    key: 'support_on_build_plate_only',
    title: 'Stützen nur auf Druckplatte (On Build Plate Only)',
    category: 'support_layout',
    catLabel: 'Stützen & P2S-Layout',
    what: 'Verbietet dem Slicer, Stützstrukturen auf sichtbaren Oberflächen des Bauteils selbst abzustellen – Stützen dürfen nur auf dem Heizbett starten.',
    effect: 'Schützt darunterliegende Modellflächen vor hässlichen Narben und Rückständen.',
    pitfalls: 'Wenn ein innenliegender Überhang von der Druckplatte aus nicht erreichbar ist, bleibt er ohne Stütze.',
    bestPractice: 'In 90 % der Fälle aktivieren (1), besonders in Kombination mit Tree-Supports.'
  },
  support_interface_top_layers: {
    key: 'support_interface_top_layers',
    title: 'Stütz-Schnittstellenschichten (Interface Layers)',
    category: 'support_layout',
    catLabel: 'Stützen & P2S-Layout',
    what: 'Druckt unmittelbar unter dem Bauteil-Überhang eine dichte, glatte Zwischenschicht auf die Stützstruktur.',
    effect: 'Das Bauteil liegt auf einer sauberen Fläche statt auf einzelnen Stützlinien – die Unterseite wird wesentlich glatter.',
    pitfalls: '0 Interface-Schichten führen zu durchhängenden, spaghettiförmigen Unterseiten.',
    bestPractice: '2–3 Interface-Schichten mit 0,20 mm Z-Abstand (Top Z Distance) für ein sauberes Gleichgewicht aus glatter Fläche und guter Lösbarkeit.'
  },
  bridge_speed: {
    key: 'bridge_speed',
    title: 'Brückengeschwindigkeit (Bridge Speed)',
    category: 'support_layout',
    catLabel: 'Stützen & P2S-Layout',
    what: 'Verfahrgeschwindigkeit des Druckkopfs beim freien Überspannen von Lücken zwischen zwei Auflagepunkten ohne Stützstruktur.',
    effect: 'Langsames Ziehen unter voller Kühlung spannt den Kunststofffaden straff wie eine Gitarrensaite über den Abgrund.',
    pitfalls: 'Zu schnelle Brücken (> 60 mm/s) reißen ab oder hängen bauchig nach unten durch.',
    bestPractice: '30–40 mm/s kombiniert mit 100 % Overhang-Fan-Speed.'
  },
  initial_layer_speed: {
    key: 'initial_layer_speed',
    title: 'Geschwindigkeit 1. Schicht (Initial Layer Speed)',
    category: 'adhesion_fit',
    catLabel: 'Haftung & Passform',
    what: 'Druckgeschwindigkeit für die allererste Schicht auf dem Heizbett.',
    effect: 'Gibt der Schmelze genug Zeit, sich in die Mikrostruktur der PEI-Platte zu krallen.',
    pitfalls: 'Zu hohe Startgeschwindigkeiten (> 50 mm/s) ziehen feine Konturen, Schraubenlöcher und Ecken wieder vom Bett hoch.',
    bestPractice: '25–35 mm/s für absolut verlässliche Haftung – besonders wichtig bei PETG, ABS, ASA und Nylon.'
  },
  nozzle_diameter: {
    key: 'nozzle_diameter',
    title: 'Düsendurchmesser (Nozzle Diameter)',
    category: 'cooling_material',
    catLabel: 'Kühlung & Filament',
    what: 'Bohrungsdurchmesser der verbauten Hotend-Düse (Standard beim P2S: 0,4 mm).',
    effect: 'Bestimmt Detailauflösung, minimale Linienbreite und maximalen Materialdurchfluss pro Sekunde.',
    pitfalls: 'Muss zwingend zur physisch im P2S eingesetzten Düse passen! Außerdem verstopfen 0,2-mm-Düsen bei faserverstärkten Filamenten (CF/GF/Wood/Glow) sofort.',
    bestPractice: '0,4 mm Allround · 0,2 mm für Miniaturen/feine Schriften (nur ungefülltes Filament) · 0,6 mm (gehärtet) für CF/GF-Filamente und schnelle Funktionsteile.'
  },
  curr_bed_type: {
    key: 'curr_bed_type',
    title: 'Druckplatten-Typ (Build Plate Type)',
    category: 'adhesion_fit',
    catLabel: 'Haftung & Passform',
    what: 'Teilt dem Slicer mit, welche Bauplatte im P2S liegt, damit Betttemperatur und Z-Offset-Kompensation automatisch angepasst werden.',
    effect: 'Sorgt für die richtige Hafttemperatur und passende erste Schicht.',
    pitfalls: 'PETG, TPU oder PA direkt ohne Trennmittel (Klebestift/3DLac) auf eine glatte High-Temp / Smooth-PEI-Platte zu drucken kann beim Ablösen die PEI-Beschichtung ausreißen!',
    bestPractice: 'Textured PEI Plate als universeller Standard für PLA, PETG, ABS, ASA und TPU.'
  },
  print_sequence: {
    key: 'print_sequence',
    title: 'Druckreihenfolge: Nach Schicht vs. Nach Objekt',
    category: 'support_layout',
    catLabel: 'Stützen & P2S-Layout',
    what: 'Legt fest, ob alle Bauteile gleichzeitig Schicht für Schicht ("by layer") oder jedes Bauteil komplett fertiggestellt wird, bevor das nächste beginnt ("by object").',
    effect: '"by object" eliminiert Leerfahrten zwischen Teilen, verhindert Stringing zwischen Bauteilen und rettet alle fertigen Teile, falls ein späteres Teil umkippt.',
    pitfalls: 'Bei "by object" muss rund um jedes Bauteil genug Platz für den gesamten P2S-Druckkopf (ca. 45–50 mm Abstand!) bleiben und die Bauteile dürfen nicht zu hoch sein, sonst kollidiert die X-Achse mit bereits fertigen Teilen!',
    bestPractice: '"by layer" für volle Druckplatten; "by object" für 2–4 kleinere/mittlere Teile aus PETG oder TPU.'
  },
  // UI-Kriterien aus dem Optimierungs-Panel
  ui_profile_balanced: {
    key: 'ui_profile_balanced',
    title: 'Profil: Ausgewogen (Allround)',
    category: 'walls',
    catLabel: 'Optimierungs-Profil',
    what: 'Kombiniert 3 Wandlinien, 15 % kreuzungsfreies Gyroid-Infill und eine ausgerichtete Z-Naht.',
    effect: 'Bietet ein optimales Gleichgewicht aus Stabilität, Druckzeit und Oberflächenqualität ohne Düsenrattern.',
    pitfalls: 'Für hochbelastete Hebel oder extreme Sichtteile sind die Spezialprofile noch gezielter.',
    bestPractice: 'Idealer Startpunkt für 80 % aller Alltagsdrucke.'
  },
  ui_profile_strength: {
    key: 'ui_profile_strength',
    title: 'Profil: Maximale Festigkeit',
    category: 'walls',
    catLabel: 'Optimierungs-Profil',
    what: 'Setzt auf 5 Wandlinien, 25 % Gyroid-Infill, verstärkte Deck-/Bodenschichten und reduzierte Außenwand-Geschwindigkeit (120 mm/s).',
    effect: 'Maximiert die Verschmelzung zwischen den Schichten (Inter-Layer-Adhäsion) und überträgt Zug- und Biegekräfte entlang der Außenwände.',
    pitfalls: 'Erhöht den Materialverbrauch und die Druckzeit spürbar.',
    bestPractice: 'Perfekt für Fahrradhalterungen, Adapter, Clips, Werkzeuge und mechanische Funktionsbauteile.'
  },
  ui_profile_stiffness: {
    key: 'ui_profile_stiffness',
    title: 'Profil: Steifigkeit & Maßhaltigkeit',
    category: 'adhesion_fit',
    catLabel: 'Optimierungs-Profil',
    what: 'Kombiniert 4 Wände, 35 % Crosshatch-Infill, Precise Outer Wall und +0,10 mm Bohrungskompensation.',
    effect: 'Verhindert Verwindung unter Last und sorgt dafür, dass Bohrungen, Lagerpassungen und Gehäuse exakt maßhaltig aus dem Drucker kommen.',
    pitfalls: 'Crosshatch bei 35 % verbraucht mehr Filament als Standard-Infill.',
    bestPractice: 'Ideal für Konstruktionsbauteile, Rahmen, Gehäuse mit Verschraubungen und Lehren.'
  },
  ui_profile_quality: {
    key: 'ui_profile_quality',
    title: 'Profil: Sichtqualität & Finish',
    category: 'speed_quality',
    catLabel: 'Optimierungs-Profil',
    what: 'Reduziert die Schichthöhe auf 0,16 mm, begrenzt die Außenwand auf 90 mm/s gegen VFA-Wellen und aktiviert Monotonic-Line sowie Top-Ironing.',
    effect: 'Erzeugt gleichmäßigen Glanz, minimale Schichtlinien und glatte Deckflächen.',
    pitfalls: 'Deutlich längere Druckzeit; Top-Ironing sollte nicht mit TPU kombiniert werden (wird vom Material-Filter automatisch abgefangen).',
    bestPractice: 'Für Deko-Objekte, Geschenke, sichtbare Gehäuse-Blenden und Prototypen mit Finish-Anspruch.'
  },
  ui_profile_speed: {
    key: 'ui_profile_speed',
    title: 'Profil: Rapid Prototyping',
    category: 'speed_quality',
    catLabel: 'Optimierungs-Profil',
    what: 'Nutzt 0,24 mm Schichthöhe, 2 Wandlinien und 10 % Crosshatch-Infill.',
    effect: 'Verkürzt die Druckzeit um ca. 20–30 %, ohne auf kreuzungsfreies Infill zu verzichten.',
    pitfalls: 'Gröbere Schichtlinien sichtbar und geringere mechanische Belastbarkeit.',
    bestPractice: 'Ideal für erste Passform-Tests, Maß-Dummies und schnelle Iteration.'
  },
  ui_load_focus: {
    key: 'ui_load_focus',
    title: 'Mechanik- & Geometrie-Fokus',
    category: 'walls',
    catLabel: 'Optimierungs-Kriterium',
    what: 'Feinjustierung nach mechanischem Lastfall (Zug/Biegung, Passungen/Bohrungen oder dünne Schalen).',
    effect: 'Schaltet gezielt Spezialparameter wie Alternate Extra Wall, XY-Hole-Compensation oder den Arachne-Wandgenerator dazu.',
    pitfalls: 'Bohrungskompensation bei dekorativen Modellen ist unnötig.',
    bestPractice: 'Bei technischen Konstruktionen immer passend zum primären Belastungs- oder Passungsfall wählen.'
  },
  ui_part_gap: {
    key: 'ui_part_gap',
    title: 'Bauteil-Abstand auf der Platte',
    category: 'support_layout',
    catLabel: 'Layout-Kriterium',
    what: 'Mindestabstand in Millimetern zwischen zwei Bauteilen beim automatischen Anordnen auf dem P2S-Druckbett.',
    effect: 'Verhindert Kollisionen von Brims, Stützstrukturen oder dem Druckkopf.',
    pitfalls: 'Bei aktiviertem Brim von 8 mm muss der Abstand mindestens 16–18 mm betragen, sonst verschmelzen die Brims zweier Teile miteinander.',
    bestPractice: '4–5 mm ohne Brim; mindestens (2 × Brim-Breite + 2 mm) mit Brim; 50 mm bei sequenziellem Druck.'
  },
  filament_type: {
    key: 'filament_type',
    title: 'Filament- / Material-Typ',
    category: 'cooling_material',
    catLabel: 'Kühlung & Filament',
    what: 'Bestimmt die werkstoffspezifische Strategie für Kühlung, Aux-Lüfter, Außenwand-Speed, Verfahrwege und Warping-Schutz.',
    effect: 'Jeder Kunststoff reagiert thermisch völlig anders: PLA braucht maximale Kühlung, während PETG, ABS, ASA und Nylon bei zu viel Luftzug reißen oder sich verziehen.',
    pitfalls: 'Ein PLA-Profil unverändert für PETG oder ABS zu nutzen führt fast immer zu schwacher Layerhaftung, Stringing oder Ablösen vom Bett.',
    bestPractice: 'In Schritt 2 immer das tatsächlich geladene Filament auswählen – die App überschreibt Kühlung und Geschwindigkeiten passend.'
  },
  flow_ratio: {
    key: 'flow_ratio',
    title: 'Flow-Faktor / Flussrate (Flow Ratio)',
    category: 'cooling_material',
    catLabel: 'Kühlung & Filament',
    what: 'Multiplikator für die extrudierte Filamentmenge (1,0 = 100 %). Wird nach einer Flow-Kalibrierung im Slicer gesetzt.',
    effect: 'Kompensiert zu viel oder zu wenig Materialfluss – zu niedrig führt zu Lücken und schwacher Haftung, zu hoch zu Überextrusion, Elefantenfuß und Maßabweichungen.',
    pitfalls: 'Jede neue Filament-Spule (auch gleiche Sorte, andere Charge/Farbe) kann 2–5 % abweichen. Ohne Kalibrierung druckt man mit pauschalen 0,95–1,0 und wundert sich über die Oberfläche.',
    bestPractice: 'Pro Material einmal Flow-Kalibrierung in Bambu Studio durchführen und den gemessenen Wert eintragen. Der Audit warnt, wenn flow_ratio auf 0 steht.'
  },
  max_volumetric_speed: {
    key: 'max_volumetric_speed',
    title: 'Max. Volumenstrom (mm³/s, pro Filament)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Obergrenze, wie viel Kunststoff Volumen pro Sekunde das Hotend schmelzen und sauber extrudieren kann (filament_max_volumetric_speed).',
    effect: 'Begrenzt automatisch alle Geschwindigkeiten, sobald der rechnerische Volumenstrom das Limit erreicht – schützt vor Unterextrusion bei hohem Speed.',
    pitfalls: 'Zu hohes Limit bei TPU oder dickflüssigen Materialien (PETG-CF, PA-CF) erzeugt Unterextrusion und löst sich schichtweise. 0 bedeutet auf manchen Profilen „kein Limit“ – riskant.',
    bestPractice: 'P2S konservativ: PLA ~12–15, PETG ~10, ABS ~12, TPU nur ~3,5, PA-CF ~6, PC ~8 mm³/s. Der Optimierer setzt materialgerechte Limits.'
  },
  retract_length: {
    key: 'retract_length',
    title: 'Retraction (Rückzug) – Länge & Speed',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Wie weit das Filament beim Leerfahrt-Einsatz zurückgezogen wird (retract_length / retract_speed), um Fäden (Stringing) zu vermeiden.',
    effect: 'Zu kurzer Rückzug lässt Fäden zwischen Wänden; zu langer Rückzug / zu hohe Speed kann das Filament im Hotend „mahlen“ (Grind) und zu Unterextrusion nach der Fahrt führen.',
    pitfalls: '0 mm Rückzug bei PETG/TPU produziert praktisch garantiert Stringing. Umgekehrt: zu aggressiver Rückzug bei TPU verstopft den Extruder.',
    bestPractice: 'PLA/PETG mit Direktantrieb: ca. 0,8–1,2 mm bei 30–40 mm/s. TPU deutlich weniger (0,4–0,8 mm) und langsamer. Wipe (Abwischen) zusätzlich aktivieren.'
  },
  nozzle_temperature: {
    key: 'nozzle_temperature',
    title: 'Düsentemperatur (nozzle_temperature)',
    category: 'cooling_material',
    catLabel: 'Kühlung & Filament',
    what: 'Temperatur der Druckdüse während des Drucks (erste Schicht oft separat: nozzle_temperature_initial_layer).',
    effect: 'Bestimmt Schmelzfluss, Layerhaftung und Oberflächenbeschaffenheit. Zu kalt = schlechte Verschmelzung, Risse; zu heiß = Stringing, Durchhängen, glänzende Stellen.',
    pitfalls: 'Jedes Filament hat ein Fenster: PLA ~210–230 °C, PETG ~240–260 °C, ABS/ASA ~240–260 °C, TPU ~220–240 °C, PA-CF ~290–310 °C, PC ~270–290 °C. Ein PLA-Wert für PETG ergibt kalte, spröde Schichten.',
    bestPractice: 'Im Optimierer wird die Temperatur passend zum gewählten Material gesetzt; erste Schicht +5 °C für Haftung. Der Audit warnt, wenn die Datei-Temperatur außerhalb des Materialfensters liegt.'
  },
  bed_temperature: {
    key: 'bed_temperature',
    title: 'Betttemperatur (bed_temperature)',
    category: 'adhesion_fit',
    catLabel: 'Haftung & Passform',
    what: 'Temperatur des beheizten Druckbetts (erste Schicht meist separat: bed_temperature_initial_layer).',
    effect: 'Zu kalt haftet das Bauteil nicht oder hebt an den Ecken (Warping); zu heiß quetscht die erste Schicht (Elefantenfuß) und erschwert das Ablösen.',
    pitfalls: 'PLA ~55–65 °C, PETG ~75–85 °C, ABS/ASA ~95–110 °C (P2S-Bett vorheizen!), TPU ~45–60 °C, PA-CF ~95–110 °C, PC ~105–120 °C. PETG auf glatter Platte ohne Trennschicht zerstört die Beschichtung.',
    bestPractice: 'Materialgerechtes Fenster einhalten, erste Schicht +5 °C, Platte sauber/entfettet. Audit + Optimierer prüfen Bett-Temperatur gegen das erkannte Material.'
  },
  chamber_enclosure: {
    key: 'chamber_enclosure',
    title: 'Gehäuse / Bauraum-Klima (ABS, ASA, PC, PA-CF)',
    category: 'cooling_material',
    catLabel: 'Kühlung & Filament',
    what: 'Der P2S hat einen geschlossenen Bauraum, aber keine aktive Kammerheizung. Tür und Deckel halten die vom Bett erzeugte Wärme im Raum.',
    effect: 'Ein warmer, zugfreier Bauraum (40–60 °C passiv) reduziert Temperaturgradienten – entscheidend gegen Warping und Layer-Splitting bei ABS/ASA/PC/Nylon.',
    pitfalls: 'Geöffnete Tür oder laufender Aux-Lüfter bei ABS/PC erzeugt Zugluft → Ecken lösen sich, Schichten reißen. Umgekehrt braucht PLA den offenen/lüfterstarken Raum.',
    bestPractice: 'Bei ABS/ASA/PC/PA-CF: Tür zu, Deckel drauf, Bett 5–10 Min. vorheizen, Bauteil- und Aux-Lüfter aus (siehe Materialregeln). Bei PLA: maximale Kühlung, Tür kann offen stehen.'
  },
  scarf_seam: {
    key: 'scarf_seam',
    title: 'Scarf Seam (umlaufende Naht statt Punkt)',
    category: 'speed_quality',
    catLabel: 'Speed & Oberfläche',
    what: 'Der P2S kann die Z-Naht als schräge, umlaufende „Scarf“-Naht fahren, statt sie punktuell an einer Stelle zu stapeln.',
    effect: 'Die Naht verteilt sich über eine Schräge – sie ist optisch und mechanisch deutlich unauffälliger als ein harter Naht-Turm.',
    pitfalls: 'Scarf braucht etwas Platz um das Bauteil (Kollisionsgefahr mit Nachbarteilen) und funktioniert nicht bei sehr engen Konturen; kombinieren mit seam_position „aligned“/„back“.',
    bestPractice: 'Für sichtbare Außenflächen Scarf aktivieren, Naht position auf „back“ oder „aligned“ legen – so verschwindet die Naht an einer Kante statt mitten auf der Fläche.'
  }
};
