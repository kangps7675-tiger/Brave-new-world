/**
 * Fly-to 비행 바람 — 언제 켜고 얼마나 크게. 순수 코드.
 *
 * 카드를 누르면 지도가 먼저 날아가 착지하고 창이 열린다(hooks/useFlyThenOpen). 그때 소리는
 * 두 번 울린다: 비행이 시작될 때 바람 한 번, 창이 열릴 때 종이 한 장. 여기서는 바람만 정한다.
 *
 * 왜 거리로 막나:
 *  - 바로 옆으로 200km 옮겨 가는 홉에 whoosh를 붙이면 지도가 미끄러진 게 아니라 뭔가 튄 것처럼 들린다.
 *  - 창이 즉시 열리는 경우(이미 그 자리, 모션 줄이기, 폰 목록)에는 비행 자체가 없으니 켜지 않는다.
 *    그 판단은 lib/flyThenOpen이 이미 하고, 여기에는 fly-then-open으로 온 요청만 들어온다.
 *  - 카드를 연달아 누르면 앞 시퀀스가 버려지고 새 비행이 시작된다. 그때마다 whoosh가 겹치면
 *    지도가 아니라 기계가 된 것처럼 들려서, 짧은 쿨다운으로 한 번만 들려준다.
 */

export const FLY_WIND = {
  /** 이보다 짧은 이동에는 바람을 켜지 않는다 */
  minDistanceKm: 260,
  /** 이 거리부터 최대 음량 */
  fullDistanceKm: 5_000,
  /** 가장 가까운 비행에서도 들릴 만큼은 올린다 */
  minVolumeScale: 0.62,
  maxVolumeScale: 1,
  /** 연달아 누를 때 whoosh가 겹치지 않게 — 클립(0.53s)보다 조금 길게 */
  cooldownMs: 800,
} as const;

export type FlyWindCue = {
  /** 매니페스트 flyto-wind 볼륨에 곱할 값 */
  volumeScale: number;
};

function clamp01(n: number): number {
  return Math.max(0, Math.min(1, n));
}

/** 비행 거리 → 바람 음량. 너무 가까우면 null(켜지 않는다) */
export function resolveFlyWindCue(distanceKm: number): FlyWindCue | null {
  if (!Number.isFinite(distanceKm) || distanceKm < FLY_WIND.minDistanceKm) return null;
  const span = clamp01(
    (distanceKm - FLY_WIND.minDistanceKm) /
      Math.max(1, FLY_WIND.fullDistanceKm - FLY_WIND.minDistanceKm),
  );
  const volumeScale = Number(
    (FLY_WIND.minVolumeScale + span * (FLY_WIND.maxVolumeScale - FLY_WIND.minVolumeScale)).toFixed(3),
  );
  return { volumeScale };
}

/**
 * 쿨다운 자리 — 통과하면 true. 모듈 수준 상태라서 연속 호출이 서로를 안다.
 * 화면에 붙기 전 판단이라 React 상태로 두지 않는다(리렌더와 무관하게 한 번만 울려야 한다).
 */
let lastFlyWindAtMs: number | null = null;

export function takeFlyWindSlot(nowMs: number): boolean {
  if (!Number.isFinite(nowMs)) return false;
  if (lastFlyWindAtMs != null && nowMs - lastFlyWindAtMs < FLY_WIND.cooldownMs) return false;
  lastFlyWindAtMs = nowMs;
  return true;
}

/** 테스트·세션 초기화용 */
export function resetFlyWindSlot(): void {
  lastFlyWindAtMs = null;
}
