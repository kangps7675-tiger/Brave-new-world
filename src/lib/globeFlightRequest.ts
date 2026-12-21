/**
 * 소개 막(LandingCurtain)에서 고른 좌표를 그 아래 지구본에 건네는 우편함 한 칸.
 *
 * ── 왜 모듈 하나가 필요한가 ───────────────────────────────────────
 * 막은 `GlobeBootLoader`가 그리고, 카메라를 쥔 것은 그 옆의 `GlobeDashboard`다.
 * 둘은 형제라 막이 지구본의 `flyTo`를 직접 부를 수 없다. 그래서 "이 자리로 가 달라"는
 * 요청만 여기 남기고, 지구본이 준비되는 대로 가져간다.
 *
 * ── 순서 ──────────────────────────────────────────────────────────
 * 1. 막에서 사건 카드·길목 점을 누르면 `requestGlobeFlight()`가 요청을 남기고 구독자에게 알린다.
 * 2. 지구본이 아직 부팅 중이면 `useGlobeFlightRequest`가 들고 기다렸다가 준비되는 순간 쓴다.
 * 3. 이미 떠 있으면 바로 `flyTo`.
 *
 * 요청은 한 번 쓰면 사라진다(`takePendingGlobeFlight`). 같은 자리로 두 번 날아가지 않게.
 * 값을 localStorage에 남기지 않는다 — 새로고침 뒤에 엉뚱한 자리로 날아가면 안 된다.
 */

export type GlobeFlightTarget = {
  lat: number;
  lng: number;
  altitude: number;
  /** 착지 지점에 적색 작전 파동을 함께 울린다(A4 군사 하드 급보 「작전지역 이동 + 시뻘건 파동」) */
  pulse?: boolean;
};

let pending: GlobeFlightTarget | null = null;
const listeners = new Set<(target: GlobeFlightTarget) => void>();

/** 이 자리로 가 달라 — 지구본이 아직 없으면 준비될 때까지 들고 있는다 */
export function requestGlobeFlight(target: {
  lat: number;
  lng: number;
  altitude?: number;
  pulse?: boolean;
}): GlobeFlightTarget | null {
  if (!Number.isFinite(target.lat) || !Number.isFinite(target.lng)) return null;
  if (Math.abs(target.lat) > 85 || Math.abs(target.lng) > 180) return null;
  const altitude =
    target.altitude != null && Number.isFinite(target.altitude)
      ? Math.min(4, Math.max(0.05, target.altitude))
      : 0.6;
  const next: GlobeFlightTarget = {
    lat: target.lat,
    lng: target.lng,
    altitude,
    ...(target.pulse ? { pulse: true } : {}),
  };
  pending = next;
  // 구독 중에 새 요청이 들어와도 한 바퀴는 그대로 돈다
  for (const listener of [...listeners]) listener(next);
  return next;
}

/** 남아 있는 요청을 꺼내 간다 — 꺼내면 사라진다 */
export function takePendingGlobeFlight(): GlobeFlightTarget | null {
  const target = pending;
  pending = null;
  return target;
}

/** 지구본이 준비된 뒤 들어오는 요청을 받는다 */
export function subscribeGlobeFlight(listener: (target: GlobeFlightTarget) => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 테스트 전용 — 모듈 상태를 비운다 */
export function resetGlobeFlightRequest() {
  pending = null;
  listeners.clear();
}

/** 남은 요청이 있는가 (테스트·디버깅) */
export function hasPendingGlobeFlight(): boolean {
  return pending != null;
}
