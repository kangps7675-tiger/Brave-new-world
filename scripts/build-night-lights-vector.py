#!/usr/bin/env python3
"""
전 세계 야경을 손으로 까는 벡터 자료를 굽는다.

  python3 scripts/build-night-lights-vector.py <natural-earth-geojson-폴더>

입력(Natural Earth 10m, 퍼블릭 도메인): ne_10m_urban_areas, ne_10m_roads, ne_10m_populated_places_simple,
ne_10m_admin_0_countries(나라별 밝기 보정에 쓴다), 그리고 `scripts/data/wb-electricity-access-2024.csv`.
출력: `public/data/night-lights/{urban,roads,roads-minor,places}.json` 과 `meta.json`.

 - urban: 도시 면적 다각형. 확대해도 깨지지 않는 벡터라 위성 야경 타일을 대신한다.
 - roads: 큰 고속도로(`roads.json`). 약한 기기도 받는다.
 - roads-minor: 그 밖의 고속도로·간선(`roads-minor.json`). 약한 기기는 받지 않는다.
 - places: 인구가 있는 도시 점. 지구 전체가 보이는 줌에서 도시를 빛 덩어리로 보이게 한다.

좌표는 소수점 셋째 자리(약 110m)로 줄이고 단순화한다. 원본을 그대로 담지 않는다.
세기 규칙은 `src/lib/nightLightsGlobal.ts`가 갖고 있고, 여기서는 값만 굽는다.
이 스크립트가 넣는 밝기 비율 `e`는 곧바로 `scripts/apply-nasa-brightness.py`가 NASA 위성 값으로 덮어쓴다. 모양과 인구(p)를 굽고 나서 그 스크립트를 돌린다.
"""

import csv
import json
import sys
from pathlib import Path

from shapely import STRtree
from shapely.geometry import Point, shape

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "night-lights"

URBAN_TOL = 0.004  # 도 단위 단순화 허용치(약 300m)
URBAN_MIN_SQKM = 0.8  # 이보다 작은 면은 뺀다. 확대 구간은 바탕지도 타일이 맡는다.
ROAD_TOL = 0.005

# ── 리얼리티즘 ─────────────────────────────────────────────────────────────
# 인구가 많다고 다 환하지 않다. 전력이 모자라거나 전쟁으로 꺼진 곳은 굽는 단계에서 줄인다.
# 줄이는 값은 «밝기 비율 e»(1=보통)이다. 나라 단위 e는 두 가지 중 작은 쪽이다.
#  ① 전력 접근률: World Bank SDG 7.1.1(2024, CC BY 4.0)의 인구 대비 접근률 v를 (v/100)^1.5 로 줄인다.
#     접근이 있어도 공급이 불안정해 불빛이 인구만큼 안 나오는 점을 거칠게 반영한 값이다(시작값).
#     ACCESS_FULL(%) 이상이면 줄이지 않는다.
#  ② 아래 COUNTRY_OVERRIDE: 접근률 통계가 «100%»라고 해도 위성 야경이 어두운 나라. 근거를 같이 적는다.
# 도시 단위 CITY_OVERRIDES, 구역 단위 REGION_OVERRIDES는 나라 값 위에 덮어쓴다.
PLACE_MIN_POP = 4000  # 불빛 기준 인구. 이보다 작은 점은 뺀다.
PREC = 3
ACCESS_CSV = Path(__file__).resolve().parent / "data" / "wb-electricity-access-2024.csv"
ACCESS_EXPONENT = 1.5
ACCESS_FULL = 97.5
ACCESS_FLOOR = 0.05  # 접근률이 아주 낮아도 수도 정도는 희미하게 남긴다

