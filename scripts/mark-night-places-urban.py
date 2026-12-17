#!/usr/bin/env python3
"""
도시 점(places.json)에 «도시 면적 안에 있다»는 표시 `u: 1`을 붙인다.

  python3 scripts/mark-night-places-urban.py

면적(urban.json)이 있는 도시는 면 번짐과 길 선으로 보이므로 점을 찍지 않는다. 점은 면으로 그릴 모양이 없는 작은 도시·마을에만 찍는다.
도시 면적은 단순화되어 있어서 면 가장자리에서 약 3km(0.03도) 안의 점도 «안»으로 본다.
`build-night-lights-vector.py`와 `apply-nasa-brightness.py`를 돌린 뒤에 돌린다. 다시 돌려도 결과가 같다(`u`를 먼저 지우고 센다).
"""

import json
from pathlib import Path

from shapely import STRtree
from shapely.geometry import Point, shape

OUT = Path(__file__).resolve().parent.parent / "public" / "data" / "night-lights"
NEAR_DEG = 0.03


def main():
    urban = json.loads((OUT / "urban.json").read_text(encoding="utf-8"))["features"]
    places_doc = json.loads((OUT / "places.json").read_text(encoding="utf-8"))
    geoms = [shape(f["geometry"]).buffer(NEAR_DEG) for f in urban]
    tree = STRtree(geoms)
    inside = 0
    for f in places_doc["features"]:
        f["properties"].pop("u", None)
        x, y = f["geometry"]["coordinates"][:2]
        pt = Point(x, y)
        if any(geoms[i].contains(pt) for i in tree.query(pt)):
            f["properties"]["u"] = 1
            inside += 1
    (OUT / "places.json").write_text(json.dumps(places_doc, separators=(",", ":")), encoding="utf-8")
    total = len(places_doc["features"])
    print(f"도시 점 {total}곳 중 면적 안 {inside}곳, 점으로 남는 곳 {total - inside}곳")


if __name__ == "__main__":
    main()
