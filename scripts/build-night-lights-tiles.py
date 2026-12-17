#!/usr/bin/env python3
"""
NASA Black Marble 야경을 원본 해상도(약 900m)의 웹 메르카토르 타일로 굽는다.

  python3 scripts/fetch-black-marble.py --out bm_run --year 2025 --factor 2   # 먼저 540타일을 0.0083도로 받는다
  python3 scripts/build-night-lights-tiles.py mosaic --src bm_run --work bm_pyr
  python3 scripts/build-night-lights-tiles.py levels --work bm_pyr
  python3 scripts/build-night-lights-tiles.py emit   --work bm_pyr --out bm_tiles

세 단계로 나눈 것은 한 번에 돌리면 10분을 넘기 때문이다. 단계마다 파일을 남기므로 끊겨도 이어서 돈다.
 - mosaic: 540타일을 한 장(43200×21600)으로 붙이고, 줌 6 메르카토르(32768px 폭)로 펴서 `z6.f16`에 둔다.
 - levels: 줌 6에서 5, 4, ... 0으로 2×2씩 묶는다. 평균과 최대를 섞는 규칙은 전역 이미지(`build-night-lights-nasa.py`)와 같다.
 - emit: 레벨마다 세기와 색을 계산해 512px 타일 PNG로 쓴다. 빈 타일은 쓰지 않는다.
세기 곡선·잡음 기준·위도별 기준·색은 `build-night-lights-nasa.py`의 값을 그대로 쓴다. 그래서 전역 이미지와 타일이 같은 곳에서 같은 밝기로 겹친다.
타일은 8비트 팔레트 PNG다. 색이 세기 하나로 정해지므로 팔레트 256칸이 세기 256단계를 그대로 담는다(0번은 투명).
줌 6은 한 칸이 적도에서 약 1.2km다. 원본 격자(약 0.9km)보다 약간 성기므로 그 위 줌은 굽지 않고 지도가 키워서 보인다.
"""

import argparse
import importlib.util
import json
import math
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("nasa_global", HERE / "build-night-lights-nasa.py")
G = importlib.util.module_from_spec(spec)
spec.loader.exec_module(G)  # 곡선·색 상수와 strength, floor_by_lat을 그대로 쓴다

FACTOR_CELLS = 1200  # 타일 한 장이 2400칸을 2로 묶은 값
GRID_W, GRID_H = 36 * FACTOR_CELLS, 18 * FACTOR_CELLS  # 43200 x 21600
TILE = 512
MAX_Z = 6


def lat_of_rows(z: int, y0: int, n: int) -> np.ndarray:
    size = TILE * (1 << z)
    v = (y0 + np.arange(n) + 0.5) / size
    return np.degrees(2 * np.arctan(np.exp(math.pi * (1 - 2 * v))) - math.pi / 2)


def stage_mosaic(src: Path, work: Path) -> None:
    work.mkdir(parents=True, exist_ok=True)
    mpath = work / "mosaic.f16"
    mos = np.lib.format.open_memmap(mpath.with_suffix(".npy"), mode="w+", dtype=np.float16, shape=(GRID_H, GRID_W))
    tiles = src / "tiles_f2"
    n = 0
    for f in sorted(tiles.glob("h*v*.npy")):
        h, v = int(f.name[1:3]), int(f.name[4:6])
        mos[v * FACTOR_CELLS : (v + 1) * FACTOR_CELLS, h * FACTOR_CELLS : (h + 1) * FACTOR_CELLS] = np.load(f)
        n += 1
    mos.flush()
    print("붙인 타일", n)

    size = TILE * (1 << MAX_Z)
    out = np.lib.format.open_memmap(work / "z6.npy", mode="w+", dtype=np.float16, shape=(size, size))
    deg_row = 180.0 / GRID_H
    for ty in range(1 << MAX_Z):
        y0 = ty * TILE
        lats = lat_of_rows(MAX_Z, y0, TILE)
        if lats.max() < G.LAT_SOUTH or lats.min() > G.LAT_NORTH:
            out[y0 : y0 + TILE] = 0
            continue
        rows = ((90.0 - lats) / deg_row - 0.5).astype(np.float32)
        r0 = max(int(math.floor(rows.min())) - 1, 0)
        r1 = min(int(math.ceil(rows.max())) + 2, GRID_H)
        band = np.asarray(mos[r0:r1], dtype=np.float32)
        # OpenCV remap은 32767칸을 넘으면 못 쓴다. 가로는 먼저 줄이고 세로는 두 줄을 직접 섞는다
        wide = cv2.resize(band, (size, band.shape[0]), interpolation=cv2.INTER_AREA)
        rr = np.clip(rows - r0, 0, band.shape[0] - 1.001)
        lo = np.floor(rr).astype(int)
        f = (rr - lo).astype(np.float32)[:, None]
        merc = wide[lo] * (1 - f) + wide[lo + 1] * f
        merc[(lats > G.LAT_NORTH) | (lats < G.LAT_SOUTH)] = 0
        merc[merc < 0] = 0
        out[y0 : y0 + TILE] = merc.astype(np.float16)
        print("줌 6 타일 줄", ty, flush=True)
    out.flush()


