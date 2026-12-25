#!/usr/bin/env python3
"""
전역 야경 히트맵 점(public/data/night-lights/heat.json)을 NASA VIIRS 복사휘도 격자에서 직접 굽는다.

  python3 scripts/fetch-gibs-night-radiance.py --out bm_gibs/viirs_noaa20_2026_median_0.05deg.npy
  python3 scripts/build-night-lights-heat.py bm_gibs/viirs_noaa20_2026_median_0.05deg.npy   (numpy 필요)

입력은 0.05도(약 5.5km) 격자 7200×3600 한 장이다. 행 0이 90°N, 열 0이 180°W, 값은 nW/cm²/sr.
scripts/fetch-gibs-night-radiance.py가 NASA GIBS `VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance`
("At Sensor Radiance (Day/Night Band, VIIRS, NOAA-20)") 2026년 12장의 중앙값으로 만든다.

지금까지 heat.json은 Natural Earth의 도시 면·도로·작은 도시에서 점을 뽑았다. 그 점들은 도시가 있어야만
찍혀서 실제 위성 사진의 도시권 외곽·연안 벨트·촌락 불빛 밀도를 못 냈다(2026-12-19 필성 지시:
"지금 길은 선명한데 도시 불빛이 빈약해보여 … 99퍼 똑같이 최신 2026년도 사진으로"). 이제 위성이 본
격자 한 칸을 점 하나로 그대로 옮긴다. 점의 가중치 w는 위성 밝기에서 바로 온다.

 - 한 칸의 밝기 L에서 위도별 잡음 기준(scripts/apply-nasa-brightness.py와 같은 floor_at: 중위도 0.5nW,
   북위 52°→72°·남위 46°→56°에서 최대 2.1nW)을 뺀 값을 쓴다. 극지 설원·오로라·달빛은 이 기준에 걸러진다.
 - L − 기준이 MIN_EFF(0.2nW) 미만인 칸은 점을 찍지 않는다. 사막·바다·시골의 바탕 잡음이 주황 안개가 되지 않게 한다.
 - w = log1p(L − 기준) / log1p(25), 0.05~1.0을 0.1 단위로 반올림(0.1~1.0). 25nW 이상은 1.0이다.
 - 같은 3도 칸·같은 w끼리 MultiPoint 하나로 묶는다. properties의 la·lo는 밤낮 식이 쓰는 3도 칸 중심이다.
 - 위도 -60~75 밖은 뺀다(극야·극지 관측 가장자리의 잡음).
 - 좌표는 소수 둘째 자리까지 반올림해 싣는다(0.05도 격자에서 0.005도 이내, 약 500m — 화면에서 구분되지 않는다).

도시 야경만 남기고 유정·구름을 뺀다(2026-12-19 필성 지시: "잔여 구름·유정 화염(Yamal 등)의 시각적 거슬림
여부 … 유정화면은 분리해야할 듯"):
 - 잡음·잔여 구름은 보통 1~2칸짜리 고립 반점으로 남는다. 8방향으로 이어진 점 덩어리(연결 요소)가
   ISOLATED_MAX_CELLS(2)칸 이하이면서 0.15도 안에 populated place(places.json)도 없으면 버린다.
   동네 중심에 딱 붙어 있는 1~2칸짜리 실제 작은 마을 불빛은 남긴다(나중에 places.json 점·도로가 이어 맡는다).
 - 북위 60도 이상은 시베리아·북미 북극의 유전·가스전 플레어(Yamal, Yamburg, Bovanenkovo 등)와 설원 잔광이
   도시 불빛보다 훨씬 강하게 찍힌다. 이 위도에서는 places.json의 도시에서 그 인구에 비례한 거리
   (ARCTIC_CITY_BASE_DEG + ARCTIC_CITY_EXTRA_DEG × √(인구/100만)) 안에 있는 칸만 남긴다.
   레이캬비크·헬싱키·무르만스크·트롬쇠·노릴스크·페어뱅크스·앵커리지·상트페테르부르크 북부 같은 실제 도시는
   그대로 남고, 도시와 떨어진 야말반도 유정 불꽃은 빠진다. 유정·가스 화재는 전용
   energyAnomalies(NASA FIRMS) 레이어에서 따로 본다.
"""

