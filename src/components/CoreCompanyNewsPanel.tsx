"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { useLocale } from "@/contexts/LocaleContext";
import { useLocalizedTextMap } from "@/hooks/useLocalizedTextMap";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import { IntelChipSkeletonRow, PanelSkeletonLines } from "@/components/PanelSkeletons";
import { EquityMajorMovesPanel } from "@/components/EquityMajorMovesPanel";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  CORE_SECTOR_ORDER,
  coreCompanyLabel,
  coreNewsSectorCounts,
  coreSectorLabel,
  filterCoreNewsBySector,
  formatCoreNewsDate,
  type CoreCompanyNewsItem,
  type CoreCompanyNewsPayload,
  type CoreSectorFilter,
} from "@/lib/companyNewsCore";

/**
 * 하단 「속보 피드」 확장 창 [기업] 탭 — 핵심 섹터(방산·반도체·에너지·해운) 상장사 뉴스.
 *
 * - 기본 「속보 피드」에는 끼어들지 않는다. 이 탭을 골랐을 때만 `/api/company-news/core`를
 *   한 번 부르고, 응답이 없거나 실패하면 값을 지어내지 않고 빈·실패 상태를 그대로 보여 준다.
 * - 줄 전체가 원문 기사 새 탭 링크다(스크립트 스킴·빈 주소는 링크를 만들지 않는다).
 * - 한글 화면에서는 기존 클라이언트 번역 맵(useLocalizedTextMap)으로 제목만 번역한다.
 *   영문 화면은 원문 제목 그대로 둔다.
 */

export type CoreCompanyNewsStatus = "loading" | "ready" | "failed";

export function CoreCompanyNewsRow({
  item,
  lang,
  title,
  nowMs,
}: {
  item: CoreCompanyNewsItem;
  lang: LabelLanguage;
  title: string;
  nowMs: number;
}) {
  const { t } = useLocale();
  const en = lang === "en";
  const safeLink = safeHttpUrl(item.link);
  const sectorText = coreSectorLabel(item.sector, en ? "en" : "ko");
  const company = coreCompanyLabel(item.ticker, en ? "en" : "ko");
  const date = formatCoreNewsDate(item.publishedAt, en ? "en" : "ko", nowMs);
  const rowGrid =
    "grid w-full grid-cols-[5.6rem_minmax(0,1fr)] items-start gap-x-2 px-3 py-2 text-left transition-colors hover:bg-white/5";
  const body = (
    <>
      <span className="flex min-w-0 flex-col items-start gap-1">
        <span
          data-core-company-news-ticker
          className="rounded-[2px] border border-sky-400/45 bg-sky-500/15 px-1.5 py-0.5 font-mono text-micro font-bold leading-none text-sky-50"
        >
          {item.ticker}
        </span>
        <span
          data-core-company-news-sector={item.sector}
          className="rounded-[2px] border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-micro font-semibold leading-none text-amber-100"
        >
          {sectorText}
        </span>
      </span>
      <span className="min-w-0">
        <span className="line-clamp-2 block font-news-headline text-sm font-bold leading-5 text-slate-50">
          {title}
        </span>
        <span
          data-core-company-news-meta
          className="mt-0.5 block truncate text-micro leading-4 text-slate-500"
        >
          {company} · {item.source}
          {date ? ` · ${date}` : ""}
        </span>
      </span>
    </>
  );
  return (
    <li
      data-core-company-news-row
      data-core-company-news-row-ticker={item.ticker}
      data-core-company-news-row-sector={item.sector}
      className="relative"
    >
      {safeLink ? (
        <a
          href={safeLink}
          target="_blank"
          rel="noopener noreferrer"
          title={t("coreCompanyNewsOpenAria")}
          data-core-company-news-link
          className={rowGrid}
        >
          {body}
        </a>
      ) : (
        <div className={rowGrid}>{body}</div>
      )}
    </li>
  );
}

