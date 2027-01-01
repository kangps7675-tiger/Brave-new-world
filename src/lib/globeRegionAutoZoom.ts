import { globeModePatch, type GlobeModeId } from "@/lib/globeModes";
import { infraSubTabPatch, type InfraSubTabId } from "@/lib/infraSubTabs";

/**
 * 우크라 전선(`showUkraineControl`)·NEPTUN(`showNeptun`) 자동 지역 확대의 판정.
 *
 * GlobeDashboard 는 이 두 레이어가 꺼짐→켜짐으로 바뀌면 「사용자가 레이어를 켰다」고 보고
 * 우크라 전선 bbox 로 지구본을 확대한다(useTheaterNavigation 의 pending zoom).
 *
 * 그런데 `3 전황`(tactical) 프리셋도 이 두 레이어를 켠다 — `2 예측`·`1 시장`·`4 인프라`에서
 * 프리셋 버튼·숫자키로 전환하면 상태가 false→true 로 바뀌어, 사용자가 레이어 칩을 직접 켠 것이
 * 아닌데도 우크라 상공으로 날아갔다(2027-01-01 제보 「3번 버튼 누르는 순간 우크라이나 상공으로
 * 날아감」). 반대로 `?mode=tactical` 새로고침은 첫 상태가 이미 true 라 전환이 없어 멀쩡했다.
 *
 * 그래서 프리셋을 적용할 때 그 프리셋이 정하는 값을 「직전 상태」에 미리 맞춰 두고
 * (`syncRegionZoomPrevForModePreset`), 전환 판정은 `regionAutoZoomPending` 한 곳이 한다.
 * 사용자가 레이어 칩으로 직접 켜는 길(`setShowUkraineControl`·`setShowNeptun`)은 그대로
 * pending 을 세워 확대 동작을 유지한다.
 */
export type RegionAutoZoomFlags = {
  ukraine: boolean;
  neptun: boolean;
};

/** 프리셋이 실제로 정하는 키만 담는다 — 프리셋이 건드리지 않는 레이어는 직전 값을 유지한다 */
export function globeModeRegionZoomSeed(modeId: GlobeModeId): Partial<RegionAutoZoomFlags> {
  const patch = globeModePatch(modeId) as unknown as Record<string, unknown>;
  const seed: Partial<RegionAutoZoomFlags> = {};
  if (typeof patch.showUkraineControl === "boolean") seed.ukraine = patch.showUkraineControl;
  if (typeof patch.showNeptun === "boolean") seed.neptun = patch.showNeptun;
  return seed;
}

/**
 * 모드 프리셋 적용 직전에 부를 것 — 프리셋이 정하는 우크라/네프툰 값을 직전 상태로 삼아,
 * 프리셋 전환이 만든 false→true 차이가 '사용자가 켰다'로 판정되지 않게 한다.
 */
export function syncRegionZoomPrevForModePreset(
  prev: RegionAutoZoomFlags,
  modeId: GlobeModeId,
): RegionAutoZoomFlags {
  const seed = globeModeRegionZoomSeed(modeId);
  return {
    ukraine: seed.ukraine ?? prev.ukraine,
    neptun: seed.neptun ?? prev.neptun,
  };
}

/**
 * `4 인프라` 서브 탭(케이블·에너지 · 해상·항로 · 함께 보기)을 누르기 직전에 부를 것.
 * 서브 탭 패치는 우크라 전선·NEPTUN 키를 건드리지 않으므로 직전 값(`prev`)을 그대로 둔다 —
 * 사용자가 직접 켜 둔 레이어가 있다면 그대로 보존되고, 서브 탭 전환만으로는 확대 예약이 생기지 않는다.
 * (나중에 서브 탭 패치가 두 키를 정하게 되면 모드 프리셋처럼 그 값으로 직전 상태를 맞춘다.)
 */
export function syncRegionZoomPrevForInfraSubTab(
  prev: RegionAutoZoomFlags,
  tabId: InfraSubTabId,
): RegionAutoZoomFlags {
  const patch = infraSubTabPatch(tabId) as unknown as Record<string, unknown>;
  return {
    ukraine: typeof patch.showUkraineControl === "boolean" ? patch.showUkraineControl : prev.ukraine,
    neptun: typeof patch.showNeptun === "boolean" ? patch.showNeptun : prev.neptun,
  };
}

/** 직전 상태 → 지금 상태에서 사용자가 켠 레이어(자동 확대 대상)만 고른다 */
export function regionAutoZoomPending(
  prev: RegionAutoZoomFlags,
  next: RegionAutoZoomFlags,
): RegionAutoZoomFlags {
  return {
    ukraine: next.ukraine && !prev.ukraine,
    neptun: next.neptun && !prev.neptun,
  };
}
