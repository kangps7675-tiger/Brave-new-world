#!/usr/bin/env python3
"""
건물별 격자(`extract-war-grid.py`의 출력)를 «불이 얼마나 꺼졌나» 이미지 한 장으로 굽는다.

  python3 scripts/build-war-darkness-buildings.py war_grid.npz

읍면동 평균(`build-war-darkness.py`)은 도시 중심이 변두리와 섞여 옅어졌다. 이쪽은 약 1km 격자라서
마리우폴 중심과 외곽이 따로 보인다. 출력 형식·알파 곡선·파일 이름은 같아서 화면 코드는 그대로다.

격자마다 «파손 의심 건물 비율»을 구한 뒤 점수 문턱의 오탐·적중 비율로 보정한다.
  파손 비율 = (의심 비율 − 오탐률) / (적중률 − 오탐률), 0~1로 자른다.
오탐률 3.9%와 적중률 61.2%는 서부 우크라이나·크림의 손대지 않은 건물과 UNOSAT 파괴·심각 건물에서 잰 값이다(문턱 40).
UNOSAT 표본은 이미 파괴된 곳을 위주로 골라서 실제 적중률은 이보다 낮을 수 있고, 그러면 파손 비율이 낮게 나온다.
"""

import json
import math
import sys
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "data" / "war-darkness"

BBOX = (22.0, 44.3, 40.4, 52.5)
PX_DEG = 0.01  # 출력 한 칸(도), 약 1.1km
BLUR_KM = 2.5
TPR, FPR = 0.612, 0.039
# 번진 뒤에도 이 수보다 건물이 적은 칸은 비율이 튀므로 쓰지 않는다(들판·바다).
MIN_BUILDINGS = 40.0
RAMP_FROM, RAMP_TO, RAMP_GAMMA, RAMP_MAX = 4.0, 35.0, 0.8, 0.85
NIGHT_RGB = (3, 6, 15)


def merc_y(lat: float) -> float:
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def darkness(perc: np.ndarray) -> np.ndarray:
    t = np.clip((perc - RAMP_FROM) / (RAMP_TO - RAMP_FROM), 0, 1)
    return (t**RAMP_GAMMA) * RAMP_MAX


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("사용법: build-war-darkness-buildings.py <war_grid.npz>")
    z = np.load(sys.argv[1])
    n, f40, src_px = z["n"].astype(np.float32), z["f40"].astype(np.float32), float(z["px"])
    w, s, e, nn = BBOX
    # 번짐 폭은 우크라이나 중심 위도(48.5N)의 경도 한 칸 길이로 잡는다.
    km_per_px = 111.32 * math.cos(math.radians(48.5)) * src_px
    sigma = BLUR_KM / km_per_px
    n_b, f_b = gaussian_filter(n, sigma), gaussian_filter(f40, sigma)
    share = np.where(n_b >= MIN_BUILDINGS, f_b / np.maximum(n_b, 1e-6), 0.0)
    perc = np.clip((share - FPR) / (TPR - FPR), 0, 1) * 100.0
    perc[n_b < MIN_BUILDINGS] = 0.0

    # 위경도 격자를 메르카토르 행으로 옮긴다. 지도 이미지 소스가 메르카토르라서다.
    width = int(round((e - w) / PX_DEG))
    y0, y1 = merc_y(s), merc_y(nn)
    height = int(round((y1 - y0) / math.radians(PX_DEG)))
    rows = np.arange(height)
    merc = y1 - (rows + 0.5) / height * (y1 - y0)
    lat = np.degrees(2 * np.arctan(np.exp(merc)) - math.pi / 2)
    src_row = np.clip(((nn - lat) / src_px).astype(int), 0, perc.shape[0] - 1)
    out = perc[src_row][:, : perc.shape[1]]
    assert out.shape[1] == width, (out.shape, width)
    alpha = darkness(out)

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
        "calibration": {"threshold": 40, "truePositiveRate": TPR, "falsePositiveRate": FPR},
        "buildings": int(z["n"].sum()),
        "coverage": "2021-02 ~ 2023-11 (분기 12개)",
        "source": "Dietrich (ETH Zurich), Sentinel-1 time series war destruction map, building-level predictions, CC BY 4.0",
        "sourceUrl": "https://zenodo.org/records/15088349",
        "maxAlpha": round(float(alpha.max()), 3),
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    (OUT_DIR / "ukraine.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{width}x{height}px, 최대 어둠 {alpha.max():.2f}, 어두워진 칸 {float((alpha > 0.05).mean()):.1%}")


if __name__ == "__main__":
    main()