import gzip
import json
import math
import os
import sys
from datetime import timezone, datetime

import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "data", "night-lights")
OUT = os.path.join(ROOT, "heat.json")
META = os.path.join(ROOT, "meta.json")
PLACES = os.path.join(ROOT, "places.json")

GRID_DEG = 0.05
LAT_SOUTH = -60.0
LAT_NORTH = 75.0
NOISE_FLOOR = 0.5  # nW/cm²/sr. apply-nasa-brightness.py와 같은 값
POLAR_FROM = 52.0
POLAR_EXTRA = 1.6
LAT_NORTH_FLOOR = 72.0
LAT_SOUTH_FLOOR = -56.0
E_REF = 25.0  # nW. 이 이상이면 w=1
MIN_EFF = 0.2  # nW. 이 밑은 점을 찍지 않는다
LEVELS = 10  # w = 0.1 … 1.0
BLOCK = 3.0  # 도. 같은 3도 칸·같은 w끼리 묶는다

# 고립 반점(잔여 구름·외딴 플레어) 제거
ISOLATED_MAX_CELLS = 2  # 8방향 연결 요소가 이 칸 수 이하이면 고립 반점으로 본다
ISOLATED_PLACE_DEG = 0.15  # 이 거리(도) 안에 populated place가 있으면 실제 마을 불빛으로 남긴다

# 극지 유정·가스 플레어 제거(북위 60도 이상은 도시에서 충분히 가까운 칸만 남긴다)
ARCTIC_LAT_FROM = 60.0
ARCTIC_CITY_BASE_DEG = 0.30
ARCTIC_CITY_EXTRA_DEG = 0.70
ARCTIC_CITY_FULL_POP = 1_000_000.0

DEMO_DATES = [
    "2026-01-18", "2026-02-17", "2026-03-19", "2026-04-17",
    "2026-05-16", "2026-06-15", "2026-07-14", "2026-08-12",
    "2026-09-11", "2026-10-10", "2026-11-09", "2026-12-09",
]


def floor_at(lat: np.ndarray) -> np.ndarray:
    """위도별 잡음 기준(nW). apply-nasa-brightness.py의 floor_at과 같은 식이다."""
    n = np.clip((lat - POLAR_FROM) / (LAT_NORTH_FLOOR - POLAR_FROM), 0.0, 1.0)
    s = np.clip((-lat - 46.0) / (-LAT_SOUTH_FLOOR - 46.0), 0.0, 1.0)
    return NOISE_FLOOR + POLAR_EXTRA * np.maximum(n, s)


def arctic_city_radius_deg(pop: float) -> float:
    """극지에서 이 인구의 도시 불빛으로 인정할 반경(도). 인구 4천이면 약 0.34도, 100만이면 1.0도."""
    return ARCTIC_CITY_BASE_DEG + ARCTIC_CITY_EXTRA_DEG * math.sqrt(min(max(pop, 0.0), ARCTIC_CITY_FULL_POP) / ARCTIC_CITY_FULL_POP)


def load_places(path: str) -> list[tuple[float, float, float]]:
    """places.json에서 (경도, 위도, 인구) 목록을 읽는다."""
    with open(path, encoding="utf-8") as f:
        feats = json.load(f)["features"]
    out = []
    for feat in feats:
        lo, la = feat["geometry"]["coordinates"][:2]
        pop = float(feat.get("properties", {}).get("p", 0) or 0)
        out.append((float(lo), float(la), pop))
    return out


