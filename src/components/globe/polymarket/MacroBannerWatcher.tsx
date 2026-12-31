"use client";

import { useEffect, useRef } from "react";
import { pushFlashAlert } from "@/lib/flashAlert";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  rememberMacroPrices,
  selectMacroBannerCandidates,
} from "@/lib/macroAlert";
import {
  checkMacroResults,
  imminentShownKey,
  resultShownKey,
  type ResultFetcher,
} from "@/lib/macroResultAlert";
import type { ReleaseResultResponse } from "@/lib/macro/releaseResult";
import type { MacroMarketEvent } from "@/lib/polymarket/macroMarkets";
import { fetchClientJson } from "@/lib/clientJsonCache";
import { visibleInterval } from "@/lib/visibleInterval";

/**
 * 매크로 일정 위쪽 배너를 띄우는 감시자.
 *
 * 1분마다 `/api/polymarket/macro`를 받아 다가오는 일정과 시장을 맞춰 보고, 다음 둘 중
 * 하나일 때만 위쪽 가운데 배너를 세운다.
 *  - D-0(오늘)·D-1(내일)로 다가온 일정
 *  - 그 일정에 붙은 Polymarket 시장의 대표 결과가 직전 값에서 5%p 넘게 움직였을 때
 *
 * D-2 이상 남은 일정은 여기서 배너를 띄우지 않는다(수신함의 카운트다운 그래프가 맡는다).
 * 배너를 누르면 `MacroReportHost`가 같은 양피지 리포트를 연다.
 *
 * 발표가 나온 뒤에는 «오늘 발표» 대신 실제 결과 배너를 띄운다(`macroResultAlert.ts`). FOMC·CPI·고용·
 * PCE·BOJ는 공식 원문에서 읽고, 나온 결과는 한 번만 띄운다. 이미 띄운 결과는 localStorage에 적어 두어
 * 새로고침해도 다시 띄우지 않는다.
 */

const REFRESH_MS = 60_000;
const RESULT_SHOWN_STORAGE_KEY = "cv-macro-result-shown";
const RESULT_SHOWN_KEEP = 40;