/** [기업] 탭 순수 뷰 — 상태·섹터 필터·목록을 그대로 받아 그린다 */
export function CoreCompanyNewsList({
  lang,
  status,
  items,
  fetchedAt,
  sector,
  onSectorChange,
  onRetry,
  movesSlot,
}: {
  lang: LabelLanguage;
  status: CoreCompanyNewsStatus;
  items: readonly CoreCompanyNewsItem[];
  /** 응답 받은 시각 — 상대 시간(방금/N시간 전)의 기준으로 쓴다 */
  fetchedAt: string | null;
  sector: CoreSectorFilter;
  onSectorChange: (next: CoreSectorFilter) => void;
  onRetry?: () => void;
  /** 목록 맨 위에 끼워지는 「급등락 · 장기 변동 종목」 판(실데이터 판이 넘긴다) */
  movesSlot?: ReactNode;
}) {
  const { t } = useLocale();
  const en = lang === "en";
  const counts = useMemo(() => coreNewsSectorCounts(items), [items]);
  const visible = useMemo(() => filterCoreNewsBySector(items, sector), [items, sector]);
  const localizeEntries = useMemo(() => {
    if (en) return [];
    return visible.map((item) => ({ key: `core:${item.id}`, text: item.title }));
  }, [visible, en]);
  const localizedMap = useLocalizedTextMap(localizeEntries, en ? "en" : "ko");
  const nowMs = useMemo(() => {
    const parsed = fetchedAt ? Date.parse(fetchedAt) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : 0;
  }, [fetchedAt]);
  const filters: CoreSectorFilter[] = ["all", ...CORE_SECTOR_ORDER];

  return (
    <div
      data-core-company-news-panel
      data-core-company-news-status={status}
      className="flex min-h-0 flex-1 flex-col"
    >
      {movesSlot}
      <div className="shrink-0 border-b border-sky-300/10 px-4 py-2">
        <p className="text-meta leading-snug text-sky-100/65">{t("coreCompanyNewsHint")}</p>
      </div>
      <div
        className="flex shrink-0 gap-1 overflow-x-auto border-b border-sky-300/10 px-4 py-2"
        role="tablist"
        aria-label={t("coreCompanyNewsSectorFilterAria")}
      >
        {filters.map((id) => {
          const on = sector === id;
          const count = counts[id];
          const label = id === "all" ? t("coreCompanySectorAll") : coreSectorLabel(id, en ? "en" : "ko");
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={on}
              data-core-company-news-filter={id}
              disabled={status === "ready" && id !== "all" && count === 0}
              onClick={() => onSectorChange(id)}
              className={`shrink-0 rounded-full border px-2.5 py-1 text-micro font-semibold transition disabled:opacity-45 ${
                on
                  ? "border-sky-300/45 bg-sky-400/20 text-sky-50"
                  : "border-sky-300/15 text-sky-100/65 hover:border-sky-300/35 hover:text-sky-100"
              }`}
            >
              {label}
              {count > 0 ? <span className="ml-1 text-micro opacity-70">{count}</span> : null}
            </button>
          );
        })}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-700/60 bg-slate-950/95 px-3 py-1.5">
        <p
          data-core-company-news-label
          className="font-mono text-micro font-bold uppercase tracking-[0.16em] text-sky-300"
        >
          {t("intelSheetCorporate")}
        </p>
        <p className="font-mono text-micro tabular-nums text-slate-400">
          {visible.length}
          {t("itemsCount")}
        </p>
      </div>
      <div className="intel-scroll-y min-h-0 flex-1 bg-slate-950/95 py-1">
        {status === "loading" ? (
          <div className="mx-3 space-y-3 py-2" aria-busy data-core-company-news-loading>
            <IntelChipSkeletonRow count={3} />
            <PanelSkeletonLines rows={5} />
            <p className="text-center text-sm text-slate-500">{t("coreCompanyNewsLoading")}</p>
          </div>
        ) : status === "failed" ? (
          <div className="px-4 py-8" data-core-company-news-error>
            <p className="text-center text-sm text-slate-400">{t("coreCompanyNewsFailed")}</p>
            {onRetry ? (
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  onClick={onRetry}
                  data-core-company-news-retry
                  className="rounded-full border border-sky-300/40 px-3 py-1.5 text-xs font-medium text-sky-100 transition hover:bg-sky-400/15"
                >
                  {t("coreCompanyNewsRetry")}
                </button>
              </div>
            ) : null}
          </div>
        ) : items.length === 0 || visible.length === 0 ? (
          <div className="px-4 py-8" data-core-company-news-empty>
            <p className="text-center text-sm text-slate-500">{t("coreCompanyNewsEmpty")}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-700/40 bg-slate-950/95" data-core-company-news-list>
            {visible.map((item) => (
              <CoreCompanyNewsRow
                key={item.id}
                item={item}
                lang={en ? "en" : "ko"}
                title={localizedMap.get(`core:${item.id}`) ?? item.title}
                nowMs={nowMs}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

type PanelState = {
  status: CoreCompanyNewsStatus;
  items: CoreCompanyNewsItem[];
  fetchedAt: string | null;
};

const INITIAL_STATE: PanelState = { status: "loading", items: [], fetchedAt: null };

/**
 * [기업] 탭 실데이터 판 — 시트가 열려 있을 때(active)만 `/api/company-news/core`를 한 번 부른다.
 * 이미 받은 응답은 다시 부르지 않고(서버 30분 캐시), 실패하면 「다시 시도」로만 다시 묻는다.
 */
export function CoreCompanyNewsPanel({
  active,
  lang,
  newsStream = [],
  newsStreamStatus = "loading",
}: {
  active: boolean;
  lang: LabelLanguage;
  /** [기업] 탭이 받는 지정학 뉴스스트림 — 「동시간대 지정학 이벤트」 단서에만 쓴다 */
  newsStream?: readonly NewsStreamItem[];
  newsStreamStatus?: "loading" | "ready" | "failed";
}) {
  const [state, setState] = useState<PanelState>(INITIAL_STATE);
  const [sector, setSector] = useState<CoreSectorFilter>("all");
  const [reloadKey, setReloadKey] = useState(0);
  const loadedRef = useRef(false);

  useEffect(() => {
    if (!active) return;
    if (loadedRef.current) return;
    let alive = true;
    const controller = new AbortController();
    setState((current) => ({ ...current, status: "loading" }));
    fetch("/api/company-news/core", { cache: "no-store", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`http_${res.status}`);
        return (await res.json()) as Partial<CoreCompanyNewsPayload>;
      })
      .then((data) => {
        if (!alive) return;
        if (!data || data.ok === false || !Array.isArray(data.items)) {
          setState({ status: "failed", items: [], fetchedAt: null });
          return;
        }
        loadedRef.current = true;
        setState({
          status: "ready",
          items: data.items,
          fetchedAt:
            typeof data.fetchedAt === "string" ? data.fetchedAt : new Date().toISOString(),
        });
      })
      .catch((error: unknown) => {
        if (!alive) return;
        if (error instanceof Error && error.name === "AbortError") return;
        setState({ status: "failed", items: [], fetchedAt: null });
      });
    return () => {
      alive = false;
      controller.abort();
    };
  }, [active, reloadKey]);

  const retry = useCallback(() => {
    loadedRef.current = false;
    setReloadKey((key) => key + 1);
  }, []);

  return (
    <CoreCompanyNewsList
      lang={lang}
      status={state.status}
      items={state.items}
      fetchedAt={state.fetchedAt}
      sector={sector}
      onSectorChange={setSector}
      onRetry={retry}
      movesSlot={
        <EquityMajorMovesPanel
          lang={lang}
          active={active}
          coreNews={state.items}
          coreNewsStatus={state.status}
          newsStream={newsStream}
          newsStreamStatus={newsStreamStatus}
        />
      }
    />
  );
}
