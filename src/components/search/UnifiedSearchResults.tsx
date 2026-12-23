"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ChromeKeywordSuggestion } from "@/lib/chromeSearch";
import {
  commandPaletteActionLabel,
  type CommandPaletteActionDef,
} from "@/lib/commandPaletteActions";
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

/** 키보드로 움직이는 항목 — 빠른 실행(액션)이 먼저, 그다음 통합 검색 결과 */
type PaletteOption =
  | { kind: "action"; optionId: string; action: CommandPaletteActionDef }
  | { kind: "hit"; optionId: string; row: UnifiedHit };

export type UnifiedSearchHandle = {
  /** ArrowUp/ArrowDown — 항목 사이를 한 칸씩 옮긴다(끝에서 반대쪽으로 돈다) */
  moveActive: (delta: number) => void;
  /** Enter — 지금 선택된 항목을 실행한다. 실행할 항목이 없으면 false */
  runActive: () => boolean;
};

function hitOptionId(row: UnifiedHit): string {
  return `unified-option-${rowKey(row).replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

/**
 * 통합 검색 결과 판 — 지명·속보·공식 자료·예측 시장을 한 번에 보여 준다.
 *
 * 갈래 탭을 두는 이유: "호르무즈"처럼 지명·기사·조약·시장이 모두 걸리는 말에서
 * 지명 12건이 아래 갈래를 전부 밀어내지 않게 하려는 것이다. 탭에는 개수가 붙어
 * 무엇이 몇 건인지 누르기 전에 보인다.
 *
 * 맨 위에는 문법 없이 자연어로 찾아낸 「빠른 실행」(⌘K 커맨드 팔레트)이 붙는다.
 * 아래에는 slim 키보드 안내 바(↑↓ 이동 · Enter 실행 · Esc 닫기)가 고정된다.
 * 판은 검색창 바로 아래에 붙고(부모가 위치를 잡는다), 높이는 22rem에서 자른다.
 */
export const UnifiedSearchResults = forwardRef<
  UnifiedSearchHandle,
  {
    query: string;
    en: boolean;
    results: UnifiedResult;
    keywordSuggestions?: ChromeKeywordSuggestion[];
    docsLoading?: boolean;
    marketsLoading?: boolean;
    tone?: "light" | "dark";
    economy?: boolean;
    /** 현재 검색어에 맞는 실행 액션 — 핸들러가 있는 것만 부모가 넘긴다 */
    actions?: CommandPaletteActionDef[];
    onPick: (hit: UnifiedHit) => void;
    onPickAction?: (action: CommandPaletteActionDef) => void;
    /** 선택된 항목의 DOM id — 검색 입력의 aria-activedescendant에 그대로 붙는다 */
    onActiveIdChange?: (id: string | null) => void;
    onKeyword?: (keyword: string) => void;
    onAskLayers?: () => void;
    askLayersLabel?: string;
  }
>(function UnifiedSearchResults(
  {
    query,
    en,
    results,
    keywordSuggestions = [],
    docsLoading = false,
    marketsLoading = false,
    tone = "dark",
    economy = false,
    actions = [],
    onPick,
    onPickAction,
    onActiveIdChange,
    onKeyword,
    onAskLayers,
    askLayersLabel,
  },
  ref,
) {
  const [tab, setTab] = useState<Tab>("all");
  const counts = countByCategory(results);
  const total = totalCount(results);
  const queryEmpty = query.trim().length === 0;
  const actionKey = actions.map((action) => action.id).join(",");
  const [activeIndex, setActiveIndex] = useState(0);

  // 검색어가 바뀌면 "전체"로 돌아간다 — 다른 말을 쳤는데 이전 탭에 갇히지 않게
  useEffect(() => {
    setTab("all");
  }, [query]);

  // 검색어·탭·액션 목록이 바뀌면 선택은 맨 위(첫 액션 또는 첫 결과)에서 다시 시작한다
  useEffect(() => {
    setActiveIndex(0);
  }, [query, tab, actionKey]);

  const rows = useMemo(() => (queryEmpty ? [] : hitsForCategory(results, tab)), [results, tab, queryEmpty]);

  const options = useMemo<PaletteOption[]>(() => {
    const out: PaletteOption[] = [];
    for (const action of actions) {
      out.push({
        kind: "action",
        optionId: `unified-option-action-${action.id}`,
        action,
      });
    }
    for (const row of rows) {
      out.push({ kind: "hit", optionId: hitOptionId(row), row });
    }
    return out;
  }, [actions, rows]);

  const active = options.length === 0 ? -1 : Math.min(Math.max(activeIndex, 0), options.length - 1);
  const activeOption = active >= 0 ? options[active] : null;
  const activeId = activeOption ? activeOption.optionId : null;

  const optionsRef = useRef(options);
  optionsRef.current = options;
  const activeRef = useRef(active);
  activeRef.current = active;
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;
  const onPickActionRef = useRef(onPickAction);
  onPickActionRef.current = onPickAction;

  useImperativeHandle(
    ref,
    () => ({
      moveActive(delta: number) {
        const len = optionsRef.current.length;
        if (len === 0) return;
        const current = Math.min(Math.max(activeRef.current, 0), len - 1);
        const next = (current + delta + len) % len;
        activeRef.current = next;
        setActiveIndex(next);
      },
      runActive() {
        const option = optionsRef.current[activeRef.current];
        if (!option) return false;
        if (option.kind === "action") {
          const handler = onPickActionRef.current;
          if (!handler) return false;
          handler(option.action);
          return true;
        }
        onPickRef.current(option.row);
        return true;
      },
    }),
    [],
  );

  useEffect(() => {
    onActiveIdChange?.(activeId);
  }, [activeId, onActiveIdChange]);

  const light = tone === "light";
  const ink = light ? "text-slate-900" : "text-sky-50/95";
  const sub = light ? "text-slate-500" : economy ? "text-emerald-100/45" : "text-sky-100/45";
  const rule = light ? "border-slate-300/50" : economy ? "border-emerald-200/12" : "border-sky-200/12";
  const hover = light
    ? "hover:bg-slate-900/5"
    : economy
      ? "hover:bg-emerald-400/10"
      : "hover:bg-sky-400/10";
  const activeRing = light
    ? "ring-2 ring-inset ring-cyan-700/70 bg-cyan-700/10"
    : economy
      ? "ring-2 ring-inset ring-emerald-300/80 bg-emerald-400/15"
      : "ring-2 ring-inset ring-cv-amber/85 bg-cv-amber/10";
  const hintInk = light ? "text-slate-600" : economy ? "text-emerald-100/60" : "text-sky-100/60";
  const footerBg = light ? "bg-white" : economy ? "bg-[#0a1f18]/95" : "bg-[#162a48]/95";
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

  const nothing = !queryEmpty && total === 0 && keywordSuggestions.length === 0 && actions.length === 0;
  const actionCount = actions.length;

  return (
    <div
      id="unified-search-listbox"
      className={`absolute left-0 right-0 top-full z-[400] flex max-h-[22rem] flex-col overflow-hidden rounded-b-2xl border border-t-0 shadow-2xl ${
        light ? "border-slate-300/50 bg-white" : economy ? "border-emerald-200/12 bg-[#0a1f18]/85" : "border-sky-200/12 bg-[#162a48]/85"
      }`}
      role="listbox"
      aria-label={en ? "Search results and quick actions" : "검색 결과 및 빠른 실행"}
      data-unified-search
    >
      <div className="min-h-0 flex-1 overflow-y-auto">
        {actions.length > 0 ? (
          <div
            className={`border-b px-3 py-2 ${rule}`}
            role="group"
            aria-label={en ? "Quick actions" : "빠른 실행"}
            data-palette-actions
          >
            <p className={`mb-1.5 flex items-center justify-between gap-2 text-micro uppercase tracking-[0.16em] ${sub}`}>
              <span>{en ? "Quick actions" : "빠른 실행"}</span>
              <span className="opacity-60">{en ? "no syntax — just type" : "문법 없이 아무 말이나"}</span>
            </p>
            <ul className="space-y-0.5">
              {actions.map((action, idx) => {
                const selected = active === idx;
                return (
                  <li key={action.id}>
                    <button
                      type="button"
                      role="option"
                      id={`unified-option-action-${action.id}`}
                      aria-selected={selected}
                      data-palette-action={action.id}
                      data-active={selected ? "true" : undefined}
                      onMouseEnter={() => {
                        activeRef.current = idx;
                        setActiveIndex(idx);
                      }}
                      onClick={() => onPickAction?.(action)}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left transition ${rule} ${hover} ${
                        selected ? activeRing : ""
                      }`}
                    >
                      <span className={`min-w-0 truncate text-sm ${ink}`}>{commandPaletteActionLabel(action, en)}</span>
                      <span
                        className={`shrink-0 font-mono text-micro uppercase tracking-[0.14em] opacity-40 ${hintInk}`}
                        data-palette-hint
                      >
                        {action.hintTag}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {queryEmpty && actions.length === 0 ? (
          <p className={`px-4 py-3 text-xs ${sub}`}>
            {en ? "Type a place, country, conflict, or article." : "지명·국가·분쟁·기사를 입력하세요."}
          </p>
        ) : null}

        {queryEmpty ? null : (
          <>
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
                {rows.map((row, rowIdx) => {
                  const idx = actionCount + rowIdx;
                  const selected = active === idx;
                  return (
                    <li key={rowKey(row)}>
                      <button
                        type="button"
                        role="option"
                        id={hitOptionId(row)}
                        aria-selected={selected}
                        data-active={selected ? "true" : undefined}
                        onMouseEnter={() => {
                          activeRef.current = idx;
                          setActiveIndex(idx);
                        }}
                        onClick={() => onPick(row)}
                        data-unified-hit={row.category}
                        className={`flex w-full items-start justify-between gap-2 border-b px-4 py-2 text-left transition last:border-b-0 ${rule} ${hover} ${
                          selected ? activeRing : ""
                        }`}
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
                  );
                })}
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
          </>
        )}
      </div>

      {/* slim 키보드 안내 바 — 팔레트가 열려 있는 동안 판 아래에 고정된다 */}
      <div
        className={`flex shrink-0 items-center justify-between gap-2 border-t px-3 py-1.5 text-micro ${rule} ${footerBg} ${sub}`}
        data-palette-footer
      >
        <span className="min-w-0 truncate">{en ? "Natural language · no syntax" : "자연어 · 문법 없이"}</span>
        <span className={`ml-auto shrink-0 font-mono tracking-wide ${sub}`} data-palette-keys>
          {en ? "↑↓ Navigate · Enter Run · Esc Close" : "↑↓ 이동 · Enter 실행 · Esc 닫기"}
        </span>
      </div>
    </div>
  );
});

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