/** 이미 결과를 띄운 일정 id — 저장소가 막혀 있으면 빈 목록 */
function loadShownResultIds(): string[] {
  try {
    const raw = window.localStorage.getItem(RESULT_SHOWN_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function saveShownResultId(id: string): void {
  try {
    const ids = [...loadShownResultIds().filter((x) => x !== id), id].slice(-RESULT_SHOWN_KEEP);
    window.localStorage.setItem(RESULT_SHOWN_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // 저장이 안 되면 이번 탭에서만 한 번 띄운다
  }
}

/** 저장된 결과 id를 `shown` 키로 풀어 넣는다 — 결과를 띄운 일정은 «오늘 발표»도 다시 띄우지 않는다 */
function seedShown(shown: Set<string>): void {
  for (const id of loadShownResultIds()) {
    shown.add(resultShownKey(id));
    shown.add(imminentShownKey(id));
  }
}

const fetchReleaseResult: ResultFetcher = async (eventId) => {
  const res = await fetch(`/api/macro-release?id=${encodeURIComponent(eventId)}`);
  if (!res.ok) return null;
  return (await res.json()) as ReleaseResultResponse;
};

type MacroFeedPayload = { events?: MacroMarketEvent[] };

/**
 * 급변 배너의 미니 그래프 — 직전에 받아 둔 확률과 지금 확률, 실제 두 점만 잇는다.
 * 임박(D-0·D-1) 배너는 움직임이 없으니 그래프를 그리지 않는다.
 */
function macroCandidateSparkline(candidate: {
  trigger: string;
  market: { probability: number; change: number | null } | null;
}): number[] | null {
  if (candidate.trigger !== "spike" || !candidate.market) return null;
  const change = candidate.market.change;
  if (typeof change !== "number" || !Number.isFinite(change)) return null;
  const current = candidate.market.probability;
  const previous = current - change;
  if (![previous, current].every((p) => Number.isFinite(p) && p >= 0 && p <= 1)) return null;
  return [previous, current];
}

/**
 * 한 번 훑어서 배너를 세운다. React 없이 부를 수 있게 따로 내보낸다 — 단위 테스트가 쓴다.
 * 실제로 배너가 선 후보 수를 돌려준다.
 */
export function checkMacroBanners({
  now,
  lang,
  markets,
  previousPrices,
  shown,
  push = pushFlashAlert,
}: {
  now?: Date;
  lang: LabelLanguage;
  markets: readonly MacroMarketEvent[];
  previousPrices: Map<string, number>;
  shown: Set<string>;
  push?: typeof pushFlashAlert;
}): number {
  const at = now ?? new Date();
  const candidates = selectMacroBannerCandidates({ now: at, lang, markets, previousPrices, shown });
  let pushed = 0;
  // 한 번에 배너 하나 — 같은 순간에 둘 이상이 걸려도 배너를 연달아 덮어쓰지 않는다.
  // 남은 후보는 shown에 없으니 다음 차례에 선다.
  for (const candidate of candidates) {
    const sparkline = macroCandidateSparkline(candidate);
    const alert = push(
      {
        kind: "breaking",
        title: candidate.title,
        source: null,
        category: null,
        market: candidate.market,
        macro: { trigger: candidate.trigger, row: candidate.row },
        ...(sparkline ? { sparkline } : {}),
        lat: null,
        lng: null,
      },
      at.getTime(),
    );
    if (!alert) continue;
    shown.add(candidate.key);
    pushed += 1;
    break;
  }
  rememberMacroPrices(previousPrices, markets, at);
  return pushed;
}

export function MacroBannerWatcher({
  lang,
  enabled = true,
  macroMarkets,
}: {
  lang: LabelLanguage;
  /** 랜딩 막이 떠 있는 동안에는 false — 막 뒤에서 배너를 쌓지 않는다 */
  enabled?: boolean;
  /** 테스트가 시장 목록을 직접 넣을 때. 없으면 /api/polymarket/macro에서 받는다 */
  macroMarkets?: readonly MacroMarketEvent[] | null;
}) {
  const previousRef = useRef(new Map<string, number>());
  const shownRef = useRef(new Set<string>());
  const langRef = useRef(lang);
  langRef.current = lang;
  const controlled = macroMarkets !== undefined;

  useEffect(() => {
    if (!enabled) return undefined;
    if (controlled) {
      checkMacroBanners({
        lang: langRef.current,
        markets: macroMarkets ?? [],
        previousPrices: previousRef.current,
        shown: shownRef.current,
      });
      return undefined;
    }
    let alive = true;
    seedShown(shownRef.current);
    const pull = async () => {
      try {
        const json = await fetchClientJson<MacroFeedPayload>("/api/polymarket/macro", { ttlMs: 30_000 });
        if (!alive || !json || !Array.isArray(json.events)) return;
        // 결과가 먼저다 — 나온 일정은 «오늘 발표» 배너를 막고, 결과 배너가 그 자리에 선다
        const before = new Set(shownRef.current);
        await checkMacroResults({
          lang: langRef.current,
          markets: json.events,
          shown: shownRef.current,
          fetchResult: fetchReleaseResult,
        });
        for (const key of shownRef.current) {
          if (key.startsWith("result:") && !before.has(key)) saveShownResultId(key.slice("result:".length));
        }
        if (!alive) return;
        checkMacroBanners({
          lang: langRef.current,
          markets: json.events,
          previousPrices: previousRef.current,
          shown: shownRef.current,
        });
      } catch {
        // 못 받으면 이번 차례는 거른다 — 받은 적 없는 움직임을 지어내지 않는다
      }
    };
    void pull();
    // 배경 탭에서는 멈추고, 돌아오면 한 번 바로 갱신한 뒤 재개한다
    const stop = visibleInterval(() => void pull(), REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [enabled, controlled, macroMarkets]);

  return null;
}
