"""픽셀별 t-검정(PWTT) 계산 코어. 위성 자료 입출력과 분리해 두었다.

방법은 Ballinger(2025, Remote Sensing of Environment)의 공개 설명을 보고 새로 짠 것이다.
원 저장소의 코드는 가져오지 않았다. 설명에서 확인한 것은 세 가지뿐이다:
전쟁 전 기간과 후 기간의 레이더 반사 평균을 픽셀마다 비교하고, 각 기간의 표준편차로
나누며, 문턱값은 논문 설명에서 3.3, 우크라이나 권장은 1.63으로 갈린다. 아래 구현은 Welch t(두 기간 표본 수가 달라도 쓰는 형태)를 고른
것이고, 원 구현과 같다고 확인한 적은 없다. 그래서 ETH 값과 맞춰 보는 단계가 반드시 필요하다.

입력은 dB 단위 후방산란이다. 시간 축 합산(평균·표준편차·개수)은 openEO 서버에서 하고,
이 파일은 합산 결과 다섯 장으로 t를 계산한다.
"""
from __future__ import annotations

import numpy as np

T_THRESHOLD = 2.6  # 마리우폴·리비우 채점(2026-12-17)에서 FPR 약 4.5%가 되는 값. 논문 권장은 1.63(FPR 31%), 3.3은 TPR 16%.


def welch_t(pre_mean, pre_sd, pre_n, post_mean, post_sd, post_n):
    """|t|를 돌려준다. 표본이 2개 미만이거나 분산이 0이면 NaN(0으로 채우지 않는다)."""
    pre_n = np.asarray(pre_n, dtype=np.float32)
    post_n = np.asarray(post_n, dtype=np.float32)
    ok = (pre_n >= 2) & (post_n >= 2)
    var = np.where(ok, pre_sd**2 / np.maximum(pre_n, 1) + post_sd**2 / np.maximum(post_n, 1), np.nan)
    with np.errstate(invalid="ignore", divide="ignore"):
        t = np.abs(post_mean - pre_mean) / np.sqrt(var)
    t[~np.isfinite(t)] = np.nan
    return t.astype(np.float32)


def combine_pols(t_vv, t_vh):
    """VV와 VH를 합친다. 한쪽만 있으면 있는 쪽을 쓴다."""
    return np.fmax(t_vv, t_vh)


def box_mean(a, k):
    """k×k 상자 평균(NaN은 건너뛴다). 얼룩 잡음을 줄이는 용도."""
    from scipy.ndimage import uniform_filter

    valid = np.isfinite(a)
    num = uniform_filter(np.where(valid, a, 0.0).astype(np.float32), size=k, mode="nearest")
    den = uniform_filter(valid.astype(np.float32), size=k, mode="nearest")
    with np.errstate(invalid="ignore", divide="ignore"):
        out = num / den
    out[den < 0.5] = np.nan
    return out


def damaged_mask(t, threshold=T_THRESHOLD, smooth=3):
    s = box_mean(t, smooth) if smooth and smooth > 1 else t
    return s > threshold


def cell_fraction(mask, valid, cell_px):
    """픽셀 마스크를 cell_px 칸으로 묶어 «손상 픽셀 비율»을 낸다. 유효 픽셀이 반 미만인 칸은 NaN."""
    h, w = mask.shape
    h2, w2 = h // cell_px * cell_px, w // cell_px * cell_px
    m = mask[:h2, :w2].reshape(h2 // cell_px, cell_px, w2 // cell_px, cell_px)
    v = valid[:h2, :w2].reshape(h2 // cell_px, cell_px, w2 // cell_px, cell_px)
    num = (m & v).sum(axis=(1, 3)).astype(np.float32)
    den = v.sum(axis=(1, 3)).astype(np.float32)
    with np.errstate(invalid="ignore", divide="ignore"):
        f = num / den
    f[den < 0.5 * cell_px * cell_px] = np.nan
    return f


def summarize_stack(stack_db, times, pre, post):
    """시험용: (T, H, W) dB 스택에서 두 기간의 평균·표준편차·개수를 낸다.
    pre, post는 (시작, 끝) datetime64 쌍. 실제 실행에서는 openEO가 같은 값을 서버에서 계산한다."""

    def agg(lo, hi):
        sel = (times >= lo) & (times < hi)
        x = stack_db[sel]
        n = np.isfinite(x).sum(axis=0)
        return np.nanmean(x, axis=0), np.nanstd(x, axis=0, ddof=1), n

    return agg(*pre) + agg(*post)