# (ISO3: (e, 근거)). 크기를 모르는 나라는 0.6으로 두고 «추정»이라 적었다.
COUNTRY_OVERRIDE = {
    "PRK": (0.1, "NASA 지구관측소(2012~2014): 평양의 희미한 빛 말고는 거의 불빛이 없다"),
    "YEM": (0.47, "NASA Black Marble 월별 분석(Tarnas 외, 2026): 예멘 평균 야간광 -53.3%(2012~2022)"),
    "UKR": (0.79, "같은 분석: 우크라이나 평균 야간광 -21.0%(2019~2024). 전선은 ETH 파괴 마스크가 따로 누른다"),
    "SYR": (0.3, "2015년 인권단체 연합 위성 분석: 시리아 불빛 83% 소멸(알레포 -97%). 현재 값은 모른다: 추정"),
    "CUB": (0.65, "Bloomberg(2026-02): 동부 도시 야간광이 평년 대비 최대 -50%, 전국 정전 반복"),
    "LBN": (0.6, "Reuters(2026-04)가 전한 일 단위 위성 분석: 전쟁·인프라 붕괴로 큰 감소. 크기는 모른다: 추정"),
    "AFG": (0.6, "같은 분석: 아프가니스탄의 큰 감소. 크기는 모른다: 추정"),
    "HTI": (0.6, "같은 분석: 아이티는 경제 위기와 불안정한 전력으로 감소. 크기는 모른다: 추정"),
    "VEN": (0.6, "같은 분석: 베네수엘라도 같은 이유로 감소. 접근률 통계는 100%라 소용없다: 추정"),
}

# 도시 하나. pop은 «불빛 기준 인구»(절대값), pop_factor는 인구에 곱할 값, area_e는 그 도시가 든 면적의 e.
CITY_OVERRIDES = [
    {"iso": "PRK", "name": "Pyongyang", "pop": 300000, "area_e": 0.45,
     "note": "NASA: 평양의 빛은 한국의 작은 도시 수준"},
    {"iso": "SDN", "name": "Khartoum", "pop_factor": 0.34, "area_e": 0.34,
     "note": "하르툼 야간광 -65~67%, 2025년 4분기에도 개전 전보다 66% 낮음(Payne Institute·Purdue 발표)"},
    {"iso": "SDN", "name": "Omdurman", "pop_factor": 0.34, "area_e": 0.34,
     "note": "하르툼 대도시권. 같은 근거"},
]

# 경위도 상자. [서, 남, 동, 북]
REGION_OVERRIDES = [
    {"name": "Gaza Strip", "bbox": (34.2, 31.2, 34.6, 31.6), "e": 0.15,
     "note": "SARI Global(2025-06): 칸유니스·알샤티 등에서 검출되는 불빛이 85% 넘게 감소. 2025년 6월 기준 분석"},
]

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


# Natural Earth 코드(ADM0_A3) → World Bank 코드. 다른 것만 적는다.
NE_TO_WB = {"SDS": "SSD", "SOL": "SOM", "KOS": "XKX"}


def wb_code(ne_code):
    return NE_TO_WB.get(ne_code, ne_code)


def read_access():
    """{ISO3: 전력 접근률(%)}"""
    with ACCESS_CSV.open(encoding="utf-8") as fh:
        rows = csv.DictReader(line for line in fh if not line.startswith("#"))
        return {r["iso3"]: float(r["value"]) for r in rows}


def country_light(access):
    """{ISO3: e}. 접근률로 줄인 값과 COUNTRY_OVERRIDE 중 작은 쪽. 줄일 일이 없으면 싣지 않는다."""
    out = {}
    for iso, v in access.items():
        if v < ACCESS_FULL:
            out[iso] = round(max(ACCESS_FLOOR, (v / 100.0) ** ACCESS_EXPONENT), 3)
    for iso, (e, _note) in COUNTRY_OVERRIDE.items():
        out[iso] = min(out.get(iso, 1.0), e)
    return out


def country_polygons(folder: Path, lights):
    """줄일 나라의 경계 목록 [(ISO3, e, 도형)]와 STRtree 조회용 색인."""
    items = []
    for f in load(folder, "ne_10m_admin_0_countries"):
        iso = wb_code(f["properties"].get("ADM0_A3"))
        if iso in lights:
            items.append((iso, lights[iso], shape(f["geometry"])))
    tree = STRtree([g for _, _, g in items])
    return items, tree


def light_at(pt, countries):
    """점이 줄일 나라 안이면 그 나라의 e, 아니면 None."""
    items, tree = countries
    for idx in tree.query(pt):
        iso, e, poly = items[int(idx)]
        if poly.contains(pt):
            return e
    return None


