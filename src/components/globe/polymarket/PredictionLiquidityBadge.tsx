"use client";

import { PM_ALERT, PM_FAINT, PM_MUTED } from "@/components/globe/polymarket/paper";
import { predictionLiquidityNotice } from "@/lib/predictionMarketLiquidity";

/**
 * 예측시장 목록·상세에 붙는 유동성 경고 배지.
 *
 * 거래대금·유동성이 얇으면 「유동성 얇음」 배지와 24h 거래대금·유동성(·스프레드)을 함께 적는다.
 * 값이 없으면 얇다고 하지 않고 확인 불가로만 남긴다. 값이 충분한 마켓은 목록에서 아무것도 그리지 않고,
 * 상세(`showOkDetail`)에서만 거래대금·유동성을 적는다.
 */
export function PredictionLiquidityBadge({
  market,
  en,
  spreadCents = null,
  showOkDetail = false,
  className = "",
}: {
  market: { volume24h?: number | null; liquidity?: number | null };
  en: boolean;
  /** Kalshi 예스 호가 스프레드(센트). 없으면 null */
  spreadCents?: number | null;
  /** 충분한 마켓도 24h 거래대금·유동성을 적을지 */
  showOkDetail?: boolean;
  className?: string;
}) {
  const notice = predictionLiquidityNotice(market, en ? "en" : "ko", { spreadCents });
  if (notice.state === "ok" && !showOkDetail) return null;
  return (
    <span
      data-prediction-liquidity={notice.state}
      title={notice.title}
      className={`inline-flex flex-wrap items-baseline gap-x-1.5 font-mono text-micro leading-snug ${className}`}
    >
      {notice.badge ? (
        <span
          data-thin-liquidity-badge
          className="shrink-0 border px-1 font-semibold leading-none"
          style={{ borderColor: PM_ALERT, color: PM_ALERT }}
        >
          {notice.badge}
        </span>
      ) : null}
      {notice.detail ? (
        <span style={{ color: notice.state === "ok" ? PM_FAINT : PM_MUTED }} data-prediction-liquidity-detail>
          {notice.detail}
        </span>
      ) : null}
    </span>
  );
}
