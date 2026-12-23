"use client";

import { useEffect, useRef } from "react";
import { openDeepReport } from "@/lib/deepReportOpen";
import {
  clearTraderParamsFromUrl,
  deepReportOpenFromSearch,
  marketIdFromSearch,
} from "@/lib/traderTerminalDeepLink";

/**
 * 개장 전 트레이더 노트(아침 메일)의 딥링크 착지 배선.
 *  - `/?enter=1&market=<id>` → 앱의 그 예측시장 화면(호가·근거 창)을 연다
 *  - `/?enter=1&deep=1`      → 심층 보고서 화면을 연다(`print=1` 이면 인쇄 창을 띄워 PDF 저장)
 *
 * 서버가 그린 화면과 어긋나지 않게 마운트 뒤 한 번만 읽고, 읽은 쿼리는 주소에서 지운다.
 * 대상이 없으면 아무것도 그리지 않는다(평소 지구본과 같다).
 */
export function TraderTerminalDeepLink({ onOpenMarket }: { onOpenMarket: (marketId: string) => void }) {
  const done = useRef(false);
  const onOpenRef = useRef(onOpenMarket);
  onOpenRef.current = onOpenMarket;

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const search = window.location.search;
    const marketId = marketIdFromSearch(search);
    const deep = deepReportOpenFromSearch(search);
    if (marketId) onOpenRef.current(marketId);
    if (deep.open) openDeepReport(null);
    if (marketId || deep.open) {
      clearTraderParamsFromUrl();
      if (deep.print) {
        window.setTimeout(() => {
          try {
            window.print();
          } catch {
            // 인쇄 창을 못 열어도 화면은 그대로다
          }
        }, 1_200);
      }
    }
  }, []);

  return null;
}

export default TraderTerminalDeepLink;
