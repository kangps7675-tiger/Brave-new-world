"use client";

import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { useFlowFact } from "@/hooks/useFlowFact";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  flowFactSourceLabel,
  type FlowFactRow,
  type FlowFactView,
} from "@/lib/flowFacts";

/**
 * 「수급·포지션 팩트」 — 미국 개별주는 SEC Form 4 내부자 지분 변동(최근 90일)을,
 * 원자재·지수·환율은 CFTC COT 비상업 포지션 백분위와 옵션 변동성 ↔ 선물 괴리를 한 카드에 놓는다.
 *
 * 값은 1차 원문에서 읽은 것만 적는다. 응답이 없으면 「미확인」, 대응 자료가 없으면 「해당 자료 없음」이고
 * 0건은 0건으로 적는다. 투자 권유·매매 의견이 아니다 — 고지를 카드 위아래에 반복한다.
 *
 * 자리: 데스크톱 자산 상세 카드(`AssetDetailCard`) · 폰 증시 자산 상세(`MobileMarketDesk`).
 */

const STATE_VALUE_CLASS: Record<FlowFactRow["state"], string> = {
  observed: "text-cv-termText",
  zero: "text-cv-text2",
  none: "text-cv-termMuted",
  unavailable: "text-cv-termMuted",
};

export function FlowFactViewPanel({
  view,
  lang,
}: {
  view: FlowFactView;
  lang: LabelLanguage;
}) {
  const en = lang === "en";
  const disclaimer = view.disclaimer[lang];
  return (
    <section
      data-flow-fact-panel
      data-flow-fact-kind={view.kind}
      data-flow-fact-loading={view.loading ? "1" : undefined}
      aria-label={en ? "Flow and position facts" : "수급·포지션 팩트"}
      className="overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg"
    >
      <header className="flex items-baseline gap-2 border-b border-cv-termLine bg-cv-termPanel px-2.5 py-1.5">
        <span className={DESK_LABEL}>{view.title[lang]}</span>
        {view.assetLabel ? (
          <span className="min-w-0 truncate font-mono text-micro text-cv-termMuted">
            {view.assetLabel[lang]}
          </span>
        ) : null}
        <span
          data-flow-fact-asof
          className={`${DESK_NUM} ml-auto shrink-0 text-micro text-cv-termMuted`}
        >
          {view.asOf ?? (en ? "unconfirmed" : "미확인")}
        </span>
      </header>

      <p
        data-flow-fact-disclaimer="top"
        className="border-b border-cv-termLine/60 bg-cv-amber/5 px-2.5 py-1 font-mono text-micro leading-snug text-cv-amberText"
      >
        {disclaimer}
      </p>

      {view.loading ? (
        <p data-flow-fact-loading className="px-2.5 py-2 font-mono text-micro leading-snug text-cv-termMuted">
          {en ? "Loading flow and position facts…" : "수급·포지션 팩트를 불러오는 중…"}
        </p>
      ) : (
        <ul data-flow-fact-rows className="divide-y divide-cv-termLine/50">
          {view.rows.map((row) => (
            <li
              key={row.id}
              data-flow-fact-row={row.id}
              data-flow-fact-state={row.state}
              className="px-2.5 py-1.5"
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-micro font-semibold leading-tight text-cv-termText">
                  {row.label[lang]}
                </span>
                <span className="ml-auto shrink-0 font-mono text-micro text-cv-termMuted">
                  {flowFactSourceLabel(row.source, lang)}
                </span>
              </div>
              <p
                data-flow-fact-value
                className={`mt-0.5 whitespace-pre-line text-caption leading-snug ${STATE_VALUE_CLASS[row.state]}`}
              >
                {row.value[lang]}
              </p>
              {row.detail ? (
                <p
                  data-flow-fact-detail
                  className="mt-0.5 whitespace-pre-line font-mono text-micro leading-snug text-cv-text2"
                >
                  {row.detail[lang]}
                </p>
              ) : null}
              {row.sourceUrl ? (
                <a
                  href={row.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-block font-mono text-micro text-cv-info underline-offset-2 hover:underline"
                >
                  {en ? "Source ↗" : "출처 원문 ↗"}
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {view.note ? (
        <p
          data-flow-fact-note
          className="border-t border-cv-termLine/50 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted"
        >
          {view.note[lang]}
        </p>
      ) : null}

      <p
        data-flow-fact-disclaimer="bottom"
        className="border-t border-cv-termLine bg-cv-termPanel/60 px-2.5 py-1 font-mono text-micro leading-snug text-cv-termMuted"
      >
        {disclaimer}
      </p>
    </section>
  );
}

export function FlowFactPanel({
  ticker,
  lang,
  enabled = true,
}: {
  ticker: string;
  lang: LabelLanguage;
  enabled?: boolean;
}) {
  const { view } = useFlowFact(ticker, { enabled });
  return <FlowFactViewPanel view={view} lang={lang} />;
}

export default FlowFactPanel;
