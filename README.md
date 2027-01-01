# OurRoom

Eine modulare Lovelace-Raumkarte für Home Assistant. Keine zusätzliche Integration und keine Drittanbieter-Karte erforderlich.

## Installation (Entwicklungsstand 0.1.14)

1. `ourroom.js` nach `/config/www/ourroom.js` kopieren.
2. Unter Einstellungen → Dashboards → Ressourcen als JavaScript-Modul hinzufügen: `/local/ourroom.js`.
3. Browser neu laden und OurRoom im Karteneditor auswählen. Alternativ eine manuelle Karte hinzufügen.

Nach Veröffentlichung eines Releases kann das Repository als benutzerdefiniertes Dashboard-Repository in HACS verwendet werden.

## Beispiel Küche

```yaml
type: custom:ourroom-card
name: Küche
icon: mdi:countertop-outline
compact: true
lights:
  - light.kitchen_ceiling
  - switch.kitchen_cabinet
items:
  - type: sensor
    entity: sensor.kitchen_temperature
    icon: mdi:thermometer
  - type: sensor
    entity: sensor.kitchen_humidity
    icon: mdi:water-percent
  - type: action
    name: 7 Min. Ruhe
    icon: mdi:timer-outline
    service: script.turn_on
    entity: script.kitchen_pause
  - type: toggle
    name: Bewegungsautomatik
    entity: input_boolean.kitchen_motion
    icon: mdi:motion-sensor
  - type: progress
    name: Bewegungspause
    entity: timer.kitchen_pause
    duration: 420
    visibility_entity: timer.kitchen_pause
    visibility_state: active
  - type: progress
    name: Spülmaschine
    entity: sensor.dishwasher_remaining
    unit: minutes
    duration: 7200
    visibility_entity: sensor.dishwasher_status
    visibility_state: running
  - type: status
    name: Spülmaschine fertig
    entity: sensor.dishwasher_status
    icon: mdi:check-circle
    state_labels:
      finished: Kann ausgeräumt werden
    visibility_entity: sensor.dishwasher_status
    visibility_state: finished
```

Alle Beispiel-Entitäten sind Platzhalter. Für die Spülmaschine müssen Status, Einheit und Restzeit deiner Integration entsprechen.

## Optionen

- `name`, `icon`, `icon_color` (optional, z. B. "#eab308"), `compact`, `navigation_path` (interner HA-Pfad)
- `lights`: explizite Liste von light- und switch-Entitäten; bei mindestens einem eingeschalteten Licht schaltet die gemeinsame Aktion alles aus, sonst alles ein.
- `items`: beliebig viele Elemente der Typen sensor, action, toggle, status und progress.
- Jedes Element: `name`, `entity`, `icon`, `icon_color` (optional), `visibility_entity`, `visibility_state` (Standard on).
- Action: `service` (domain.service), optional `target` und `data` nach HA-Service-Syntax; sonst wird entity als Ziel verwendet.
- Toggle: Entität mit turn_on und turn_off.
- Status: optional `state_labels` (Zuordnung Rohzustand → Text).
- Progress: HA-Timer mit finishes_at, numerischer Restwert, HH:MM:SS oder ISO-Zeitstempel. `remaining_attribute` liest alternativ ein Attribut, `unit` seconds/minutes/hours für Zahlen, `duration` in Sekunden zeigt einen Restzeitbalken.
- Sensor: `unit` überschreibt die Einheit, sonst wird die Einheit der Entität verwendet.

Der integrierte Editor kann Raumdaten, Lichtliste und Elemente einschließlich Sichtbarkeitsregeln bearbeiten. Die Entitätssuche findet Entitäts-IDs und Anzeigenamen, unterscheidet fehlende von vorübergehend nicht verfügbaren Entitäten und bietet eine Mehrfachauswahl für Lichter und Switches. Neue ungültige IDs werden nicht übernommen; bestehende Entitäten mit Zustand unavailable bleiben konfigurierbar. Für Raum- und Element-Icons wird die native Home-Assistant-Icon-Auswahl geladen; falls sie in einer HA-Version nicht geladen werden kann, bleibt die manuelle MDI-Eingabe mit häufigen Vorschlägen verfügbar. Die Iconfarbe lässt sich separat für den Raum und jedes Element auswählen oder auf die Standardfarbe zurücksetzen. Erweiterte Aktionsdaten und Zustandsbeschriftungen sind per YAML konfigurierbar.

