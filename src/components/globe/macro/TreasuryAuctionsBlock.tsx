"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import {
  TREASURY_AUCTIONS_SOURCE_URL,
  type TreasuryAuction,
  type TreasuryAuctionsPayload,
  type TreasuryWeakReason,
} from "@/lib/treasuryAuctions";

/**
 * 「달러 유동성 · COT 극단치」 펼친 몸통 안의 미 국채 입찰 블록.
 *
 * 만기(2Y·5Y·10Y·30Y)마다 가장 최근 명목 국채 입찰의 응찰배율(bid-to-cover), 고수익률,
 * 간접·프라이머리 딜러 낙찰 비중, 직전 입찰 대비 응찰배율 변화를 보여 준다.
 * 응찰배율이 2.35 미만이면 「약세」 딱지를 단다.
 * 꼬리(tail)는 Fiscal Data에 when-issued 수익률이 없어 계산하지 않고, 그 사실을 각주에 적는다.
 */

const WEAK_REASON_LABEL: Record<TreasuryWeakReason, { ko: string; en: string }> = {
  "bid-to-cover": { ko: "응찰배율 약세", en: "Low bid-to-cover" },
  tail: { ko: "꼬리 약세", en: "Tail weak" },
};

export function formatBidToCover(value: number): string {
  return `${value.toFixed(2)}x`;
}

export function formatAuctionYield(pct: number): string {
  return `${pct.toFixed(3)}%`;
}

export function formatBidToCoverChange(change: number): string {
  const rounded = Number(change.toFixed(2));
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${Math.abs(rounded).toFixed(2)}`;
}

export function formatSharePct(value: number | null): string {
  return value == null ? "—" : `${value.toFixed(1)}%`;
}

function AuctionRow({ auction, en }: { auction: TreasuryAuction; en: boolean }) {
  return (
    <li
      data-treasury-auction={auction.termId}
      data-treasury-weak={auction.weakDemand ? "1" : "0"}
      className="py-1.5"
    >
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
        <span
          className="shrink-0 rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel px-1 font-mono text-micro font-semibold text-cv-text2"
          aria-hidden
        >
          {auction.termId}
        </span>
        <span className={`${DESK_NUM} text-meta font-semibold text-cv-termText`} data-treasury-bid-to-cover>
          B/C {auction.bidToCover != null ? formatBidToCover(auction.bidToCover) : "—"}
        </span>
        <span className={`${DESK_NUM} text-micro text-cv-text2`} data-treasury-high-yield>
          {auction.highYieldPct != null ? formatAuctionYield(auction.highYieldPct) : en ? "yield n/a" : "금리 없음"}
        </span>
        {auction.weakDemand ? (
          <span
            data-treasury-weak-badge
            className="rounded-[2px] border border-cv-warn/40 bg-cv-warn/15 px-1 font-mono text-micro font-semibold text-cv-warn"
          >
            {en ? "Weak" : "약세"}
          </span>
        ) : null}
        <span className={`${DESK_NUM} ml-auto shrink-0 whitespace-nowrap font-mono text-micro text-cv-termMuted`}>
          {auction.auctionDate}
        </span>
      </div>
      <div className={`${DESK_NUM} mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-micro text-cv-termMuted`}>
        <span>
          {en ? "indirect" : "간접"} {formatSharePct(auction.indirectPct)}
        </span>
        <span>
          {en ? "dealers" : "딜러"} {formatSharePct(auction.dealerPct)}
        </span>
        {auction.previousBidToCover != null ? (
          <span>
            {en ? "prior" : "직전"} {formatBidToCover(auction.previousBidToCover)}
            {auction.bidToCoverChange != null ? ` (${formatBidToCoverChange(auction.bidToCoverChange)})` : ""}
          </span>
        ) : (
          <span>{en ? "prior auction n/a" : "직전 입찰 없음"}</span>
        )}
        {auction.reopening ? <span>{en ? "reopening" : "재발행"}</span> : null}
      </div>
      {auction.weakDemand && auction.weakReasons.length > 0 ? (
        <p className="mt-0.5 text-micro text-cv-warn">
          {auction.weakReasons.map((r) => (en ? WEAK_REASON_LABEL[r].en : WEAK_REASON_LABEL[r].ko)).join(" · ")}
        </p>
      ) : null}
    </li>
  );
}

export function TreasuryAuctionsBlock({
  lang,
  auctions,
}: {
  lang: LabelLanguage;
  auctions: TreasuryAuctionsPayload | null | undefined;
}) {
  const en = lang === "en";
  const ok = !!auctions && auctions.ok && auctions.auctions.length > 0;

  return (
    <div data-treasury-block>
      <div className="flex items-baseline justify-between gap-2 border-b border-cv-termLine/20 pb-1">
        <span className={DESK_LABEL}>{en ? "US Treasury auctions · latest" : "미 국채 입찰 · 최근"}</span>
        <span className={`${DESK_NUM} shrink-0 whitespace-nowrap text-micro text-cv-termMuted`}>
          2Y · 5Y · 10Y · 30Y
        </span>
      </div>

      {!ok ? (
        <p className="px-2 py-1.5 text-micro leading-snug text-cv-termMuted" data-treasury-missing>
          {en ? "No Treasury auction data received — left blank." : "미 국채 입찰 자료를 받지 못했습니다 — 비워 둡니다."}
        </p>
      ) : (
        <>
          <ul className="divide-y divide-cv-termLine/20" data-treasury-list>
            {auctions!.auctions.map((auction) => (
              <AuctionRow key={auction.termId} auction={auction} en={en} />
            ))}
          </ul>
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-t border-cv-termLine/20 pt-1">
            <p className="min-w-0 flex-1 text-micro leading-snug text-cv-termMuted">
              {en
                ? `Weak flag: bid-to-cover under ${auctions!.thresholds.weakBidToCover.toFixed(2)}x (or tail over ${auctions!.thresholds.weakTailBps.toFixed(1)}bp). Tail needs the when-issued yield, which the US Department of the Treasury does not publish, so it is left blank. Shares are of total accepted.`
                : `약세 기준: 응찰배율 ${auctions!.thresholds.weakBidToCover.toFixed(2)}x 미만(또는 꼬리 ${auctions!.thresholds.weakTailBps.toFixed(1)}bp 초과). 꼬리는 when-issued 수익률이 필요하지만 미 재무부 공식 발표에 없어 비워 둡니다. 비중은 총 낙찰액 대비입니다.`}
            </p>
            <a
              href={TREASURY_AUCTIONS_SOURCE_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="US Department of the Treasury — Treasury Securities Auctions Data"
              className="shrink-0 whitespace-nowrap font-mono text-micro text-cv-termMuted underline-offset-2 hover:text-cv-termText hover:underline"
              data-treasury-source
            >
              {en ? "source" : "원문"} ↗
            </a>
          </div>
        </>
      )}
    </div>
  );
}
