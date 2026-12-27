/**
 * Phase 3 — `conflict-events` 가 기존 좌표 네온 계통을 대체할지.
 *
 * 대체 대상: newfeeds-iran · korea-missile(nk) · china-theater(dyad들)
 * (2026-12-27 — ukraine-strikes-russia 는 전술장(2키) 기본 ON 레이어로 되살려 대체 대상에서 뺐다.
 *  실데이터: GDELT 최신 속보 매칭 + 공개 보도 기반 자주 피격지 앵커. 모두 「보도·미확인」.)
 *
 * 병행 비교 종료 후 기본값은 대체 ON.
 * 되돌리려면 `NEXT_PUBLIC_CONFLICT_EVENTS_REPLACE_LEGACY=0`.
 */
import type { LayerPrefs } from "@/lib/layerPrefs";

export function conflictEventsReplaceLegacy(): boolean {
  return process.env.NEXT_PUBLIC_CONFLICT_EVENTS_REPLACE_LEGACY !== "0";
}

/** 패널에서 숨길 레거시 토글 id */
export const LEGACY_CONFLICT_LAYER_IDS = [
  "newfeeds-iran",
  "nk-missile-tests",
  "korea-missile-incidents",
  "china-theater-incidents",
  "china-taiwan-incidents",
  "china-japan-incidents",
  "china-philippines-incidents",
  "us-china-incidents",
  "east-asia-neon",
] as const;

/** prefs에서 강제 OFF — 캡 슬롯·로컬 저장본 잔존 방지 */
export const LEGACY_CONFLICT_PREF_KEYS = [
  "showNewfeedsIranAttacks",
  "showNorthKoreaMissileTests",
  "showChinaTaiwanIncidents",
  "showChinaJapanIncidents",
  "showChinaPhilippinesIncidents",
  "showUsChinaIncidents",
] as const satisfies ReadonlyArray<keyof LayerPrefs>;

export function stripLegacyConflictPrefs(prefs: LayerPrefs): LayerPrefs {
  if (!conflictEventsReplaceLegacy()) return prefs;
  const next = { ...prefs };
  for (const key of LEGACY_CONFLICT_PREF_KEYS) {
    next[key] = false;
  }
  return next;
}