## Entwicklungsstand

Erster Prototyp. Automatische RAUM-/Bereichserkennung steht noch aus. Timer, Gerätezustände und Automationen werden weiterhin von HA verwaltet. Die Karte selbst stellt sie dar und ruft Aktionen auf.

## Tests

`node tests/smoke.cjs` prüft die zentrale Logik mit simulierten HA-Zuständen und Service-Aufrufen. Ein Live-Test in Home Assistant ist zusätzlich erforderlich.

## Zustandsfarben und Symbolbuttons (0.1.3)

Im Editor unter **Farben je Zustand** die Farben für on/off wählen oder die Rot-Grün-Vorgabe übernehmen. Weitere Rohzustände lassen sich per YAML ergänzen. Ohne passende Regel gilt die normale Iconfarbe. Die Beschriftung von Fenster- und Türkontakten ergibt sich aus der Geräteklasse oder aus `state_labels`.

```yaml
type: custom:ourroom-card
name: Küche
compact: true
lights: [light.kitchen]
light_icon_only: true
items:
  - type: sensor
    entity: binary_sensor.kitchen_window
    state_colors:
      "on": "#dc2626"
      "off": "#16a34a"
  - type: action
    name: 7 Min. Ruhe
    icon: mdi:timer-outline
    icon_only: true
    service: script.turn_on
    entity: script.kitchen_pause
  - type: action
    name: Pause beenden
    icon: mdi:timer-off-outline
    icon_only: true
    service: timer.cancel
    entity: timer.kitchen_pause
```

Der Lichtbutton und einzelne Aktionen lassen sich unabhängig auf Symbolansicht umstellen. Der Name bleibt als Tooltip und für Screenreader erhalten. Drei Symbolbuttons benötigen mindestens 148 px Innenbreite (3 × 44 px plus zwei Abstände). Bei weniger Platz brechen die Buttons um.

## Pfadsuche und Farbregeln (0.1.4)

Im Feld **Dashboard-Pfad** nach Dashboard, Ansicht oder Pfad suchen. Die Auswahl lädt beim Öffnen die erreichbaren Lovelace-Konfigurationen. Freie interne Pfade mit / bleiben möglich. Ohne Ansichtspfad wird der Index verwendet.

Unter **Farbregeln** gelten die Regeln von oben nach unten. Der erste Treffer bestimmt die Iconfarbe, danach greifen die bisherigen `state_colors` und die Standardfarbe. Ein-/Aus-Vorgaben erscheinen nur bei binären Entitäten. Beispielwerte für einen Temperatursensor:

```yaml
- type: sensor
  entity: sensor.kitchen_temperature
  icon: mdi:thermometer
  color_rules:
    - {op: lt, value: 18, color: "#3b82f6"}
    - {op: between, value: 18, max: 24, color: "#16a34a"}
    - {op: gt, value: 24, color: "#dc2626"}
```

Vergleiche: `lt`, `lte`, `gt`, `gte`, `between` (beide Grenzen eingeschlossen), `eq`, `ne`, `contains` und `missing` (fehlend, unknown oder unavailable). Zahlen mit Dezimalkomma oder Punkt ohne Einheit eingeben. Textvergleiche nutzen den exakten HA-Rohzustand. Die Regeln gelten für Sensor, Status, Toggle und Progress, jeweils für den Entitätszustand vor einer Anzeigeumrechnung.

## Aktionen mit Statusfarbe (0.1.5)

