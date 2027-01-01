"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { GlobeModeId } from "@/lib/globeModes";
import { isMobileAudioBlocked } from "@/lib/mobileAudioBlock";
import {
  INITIAL_LIVE_TV_SWITCH_STATE,
  OFFICIAL_LIVE_AUTO_CHANNELS,
  TRADER_LIVE_BATCH_OFFICIAL,
  TRADER_LIVE_TV_PREF_KEY,
  liveTvChannelById,
  liveTvSwitchReducer,
  parseTraderLiveTvPref,
  shouldAutoStartOnTraderEntry,
  type LiveTvSwitchState,
  type OfficialLiveEventChannel,
  type TraderLiveTvPref,
} from "@/lib/traderLiveTv";
import { shouldAutoExpandBroadcast, type LiveOfficialBroadcast } from "@/lib/broadcastAutoExpand";
import { OFFICIAL_LIVE_BRIEFINGS } from "@/lib/officialLiveBriefings";
import { visibleInterval } from "@/lib/visibleInterval";

/** 중앙은행 공식 라이브 확인 주기 — 서버·CDN이 300초 캐시하므로 요청은 사실상 5분에 한 번 */
export const OFFICIAL_LIVE_POLL_MS = 5 * 60_000;

/**
 * 3키 LIVE 방송의 단일 상태 — 2026-12-27 필성 지시로 `TraderSituationBoard` 밖으로 끌어올렸다.
 *
 *  - 모드 1·2·3이 바뀌어도 방송이 끊기지 않게 `GlobeDashboard`가 이 훅 하나만 들고,
 *    플레이어 iframe은 영구 호스트(`TraderLiveTvHost`) 안에서 한 번만 마운트된다.
 *  - 2026-12-27 최신 지시 「3키에 이거 추가하자 / 기본 방송 꺼짐」: ***3키(트레이더 월)에 들어가도
 *    자동으로 소리를 켜지 않는다.*** 사용자가 직접 「방송 🔊」를 누를 때만 켜지고, 한 번 켜 두면
 *    모드 1·2·3 전환·스크롤에도 끊김 없이 계속 재생된다(영구 호스트). 모바일은 절대 소리를 내지 않는다.
 *  - 2026-12-27 지시 「로딩중엔 방송 안들리게」: 앱 초기 로딩(부트 오버레이·첫 데이터·지구본 준비)
 *    중(loading=true)에는 자동 시작 판정을 막아 둔다(자동 시작 스위치가 다시 켜져도 로딩 중·로딩 직후
 *    이미 소리가 나는 일이 없도록). 사용자가 직접 「방송 🔊」를 누른 경우(toggle)는 즉시 재생한다.
 *  - 사용자가 🔇 토글·×·끄기를 누르면 즉시 `off` + "off" 기억 → iframe 언마운트.
 *  - 방송 🔊를 다시 누르면 "on" 기억 + 직전 채널(없으면 기본 Bloomberg)로 재개.
 */

function readStoredPref(): TraderLiveTvPref | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return parseTraderLiveTvPref(window.localStorage.getItem(TRADER_LIVE_TV_PREF_KEY));
  } catch {
    return null;
  }
}

function writeStoredPref(pref: TraderLiveTvPref): void {
  try {
    if (typeof window === "undefined" || !window.localStorage) return;
    window.localStorage.setItem(TRADER_LIVE_TV_PREF_KEY, pref);
  } catch {
    /* 저장소를 못 쓰는 환경 — 이번 세션 상태로만 산다 */
  }
}

export type TraderLiveTvController = {
  /** 머리 스위치(`TraderLiveTvSwitch`)와 호스트가 함께 쓰는 상태 */
  state: LiveTvSwitchState;
  /** 모바일 소리 차단(compact 포함) — 호스트·스위치는 true면 아무것도 그리지 않는다 */
  blocked: boolean;
  /** 방송 토글: 끄면 "off" 기억, 켜면 "on" 기억 */
  toggle: () => void;
  /** 채널 고르기 — 켜진 상태로 바뀌고 "on" 기억 */
  select: (channelId: string) => void;
  /** 미니 플레이어 ×·끄기 — 즉시 중지 + 언마운트 + "off" 기억 */
  off: () => void;
  /** 미니 플레이어 확대(최대 480×270) 상태 — 공식 생중계 일정 시간 창에만 자동으로 켜진다 */
  expanded: boolean;
  /** 수동 확대/축소 — 같은 공식 일정 중에 축소하면 그 일정 동안 다시 자동 확대하지 않는다 */
  toggleExpanded: () => void;
  /** 지금 실제 LIVE로 확인된 중앙은행 공식 채널만 — 아니면 빈 배열(스위처에 아무것도 안 그린다) */
  liveOfficialChannels: readonly OfficialLiveEventChannel[];
};

