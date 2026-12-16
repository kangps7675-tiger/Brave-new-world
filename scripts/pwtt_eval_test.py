"""pwtt-eval의 AUC와 표본 추출 시험. 실행: python3 -I scripts/pwtt_eval_test.py"""
import importlib.util
import os

import numpy as np

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location("ev", os.path.join(here, "pwtt-eval.py"))
ev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ev)

# AUC: 완전 분리 1.0, 같은 분포 0.5 근처, 동점은 0.5.
assert ev.auc([3, 4, 5], [0, 1, 2]) == 1.0
assert ev.auc([1, 1], [1, 1]) == 0.5
rng = np.random.default_rng(1)
a = ev.auc(rng.normal(0, 1, 4000), rng.normal(0, 1, 4000))
assert 0.47 < a < 0.53, a

# 표본 추출: 북→남 행, 범위 밖은 NaN.
arr = np.arange(12, dtype=np.float32).reshape(3, 4)
v = ev.sample_array(arr, 10.0, 50.0, 0.5, np.array([10.2, 11.7, 9.0]), np.array([49.8, 48.7, 49.8]))
assert v[0] == 0 and v[1] == 11 and np.isnan(v[2]), v
print("통과")
