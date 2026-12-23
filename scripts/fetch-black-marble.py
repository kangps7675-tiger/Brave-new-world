#!/usr/bin/env python3
"""
NASA Black Marble 야경을 받아 전 세계 0.05도(약 5.5km) 격자 한 장으로 줄인다.

연간(VNP46A4, 기본)과 월간(VNP46A3) 두 가지를 받는다. 월간은 연간에 없는 최근 변화(2026년 정전·피격)를 담는다.

  PowerShell:  $env:EARTHDATA_TOKEN = "<Earthdata 로그인에서 만든 토큰>"
               pip install requests h5py numpy

  연간 전체:    python fetch-black-marble.py --out bm_out
  월간 우크라이나만(타일 6장, 세 달 합쳐 약 1GB):
               python fetch-black-marble.py --product A3 --year 2026 --months 9,10,11 --bbox 22,44,41,53 --out bm_ua
  월간 전 세계(달마다 7~31GB):
               python fetch-black-marble.py --product A3 --year 2026 --months 9,10,11 --out bm_world

토큰은 urs.earthdata.nasa.gov 로그인 뒤 프로필의 «Generate Token»에서 만든다. 채팅·코드·깃에 붙이지 않는다.

하는 일
  1. LAADS 디렉터리 목록(.json, 로그인 없이 열린다)에서 타일을 찾는다.
     연간은 /VNP46A4/<연도>/001, 월간은 /VNP46A3/<연도>/<그 달 1일의 연중 일수>다(9월 244, 10월 274, 11월 305).
  2. 타일(h5)을 하나씩 받아 2400×2400을 0.05도 칸(타일당 200×200)으로 평균 내 npy로 저장하고 h5는 지운다.
     이미 저장된 타일은 건너뛰므로 끊겨도 같은 명령으로 이어 간다. 관측이 없는 칸은 NaN으로 남긴다.
  3. 월간은 고른 달들의 중앙값을 칸마다 낸다(한 달에 구름·달빛으로 비는 칸을 다른 달이 메운다).
  4. 전 세계 7200×3600 격자(`blackmarble_….npz`)와 미리보기 png를 만든다.
     `--bbox`로 일부 타일만 받으면 `covered` 마스크가 함께 저장되고, 나머지 칸은 0이다.
     이 합성본은 `apply-nasa-brightness.py --base <연간 npz>`로만 쓴다.

용량: 월간 타일은 평균 약 55MB(9월 전체 30GB, 11월 전체 7GB)다. 연간은 타일 한 장이 약 180MB이고 전체 53GB 안팎이다.
주의: h5 안의 층 이름(`AllAngle_Composite_Snow_Free` 우선)과 값 배율은 NASA 문서 기준이고, 월간 타일은 이 스크립트로 한 번도 받아 보지 못했다.
  정수형이면 `scale_factor`와 `_FillValue`를 읽어 보정하고, 실수형이면 음수를 결측으로 본다. 첫 타일에서 층 이름·자료형·값 범위를 한 줄로 찍으니 이상하면 그 줄을 알려 달라.
출처 표기: NASA Black Marble (VNP46A3·VNP46A4), Román et al. 2018. 무료·공개 자료다.
"""

import argparse
import concurrent.futures as cf
import datetime as dt
import os
import re
import sys
import time
import warnings
from pathlib import Path

import numpy as np
import requests

LAADS = "https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/5200"
TILE_RE = re.compile(r"VNP46A[34]\.A(\d{4})(\d{3})\.h(\d\d)v(\d\d)\.\d+\.\d+\.h5")
FACTOR = 12  # 2400 / 12 = 200칸 → 타일당 10도 / 200 = 0.05도
LAYER_PREFERENCE = ("AllAngle_Composite_Snow_Free", "NearNadir_Composite_Snow_Free", "DNB_BRDF-Corrected_NTL")
MIN_TILES = 100  # 몇 장만 올라온 해·달은 아직 만드는 중이다


def session() -> requests.Session:
    token = os.environ.get("EARTHDATA_TOKEN", "").strip()
    token_file = os.environ.get("EARTHDATA_TOKEN_FILE", "")
    if not token and token_file and Path(token_file).exists():
        token = Path(token_file).read_text(encoding="utf-8").strip()
    if not token:
        sys.exit("환경변수 EARTHDATA_TOKEN이 없다. PowerShell에서 $env:EARTHDATA_TOKEN = \"...\" 로 넣고 다시 돌린다.")
    s = requests.Session()
    s.headers["Authorization"] = f"Bearer {token}"
    return s


