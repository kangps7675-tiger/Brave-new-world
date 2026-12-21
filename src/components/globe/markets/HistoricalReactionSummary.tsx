import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { FLOW_FACT_DISCLAIMER } from "@/lib/flowFacts";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  buildHistoricalReactionTable,
  historicalReactionClassLine,
  historicalReactionEmptyNote,
  historicalReactionNote,
  historicalReactionTitle,
  reactionAssetClassForSymbol,
  reactionWindowLine,
  type HistoricalReactionTable,
  type ReactionAssetClassId,
  type ReactionClassGroup,
  type ReactionWindowStats,
} from "@/lib/historicalReaction";
import {
  WAR_HISTORY_MARKET_VERDICTS,
  WAR_HISTORY_OUTCOMES,
  formatSignedPct,
} from "@/lib/warHistoryAnalogs";

/**
 * 「과거 유사 사건 실측 반응」 — 자산군별로 1970년 이후 실제 시세가 기록된 전쟁사·지정학 사례 N건에서
 * D+7·D+30 실측 변동률의 중앙값·범위와 상승·하락 횟수를 표로 보여 준다.
 *
 * 표본 수·기간·불발·되돌림 반례를 함께 적고, 표본이 2건 미만이면 통계를 내지 않는다.
 * 미래 결과를 예측하지 않으며 투자 권유·매매 의견이 아니다(고지를 위아래에 반복).
 *
 * 자리: 데스크톱 자산 상세 카드(`AssetDetailCard`) · 폰 증시 자산 상세(`MobileMarketDesk`).
 * 자료: `warHistoryAnalogs.ts`의 실측 비교 데이터(PR #1022·#1048)에서 파생한다 — 네트워크 없음.
 */

