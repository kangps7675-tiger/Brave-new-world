#!/usr/bin/env python3
"""
벡터 야경(도시 점·도시 면적·길)의 밝기 비율 `e`를 NASA Black Marble 값으로 다시 맞춘다.

  python3 scripts/build-night-lights-vector.py <natural-earth-폴더>      # 모양과 인구(p)를 굽는다
  python3 scripts/apply-nasa-brightness.py bm_out/blackmarble_2025_0.05deg.npz   # 그 위에 e를 덮어쓴다
  python3 scripts/apply-nasa-brightness.py bm_ua/blackmarble_2026_m9-10-11_0.05deg.npz --base bm_out/blackmarble_2025_0.05deg.npz
      # 월간 합성을 일부 타일(--bbox)만 받았을 때: 받은 타일 안은 월간 값, 밖은 연간 값을 쓴다
  python3 scripts/apply-nasa-brightness.py bm_ua/blackmarble_2026_m9-10-11_0.05deg.npz --keep-outside
      # 연간 합성본이 없을 때: 받은 타일에 걸친 지물만 다시 계산하고 나머지는 지금 파일의 e를 그대로 둔다

도시 점·면적·길이 위성이 본 밝기를 따라가게 한다. 전력 접근률로 나라별 e를 줄이던 보정은 위성이 이미 본 어둠(북한·분쟁지)과
겹치므로 e에서는 쓰지 않는다. 그 표는 meta.json의 `lightAdjustments`에 기록으로만 남고, 인구(p) 보정은 그대로다.

 - 한 지물의 L(nW/cm²/sr)은 꼭짓점(점은 자기 자리)이 놓인 0.05도 칸과 둘레 8칸 중 최댓값이다.
   5km 칸이라 작은 도시 하나가 칸 안에서 묻히지 않게 최댓값을 쓴다.
 - e = log1p((L − 기준) / 1) / log1p(25 / 1), 0.05~1. 25nW 이상이면 1(밝은 도시), 아래로는 로그로 어두워진다.
   기준은 잡음 기준(0.5nW, 높은 위도일수록 상승)이다.
 - e가 1이면 싣지 않는다(코드의 기본값이 1).
 - 2025년 연간 평균이라 그 뒤의 정전·피격은 들어 있지 않다.
"""

import json
import math
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data" / "night-lights"

NOISE_FLOOR = 0.5
POLAR_FROM = 52.0
POLAR_EXTRA = 1.6
LAT_NORTH = 72.0
LAT_SOUTH = -56.0
E_REF = 25.0  # nW. 이 값 이상이면 e=1
E_MIN = 0.05
STEP = 0.05  # 합성본 격자(도)


def floor_at(lat: float) -> float:
    n = min(1.0, max(0.0, (lat - POLAR_FROM) / (LAT_NORTH - POLAR_FROM)))
    s = min(1.0, max(0.0, (-lat - 46.0) / (-LAT_SOUTH - 46.0)))
    return NOISE_FLOOR + POLAR_EXTRA * max(n, s)


class Sampler:
    def __init__(self, grid: np.ndarray):
        self.g = grid
        self.h, self.w = grid.shape

    def radiance(self, lng: float, lat: float) -> float:
        """꼭짓점이 놓인 칸과 둘레 8칸 중 최댓값"""
        col = int((lng + 180.0) / STEP)
        row = int((90.0 - lat) / STEP)
        r0, r1 = max(0, row - 1), min(self.h, row + 2)
        c0, c1 = max(0, col - 1), min(self.w, col + 2)
        if r0 >= r1 or c0 >= c1:
            return 0.0
        return float(self.g[r0:r1, c0:c1].max())


def e_from(L: float, lat: float) -> float:
    v = max(0.0, L - floor_at(lat))
    e = math.log1p(v) / math.log1p(E_REF)
    return round(min(1.0, max(E_MIN, e)), 2)


def vertices(geom):
    t = geom["type"]
    c = geom["coordinates"]
    if t == "Point":
        yield c
    elif t == "LineString":
        yield from c
    elif t in ("MultiLineString", "Polygon"):
        for part in c:
            yield from part
    elif t == "MultiPolygon":
        for poly in c:
            for part in poly:
                yield from part


def in_covered(cov: np.ndarray, geom) -> bool:
    """꼭짓점 하나라도 받은 타일의 칸에 놓이면 참"""
    h, w = cov.shape
    for lng, lat in vertices(geom):
        col = int((lng + 180.0) / STEP)
        row = int((90.0 - lat) / STEP)
        if 0 <= row < h and 0 <= col < w and cov[row, col]:
            return True
    return False


