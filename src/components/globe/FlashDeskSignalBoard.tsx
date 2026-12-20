"use client";

import { useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import type { NewsMarketLink } from "@/lib/polymarket/newsLinks";
import type { OfficialRecord } from "@/lib/officialRecords";
import { useOfficialRecords } from "@/hooks/useOfficialRecords";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { useCentralBankFeed } from "@/components/globe/macro/useCentralBankFeed";
import { useLiquidityCotFeed } from "@/components/globe/macro/useLiquidityCotFeed";
import { formatBaselineMultiple } from "@/lib/signalBaseline";
import {
  announcementLabel,
  buildPeacetimeRadar,
  ddayLabel,
  formatPredictionMove,
  formatPredictionProbability,
  urgentSignalSummary,
  type MicroMoveRow,
} from "@/lib/liveDesk/signalBoard";
import {
  PRIMARY_AXIS_FILTERS,
  PRIMARY_AXIS_LABEL,
  PRIMARY_BADGE_LABEL,
  PRIMARY_SYMBOL_NOTE,
  buildPrimaryBriefPool,
  filterPrimaryBriefByAxis,
  osintSummaryLine,
  type PeacetimeOsintRow,
  type PrimaryAxisFilter,
} from "@/lib/liveDesk/peacetimeOsintBrief";

/**
 * 속보수신함 최상단 «시그널 보드».
 *
 * 위기 시 — 확실한 급보(물리 이상치 평시 대비 배수 ×N.N · 예측시장 급등락)와
 * 선행 트리거·회색지대/동맹 조항 신호 건수를 먼저 보여 준다.
 * 평시(급보 0건) — 빈 상자 대신 「평시 레이더」(다가오는 하드 카탈리스트 D-Day + 오늘의 미세 변동 TOP 3)와
 * 「평시 1차 OSINT 브리프 (PRIMARY RECORD)」를 보여 준다.
 *
 * 1차 OSINT 브리프 — 6대 축(거시·국채 / 에너지·운하 / 통상·제재 / 안보·공시 / CFTC COT 포지션 + 검증 보도)을
 * 컴팩트 칩 필터로 나누고, 각 줄에 배지 · 기관 · 한 줄 요약 · 연관 참고 심볼 · 원문 열기만 붙인다.
 * 추가 유료 API 0원 · 보유한 무료 피드만 · 없는 데이터는 지어내지 않는다.
 */
export function FlashDeskSignalBoard({
  en,
  lang,
  now,
  items,
  links,
  triggerCount,
  greyzoneCount,
  onSelect,
  newsPool,
  category = "all",
  officialRecords,
  primaryRows,
}: {
  en: boolean;
  lang: LabelLanguage;
  now: number;
  items: readonly StackItem[];
  links?: ReadonlyMap<string, NewsMarketLink> | null;
  triggerCount: number;
  greyzoneCount: number;
  onSelect?: (id: string) => void;
  /** 검증 보도 혼합용 — 지구본이 이미 들고 있는 뉴스 풀 */
  newsPool?: readonly NewsStreamItem[];
  /** 거시·국채 / 에너지·해운 / 통상·제재 / 안보·전보 필터 */
  category?: PrimaryAxisFilter;
  /** 테스트·스토리용 1차 공식 원문 주입. 없으면 useOfficialRecords 캐시를 쓴다 */
  officialRecords?: readonly OfficialRecord[];
  /** 테스트·스토리용 평시 1차 OSINT 풀 주입 */
  primaryRows?: readonly PeacetimeOsintRow[];
}) {
  const summary = urgentSignalSummary({ items, links, limit: 3 });
  const urgent = summary.physical.length > 0 || summary.prediction.length > 0 || triggerCount > 0 || greyzoneCount > 0;

  if (!urgent) {
    const radar = buildPeacetimeRadar({ now, items, links });
    return (
      <section
        aria-label={en ? "Peacetime radar" : "평시 레이더"}
        data-flash-signal-board
        data-flash-board-mode="peacetime"
        className="shrink-0 border-b border-cv-termLine"
        style={{ background: "#0f172a" }}
      >
        <header className="flex items-baseline gap-1.5 border-b border-cv-termLine px-3 py-1.5">
          <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: "#38bdf8" }} />
          <span className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: "#38bdf8" }}>
            {en ? "Peacetime radar" : "평시 레이더"}
          </span>
          <span className="font-mono text-micro leading-none text-cv-termMuted">
            {en ? "No hard flash right now · scan" : "지금 확실한 급보 없음 · 상시 스캔"}
          </span>
        </header>

        {radar.dday.length > 0 ? (
          <div className="border-b border-cv-termLine/60 px-3 py-1.5" data-flash-board-dday>
            <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-amberText">
              {en ? "Upcoming hard catalysts" : "다가오는 하드 카탈리스트"}
            </p>
            <ul className="mt-1 space-y-0.5">
              {radar.dday.slice(0, 3).map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-baseline gap-1.5 font-mono text-micro leading-snug"
                  data-flash-dday-row={ev.kind}
                >
                  <span
                    className="shrink-0 border px-1 font-bold tabular-nums"
                    style={{ borderColor: "rgba(245,158,11,0.55)", color: "#fbbf24" }}
                    data-flash-dday-label
                  >
                    {ddayLabel(ev.daysUntil, en)}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold text-cv-termText">
                    {announcementLabel(ev, lang)}
                  </span>
                  <span className="shrink-0 tabular-nums text-cv-termMuted">{ev.date.slice(5)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="px-3 py-1.5" data-flash-board-moves>
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-termText2">
            {en ? "Today's micro moves · top 3" : "오늘의 미세 변동 TOP 3"}
          </p>
          {radar.moves.length === 0 ? (
            <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted" data-flash-board-moves-empty>
              {en ? "No sub-threshold move observed today." : "오늘 관측된 미세 변동이 없습니다."}
            </p>
          ) : (
            <ul className="mt-1 space-y-0.5">
              {radar.moves.map((row) => (
                <MicroMoveLine key={`${row.kind}:${row.id}`} row={row} en={en} onSelect={onSelect} />
              ))}
            </ul>
          )}
        </div>

        {/* 평시 1차 OSINT 브리프 — 2차 언론 대신 공식 1차 원문 + 축별 검증 보도 */}
        <PrimaryRecordFeed
          en={en}
          lang={lang}
          items={items}
          newsPool={newsPool}
          category={category}
          injectedRecords={officialRecords}
          injectedRows={primaryRows}
        />
      </section>
    );
  }

  return (
    <section
      aria-label={en ? "Signal board" : "시그널 보드"}
      data-flash-signal-board
      data-flash-board-mode="urgent"
      className="shrink-0 border-b border-cv-termLine"
      style={{ background: "#0f172a" }}
    >
      <header className="flex items-baseline gap-1.5 border-b border-cv-termLine px-3 py-1.5">
        <span aria-hidden className="inline-block h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: "#ef4444" }} />
        <span className="font-mono text-micro font-bold uppercase tracking-[0.14em] text-cv-amberText">
          {en ? "Signal board" : "시그널 보드"}
        </span>
        <span className="ml-auto font-mono text-micro tabular-nums leading-none text-cv-termMuted">
          {en
            ? `Triggers ${triggerCount} · Grey-zone ${greyzoneCount}`
            : `트리거 ${triggerCount} · 회색지대 ${greyzoneCount}`}
        </span>
      </header>

      {summary.physical.length > 0 ? (
        <div className="border-b border-cv-termLine/60 px-3 py-1.5" data-flash-board-physical>
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em]" style={{ color: "#fb7185" }}>
            {en ? "Physical anomaly · vs baseline" : "물리 이상치 · 평시 대비"}
          </p>
          <ul className="mt-1 space-y-0.5">
            {summary.physical.map((row) => (
              <li key={row.id} className="font-mono text-micro leading-snug" data-flash-board-physical-row>
                <button
                  type="button"
                  onClick={() => onSelect?.(row.id)}
                  className="flex w-full items-baseline gap-1.5 text-left hover:underline"
                >
                  <span
                    className="shrink-0 border px-1 font-bold tabular-nums"
                    style={{ borderColor: "rgba(244,63,94,0.55)", color: "#fb7185", background: "rgba(244,63,94,0.12)" }}
                    data-flash-board-multiple
                  >
                    {formatBaselineMultiple(row.multiple)}
                  </span>
                  <span className="shrink-0 text-cv-amberText">Flash</span>
                  <span className="min-w-0 flex-1 truncate text-cv-termText">{row.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {summary.prediction.length > 0 ? (
        <div className="border-b border-cv-termLine/60 px-3 py-1.5" data-flash-board-prediction>
          <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-amberText">
            {en ? "Prediction market surge · 24h" : "예측시장 급등락 · 24시간"}
          </p>
          <ul className="mt-1 space-y-0.5">
            {summary.prediction.map((row) => (
              <li key={row.id} className="font-mono text-micro leading-snug" data-flash-board-prediction-row>
                <a
                  href={row.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-baseline gap-1.5 hover:underline"
                >
                  <span className="shrink-0 font-bold tabular-nums text-cv-termText">
                    {formatPredictionProbability(row.probability)}
                  </span>
                  <span
                    className="shrink-0 tabular-nums"
                    style={{ color: row.change24h > 0 ? "#34d399" : "#ef4444" }}
                    data-flash-board-change
                  >
                    {formatPredictionMove(row.change24h)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-cv-termText2">{row.question}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p className="px-3 py-1 font-mono text-micro leading-snug text-cv-termMuted" data-flash-board-trigger-line>
        {en
          ? "Leading triggers and grey-zone / alliance-treaty signals sit below and on each card. Not investment advice."
          : "선행 트리거·회색지대/동맹 조항 신호는 아래와 각 카드에 붙습니다. 투자 권유 아님."}
      </p>
    </section>
  );
}

export function PrimaryRecordFeed({
  en,
  lang,
  items,
  newsPool,
  category,
  injectedRecords,
  injectedRows,
  limit = 5,
  embedded = false,
}: {
  en: boolean;
  lang: LabelLanguage;
  items: readonly StackItem[];
  newsPool?: readonly NewsStreamItem[];
  category: PrimaryAxisFilter;
  injectedRecords?: readonly OfficialRecord[];
  injectedRows?: readonly PeacetimeOsintRow[];
  limit?: number;
  /** 목록 안에 붙을 때 바깥 래퍼를 줄인다 */
  embedded?: boolean;
}) {
  const injected = injectedRows !== undefined;
  // 캐시된 공식 1차 원문·공식 문서·중앙은행·국채 입찰·COT — 모두 기존 무료 피드
  const records = useOfficialRecords(injectedRecords === undefined && !injected);
  const docs = usePolledOfficialDocs(!injected);
  const { payload: centralBank } = useCentralBankFeed();
  const { cot, auctions } = useLiquidityCotFeed(!injected);
  const [filter, setFilter] = useState<PrimaryAxisFilter>("all");

  const pool = useMemo(
    () =>
      injectedRows ??
      buildPrimaryBriefPool({
        records: injectedRecords ?? records,
        docs,
        centralBank,
        auctions,
        cot,
        items,
        news: newsPool,
        lang,
        limit: 60,
      }),
    [injectedRows, injectedRecords, records, docs, centralBank, auctions, cot, items, newsPool, lang],
  );
  const activeFilter: PrimaryAxisFilter = category !== "all" ? category : filter;
  const rows = filterPrimaryBriefByAxis(pool, activeFilter).slice(0, limit);

  return (
    <div className={embedded ? "px-3 py-1.5" : "border-t border-cv-termLine px-3 py-1.5"} data-flash-peacetime-osint data-flash-primary-feed={embedded ? "embedded" : "board"}>
      <p className="flex items-baseline gap-1.5 font-mono text-micro font-bold uppercase tracking-[0.12em]">
        <span style={{ color: "#f59e0b" }}>PRIMARY RECORD</span>
        <span className="text-cv-termText2">{en ? "Peacetime primary OSINT brief" : "평시 1차 OSINT 브리프"}</span>
        <span className="ml-auto tabular-nums text-cv-termMuted">{rows.length}</span>
      </p>

      {/* 컴팩트 칩 필터 — 전체 · 거시/국채 · 에너지/운하 · 통상/제재 · 안보/공시 */}
      <div className="mt-1 flex flex-wrap items-center gap-1" role="tablist" aria-label={en ? "Primary OSINT categories" : "1차 OSINT 갈래"} data-flash-primary-chips>
        {PRIMARY_AXIS_FILTERS.map((id) => {
          const on = activeFilter === id;
          const label = en ? PRIMARY_AXIS_LABEL[id].en : PRIMARY_AXIS_LABEL[id].ko;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setFilter(id)}
              data-flash-primary-chip={id}
              className={`shrink-0 rounded-[2px] border px-1.5 py-0.5 font-mono text-micro leading-none transition-colors ${
                on
                  ? "border-cv-amber bg-cv-amber/15 font-bold text-cv-amberText"
                  : "border-cv-termLine bg-cv-termBg font-medium text-cv-termMuted hover:border-cv-amber/50 hover:text-cv-termText"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {rows.length === 0 ? (
        <p className="mt-1 font-mono text-micro leading-snug text-cv-termMuted" data-flash-osint-empty>
          {en ? "No primary official records held right now — unconfirmed." : "보유한 1차 공식 원문 없음 — 미확인."}
        </p>
      ) : (
        <ul className="mt-1 space-y-1.5">
          {rows.map((row) => {
            const summary = osintSummaryLine(row);
            const date = row.at != null ? new Date(row.at).toISOString().slice(5, 10) : null;
            const verified = row.badge === "verified";
            const badgeLabel = en ? PRIMARY_BADGE_LABEL[verified ? "verified" : "primary"].en : PRIMARY_BADGE_LABEL[verified ? "verified" : "primary"].ko;
            const symbols = row.symbols ?? [];
            return (
              <li key={row.id} data-flash-osint-row={row.kind} data-flash-osint-axis={row.axis ?? "macro"} className="border-l-2 border-cv-amber/60 pl-1.5">
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-micro leading-none">
                  <span
                    className="shrink-0 border px-1 font-bold"
                    style={
                      verified
                        ? { borderColor: "rgba(56,189,248,0.6)", color: "#38bdf8" }
                        : { borderColor: "rgba(245,158,11,0.6)", color: "#f59e0b" }
                    }
                    data-flash-osint-badge={verified ? "verified" : "primary"}
                    {...(!verified ? { "data-flash-osint-primary-record": true } : {})}
                  >
                    {badgeLabel}
                  </span>
                  <span className="min-w-0 truncate font-semibold text-cv-termText" data-flash-osint-agency>
                    {row.agency}
                  </span>
                  {row.bisExportControl ? (
                    <span className="shrink-0 border border-cv-amber/50 px-1 text-cv-amberText" data-flash-osint-bis>
                      {en ? "BIS export control" : "BIS 수출통제"}
                    </span>
                  ) : null}
                  {date ? <span className="ml-auto shrink-0 tabular-nums text-cv-termMuted">{date}</span> : null}
                </div>
                <p className="mt-0.5 line-clamp-1 font-sans text-micro font-semibold leading-snug text-cv-termText">
                  {row.title}
                </p>
                {summary ? (
                  <p className="line-clamp-1 font-sans text-micro leading-snug text-cv-termMuted">{summary}</p>
                ) : null}
                {symbols.length > 0 ? (
                  <div className="mt-0.5 flex flex-wrap items-center gap-1" data-flash-osint-symbols title={en ? PRIMARY_SYMBOL_NOTE.en : PRIMARY_SYMBOL_NOTE.ko}>
                    {symbols.map((symbol) => (
                      <span
                        key={symbol}
                        className="border px-1 font-mono text-micro font-semibold leading-[1.35]"
                        style={{ borderColor: "rgba(148,163,184,0.45)", color: "#cbd5e1" }}
                        data-flash-osint-symbol={symbol}
                      >
                        {symbol}
                      </span>
                    ))}
                    <span className="font-mono text-micro leading-none text-cv-termMuted">{en ? "Ref · not advice" : "참고 · 권유 아님"}</span>
                  </div>
                ) : null}
                <a
                  href={row.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-0.5 inline-block font-mono text-micro font-bold text-cv-amberText hover:underline"
                  data-flash-osint-original
                >
                  {en ? "Open original ↗" : "원문 열기 ↗"}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function MicroMoveLine({
  row,
  en,
  onSelect,
}: {
  row: MicroMoveRow;
  en: boolean;
  onSelect?: (id: string) => void;
}) {
  if (row.kind === "physical") {
    return (
      <li className="font-mono text-micro leading-snug" data-flash-micromove="physical">
        <button
          type="button"
          onClick={() => onSelect?.(row.id)}
          className="flex w-full items-baseline gap-1.5 text-left hover:underline"
        >
          <span
            className="shrink-0 border px-1 font-bold tabular-nums"
            style={{ borderColor: "rgba(244,63,94,0.5)", color: "#fb7185" }}
          >
            {formatBaselineMultiple(row.multiple)}
          </span>
          <span className="shrink-0 text-cv-termMuted">{en ? "Physical" : "물리"}</span>
          <span className="min-w-0 flex-1 truncate text-cv-termText">{row.title}</span>
        </button>
      </li>
    );
  }
  return (
    <li className="font-mono text-micro leading-snug" data-flash-micromove="prediction">
      <a href={row.url} target="_blank" rel="noopener noreferrer" className="flex items-baseline gap-1.5 hover:underline">
        <span
          className="shrink-0 tabular-nums"
          style={{ color: row.change24h > 0 ? "#34d399" : "#ef4444" }}
          data-flash-micromove-change
        >
          {formatPredictionMove(row.change24h)}
        </span>
        <span className="shrink-0 tabular-nums text-cv-termMuted">{formatPredictionProbability(row.probability)}</span>
        <span className="min-w-0 flex-1 truncate text-cv-termText2">{row.question}</span>
      </a>
    </li>
  );
}
