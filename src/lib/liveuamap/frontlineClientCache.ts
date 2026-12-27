/**
 * `/api/deepstate/frontlines?region=…&liveuaOnly=1` 브라우저 호출 공유 캐시.
 *
 * 지도 통제면(GlobeDashboard)과 교차확인 원문 패널(witnessFeeds `loadFrontMap`)이
 * 입장 무렵 같은 5개 지역을 각각 한 벌씩 불러 10번이 나갔다(지역별 2회 중복).
 * 진행 중 요청 합치기 + 30초 캐시로 상류 호출은 한 벌(5회)만 낸다.
 * 실패(null)는 캐시하지 않고 다음 호출에서 다시 시도한다.
 * 구현은 다른 클라이언트 훅과 같은 주소 공유 캐시(`clientJsonCache`)를 쓴다.
 */

import { __resetClientJsonCacheForTests, fetchClientJson } from "@/lib/clientJsonCache";

export type FrontlineRegionBody = {
  source?: string;
  occupied?: {
    type?: string;
    features?: unknown[];
  };
};

const FRONTLINE_REGION_TTL_MS = 30_000;

export function fetchLiveuamapRegionOccupied(region: string): Promise<FrontlineRegionBody | null> {
  return fetchClientJson<FrontlineRegionBody>(
    `/api/deepstate/frontlines?region=${region}&liveuaOnly=1`,
    { ttlMs: FRONTLINE_REGION_TTL_MS },
  );
}

/** 테스트용 */
export function __resetFrontlineRegionCacheForTests(): void {
  __resetClientJsonCacheForTests();
}
