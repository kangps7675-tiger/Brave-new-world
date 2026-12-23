"""바다 반사광(오션 글린트)용 수면 마스크를 굽는다.

입력: Natural Earth 1:10m 공개 도메인 자료
  · ne_10m_land.geojson                     — 육지(호수 구멍 포함)
  · ne_10m_lakes.geojson                    — 주요 내륙 호수(카스피해·오대호·바이칼 등)
  · ne_10m_rivers_lake_centerlines.geojson  — 주요 하천 중심선

출력: public/data/water-mask-4096.png
  4096×2048 8비트 회색조, 등장방형(위경도 격자).
  255 = 수면(바다·호수·하천), 0 = 육지.
  셰이더(oceanGlint.ts)가 텍스처를 선형 보간으로 읽어 `uv = (lon/360+0.5, 0.5 - lat/180)`로 표본한다.

원본 GeoJSON은 저장소에 넣지 않는다 — 없으면 Natural Earth GitHub에서 받아 scripts/data/water-mask-src/에 캐시한다.
직전 0.5도 비트 격자(src/lib/oceanMaskData.ts)는 0.5도(약 55km) 해상도라 호수·하천이 뭉개져
해상도보다 훨씬 촘촘한 이 텍스처로 대체한다. 0.088도(적도 약 10km) 격자라 주요 호수와
굵직한 하천까지 잡힌다. 더 가까운 줌의 해안선·하천은 지도 벡터 water/waterway 레이어로
현재 시야의 지역 마스크를 따로 그려 덮는다(oceanGlint.ts의 regional mask).

사용: python3 scripts/build-water-mask.py [--size 4096]
"""
import json
import os
import sys
import urllib.request

from PIL import Image, ImageDraw

W = 4096
H = 2048
OUT = "public/data/water-mask-4096.png"
SRC_DIR = "scripts/data/water-mask-src"
NE_RAW = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/"
NE_FILES = [
    "ne_10m_land.geojson",
    "ne_10m_lakes.geojson",
    "ne_10m_rivers_lake_centerlines.geojson",
]

# 하천 굵기 — 셰이더가 아니라 이 텍스처에서 픽셀 폭으로 들어간다.
# 4096 격자에서 1px ≈ 적도 10km. 주요 하천은 2px, 나머지는 1px,
# 스케일랭크가 낮은(굵은) 하천일수록 더 굵게.
RIVER_WIDTH_BY_RANK = {0: 3, 1: 3, 2: 2, 3: 2, 4: 2, 5: 1, 6: 1}


def fetch(name: str) -> str:
    os.makedirs(SRC_DIR, exist_ok=True)
    path = os.path.join(SRC_DIR, name)
    if not os.path.exists(path):
        print("download", NE_RAW + name)
        urllib.request.urlretrieve(NE_RAW + name, path)
    return path


def px(lon: float, lat: float):
    return ((lon + 180.0) / 360.0 * W, (90.0 - lat) / 180.0 * H)


def iter_polygons(geometry):
    if geometry["type"] == "Polygon":
        yield geometry["coordinates"]
    elif geometry["type"] == "MultiPolygon":
        for poly in geometry["coordinates"]:
            yield poly


def iter_lines(geometry):
    if geometry["type"] == "LineString":
        yield geometry["coordinates"]
    elif geometry["type"] == "MultiLineString":
        for line in geometry["coordinates"]:
            yield line


def main() -> None:
    global W, H, OUT
    args = sys.argv[1:]
    if "--size" in args:
        size = int(args[args.index("--size") + 1])
        W, H = size, size // 2
        OUT = f"public/data/water-mask-{size}.png"

    img = Image.new("L", (W, H), 255)  # 255 = 수면
    dr = ImageDraw.Draw(img)

    land = json.load(open(fetch("ne_10m_land.geojson")))
    lakes = json.load(open(fetch("ne_10m_lakes.geojson")))
    rivers = json.load(open(fetch("ne_10m_rivers_lake_centerlines.geojson")))

    # ① 육지: 바깥 고리 = 0, 안쪽 고리(구멍, 예: 카스피해처럼 육지 폴리곤에 뚫린 수면) = 255
    land_polys = 0
    for feature in land["features"]:
        for poly in iter_polygons(feature["geometry"]):
            for i, ring in enumerate(poly):
                if len(ring) < 3:
                    continue
                dr.polygon([px(x, y) for x, y in ring], fill=0 if i == 0 else 255)
            land_polys += 1
    assert land_polys > 1000, land_polys

    # ② 호수: 바깥 고리 = 255, 안쪽 고리(호수 안의 섬) = 0
    lake_polys = 0
    for feature in lakes["features"]:
        for poly in iter_polygons(feature["geometry"]):
            for i, ring in enumerate(poly):
                if len(ring) < 3:
                    continue
                dr.polygon([px(x, y) for x, y in ring], fill=255 if i == 0 else 0)
            lake_polys += 1
    assert lake_polys > 1000, lake_polys

    # ③ 하천: 중심선을 굵기 픽셀로 긋는다
    river_lines = 0
    for feature in rivers["features"]:
        props = feature.get("properties") or {}
        rank = props.get("scalerank")
        try:
            rank = int(rank)
        except (TypeError, ValueError):
            rank = 9
        width = RIVER_WIDTH_BY_RANK.get(rank, 1)
        for line in iter_lines(feature["geometry"]):
            if len(line) < 2:
                continue
            dr.line([px(x, y) for x, y in line], fill=255, width=width, joint="curve")
            river_lines += 1
    assert river_lines > 500, river_lines

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    img.save(OUT, optimize=True)

    water = sum(1 for v in img.getdata() if v)
    frac = water / (W * H)
    assert 0.45 < frac < 0.8, frac
    print(
        "saved",
        OUT,
        f"{W}x{H}",
        os.path.getsize(OUT),
        "bytes",
        "water frac",
        round(frac, 3),
        "land",
        land_polys,
        "lakes",
        lake_polys,
        "rivers",
        river_lines,
    )


if __name__ == "__main__":
    main()
