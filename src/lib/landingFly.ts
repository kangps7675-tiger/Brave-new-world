/**
 * 랜딩에서 지구본의 한 점으로 건너뛰는 주소 한 벌.
 *
 * ── 왜 필요한가 ────────────────────────────────────────────────────
 * 랜딩의 사건 카드·길목 점은 "이 사건이 어디서 났는지"를 보여 주는 자리인데,
 * 눌러도 `/?enter=1`로만 가서 카메라가 기본 자리에 섰다. 눌렀으면 그 자리로 가야 한다.
 *
 * ── 왜 `scene=1`인가 ───────────────────────────────────────────────
 * 지구본은 이미 장면 딥링크를 읽는다(`@/lib/sceneLink`의 `parseSceneFromSearch`,
 * `@/components/globe/hooks/useSceneDeeplink`). 좌표를 새로 해석하는 코드를 하나 더 만들면
 * 같은 일을 두 곳에서 하게 되므로, 그 형식을 그대로 쓴다.
 *
 * - `scene=1`  : 모드·카메라를 URL에서 적용하라는 표식 (없으면 lat/lng를 아무도 읽지 않는다)
 * - `enter=1`  : 소개 막을 세우지 말라는 표식 (`@/lib/landingCurtainPolicy`)
 * - `mode`     : 속보·사건은 지정학 화면이 맞다. 길목은 `chokepointSceneHref`가 따로 만든다
 *
 * 좌표가 없는 사건(제목에서 지명을 못 찾은 RSS 속보)에는 이 주소를 만들지 않는다.
 * 엉뚱한 자리로 날아가는 것보다 지구본 첫 화면이 낫다.
 */

export type LandingFlyTarget = {
  lat: number;
  lng: number;
  /** 지구본 고도(0.05~4). 없으면 `LANDING_FLY_ALTITUDE` */
  altitude?: number;
  /** 화면 읽기 도구·버튼 이름에 쓸 지명·사건 이름 */
  label?: string;
};

/**
 * 카드·점을 눌렀을 때 착지하는 기본 고도.
 * 0.6은 해안선과 항로가 같이 보이는 정도다. 0.5(수신함 카드)보다 살짝 물러서서
 * 한 점만 꽂히지 않고 주변 상황이 함께 읽히게 한다.
 */
export const LANDING_FLY_ALTITUDE = 0.6;

/** 지구본이 받아 주는 범위 안의 좌표인가 */
export function isLandingFlyTarget(value: unknown): value is LandingFlyTarget {
  if (!value || typeof value !== "object") return false;
  const t = value as LandingFlyTarget;
  return (
    Number.isFinite(t.lat) &&
    Number.isFinite(t.lng) &&
    Math.abs(t.lat) <= 85 &&
    Math.abs(t.lng) <= 180
  );
}

function altitudeOf(target: LandingFlyTarget): number {
  const alt = target.altitude;
  if (alt == null || !Number.isFinite(alt)) return LANDING_FLY_ALTITUDE;
  return Math.min(4, Math.max(0.05, alt));
}

/**
 * `/?scene=1&enter=1&mode=conflict&lat=26.5800&lng=56.2500&alt=0.600`
 * `sceneLink.parseSceneFromSearch`가 그대로 읽는 형식이다.
 */
export function landingFlyHref(target: LandingFlyTarget): string {
  const params = new URLSearchParams({
    scene: "1",
    enter: "1",
    mode: "conflict",
    lat: target.lat.toFixed(4),
    lng: target.lng.toFixed(4),
    alt: altitudeOf(target).toFixed(3),
  });
  return `/?${params.toString()}`;
}
