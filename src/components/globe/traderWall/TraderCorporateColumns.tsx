"use client";

import { memo, useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import { flashVerdictHint, flashVerdictLabel, type FlashVerdict } from "@/lib/news/flashVerdict";
import {
  corporateEventLabel,
  gradeCorporateFlash,
  type CorporateFlashEntry,
  type CorporateImpactGrade,
} from "@/lib/corporateFlashModel";
import { sp500ByYahoo, sp500SectorLabel, sp500ShortName } from "@/lib/sp500";
import type { Sp500Quote } from "@/lib/sp500Treemap";
import { formatMarketCap } from "@/lib/traderTreemap";
import {
  formatWallChangePct,
  formatWallNewsAgo,
  formatWallPrice,
  shouldPollTraderWall,
  wallQuoteTone,
  type TraderWallNewsItem,
} from "@/lib/traderWall";
import { useTraderCardArrival } from "@/components/globe/traderWall/useTraderCardArrival";
import { useCorporateReactionBars } from "@/components/globe/traderWall/useCorporateReactionBars";
import { formatReactionValue } from "@/lib/flashReaction";
import { computeCorporateReaction, pickCorporateReactionSymbols } from "@/lib/corporateReaction";

/**
 * 트레이더 월 기업 칼럼 두 조각(2026-12-27 필성 지시).
 *
 *  - `TraderCorporateFlash`(좌측): 「시장 전체에 영향을 줄 만한 기업 속보」. `/api/corporate-flash`가 고른 S&P 500 기업 기사에
 *    시장 영향 등급(A·B·C — 히트맵 시가총액으로 계산한 지수 비중 × 사건 갈래)과 사이트 공용 보도 판정(확인·유력·단독 보도)을 단다.
 *    줄을 누르면 하단 「원문」 탭, 티커 칩을 누르면 그 종목을 고른다.
 *  - `TraderCompanyNews`(우측): 히트맵에서 고른 종목의 「관련 기업 소식」 — 기존 `/api/company-news`(Google News RSS → Bing News RSS,
 *    확인 매체만·투자 권유 제목 제외)를 그대로 쓴다. 고른 종목이 없으면 지수에 가장 크게 기여한 종목을 연다.
 *  생김새는 IBM Carbon 터미널 말투(불투명 먹색·2px 모서리·1px 선·등폭 숫자). 매매 권유 문구 없음.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

export const CORPORATE_FLASH_POLL_MS = 90_000;
const PENDING_RETRY_MS = 8_000;

export type CorporateFlashState = {
  items: readonly CorporateFlashEntry[];
  status: "loading" | "ready" | "failed";
};

export function useCorporateFlash(active: boolean, hidden: boolean, lang: LabelLanguage): CorporateFlashState {
  const [state, setState] = useState<CorporateFlashState>({ items: [], status: "loading" });
  useEffect(() => {
    if (!active || hidden) return undefined;
    let cancelled = false;
    let timer: number | null = null;
    let retry: number | null = null;
    let inflight: AbortController | null = null;
    const visible = () => shouldPollTraderWall(active, hidden, typeof document === "undefined" ? undefined : document.visibilityState);
    const run = async () => {
      if (cancelled || !visible()) return;
      inflight?.abort();
      const ac = new AbortController();
      inflight = ac;
      try {
        const res = await fetch(`/api/corporate-flash?lang=${lang === "en" ? "en" : "ko"}`, {
          signal: ac.signal,
          headers: { accept: "application/json" },
        });
        const payload = (await res.json()) as { items?: CorporateFlashEntry[]; pending?: boolean } | null;
        if (cancelled || ac.signal.aborted) return;
        const items = Array.isArray(payload?.items) ? payload.items : [];
        if (payload?.pending && items.length === 0) {
          if (retry !== null) window.clearTimeout(retry);
          retry = window.setTimeout(() => void run(), PENDING_RETRY_MS);
          return;
        }
        setState({ items, status: res.ok ? "ready" : "failed" });
      } catch (error) {
        if (cancelled || (error instanceof Error && error.name === "AbortError")) return;
        setState((prev) => ({ ...prev, status: prev.items.length > 0 ? prev.status : "failed" }));
      }
    };
    const onVisibility = () => {
      if (visible()) void run();
    };
    if (visible()) void run();
    timer = window.setInterval(() => void run(), CORPORATE_FLASH_POLL_MS);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      if (retry !== null) window.clearTimeout(retry);
      inflight?.abort();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, hidden, lang]);
  return state;
}

/** 기업 속보 → 하단 「원문」 탭이 받는 뉴스 한 건 */
export function corporateFlashToNewsItem(entry: CorporateFlashEntry): TraderWallNewsItem {
  const at = Date.parse(entry.pubDate);
  const raw: NewsStreamItem = {
    id: entry.id,
    title: entry.titleOriginal,
    titleKo: entry.title !== entry.titleOriginal ? entry.title : undefined,
    link: entry.link,
    source: entry.source,
    publisher: entry.source,
    pubDate: entry.pubDate,
    theater: "global",
    trustTier: entry.trustTier,
    summary: entry.summary ?? undefined,
    feedTopic: "economy",
  };
  return {
    id: entry.id,
    title: entry.title,
    titleOriginal: entry.titleOriginal,
    source: entry.source,
    publisher: entry.source,
    link: entry.link,
    pubDate: entry.pubDate,
    at: Number.isFinite(at) ? at : null,
    summary: entry.summary,
    bodyKo: null,
    trustTier: entry.trustTier,
    macroCategory: null,
    macroCategoryLabel: null,
    econGenre: null,
    raw,
  };
}

const GRADE_CLASS: Record<CorporateImpactGrade, string> = {
  A: "border-cv-down bg-cv-down/20 text-cv-termText",
  B: "border-cv-amber/70 bg-cv-amber/10 text-cv-amberText",
  C: "border-cv-termLine bg-cv-termPanel text-cv-termText2",
};

const VERDICT_CLASS: Record<FlashVerdict, string> = {
  confirmed: "border-cv-up/60 text-cv-up",
  likely: "border-cv-amber/60 text-cv-amberText",
  solo: "border-cv-termLine text-cv-termText2",
  nodata: "border-cv-termLine text-cv-termMuted",
};

function gradeHint(grade: CorporateImpactGrade, en: boolean): string {
  if (grade === "A")
    return en
      ? "A — market-wide: a broad-impact event at a large-cap, or a major event at a top-weight name"
      : "A — 시장 전체: 대형주의 파급 사건이거나 지수 상위 종목의 주요 사건";
  if (grade === "B")
    return en ? "B — large-cap or major event" : "B — 대형주이거나 주요 사건";
  return en ? "C — company-level" : "C — 개별 기업 수준";
}

export const TraderCorporateFlash = memo(function TraderCorporateFlash({
  lang,
  state,
  quotes,
  totalCap,
  onOpenDetail,
  onSelectSymbol,
  compact = false,
  active = true,
  hidden = false,
}: {
  lang: LabelLanguage;
  state: CorporateFlashState;
  quotes: ReadonlyMap<string, Sp500Quote>;
  totalCap: number;
  onOpenDetail: (item: TraderWallNewsItem) => void;
  onSelectSymbol: (symbol: string) => void;
  /** 모바일 — 등급·종목 칩의 터치 영역을 키운다(PC는 그대로) */
  compact?: boolean;
  /** 월이 보이는 동안만 발표 이후 변동용 봉을 받는다 */
  active?: boolean;
  hidden?: boolean;
}) {
  const en = lang === "en";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const rows = useMemo(() => {
    const weightOf = (symbol: string) => {
      const cap = quotes.get(symbol)?.marketCap;
      return cap != null && totalCap > 0 ? cap / totalCap : null;
    };
    const order: Record<CorporateImpactGrade, number> = { A: 0, B: 1, C: 2 };
    return state.items
      .map((entry) => ({ entry, ...gradeCorporateFlash(entry, weightOf) }))
      .sort(
        (a, b) =>
          order[a.grade] - order[b.grade] ||
          (Date.parse(b.entry.pubDate) || 0) - (Date.parse(a.entry.pubDate) || 0),
      )
      .slice(0, 12);
  }, [state.items, quotes, totalCap]);

  /** 좌측 기업 속보 카드 id — 90초 폴링으로 새 기사가 들어온 것만 흰 깜빡임 → 적재 모션(초기 로드 0건) */
  const flashIds = useMemo(() => rows.map(({ entry }) => entry.id), [rows]);
  const arriving = useTraderCardArrival(flashIds);

  /** 발표 이후 변동 — 15분~6시간 지난 기사의 대표 종목만 15분 봉을 받는다(최대 6종목, 2분 간격) */
  const reactionSymbols = useMemo(
    () =>
      pickCorporateReactionSymbols(
        rows.map(({ entry }) => ({ pubAt: Date.parse(entry.pubDate) || null, symbol: entry.symbols[0] })),
        now,
      ),
    [rows, now],
  );
  const reactionBars = useCorporateReactionBars(reactionSymbols, active, hidden);

  return (
    <section data-trader-corporate-flash aria-label={en ? "Corporate flash — market impact" : "기업 속보 · 시장 영향"} className="flex min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-1.5 border-b border-cv-termLine pb-1">
        <span aria-hidden className="inline-block h-2 w-2 rounded-[1px] bg-cv-down" />
        <h2 className="font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-termText">
          {en ? "Corporate flash" : "기업 속보"}
        </h2>
        <span className="font-mono text-micro text-cv-termMuted">{en ? "· market impact" : "· 시장 영향"}</span>
        <span
          className="ml-auto font-mono text-micro text-cv-termMuted"
          title={
            en
              ? "Impact grade = index weight (market cap) × event type. Report grade = independent vetted outlets."
              : "영향 등급 = 지수 비중(시가총액) × 사건 갈래. 보도 판정 = 확인된 독립 매체 수."
          }
        >
          A·B·C
        </span>
      </header>
      {rows.length === 0 ? (
        <p className="py-2 font-mono text-micro leading-snug text-cv-termMuted">
          {state.status === "loading"
            ? en
              ? "Collecting S&P 500 company news…"
              : "S&P 500 기업 기사 모으는 중…"
            : state.status === "failed"
              ? en
                ? "Corporate news unavailable — unverified"
                : "기업 속보를 받지 못했습니다 — 미확인"
              : en
                ? "No S&P 500 company news in the last 48h"
                : "최근 48시간 S&P 500 기업 기사 없음"}
        </p>
      ) : (
        <ol className="min-h-0 flex-1 divide-y divide-cv-termLine/60 overflow-y-auto">
          {rows.map(({ entry, grade, weight }) => {
            const at = Date.parse(entry.pubDate);
            const lead = entry.symbols[0]!;
            const reaction = computeCorporateReaction(lead, Number.isFinite(at) ? at : null, reactionBars.get(lead), now);
            const leadName = sp500ByYahoo(lead)?.symbol ?? lead;
            return (
              <li
                key={entry.id}
                data-corporate-flash-row
                data-corporate-grade={grade}
                data-corporate-verdict={entry.verdict}
                data-trader-card-arrive={arriving.has(entry.id) ? "1" : undefined}
                className={`relative py-1 ${arriving.has(entry.id) ? "cv-trader-card-arrive" : ""}`}
              >
                <div className="flex flex-wrap items-center gap-1">
                  <span
                    data-corporate-grade-chip
                    title={`${gradeHint(grade, en)}${weight != null ? ` · ${en ? "weight" : "비중"} ${(weight * 100).toFixed(2)}%` : ""}`}
                    className={`inline-flex items-center justify-center rounded-[1px] border font-mono font-bold leading-none ${compact ? "h-6 min-w-[1.5rem] px-1 text-meta" : "h-4 min-w-[1rem] px-0.5 text-micro"} ${GRADE_CLASS[grade]}`}
                  >
                    {grade}
                  </span>
                  <span
                    data-corporate-verdict-chip
                    title={`${flashVerdictHint(entry.verdict, en ? "en" : "ko")}${
                      entry.verdictSources.length > 0 ? ` · ${entry.verdictSources.join(", ")}` : ""
                    }`}
                    className={`rounded-[1px] border font-mono leading-tight ${compact ? "px-1.5 py-0.5 text-meta" : "px-1 text-micro"} ${VERDICT_CLASS[entry.verdict]}`}
                  >
                    {flashVerdictLabel(entry.verdict, en ? "en" : "ko")}
                    {entry.independentCount > 1 ? ` ${entry.independentCount}` : ""}
                  </span>
                  <span className="font-mono text-micro text-cv-termMuted">{corporateEventLabel(entry.kind, en ? "en" : "ko")}</span>
                  <span className="ml-auto font-mono text-micro tabular-nums text-cv-termMuted">
                    {formatWallNewsAgo(Number.isFinite(at) ? at : null, now, lang)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDetail(corporateFlashToNewsItem(entry))}
                  title={`${entry.titleOriginal} — ${entry.source}`}
                  className={`mt-0.5 block w-full text-left font-mono text-micro leading-snug text-cv-termText hover:text-cv-amberText ${compact ? "min-h-9 py-0.5" : ""} ${FOCUS_RING}`}
                >
                  <span className="line-clamp-2">{entry.title}</span>
                </button>
                {reaction.state === "pending" ? (
                  <p data-corporate-reaction="pending" className="mt-0.5 font-mono text-micro text-cv-termMuted">
                    {en ? `Since publication · tallying (${leadName})` : `발표 이후 · 집계 중 (${leadName})`}
                  </p>
                ) : reaction.state === "ready" ? (
                  <p
                    data-corporate-reaction="ready"
                    title={
                      en
                        ? "Change from the last 15-minute bar closed before publication to the last bar closed after it. Cause not checked."
                        : "기사 시각 전에 닫힌 마지막 15분 봉에서 그 뒤 닫힌 마지막 봉까지의 변동. 원인은 확인하지 않음."
                    }
                    className="mt-0.5 font-mono text-micro tabular-nums text-cv-termMuted"
                  >
                    {en ? `Since publication · ~${reaction.minutes} min` : `발표 이후 약 ${reaction.minutes}분`}{" "}
                    <span className="text-cv-termText">{leadName}</span>{" "}
                    <span className={reaction.value > 0 ? "text-cv-up" : reaction.value < 0 ? "text-cv-down" : "text-cv-termMuted"}>
                      {formatReactionValue({ symbol: lead, kind: "pct", value: reaction.value, minutes: reaction.minutes })}
                    </span>
                    <span> · {en ? "cause not checked" : "원인 미확인"}</span>
                  </p>
                ) : null}
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  {entry.symbols.map((symbol) => {
                    const quote = quotes.get(symbol);
                    const tone = wallQuoteTone(quote?.changePercent ?? null);
                    const display = sp500ByYahoo(symbol)?.symbol ?? symbol;
                    return (
                      <button
                        key={symbol}
                        type="button"
                        data-corporate-ticker={display}
                        onClick={() => onSelectSymbol(symbol)}
                        className={`rounded-[1px] border border-cv-termLine bg-cv-termPanel font-mono tabular-nums hover:border-cv-amber/60 ${compact ? "min-h-9 px-2 py-1 text-meta" : "px-1 text-micro"} leading-tight ${FOCUS_RING} ${
                          symbol === lead ? "font-bold" : ""
                        }`}
                      >
                        <span className="text-cv-termText">{display}</span>{" "}
                        <span className={tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted"}>
                          {formatWallChangePct(quote?.changePercent ?? null)}
                        </span>
                      </button>
                    );
                  })}
                  <span className="truncate font-mono text-micro text-cv-termMuted">· {entry.source}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
});

/* ── 관련 기업 소식(우측) ─────────────────────────────────────── */

type CompanyNewsItem = { id: string; title: string; source: string; tier: 1 | 2 | 3; publishedAt: string | null; link: string };

type CompanyNewsState = {
  symbol: string | null;
  status: "idle" | "loading" | "ready" | "failed";
  items: CompanyNewsItem[];
};

export const TraderCompanyNews = memo(function TraderCompanyNews({
  lang,
  symbol,
  quote,
  active,
  autoPicked,
  compact = false,
}: {
  lang: LabelLanguage;
  /** Yahoo 심볼 */
  symbol: string | null;
  quote: Sp500Quote | undefined;
  active: boolean;
  /** 사용자가 고르지 않아 지수 기여 1위 종목을 연 경우 */
  autoPicked: boolean;
  /** 모바일 — 기사 링크의 터치 영역을 키운다(PC는 그대로) */
  compact?: boolean;
}) {
  const en = lang === "en";
  const row = symbol ? sp500ByYahoo(symbol) : undefined;
  const [state, setState] = useState<CompanyNewsState>({ symbol: null, status: "idle", items: [] });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!active || !row) return undefined;
    const ac = new AbortController();
    setState({ symbol: row.yahoo, status: "loading", items: [] });
    setNow(Date.now());
    // 회사 이름은 「(Class A)」 같은 꼬리를 뗀 짧은 이름 — 기존 라우트가 이 이름으로 RSS를 검색한다
    const url = `/api/company-news?ticker=${encodeURIComponent(row.symbol)}&name=${encodeURIComponent(sp500ShortName(row.name))}`;
    fetch(url, { signal: ac.signal, headers: { accept: "application/json" } })
      .then((res) => res.json().then((payload) => ({ res, payload })))
      .then(({ res, payload }: { res: Response; payload: { items?: CompanyNewsItem[]; ok?: boolean } | null }) => {
        if (ac.signal.aborted) return;
        const items = Array.isArray(payload?.items) ? payload.items : [];
        setState({ symbol: row.yahoo, status: res.ok && payload?.ok !== false ? "ready" : "failed", items });
      })
      .catch((error: unknown) => {
        if (ac.signal.aborted || (error instanceof Error && error.name === "AbortError")) return;
        setState({ symbol: row.yahoo, status: "failed", items: [] });
      });
    return () => ac.abort();
  }, [active, row]);

  const tone = wallQuoteTone(quote?.changePercent ?? null);
  const shown = state.symbol === row?.yahoo ? state : { symbol: null, status: "loading" as const, items: [] };

  return (
    <section data-trader-company-news={row?.symbol ?? ""} aria-label={en ? "Company news" : "관련 기업 소식"} className="flex min-h-0 flex-col">
      <header className="flex shrink-0 items-center gap-1.5">
        <h2 className="font-mono text-micro font-bold uppercase tracking-[0.1em] text-cv-amberText">
          # {en ? "Company news" : "관련 기업 소식"}
        </h2>
        {autoPicked ? (
          <span className="font-mono text-micro text-cv-termMuted">{en ? "· top index mover" : "· 지수 기여 1위"}</span>
        ) : null}
      </header>
      {!row ? (
        <p className="py-1 font-mono text-micro leading-snug text-cv-termMuted">
          {en ? "Pick a heatmap tile to load its company news." : "히트맵 종목을 누르면 그 회사 소식이 뜹니다."}
        </p>
      ) : (
        <>
          <div className="mt-1 rounded-[2px] border border-cv-termLine bg-cv-termPanel px-1.5 py-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate font-mono text-meta font-bold text-cv-termText">
                {row.symbol} <span className="text-micro font-normal text-cv-termText2">{sp500ShortName(row.name)}</span>
              </span>
              <span className={`shrink-0 font-mono text-micro font-bold tabular-nums ${tone === "up" ? "text-cv-up" : tone === "down" ? "text-cv-down" : "text-cv-termMuted"}`}>
                {formatWallChangePct(quote?.changePercent ?? null)}
              </span>
            </div>
            <div className="mt-0.5 flex items-baseline justify-between gap-2 font-mono text-micro text-cv-termMuted">
              <span className="truncate">
                {sp500SectorLabel(row.sector, en ? "en" : "ko")} · {row.industry}
              </span>
              <span className="shrink-0 tabular-nums text-cv-termText2">
                {quote?.price != null ? formatWallPrice(quote.price) : "—"} · {formatMarketCap(quote?.marketCap ?? null)}
              </span>
            </div>
          </div>
          {shown.status === "loading" ? (
            <p className="py-1 font-mono text-micro text-cv-termMuted">{en ? "Loading RSS…" : "RSS 받는 중…"}</p>
          ) : shown.items.length === 0 ? (
            <p className="py-1 font-mono text-micro leading-snug text-cv-termMuted">
              {shown.status === "failed"
                ? en
                  ? "Company RSS unavailable — unverified"
                  : "기업 RSS를 받지 못했습니다 — 미확인"
                : en
                  ? "No vetted company news found"
                  : "확인된 최신 기업 뉴스 없음"}
            </p>
          ) : (
            <ul className="mt-1 divide-y divide-cv-termLine/60">
              {shown.items.map((item) => {
                const at = item.publishedAt ? Date.parse(item.publishedAt) : NaN;
                return (
                  <li key={item.id} data-company-news-item className="py-1">
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`${item.title} — ${item.source}`}
                      className={`block font-mono text-micro leading-snug text-cv-termText hover:text-cv-amberText ${compact ? "min-h-9 py-1" : ""} ${FOCUS_RING}`}
                    >
                      <span className="line-clamp-2">{item.title}</span>
                    </a>
                    <span className="mt-0.5 flex items-center gap-1 font-mono text-micro text-cv-termMuted">
                      <span className="rounded-[1px] border border-cv-termLine px-0.5 leading-tight">T{item.tier}</span>
                      <span className="truncate">{item.source}</span>
                      <span className="ml-auto shrink-0 tabular-nums">{formatWallNewsAgo(Number.isFinite(at) ? at : null, now, lang)}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted">
            {en ? "Google News · Bing News RSS · vetted outlets only" : "Google News · Bing News RSS · 확인 매체만"}
          </p>
        </>
      )}
    </section>
  );
});
