"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSecDscaLive } from "@/components/globe/hooks/useSecDscaLive";
import { useOfficialRecordsState } from "@/hooks/useOfficialRecords";
import type { DscaFmsItem } from "@/lib/dscaFms";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import type { SecFinancialFiling } from "@/lib/secFinancials";
import type { CoreCompanyNewsItem } from "@/lib/companyNewsCore";
import type { StockTickerItem } from "@/lib/stockTickers";
import { loadStockTickers } from "@/lib/stockTickersClient";
import { formatStockClueTime } from "@/lib/stockWindowClues";
import type { EquityMoveClueItem } from "@/lib/markets/equityMoveClues";
import {
  buildEquityMoveClues,
  type EquityMoveClueBundle,
  type EquityMoveClueGroup,
} from "@/lib/markets/equityMoveClues";
import {
  DEFAULT_EQUITY_MOVE_FILTER_MODE,
  EQUITY_MOVE_CLUE_GROUP_ORDER,
  EQUITY_MOVE_FILTER_MODES,
  classifyCoreEquityMoves,
  coreEquityCompanyLabel,
  coreEquitySectorLabel,
  equityMoveBadgeLabel,
  equityMoveClueDisclaimer,
  equityMoveClueEmpty,
  equityMoveClueGroupLabel,
  equityMoveClueLoading,
  equityMoveClueNote,
  equityMoveClueTitle,
  equityMoveClueTruncatedCopy,
  equityMoveClueUnavailable,
  equityMoveEmptyMajor,
  equityMoveFailed,
  equityMoveFilterModeLabel,
  equityMoveHiddenCountCopy,
  equityMoveHorizonLabel,
  equityMoveLoading,
  equityMoveLongTermUnconfirmed,
  equityMoveMinorLabel,
  equityMovePanelTitle,
  equityMovePriceUnconfirmed,
  equityMoveThresholdNote,
  equityMoveTriggerLabel,
  filterEquityMoveRows,
  formatEquityMovePercent,
  hiddenMinorCount,
  type CoreEquityMoveRow,
  type EquityMoveClueFeedStatus,
  type EquityMoveFilterMode,
} from "@/lib/markets/equityMoveFilter";

/**
 * [기업] 탭 맨 위 — 핵심 기업 주식(방산·반도체·에너지·해운 23개사)의 「급등락 · 장기 변동 종목」 판.
 *
 * 강필성 확정 범위(2026-12-22): "단기 등락신호 무시하고 장기 등락 또는 급등락 위주로 보고 싶어"
 *  - 표시 기준: 일간 |1d| ≥ 4.0% (단기 급등락) 또는 |1m| ≥ 15.0% · |3m| ≥ 25.0% (장기 추세)
 *  - 2026-12-23 확정: 기본 화면은 「전체 보기」 — 핵심 23개사를 모두 보여 주고
 *    「주목 변동」 종목을 맨 위에 강조 배지로 올린다. 보조 토글 「주목 변동만 보기」로 좁힌다.
 *    임계치 미만 종목의 등락 배지는 「전체 보기」에서도 숨기고 「임계치 미만」만 적는다.
 *  - 임계치를 넘은 종목을 누르면 같은 시간대(72시간)에 확인된 3종 단서를 펼친다:
 *      ① 기업 뉴스 · SEC 8-K 공시  ② DoD/DSCA 공고  ③ 동시간대 지정학 이벤트
 *    없으면 「확인된 관련 기록 없음」, 그리고 「동시간대 확인된 공시·보도 · 원인 단정 아님」 고정 문구.
 *  - 값은 받은 그대로만 적는다. 1개월·3개월 이력이 없으면 「장기 이력 미확인」.
 */

const REFRESH_MS = 60_000;
const FILINGS_CLIENT_TTL_MS = 10 * 60_000;

type FilingsState = { status: "loading" | "ok" | "unavailable"; filings: SecFinancialFiling[] };
const filingsCache = new Map<string, { at: number; state: FilingsState }>();

