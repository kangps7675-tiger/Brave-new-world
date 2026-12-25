#!/usr/bin/env python3
"""
NASA VIIRS 야간 복사휘도 격자에서 밝기 등고선 면(public/data/night-lights/glow.json)을 굽는다.

  python3 scripts/fetch-gibs-night-radiance.py --out bm_gibs/viirs_noaa20_2026_median_0.05deg.npy
  python3 scripts/build-night-lights-contours.py bm_gibs/viirs_noaa20_2026_median_0.05deg.npy

heat.json은 5km 칸을 점으로 옮겨 히트맵으로 번지게 했다. 이 파일은 같은 격자를 밝기 단계별 벡터 면으로 옮겨
어디까지 확대해도 가장자리가 또렷하다. 도시 불빛으로 인정할 칸은 build-night-lights-heat.py의 거름망
(극지 유정·플레어, 고립 반점)을 그대로 쓴다.

 - 밝기 장 F = log1p(기준 뺀 복사휘도) / log1p(25), 가우시안 0.7칸으로 한 번 부드럽게 한다.
 - 밝기 단계(BAND_NW) 사이를 채운 면(겹치지 않는 띠)이다. 속성 b는 단계 번호(1부터).
 - 3도 칸으로 잘라 굽는다. 칸마다 1칸씩 겹쳐 등고선을 그려 이웃 칸과 가장자리가 같은 점에서 만난다.
   la·lo는 칸 중심이고 밤낮 식이 쓴다.
 - 좌표는 소수 둘째 자리까지 반올림한다.
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np
from scipy.ndimage import gaussian_filter
import contourpy
from contourpy import FillType

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("heat", os.path.join(HERE, "build-night-lights-heat.py"))
heat = importlib.util.module_from_spec(spec)
spec.loader.exec_module(heat)

OUT = os.path.join(heat.ROOT, "glow.json")
GRID = heat.GRID_DEG
SIGMA = 1.0
BLOCK_CELLS = 60  # 3도
BAND_NW = [0.3, 0.8, 1.8, 4.0, 9.0, 20.0]


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("사용: build-night-lights-contours.py <격자.npy>")
    grid = np.load(sys.argv[1])
    places = heat.load_places(heat.PLACES)
    keep, _lit, eff, _lat, _a, _i = heat.keep_mask(grid, places)
    field = np.log1p(np.where(keep, eff, 0.0)) / math.log1p(heat.E_REF)
    field = gaussian_filter(field, SIGMA).astype(np.float64)
    th = [math.log1p(t) / math.log1p(heat.E_REF) for t in BAND_NW]
    h, w = field.shape
    xs_all = -180.0 + (np.arange(w) + 0.5) * GRID
    ys_all = 90.0 - (np.arange(h) + 0.5) * GRID
    feats = []
    verts = 0
    for y0 in range(0, h, BLOCK_CELLS):
        y1 = min(h, y0 + BLOCK_CELLS + 1)
        for x0 in range(0, w, BLOCK_CELLS):
            x1 = min(w, x0 + BLOCK_CELLS + 1)
            sub = field[y0:y1, x0:x1]
            if sub.max() < th[0]:
                continue
            gen = contourpy.contour_generator(xs_all[x0:x1], ys_all[y0:y1], sub, fill_type=FillType.OuterOffset)
            la = round(90.0 - (y0 + BLOCK_CELLS / 2) * GRID, 1)
            lo = round(-180.0 + (x0 + BLOCK_CELLS / 2) * GRID, 1)
            for i, lo_t in enumerate(th):
                hi_t = th[i + 1] if i + 1 < len(th) else 9.0
                pts, offs = gen.filled(lo_t, hi_t)
                polys = []
                for p, o in zip(pts, offs):
                    rings = []
                    for k in range(len(o) - 1):
                        ring = np.round(p[o[k] : o[k + 1]], 2)
                        if len(ring) < 4:
                            continue
                        rings.append(ring.tolist())
                        verts += len(ring)
                    if rings:
                        polys.append(rings)
                if polys:
                    feats.append(
                        {
                            "type": "Feature",
                            "properties": {"b": i + 1, "la": la, "lo": lo},
                            "geometry": {"type": "MultiPolygon", "coordinates": polys},
                        }
                    )
    out = {"type": "FeatureCollection", "features": feats}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"{OUT} {os.path.getsize(OUT) / 1e6:.1f}MB · 피처 {len(feats)} · 꼭짓점 {verts}")


if __name__ == "__main__":
    main()