Bei Aktionen mit Entität bestimmt deren aktueller Zustand die Iconfarbe. Die gleichen Farbregeln wie bei Sensoren gelten auch hier. Bei gesetztem `target` hat dieses für die Ausführung Vorrang vor `entity`. Für eine separate Lampe genügt die Entität allein als Ziel.

```yaml
- type: action
  name: Esstisch
  entity: light.dining_table
  service: light.toggle
  icon: mdi:ceiling-light
  icon_only: true
  state_colors:
    "on": "#ffb300"
    "off": "#808080"
```

Die Aktionssuche verwendet die in Home Assistant verfügbaren Dienste. Suche nach ID, Anzeigename oder Begriffen wie „Umschalten“. Passende Dienste der gewählten Entität erscheinen zuerst. Der Picker prüft keine gerätespezifischen Fähigkeiten. Komplexe Ziele und Aktionsdaten bleiben per YAML konfigurierbar.

## Eigene Statuslogik für Aktionen (0.1.6)

Im Editor unter **Eigene Statuslogik** Bedingungen hinzufügen, Entität suchen und optional ein Attribut wählen. Der Button bewertet den aktuellen Zustand bei jeder relevanten Änderung, unabhängig vom letzten Aufruf der Szene. Die Bedingungen verändern weder die Aktion noch den Inhalt der Szene.

```yaml
- type: action
  name: Standard
  icon: mdi:sofa
  icon_only: true
  entity: scene.living_room_standard
  service: scene.turn_on
  active_color: "#ff9800"
  inactive_color: "#808080"
  active_mode: and
  active_when:
    - entity: light.ceiling
      state: "on"
    - entity: light.indirect
      state: "on"
    - entity: light.indirect
      attribute: brightness
      op: between
      value: 100
      max: 150
```

Nur aufgeführte Entitäten zählen für die Anzeige. Eine separate Tischlampe kann also beliebig geschaltet werden. Soll sie beim Aktivieren der Szene ebenfalls unverändert bleiben, muss sie aus der Szene selbst entfernt sein.

`and` verlangt alle Bedingungen, `or` mindestens eine. Die Vergleichsoperatoren entsprechen den Farbregeln, voreingestellt ist `eq`. Für den Vergleichswert funktionieren `state` oder `value`. Fehlende Entitäten und Attribute erfüllen nur `missing`. Ohne Bedingungen greifen die bisherigen Farbregeln wieder.

## Automatische Entitätsicons (0.1.7)

Bei Sensoren, Statusanzeigen, Aktionen, Schaltern und Fortschrittsanzeigen mit Entität das Icon leer lassen oder **Entitätsicon verwenden** auswählen. OurRoom übergibt den aktuellen Zustand an Home Assistants `ha-state-icon`. Damit kann ein Fensterkontakt je nach Geräteklasse und Zustand das passende Symbol anzeigen. Bestehende Farbregeln gelten weiterhin.

Ein selbst gewähltes Symbol in OurRoom hat Vorrang. Auch ein festes Icon an der Entität in Home Assistant kann den automatischen Wechsel verhindern. Falls das native Element fehlt, verwendet die Karte für Fenster und Türen lokale Ersatzsymbole.


## Sensoren als Symbol (0.1.8)

Bei einem Sensor **Nur Symbol anzeigen** aktivieren oder `icon_only: true` setzen. Der Wert bleibt im Tooltip und für Screenreader verfügbar. Andere Sensoren behalten ihre Werte. Das Icon leer lassen, damit Home Assistant das zum Zustand passende Symbol auswählt.

```yaml
- type: sensor
  name: Küchenfenster
  entity: binary_sensor.kitchen_window
  icon_only: true
  state_colors:
    "on": "#dc2626"
    "off": "#16a34a"
```

## Lichtzustände als Bedingungen übernehmen (0.1.9)

