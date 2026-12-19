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
"""

import gzip
import json
import math
import os
import sys
from datetime import date, timezone, datetime

import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "data", "night-lights")
OUT = os.path.join(ROOT, "heat.json")
META = os.path.join(ROOT, "meta.json")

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


def bake(rad_grid: np.ndarray) -> tuple[dict, int]:
    h, w = rad_grid.shape
    lat = 90.0 - (np.arange(h) + 0.5) * GRID_DEG
    floor = floor_at(lat)[:, None]
    eff = np.maximum(0.0, rad_grid.astype(np.float32) - floor)
    mask = (eff >= MIN_EFF) & (lat[:, None] >= LAT_SOUTH) & (lat[:, None] <= LAT_NORTH)
    ys, xs = np.nonzero(mask)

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
    return {"type": "FeatureCollection", "features": feats}, int(len(ys))


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("사용법: python3 scripts/build-night-lights-heat.py <NASA VIIRS 0.05도 격자 .npy>")
    src = sys.argv[1]
    rad = np.load(src).astype(np.float32)
    if rad.shape != (3600, 7200):
        sys.exit(f"격자 크기가 (3600, 7200)이 아니다: {rad.shape}")

    data, n_points = bake(rad)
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
        "points": n_points,
        "features": len(data["features"]),
        "bytes": raw,
        "gzipBytes": gz,
        "note": "heat.json의 점 하나는 이 격자 한 칸(0.05도)이다. w는 위성이 본 밝기에서 온다. 12장의 날짜별 중앙값이며 2026년 연간 합성이 아니다.",
    }
    with open(META, "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print(
        n_points,
        "points in",
        len(data["features"]),
        "features",
        f"{raw / 1e6:.2f}MB raw / {gz / 1e3:.0f}KB gzip",
    )


if __name__ == "__main__":
    main()
