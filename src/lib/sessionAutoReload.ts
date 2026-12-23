/**
 * 세션 도중 자동 리로드 — 쓰던 지구본으로 돌아오게 한다(2026-12-20).
 *
 * 문제: 서비스워커 갱신(`ServiceWorkerBoot`), WebGL 컨텍스트 복구 재시도(`MapGlobeView`),
 * 청크 재시도(`importWithChunkRetry`)가 `/`에서 `window.location.reload()`를 부르면,
 * 랜딩 정책이 재방문자에게도 막을 다시 세우기 때문에 쓰던 사람이 360° 랜딩으로 튕겨 나간다.
 *
 * 해결: 이미 랜딩을 지나 지구본에 들어온 상태(`isLandingCurtainLifted()` 또는 `?enter=1`)에서
 * 일어난 자동 리로드는 `sessionStorage`의 단회성 표식(`cv-auto-reload-enter`)을 세우고 리로드한다.
 * 새 페이지는 그 표식을 한 번만 소비해 랜딩을 건너뛰고 곧바로 지구본을 연다.
 *
 * 지키는 것
 *  - 사용자가 랜딩 화면에 머물러 있을 때(아직 막을 걷지 않음)는 표식을 세우지 않는다 — 기존 정책대로 랜딩을 보여 준다.
 *  - `?landing=1`(강제로 다시 보기)·`?landing=0`(점검용 끄기)은 건드리지 않는다.
 *  - `← 나가기`·「새로고침」 버튼처럼 사용자가 직접 누른 리로드는 이 헬퍼를 쓰지 않는다 — 기존 정책 그대로.
 */

import { isLandingCurtainLifted } from "@/lib/landingCurtainEntry";
import { armAutoReloadEnter } from "@/lib/landingCurtainPolicy";
import { isDirectEntrySearch } from "@/lib/firstScreenLayout";

export type AutoReloadPreserveInput = {
  pathname: string;
  search: string;
  /** 이 페이지 로드에서 랜딩(히어로·막)을 이미 걷었는가 */
  lifted: boolean;
};

/**
 * 자동 리로드 직전에 «랜딩 건너뛰기» 표식을 세워야 하는가 — 순수 판단.
 * `/` 밖(독립 랜딩 `/landing`, 공유 경로 `/e/…` 등)은 애초에 이 정책이 막을 세우지 않거나 랜딩 자체이므로 제외한다.
 */
export function shouldPreserveGlobeOnAutoReload(input: AutoReloadPreserveInput): boolean {
  if (input.pathname !== "/") return false;
  try {
    const params = new URLSearchParams(input.search);
    const flag = params.get("landing");
    // 개발·점검용 끄기와 «다시 보기» 강제는 사용자가 정한 스위치 — 그대로 둔다.
    if (flag === "0" || flag === "1") return false;
  } catch {
    // 기형 쿼리 — 아래의 enter 판정과 lifted 로만 본다.
  }
  // `?enter=1` 로 이미 들어와 있는 사람은 새로고침해도 그 표식이 남아 있으니 같이 취급한다.
  if (isDirectEntrySearch(input.search)) return true;
  return input.lifted;
}

/**
 * 자동 리로드 — 랜딩을 지나 지구본에 들어온 세션이면 표식을 세우고, 아니면 그대로 새로고침한다.
 * ServiceWorkerBoot · MapGlobeView(컨텍스트 복구) · importWithChunkRetry 가 부른다.
 */
export function reloadPreservingGlobeSession(): void {
  if (typeof window === "undefined") return;
  try {
    const preserve = shouldPreserveGlobeOnAutoReload({
      pathname: window.location.pathname,
      search: window.location.search,
      lifted: isLandingCurtainLifted(),
    });
    if (preserve) armAutoReloadEnter();
  } catch {
    // 저장소가 막혀도 리로드는 그대로 한다.
  }
  window.location.reload();
}
