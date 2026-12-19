#!/usr/bin/env python3
"""
NASA GIBS의 VIIRS(Suomi NPP 계열 NOAA-20) 야간 복사휘도에서 2026년 전 세계 0.05도 격자를 만든다.

  pip install requests numpy pillow
  python3 scripts/fetch-gibs-night-radiance.py --out bm_gibs/viirs_noaa20_2026_median_0.05deg.npy

쓰는 자료 (공개·로그인 없음)
  - 레이어: NASA GIBS `VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance`
    ("At Sensor Radiance (Day/Night Band, VIIRS, NOAA-20)").
    NASA Black Marble(VNP46A1)과 같은 VIIRS 주야간 밴드(DNB)의 하루 복사휘도 영상이다.
    https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1
      &SRS=EPSG:4326&LAYERS=VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance
      &FORMAT=image/png&TRANSPARENT=FALSE&WIDTH=7200&HEIGHT=3600&BBOX=-180,-90,180,90&TIME=<YYYY-MM-DD>
  - 색상표: https://gibs.earthdata.nasa.gov/colormaps/v1.3/VIIRS_DayNightBand_At_Sensor_Radiance.xml
    복사휘도 0~38.2 nW/cm²/sr를 180단계 회색(rgb 7~255)으로 칠한다. 회색 0은 그 날 관측이 없는 칸이다.
  - LAADS의 월간·연간 합성(VNP46A3·VNP46A4)은 Earthdata 로그인이 필요하므로 여기서는 쓰지 않는다.
    GIBS에는 2026년 연간·월간 합성이 아직 없고, 이 일일 복사휘도가 2026년을 담은 NASA 위성 자료다.

하는 일
  1. 2026년 매월 하루씩 고른 12장(기본값: 2026-01-18 … 2026-12-09)을 7200×3600 PNG로 받는다.
     날짜를 받으면 받은 PNG는 캐시 폴더에 남고 다시 받지 않는다.
  2. 색상표로 회색 픽셀을 nW/cm²/sr로 되돌린다. 0(관측 없음)은 결측으로 둔다.
  3. 칸마다 12장의 중앙값을 낸다. 구름·달빛은 날마다 옮겨 다녀 중앙값에서 걷히고 도시 불빛은 남는다.
  4. 0.05도(3600×7200) float32 배열을 .npy로 저장한다. 행 0이 90°N, 열 0이 180°W다.
     이 파일을 scripts/build-night-lights-heat.py에 넘기면 heat.json이 나온다.
"""

import argparse
import io
import os
import re
import sys
import time
from pathlib import Path

import numpy as np

GIBS_WMS = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi"
LAYER = "VIIRS_NOAA20_DayNightBand_At_Sensor_Radiance"
COLORMAP_URL = "https://gibs.earthdata.nasa.gov/colormaps/v1.3/VIIRS_DayNightBand_At_Sensor_Radiance.xml"
DEFAULT_DATES = [
    "2026-01-18", "2026-02-17", "2026-03-19", "2026-04-17",
    "2026-05-16", "2026-06-15", "2026-07-14", "2026-08-12",
    "2026-09-11", "2026-10-10", "2026-11-09", "2026-12-09",
]
WIDTH, HEIGHT = 7200, 3600  # 0.05도
BLOCK_ROWS = 300


def requests_session():
    try:
        import requests
    except ImportError:
        sys.exit("requests가 필요하다. pip install requests numpy pillow")
    s = requests.Session()
    s.headers["User-Agent"] = "verdict-globe-night-lights/1.0 (data build script)"
    return s


def fetch(s, url: str, dest: Path, timeout: int = 180) -> None:
    r = s.get(url, timeout=timeout)
    r.raise_for_status()
    dest.write_bytes(r.content)