def apply(path: Path, sampler: Sampler, cov: "np.ndarray | None" = None) -> dict:
    data = json.loads(path.read_text(encoding="utf-8"))
    n_dark = n_full = n_kept = 0
    for f in data["features"]:
        if cov is not None and not in_covered(cov, f["geometry"]):
            n_kept += 1
            continue
        best_L, best_lat = 0.0, 0.0
        for lng, lat in vertices(f["geometry"]):
            L = sampler.radiance(lng, lat)
            if L > best_L or best_lat == 0.0:
                best_L, best_lat = L, lat
        e = e_from(best_L, best_lat)
        if e >= 1.0:
            f["properties"].pop("e", None)
            n_full += 1
        else:
            f["properties"]["e"] = e
            n_dark += 1
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    n_dark = sum(1 for f in data["features"] if "e" in f["properties"])
    n_full = len(data["features"]) - n_dark
    out = {"features": len(data["features"]), "dimmed": n_dark, "full": n_full, "bytes": path.stat().st_size}
    if cov is not None:
        out["kept"] = n_kept
    return out


def load_grid(argv: list[str]) -> tuple[np.ndarray, dict, "np.ndarray | None"]:
    """합성본을 읽는다. 일부 타일만 담긴 합성본(`covered`)은 `--base` 연간 합성본이나 `--keep-outside`가 있어야 쓴다."""
    path = argv[0]
    base_path = argv[argv.index("--base") + 1] if "--base" in argv else None
    keep_outside = "--keep-outside" in argv
    z = np.load(path)
    grid = z["rad"].astype(np.float32)
    cov = None
    info = {"year": int(z["year"]), "product": str(z["product"]) if "product" in z.files else "A4"}
    if "months" in z.files:
        info["months"] = [int(m) for m in z["months"]]
    if "covered" in z.files and keep_outside:
        if base_path:
            sys.exit("--base와 --keep-outside는 같이 쓰지 않는다.")
        cov = z["covered"].astype(bool)
        meta = json.loads((OUT / "meta.json").read_text(encoding="utf-8"))
        info["baseYear"] = int(meta.get("nasaBrightness", {}).get("year", 0)) or None
        info["regionalTiles"] = int(cov.sum() // (200 * 200))
    elif "covered" in z.files:
        if not base_path:
            sys.exit("이 합성본은 일부 타일만 담았다. --base <연간 npz>나 --keep-outside를 같이 준다.")
        b = np.load(base_path)
        grid = np.where(z["covered"], grid, b["rad"].astype(np.float32))
        info["baseYear"] = int(b["year"])
        info["regionalTiles"] = int(z["covered"].sum() // (200 * 200))
    return grid, info, cov


def main() -> None:
    grid, info, cov = load_grid(sys.argv[1:])
    sampler = Sampler(grid)
    year = info["year"]
    stats = {}
    for name in ("places", "urban", "roads", "roads-minor"):
        stats[name] = apply(OUT / f"{name}.json", sampler, cov)
        print(name, stats[name])
    meta_path = OUT / "meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    meta["bytes"] = {k: v["bytes"] for k, v in stats.items()}
    meta["nasaBrightness"] = {
        "source": ("NASA Black Marble VNP46A3(월간 중앙값) · Román et al. 2018" if info["product"] == "A3" else "NASA Black Marble VNP46A4(연간) · Román et al. 2018"),
        "year": year,
        **{k: v for k, v in info.items() if k in ("months", "baseYear", "regionalTiles")},
        "refNw": E_REF,
        "noiseFloorNw": NOISE_FLOOR,
        "min": E_MIN,
        "note": ("e는 위성이 본 밝기에서 온다. lightAdjustments의 나라별 e 표는 기록으로만 남는다. 월간 합성은 받은 타일 안에서만 쓰고 나머지는 baseYear 연간 평균이다(--keep-outside면 타일 밖 지물은 이전 e를 그대로 둔다)." if info["product"] == "A3" else "e는 위성이 본 밝기에서 온다. lightAdjustments의 나라별 e 표는 기록으로만 남는다. 2025년 연간 평균이라 2026년 정전은 없다."),
        "dimmed": {k: v["dimmed"] for k, v in stats.items()},
    }
    meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
