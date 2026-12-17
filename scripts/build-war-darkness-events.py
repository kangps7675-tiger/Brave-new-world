#!/usr/bin/env python3
"""
VIINA 사건 밀도를 «보조 어둠» 이미지 한 장으로 굽는다. 건물 파손 추정(ETH)이 닿지 않는 2024년 이후를 얇게 메우는 층이다.

  python3 -I scripts/build-war-darkness-events.py event_1pd_latest_2024.zip event_1pd_latest_2025.zip event_1pd_latest_2026.zip

이 층은 부서진 건물이 아니라 «타격 보도가 몰린 곳»을 그린다. 그래서 알파 상한을 건물 파손 층(0.85)보다 훨씬 낮은 0.30으로 둔다.
센 사건: 공습·포격·드론 중 하나이고 재산 피해나 민간인 피해가 같이 붙은 것(무게 1). 타격만 있는 사건은 무게 0.4.
좌표 정밀도가 STREET·ADM3인 사건만 쓴다. ADM1·ADM2는 주나 군 중심점에 몰려 지도에 엉뚱한 얼룩을 만든다.
VIINA는 ODbL이라 격자 값을 JSON으로 내보내지 않는다. 이미지(알파)와 요약 숫자만 저장한다.
"""

import csv
import io
import json
import math
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "public" / "data" / "war-darkness"

BBOX = (22.0, 44.3, 40.4, 52.5)  # 건물 파손 층과 같은 상자
PX_DEG = 0.01
BLUR_KM = 4.0
# 이 날짜부터 센다. ETH 건물 자료가 2023-11-24까지라 겹치지 않게 한다.
FROM_DATE = "20231125"
WEIGHT_DAMAGE, WEIGHT_STRIKE = 1.0, 0.4
# 번진 가중 합이 이 값에서 상한에 닿는다(로그 곡선). 시작값이다.
RAMP_FROM, RAMP_TO, RAMP_MAX = 1.0, 400.0, 0.30
NIGHT_RGB = (3, 6, 15)


def merc_y(lat: float) -> float:
    return math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))


def flag(row: dict, key: str) -> bool:
    return row.get(key) == "1"


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit("사용법: build-war-darkness-events.py <event_1pd_latest_YYYY.zip> ...")
    w, s, e, n = BBOX
    width = int(round((e - w) / PX_DEG))
    y0, y1 = merc_y(s), merc_y(n)
    height = int(round((y1 - y0) / math.radians(PX_DEG)))
    grid = np.zeros((height, width), dtype=np.float32)

    used = skipped_precision = skipped_type = skipped_box = 0
    first = last = None
    for path in sys.argv[1:]:
        with zipfile.ZipFile(path) as z:
            with z.open(z.namelist()[0]) as f:
                for r in csv.DictReader(io.TextIOWrapper(f, encoding="utf-8")):
                    if r["date"] < FROM_DATE:
                        continue
                    if r["GEO_PRECISION"] not in ("STREET", "ADM3"):
                        skipped_precision += 1
                        continue
                    if not (flag(r, "t_airstrike_b") or flag(r, "t_artillery_b") or flag(r, "t_uav_b")):
                        skipped_type += 1
                        continue
                    try:
                        lon, lat = float(r["longitude"]), float(r["latitude"])
                    except ValueError:
                        continue
                    if not (w <= lon < e and s <= lat < n):
                        skipped_box += 1
                        continue
                    weight = WEIGHT_DAMAGE if (flag(r, "t_property_b") or flag(r, "t_civcas_b")) else WEIGHT_STRIKE
                    col = int((lon - w) / PX_DEG)
                    row = int((y1 - merc_y(lat)) / (y1 - y0) * height)
                    grid[min(max(row, 0), height - 1), min(max(col, 0), width - 1)] += weight
                    used += 1
                    first = r["date"] if first is None or r["date"] < first else first
                    last = r["date"] if last is None or r["date"] > last else last

    km_per_px = 111.32 * math.cos(math.radians(48.5)) * PX_DEG
    blurred = gaussian_filter(grid, BLUR_KM / km_per_px)
    # 가우시안 합이 작아지므로 한 칸 면적에 맞춰 키운다(합이 아닌 «근처 사건 수»로 읽히게).
    blurred *= 2 * math.pi * (BLUR_KM / km_per_px) ** 2
    t = np.clip(np.log1p(np.maximum(blurred - RAMP_FROM, 0)) / math.log1p(RAMP_TO - RAMP_FROM), 0, 1)
    alpha = t * RAMP_MAX

    rgba = np.zeros((height, width, 4), dtype=np.uint8)
    rgba[..., 0], rgba[..., 1], rgba[..., 2] = NIGHT_RGB
    rgba[..., 3] = np.round(alpha * 255).astype(np.uint8)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, "RGBA").save(OUT_DIR / "ukraine-events.png")

    meta = {
        "bbox": list(BBOX),
        "width": width,
        "height": height,
        "ramp": {"from": RAMP_FROM, "to": RAMP_TO, "max": RAMP_MAX},
        "blurKm": BLUR_KM,
        "events": used,
        "firstEvent": first,
        "lastEvent": last,
        "coverage": f"{first} ~ {last}",
        "source": "VIINA 2.0 (Zhukov & Ayers, Harvard), 뉴스 보도 기반 사건 자료, ODbL 1.0",
        "sourceUrl": "https://github.com/zhukovyuri/VIINA",
        "maxAlpha": round(float(alpha.max()), 3),
        "generatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    (OUT_DIR / "ukraine-events.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{width}x{height}px, 사건 {used:,}건 ({first}~{last}), 제외: 정밀도 {skipped_precision:,} 유형 {skipped_type:,} 범위 {skipped_box:,}")
    print(f"최대 알파 {alpha.max():.3f}, 알파>0.05 칸 {float((alpha > 0.05).mean()):.1%}, 파일 {(OUT_DIR / 'ukraine-events.png').stat().st_size // 1024}KB")


if __name__ == "__main__":
    main()
