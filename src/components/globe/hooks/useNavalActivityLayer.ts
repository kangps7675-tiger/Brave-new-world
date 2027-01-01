"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { NavalActivityHtmlMarker } from "@/lib/maritime/navalActivityMarkers";
import { navalMarkersFromItems } from "@/lib/maritime/navalActivityMarkers";
import type {
  NavalActivityItem,
  NavalActivityResult,
  NavalCountryCode,
  NavalOceanId,
} from "@/lib/maritime/navalActivity";
import { filterNavalItems } from "@/lib/maritime/navalActivity";

type Payload = NavalActivityResult & {
  lang: "ko" | "en";
  filteredTotal: number;
  fetchedAt: string;
  note: string;
  /** 서버가 제목·요약을 그 언어로 옮긴 결과 — 화면은 쓰지 않는다 */
  titleLocalization?: { candidates: number; attempted: number; translated: number; deferred: number };
  quoteLocalization?: { candidates: number; attempted: number; translated: number; deferred: number };
};

type Status = "idle" | "loading" | "ok" | "error";

/**
 * 5대양 군사 해양활동 — 한 번 받아 두고 바다·국가로 걸러 쓴다.
 *
 * 필터는 서버까지 보내지 않는다. 항목이 수십 건이라 한 번 받아 두고
 * 화면에서 거르는 편이 칩을 누를 때마다 왕복하지 않아 빠르다.
 * 받은 시각(fetchedAt)과 자료 시각(dataAsOf)은 따로 들고 다닌다.
 */
export function useNavalActivityLayer(opts: {
  /** 패널을 열었거나 지도 레이어를 켰을 때만 받는다 */
  enabled: boolean;
  lang: "ko" | "en";
  ocean: NavalOceanId | "all";
  country: NavalCountryCode | "all";
}) {
  const { enabled, lang, ocean, country } = opts;
  const [payload, setPayload] = useState<Payload | null>(null);
  const [status, setStatus] = useState<Status>("idle");
  const [failedAt, setFailedAt] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  /** 마지막으로 받은 주소 — 언어가 바뀌면 다시 받는다(서버가 그 언어로 제목을 번역해 내려 준다) */
  const loadedUrlRef = useRef<string | null>(null);
  const url = `/api/naval-activity?lang=${lang}&limit=400`;

  const load = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setStatus((prev) => (prev === "ok" ? prev : "loading"));
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        cache: "default",
      });
      if (!res.ok) throw new Error(`naval-activity HTTP ${res.status}`);
      const json = (await res.json()) as Payload;
      if (ctrl.signal.aborted) return;
      setPayload(json);
      setStatus("ok");
      setFailedAt(null);
    } catch (error) {
      if (ctrl.signal.aborted) return;
      setStatus("error");
      setFailedAt(error instanceof Error ? error.message : "naval-activity fetch failed");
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

  useEffect(
    () => () => {
      abortRef.current?.abort();
    },
    [],
  );

  const items: NavalActivityItem[] = useMemo(
    () => filterNavalItems(payload?.items ?? [], { ocean, country }),
    [country, ocean, payload],
  );

  const markers: NavalActivityHtmlMarker[] = useMemo(
    () => navalMarkersFromItems(items, lang),
    [items, lang],
  );

  // 렌더마다 새 객체를 돌려주면 이 값을 받는 memo(하단 뉴스 시트)·useMemo가 매번 풀린다
  return useMemo(
    () => ({
      items,
      markers,
      counts: payload?.counts ?? null,
      warningScan: payload?.warningScan ?? null,
      sources: payload?.sources ?? null,
      dataAsOf: payload?.dataAsOf ?? null,
      fetchedAt: payload?.fetchedAt ?? null,
      note: payload?.note ?? null,
      status,
      failedAt,
      refresh: load,
    }),
    [items, markers, payload, status, failedAt, load],
  );
}
