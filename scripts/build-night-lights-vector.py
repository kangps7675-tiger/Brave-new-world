#!/usr/bin/env python3
"""
전 세계 야경을 손으로 까는 벡터 자료를 굽는다.

  python3 scripts/build-night-lights-vector.py <natural-earth-geojson-폴더>

입력(Natural Earth 10m, 퍼블릭 도메인): ne_10m_urban_areas, ne_10m_roads, ne_10m_populated_places_simple.
출력: `public/data/night-lights/{urban,roads,roads-minor,places}.json` 과 `meta.json`.

 - urban: 도시 면적 다각형. 확대해도 깨지지 않는 벡터라 위성 야경 타일을 대신한다.
 - roads: 큰 고속도로(`roads.json`). 약한 기기도 받는다.
 - roads-minor: 그 밖의 고속도로·간선(`roads-minor.json`). 약한 기기는 받지 않는다.
 - places: 인구가 있는 도시 점. 지구 전체가 보이는 줌에서 도시를 빛 덩어리로 보이게 한다.

좌표는 소수점 셋째 자리(약 110m)로 줄이고 단순화한다. 원본을 그대로 담지 않는다.
세기 규칙은 `src/lib/nightLightsGlobal.ts`가 갖고 있고, 여기서는 값만 굽는다.
"""

import json
import sys
from pathlib import Path

from shapely.geometry import shape, mapping

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "night-lights"

URBAN_TOL = 0.006  # 도 단위 단순화 허용치(약 450m)
URBAN_MIN_SQKM = 3.0  # 이보다 작은 면은 뺀다. 확대 구간은 바탕지도 타일이 맡는다.
ROAD_TOL = 0.008
PLACE_MIN_POP = 30000
PREC = 3


def rnd(v):
    return round(v, PREC)


def ring(coords):
    return [[rnd(x), rnd(y)] for x, y in coords]


def poly_coords(geom):
    if geom.geom_type == "Polygon":
        return {"type": "Polygon", "coordinates": [ring(geom.exterior.coords)] + [ring(r.coords) for r in geom.interiors]}
    parts = [
        [ring(p.exterior.coords)] + [ring(r.coords) for r in p.interiors]
        for p in geom.geoms
        if p.geom_type == "Polygon" and not p.is_empty
    ]
    return {"type": "MultiPolygon", "coordinates": parts}


def load(folder: Path, name: str):
    return json.loads((folder / f"{name}.geojson").read_text(encoding="utf-8"))["features"]


def bake_urban(folder: Path):
    out = []
    for f in load(folder, "ne_10m_urban_areas"):
        p = f["properties"]
        area = float(p.get("area_sqkm") or 0)
        if area < URBAN_MIN_SQKM:
            continue
        g = shape(f["geometry"]).simplify(URBAN_TOL, preserve_topology=True)
        if g.is_empty or g.geom_type not in ("Polygon", "MultiPolygon"):
            continue
        out.append(
            {
                "type": "Feature",
                "properties": {"a": int(round(area)), "m": round(float(p.get("min_zoom") or 6), 1)},
                "geometry": poly_coords(g),
            }
        )
    return out


def road_class(p):
    t = p.get("type")
    rank = int(p.get("scalerank") or 9)
    if t == "Major Highway":
        return 0 if rank <= 6 else 1
    if t == "Secondary Highway" and rank <= 7:
        return 1
    if t == "Road" and rank <= 4:
        return 2
    return None


def bake_roads(folder: Path):
    out = []
    for f in load(folder, "ne_10m_roads"):
        p = f["properties"]
        c = road_class(p)
        if c is None:
            continue
        g = shape(f["geometry"]).simplify(ROAD_TOL, preserve_topology=False)
        if g.is_empty:
            continue
        lines = [g] if g.geom_type == "LineString" else list(g.geoms)
        coords = [[[rnd(x), rnd(y)] for x, y in ln.coords] for ln in lines if ln.geom_type == "LineString" and len(ln.coords) >= 2]
        if not coords:
            continue
        geometry = {"type": "LineString", "coordinates": coords[0]} if len(coords) == 1 else {"type": "MultiLineString", "coordinates": coords}
        out.append({"type": "Feature", "properties": {"c": c}, "geometry": geometry})
    return out


def bake_places(folder: Path):
    out = []
    for f in load(folder, "ne_10m_populated_places_simple"):
        p = f["properties"]
        pop = int(p.get("pop_max") or 0)
        if pop < PLACE_MIN_POP:
            continue
        x, y = f["geometry"]["coordinates"][:2]
        out.append({"type": "Feature", "properties": {"p": pop}, "geometry": {"type": "Point", "coordinates": [rnd(x), rnd(y)]}})
    return out


def write(name: str, features):
    path = OUT / f"{name}.json"
    path.write_text(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")), encoding="utf-8")
    return path.stat().st_size


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    folder = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    urban, roads, places = bake_urban(folder), bake_roads(folder), bake_places(folder)
    major = [f for f in roads if f["properties"]["c"] == 0]
    minor = [f for f in roads if f["properties"]["c"] != 0]
    sizes = {
        "urban": write("urban", urban),
        "roads": write("roads", major),
        "roads-minor": write("roads-minor", minor),
        "places": write("places", places),
    }
    meta = {
        "source": "Natural Earth 10m (퍼블릭 도메인): urban areas, roads, populated places",
        "sourceUrl": "https://www.naturalearthdata.com/",
        "counts": {"urban": len(urban), "roads": len(major), "roads-minor": len(minor), "places": len(places)},
        "bytes": sizes,
        "urbanMinSqkm": URBAN_MIN_SQKM,
        "placeMinPop": PLACE_MIN_POP,
        "roadClasses": {"0": "Major Highway(규모 6 이하)", "1": "그 밖의 Major·Secondary Highway", "2": "Road(규모 4 이하)"},
    }
    (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