function cachedFilings(symbol: string): FilingsState | null {
  const hit = filingsCache.get(symbol);
  return hit && Date.now() - hit.at < FILINGS_CLIENT_TTL_MS ? hit.state : null;
}

function loadFilings(symbol: string): Promise<FilingsState> {
  const params = new URLSearchParams({ ticker: symbol });
  return fetch(`/api/sec-financials?${params.toString()}`, { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) throw new Error(`http_${res.status}`);
      return (await res.json()) as { ok?: boolean; supported?: boolean; filings?: unknown };
    })
    .then((data): FilingsState => {
      if (!data || data.ok === false || data.supported === false || !Array.isArray(data.filings)) {
        return { status: "unavailable", filings: [] };
      }
      return { status: "ok", filings: data.filings as SecFinancialFiling[] };
    })
    .catch((): FilingsState => ({ status: "unavailable", filings: [] }));
}

/* ── 순수 뷰 ─────────────────────────────────────────────── */

function EquityMoveClueRow({ item, lang }: { item: EquityMoveClueItem; lang: LabelLanguage }) {
  const en = lang === "en";
  const link = safeHttpUrl(item.url);
  return (
    <li
      data-equity-clue-item
      data-equity-clue-badge-kind={item.badge}
      className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-0.5 font-mono text-micro leading-snug"
    >
      <span
        data-equity-clue-badge
        className="shrink-0 rounded-[2px] border border-sky-300/35 bg-sky-500/10 px-1 font-bold leading-none text-sky-100"
      >
        {item.badge}
      </span>
      <span className="min-w-0 flex-1 text-slate-100">
        {item.title}
        {item.detail ? <span className="ml-1 text-slate-500">· {item.detail}</span> : null}
      </span>
      <span className="shrink-0 text-slate-400">{item.source}</span>
      <time dateTime={item.publishedAt} className="shrink-0 tabular-nums text-slate-500">
        {formatStockClueTime(item.publishedAt, item.precision)}
      </time>
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          data-equity-clue-link
          className="shrink-0 text-sky-300 underline-offset-2 hover:underline"
        >
          {en ? "Open original ↗" : "원문 열기 ↗"}
        </a>
      ) : null}
    </li>
  );
}

function EquityMoveClueGroupBlock({
  group,
  lang,
}: {
  group: EquityMoveClueGroup;
  lang: LabelLanguage;
}) {
  return (
    <div
      data-equity-clue-group={group.id}
      data-equity-clue-group-status={group.status}
      className="border-t border-sky-300/10 pt-1"
    >
      <p className="flex items-baseline justify-between gap-2 font-mono text-micro font-bold leading-snug text-sky-200">
        <span>{equityMoveClueGroupLabel(group.id, lang)}</span>
        {group.items.length > 0 ? (
          <span className="tabular-nums text-slate-400">{group.items.length}</span>
        ) : null}
      </p>
      {group.items.length > 0 ? (
        <ul data-equity-clue-list className="mt-0.5">
          {group.items.map((item) => (
            <EquityMoveClueRow key={item.id} item={item} lang={lang} />
          ))}
        </ul>
      ) : group.status === "loading" ? (
        <p data-equity-clue-loading className="font-mono text-micro leading-snug text-slate-500">
          {equityMoveClueLoading(lang)}
        </p>
      ) : (
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p data-equity-clue-empty className="font-mono text-micro leading-snug text-slate-500">
            {equityMoveClueEmpty(lang)}
          </p>
          {group.status === "unavailable" ? (
            <span data-equity-clue-unavailable className="font-mono text-micro text-amber-200/80">
              {equityMoveClueUnavailable(lang)}
            </span>
          ) : null}
        </div>
      )}
      {group.truncated ? (
        <p
          data-equity-clue-truncated
          className="font-mono text-micro leading-snug text-slate-500"
        >
          {equityMoveClueTruncatedCopy(group.items.length, group.totalInWindow, lang)}
        </p>
      ) : null}
    </div>
  );
}

