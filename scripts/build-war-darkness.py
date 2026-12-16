#!/usr/bin/env python3
"""
읍면동(adm3)별 파손 건물 비율을 한 장의 이미지로 굽는다.

  python3 scripts/build-war-darkness.py n_buildings_damaged_adm3_t0_655.geojson

입력: Dietrich(ETH Zurich) "An open-source tool for mapping war destruction at scale in Ukraine using
Sentinel-1 time series"의 `n_buildings_damaged_adm3_t0_655.geojson`(Zenodo 15088349, CC BY 4.0).
2022-02부터 2024-02까지를 Sentinel-1 레이더로 읽은 추정이며 이후 기간은 들어 있지 않다.

출력: `public/data/war-darkness/ukraine.png`와 `ukraine.json`.
 - PNG는 메르카토르 격자에 맞춘 RGBA다. 색은 밤 남색, 알파가 «이 자리의 불이 얼마나 꺼졌나»(0~1)다.
 - 읍면동 경계가 블록처럼 보이지 않도록 값을 부드럽게 번지게 한다(가우시안, BLUR_KM).
 - 값은 건물 수 대비 파손 비율(`perc_destroyed`)이라 빈 들판에 포격이 많아도 어두워지지 않는다.
읍면동 평균이라 도시 중심은 실제보다 옅고 변두리는 실제보다 짙게 나온다.
알파 곡선(RAMP_*)은 `src/lib/warDarkness.ts`와 같아야 한다. 테스트가 `ukraine.json`으로 맞춰 본다.
"""

import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "data" / "war-darkness"

# 우크라이나 전체가 들어가는 상자 [서, 남, 동, 북]. 입력 범위(22.1~40.2E, 44.4~52.4N)에 여유를 둔다.
BBOX = (22.0, 44.3, 40.4, 52.5)
PX_DEG = 0.02  # 격자 한 칸(도). 적도 기준 약 2.2km
BLUR_KM = 7.0
# 파손 비율(%) → 어둠(0~1). 이 값 아래는 0, 위는 RAMP_MAX까지 올라간다.
RAMP_FROM = 4.0
RAMP_TO = 35.0
RAMP_GAMMA = 0.8
RAMP_MAX = 0.85
NIGHT_RGB = (3, 6, 15)
# 건물이 이보다 적은 구역은 몇 채만 파손돼도 비율이 크게 튄다(예: 31채 중 4채 = 12.9%). 어둠에 쓰지 않는다.
MIN_BUILDINGS = 300


def merc_y(lat: float) -> float:
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def darkness(perc: np.ndarray) -> np.ndarray:
    t = np.clip((perc - RAMP_FROM) / (RAMP_TO - RAMP_FROM), 0, 1)
    return (t**RAMP_GAMMA) * RAMP_MAX


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("사용법: build-war-darkness.py <n_buildings_damaged_adm3_t0_655.geojson>")
    src = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    w, s, e, n = BBOX
    width = int(round((e - w) / PX_DEG))
    y0, y1 = merc_y(s), merc_y(n)
    px_merc = math.radians(PX_DEG)
    height = int(round((y1 - y0) / px_merc))

    def to_px(lon: float, lat: float) -> tuple[float, float]:
        return (lon - w) / (e - w) * width, (y1 - merc_y(lat)) / (y1 - y0) * height

    # 값을 0~255로 눌러 담는다(파손 비율 0~63.75%). 큰 면부터 칠해 작은 면이 덮어쓴다.
    canvas = Image.new("L", (width, height), 0)
    draw = ImageDraw.Draw(canvas)
    feats = []
    skipped = 0
    for f in src["features"]:
        if float(f["properties"]["n_buildings"]) < MIN_BUILDINGS:
            skipped += 1
            continue
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        pts = [pt for poly in polys for pt in poly[0]]
        lons = [pt[0] for pt in pts]
        lats = [pt[1] for pt in pts]
        area = (max(lons) - min(lons)) * (max(lats) - min(lats))  # 칠하는 순서를 정하는 어림값
        feats.append((area, polys, float(f["properties"]["perc_destroyed"])))
    feats.sort(key=lambda t: -t[0])
    for _, polys, perc in feats:
        value = int(round(min(perc, 63.75) * 4))
        for poly in polys:
            # 구멍(안쪽 고리)은 따로 지우지 않는다. 구멍 자리는 다른 읍면동이 작은 면으로 덮어쓴다.
            draw.polygon([to_px(*pt[:2]) for pt in poly[0]], fill=value)

    perc = np.asarray(canvas, dtype=np.float32) / 4.0
    # 위도에 따라 한 칸의 실제 길이가 다르므로 우크라이나 중심 위도(48.5N)에서 번짐 폭을 잡는다.
    km_per_px = 111.32 * math.cos(math.radians(48.5)) * PX_DEG
    perc = gaussian_filter(perc, sigma=BLUR_KM / km_per_px)
    alpha = darkness(perc)

    rgba = np.zeros((height, width, 4), dtype=np.uint8)
    rgba[..., 0], rgba[..., 1], rgba[..., 2] = NIGHT_RGB
    rgba[..., 3] = np.round(alpha * 255).astype(np.uint8)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, "RGBA").save(OUT_DIR / "ukraine.png", optimize=True)

    meta = {
        "bbox": list(BBOX),
        "width": width,
        "height": height,
        "ramp": {"from": RAMP_FROM, "to": RAMP_TO, "gamma": RAMP_GAMMA, "max": RAMP_MAX},
        "blurKm": BLUR_KM,
        "minBuildings": MIN_BUILDINGS,
        "skippedFeatures": skipped,
        "coverage": "2022-02 ~ 2024-02",
        "source": "Dietrich (ETH Zurich), Sentinel-1 time series war destruction map, CC BY 4.0",
        "sourceUrl": "https://zenodo.org/records/15088349",
        "features": len(src["features"]),
        "maxAlpha": round(float(alpha.max()), 3),
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    (OUT_DIR / "ukraine.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    covered = float((alpha > 0.05).mean())
    print(f"{width}x{height}px, 최대 어둠 {alpha.max():.2f}, 어두워진 칸 {covered:.1%}")


if __name__ == "__main__":
    main()
