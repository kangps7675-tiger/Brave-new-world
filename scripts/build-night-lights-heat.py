#!/usr/bin/env python3
"""
야경 히트맵용 점 자료를 만든다 (public/data/night-lights/heat.json).

히트맵이 도시 점(places.json) 하나씩만 찍으면 도시가 같은 크기의 동그라미로 보이고 도로·도시권의 퍼짐이 사라진다.
그래서 이미 저장소에 있는 자료에서 점을 다시 뽑는다. 밝기 비율 e는 세 파일 모두 NASA Black Marble(2025)에서 온 값이다.
- urban.json: 도시 면 안쪽을 0.04도(약 4km) 격자로 훑어 점을 찍는다. 큰 도시권일수록 점이 많고 가중치도 조금 높다.
- roads.json / roads-minor.json: 선을 0.05도(약 5km) 간격으로 따라 점을 찍는다. 고속도로가 이어진 띠가 생긴다.
- places.json 중 면(urban)에 안 들어간 점(u가 없는 작은 도시·마을)은 그대로 한 점이다.
가중치는 (0~1) e에 종류별 계수를 곱한 값이다. 계수는 시작값이다.

실행: python3 scripts/build-night-lights-heat.py   (shapely, numpy 필요)
"""
import json, math, os
import numpy as np
from shapely.geometry import shape
import shapely

ROOT = os.path.join(os.path.dirname(__file__), "..", "public", "data", "night-lights")
URBAN_STEP = 0.04
ROAD_STEP = 0.05
MAJOR_K, MINOR_K = 0.22, 0.05
CELL = 0.05
MIN_W = 0.10
BLOCK = 3.0


def load(name):
    with open(os.path.join(ROOT, name + ".json")) as f:
        return json.load(f)["features"]


def urban_points(features):
    out = []
    for f in features:
        p = f["properties"]
        e = p.get("e", 1.0)
        a = p.get("a", 1)
        core = 0.35 + 0.65 * min(1.0, math.sqrt(a / 400.0))
        w = e * core
        g = shape(f["geometry"])
        minx, miny, maxx, maxy = g.bounds
        xs = np.arange(minx + URBAN_STEP / 2, maxx, URBAN_STEP)
        ys = np.arange(miny + URBAN_STEP / 2, maxy, URBAN_STEP)
        pts = []
        if len(xs) and len(ys):
            gx, gy = np.meshgrid(xs, ys)
            gx, gy = gx.ravel(), gy.ravel()
            m = shapely.contains_xy(g, gx, gy)
            pts = list(zip(gx[m], gy[m]))
        if not pts:
            c = g.representative_point()
            pts = [(c.x, c.y)]
        out += [(x, y, w) for x, y in pts]
    return out


def line_points(features, k):
    out = []
    for f in features:
        e = f["properties"].get("e", 1.0)
        geom = f["geometry"]
        lines = geom["coordinates"] if geom["type"] == "MultiLineString" else [geom["coordinates"]]
        kk = k if f["properties"].get("c", 0) == 0 else MINOR_K
        for line in lines:
            for (x0, y0), (x1, y1) in zip(line[:-1], line[1:]):
                n = max(1, int(math.hypot(x1 - x0, y1 - y0) / ROAD_STEP))
                for i in range(n):
                    t = i / n
                    out.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, e * kk))
    return out


def main():
    urban = load("urban")
    pts = urban_points(urban)
    pts += line_points(load("roads"), MAJOR_K)
    pts += line_points(load("roads-minor"), MINOR_K)
    for f in load("places"):
        p = f["properties"]
        if p.get("u") == 1:
            continue
        x, y = f["geometry"]["coordinates"]
        w = p.get("e", 1.0) * min(1.0, 0.06 + 0.94 * math.sqrt(p["p"] / 7_000_000))
        pts.append((x, y, w))
    # NASA 격자(0.05도)와 같은 칸에 모으고, 칸 안에서는 가장 센 값 하나만 남긴다(점이 겹쳐 쌓여 밝아지는 일을 막는다).
    cells = {}
    for x, y, w in pts:
        if w < MIN_W:
            continue
        key = (round(x / CELL), round(y / CELL))
        if w > cells.get(key, 0):
            cells[key] = w
    # 같은 3도 칸·같은 가중치 단계(0.1)끼리 MultiPoint 하나로 묶는다. 점마다 Feature를 만들면 파일이 9배 커진다.
    # 칸 중심의 위경도(la, lo)는 밤낮 식이 그 자리의 태양 고도를 구하는 데 쓴다.
    groups = {}
    for (kx, ky), w in cells.items():
        x, y = kx * CELL, ky * CELL
        key = (math.floor(y / BLOCK), math.floor(x / BLOCK), max(1, round(w / 0.1)))
        groups.setdefault(key, []).append([round(x, 2), round(y, 2)])
    feats = [
        {
            "type": "Feature",
            "properties": {"w": level / 10, "la": round(by * BLOCK + BLOCK / 2, 1), "lo": round(bx * BLOCK + BLOCK / 2, 1)},
            "geometry": {"type": "MultiPoint", "coordinates": coords},
        }
        for (by, bx, level), coords in sorted(groups.items())
    ]
    total = sum(len(f["geometry"]["coordinates"]) for f in feats)
    out = os.path.join(ROOT, "heat.json")
    with open(out, "w") as f:
        json.dump({"type": "FeatureCollection", "features": feats}, f, separators=(",", ":"))
    print(total, "points in", len(feats), "features", round(os.path.getsize(out) / 1e6, 2), "MB")


if __name__ == "__main__":
    main()
