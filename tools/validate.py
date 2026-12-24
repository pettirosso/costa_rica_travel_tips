#!/usr/bin/env python3
"""Prüft data/places.yaml auf Tippfehler. Aufruf: python3 tools/validate.py"""
import sys, yaml, pathlib
ALLOWED = {
  "categories": {"explore","food","cafe","nightlife","shopping","tours"},
  "landscape": {"beach","volcano","mountains","waterfall","forest","lake_river","park","city"},
  "activities": {"hiking","swimming","wildlife","hot_springs","boat","snorkel_surf","culture","play"},
  "closed": {"mon","tue","wed","thu","fri","sat","sun"},
}
SINGLE = {"from_home": {"walk","city","daytrip","country",None}, "effort": {"easy","moderate","hard",None},
          "kids": {"great","good","limited","no"}, "indoor": {"yes","partly","no",None}}
path = pathlib.Path(__file__).resolve().parent.parent / "data" / "places.yaml"
try:
    places = yaml.safe_load(path.read_text(encoding="utf-8"))
except yaml.YAMLError as e:
    print("❌ YAML-Formatfehler (meist falsche Einrückung oder fehlender Doppelpunkt):\n", e); sys.exit(1)
errors, ids = [], set()
for i, p in enumerate(places, 1):
    where = f"Eintrag {i} ({p.get('name','ohne Namen')})"
    for key in ("id", "name", "categories", "kids", "en"):
        if not p.get(key): errors.append(f"{where}: '{key}' fehlt")
    if p.get("id") in ids: errors.append(f"{where}: id '{p.get('id')}' gibt es doppelt")
    ids.add(p.get("id"))
    for key, ok in ALLOWED.items():
        for v in p.get(key) or []:
            if v not in ok: errors.append(f"{where}: '{v}' ist kein erlaubter Wert für {key} (erlaubt: {', '.join(sorted(ok))})")
    for key, ok in SINGLE.items():
        if p.get(key) not in ok: errors.append(f"{where}: '{p.get(key)}' ist kein erlaubter Wert für {key}")
    lat, lng = p.get("lat"), p.get("lng")
    if (lat is None) != (lng is None): errors.append(f"{where}: lat und lng müssen beide gesetzt sein")
    if lat is not None and not (8 <= float(lat) <= 11.5 and -86 <= float(lng) <= -82.5):
        errors.append(f"{where}: Koordinaten {lat}, {lng} liegen nicht in Costa Rica (lat zuerst, lng negativ?)")
    pr = p.get("price")
    if pr:
        lv, ty = pr.get("level"), pr.get("type")
        if ty not in ("food", "entry"): errors.append(f"{where}: price.type muss food oder entry sein")
        elif lv is not None and lv not in ({1,2,3,4} if ty == "food" else {0,1,2,3}): errors.append(f"{where}: price.level {lv} passt nicht zu {ty}")
if errors:
    print(f"❌ {len(errors)} Problem(e) gefunden:"); [print("  -", e) for e in errors]; sys.exit(1)
print(f"✅ Alles in Ordnung – {len(places)} Orte.")