export function useTraderLiveTv({
  mode,
  compact,
  hidden = false,
  loading = false,
}: {
  mode: GlobeModeId;
  compact: boolean;
  hidden?: boolean;
  /** 초기 앱 로딩 중(부트 오버레이·첫 데이터·지구본 준비 전) — 자동 시작만 막는다. 수동 토글은 즉시 재생 */
  loading?: boolean;
}): TraderLiveTvController {
  const [state, dispatch] = useReducer(liveTvSwitchReducer, INITIAL_LIVE_TV_SWITCH_STATE);
  const [mobileBlocked, setMobileBlocked] = useState(false);
  /** 하이드레이션 뒤 기기 확인이 끝났는가 — 끝나기 전엔 중앙은행 라이브 조회도 하지 않는다 */
  const [deviceReady, setDeviceReady] = useState(false);
  const prefRef = useRef<TraderLiveTvPref | null>(null);
  const readyRef = useRef(false);
  const prevRef = useRef<{
    mode: GlobeModeId;
    hidden: boolean;
    /** 초기 로딩 보류 — false 로 풀린 순간을 3키 엔트리로 다시 판정한다 */
    loading: boolean;
  } | null>(null);
  /** 미니 플레이어 확대 상태 — 수동 토글 + 공식 생중계 일정 자동 확대 */
  const [expanded, setExpanded] = useState(false);
  /** 확대 됐던 상태 중 사용자가 「축소」를 누른 공식 일정 id — 그 일정이 끝날 때까지 다시 자동 확대하지 않는다 */
  const suppressedEventRef = useRef<string | null>(null);
  const activeEventRef = useRef<string | null>(null);
  /** 지금 실제 LIVE로 확인된 공식 채널만 — 아니면 빈 배열(UI 100% 숨김). 중앙은행 5 + 정부기관 16 */
  const liveOfficialChannels = useOfficialLiveChannels(deviceReady && !compact && !mobileBlocked && !hidden);
  const liveBroadcasts = useMemo<readonly LiveOfficialBroadcast[]>(
    () =>
      liveOfficialChannels.map((channel) => ({
        id: `official-live-stream:${channel.id}`,
        sourceType: channel.sourceType,
        category: "official_live_stream",
        importance: "tier1" as const,
        titleKo: `${channel.nameKo} 공식 라이브`,
        titleEn: `${channel.nameEn} official live`,
      })),
    [liveOfficialChannels],
  );

  const blocked = compact || mobileBlocked;

  /** 하이드레이션 뒤 한 번: 끄기 기억을 읽고 이 기기가 모바일 소리 차단 기기인지 확인한다 */
  useEffect(() => {
    prefRef.current = readStoredPref();
    readyRef.current = true;
    setMobileBlocked(isMobileAudioBlocked());
    setDeviceReady(true);
  }, []);

  const setPref = useCallback((pref: TraderLiveTvPref) => {
    prefRef.current = pref;
    writeStoredPref(pref);
  }, []);

  /** 모바일에서는 절대 소리가 나지 않게 — 켜져 있으면 즉시 끈다(저장값은 건드리지 않는다) */
  useEffect(() => {
    if (blocked && state.on) dispatch({ type: "off" });
    if (!state.on || blocked) {
      setExpanded(false);
      suppressedEventRef.current = null;
      activeEventRef.current = null;
    }
  }, [blocked, state.on]);

  /**
   * 공식 생중계·발표 시간 창(검증된 officialLiveBriefings만) — 방송이 켜져 있을 때만 자동 확대.
   * 일반 속보/FLASH로는 절대 확대하지 않는다. 1분마다 창을 다시 본다.
   */
  useEffect(() => {
    if (!state.on || blocked || hidden) return undefined;
    const check = () => {
      const nowMs = Date.now();
      const active = shouldAutoExpandBroadcast({
        nowMs,
        broadcastOn: true,
        blocked: false,
        events: OFFICIAL_LIVE_BRIEFINGS,
        liveBroadcasts,
        suppressedEventId: null,
      });
      if (!active) {
        activeEventRef.current = null;
        suppressedEventRef.current = null;
        return;
      }
      activeEventRef.current = active.id;
      if (suppressedEventRef.current === active.id) return;
      setExpanded(true);
    };
    check();
    const timer = window.setInterval(check, 60_000);
    return () => window.clearInterval(timer);
  }, [state.on, blocked, hidden, liveBroadcasts]);

  const toggleExpanded = useCallback(() => {
    setExpanded((prev) => {
      const next = !prev;
      /* 축소를 누른 순간 진행 중인 공식 일정이 있으면, 그 일정 동안은 다시 자동으로 키우지 않는다 */
      if (!next && activeEventRef.current) suppressedEventRef.current = activeEventRef.current;
      return next;
    });
  }, []);

  /**
   * 3키(트레이더 월) 진입 자동 시작 판정 — 2026-12-27 최신 지시 「기본 방송 꺼짐」으로 지금은
   * `shouldAutoStartOnTraderEntry` 가 항상 false 라 이 이펙트가 방송을 켜는 일은 없다.
   * (사용자가 「방송 🔊」를 직접 누를 때만 toggle() 이 켜고, 그게 모드 전환에도 유지된다.)
   *
   * 2026-12-27 「로딩중엔 방송 안들리게」: hidden(랜딩 가림)·loading(앱 초기 로딩) 중에는 시작하지
   * 않는다. 이때는 prev만 갱신하고, loading이 false로 풀린 순간을 엔트리로 다시 판정한다.
   * 사용자가 직접 누른 toggle()은 이 이펙트를 거치지 않고 즉시 state.on으로 간다(로딩 중에도 허용).
   */
  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = { mode, hidden, loading };
    if (!readyRef.current) return;
    const blockedNow = compact || mobileBlocked || isMobileAudioBlocked();
    if (!shouldAutoStartOnTraderEntry(prev, { mode, pref: prefRef.current, blocked: blockedNow, hidden, loading })) return;
    if (!state.on) dispatch({ type: "toggle" });
  }, [mode, hidden, loading, blocked, compact, mobileBlocked, state.on]);

  const toggle = useCallback(() => {
    if (state.on) {
      setPref("off");
      dispatch({ type: "off" });
    } else {
      setPref("on");
      dispatch({ type: "toggle" });
    }
  }, [state.on, setPref]);

  const select = useCallback(
    (channelId: string) => {
      if (!liveTvChannelById(channelId)) return;
      setPref("on");
      dispatch({ type: "select", id: channelId });
    },
    [setPref],
  );

  const off = useCallback(() => {
    setPref("off");
    dispatch({ type: "off" });
  }, [setPref]);

  return { state, blocked, toggle, select, off, expanded, toggleExpanded, liveOfficialChannels };
}

