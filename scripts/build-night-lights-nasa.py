#!/usr/bin/env python3
"""
NASA Black Marble 연간 야경(VNP46A4)을 지구본 전역뷰용 이미지 한 장으로 굽는다.

주의: 지도는 이제 이 이미지가 아니라 `build-night-lights-tiles.py`가 구운 원본 해상도 타일을 쓴다. 이 파일은 타일 스크립트가
곡선·색·잡음 기준 상수와 `strength` 함수를 가져다 쓰는 자리로 남아 있고, 단독으로 돌리면 8km 칸 이미지를 만든다(지도에 연결돼 있지 않다).

  python3 scripts/fetch-black-marble.py --out bm_out --year 2025   # 먼저 540타일을 받아 0.05도 합성본을 만든다
  python3 scripts/build-night-lights-nasa.py bm_out/blackmarble_2025_0.05deg.npz

출력: `public/data/night-lights/nasa-global.png`(RGBA, 웹 메르카토르)와 `nasa-global.json`(범위·곡선·출처).
알파가 불빛의 세기이고 색은 어두운 곳이 주황, 밝은 곳이 흰빛이다. 지도에서는 MapLibre image 소스로 깐다.

 - 입력은 이미 nW/cm²/sr 단위다. 눈·얼음에 비친 달빛과 센서 잡음이 낮은 값(0.4~0.5 nW)으로 깔려 있어
   NOISE_FLOOR 아래는 잘라 낸다. 극지는 위도 범위 밖으로 둔다.
 - 밝기 곡선은 로그다. 도시 한가운데(수십 nW)와 시골 마을(1~2 nW)이 한 장에서 같이 읽히게 하려는 것이다.
 - 지도 이미지는 위도를 메르카토르로 펴야 MapLibre가 제대로 얹는다. 경도는 균등하다.
 - 나라별 전력 보정(`build-night-lights-vector.py`의 e 값)은 여기에 곱하지 않는다. 위성이 본 불빛에 이미
   북한·분쟁지의 어둠이 들어 있다. 2025년 연간 평균이라 2026년의 정전은 없다.
"""

import json
import math
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "night-lights"

LAT_NORTH = 72.0  # 이 위쪽은 눈 반사 잡음뿐이라 자른다
LAT_SOUTH = -56.0  # 남극 대륙은 뺀다
WIDTH = 4800  # 경도 0.075도(적도에서 약 8km)

NOISE_FLOOR = 0.5  # nW/cm²/sr. 이 아래는 불빛으로 보지 않는다
KNEE = 1.0  # 로그 곡선의 무릎
REF = 120.0  # 이 값에서 세기 1
POLAR_FROM = 52.0
POLAR_EXTRA = 1.6  # nW. 북위 72도(자르는 선)에서 기준이 이만큼 더 올라간다
ALPHA_GAMMA = 0.95
ALPHA_MAX = 0.97

# 세기(0~1) → 색. 어두운 곳은 주황, 밝은 곳은 흰빛
COLOR_STOPS = [
    (0.00, (255, 138, 40)),
    (0.30, (255, 176, 84)),
    (0.65, (255, 218, 150)),
    (1.00, (255, 246, 226)),
]


def merc_y(lat_deg: float) -> float:
    return math.log(math.tan(math.pi / 4 + math.radians(lat_deg) / 2))


def floor_by_lat(lats: np.ndarray) -> np.ndarray:
    """눈 반사 잡음은 높은 위도일수록 크다. 북위 52도부터 기준을 올려 72도에서 +POLAR_EXTRA까지 간다"""
    n = np.clip((lats - POLAR_FROM) / (LAT_NORTH - POLAR_FROM), 0, 1)
    sth = np.clip((-lats - 46.0) / (-LAT_SOUTH - 46.0), 0, 1)
    return NOISE_FLOOR + POLAR_EXTRA * np.maximum(n, sth)


def strength(rad: np.ndarray, floor: np.ndarray) -> np.ndarray:
    v = np.clip(rad - floor[:, None], 0, None)
    t = np.log1p(v / KNEE) / math.log1p(REF / KNEE)
    return np.clip(t, 0, 1)


def main() -> None:
    src = Path(sys.argv[1])
    z = np.load(src)
    rad = z["rad"].astype(np.float32)
    year = int(z["year"])
    h0, w0 = rad.shape  # 3600 x 7200, 위쪽이 북위 90도
    px_deg = 360.0 / w0

    # 경도는 평균으로 줄이되 도시 한가운데가 눌리지 않게 평균과 최대를 섞는다
    h1 = round(h0 * WIDTH / w0)
    mean = cv2.resize(rad, (WIDTH, h1), interpolation=cv2.INTER_AREA)
    peak = cv2.resize(rad, (WIDTH, h1), interpolation=cv2.INTER_NEAREST)
    small = 0.6 * mean + 0.4 * np.maximum(mean, peak * 0.55)
    deg1 = 180.0 / h1

    y_n, y_s = merc_y(LAT_NORTH), merc_y(LAT_SOUTH)
    rad_per_px = 2 * math.pi / WIDTH
    height = round((y_n - y_s) / rad_per_px)
    ys = y_n - (np.arange(height) + 0.5) * rad_per_px
    lats = np.degrees(2 * np.arctan(np.exp(ys)) - math.pi / 2)
    rows = ((90.0 - lats) / deg1 - 0.5).astype(np.float32)
    map_y = np.repeat(rows[:, None], WIDTH, axis=1)
    map_x = np.tile(np.arange(WIDTH, dtype=np.float32)[None, :], (height, 1))
    merc = cv2.remap(small, map_x, map_y, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)

    t = strength(merc, floor_by_lat(lats))
    alpha = np.power(t, ALPHA_GAMMA) * ALPHA_MAX

    xs = [s for s, _ in COLOR_STOPS]
    rgb = np.stack([np.interp(t, xs, [c[i] for _, c in COLOR_STOPS]) for i in range(3)], axis=-1)

    img = np.dstack([rgb, alpha * 255]).round().clip(0, 255).astype(np.uint8)
    OUT.mkdir(parents=True, exist_ok=True)
    png = OUT / "nasa-global.png"
    Image.fromarray(img, "RGBA").save(png)

    meta = {
        "source": "NASA Black Marble VNP46A4(연간, 달빛 보정, 눈 없는 합성) · Román et al. 2018",
        "year": year,
        "bbox": [-180.0, LAT_SOUTH, 180.0, LAT_NORTH],
        "size": [WIDTH, height],
        "noiseFloorNw": NOISE_FLOOR,
        "polar": {"fromLat": POLAR_FROM, "extraNw": POLAR_EXTRA},
        "curve": {"knee": KNEE, "ref": REF, "alphaGamma": ALPHA_GAMMA, "alphaMax": ALPHA_MAX},
        "pxDeg": round(px_deg * w0 / WIDTH, 4),
        "note": "경도 0.075도 격자. 2025년 연간 평균이라 그 뒤의 정전·피격은 들어 있지 않다.",
    }
    (OUT / "nasa-global.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    kb = png.stat().st_size / 1024
    print(f"{png.name} {WIDTH}x{height} {kb:.0f}KB, 알파 평균 {alpha.mean():.4f}, 알파>0.5 {float((alpha > 0.5).mean()):.4f}")


if __name__ == "__main__":
    main()
