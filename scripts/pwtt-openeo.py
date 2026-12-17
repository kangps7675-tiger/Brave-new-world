"""CDSE openEO에서 Sentinel-1 두 기간의 평균·표준편차·개수를 받아 PWTT t 래스터를 만든다.

상태: 초안. CDSE에 접속해 돌려 본 적이 없다(계정이 없고 이 작업 환경에서 접속도 확인하지 않았다).
openEO 파이썬 클라이언트의 함수 이름과 인자는 기억에 의존했으니, 첫 실행에서 오류가 나면
이 파일의 `build_cube` 부분부터 고친다. 계산 코어(`pwtt_core.py`)는 합성 자료로 시험을 통과했다.

사용 순서(작은 구역부터):
  pip install openeo rasterio
  # 1) 보정용: ETH 값이 있는 도시를 ETH 마지막 분기(2023-11-24)로 돌려 맞춰 본다.
  python3 -I scripts/pwtt-openeo.py --name bakhmut-cal --bbox 37.95 48.55 38.10 48.65 \
      --window-end 2023-11-24 --out out/pwtt
  #    음성 대조용으로 서부 도시도 같은 날짜로 돌린다(전쟁 피해가 없다고 보는 곳, 허위 검출률을 재는 데 쓴다).
  python3 -I scripts/pwtt-openeo.py --name lviv-cal --bbox 23.90 49.78 24.15 49.90 \
      --window-end 2023-11-24 --out out/pwtt
  #    그다음 python3 -I scripts/pwtt-eval.py --csv unosat_eval.csv --tif out/pwtt/bakhmut-cal_T.tif out/pwtt/lviv-cal_T.tif
  # 2) 이어 붙일 곳: 지금 전선 가까운 도시를 최근 기준일로 돌린다(ETH 값이 없는 구간).
  python3 -I scripts/pwtt-openeo.py --name kostiantynivka --bbox 37.62 48.47 37.80 48.58 \
      --window-end 2026-12-01 --out out/pwtt
첫 인증은 브라우저 로그인(OIDC)이다. 비밀번호는 이 스크립트가 다루지 않는다.

내려받은 결과를 쓸 때 붙일 출처 문구(센티넬 법적 고지문): "Contains modified Copernicus Sentinel data [연도]".
"""
from __future__ import annotations

import argparse
import datetime as dt
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

BACKEND = "openeo.dataspace.copernicus.eu"  # 파트너 자원을 자동으로 쓰지 않는 주소(문서에 적힌 값)


def window_dates(war_start: str, window_end: str, post_days: int = 90, pre_days: int = 365):
    """전쟁 전 1년을 기준으로 두고, 기준일(window_end) 직전 post_days일을 «지금»으로 본다.
    그러면 값이 «전쟁 전에 비해 지금까지 쌓인 변화»가 되어 분기마다 이어 붙일 수 있다.
    후 기간 시작이 전쟁 시작보다 앞서면 전쟁 시작으로 자른다(전쟁 전 날이 섞여 변화가 옅어진다)."""
    ws = dt.date.fromisoformat(war_start)
    we = dt.date.fromisoformat(window_end)
    pre = (ws - dt.timedelta(days=pre_days), ws)
    post = (max(we - dt.timedelta(days=post_days), ws), we)
    return pre, post


def build_cube(conn, bbox, period, orbit_state):
    """한 기간의 dB 후방산란 큐브. 같은 궤도 방향만 쓴다(방향이 섞이면 반사가 달라진다)."""
    west, south, east, north = bbox
    cube = conn.load_collection(
        "SENTINEL1_GRD",
        spatial_extent={"west": west, "south": south, "east": east, "north": north, "crs": "EPSG:4326"},
        temporal_extent=[period[0].isoformat(), period[1].isoformat()],
        bands=["VV", "VH"],
        **({} if orbit_state == "BOTH" else {"properties": {"sat:orbit_state": lambda v: v == orbit_state}}),
    )
    cube = cube.sar_backscatter(coefficient="sigma0-ellipsoid")
    # 선형 → dB. ProcessBuilder의 log(base)를 쓴다.
    return cube.apply(lambda x: x.log(10) * 10)


def stats_cube(cube):
    """시간 축을 평균·표준편차·개수로 줄여 밴드로 쌓는다."""
    mean = cube.reduce_dimension(dimension="t", reducer="mean")
    sd = cube.reduce_dimension(dimension="t", reducer="sd")
    n = cube.reduce_dimension(dimension="t", reducer="count")
    return (
        mean.rename_labels("bands", ["VV_mean", "VH_mean"])
        .merge_cubes(sd.rename_labels("bands", ["VV_sd", "VH_sd"]))
        .merge_cubes(n.rename_labels("bands", ["VV_n", "VH_n"]))
    )


def run(args):
    import numpy as np
    import openeo
    import rasterio

    import pwtt_core as P

    pre, post = window_dates(args.war_start, args.window_end)
    conn = openeo.connect(BACKEND).authenticate_oidc()
    os.makedirs(args.out, exist_ok=True)
    paths = {}
    for tag, period in (("pre", pre), ("post", post)):
        cube = stats_cube(build_cube(conn, args.bbox, period, args.orbit))
        path = os.path.join(args.out, f"{args.name}_{tag}.tif")
        cube.execute_batch(outputfile=path, out_format="GTiff", title=f"pwtt-{args.name}-{tag}")
        paths[tag] = path

    def read(path):
        with rasterio.open(path) as src:
            return src.read().astype("float32"), src.profile

    a, prof = read(paths["pre"])
    b, _ = read(paths["post"])
    # 밴드 순서: VV_mean, VH_mean, VV_sd, VH_sd, VV_n, VH_n
    t_vv = P.welch_t(a[0], a[2], a[4], b[0], b[2], b[4])
    t_vh = P.welch_t(a[1], a[3], a[5], b[1], b[3], b[5])
    t = P.combine_pols(t_vv, t_vh)
    prof.update(count=1, dtype="float32", nodata=float("nan"))
    out = os.path.join(args.out, f"{args.name}_T.tif")
    with rasterio.open(out, "w", **prof) as dst:
        dst.write(t, 1)
    valid = np.isfinite(t)
    frac = float((P.damaged_mask(t) & valid).sum() / max(valid.sum(), 1))
    print(f"{out} 저장. 유효 픽셀 {int(valid.sum())}, 문턱 {P.T_THRESHOLD} 초과 비율 {frac:.3f}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--name", required=True)
    ap.add_argument("--bbox", nargs=4, type=float, required=True, metavar=("W", "S", "E", "N"))
    ap.add_argument("--war-start", default="2022-02-24")
    ap.add_argument("--window-end", required=True, help="후 기간 끝(이 날짜 전까지)")
    ap.add_argument("--orbit", default="BOTH", choices=["BOTH", "ASCENDING", "DESCENDING"])
    ap.add_argument("--out", default="out/pwtt")
    run(ap.parse_args())
