# OurRoom

Eine modulare Lovelace-Raumkarte für Home Assistant. Keine zusätzliche Integration und keine Drittanbieter-Karte erforderlich.

## Installation (Entwicklungsstand 0.1.2)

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
