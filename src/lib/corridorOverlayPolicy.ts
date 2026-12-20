import type { TransportPath } from "@/data/geoTypes";

/**
 * 지구본 위 선형 오버레이를 제거한 전략 회랑 계열 경로 종류.
 *
 * 사용자는 지구본을 가로지르는 점선 회랑(INSTC·축 관계망·제재 회피 회랑 등)을
 * "빼고 텍스트로" 보겠다고 했다. 데이터는 그대로 두고 지도에 그리는 경로에서만
 * 뺀다 — 회랑 정보는 `CorridorTextPanel`이 텍스트 목록으로 보여 준다.
 *
 * 교전 전선, 미사일 사거리·궤적, 도련선, 전략시설 배선(crink-infra)처럼
 * 전술 목적의 레이어는 이 목록에 넣지 않는다.
 */
export const CORRIDOR_OVERLAY_PATH_KINDS: ReadonlySet<TransportPath["kind"]> = new Set([
  "strategic-corridor",
  "axis-link",
  "bri-trade",
  "us-dfc-supply",
]);

export function isCorridorOverlayKind(
  kind: string | null | undefined,
): boolean {
  return Boolean(kind && CORRIDOR_OVERLAY_PATH_KINDS.has(kind as TransportPath["kind"]));
}

export function isCorridorOverlayPath(
  path: Pick<TransportPath, "kind"> | null | undefined,
): boolean {
  return isCorridorOverlayKind(path?.kind);
}

/** 지도 경로 목록에서 전략 회랑 계열만 걷어 낸다. 나머지 경로 순서·원소는 그대로 둔다. */
export function stripCorridorOverlayPaths<T extends Pick<TransportPath, "kind">>(
  paths: readonly T[],
): T[] {
  return paths.filter((path) => !isCorridorOverlayPath(path));
}