function EquityMoveCluesBlock({ bundle, lang }: { bundle: EquityMoveClueBundle; lang: LabelLanguage }) {
  return (
    <div
      data-equity-move-clues={bundle.ticker}
      data-equity-move-clues-total={bundle.total}
      className="mt-1.5 space-y-1.5 rounded-[2px] border border-sky-300/15 bg-slate-950/80 px-2.5 py-1.5"
    >
      <p className="flex flex-wrap items-baseline gap-x-2 font-mono text-micro font-bold uppercase tracking-[0.08em] text-sky-200">
        <span>{equityMoveClueTitle(lang)}</span>
        <span className="tabular-nums text-slate-400">{bundle.total}</span>
      </p>
      <p
        data-equity-move-clue-disclaimer
        className="font-mono text-micro font-semibold leading-snug text-amber-200"
      >
        {equityMoveClueDisclaimer(lang)}
      </p>
      {EQUITY_MOVE_CLUE_GROUP_ORDER.map((groupId) => {
        const group = bundle.groups.find((entry) => entry.id === groupId);
        return group ? <EquityMoveClueGroupBlock key={groupId} group={group} lang={lang} /> : null;
      })}
      <p data-equity-move-clue-note className="border-t border-sky-300/10 pt-1 font-mono text-micro leading-snug text-slate-500">
        {equityMoveClueNote(lang)}
      </p>
    </div>
  );
}

function moveToneClass(value: number | null): string {
  if (value == null || !Number.isFinite(value) || value === 0) return "text-slate-400";
  return value > 0 ? "text-emerald-300" : "text-rose-300";
}

