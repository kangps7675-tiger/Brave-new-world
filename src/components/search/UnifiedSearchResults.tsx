"use client";

import { useEffect, useMemo, useState } from "react";
import type { ChromeKeywordSuggestion } from "@/lib/chromeSearch";
import { formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";
import {
  UNIFIED_CATEGORY_LABEL,
  countByCategory,
  emptyHint,
  hitsForCategory,
  totalCount,
  type UnifiedCategory,
  type UnifiedHit,
  type UnifiedResult,
} from "@/lib/unifiedSearch";

type Tab = "all" | UnifiedCategory;

/**
 * 통합 검색 결과 판 — 지명·속보·공식 자료·예측 시장을 한 번에 보여 준다.
 *
 * 갈래 탭을 두는 이유: "호르무즈"처럼 지명·기사·조약·시장이 모두 걸리는 말에서
 * 지명 12건이 아래 갈래를 전부 밀어내지 않게 하려는 것이다. 탭에는 개수가 붙어
 * 무엇이 몇 건인지 누르기 전에 보인다.
 *
 * 판은 검색창 바로 아래에 붙고(부모가 위치를 잡는다), 높이는 18rem에서 자른다.
 */
export function UnifiedSearchResults({
  query,
  en,
  results,
  keywordSuggestions = [],
  docsLoading = false,
  marketsLoading = false,
  tone = "dark",
  economy = false,
  onPick,
  onKeyword,
  onAskLayers,
  askLayersLabel,
}: {
  query: string;
  en: boolean;
  results: UnifiedResult;
  keywordSuggestions?: ChromeKeywordSuggestion[];
  docsLoading?: boolean;
  marketsLoading?: boolean;
  tone?: "light" | "dark";
  economy?: boolean;
  onPick: (hit: UnifiedHit) => void;
  onKeyword?: (keyword: string) => void;
  onAskLayers?: () => void;
  askLayersLabel?: string;
}) {
  const [tab, setTab] = useState<Tab>("all");
  const counts = countByCategory(results);
  const total = totalCount(results);

  // 검색어가 바뀌면 "전체"로 돌아간다 — 다른 말을 쳤는데 이전 탭에 갇히지 않게
  useEffect(() => {
    setTab("all");
  }, [query]);

  const rows = useMemo(() => hitsForCategory(results, tab), [results, tab]);

  const light = tone === "light";
  const ink = light ? "text-slate-900" : "text-sky-50/95";
  const sub = light ? "text-slate-500" : economy ? "text-emerald-100/45" : "text-sky-100/45";
  const rule = light ? "border-slate-300/50" : economy ? "border-emerald-200/12" : "border-sky-200/12";
  const hover = light
    ? "hover:bg-slate-900/5"
    : economy
      ? "hover:bg-emerald-400/10"
      : "hover:bg-sky-400/10";
  const tabIdle = light
    ? "border-slate-300/60 text-slate-600 hover:bg-slate-900/5"
    : "border-white/15 text-sky-100/70 hover:bg-white/10";
  const tabOn = light
    ? "border-cyan-700/50 bg-cyan-700/10 text-slate-900"
    : economy
      ? "border-emerald-300/45 bg-emerald-400/20 text-emerald-50"
      : "border-sky-300/45 bg-sky-400/20 text-sky-50";

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: "all", label: en ? "All" : "전체", count: total },
    { id: "place", label: UNIFIED_CATEGORY_LABEL.place[en ? "en" : "ko"], count: counts.place },
    { id: "news", label: UNIFIED_CATEGORY_LABEL.news[en ? "en" : "ko"], count: counts.news },
    { id: "doc", label: UNIFIED_CATEGORY_LABEL.doc[en ? "en" : "ko"], count: counts.doc },
    { id: "market", label: UNIFIED_CATEGORY_LABEL.market[en ? "en" : "ko"], count: counts.market },
    { id: "command", label: UNIFIED_CATEGORY_LABEL.command[en ? "en" : "ko"], count: counts.command },
  ];

  const nothing = total === 0 && keywordSuggestions.length === 0;

  return (
    <div
      className={`absolute left-0 right-0 top-full z-[400] max-h-[22rem] overflow-y-auto rounded-b-2xl border border-t-0 shadow-2xl backdrop-blur-xl ${
        light ? "border-slate-300/50 bg-white" : economy ? "border-emerald-200/12 bg-[#0a1f18]/85" : "border-sky-200/12 bg-[#162a48]/85"
      }`}
      role="listbox"
      aria-label={en ? "Search results" : "검색 결과"}
      data-unified-search
    >
      <div className={`flex flex-wrap items-center gap-1 border-b px-2 py-1.5 ${rule}`} role="tablist">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            data-unified-tab={t.id}
            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-meta transition ${
              tab === t.id ? tabOn : tabIdle
            }`}
          >
            <span>{t.label}</span>
            <span className="tabular-nums opacity-70" data-unified-count={t.id}>
              {t.count}
            </span>
          </button>
        ))}
        {docsLoading || marketsLoading ? (
          <span className={`ml-auto pr-1 text-micro ${sub}`} aria-live="polite">
            {en ? "searching…" : "찾는 중…"}
          </span>
        ) : null}
      </div>

      {keywordSuggestions.length > 0 ? (
        <div className={`border-b px-3 py-2 ${rule}`} role="group" aria-label={en ? "Keyword suggestions" : "키워드 자동완성"}>
          <p className={`mb-1.5 text-micro uppercase tracking-[0.16em] ${sub}`}>{en ? "Keywords" : "키워드"}</p>
          <div className="flex flex-wrap gap-1.5">
            {keywordSuggestions.map((tip) => (
              <button
                key={`kw-${tip.keyword}`}
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => onKeyword?.(tip.keyword)}
                className={`rounded-full border px-2.5 py-1 text-meta transition ${tabIdle}`}
              >
                <span className="font-medium">{tip.keyword}</span>
                <span className="ml-1 opacity-50">{tip.count}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {rows.length > 0 ? (
        <ul>
          {rows.map((row) => (
            <li key={rowKey(row)}>
              <button
                type="button"
                role="option"
                aria-selected={false}
                onClick={() => onPick(row)}
                data-unified-hit={row.category}
                className={`flex w-full items-start justify-between gap-2 border-b px-4 py-2 text-left transition last:border-b-0 ${rule} ${hover}`}
              >
                <span className="min-w-0">
                  <span className={`block truncate text-sm ${ink}`}>{rowTitle(row, en)}</span>
                  <span className={`mt-0.5 block truncate text-xs ${sub}`}>{rowSub(row, en)}</span>
                </span>
                <span className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-micro uppercase ${rule} ${sub}`}>
                  {UNIFIED_CATEGORY_LABEL[row.category][en ? "en" : "ko"]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {rows.length === 0 && tab !== "all" && !nothing ? (
        <p className={`px-4 py-3 text-xs ${sub}`} data-unified-empty-tab>
          {en ? `Nothing in ${UNIFIED_CATEGORY_LABEL[tab][en ? "en" : "ko"]}.` : `${UNIFIED_CATEGORY_LABEL[tab].ko}에서 찾은 것이 없습니다.`}
        </p>
      ) : null}

      {nothing ? (
        <div className={`px-4 py-3 text-xs ${sub}`}>
          <p>{emptyHint(query, en)}</p>
          {onAskLayers ? (
            <button
              type="button"
              onClick={onAskLayers}
              className={`mt-2 rounded-lg border px-2.5 py-1.5 text-meta font-medium transition ${tabOn}`}
            >
              {askLayersLabel || (en ? "Try Ask to turn on layers" : "묻기로 레이어 켜기")}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function rowKey(row: UnifiedHit): string {
  if (row.category === "place") return `place-${row.hit.place.id}`;
  if (row.category === "news") return `news-${row.hit.article.id}`;
  if (row.category === "doc") return `doc-${row.hit.doc.id}`;
  if (row.category === "command") return `command-${row.hit.id}`;
  return `market-${row.hit.market.id}`;
}

function rowTitle(row: UnifiedHit, en: boolean): string {
  if (row.category === "place") {
    const place = row.hit.place;
    return !en && place.nameKo?.trim() ? place.nameKo : place.name;
  }
  if (row.category === "news") {
    return row.hit.article.title;
  }
  if (row.category === "doc") {
    const doc = row.hit.doc;
    return (!en && doc.titleKo?.trim()) || doc.title;
  }
  if (row.category === "command") return en ? row.hit.title.en : row.hit.title.ko;
  return row.hit.market.question;
}

function rowSub(row: UnifiedHit, en: boolean): string {
  if (row.category === "place") {
    const place = row.hit.place;
    return [place.country, place.type].filter(Boolean).join(" · ");
  }
  if (row.category === "news") {
    const article = row.hit.article;
    return [article.publisher || article.source, en ? "open in insight" : "인사이트로 열기"].filter(Boolean).join(" · ");
  }
  if (row.category === "doc") {
    const doc = row.hit.doc;
    return [doc.agency, doc.publishedAt?.slice(0, 10), en ? "opens the original" : "원문 열기"].filter(Boolean).join(" · ");
  }
  if (row.category === "command") return `${en ? row.hit.hint.en : row.hit.hint.ko} · ${en ? "opens in a new tab" : "새 탭에서 열기"}`;
  const market = row.hit.market;
  const change = market.change24h;
  return [
    `${en ? "Yes" : "예"} ${formatProbabilityPercent(market.probability)}`,
    change == null ? null : formatChangePoints(change),
    en ? "open the market" : "마켓 열기",
  ]
    .filter(Boolean)
    .join(" · ");
}
