#!/usr/bin/env python3
"""
NASA Black Marble 연간 야경(VNP46A4)을 받아 전 세계 0.05도(약 5.5km) 격자 한 장으로 줄인다.

  PowerShell:  $env:EARTHDATA_TOKEN = "<Earthdata 로그인에서 만든 토큰>"
               pip install requests h5py numpy
               python fetch-black-marble.py --out bm_out

토큰은 urs.earthdata.nasa.gov 로그인 뒤 프로필의 «Generate Token»에서 만든다. 채팅·코드·깃에 붙이지 않는다.

하는 일
  1. 가장 최근 연도부터 거슬러 올라가며 LAADS 디렉터리(/archive/allData/5200/VNP46A4/<연도>/001/)에 타일이 있는지 본다.
  2. 타일(h5, 한 장 약 92MB)을 하나씩 받아 2400×2400을 0.05도 칸(타일당 200×200)으로 평균 내 npy로 저장하고 h5는 지운다.
     이미 저장된 타일은 건너뛰므로 끊겨도 같은 명령으로 이어 간다.
  3. 다 받으면 전 세계 7200×3600 격자(`blackmarble_<연도>_0.05deg.npz`)와 미리보기 png를 만든다.

주의: 이 스크립트는 LAADS에 한 번도 돌려 보지 않았다. 디렉터리 글자 모양, h5 안의 층 이름(`AllAngle_Composite_Snow_Free` 우선),
값 배율(0.1 nW/cm²/sr)과 결측값(65535)은 NASA 문서와 기억 기준이다. 다르면 오류 문구를 알려 달라.
용량: 육지 타일 약 280장이면 내려받는 양이 20GB 안팎이다(디스크에는 한 장씩만 둔다). 몇 시간 걸릴 수 있다.
출처 표기: NASA Black Marble (VNP46A4), Román et al. 2018. 무료·공개 자료다.
"""

import argparse
import concurrent.futures as cf
import os
import re
import sys
import time
from pathlib import Path

import numpy as np
import requests

BASE = "https://ladsweb.modaps.eosdis.nasa.gov/archive/allData/5200/VNP46A4"
TILE_RE = re.compile(r"VNP46A4\.A(\d{4})001\.h(\d\d)v(\d\d)\.\d+\.\d+\.h5")
FACTOR = 12  # 2400 / 12 = 200칸 → 타일당 10도 / 200 = 0.05도
LAYER_PREFERENCE = ("AllAngle_Composite_Snow_Free", "NearNadir_Composite_Snow_Free", "DNB_BRDF-Corrected_NTL")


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


def list_tiles(s: requests.Session, year: int) -> list[str]:
    r = s.get(f"{BASE}/{year}/001/", timeout=60)
    if r.status_code in (404, 403):
        return []
    r.raise_for_status()
    names = sorted({m.group(0) for m in TILE_RE.finditer(r.text)})
    return names


def pick_layer(h5):
    found = []
    h5.visititems(lambda name, obj: found.append(name) if hasattr(obj, "shape") and len(obj.shape) == 2 else None)
    for want in LAYER_PREFERENCE:
        for name in found:
            if name.endswith(want):
                return name
    raise RuntimeError(f"쓸 층을 못 찾았다. 2차원 데이터셋: {found[:12]}")


def reduce_tile(path: Path, factor: int = FACTOR) -> np.ndarray:
    import h5py

    with h5py.File(path, "r") as h5:
        name = pick_layer(h5)
        ds = h5[name]
        raw = ds[:].astype(np.float32)  # 이미 nW/cm²/sr 단위(배율 1), 결측은 -999.9
    a = raw
    a[(a < 0) | ~np.isfinite(a)] = np.nan
    n = a.shape[0] // factor
    blocks = a[: n * factor, : n * factor].reshape(n, factor, n, factor)
    with np.errstate(all="ignore"), __import__("warnings").catch_warnings():
        __import__("warnings").simplefilter("ignore")
        out = np.nanmean(blocks, axis=(1, 3))  # 전부 결측인 칸은 경고만 나고 NaN이 된다
    return np.nan_to_num(out, nan=0.0).astype(np.float32)