def stage_levels(work: Path) -> None:
    prev = np.load(work / "z6.npy", mmap_mode="r")
    for z in range(MAX_Z - 1, -1, -1):
        size = TILE * (1 << z)
        cur = np.lib.format.open_memmap(work / f"z{z}.npy", mode="w+", dtype=np.float16, shape=(size, size))
        chunk = min(size, 1024)
        for y0 in range(0, size, chunk):
            a = np.asarray(prev[2 * y0 : 2 * (y0 + chunk)], dtype=np.float32)
            b = a.reshape(chunk, 2, size, 2)
            mean = b.mean(axis=(1, 3))
            peak = b.max(axis=(1, 3))
            cur[y0 : y0 + chunk] = (0.6 * mean + 0.4 * np.maximum(mean, 0.55 * peak)).astype(np.float16)
        cur.flush()
        print("레벨", z, "완료", flush=True)
        prev = np.load(work / f"z{z}.npy", mmap_mode="r")


def palette() -> tuple[bytes, bytes]:
    xs = [s for s, _ in G.COLOR_STOPS]
    t = np.arange(256) / 255.0
    rgb = np.stack([np.interp(t, xs, [c[i] for _, c in G.COLOR_STOPS]) for i in range(3)], axis=-1)
    alpha = np.power(t, G.ALPHA_GAMMA) * G.ALPHA_MAX * 255
    alpha[0] = 0
    return rgb.round().clip(0, 255).astype(np.uint8).tobytes(), alpha.round().clip(0, 255).astype(np.uint8).tobytes()


def stage_emit(work: Path, out: Path, zooms: list[int]) -> None:
    pal, pal_alpha = palette()
    stats = {}
    for z in zooms:
        arr = np.load(work / f"z{z}.npy", mmap_mode="r")
        n = 1 << z
        written = 0
        nbytes = 0
        for ty in range(n):
            lats = lat_of_rows(z, ty * TILE, TILE)
            if lats.max() < G.LAT_SOUTH or lats.min() > G.LAT_NORTH:
                continue
            band = np.asarray(arr[ty * TILE : (ty + 1) * TILE], dtype=np.float32)
            t = G.strength(band, G.floor_by_lat(lats))
            idx_all = np.round(t * 255).astype(np.uint8)
            idx_all[(lats > G.LAT_NORTH) | (lats < G.LAT_SOUTH)] = 0
            for tx in range(n):
                idx = idx_all[:, tx * TILE : (tx + 1) * TILE]
                if not idx.any():
                    continue
                im = Image.fromarray(idx, "P")
                im.putpalette(pal)
                d = out / str(z) / str(tx)
                d.mkdir(parents=True, exist_ok=True)
                p = d / f"{ty}.png"
                im.save(p, transparency=pal_alpha)
                written += 1
                nbytes += p.stat().st_size
        stats[z] = {"tiles": written, "bytes": nbytes}
        print(f"줌 {z}: {written}장, {nbytes / 1e6:.1f}MB", flush=True)
    meta = out / "meta.json"
    old = json.loads(meta.read_text()) if meta.exists() else {"levels": {}}
    old["levels"].update({str(k): v for k, v in stats.items()})
    old.update(
        {
            "source": "NASA Black Marble VNP46A4(연간, 2025) · Román et al. 2018",
            "tileSize": TILE,
            "maxZoom": MAX_Z,
            "bbox": [-180.0, G.LAT_SOUTH, 180.0, G.LAT_NORTH],
            "format": "png8-palette-alpha",
            "year": 2025,
            "pxDeg": round(360.0 / (TILE * (1 << MAX_Z)), 5),
            "note": "원본 격자 약 900m. 2025년 연간 평균이라 그 뒤의 정전·피격은 들어 있지 않다.",
        }
    )
    meta.write_text(json.dumps(old, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("stage", choices=["mosaic", "levels", "emit"])
    ap.add_argument("--src", default="bm_run")
    ap.add_argument("--work", default="bm_pyr")
    ap.add_argument("--out", default="bm_tiles")
    ap.add_argument("--zooms", default="0,1,2,3,4,5,6")
    a = ap.parse_args()
    work = Path(a.work)
    if a.stage == "mosaic":
        stage_mosaic(Path(a.src), work)
    elif a.stage == "levels":
        stage_levels(work)
    else:
        stage_emit(work, Path(a.out), [int(x) for x in a.zooms.split(",")])


if __name__ == "__main__":
    main()
