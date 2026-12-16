"""Готовит web/src/firs.json: границы диспетчерских зон (FIR) и их названия для вкладки «Полёт».
Источник: VATSpy Data Project (github.com/vatsimnetwork/vatspy-data-project), лицензия CC BY-SA 4.0.
Запуск: python tools/firs.py  (скачивает свежие данные; нужны shapely и babel).
Границы упрощены до ~1 км, координаты хранятся в сотых долях градуса."""
import json, sys, urllib.request
from pathlib import Path
from babel import Locale
from shapely.geometry import shape

RAW = "https://raw.githubusercontent.com/vatsimnetwork/vatspy-data-project/master/"
OUT = Path(__file__).resolve().parent.parent / "web" / "src" / "firs.json"
RU = Locale("ru").territories
EN = {v: k for k, v in Locale("en").territories.items() if len(k) == 2}
FIX = {"Russia": "RU", "United States": "US", "United Kingdom": "GB", "South Korea": "KR", "North Korea": "KP", "Iran": "IR",
       "Syria": "SY", "Vietnam": "VN", "Laos": "LA", "Bolivia": "BO", "Venezuela": "VE", "Tanzania": "TZ", "Moldova": "MD",
       "Czech Republic": "CZ", "Macedonia": "MK", "Ivory Coast": "CI", "Congo": "CG", "Democratic Republic of the Congo": "CD",
       "Taiwan": "TW", "Brunei": "BN", "Micronesia": "FM", "Palestine": "PS", "Cape Verde": "CV", "Swaziland": "SZ", "Burma": "MM", "Myanmar": "MM",
       "Turkiye": "TR", "USA": "US", "Puerto Rico, USA": "PR", "Bosnia-Herzegovina": "BA", "Congo (Democratic Republic)": "CD",
       "Congo (Republic)": "CG", "Cote D'Ivoire": "CI", "French Guyana": "GF", "Hong Kong SAR": "HK", "Surinam": "SR", "Trinidad and Tobago": "TT"}

def get(name):
    with urllib.request.urlopen(RAW + name, timeout=60) as r: return r.read().decode("utf-8")

def sections(text):
    out, cur = {}, None
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith(";"): continue
        if line.startswith("["): cur = out.setdefault(line.strip("[]"), []); continue
        if cur is not None: cur.append(line.split("|"))
    return out

def country(prefix, countries):
    name = countries.get(prefix[:2]) or countries.get(prefix[:1])
    if not name: return ""
    iso = FIX.get(name) or EN.get(name)
    return RU.get(iso, name) if iso else name

def main():
    dat, geo = sections(get("VATSpy.dat")), json.loads(get("Boundaries.geojson"))
    countries = {r[1]: r[0] for r in dat["Countries"] if len(r) > 1}
    firs, pre = {}, {}
    for r in dat["FIRs"]:
        icao, name, cs, bound = (r + ["", "", "", ""])[:4]
        bound = bound or icao
        if bound not in firs or icao == bound: firs[bound] = {"n": name, "i": icao}   # имя зоны берём у её собственного кода
        for p in {icao, cs} - {""}: pre.setdefault(p, bound)
    uir = {r[0]: r[2].split(",") for r in dat["UIRs"] if len(r) > 2}
    out = []
    for f in geo["features"]:
        bid = f["properties"]["id"]; meta = firs.get(bid, {"n": bid, "i": bid})
        g = shape(f["geometry"]).simplify(0.015, preserve_topology=True)
        if g.is_empty: continue
        polys = [p for p in (g.geoms if g.geom_type == "MultiPolygon" else [g])]
        rings = [[v for x, y in p.exterior.coords for v in (round(x * 100), round(y * 100))] for p in polys]
        minx, miny, maxx, maxy = g.bounds
        out.append({"id": bid, "n": meta["n"], "i": meta["i"], "c": country(meta["i"], countries),
                    "o": f["properties"].get("oceanic") == "1", "b": [round(minx * 100) - 1, round(miny * 100) - 1, round(maxx * 100) + 1, round(maxy * 100) + 1], "r": rings})
    OUT.write_text(json.dumps({"src": "VATSpy Data Project, CC BY-SA 4.0", "f": out, "pre": pre, "uir": uir}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(OUT, len(out), "зон,", OUT.stat().st_size // 1024, "КБ")

if __name__ == "__main__": sys.exit(main())