def label_components(mask: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """8방향으로 이어진 True 덩어리에 번호를 매긴다(배경은 0). 반환: (label, sizes)."""
    h, w = mask.shape
    lab = np.zeros((h, w), np.int32)
    cur = 0
    ys, xs = np.nonzero(mask)
    for y0, x0 in zip(ys.tolist(), xs.tolist()):
        if lab[y0, x0]:
            continue
        cur += 1
        lab[y0, x0] = cur
        stack = [(y0, x0)]
        while stack:
            y, x = stack.pop()
            for yy in range(max(0, y - 1), min(h, y + 2)):
                for xx in range(max(0, x - 1), min(w, x + 2)):
                    if mask[yy, xx] and lab[yy, xx] == 0:
                        lab[yy, xx] = cur
                        stack.append((yy, xx))
    sizes = np.bincount(lab.ravel(), minlength=cur + 1)
    return lab, sizes


def place_zone(places: list[tuple[float, float, float]], radius_of) -> np.ndarray:
    """각 populated place에서 radius_of(pop) 안에 드는 격자 칸을 True로 칠한 마스크."""
    h = int(round(180.0 / GRID_DEG))
    w = int(round(360.0 / GRID_DEG))
    lat_centers = 90.0 - (np.arange(h) + 0.5) * GRID_DEG
    lon_centers = -180.0 + (np.arange(w) + 0.5) * GRID_DEG
    zone = np.zeros((h, w), bool)
    for lon, la, pop in places:
        r = radius_of(pop)
        if r <= 0.0:
            continue
        y0 = max(0, int(math.floor((90.0 - (la + r)) / GRID_DEG)))
        y1 = min(h, int(math.floor((90.0 - (la - r)) / GRID_DEG)) + 1)
        cos = max(0.1, math.cos(math.radians(la)))
        dlon = r / cos
        x0 = max(0, int(math.floor((lon - dlon + 180.0) / GRID_DEG)))
        x1 = min(w, int(math.floor((lon + dlon + 180.0) / GRID_DEG)) + 1)
        if y0 >= y1 or x0 >= x1:
            continue
        dy = lat_centers[y0:y1, None] - la
        dx = (lon_centers[None, x0:x1] - lon) * cos
        zone[y0:y1, x0:x1] |= (dy * dy + dx * dx) <= r * r
    return zone


def keep_mask(rad_grid: np.ndarray, places: list[tuple[float, float, float]]):
    """도시 불빛으로 인정할 칸. 반환: (keep, lit, eff, lat, 극지 제외, 고립 제외). 등고선 굽기(build-night-lights-contours.py)도 같은 거름망을 쓴다."""
    h, w = rad_grid.shape
    lat = 90.0 - (np.arange(h) + 0.5) * GRID_DEG
    floor = floor_at(lat)[:, None]
    eff = np.maximum(0.0, rad_grid.astype(np.float32) - floor)
    lit = (eff >= MIN_EFF) & (lat[:, None] >= LAT_SOUTH) & (lat[:, None] <= LAT_NORTH)

    # 1) 북위 60도 이상은 도시(인구 비례 반경)에서 가까운 칸만 남긴다. 야말 등 유정·가스 플레어와 설원 잔광을 뺀다.
    arctic = lat[:, None] >= ARCTIC_LAT_FROM
    city_zone = place_zone(places, arctic_city_radius_deg)
    drop_arctic = lit & arctic & ~city_zone

    # 2) 고립된 1~2칸 반점(잔여 구름·외딴 해상/극지 플레어)은 뺀다. 다만 동네(places.json) 바로 옆이면 작은 마을 불빛으로 남긴다.
    #    극지 필터를 먼저 적용한 뒤 덩어리를 세야, 60도 선 바로 아래에서 위쪽 이웃만 빠져 고립되는 점이 생기지 않는다.
    remaining = lit & ~drop_arctic
    comp, sizes = label_components(remaining)
    small = remaining & (sizes[comp] <= ISOLATED_MAX_CELLS)
    near_town = place_zone(places, lambda _pop: ISOLATED_PLACE_DEG)
    drop_isolated = small & ~near_town

    keep = remaining & ~drop_isolated
    return keep, lit, eff, lat, drop_arctic, drop_isolated


def bake(rad_grid: np.ndarray, places: list[tuple[float, float, float]]) -> tuple[dict, dict]:
    keep, lit, eff, lat, drop_arctic, drop_isolated = keep_mask(rad_grid, places)
    ys, xs = np.nonzero(keep)

    e = np.log1p(eff[ys, xs]) / math.log1p(E_REF)
    level = np.clip(np.rint(e * LEVELS), 1, LEVELS).astype(np.int32)
    lon = -180.0 + (xs + 0.5) * GRID_DEG
    latp = 90.0 - (ys + 0.5) * GRID_DEG

    groups: dict[tuple[int, int, int], list[list[float]]] = {}
    for la, lo, lv in zip(latp.tolist(), lon.tolist(), level.tolist()):
        key = (math.floor(la / BLOCK), math.floor(lo / BLOCK), lv)
        groups.setdefault(key, []).append([round(lo, 2), round(la, 2)])

    feats = [
        {
            "type": "Feature",
            "properties": {
                "w": level_ / LEVELS,
                "la": round(by * BLOCK + BLOCK / 2, 1),
                "lo": round(bx * BLOCK + BLOCK / 2, 1),
            },
            "geometry": {"type": "MultiPoint", "coordinates": coords},
        }
        for (by, bx, level_), coords in sorted(groups.items())
    ]
    stats = {
        "litCells": int(lit.sum()),
        "points": int(len(ys)),
        "droppedIsolatedCells": int(drop_isolated.sum()),
        "droppedArcticCells": int(drop_arctic.sum()),
        "droppedTotalCells": int((drop_isolated | drop_arctic).sum()),
        "features": len(feats),
    }
    return {"type": "FeatureCollection", "features": feats}, stats


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("사용법: python3 scripts/build-night-lights-heat.py <NASA VIIRS 0.05도 격자 .npy>")
    src = sys.argv[1]
    rad = np.load(src).astype(np.float32)
    if rad.shape != (3600, 7200):
        sys.exit(f"격자 크기가 (3600, 7200)이 아니다: {rad.shape}")

    places = load_places(PLACES)
    data, stats = bake(rad, places)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    raw = os.path.getsize(OUT)
    with open(OUT, "rb") as f:
        gz = len(gzip.compress(f.read(), 9))

    meta = json.loads(open(META, encoding="utf-8").read())
    meta["heat"] = {
        "dataset": "NASA GIBS VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance — At Sensor Radiance (Day/Night Band, VIIRS, NOAA-20)",
        "url": "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&LAYERS=VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance&FORMAT=image/png&TRANSPARENT=FALSE&WIDTH=7200&HEIGHT=3600&BBOX=-180,-90,180,90&TIME={YYYY-MM-DD}",
        "colormapUrl": "https://gibs.earthdata.nasa.gov/colormaps/v1.3/VIIRS_DayNightBand_At_Sensor_Radiance.xml",
        "year": 2026,
        "months": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
        "dates": DEMO_DATES,
        "latestDate": DEMO_DATES[-1],
        "baked": datetime.now(timezone.utc).date().isoformat(),
        "gridDeg": GRID_DEG,
        "minEffNw": MIN_EFF,
        "noiseFloorNw": NOISE_FLOOR,
        "refNw": E_REF,
        "levels": LEVELS,
        "points": stats["points"],
        "features": stats["features"],
        "bytes": raw,
        "gzipBytes": gz,
        "filters": {
            "isolatedMaxCells": ISOLATED_MAX_CELLS,
            "isolatedPlaceDeg": ISOLATED_PLACE_DEG,
            "arcticLatFrom": ARCTIC_LAT_FROM,
            "arcticCityBaseDeg": ARCTIC_CITY_BASE_DEG,
            "arcticCityExtraDeg": ARCTIC_CITY_EXTRA_DEG,
            "arcticCityFullPop": int(ARCTIC_CITY_FULL_POP),
            "litCells": stats["litCells"],
            "droppedIsolatedCells": stats["droppedIsolatedCells"],
            "droppedArcticCells": stats["droppedArcticCells"],
            "droppedTotalCells": stats["droppedTotalCells"],
        },
        "note": "heat.json의 점 하나는 이 격자 한 칸(0.05도)이다. w는 위성이 본 밝기에서 온다. 12장의 날짜별 중앙값이며 2026년 연간 합성이 아니다. 고립된 1~2칸 반점(잔여 구름·플레어)과 북위 60도 이상 도시 밖 유정·가스 플레어는 뺐다. 유정 화재는 energyAnomalies(NASA FIRMS) 레이어에서 따로 본다.",
    }
    with open(META, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(
        stats["points"],
        "points in",
        stats["features"],
        "features (lit",
        stats["litCells"],
        "- isolated",
        stats["droppedIsolatedCells"],
        "- arctic",
        stats["droppedArcticCells"],
        ")",
        f"{raw / 1e6:.2f}MB raw / {gz / 1e3:.0f}KB gzip",
    )


if __name__ == "__main__":
    main()
