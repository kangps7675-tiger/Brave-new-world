"""PWTT t 래스터를 UNOSAT 판독과 견주어 채점한다.

양성: UNOSAT가 «파괴(1)·심각(2)»로 판독한 건물. 음성: 서부 주의 건물(전쟁 피해가 없다고 보는 곳).
ETH 쪽 보정은 같은 기준에서 AUC 0.885, TPR 0.612, FPR 0.039였다(중앙값 기반). 새 방법이 이보다
크게 낮으면 ETH 값과 섞는 쪽으로 돌아간다.

입력 csv는 `unosat_extract.py`가 만든 unosat_eval.csv(lon, lat, unosat_damage, ...).
t 래스터는 `pwtt-openeo.py`가 만든 *_T.tif. 양성 지역과 음성 지역(예: 리비우)을 각각 돌려 같이 넣는다.

실행: python3 -I scripts/pwtt-eval.py --csv unosat_eval.csv --tif out/pwtt/bakhmut-cal_T.tif out/pwtt/lviv-cal_T.tif
"""
from __future__ import annotations

import argparse
import csv
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pwtt_core as P  # noqa: E402


def auc(pos, neg):
    """순위합으로 계산한 AUC. 동점은 평균 순위."""
    pos, neg = np.asarray(pos, float), np.asarray(neg, float)
    if len(pos) == 0 or len(neg) == 0:
        return float("nan")
    allv = np.concatenate([pos, neg])
    order = allv.argsort(kind="mergesort")
    ranks = np.empty(len(allv))
    sv = allv[order]
    i = 0
    while i < len(sv):
        j = i
        while j + 1 < len(sv) and sv[j + 1] == sv[i]:
            j += 1
        ranks[order[i : j + 1]] = (i + j) / 2 + 1
        i = j + 1
    return float((ranks[: len(pos)].sum() - len(pos) * (len(pos) + 1) / 2) / (len(pos) * len(neg)))


def sample_array(arr, west, north, res, lon, lat):
    """arr(북→남 행)의 해당 위치 값. 범위 밖이면 NaN."""
    x = np.floor((lon - west) / res).astype(int)
    y = np.floor((north - lat) / res).astype(int)
    ok = (x >= 0) & (y >= 0) & (x < arr.shape[1]) & (y < arr.shape[0])
    out = np.full(len(lon), np.nan, np.float32)
    out[ok] = arr[y[ok], x[ok]]
    return out


def load_points(path):
    rows = list(csv.DictReader(open(path, encoding="utf-8")))
    lon = np.array([float(r["lon"]) for r in rows])
    lat = np.array([float(r["lat"]) for r in rows])
    dmg = np.array([int(r["unosat_damage"]) if r["unosat_damage"] else 0 for r in rows])
    return lon, lat, dmg


def score_tif(path, lon, lat, smooth):
    import rasterio

    with rasterio.open(path) as src:
        t = src.read(1).astype("float32")
        s = P.box_mean(t, smooth) if smooth > 1 else t
        # 좌표계가 EPSG:4326이면 degree, 아니면 점을 변환해서 뽑는다.
        pts = list(zip(lon.tolist(), lat.tolist()))
        if src.crs and src.crs.to_epsg() != 4326:
            from rasterio.warp import transform

            xs, ys = transform("EPSG:4326", src.crs, lon.tolist(), lat.tolist())
            pts = list(zip(xs, ys))
        rows_cols = [src.index(x, y) for x, y in pts]
    out = np.full(len(lon), np.nan, np.float32)
    h, w = s.shape
    for k, (r, c) in enumerate(rows_cols):
        if 0 <= r < h and 0 <= c < w:
            out[k] = s[r, c]
    return out


def report(score, dmg, thr):
    pos = score[(dmg == 1) | (dmg == 2)]
    neg = score[dmg == 0]
    pos, neg = pos[np.isfinite(pos)], neg[np.isfinite(neg)]
    print(f"양성(파괴·심각) {len(pos)}채, 음성 {len(neg)}채")
    if len(pos) < 50 or len(neg) < 50:
        print("표본이 50채 미만이라 채점하지 않는다. 양성 지역과 음성 지역 래스터를 둘 다 넣어라.")
        return None
    res = dict(auc=auc(pos, neg), tpr=float((pos > thr).mean()), fpr=float((neg > thr).mean()))
    print(f"AUC {res['auc']:.3f}, 문턱 {thr}에서 TPR {res['tpr']:.3f}, FPR {res['fpr']:.3f}")
    return res


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--csv", required=True)
    ap.add_argument("--tif", nargs="+", required=True)
    ap.add_argument("--smooth", type=int, default=3)
    ap.add_argument("--thr", type=float, default=P.T_THRESHOLD)
    a = ap.parse_args()
    lon, lat, dmg = load_points(a.csv)
    best = np.full(len(lon), np.nan, np.float32)
    for tif in a.tif:
        s = score_tif(tif, lon, lat, a.smooth)
        best = np.where(np.isfinite(s), s, best)
    report(best, dmg, a.thr)
