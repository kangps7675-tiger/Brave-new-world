"use client";

import { useEffect, useState } from "react";
import { MacroCountdownChart, type MacroCountdownTone } from "@/components/globe/polymarket/MacroCountdownChart";
import { usePolymarketBatchLive } from "@/components/globe/polymarket/usePolymarketBatchLive";
import { upcomingAnnouncements } from "@/lib/announcementCalendar";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { openMacroReport } from "@/lib/macroReportStore";
import { buildMacroCountdownRows, type MacroMarketEvent } from "@/lib/polymarket/macroMarkets";
import { fetchClientJson } from "@/lib/clientJsonCache";

/**
 * 매크로 일정 카운트다운 칸 — 다가오는 발표 3개를 꺼내, Polymarket 매크로 시장을 붙이고
 * 대표 결과의 확률을 실시간 호가(CLOB)로 따라가게 한다.
 *
 * 일정은 `announcementCalendar`(공식 확인 날짜)에서 오고, 확률은 `/api/polymarket/macro`가
 * Polymarket gamma에서 받아 온다. 두 자료 중 하나가 비면 그 부분만 조용히 빠진다 —
 * 맞는 시장이 없으면 막대를 그리지 않고 일정만 타임라인에 선다.
 */

const REFRESH_MS = 60_000;

type MacroFeedPayload = {
  ok?: boolean;
  events?: MacroMarketEvent[];
};

export function MacroCountdownStrip({
  lang,
  now,
  macroMarkets,
  tone = "paper",
}: {
  lang: LabelLanguage;
  /** 기준 날짜(테스트가 고정할 때). 없으면 지금 시각 */
  now?: Date;
  /** paper — 종이 패널(기본). terminal — 흑요석 수신함 */
  tone?: MacroCountdownTone;
  /**
   * 시장 목록을 바깥에서 직접 넣을 때(테스트·스토리). 이 값을 주면 네트워크로 받지 않는다.
   * 아무것도 넘기지 않으면 `/api/polymarket/macro`에서 받는다.
   */
  macroMarkets?: readonly MacroMarketEvent[] | null;
}) {
  const controlled = macroMarkets !== undefined;
  const [fetched, setFetched] = useState<readonly MacroMarketEvent[]>([]);

  useEffect(() => {
    if (controlled) return undefined;
    let alive = true;
    const pull = async () => {
      try {
        const json = await fetchClientJson<MacroFeedPayload>("/api/polymarket/macro", { ttlMs: 30_000 });
        if (!alive || !json) return;
        if (Array.isArray(json.events)) setFetched(json.events);
      } catch {
        // 확률을 못 받아도 일정 타임라인은 그대로 선다 — 받은 적 없는 값을 채우지 않는다
      }
    };
    void pull();
    const timer = window.setInterval(() => void pull(), REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [controlled]);

  const markets = controlled ? (macroMarkets ?? []) : fetched;
  const upcoming = upcomingAnnouncements(now ?? new Date(), 3);
  const baseRows = buildMacroCountdownRows(upcoming, markets);

  // 대표 결과의 Yes 토큰만 구독한다 — 실시간 확률이 오면 정적 값 위에 덮는다
  const tokenIds: string[] = [];
  for (const row of baseRows) {
    if (row.match) tokenIds.push(row.match.outcome.tokenId);
  }
  const live = usePolymarketBatchLive(tokenIds, tokenIds.length > 0);
  const rows = baseRows.map((row) => {
    const tokenId = row.match?.outcome.tokenId;
    const price = tokenId ? live.prices.get(tokenId)?.price : undefined;
    return price != null ? { ...row, liveProbability: price } : row;
  });

  return <MacroCountdownChart lang={lang} rows={rows} onSelectRow={(row) => openMacroReport(row)} tone={tone} />;
}