def radiance_lut(s, cache: Path) -> np.ndarray:
    """회색 0~255 → nW/cm²/sr 보간표. 0은 결측이라 0으로 둔다."""
    cm = cache / "VIIRS_DayNightBand_At_Sensor_Radiance.xml"
    if not cm.exists():
        print(f"색상표 받는 중: {COLORMAP_URL}", flush=True)
        fetch(s, COLORMAP_URL, cm, timeout=60)
    text = cm.read_text(encoding="utf-8")
    m = re.search(r'<ColorMap title="Radiance"[^>]*>(.*?)</ColorMap>', text, re.S)
    if not m:
        sys.exit("색상표에서 Radiance 표를 못 찾았다.")
    entries = re.findall(
        r'<ColorMapEntry rgb="(\d+),(\d+),(\d+)"[^>]*sourceValue="\[([^,]+),([^\)]+)\)"', m.group(1)
    )
    gray = np.array([int(r) for r, _g, _b, _lo, _hi in entries], dtype=np.float32)
    # 각 단계의 가운데 값. 마지막(38.2 이상)은 아래 경계를 그대로 쓴다.
    value = np.array(
        [
            (float(lo) + min(float(hi), float(lo) + 1.0)) / 2.0 if float(hi) > float(lo) else float(lo)
            for _r, _g, _b, lo, hi in entries
        ],
        dtype=np.float32,
    )
    lut = np.interp(np.arange(256), gray, value).astype(np.float32)
    lut[0] = 0.0
    return lut


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True, help="출력 .npy 경로")
    ap.add_argument("--cache", default="", help="PNG·색상표 캐시 폴더(기본: 출력 파일 옆 gibs_cache)")
    ap.add_argument("--dates", default=",".join(DEFAULT_DATES), help="쉼표로 구분한 YYYY-MM-DD 목록")
    ap.add_argument("--no-download", action="store_true", help="캐시에 있는 PNG만 쓴다")
    args = ap.parse_args()

    from PIL import Image

    out_path = Path(args.out)
    cache = Path(args.cache) if args.cache else out_path.parent / "gibs_cache"
    cache.mkdir(parents=True, exist_ok=True)
    dates = [d.strip() for d in args.dates.split(",") if d.strip()]
    s = requests_session()
    lut = radiance_lut(s, cache)

    files: list[Path] = []
    for d in dates:
        f = cache / f"gibs_{LAYER}_{d.replace('-', '')}.png"
        if not f.exists():
            if args.no_download:
                sys.exit(f"캐시에 없다: {f}")
            print(f"{d} 받는 중…", flush=True)
            t0 = time.time()
            fetch(
                s,
                f"{GIBS_WMS}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326"
                f"&LAYERS={LAYER}&STYLES=&FORMAT=image/png&TRANSPARENT=FALSE"
                f"&WIDTH={WIDTH}&HEIGHT={HEIGHT}&BBOX=-180,-90,180,90&TIME={d}",
                f,
            )
            print(f"  {f.stat().st_size / 1e6:.1f}MB {time.time() - t0:.0f}초", flush=True)
        files.append(f)

    images = []
    for f in files:
        im = Image.open(f)
        if im.size != (WIDTH, HEIGHT):
            sys.exit(f"{f.name} 크기가 {(WIDTH, HEIGHT)}가 아니다: {im.size}")
        images.append(im.convert("L"))

    # 12장을 한꺼번에 float로 들고 있으면 메모리가 모자라다. 가로 300줄씩 잘라 중앙값을 낸다.
    grid = np.zeros((HEIGHT, WIDTH), dtype=np.float32)
    for y0 in range(0, HEIGHT, BLOCK_ROWS):
        y1 = min(HEIGHT, y0 + BLOCK_ROWS)
        stack = np.empty((len(images), y1 - y0, WIDTH), dtype=np.float32)
        for i, im in enumerate(images):
            a = np.asarray(im.crop((0, y0, WIDTH, y1)), dtype=np.float32)
            a[a == 0] = np.nan  # 그 날 관측 없음
            stack[i] = a
        with np.errstate(all="ignore"):
            med = np.nanmedian(stack, axis=0)
        med = np.nan_to_num(med, nan=0.0)
        grid[y0:y1] = lut[med.astype(np.uint8)]
        del stack
        print(f"  {y1}/{HEIGHT}줄", flush=True)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    np.save(out_path, grid)
    print(
        f"끝. {out_path} ({out_path.stat().st_size / 1e6:.1f}MB) · 날짜 {len(dates)}장 · "
        f"평균 {grid.mean():.3f} · 99% {np.percentile(grid, 99):.2f} · 최대 {grid.max():.1f} nW/cm²/sr"
    )


if __name__ == "__main__":
    main()