function WindowCell({
  stats,
  lang,
}: {
  stats: ReactionWindowStats;
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  if (!stats.enough) {
    return (
      <span data-historical-reaction-insufficient={stats.window} className="font-mono text-micro leading-snug text-cv-termMuted">
        {reactionWindowLine(stats, lang)}
      </span>
    );
  }
  return (
    <span data-historical-reaction-stats={stats.window} className="block font-mono text-micro leading-snug text-cv-termText">
      <span className="font-semibold">{stats.medianPct != null ? formatSignedPct(stats.medianPct) : "—"}</span>
      <span className="text-cv-termMuted">
        {` (${stats.minPct != null ? formatSignedPct(stats.minPct) : "—"} ~ ${stats.maxPct != null ? formatSignedPct(stats.maxPct) : "—"})`}
      </span>
      <span className="block text-cv-text2">
        {en
          ? `n=${stats.sampleCount} · up ${stats.up} · down ${stats.down}${stats.flat > 0 ? ` · flat ${stats.flat}` : ""}`
          : `표본 ${stats.sampleCount}건 · 상승 ${stats.up} · 하락 ${stats.down}${stats.flat > 0 ? ` · 보합 ${stats.flat}` : ""}`}
      </span>
    </span>
  );
}

function GroupCases({ group, lang, open }: { group: ReactionClassGroup; lang: LabelLanguage; open: boolean }) {
  const en = lang === "en";
  return (
    <details
      data-historical-reaction-cases={group.id}
      open={open}
      className="border-t border-cv-termLine/60 px-2.5 py-1.5"
    >
      <summary className="cursor-pointer font-mono text-micro text-cv-text2">
        {en
          ? `${group.label.en} · case-by-case measurements (${group.caseCount})`
          : `${group.label.ko} · 사례별 실측 (${group.caseCount}건)`}
      </summary>
      <ul className="mt-1 space-y-1">
        {group.cases.map((item) => (
          <li key={item.id} data-historical-reaction-case={item.id} className="border-l-2 border-cv-termLine pl-2">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="text-micro font-semibold leading-snug text-cv-termText">{item.title[lang]}</span>
              <span className="font-mono text-micro text-cv-termMuted">{item.years[lang]}</span>
              <span
                data-historical-reaction-outcome={item.outcome}
                className="border border-cv-termLine px-1 font-mono text-micro leading-none text-cv-text2"
              >
                {WAR_HISTORY_OUTCOMES[item.outcome][lang]}
              </span>
              {item.verdict ? (
                <span className="font-mono text-micro text-cv-termMuted">
                  {WAR_HISTORY_MARKET_VERDICTS[item.verdict][lang]}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 font-mono text-micro leading-snug text-cv-text2">
              <span title={item.d7Basis ? item.d7Basis[lang] : undefined}>
                {`D+7 ${item.d7Pct != null ? formatSignedPct(item.d7Pct) : en ? "no data" : "해당 자료 없음"}`}
              </span>
              {" · "}
              <span title={item.d30Basis ? item.d30Basis[lang] : undefined}>
                {`D+30 ${item.d30Pct != null ? formatSignedPct(item.d30Pct) : en ? "no data" : "해당 자료 없음"}`}
              </span>
              {item.d7Basis ? <span className="text-cv-termMuted">{` · D+7: ${item.d7Basis[lang]}`}</span> : null}
            </p>
            {item.sources.length > 0 ? (
              <p className="mt-0.5 font-mono text-micro leading-snug">
                {item.sources.map((source, index) => (
                  <span key={`${item.id}-${source.url}`}>
                    {index > 0 ? <span className="text-cv-termMuted">{" · "}</span> : null}
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cv-info underline-offset-2 hover:underline"
                    >
                      {index === 0 ? `${en ? "Source" : "출처"}: ${source.name} ↗` : `${source.name} ↗`}
                    </a>
                  </span>
                ))}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function HistoricalReactionView({
  table,
  highlight,
  lang,
}: {
  table: HistoricalReactionTable;
  highlight: ReactionAssetClassId | null;
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  const disclaimer = FLOW_FACT_DISCLAIMER[lang];
  return (
    <section
      data-historical-reaction-panel
      data-historical-reaction-highlight={highlight ?? "none"}
      aria-label={en ? "Historical reactions measured from similar cases" : "과거 유사 사건 실측 반응"}
      className="overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg"
    >
      <header className="flex items-baseline gap-2 border-b border-cv-termLine bg-cv-termPanel px-2.5 py-1.5">
        <span className={DESK_LABEL}>{historicalReactionTitle(lang)}</span>
        <span className={`${DESK_NUM} ml-auto shrink-0 text-micro text-cv-termMuted`}>
          {table.fromYear != null && table.toYear != null ? `${table.fromYear}–${table.toYear}` : "—"}
        </span>
      </header>

      <p
        data-historical-reaction-disclaimer="top"
        className="border-b border-cv-termLine/60 bg-cv-amber/5 px-2.5 py-1 font-mono text-micro leading-snug text-cv-amberText"
      >
        {disclaimer}
      </p>

      {table.groups.length === 0 ? (
        <p className="px-2.5 py-2 font-mono text-micro text-cv-termMuted" data-historical-reaction-empty>
          {en ? "No measured historical cases." : "실측 사례가 없습니다."}
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] border-collapse text-left" data-historical-reaction-table>
              <thead>
                <tr className="border-b border-cv-termLine font-mono text-micro uppercase text-cv-termMuted">
                  <th className="px-2.5 py-1.5 font-semibold">{en ? "Asset class" : "자산군"}</th>
                  <th className="px-2.5 py-1.5 font-semibold">{en ? "Cases · period" : "사례 · 기간"}</th>
                  <th className="px-2.5 py-1.5 font-semibold">D+7</th>
                  <th className="px-2.5 py-1.5 font-semibold">D+30</th>
                  <th className="px-2.5 py-1.5 font-semibold">{en ? "Counter-examples" : "반례"}</th>
                </tr>
              </thead>
              <tbody>
                {table.groups.map((group) => {
                  const isHighlighted = highlight === group.id;
                  return (
                    <tr
                      key={group.id}
                      data-historical-reaction-row={group.id}
                      data-historical-reaction-highlighted={isHighlighted ? "1" : undefined}
                      className={`border-b border-cv-termLine/60 align-top ${
                        isHighlighted ? "bg-cv-amber/10" : ""
                      }`}
                    >
                      <td className="px-2.5 py-2">
                        <span className="text-micro font-semibold leading-snug text-cv-termText">
                          {group.label[lang]}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 font-mono text-micro leading-snug text-cv-text2">
                        {`${group.caseCount}${en ? " cases" : "건"} · ${
                          group.fromYear === group.toYear
                            ? String(group.fromYear)
                            : `${group.fromYear}–${group.toYear}`
                        }`}
                        <span className="block text-cv-termMuted">
                          {en
                            ? `escalated ${group.escalatedCount} · de-escalated ${group.deescalatedCount}`
                            : `확전 ${group.escalatedCount} · 불발·되돌림 ${group.deescalatedCount}`}
                        </span>
                      </td>
                      <td className="px-2.5 py-2">
                        <WindowCell stats={group.d7} lang={lang} />
                      </td>
                      <td className="px-2.5 py-2">
                        <WindowCell stats={group.d30} lang={lang} />
                      </td>
                      <td className="px-2.5 py-2 font-mono text-micro leading-snug text-cv-text2">
                        {`${group.deescalatedCount}${en ? "" : "건"}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div data-historical-reaction-lines className="border-t border-cv-termLine/60 px-2.5 py-1.5">
            {table.groups.map((group) => (
              <p
                key={group.id}
                data-historical-reaction-line={group.id}
                className={`font-mono text-micro leading-relaxed ${
                  highlight === group.id ? "text-cv-amberText" : "text-cv-termMuted"
                }`}
              >
                {historicalReactionClassLine(group, lang)}
              </p>
            ))}
          </div>

          {highlight == null ? (
            <p data-historical-reaction-no-class className="border-t border-cv-termLine/60 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted">
              {historicalReactionEmptyNote(lang)}
            </p>
          ) : null}

          <div data-historical-reaction-case-lists className="border-t border-cv-termLine/60">
            {table.groups.map((group) => (
              <GroupCases key={group.id} group={group} lang={lang} open={highlight === group.id} />
            ))}
          </div>
        </>
      )}

      <p
        data-historical-reaction-note
        className="border-t border-cv-termLine/60 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted"
      >
        {historicalReactionNote(lang)}
      </p>

      <p
        data-historical-reaction-disclaimer="bottom"
        className="border-t border-cv-termLine bg-cv-termPanel/60 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted"
      >
        {disclaimer}
      </p>
    </section>
  );
}

export function HistoricalReactionSummary({
  symbol,
  lang,
}: {
  symbol?: string;
  lang: LabelLanguage;
}) {
  const table = buildHistoricalReactionTable();
  const highlight = symbol ? reactionAssetClassForSymbol(symbol) : null;
  return <HistoricalReactionView table={table} highlight={highlight} lang={lang} />;
}

export default HistoricalReactionSummary;