1. Gewünschte Szene in Home Assistant aktivieren und warten, bis die Lampen geschaltet haben.
2. In der Aktion unter **Eigene Statuslogik → Aktuellen Raumzustand übernehmen** den Bereich wählen.
3. **Nur eingeschaltete Lichter** (Vorgabe), **Nur ausgeschaltete Lichter** oder **Alle Lichter** wählen. Die Vorschau zeigt die neuen Bedingungen.
4. **Als Bedingungen übernehmen** anklicken, die UND-/ODER-Auswahl prüfen und die Karte speichern.

OurRoom liest beim Klick einmalig die verfügbaren `light.*` mit Zustand `on` oder `off`. Die Bereichszuordnung der Entität hat Vorrang vor der des Geräts. Die Aktion und ihre Ziele bleiben unverändert. Bestehende Bedingungen werden ergänzt, bereits enthaltene Entitäten übersprungen. **Alle bisherigen Bedingungen ersetzen** entfernt auch manuell angelegte Bedingungen dieser Aktion, sofern passende Lampen gefunden wurden.

Für eine Standardszene mit optionaler Zusatzlampe die Zusatzlampe bei der Aufnahme ausschalten und nur eingeschaltete Lichter mit UND übernehmen. Gruppen, deren Zustand von der Zusatzlampe abhängt, bei Bedarf aus den Bedingungen entfernen. Helligkeit und Lichtfarbe werden nicht erfasst.

## Nur anzeigen, wenn … (0.1.10)

Bei jedem Element eine optionale Entität für die Sichtbarkeit wählen. Danach Vergleich und Wert einstellen. Ohne ausgewählte Entität bleibt das Element sichtbar.

```yaml
- type: sensor
  entity: sensor.badezimmer_luftfeuchtigkeit
  visibility_entity: sensor.badezimmer_luftfeuchtigkeit
  visibility_state: "<= 60"
```

Der Editor zeigt dafür „Kleiner oder gleich“ und den Wert 60 an. Beim Bearbeiten speichert er den Vergleich separat als `visibility_op: lte` mit `visibility_state: "60"`. Zahlen ohne Einheit eingeben. Punkt und Komma sind als Dezimalzeichen möglich.

- `eq`, `ne`, `lt`, `lte`, `gt`, `gte` entsprechen `=`, `!=`, `<`, `<=`, `>`, `>=`. Die Kurzform im YAML immer in Anführungszeichen setzen und ohne `visibility_op` verwenden.
- `between` prüft von `visibility_state` bis `visibility_max` einschließlich beider Grenzen.
- `contains` sucht einen Teil des Zustandstexts.
- `missing` erkennt fehlende Entitäten, `unknown` und `unavailable`. Diese Zustände erfüllen keine numerischen Vergleiche.

Bisherige Zustände ohne Vergleich wie `active` werden weiterhin exakt verglichen. Ohne Wert gilt standardmäßig `"on"`.

## Fortschrittsanzeige bedienen (0.1.11)

Tippen auf Zeile oder Balken öffnet standardmäßig den Home-Assistant-Dialog der Entität. Gedrückt halten hat standardmäßig keine Funktion. Im Editor lassen sich für beide Gesten „Keine Aktion“ und „Mehr Informationen“ auswählen. Bei Timern kann „Gedrückt halten“ zusätzlich nach 600 ms den aktiven oder pausierten Timer direkt abbrechen.

```yaml
- type: progress
  name: Bewegungspause
  entity: timer.bewegungspause
  duration: 480
  visibility_entity: timer.bewegungspause
  visibility_state: active
  tap_action:
    action: more-info
  hold_action:
    action: perform-action
    perform_action: timer.cancel
```

Der Abbruch gilt nur für die angezeigte Timer-Entität. Für die Bedienung ausschließlich über den Dialog die letzten drei Zeilen weglassen.

## Einheitliche Raumkarten (0.1.12)

Im Editor **Kartenhöhe → Einheitlich** auswählen. Im kompakten Modus gilt eine Mindesthöhe von 156 px, sonst 176 px. **Benutzerdefiniert** erlaubt einen eigenen Pixelwert. Bei zusätzlichem Platzbedarf wächst die Karte. Bestehende Karten bleiben dynamisch.