def list_tiles(s: requests.Session, product: str, year: int, doy: int) -> list[str]:
    """디렉터리 목록 JSON에서 타일 파일 이름을 읽는다. 없는 폴더(404)는 빈 목록이다."""
    r = s.get(f"{LAADS}/{product}/{year}/{doy:03d}.json", timeout=60)
    if r.status_code in (404, 403):
        return []
    r.raise_for_status()
    names = sorted({c["name"] for c in r.json().get("content", []) if TILE_RE.fullmatch(c.get("name", ""))})
    return names


def tile_hv(name: str) -> tuple[int, int]:
    m = TILE_RE.fullmatch(name)
    return int(m.group(3)), int(m.group(4))


def bbox_tiles(bbox: tuple[float, float, float, float]) -> set[tuple[int, int]]:
    """경도·위도 상자(서, 남, 동, 북)가 걸치는 10도 타일 번호(h, v)."""
    w, so, e, n = bbox
    h0, h1 = int((w + 180) // 10), int((e + 180) // 10)
    v0, v1 = int((90 - n) // 10), int((90 - so) // 10)
    return {(h, v) for h in range(h0, h1 + 1) for v in range(v0, v1 + 1)}


def pick_layer(h5):
    found = []
    h5.visititems(lambda name, obj: found.append(name) if hasattr(obj, "shape") and len(obj.shape) == 2 else None)
    for want in LAYER_PREFERENCE:
        for name in found:
            if name.endswith(want):
                return name
    raise RuntimeError(f"쓸 층을 못 찾았다. 2차원 데이터셋: {found[:12]}")


_printed_layer = False


def reduce_tile(path: Path) -> np.ndarray:
    """2400×2400 타일을 200×200(0.05도)으로 평균 낸다. 관측이 없는 칸은 NaN이다."""
    global _printed_layer
    import h5py

    with h5py.File(path, "r") as h5:
        name = pick_layer(h5)
        ds = h5[name]
        raw = ds[:]
        attrs = {k: ds.attrs[k] for k in ("scale_factor", "add_offset", "_FillValue") if k in ds.attrs}
        dtype = ds.dtype
    if np.issubdtype(dtype, np.integer):
        a = raw.astype(np.float32)
        fill = attrs.get("_FillValue")
        if fill is not None:
            a[raw == np.asarray(fill).item()] = np.nan
        a = a * float(np.asarray(attrs.get("scale_factor", 1.0)).item()) + float(np.asarray(attrs.get("add_offset", 0.0)).item())
    else:
        a = raw.astype(np.float32)  # 이미 nW/cm²/sr 단위, 결측은 -999.9
    a[(a < 0) | ~np.isfinite(a)] = np.nan
    if not _printed_layer:
        _printed_layer = True
        ok = a[np.isfinite(a)]
        rng = f"{ok.min():.2f}~{ok.max():.1f}" if ok.size else "값 없음"
        print(f"  층 {name} · 자료형 {dtype} · 속성 {attrs} · 값 범위 {rng} nW/cm²/sr", flush=True)
    n = a.shape[0] // FACTOR
    blocks = a[: n * FACTOR, : n * FACTOR].reshape(n, FACTOR, n, FACTOR)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # 전부 결측인 칸은 경고만 나고 NaN이 된다
        return np.nanmean(blocks, axis=(1, 3)).astype(np.float32)


def download(s: requests.Session, url: str, dest: Path) -> None:
    for attempt in range(4):
        try:
            with s.get(url, stream=True, timeout=120) as r:
                r.raise_for_status()
                with open(dest, "wb") as f:
                    for chunk in r.iter_content(1 << 20):
                        f.write(chunk)
            return
        except requests.RequestException as e:
            print(f"  재시도 {attempt + 1}/4: {e}")
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"받지 못했다: {url}")


def month_doy(year: int, month: int) -> int:
    return dt.date(year, month, 1).timetuple().tm_yday


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="bm_out")
    ap.add_argument("--product", choices=("A4", "A3"), default="A4", help="A4 연간(기본), A3 월간")
    ap.add_argument("--workers", type=int, default=3, help="동시에 받을 타일 수")
    ap.add_argument("--max-seconds", type=int, default=0, help="이 시간이 지나면 새 타일을 시작하지 않고 멈춘다(0이면 끝까지). 같은 명령으로 이어 간다")
    ap.add_argument("--year", type=int, help="연도. 연간은 없으면 최근 연도부터 거슬러 찾고, 월간은 필수")
    ap.add_argument("--months", help="월간에서 쓸 달(쉼표, 예: 9,10,11). 중앙값을 낸다")
    ap.add_argument("--bbox", help="서,남,동,북(경위도). 걸치는 10도 타일만 받는다. 없으면 전 세계")
    args = ap.parse_args()

    product = f"VNP46{args.product}"
    monthly = args.product == "A3"
    if monthly and (not args.year or not args.months):
        sys.exit("월간(A3)은 --year와 --months가 필요하다. 예: --year 2026 --months 9,10,11")
    wanted = None
    if args.bbox:
        try:
            wanted = bbox_tiles(tuple(float(x) for x in args.bbox.split(",")))  # type: ignore[arg-type]
        except (ValueError, TypeError):
            sys.exit("--bbox는 서,남,동,북 숫자 네 개다. 예: 22,44,41,53")
        print(f"타일 {len(wanted)}장만 받는다: " + ", ".join(f"h{h:02d}v{v:02d}" for h, v in sorted(wanted)))

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    s = session()

    # 받을 (연도, 연중 일수) 목록과 그 안의 타일
    periods: list[tuple[int, int, list[str]]] = []
    if monthly:
        for m in sorted({int(x) for x in args.months.split(",")}):
            doy = month_doy(args.year, m)
            names = list_tiles(s, product, args.year, doy)
            print(f"{args.year}-{m:02d}(연중 {doy}일): 타일 {len(names)}장")
            if len(names) < MIN_TILES:
                sys.exit(f"{args.year}년 {m}월 합성이 아직 충분히 올라오지 않았다.")
            periods.append((args.year, doy, names))
    else:
        years = [args.year] if args.year else list(range(time.gmtime().tm_year, 2018, -1))
        for y in years:
            names = list_tiles(s, product, y, 1)
            print(f"{y}: 타일 {len(names)}장")
            if len(names) >= MIN_TILES:
                periods.append((y, 1, names))
                break
        if not periods:
            sys.exit("타일이 충분한 연도를 못 찾았다. 디렉터리 주소가 바뀌었는지 확인한다.")

    t_start = time.time()
    jobs = []  # (연도, doy, 이름)
    for y, doy, names in periods:
        for name in names:
            if wanted is None or tile_hv(name) in wanted:
                jobs.append((y, doy, name))
    print(f"받을 타일 {len(jobs)}장")

    def tile_path(y: int, doy: int, name: str) -> Path:
        h, v = tile_hv(name)
        sub = "tiles" if not monthly else f"tiles_{y}{doy:03d}"  # 연간은 예전 경로를 그대로 쓴다
        d = out / sub
        d.mkdir(parents=True, exist_ok=True)
        return d / f"h{h:02d}v{v:02d}.npy"

    def work(job: tuple[int, int, str]) -> str:
        y, doy, name = job
        npy = tile_path(y, doy, name)
        if npy.exists():
            return "skip"
        if args.max_seconds and time.time() - t_start > args.max_seconds:
            return "later"
        h5 = out / name
        t0 = time.time()
        download(s, f"{LAADS}/{product}/{y}/{doy:03d}/{name}", h5)
        np.save(npy, reduce_tile(h5))
        h5.unlink()
        print(f"{name} {time.time() - t0:.0f}초", flush=True)
        return "done"

    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        results = list(ex.map(work, jobs))
    left = results.count("later")
    print(f"새로 받음 {results.count('done')}, 이미 있음 {results.count('skip')}, 남음 {left}")
    if left:
        print("시간 제한으로 멈췄다. 같은 명령으로 이어 간다.")
        return

    # 타일마다 달들을 모아 칸별 중앙값(연간은 한 장)을 내고 전 세계 격자에 놓는다.
    by_tile: dict[tuple[int, int], list[Path]] = {}
    for y, doy, name in jobs:
        by_tile.setdefault(tile_hv(name), []).append(tile_path(y, doy, name))
    grid = np.zeros((3600, 7200), dtype=np.float32)
    covered = np.zeros((3600, 7200), dtype=bool)
    for (h, v), paths in by_tile.items():
        stack = np.stack([np.load(p) for p in paths])
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            med = np.nanmedian(stack, axis=0)
        grid[v * 200 : (v + 1) * 200, h * 200 : (h + 1) * 200] = np.nan_to_num(med, nan=0.0)
    if wanted is not None:
        for h, v in wanted:
            covered[v * 200 : (v + 1) * 200, h * 200 : (h + 1) * 200] = True

    if monthly:
        tag = f"{args.year}_m{'-'.join(str(int(x)) for x in sorted({int(x) for x in args.months.split(',')}))}"
    else:
        tag = str(periods[0][0])
    extra = {}
    if monthly:
        extra["months"] = np.array(sorted({int(x) for x in args.months.split(",")}))
    if wanted is not None:
        extra["covered"] = covered
    name_out = out / f"blackmarble_{tag}_0.05deg.npz"
    np.savez_compressed(name_out, rad=grid.astype(np.float16), year=periods[0][0], product=args.product, **extra)
    try:
        from PIL import Image

        t = np.clip(np.log1p(grid) / np.log1p(60), 0, 1)
        Image.fromarray((t * 255).astype(np.uint8)).resize((1800, 900)).save(out / "preview.png")
    except ImportError:
        pass
    print(f"끝. {name_out}")


if __name__ == "__main__":
    main()