/**
 * 공식 라이브 채널(중앙은행 5 + 정부기관 16) 확인 — 실제 `/live`가 LIVE로 확인된 채널만 돌려준다.
 * 5분마다 `/api/trader-live?batch=official-live` 한 번으로 묶어 물어본다(서버·CDN 300초 캐시).
 * 실패·미완료 채널은 상태가 offline·unknown이라 자연스럽게 빠진다(숨김 유지).
 */
function useOfficialLiveChannels(enabled: boolean): readonly OfficialLiveEventChannel[] {
  const [live, setLive] = useState<readonly OfficialLiveEventChannel[]>([]);

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    const controller = new AbortController();

    const check = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await fetch(`/api/trader-live?batch=${TRADER_LIVE_BATCH_OFFICIAL}`, {
          signal: controller.signal,
          headers: { accept: "application/json" },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { results?: unknown };
        if (cancelled || !Array.isArray(data.results)) return;
        const liveIds = new Set<string>();
        for (const row of data.results as Array<{ channel?: unknown; state?: unknown; videoId?: unknown }>) {
          if (!row || typeof row.channel !== "string") continue;
          if (row.state === "live" && typeof row.videoId === "string" && row.videoId.length > 0) {
            liveIds.add(row.channel);
          }
        }
        const found = OFFICIAL_LIVE_AUTO_CHANNELS.filter((channel) => liveIds.has(channel.id));
        if (!cancelled) setLive(found);
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") return;
        /* 실패는 조용히 숨김 유지 */
      }
    };

    void check();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 확인한 뒤 재개한다
    const stop = visibleInterval(() => void check(), OFFICIAL_LIVE_POLL_MS);
    return () => {
      cancelled = true;
      controller.abort();
      stop();
    };
  }, [enabled]);

  return live;
}