```yaml
type: custom:ourroom-card
name: Flur
compact: true
min_height: uniform
actions_align: bottom
light_icon_only: true
lights:
  - switch.flur
items:
  - type: action
    name: Ruhe
    entity: script.ruhe
    service: script.turn_on
    icon: mdi:timer-outline
    icon_only: true
  - type: progress
    name: Bewegungspause
    entity: timer.bewegungspause
    display: inline
    progress_bar: bottom
    duration: 480
    icon: mdi:timer-outline
    icon_color: "#ff9800"
    visibility_entity: timer.bewegungspause
    visibility_state: active
    hold_action:
      action: perform-action
      perform_action: timer.cancel
```

- `min_height` akzeptiert `uniform`, eine Pixelzahl oder 0 für dynamische Höhe.
- `actions_align: auto` platziert die Buttons bei Mindesthöhe unten, sonst unter den Sensoren. Mit `bottom` oder `normal` lässt sich das gezielt wählen.
- `display: inline` zeigt Icon und Restzeit in der Sensorzeile. Die Gesten liegen auf Icon und Zeit. `row` behält die ausführliche Zeile.
- `progress_bar: auto` zeigt den Balken bei Inline-Anzeige unten am Kartenrand, sonst unter der Zeile. Alternativ sind `bottom` und `none` möglich. Für einen Balken braucht es eine Gesamtdauer in Sekunden oder einen Prozentwert. Mehrere Balken teilen sich den unteren Rand standardmäßig nebeneinander.

## Prozentfortschritt und gestapelte Balken (0.1.13)

Im Editor unter **Anzeigewert → Fortschritt in Prozent** einen Sensor mit Werten von 0 bis 100 verwenden. Der Balken wächst mit dem Fortschritt. Unbekannte oder ungültige Werte erscheinen als Strich mit leerem Balken. Eine feste Dauer ist nicht erforderlich.

```yaml
type: custom:ourroom-card
name: Werkstatt
compact: true
min_height: uniform
progress_bars: stacked
items:
  - type: progress
    name: Drucker A
    entity: sensor.drucker_a_fortschritt
    unit: percent
    icon: mdi:printer-3d
    icon_color: "#03a9f4"
    display: inline
    progress_bar: bottom
    visibility_entity: sensor.drucker_a_status
    visibility_state: running
  - type: progress
    name: Drucker B
    entity: sensor.drucker_b_fortschritt
    unit: percent
    icon: mdi:printer-3d
    icon_color: "#ab75ff"
    display: inline
    progress_bar: bottom
    visibility_entity: sensor.drucker_b_status
    visibility_state: running
```

**Mehrere Balken am Kartenrand → Untereinander** setzt `progress_bars: stacked` auf Kartenebene. Die Reihenfolge folgt den sichtbaren Elementen. Mit `split` liegen die Balken nebeneinander.

Wer die verbleibende Zeit als Text bevorzugt, trägt bei `entity` den Restzeitsensor und bei `unit` dessen Zeiteinheit ein. Ein optionaler `progress_entity` liefert dann unabhängig davon den Prozentwert für den Balken und hat Vorrang vor `duration`.

## Lichtstatus ohne Lichtbutton (0.1.14)

Im Editor **Lichtbutton anzeigen** deaktivieren oder auf Kartenebene `show_light_button: false` setzen. Das Raumicon und die Anzahl eingeschalteter Lichter richten sich weiterhin nach `lights`. Eigene Aktionen bleiben sichtbar. Standardmäßig ist der Lichtbutton aktiviert.

```yaml
type: custom:ourroom-card
name: Flur
lights:
  - light.flur_spot_1
  - light.flur_spot_2
show_light_button: false
items:
  - type: action
    name: 7 Minuten Licht
    entity: timer.flur_licht
    service: timer.start
    data:
      duration: "00:07:00"
```

Das Beispiel setzt eine Automation voraus, die beim Timerstart das Licht einschaltet.