def region_light(pt):
    """점이 REGION_OVERRIDES 상자 안이면 그 e, 아니면 None."""
    for r in REGION_OVERRIDES:
        w, so, ea, n = r["bbox"]
        if w <= pt.x <= ea and so <= pt.y <= n:
            return r["e"]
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
    """면·선의 밝기 비율. 줄일 일이 없으면 None(=1). 구역 → 도시 → 나라 순으로 덮어쓴다."""
    pt = geom.representative_point()
    e = light_at(pt, countries)
    r = region_light(pt)
    if r is not None:
        e = r if e is None else min(e, r)
    if geom.geom_type in ("Polygon", "MultiPolygon"):
        for city_e, point in anchors:
            if geom.buffer(0.02).contains(point):
                e = city_e
                break
    return e


def road_class(p):
    """0 = 큰 길(고속도로·순환로), 1 = 간선, 2 = 그 밖의 도로. 길이 촘촘할수록 야경 그물이 살아난다."""
    t = p.get("type")
    rank = int(p.get("scalerank") or 9)
    if t in ("Major Highway", "Beltway", "Bypass"):
        return 0
    if t == "Secondary Highway":
        return 1
    if t == "Road" and rank <= 9:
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


def bake_places(folder: Path, countries, anchors):
    """도시 점. `p`는 인구가 아니라 «불빛 기준 인구»라서 어두운 곳은 e만큼 줄이고, 도시 지정은 따로 값을 준다."""
    city = {(c["iso"], c["name"]): c for c in CITY_OVERRIDES}
    out = []
    for f in load(folder, "ne_10m_populated_places_simple"):
        p = f["properties"]
        iso = wb_code(p.get("adm0_a3"))
        pop = int(p.get("pop_max") or 0)
        x, y = f["geometry"]["coordinates"][:2]
        pt = Point(x, y)
        c = city.get((iso, p.get("name")))
        if c is not None:
            pop = c["pop"] if "pop" in c else int(pop * c["pop_factor"])
            anchors.append((c["area_e"], pt))
        else:
            e = light_at(pt, countries)
            r = region_light(pt)
            if r is not None:
                e = r if e is None else min(e, r)
            if e is not None:
                pop = int(pop * e)
        if pop < PLACE_MIN_POP:
            continue
        out.append({"type": "Feature", "properties": {"p": pop}, "geometry": {"type": "Point", "coordinates": [rnd(x), rnd(y)]}})
    return out


def _flat(c):
    if isinstance(c[0], (int, float)):
        yield c
        return
    for x in c:
        yield from _flat(x)


def with_center(feature):
    """낮에는 불빛을 끄려면 지도가 점마다 그 자리의 태양 고도를 알아야 한다.
    la·lo는 도형 바운딩 박스의 중심(소수 1자리, 약 11km)이다. 긴 도로는 중심 하나로 낮밤을 정한다."""
    pts = list(_flat(feature["geometry"]["coordinates"]))
    xs = [p[0] for p in pts]
    ys = [p[1] for p in pts]
    feature["properties"]["la"] = round((min(ys) + max(ys)) / 2, 1)
    feature["properties"]["lo"] = round((min(xs) + max(xs)) / 2, 1)
    return feature


def write(name: str, features):
    features = [with_center(f) for f in features]
    path = OUT / f"{name}.json"
    path.write_text(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")), encoding="utf-8")
    return path.stat().st_size


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    folder = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    lights = country_light(read_access())
    countries = country_polygons(folder, lights)
    anchors = []
    places = bake_places(folder, countries, anchors)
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
            "accessSource": "World Bank SDG 7.1.1 (EG.ELC.ACCS.ZS) 2024, CC BY 4.0",
            "accessExponent": ACCESS_EXPONENT,
            "accessFullAbovePercent": ACCESS_FULL,
            "accessFloor": ACCESS_FLOOR,
            "countries": {iso: round(e, 3) for iso, e in sorted(lights.items())},
            "countryOverrides": {iso: {"e": e, "note": note} for iso, (e, note) in COUNTRY_OVERRIDE.items()},
            "cityOverrides": CITY_OVERRIDES,
            "regionOverrides": [{"name": r["name"], "bbox": list(r["bbox"]), "e": r["e"], "note": r["note"]} for r in REGION_OVERRIDES],
            "note": "e는 밝기 비율(없으면 1). p는 인구가 아니라 불빛 기준 인구. 근거는 이 스크립트 상단 주석.",
        },
        "roadClasses": {"0": "Major Highway(규모 6 이하)", "1": "그 밖의 Major·Secondary Highway", "2": "Road(규모 4 이하)"},
    }
    (OUT / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(meta, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
