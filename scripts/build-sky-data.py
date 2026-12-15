#!/usr/bin/env python3
"""
하늘 자료를 만든다: public/sky/stars.json, public/sky/milkyway.json.

입력은 d3-celestial 0.7.35(BSD-3-Clause, Olaf Frohn)의 data 폴더다.
  npm pack d3-celestial && tar xzf d3-celestial-*.tgz
  python3 scripts/build-sky-data.py package/data

별: stars.6.json(히파르코스 별, 6등급까지, J2000). 적경·적위·등급·B-V 색지수만 남긴다.
은하수: mw.json의 겹친 등고선 5겹을 적경·적위 격자에 눌러 칸마다 짙기(1~5)를 센다.
"""
import json
import sys
from pathlib import Path

import numpy as np
from matplotlib.path import Path as MPath

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / "public" / "sky"
out.mkdir(parents=True, exist_ok=True)

# ── 별 ────────────────────────────────────────────────
stars = json.loads((src / "stars.6.json").read_text())["features"]
rows = []
for f in stars:
    lon, lat = f["geometry"]["coordinates"]
    mag = float(f["properties"]["mag"])
    try:
        bv = float(f["properties"]["bv"])
    except (TypeError, ValueError):
        bv = 0.6
    rows.append(((lon + 360.0) % 360.0, lat, mag, bv))
rows.sort(key=lambda r: r[2])  # 밝은 별 먼저
(out / "stars.json").write_text(
    json.dumps(
        {
            "v": 1,
            "epoch": "J2000",
            "source": "d3-celestial 0.7.35 (BSD-3-Clause), Hipparcos, mag<=6",
            "ra": [round(r[0], 2) for r in rows],
            "dec": [round(r[1], 2) for r in rows],
            "mag": [round(r[2], 1) for r in rows],
            "bv": [round(r[3], 2) for r in rows],
        },
        separators=(",", ":"),
    )
)
print("stars", len(rows))

# ── 은하수 ────────────────────────────────────────────
# mw.json의 한 다각형은 고리 여러 개다. 평면(경도 -180~180)에서 닫힌 고리들이라 홀짝 규칙으로 안팎을 가른다.
mw = json.loads((src / "mw.json").read_text())["features"]
STEP = 2.0  # 도
ras = np.arange(STEP / 2, 360, STEP)
decs = np.arange(-90 + STEP / 2, 90, STEP)
gx, gy = np.meshgrid(ras, decs)
pts = np.column_stack([gx.ravel(), gy.ravel()])
plon = np.where(pts[:, 0] > 180, pts[:, 0] - 360, pts[:, 0])
planar = np.column_stack([plon, pts[:, 1]])
level = np.zeros(len(pts), dtype=int)
for feat in mw:
    geom = feat["geometry"]
    inside = np.zeros(len(pts), dtype=bool)
    for poly in geom["coordinates"]:
        for ring in poly:
            inside ^= MPath(np.array(ring)).contains_points(planar)
    level += inside.astype(int)
keep = level > 0
# 고리가 남극 쪽으로 닫히는 선이 같은 위도 줄 전체를 채운다. 줄 대부분이 차 있으면 은하수가 아니라 닫힘 자국이다.
row_cover = {}
for (ra, dec), on in zip(pts, keep):
    row_cover.setdefault(dec, []).append(on)
bad_rows = {dec for dec, ons in row_cover.items() if sum(ons) / len(ons) >= 0.85}
keep &= ~np.isin(pts[:, 1], list(bad_rows))
# 남극 가까이(적위 -50 아래)에서는 은하수가 적경 100~260 사이(용골·남십자·켄타우루스)에만 있다. 나머지는 닫힘 자국이다.
south = pts[:, 1] <= -50
keep &= ~(south & ((pts[:, 0] < 100) | (pts[:, 0] > 260)))
# 적위 -66 아래는 가장 바깥 등고선이 줄로 채워진 자국뿐이라 버린다(진짜 은하수 가장자리 일부를 잃지만 줄무늬보다 낫다).
keep &= pts[:, 1] > -66
cells = [[round(float(p[0]), 1), round(float(p[1]), 1), int(l)] for p, l in zip(pts[keep], level[keep])]
(out / "milkyway.json").write_text(
    json.dumps(
        {
            "v": 1,
            "epoch": "J2000",
            "step": STEP,
            "source": "d3-celestial 0.7.35 (BSD-3-Clause), Milky Way isophotes (Vieira)",
            "cells": cells,
        },
        separators=(",", ":"),
    )
)
print("milkyway cells", len(cells), "levels", sorted(set(c[2] for c in cells)))