def download(s: requests.Session, year: int, name: str, dest: Path) -> None:
    url = f"{BASE}/{year}/001/{name}"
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
    raise RuntimeError(f"받지 못했다: {name}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="bm_out")
    ap.add_argument("--factor", type=int, default=FACTOR, help="2400칸을 몇 칸씩 묶을지. 12면 0.05도, 2면 약 0.0083도(타일 피라미드용). 2400을 나누어떨어뜨려야 한다")
    ap.add_argument("--workers", type=int, default=3, help="동시에 받을 타일 수")
    ap.add_argument("--max-seconds", type=int, default=0, help="이 시간이 지나면 새 타일을 시작하지 않고 멈춘다(0이면 끝까지). 같은 명령으로 이어 간다")
    ap.add_argument("--year", type=int, help="연도를 정하면 그 해만 쓴다. 없으면 최근 연도부터 거슬러 찾는다")
    args = ap.parse_args()
    out = Path(args.out)
    tiles_dir = out / ("tiles" if args.factor == FACTOR else f"tiles_f{args.factor}")
    tiles_dir.mkdir(parents=True, exist_ok=True)
    s = session()

    years = [args.year] if args.year else list(range(time.gmtime().tm_year, 2018, -1))
    year, names = None, []
    for y in years:
        names = list_tiles(s, y)
        print(f"{y}: 타일 {len(names)}장")
        if len(names) >= 100:  # 몇 장만 올라온 해는 아직 만드는 중이다
            year = y
            break
    if year is None:
        sys.exit("타일이 충분한 연도를 못 찾았다. 토큰이 맞는지, 디렉터리 주소가 바뀌었는지 확인한다.")
    print(f"{year}년 자료로 진행한다. 타일 {len(names)}장")

    t_start = time.time()

    def work(name: str) -> str:
        m = TILE_RE.match(name)
        npy = tiles_dir / f"h{int(m.group(2)):02d}v{int(m.group(3)):02d}.npy"
        if npy.exists():
            return "skip"
        if args.max_seconds and time.time() - t_start > args.max_seconds:
            return "later"
        h5 = out / name
        t0 = time.time()
        download(s, year, name, h5)
        np.save(npy, reduce_tile(h5, args.factor).astype(np.float16))
        h5.unlink()
        print(f"{name} {time.time() - t0:.0f}초", flush=True)
        return "done"

    with cf.ThreadPoolExecutor(max_workers=args.workers) as ex:
        results = list(ex.map(work, names))
    left = results.count("later")
    print(f"새로 받음 {results.count('done')}, 이미 있음 {results.count('skip')}, 남음 {left}")
    if left:
        print("시간 제한으로 멈췄다. 같은 명령으로 이어 간다.")
        return

    if args.factor != FACTOR:
        print(f"끝. 타일 {len(names)}장을 {tiles_dir}에 두었다(전 세계 합성본은 0.05도일 때만 만든다).")
        return

    grid = np.zeros((3600, 7200), dtype=np.float32)
    for name in names:
        m = TILE_RE.match(name)
        h, v = int(m.group(2)), int(m.group(3))
        grid[v * 200 : (v + 1) * 200, h * 200 : (h + 1) * 200] = np.load(tiles_dir / f"h{h:02d}v{v:02d}.npy")

    np.savez_compressed(out / f"blackmarble_{year}_0.05deg.npz", rad=grid.astype(np.float16), year=year)
    try:
        from PIL import Image

        t = np.clip(np.log1p(grid) / np.log1p(60), 0, 1)
        Image.fromarray((t * 255).astype(np.uint8)).resize((1800, 900)).save(out / "preview.png")
    except ImportError:
        pass
    print(f"끝. {out / f'blackmarble_{year}_0.05deg.npz'}")


if __name__ == "__main__":
    main()
