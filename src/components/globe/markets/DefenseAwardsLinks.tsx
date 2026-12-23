"use client";

import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import type { DscaFeedState } from "@/components/globe/hooks/useSecDscaLive";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { OfficialRecord } from "@/lib/officialRecords";
import {
  buildDefenseAwardsForTicker,
  defenseAwardsFeedLabel,
  defenseAwardsFeedStatusText,
  defenseAwardsLinksLiteNote,
  defenseAwardsLinksNote,
  defenseAwardsLinksTitle,
  defenseAwardsOpenOriginalLabel,
  defenseAwardsTruncatedCopy,
  defenseAwardsWindowNote,
  defenseCompanyBasisLabel,
  defenseCompanyBasisShort,
  type DefenseAwardsLinkItem,
  type DefenseFeedStatus,
} from "@/lib/defenseCompanyLinks";
import { DOD_CONTRACTS_GUARD_NOTE } from "@/lib/dodContracts";

/** 종목 카드에 붙는 최신 링크 수 — 넘치면 건수는 그대로 두고 최신 몇 건만 보여 준다 */
export const DEFENSE_AWARDS_DISPLAY_LIMIT = 3;

function feedStatusOf(state: DscaFeedState | undefined): DefenseFeedStatus {
  if (!state) return "unavailable";
  if (state.kind === "loading") return "loading";
  if (state.kind === "ok") return "ok";
  return "unavailable";
}

function AwardRow({
  item,
  en,
}: {
  item: DefenseAwardsLinkItem;
  en: boolean;
}) {
  const date = item.date || "—";
  const basis = defenseCompanyBasisShort(item.basis, en);
  const terms = item.matchedTerms.filter(Boolean).slice(0, 2).join(", ");
  return (
    <li
      data-defense-awards-item={item.kind}
      data-defense-awards-item-basis={item.basis}
      className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro leading-snug"
    >
      <span className={`${DESK_NUM} shrink-0 text-cv-termMuted`}>{date.slice(5, 10)}</span>
      <span className="min-w-0 flex-1 text-cv-termText">{item.title}</span>
      {item.url ? (
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          data-defense-awards-link
          className="shrink-0 text-cv-amberText underline-offset-2 hover:underline"
        >
          {defenseAwardsOpenOriginalLabel(en)}
        </a>
      ) : null}
      <span
        data-defense-awards-basis
        title={defenseCompanyBasisLabel(item.basis, en)}
        className="w-full text-cv-termMuted"
      >
        {basis}
        {terms ? ` · ${terms}` : ""}
      </span>
    </li>
  );
}

/**
 * 종목 카드의 「미 국방부 계약 · DSCA 무기판매 연결」.
 * 이미 받아 둔 `/api/official-records`(국방부 계약 공고)와 `/api/dsca-fms`(DSCA 무기판매 통보)에서
 * 이 종목의 회사명·티커·무기 체계명이 원문에 겹친 항목만 세어 링크를 건다.
 * 피드를 못 받았으면 0건으로 채우지 않고 「미확인」이라고 적는다. 투자 권유·매매 의견은 쓰지 않는다.
 */
export function DefenseAwardsLinks({
  ticker,
  lang,
  companyName,
  officialRecords,
  officialRecordsStatus,
  dscaState,
  ultraLite = false,
}: {
  ticker: string;
  lang: LabelLanguage;
  companyName?: string | null;
  officialRecords?: readonly OfficialRecord[];
  officialRecordsStatus?: DefenseFeedStatus;
  dscaState?: DscaFeedState;
  ultraLite?: boolean;
}) {
  const en = lang === "en";
  const symbol = ticker.trim().toUpperCase();
  const dscaStatus = feedStatusOf(dscaState);
  const dscaItems = dscaState?.kind === "ok" ? dscaState.payload.items : [];
  const result = buildDefenseAwardsForTicker({
    ticker: symbol,
    companyName,
    officialRecords,
    officialRecordsStatus: officialRecordsStatus ?? (officialRecords ? "ok" : "unavailable"),
    dscaItems,
    dscaStatus,
  });

  const feedBlock = (
    kind: "dod-contracts" | "dsca",
    items: readonly DefenseAwardsLinkItem[],
    status: DefenseFeedStatus,
  ) => {
    const shown = items.slice(0, DEFENSE_AWARDS_DISPLAY_LIMIT);
    return (
      <div data-defense-awards-feed={kind} data-defense-awards-status={status}>
        <p className="flex flex-wrap items-baseline justify-between gap-x-2 border-b border-cv-termLine/50 pb-0.5 font-mono text-micro">
          <span className="font-semibold text-cv-text2">{defenseAwardsFeedLabel(kind, en)}</span>
          <span className={DESK_NUM} data-defense-awards-count>
            {defenseAwardsFeedStatusText(kind, status, items.length, en)}
          </span>
        </p>
        {status === "ok" && shown.length > 0 ? (
          <ul className="mt-0.5 divide-y divide-cv-termLine/35">
            {shown.map((item) => (
              <AwardRow key={item.id} item={item} en={en} />
            ))}
          </ul>
        ) : null}
        {status === "ok" && items.length > shown.length ? (
          <p className="mt-0.5 font-mono text-micro text-cv-termMuted" data-defense-awards-truncated>
            {defenseAwardsTruncatedCopy(shown.length, items.length, en)}
          </p>
        ) : null}
        {kind === "dod-contracts" && status === "ok" ? (
          <p
            data-defense-awards-guard
            className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted"
          >
            {en ? DOD_CONTRACTS_GUARD_NOTE.en : DOD_CONTRACTS_GUARD_NOTE.ko}
          </p>
        ) : null}
      </div>
    );
  };

  const hasKnownFeed = result.status.officialRecords === "ok" || result.status.dsca === "ok";

  return (
    <section
      data-defense-awards
      data-defense-awards-ticker={symbol}
      data-defense-awards-total={hasKnownFeed ? result.counts.total : undefined}
      aria-label={defenseAwardsLinksTitle(en)}
      className="mt-2 overflow-hidden rounded-[2px] border border-cv-termLine/70 bg-cv-termBg"
    >
      <header className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-cv-termLine/60 bg-cv-termPanel px-2.5 py-1.5">
        <span className={`${DESK_LABEL} font-bold text-cv-amberText`}>{defenseAwardsLinksTitle(en)}</span>
        <span className={`${DESK_NUM} ml-auto shrink-0 text-micro text-cv-termMuted`} data-defense-awards-total-chip>
          {ultraLite || !hasKnownFeed ? "—" : result.counts.total}
        </span>
      </header>
      {ultraLite ? (
        <p
          data-defense-awards-lite
          className="px-2.5 py-1.5 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {defenseAwardsLinksLiteNote(en)}
        </p>
      ) : (
        <div className="space-y-1.5 px-2.5 py-1.5">
          {feedBlock("dod-contracts", result.contracts, result.status.officialRecords)}
          {feedBlock("dsca", result.dsca, result.status.dsca)}
          <p data-defense-awards-window className="font-mono text-micro leading-snug text-cv-termMuted">
            {defenseAwardsWindowNote(en)}
          </p>
          <p
            data-defense-awards-note
            className="border-t border-cv-termLine/50 pt-1 font-mono text-micro leading-snug text-cv-termMuted"
          >
            {defenseAwardsLinksNote(en)}
          </p>
        </div>
      )}
    </section>
  );
}

export default DefenseAwardsLinks;
