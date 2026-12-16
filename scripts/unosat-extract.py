"""ETH의 buildings_preds.parquet에서 UNOSAT 판독 건물(양성)과 서부 주 건물 표본(음성)을 뽑는다.

pwtt-eval.py의 입력(unosat_eval.csv)을 만든다. 행 그룹 단위로 읽어서 메모리가 작다(4.8GB 파일을 약 1분).
실행: python3 -I scripts/unosat-extract.py <buildings_preds.parquet> <출력.csv>

2026-12-17 실행 결과: 양성 17,093채(파괴 2,274·심각 7,963·보통 5,311·가능 1,538 외), 음성 25,336채.
음성의 주 이름은 ADM1_EN 값 그대로 비교한다. 크림은 이름이 'Autonomous Republic of Crimea'라서
이 목록에 넣지 않았다(ETH 보정에서는 크림도 음성으로 썼다).
"""
import csv
import sys

import numpy as np
import pyarrow.parquet as pq

SRC, DST = sys.argv[1], sys.argv[2]
COLS = ["lon", "lat", "unosat_damage", "unosat_date", "unosat_aoi", "ADM1_EN", "area"]
WEST = {"Lvivska", "Volynska", "Zakarpatska", "Ivano-Frankivska", "Ternopilska", "Chernivetska", "Rivnenska", "Khmelnytska"}
NEG_RATE = 0.004

rng = np.random.default_rng(3)
f = pq.ParquetFile(SRC)
pos, neg = [], []
for i in range(f.metadata.num_row_groups):
    d = f.read_row_group(i, columns=COLS).to_pydict()
    for j, v in enumerate(d["unosat_damage"]):
        a1 = d["ADM1_EN"][j]
        if v is not None:
            pos.append((d["lon"][j], d["lat"][j], v, d["unosat_date"][j], d["unosat_aoi"][j], a1, d["area"][j]))
        elif a1 in WEST and rng.random() < NEG_RATE:
            neg.append((d["lon"][j], d["lat"][j], "", "", "", a1, d["area"][j]))

with open(DST, "w", newline="", encoding="utf-8") as fo:
    w = csv.writer(fo)
    w.writerow(["lon", "lat", "unosat_damage", "unosat_date", "unosat_aoi", "adm1", "area"])
    w.writerows(pos)
    w.writerows(neg)
print(f"양성 {len(pos)}, 음성 {len(neg)} → {DST}")
