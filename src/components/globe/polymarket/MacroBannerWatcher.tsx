"use client";

import { useEffect, useRef } from "react";
import { pushFlashAlert } from "@/lib/flashAlert";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  rememberMacroPrices,
  selectMacroBannerCandidates,
} from "@/lib/macroAlert";
import type { MacroMarketEvent } from "@/lib/polymarket/macroMarkets";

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
 */

const REFRESH_MS = 60_000;

type MacroFeedPayload = { events?: MacroMarketEvent[] };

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
    const alert = push(
      {
        kind: "breaking",
        title: candidate.title,
        source: null,
        category: null,
        market: candidate.market,
        macro: { trigger: candidate.trigger, row: candidate.row },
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
    const pull = async () => {
      try {
        const res = await fetch("/api/polymarket/macro");
        const json = (await res.json()) as MacroFeedPayload;
        if (!alive || !Array.isArray(json.events)) return;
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
    const timer = window.setInterval(() => void pull(), REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [enabled, controlled, macroMarkets]);

  return null;
}
