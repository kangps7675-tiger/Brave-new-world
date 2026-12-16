#!/usr/bin/env python3
"""
전 세계 야경을 손으로 까는 벡터 자료를 굽는다.

  python3 scripts/build-night-lights-vector.py <natural-earth-geojson-폴더>

입력(Natural Earth 10m, 퍼블릭 도메인): ne_10m_urban_areas, ne_10m_roads, ne_10m_populated_places_simple,
ne_10m_admin_0_countries(나라별 밝기 보정에 쓴다).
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

from shapely.geometry import Point, shape

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "night-lights"

URBAN_TOL = 0.006  # 도 단위 단순화 허용치(약 450m)
URBAN_MIN_SQKM = 3.0  # 이보다 작은 면은 뺀다. 확대 구간은 바탕지도 타일이 맡는다.
ROAD_TOL = 0.008

# 리얼리티즘: 인구가 많다고 다 밝지는 않다. 전력난이 심한 나라는 도시를 어둡게 굽는다.
# 값은 «밝기 비율»(1=보통)이고, 근거는 meta.json의 lightAdjustments에 같이 적는다.
#  - PRK: NASA 지구관측소가 한반도 야경에서 «평양에 희미한 빛 말고는 거의 불빛이 없다»고 설명했고,
#    평양의 빛은 한국의 작은 도시와 비슷하다고 했다(2012). 38 North(2023)는 일부 지역이 나아졌지만
#    미얀마와 견줘도 한참 어둡다고 적었다. 그래서 평양은 인구 대신 «작은 도시급» 값으로 두고,
#    나머지 북한 도시·면적은 0.1로 줄인다.
COUNTRY_LIGHT = {"PRK": 0.1}
# (ISO3, 도시 이름, 불빛 기준 인구). 인구가 아니라 «불빛이 얼마나 되나»를 나타내는 값이다.
CITY_LIGHT_POP = [("PRK", "Pyongyang", 300000)]
# 도시 점이 아닌 면적·도로는 이 나라 안에서 가장 밝은 도시가 든 것만 0.45로 둔다.
CAPITAL_AREA_LIGHT = {"PRK": 0.45}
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


def country_polygons(folder: Path):
    """보정 대상 나라의 경계. {ISO3: shapely 도형}"""
    out = {}
    for f in load(folder, "ne_10m_admin_0_countries"):
        iso = f["properties"].get("ADM0_A3")
        if iso in COUNTRY_LIGHT:
            out[iso] = shape(f["geometry"])
    return out


def light_of(geom, countries):
    """도형이 보정 대상 나라 안이면 (ISO3, 비율), 아니면 None. 대표점으로 가른다."""
    pt = geom.representative_point()
    for iso, poly in countries.items():
        if poly.contains(pt):
            return iso, COUNTRY_LIGHT[iso]
    return None


def load(folder: Path, name: str):
    return json.loads((folder / f"{name}.geojson").read_text(encoding="utf-8"))["features"]


def bake_urban(folder: Path, countries, anchors):
    out = []
    for f in load(folder, "ne_10m_urban_areas"):
        p = f["properties"]
        area = float(p.get("area_sqkm") or 0)
        if area < URBAN_MIN_SQKM:
            continue
        g = shape(f["geometry"]).simplify(URBAN_TOL, preserve_topology=True)
        if g.is_empty or g.geom_type not in ("Polygon", "MultiPolygon"):
            continue
        props = {"a": int(round(area)), "m": round(float(p.get("min_zoom") or 6), 1)}
        e = area_light(g, countries, anchors)
        if e is not None:
            props["e"] = e
        out.append({"type": "Feature", "properties": props, "geometry": poly_coords(g)})
    return out


def area_light(geom, countries, anchors):
    """면·선의 밝기 비율. 보정 대상 나라 밖이면 None(=1). 그 나라의 기준 도시가 든 면은 더 밝게 둔다."""
    hit = light_of(geom, countries)
    if hit is None:
        return None
    iso, ratio = hit
    if geom.geom_type in ("Polygon", "MultiPolygon") and any(geom.buffer(0.02).contains(pt) for pt in anchors.get(iso, [])):
        return CAPITAL_AREA_LIGHT.get(iso, ratio)
    return ratio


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


def bake_roads(folder: Path, countries, anchors):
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
        props = {"c": c}
        e = area_light(g, countries, anchors)
        if e is not None:
            props["e"] = e
        out.append({"type": "Feature", "properties": props, "geometry": geometry})
    return out


def bake_places(folder: Path, anchors):
    """도시 점. `p`는 인구가 아니라 «불빛 기준 인구»라서 전력난 나라는 줄이고, 기준 도시는 따로 값을 준다."""
    overrides = {(iso, name): pop for iso, name, pop in CITY_LIGHT_POP}
    out = []
    for f in load(folder, "ne_10m_populated_places_simple"):
        p = f["properties"]
        iso = p.get("adm0_a3")
        pop = overrides.get((iso, p.get("name")))
        if pop is None:
            pop = int(p.get("pop_max") or 0)
            pop = int(pop * COUNTRY_LIGHT.get(iso, 1.0))
        x, y = f["geometry"]["coordinates"][:2]
        if (iso, p.get("name")) in overrides:
            anchors.setdefault(iso, []).append(Point(x, y))
        if pop < PLACE_MIN_POP:
            continue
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
    countries = country_polygons(folder)
    anchors = {}
    places = bake_places(folder, anchors)
    urban, roads = bake_urban(folder, countries, anchors), bake_roads(folder, countries, anchors)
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
        "lightAdjustments": {
            "countryLight": COUNTRY_LIGHT,
            "cityLightPop": [{"iso3": i, "name": n, "lightPop": p} for i, n, p in CITY_LIGHT_POP],
            "capitalAreaLight": CAPITAL_AREA_LIGHT,
            "note": "e는 밝기 비율(없으면 1). p는 인구가 아니라 불빛 기준 인구. 근거는 이 스크립트 상단 주석.",
        },
        "roadClasses": {"0": "Major Highway(규모 6 이하)", "1": "그 밖의 Major·Secondary Highway", "2": "Road(규모 4 이하)"},
    }
    (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
