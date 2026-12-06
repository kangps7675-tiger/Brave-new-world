"use client";

import { useEffect, useRef } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import { clearEventQueryFromUrl, parseEventIdFromSearch } from "@/lib/eventDeeplink";

/**
 * 지구본이 준비된 뒤부터 세는 시한. 데이터(속보·뉴스·내 케이스)는 단계별로 오므로
 * 첫 렌더에 한 번 찾아보고 마는 대신, 목록이 바뀔 때마다 다시 찾되 영원히 기다리지는 않는다.
 * 오래 기다리는 값이 싸다 — 못 찾으면 그냥 평범한 지구본이되고(화면을 막지 않는다),
 * 너무 짧으면 느린 회선에서 공유 링크가 조용히 실패한다.
 */
const EVENT_RESOLVE_BUDGET_MS = 20_000;

type UseEventDeeplinkOptions = {
  /** 지구본이 준비됐는가. 폰은 3D 지구본을 마운트하지 않으므로 호출 쪽에서 true로 넘긴다 */
  ready: boolean;
  /** 첫 데이터가 아직인가 — 그동안은 기다린다 */
  loading: boolean;
  /** 첫 데이터가 실패했는가 — 기다리지 않고 포기한다 */
  failed: boolean;
  /** 링크 id(`abc` 또는 `case:abc`) → 그 사건. 목록이 바뀔 때마다 다시 부른다 */
  resolve: (eventId: string) => StackItem | null;
  /** 그 사건의 양피지 사건 파일을 연다 (목록에 없던 건이면 목록에 끼워 넣는 일까지 호출 쪽이 맡는다) */
  open: (item: StackItem) => void;
};

/**
 * `?event={id}` — 사건 공유 링크의 착지 배선.
 *
 * ① 주소에서 id를 한 번 읽어 두고, ② 지구본이 준비되고 데이터가 온 뒤 그 사건을 찾으면
 * 양피지 사건 파일을 열고 주소에서 `event`를 지운다. ③ 시한 안에 못 찾으면 조용히 지운다.
 *
 * 사용자가 그 사이 다른 사건을 열어도 덮어쓰지 않는다 — 한 번만 열고 끝이다
 * (pending을 적용 즉시 비우므로 목록이 갱신돼도 다시 열리지 않는다).
 */
export function useEventDeeplink({
  ready,
  loading,
  failed,
  resolve,
  open,
}: UseEventDeeplinkOptions): void {
  const pendingRef = useRef<string | null>(
    typeof window !== "undefined" ? parseEventIdFromSearch(window.location.search) : null,
  );
  const resolveRef = useRef(resolve);
  resolveRef.current = resolve;
  const openRef = useRef(open);
  openRef.current = open;

  // 포기 시한 — 지구본이 준비된 뒤부터 센다(부팅이 느린 기기에서 기다림을 미리 써 버리지 않게)
  useEffect(() => {
    if (!ready || pendingRef.current == null) return;
    const id = pendingRef.current;
    const timer = window.setTimeout(() => {
      if (pendingRef.current !== id) return;
      pendingRef.current = null;
      clearEventQueryFromUrl();
    }, EVENT_RESOLVE_BUDGET_MS);
    return () => window.clearTimeout(timer);
  }, [ready]);

  useEffect(() => {
    const id = pendingRef.current;
    if (id == null || !ready) return;

    if (failed) {
      pendingRef.current = null;
      clearEventQueryFromUrl();
      return;
    }
    if (loading) return;

    const item = resolveRef.current(id);
    if (!item) return;

    pendingRef.current = null;
    clearEventQueryFromUrl();
    openRef.current(item);
  }, [ready, loading, failed, resolve]);
}
