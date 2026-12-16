"""pwtt_core 합성 자료 시험. 실행: python3 -I scripts/pwtt_core_test.py"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pwtt_core as P  # noqa: E402

rng = np.random.default_rng(7)
H = W = 120
days = np.arange(np.datetime64("2021-02-01"), np.datetime64("2022-04-01"), np.timedelta64(12, "D"))
war = np.datetime64("2022-02-24")
infer = np.datetime64("2022-03-24")

base = rng.normal(-12.0, 0.6, size=(H, W)).astype(np.float32)  # dB 바탕
stack = base[None] + rng.normal(0, 1.2, size=(len(days), H, W)).astype(np.float32)
# 가운데 40×40 구역: 전쟁 뒤 건물 붕괴로 반사가 +4 dB 바뀐다.
truth = np.zeros((H, W), bool)
truth[40:80, 40:80] = True
after = days >= war
for i in np.where(after)[0]:
    stack[i][truth] += 4.0

pre = (infer - np.timedelta64(365, "D"), war)
post = (war, infer + np.timedelta64(30, "D"))
pm, ps, pn, qm, qs, qn = P.summarize_stack(stack, days, pre, post)
t = P.welch_t(pm, ps, pn, qm, qs, qn)
m = P.damaged_mask(t)
valid = np.isfinite(t)

tp = (m & truth).sum() / truth.sum()
fp = (m & ~truth).sum() / (~truth).sum()
print(f"post 표본 수 {int(qn.max())}장, 진짜 구역 검출률 {tp:.3f}, 허위 검출률 {fp:.3f}")
frac = P.cell_fraction(m, valid, 10)
print("칸 손상 비율 범위", float(np.nanmin(frac)), float(np.nanmax(frac)))

assert tp > 0.9, tp
assert fp < 0.05, fp
# 표본이 모자란 픽셀은 NaN이어야 한다(0으로 채우지 않는다).
t0 = P.welch_t(pm, ps, pn * 0, qm, qs, qn)
assert np.isnan(t0).all()
print("통과")
