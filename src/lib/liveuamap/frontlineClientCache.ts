/**
 * `/api/deepstate/frontlines?region=…&liveuaOnly=1` 브라우저 호출 공유 캐시.
 *
 * 지도 통제면(GlobeDashboard)과 교차확인 원문 패널(witnessFeeds `loadFrontMap`)이
 * 입장 무렵 같은 5개 지역을 각각 한 벌씩 불러 10번이 나갔다(지역별 2회 중복).
 * 진행 중 요청 합치기 + 30초 캐시로 상류 호출은 한 벌(5회)만 낸다.
 * 실패(null)는 캐시하지 않고 다음 호출에서 다시 시도한다.
 */

export type FrontlineRegionBody = {
  source?: string;
  occupied?: {
    type?: string;
    features?: unknown[];
  };
};

const FRONTLINE_REGION_TTL_MS = 30_000;

type RegionEntry = {
  at: number;
  promise: Promise<FrontlineRegionBody | null>;
};

const regionCache = new Map<string, RegionEntry>();

export function fetchLiveuamapRegionOccupied(region: string): Promise<FrontlineRegionBody | null> {
  const now = Date.now();
  const hit = regionCache.get(region);
  if (hit && now - hit.at < FRONTLINE_REGION_TTL_MS) return hit.promise;

  const entry: RegionEntry = { at: now, promise: Promise.resolve(null) };
  const promise = (async (): Promise<FrontlineRegionBody | null> => {
    try {
      const res = await fetch(`/api/deepstate/frontlines?region=${region}&liveuaOnly=1`, {
        cache: "no-store",
      });
      if (!res.ok) return null;
      return (await res.json()) as FrontlineRegionBody;
    } catch {
      return null;
    }
  })();
  entry.promise = promise;
  regionCache.set(region, entry);
  // 실패는 오래 들고 있지 않는다 — 다음 호출이 다시 시도한다(진행 중 합치기는 유지)
  void promise.then((body) => {
    if (!body && regionCache.get(region) === entry) regionCache.delete(region);
  });
  return promise;
}

/** 테스트용 */
export function __resetFrontlineRegionCacheForTests(): void {
  regionCache.clear();
}