function EquityMoveNumbers({ row, lang }: { row: CoreEquityMoveRow; lang: LabelLanguage }) {
  if (row.priceUnconfirmed) {
    return (
      <span data-equity-move-price-unconfirmed className="font-mono text-micro leading-none text-slate-500">
        {equityMovePriceUnconfirmed(lang)}
      </span>
    );
  }
  const { reading } = row;
  const cells: Array<{ horizon: "1d" | "1m" | "3m"; value: number | null }> = [
    { horizon: "1d", value: reading.dayPercent },
    { horizon: "1m", value: reading.monthPercent },
    { horizon: "3m", value: reading.quarterPercent },
  ];
  return (
    <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 font-mono text-micro leading-none">
      {cells.map(({ horizon, value }) => {
        const missing = value == null;
        // 1일 값이 없는 건 가격 미확인 쪽이다. 1개월·3개월 이력이 없으면 「장기 이력 미확인」으로 둔다
        const longMissing = missing && horizon !== "1d";
        return (
          <span key={horizon} className="inline-flex items-baseline gap-1">
            <span className="text-slate-500">{equityMoveHorizonLabel(horizon, lang)}</span>
            {missing ? (
              longMissing ? (
                <span data-equity-move-unconfirmed={horizon} className="text-slate-500">
                  {equityMoveLongTermUnconfirmed(lang)}
                </span>
              ) : (
                <span className="text-slate-500">—</span>
              )
            ) : (
              <span data-equity-move-value={horizon} className={`tabular-nums font-bold ${moveToneClass(value)}`}>
                {formatEquityMovePercent(value)}
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

/** 「급등락 · 장기 변동 종목」 순수 뷰 — 상태·줄·펼침을 그대로 받아 그린다 */
export function EquityMajorMovesView({
  lang,
  status,
  rows,
  mode,
  onModeChange,
  expandedTicker = null,
  onToggle,
  bundles = {},
  onRetry,
}: {
  lang: LabelLanguage;
  status: "loading" | "ready" | "failed";
  rows: readonly CoreEquityMoveRow[];
  mode: EquityMoveFilterMode;
  onModeChange?: (next: EquityMoveFilterMode) => void;
  expandedTicker?: string | null;
  onToggle?: (ticker: string) => void;
  bundles?: Readonly<Record<string, EquityMoveClueBundle>>;
  onRetry?: () => void;
}) {
  const visible = useMemo(() => filterEquityMoveRows(rows, mode), [rows, mode]);
  const hidden = hiddenMinorCount(rows);
  const majorTotal = rows.length - hidden;

  return (
    <section
      data-equity-major-moves
      data-equity-major-moves-mode={mode}
      data-equity-major-moves-status={status}
      data-equity-major-moves-major-count={majorTotal}
      aria-label={equityMovePanelTitle(lang)}
      className="shrink-0 border-b border-sky-300/10 bg-slate-950/70"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 px-4 pt-2">
        <span className="font-mono text-micro font-bold uppercase tracking-[0.16em] text-sky-300">
          {equityMovePanelTitle(lang)}
        </span>
        <span className="font-mono text-micro tabular-nums text-slate-400">{majorTotal}</span>
      </div>
      <p data-equity-move-threshold-note className="px-4 pt-0.5 font-mono text-micro leading-snug text-slate-500">
        {equityMoveThresholdNote(lang)}
      </p>
      <div
        className="flex flex-wrap gap-1 px-4 pb-1.5 pt-1.5"
        role="group"
        aria-label={equityMovePanelTitle(lang)}
        data-equity-move-mode-toggle
      >
        {EQUITY_MOVE_FILTER_MODES.map((item) => {
          const on = mode === item;
          return (
            <button
              key={item}
              type="button"
              aria-pressed={on}
              data-equity-move-mode={item}
              onClick={() => onModeChange?.(item)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-micro font-semibold transition ${
                on
                  ? "border-sky-300/45 bg-sky-400/20 text-sky-50"
                  : "border-sky-300/15 text-sky-100/65 hover:border-sky-300/35 hover:text-sky-100"
              }`}
            >
              {equityMoveFilterModeLabel(item, lang)}
            </button>
          );
        })}
      </div>

      {status === "loading" ? (
        <p data-equity-major-moves-loading className="px-4 pb-2 font-mono text-micro leading-snug text-slate-500">
          {equityMoveLoading(lang)}
        </p>
      ) : status === "failed" ? (
        <div data-equity-major-moves-failed className="px-4 pb-2">
          <p className="font-mono text-micro leading-snug text-slate-400">{equityMoveFailed(lang)}</p>
          {onRetry ? (
            <button
              type="button"
              onClick={onRetry}
              data-equity-major-moves-retry
              className="mt-1 rounded-full border border-sky-300/40 px-3 py-1 text-xs font-medium text-sky-100 transition hover:bg-sky-400/15"
            >
              {lang === "en" ? "Try again" : "다시 시도"}
            </button>
          ) : null}
        </div>
      ) : visible.length === 0 ? (
        <div data-equity-major-moves-empty-major className="px-4 pb-2">
          <p className="font-mono text-micro leading-snug text-slate-500">{equityMoveEmptyMajor(lang)}</p>
        </div>
      ) : (
        <ul data-equity-major-moves-list className="divide-y divide-sky-300/10 border-t border-sky-300/10">
          {visible.map((row) => {
            const ticker = row.company.ticker;
            const major = row.verdict.major;
            const expanded = major && expandedTicker === ticker;
            const bundle = expanded ? bundles[ticker] : undefined;
            const header = (
              <>
                <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span
                    data-equity-move-ticker
                    className="rounded-[2px] border border-sky-400/45 bg-sky-500/15 px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-sky-50"
                  >
                    {ticker}
                  </span>
                  <span className="min-w-0 truncate text-caption font-semibold leading-tight text-slate-50">
                    {coreEquityCompanyLabel(ticker, lang)}
                  </span>
                  <span className="rounded-[2px] border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-micro font-semibold leading-none text-amber-100">
                    {coreEquitySectorLabel(row.company.sector, lang)}
                  </span>
                </span>
                {major ? (
                  <span className="flex flex-wrap items-center gap-1">
                    <span
                      data-equity-move-badge="major"
                      className="rounded-[2px] border border-emerald-300/50 bg-emerald-500/15 px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-emerald-100"
                    >
                      {equityMoveBadgeLabel(lang)}
                    </span>
                    {row.verdict.triggers.map((horizon) => (
                      <span
                        key={horizon}
                        data-equity-move-trigger={horizon}
                        className="rounded-[2px] border border-amber-300/40 bg-amber-500/10 px-1.5 py-0.5 font-mono text-micro font-semibold leading-none text-amber-100"
                      >
                        {equityMoveTriggerLabel(horizon, lang)}
                      </span>
                    ))}
                  </span>
                ) : null}
                {major ? (
                  <EquityMoveNumbers row={row} lang={lang} />
                ) : (
                  <span className="flex flex-wrap items-baseline gap-x-2">
                    <span
                      data-equity-move-minor
                      className="font-mono text-micro leading-none text-slate-500"
                    >
                      {equityMoveMinorLabel(lang)}
                    </span>
                    {row.verdict.longTermUnconfirmed && !row.priceUnconfirmed ? (
                      <span
                        data-equity-move-unconfirmed="long"
                        className="font-mono text-micro leading-none text-slate-500"
                      >
                        {equityMoveLongTermUnconfirmed(lang)}
                      </span>
                    ) : null}
                  </span>
                )}
              </>
            );
            return (
              <li
                key={ticker}
                data-equity-move-row={ticker}
                data-equity-move-major={major ? "1" : "0"}
                data-equity-move-sector={row.company.sector}
                data-equity-move-expanded={expanded ? "1" : undefined}
                className="px-3 py-1.5"
              >
                {major ? (
                  <button
                    type="button"
                    onClick={() => onToggle?.(ticker)}
                    aria-expanded={expanded}
                    data-equity-move-toggle={ticker}
                    className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 text-left transition-colors hover:text-sky-50"
                  >
                    {header}
                    <span aria-hidden className="ml-auto shrink-0 font-mono text-micro text-slate-500">
                      {expanded ? "▾" : "▸"}
                    </span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1" data-equity-move-minor-row>
                    {header}
                  </div>
                )}
                {expanded ? (
                  bundle ? (
                    <EquityMoveCluesBlock bundle={bundle} lang={lang} />
                  ) : (
                    <p
                      data-equity-move-clues-loading={ticker}
                      className="mt-1.5 font-mono text-micro leading-snug text-slate-500"
                    >
                      {equityMoveClueLoading(lang)}
                    </p>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {status === "ready" && mode === "major" && hidden > 0 ? (
        <p
          data-equity-major-moves-hidden
          className="border-t border-sky-300/10 px-4 py-1 font-mono text-micro leading-snug text-slate-500"
        >
          {equityMoveHiddenCountCopy(hidden, rows.length, lang)}
        </p>
      ) : null}
    </section>
  );
}

/* ── 실데이터 판 ─────────────────────────────────────────── */

function feedStatusOf(kind: "loading" | "ok" | "error" | "unavailable" | undefined): EquityMoveClueFeedStatus {
  if (!kind) return "unavailable";
  if (kind === "ok") return "ok";
  if (kind === "loading") return "loading";
  return "unavailable";
}

export function EquityMajorMovesPanel({
  lang,
  active,
  coreNews,
  coreNewsStatus,
  newsStream,
  newsStreamStatus,
}: {
  lang: LabelLanguage;
  active: boolean;
  coreNews: readonly CoreCompanyNewsItem[];
  coreNewsStatus: "loading" | "ready" | "failed";
  newsStream: readonly NewsStreamItem[];
  newsStreamStatus: "loading" | "ready" | "failed";
}) {
  const [tickers, setTickers] = useState<StockTickerItem[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [mode, setMode] = useState<EquityMoveFilterMode>(DEFAULT_EQUITY_MOVE_FILTER_MODE);
  const [expandedTicker, setExpandedTicker] = useState<string | null>(null);
  const [filingsByTicker, setFilingsByTicker] = useState<Record<string, FilingsState>>({});
  const [reloadKey, setReloadKey] = useState(0);
  const inflightRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!active) return undefined;
    let alive = true;
    const pull = () => {
      void loadStockTickers()
        .then((snapshot) => {
          if (!alive) return;
          setTickers(snapshot.tickers);
          setStatus("ready");
        })
        .catch(() => {
          if (!alive) return;
          setStatus((prev) => (prev === "ready" ? prev : "failed"));
        });
    };
    pull();
    const timer = window.setInterval(pull, REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [active, reloadKey]);

  const rows = useMemo(() => classifyCoreEquityMoves(tickers), [tickers]);

  // 1등급 공식 원문(국방부 계약 포함) · DSCA FMS — 시트가 열려 있을 때만.
  // 이미 받아 둔 캐시를 다른 판과 나눠 쓰고, 실패하면 0건으로 채우지 않고 「미확인」으로 둔다.
  const official = useOfficialRecordsState(active);
  const { dsca } = useSecDscaLive(active);
  const officialRecords = official.records;
  const dscaItems = useMemo<readonly DscaFmsItem[]>(
    () => (dsca.kind === "ok" ? dsca.payload.items : []),
    [dsca],
  );

  const toggleRow = useCallback(
    (ticker: string) => {
      const symbol = ticker.trim().toUpperCase();
      setExpandedTicker((prev) => (prev === symbol ? null : symbol));
      const cached = cachedFilings(symbol);
      if (cached || inflightRef.current.has(symbol)) return;
      inflightRef.current.add(symbol);
      setFilingsByTicker((prev) => ({
        ...prev,
        [symbol]: { status: "loading", filings: [] },
      }));
      void loadFilings(symbol).then((state) => {
        inflightRef.current.delete(symbol);
        filingsCache.set(symbol, { at: Date.now(), state });
        setFilingsByTicker((prev) => ({ ...prev, [symbol]: state }));
      });
    },
    [],
  );

  const newsStatus: EquityMoveClueFeedStatus =
    coreNewsStatus === "ready" ? "ok" : coreNewsStatus === "loading" ? "loading" : "unavailable";
  const streamStatus: EquityMoveClueFeedStatus =
    newsStreamStatus === "ready" ? "ok" : newsStreamStatus === "loading" ? "loading" : "unavailable";

  const bundles = useMemo<Record<string, EquityMoveClueBundle>>(() => {
    if (!expandedTicker) return {};
    const row = rows.find((entry) => entry.company.ticker === expandedTicker);
    if (!row) return {};
    const filingsState = filingsByTicker[expandedTicker];
    const tickerNews = coreNews.filter((item) => item.ticker === expandedTicker);
    const bundle = buildEquityMoveClues({
      ticker: expandedTicker,
      sector: row.company.sector,
      companyName: row.company.name,
      lang,
      filings: filingsState?.status === "ok" ? filingsState.filings : [],
      news: tickerNews,
      officialRecords,
      dscaItems,
      newsStream,
      now: Date.now(),
      statuses: {
        filings: filingsState?.status === "ok" ? "ok" : filingsState?.status === "loading" ? "loading" : "unavailable",
        news: newsStatus,
        officialRecords: feedStatusOf(official.status),
        dsca: dsca.kind === "ok" ? "ok" : dsca.kind === "loading" ? "loading" : "unavailable",
        newsStream: streamStatus,
      },
    });
    return { [expandedTicker]: bundle };
  }, [
    expandedTicker,
    rows,
    filingsByTicker,
    coreNews,
    newsStatus,
    officialRecords,
    official.status,
    dsca,
    dscaItems,
    newsStream,
    streamStatus,
    lang,
  ]);

  const retry = useCallback(() => {
    setStatus("loading");
    setReloadKey((key) => key + 1);
  }, []);

  return (
    <EquityMajorMovesView
      lang={lang}
      status={status}
      rows={rows}
      mode={mode}
      onModeChange={setMode}
      expandedTicker={expandedTicker}
      onToggle={toggleRow}
      bundles={bundles}
      onRetry={retry}
    />
  );
}

/** [기업] 탭 안에서 쓰는 버전 — [기업] 뉴스 목록 바로 위에 놓는다 */
export default EquityMajorMovesPanel;
