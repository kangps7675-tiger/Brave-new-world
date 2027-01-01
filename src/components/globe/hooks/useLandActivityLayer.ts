"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  LandActivityHtmlMarker,
  LandMarkerSummary,
} from "@/lib/land/landActivityMarkers";
import { buildLandActivityMarkers } from "@/lib/land/landActivityMarkers";
import { visibleInterval } from "@/lib/visibleInterval";
import type {
  LandActivityItem,
  LandActivityResponse,
  LandActivitySource,
  LandActivitySourceStatus,
  LandActivityTotals,
  LandContinentId,
  LandCountryGroupId,
} from "@/lib/land/landMilitaryActivity";

type Status = "idle" | "loading" | "ok" | "error";

const REFRESH_MS = 10 * 60_000;
/**
 * 5대양과 같은 방식 — 한 번 받아 두고 대륙·국가로 거른다.
 * `lang`을 서버에 같이 보낸다 — 서버가 그 언어로 제목을 번역해서 내려 주기 때문이다.
 */
function requestUrl(lang: "ko" | "en"): string {
  return `/api/land-activity?days=7&limit=400&lang=${lang}`;
}

/**
 * 육상 군사활동 — 6대주 × 국가별.
 *
 * 패널을 열거나 지구본 레이어를 켜기 전에는 부르지 않는다(첫 화면 요청을 늘리지 않게).
 * 받은 항목을 대륙·국가로 거르는 일은 화면에서 바로 한다.
 * 지구본 마커는 좌표가 확인된 항목만 만든다 — 나라만 확인된 소식은 목록에만 남는다.
 */
export function useLandActivityLayer(opts: {
  enabled: boolean;
  lang: "ko" | "en";
  continent: LandContinentId | "all";
  group: LandCountryGroupId | "all";
}) {
  const { enabled, lang, continent, group } = opts;
  const [payload, setPayload] = useState<LandActivityResponse | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [failedAt, setFailedAt] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** 마지막으로 받은 주소 — 언어가 바뀌면 같은 주소가 아니므로 다시 받는다 */
  const loadedUrlRef = useRef<string | null>(null);
  const url = requestUrl(lang);

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStatus((prev) => (prev === "ok" ? prev : "loading"));
    try {
      const response = await fetch(url, { signal: ctrl.signal, cache: "no-store" });
      if (!response.ok) throw new Error(`land-activity HTTP ${response.status}`);
      const json = (await response.json()) as LandActivityResponse;
      if (ctrl.signal.aborted) return;
      setPayload(json);
      setStatus("ok");
      setFailedAt(null);
    } catch (error) {
      if (ctrl.signal.aborted) return;
      setStatus("error");
      setFailedAt(error instanceof Error ? error.message : "land-activity fetch failed");
    }
  }, [url]);

  useEffect(() => {
    if (!enabled) {
      setStatus((prev) => (prev === "ok" ? prev : "idle"));
      return;
    }
    if (loadedUrlRef.current === url) return;
    loadedUrlRef.current = url;
    void load();
  }, [enabled, load, url]);

  /** 패널을 열어 둔 동안은 10분마다 새로 읽는다 */
  useEffect(() => {
    if (!enabled || !payload) return;
    return visibleInterval(() => {
      void load();
    }, REFRESH_MS);
  }, [enabled, load, payload]);

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const allItems: LandActivityItem[] = useMemo(() => payload?.items ?? [], [payload]);

  const items: LandActivityItem[] = useMemo(
    () =>
      allItems.filter((item) => {
        if (continent !== "all" && item.continent !== continent) return false;
        if (group !== "all" && item.group !== group) return false;
        return true;
      }),
    [allItems, continent, group],
  );

  const markerBuild = useMemo(
    () => buildLandActivityMarkers(items, lang),
    [items, lang],
  );

  const markers: LandActivityHtmlMarker[] = markerBuild.markers;
  const markerSummary: LandMarkerSummary = markerBuild.summary;
  const totals: LandActivityTotals | null = payload?.totals ?? null;
  const sources: Record<LandActivitySource, LandActivitySourceStatus> | null =
    payload?.sources ?? null;

  // 렌더마다 새 객체를 돌려주면 이 값을 받는 memo(하단 뉴스 시트)·useMemo가 매번 풀린다
  return useMemo(
    () => ({
      /** 거른 뒤 목록 */
      items,
      /** 거르기 전 — 선택한 항목을 필터가 가려도 찾을 수 있게 */
      allItems,
      totals,
      sources,
      honesty: payload?.honesty ?? null,
      fetchedAt: payload?.fetchedAt ?? null,
      markers,
      markerSummary,
      status,
      failedAt,
      refresh: load,
    }),
    [items, allItems, totals, sources, payload, markers, markerSummary, status, failedAt, load],
  );
}
