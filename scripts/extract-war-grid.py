#!/usr/bin/env python3
"""
건물 하나하나의 레이더 신호가 담긴 큰 parquet(`buildings_preds.parquet`, 약 4.8GB, 2,656만 채)를
0.01도 격자의 «건물 수»와 «파손 의심 건물 수»로 줄인다. 결과는 `build-war-darkness-buildings.py`의 입력이다.

  pip install pyarrow numpy
  python3 scripts/extract-war-grid.py buildings_preds.parquet war_grid.npz

입력: Dietrich(ETH Zurich) Sentinel-1 시계열 파괴 지도의 건물별 예측값(Zenodo 15088349, CC BY 4.0).
분기마다 값이 하나씩 있고(2021-02-24 ~ 2023-11-24, 12개) 확률이 아니라 신호 세기다. 파손된 건물은 2022년 초를 기점으로
값이 크게 오른다(UNOSAT이 파괴·심각으로 표시한 건물은 86 안팎에서 140 안팎으로).
건물 점수 = 마지막 4분기 중앙값 − 처음 4분기 중앙값. 평균은 쓰지 않는다. 루한스크 주는 2021-11 분기 값이 45 안팎으로 비어 있어(다른 곳은 90 안팎) 평균 기준선이 내려가 점수가 부풀려진다. 이 점수가 문턱(30·40·50)을 넘는 건물을 «파손 의심»으로 센다.
문턱 40에서 UNOSAT 파괴·심각 건물의 61.2%를 잡고, 서부 우크라이나·크림의 손대지 않은 건물의 3.9%를 잘못 잡는다(AUC 0.885).
이 두 비율은 다음 스크립트가 격자별 파손 비율을 보정하는 데 쓴다.
행 하나씩 읽으므로 메모리는 1GB 안쪽이고 두 코어에서 1분 남짓 걸린다.
"""

import sys

import numpy as np
import pyarrow.parquet as pq

DATES = [
    "2021-02-24", "2021-05-24", "2021-08-24", "2021-11-24",
    "2022-02-24", "2022-05-24", "2022-08-24", "2022-11-24",
    "2023-02-24", "2023-05-24", "2023-08-24", "2023-11-24",
]
W, S, E, N, PX = 22.0, 44.3, 40.4, 52.5, 0.01
THRESHOLDS = (30, 40, 50)


def main() -> None:
    if len(sys.argv) < 3:
        sys.exit("사용법: extract-war-grid.py <buildings_preds.parquet> <출력.npz>")
    f = pq.ParquetFile(sys.argv[1])
    nx, ny = int(round((E - W) / PX)), int(round((N - S) / PX))
    n = np.zeros((ny, nx), np.int32)
    flagged = {t: np.zeros((ny, nx), np.int32) for t in THRESHOLDS}
    for i in range(f.metadata.num_row_groups):
        t = f.read_row_group(i, columns=DATES + ["lon", "lat"]).to_pandas()
        a = t[DATES].to_numpy()
        score = np.median(a[:, 8:], axis=1) - np.median(a[:, :4], axis=1)
        ix = ((t.lon.values - W) / PX).astype(int)
        iy = ((N - t.lat.values) / PX).astype(int)
        ok = (ix >= 0) & (ix < nx) & (iy >= 0) & (iy < ny)
        ix, iy, score = ix[ok], iy[ok], score[ok]
        np.add.at(n, (iy, ix), 1)
        for th in THRESHOLDS:
            hit = score > th
            np.add.at(flagged[th], (iy[hit], ix[hit]), 1)
    np.savez_compressed(
        sys.argv[2], n=n, f30=flagged[30], f40=flagged[40], f50=flagged[50],
        bbox=np.array([W, S, E, N]), px=PX,
    )
    print(f"건물 {int(n.sum()):,}채, 문턱 40 초과 {int(flagged[40].sum()):,}채, 격자 {nx}x{ny}")


if __name__ == "__main__":
    main()
