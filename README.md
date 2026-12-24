# Costa Rica Travel Tips

Vanessas Lieblingsorte in und um San José als interaktive Seite: drei Startfragen, Filter, Karte, GPS, Deutsch/Englisch und ein Tagesausflug-Planer.

Live: https://pettirosso.github.io/costa_rica_travel_tips/

## Einen Ort hinzufügen oder ändern

Alle Orte stehen in **`data/places.yaml`**. Sonst muss nichts angefasst werden.

1. Auf GitHub `data/places.yaml` öffnen und auf den Stift ✏️ klicken.
2. Einen ähnlichen Eintrag kopieren (alles von `- id:` bis vor das nächste `- id:`) und ans Ende einfügen.
3. Werte anpassen. Die erlaubten Werte stehen ganz oben in der Datei.
   - `id`: eindeutig, klein, mit Bindestrichen, z. B. `cafe-xyz-escalante`
   - `lat` / `lng`: in Google Maps Rechtsklick auf den Ort → die Koordinaten oben anklicken (werden kopiert). Zuerst `lat` (ca. 9–11), dann `lng` (negativ, ca. −83 bis −86).
   - `from_home`: wie weit es von dir ist (`walk`, `city`, `daytrip`, `country`)
   - `walk_time` / `drive_time`: z. B. `10 min` oder `1.5 hrs`
   - Texte unter `en:` (Englisch) und optional `de:` (Deutsch). Fehlt `de`, zeigt die Seite den englischen Text.
4. Unten auf **Commit changes** klicken.
5. Nach etwa einer Minute ist die Seite aktualisiert. Unter dem Reiter **Actions** siehst du, ob die Prüfung grün ✅ ist. Bei rot ❌ steht dort genau, welcher Eintrag welchen Fehler hat.

Wichtig bei YAML: Einrückung mit Leerzeichen (keine Tabs), und hinter jedem Feldnamen ein Doppelpunkt mit Leerzeichen.

Lokal prüfen (optional): `pip install pyyaml && python3 tools/validate.py`

## Aufbau

| Datei | Inhalt |
|---|---|
| `data/places.yaml` | alle Orte |
| `i18n.js` | Texte der Oberfläche (DE/EN) und die praktischen Tipps |
| `app.js` | Logik: Filter, Entfernungen, Karte, Tagesausflug |
| `style.css` | Aussehen |
| `vendor/` | Leaflet (Karte) und js-yaml, lokal eingebunden |
| `tools/validate.py` | Prüfskript, läuft automatisch bei jeder Änderung |

Hinweise:
- Vanessas Wohnung ist bewusst nur ungefähr eingetragen (Barrio Escalante).
- Fahrzeiten ab Vanessa kommen aus `walk_time`/`drive_time`; für andere Startpunkte werden sie aus der Luftlinie geschätzt.
- Die Seite ist nicht für Suchmaschinen freigegeben (`noindex`), aber jeder mit dem Link kann sie öffnen.
- Karten © OpenStreetMap-Mitwirkende. Adresssuche über Nominatim (OpenStreetMap).
