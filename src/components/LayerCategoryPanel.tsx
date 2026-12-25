"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocale } from "@/contexts/LocaleContext";
import {
  CATEGORY_SEED_RECOMMENDED,
  pickCollapsedVisibleItems,
  topLayerItemIds,
} from "@/lib/layerTogglePopularity";
import { TIP_SURFACE } from "@/components/tooltipSurface";

export type LayerInfoHoverTarget = {
  id: string;
  label: string;
  detail: string;
};

export type LayerToggleAccent =
  | "emerald"
  | "red"
  | "orange"
  | "amber"
  | "yellow"
  | "fuchsia"
  | "violet"
  | "blue"
  | "cyan"
  | "white"
  | "green"
  | "lime";

export type LayerToggleItem = {
  id: string;
  label: string;
  detail: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  accent?: LayerToggleAccent;
  /** checkbox(기본) | tag(위치 태그 칩) | dropdown(중첩 체크) */
  presentation?: "checkbox" | "tag" | "dropdown";
  /** presentation === "dropdown" 일 때 하위 체크 또는 중첩 드롭다운 */
  options?: LayerToggleItem[];
  disabled?: boolean;
  /** Ultra-Lite 등 — 이름 옆 짧은 경고 태그 */
  cautionTag?: string | null;
  /** 경고 태그 호버 후킹 문구 */
  cautionHint?: string | null;
  /**
   * 지정학/지경학 노출 제한. 없으면 양쪽.
   * 카테고리 필터 후 항목 단위로 한 번 더 거른다.
   */
  modes?: Array<"conflict" | "economy" | "live">;
  /**
   * P0-4: 방금 이 항목의 켜기가 거부됨 (상한 초과 등).
   * 체크박스가 움직이지 않는 것은 사용자에게 "고장"으로 읽힌다 —
   * 흔들림 + 해당 행 바로 아래 문구로 **거부됐다는 사실 자체**를 보여준다.
   */
  rejected?: boolean;
  /** 거부 사유 한 줄 (rejected일 때만) */
  rejectedNote?: string | null;
};

export type LayerCategory = {
  id: string;
  title: string;
  hint?: string;
  defaultOpen?: boolean;
  items: LayerToggleItem[];
  footer?: React.ReactNode;
  /** 카테고리 내 boolean 레이어 전체 켜기/끄기 (배치 모드) */
  onToggleAll?: (enabled: boolean) => void;
};

const OPEN_STATE_KEY = "straitdesk-layer-categories-open-v1";
const CAUTION_BUBBLE_MS = 2800;

/**
 * Job 밖 심화 카테고리 — 「고급」 뒤로 접는다.
 * conflict/military/energy/economy/transport 는 1차 노출.
 */
const ADVANCED_LAYER_CATEGORY_IDS = new Set(["map", "live", "intel"]);

function accentClass(accent: LayerToggleAccent) {
  switch (accent) {
    case "red":
      return "accent-red-400";
    case "orange":
      return "accent-orange-400";
    case "amber":
      return "accent-amber-400";
    case "yellow":
      return "accent-yellow-400";
    case "fuchsia":
      return "accent-fuchsia-400";
    case "violet":
      return "accent-violet-400";
    case "blue":
      return "accent-blue-400";
    case "cyan":
      return "accent-cyan-400";
    case "white":
      return "accent-slate-200";
    case "green":
      return "accent-green-400";
    case "lime":
      return "accent-lime-400";
    default:
      return "accent-emerald-300";
  }
}

function tagAccentClasses(accent: LayerToggleAccent, checked: boolean) {
  if (!checked) {
    return "border-cv-line/90 bg-cv-layer/30 text-cv-text3 hover:border-cv-line hover:text-cv-text2";
  }
  switch (accent) {
    case "red":
      return "border-cv-danger/45 bg-cv-danger/15 text-cv-danger shadow-[0_0_12px_rgba(239,68,68,0.12)]";
    case "orange":
      return "border-cv-warn/45 bg-cv-warn/15 text-cv-warn shadow-[0_0_12px_rgba(251,146,60,0.12)]";
    case "amber":
      return "border-cv-warn/45 bg-cv-warn/15 text-cv-warn shadow-[0_0_12px_rgba(251,191,36,0.12)]";
    case "yellow":
      return "border-yellow-400/45 bg-yellow-500/15 text-yellow-100 shadow-[0_0_12px_rgba(250,204,21,0.12)]";
    case "fuchsia":
      return "border-fuchsia-400/45 bg-fuchsia-500/15 text-fuchsia-100";
    case "violet":
      return "border-cv-info/45 bg-cv-info/15 text-cv-info shadow-[0_0_12px_rgba(168,85,247,0.14)]";
    case "blue":
      return "border-blue-400/45 bg-blue-500/15 text-blue-100";
    case "cyan":
      return "border-cyan-400/50 bg-cyan-500/15 text-cyan-50 shadow-[0_0_12px_rgba(34,211,238,0.14)]";
    default:
      return "border-cv-focus/45 bg-cv-focus/15 text-cv-text";
  }
}

/** Ultra-Lite 「클릭 주의」— 호버 시 후킹 말풍선이 떴다가 자동으로 사라짐 */
function LayerCautionTag({ tag, hint }: { tag: string; hint: string }) {
  const [open, setOpen] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current != null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const showBubble = useCallback(() => {
    clearHideTimer();
    setOpen(true);
    hideTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      hideTimerRef.current = null;
    }, CAUTION_BUBBLE_MS);
  }, [clearHideTimer]);

  const hideBubble = useCallback(() => {
    clearHideTimer();
    setOpen(false);
  }, [clearHideTimer]);

  useEffect(() => () => clearHideTimer(), [clearHideTimer]);

  return (
    <span
      className="relative z-10 inline-flex shrink-0"
      onMouseEnter={showBubble}
      onMouseLeave={hideBubble}
      onFocus={showBubble}
      onBlur={hideBubble}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
      onPointerDown={(event) => {
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      <span
        tabIndex={0}
        role="note"
        aria-label={hint}
        className="cursor-help rounded border border-cv-warn/55 bg-cv-warn/25 px-1.5 py-px text-micro font-semibold tracking-wide text-cv-warn outline-none ring-cv-warn/40 focus-visible:ring-2"
      >
        {tag}
      </span>
      <span
        role="tooltip"
        aria-hidden={!open}
        className={`pointer-events-none absolute left-0 bottom-full z-[300] mb-1.5 w-max max-w-[min(72vw,220px)] rounded-lg border border-cv-warn/35 bg-cv-layer/97 px-2.5 py-2 text-left shadow-xl transition-all duration-200 ${
          open
            ? "translate-y-0 scale-100 opacity-100"
            : "pointer-events-none translate-y-0.5 scale-[0.96] opacity-0"
        }`}
      >
        <span className="block text-meta font-medium leading-snug text-cv-warn">{hint}</span>
      </span>
    </span>
  );
}

export function LayerTagToggle({
  id,
  label,
  detail,
  checked,
  onChange,
  accent = "emerald",
  cautionTag,
  cautionHint,
  onInfoHover,
}: {
  id?: string;
  label: string;
  detail: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  accent?: LayerToggleAccent;
  cautionTag?: string | null;
  cautionHint?: string | null;
  onInfoHover?: (target: LayerInfoHoverTarget | null) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
      onMouseEnter={() => {
        if (id && onInfoHover) onInfoHover({ id, label, detail });
      }}
      onMouseLeave={() => onInfoHover?.(null)}
      onFocus={() => {
        if (id && onInfoHover) onInfoHover({ id, label, detail });
      }}
      onBlur={() => onInfoHover?.(null)}
      {...(id ? { "data-layer-toggle": id } : {})}
      /* 터치 타깃 (P1-6) — 칩도 44px 확보 */
      className={`min-h-[var(--tap-target-min)] min-w-0 rounded-full border px-3 py-2 text-left text-xs transition ${tagAccentClasses(accent, checked)}`}
    >
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="block min-w-0 truncate font-medium">{label}</span>
        {cautionTag && cautionHint ? <LayerCautionTag tag={cautionTag} hint={cautionHint} /> : null}
      </span>
      <span className="mt-0.5 block truncate text-micro opacity-75">{detail}</span>
    </button>
  );
}

export function LayerToggle({
  id,
  label,
  detail,
  checked,
  onChange,
  accent = "emerald",
  disabled = false,
  cautionTag,
  cautionHint,
  rejected = false,
  rejectedNote,
  onInfoHover,
}: {
  id?: string;
  label: string;
  detail: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  accent?: LayerToggleAccent;
  disabled?: boolean;
  cautionTag?: string | null;
  cautionHint?: string | null;
  rejected?: boolean;
  rejectedNote?: string | null;
  onInfoHover?: (target: LayerInfoHoverTarget | null) => void;
}) {
  return (
    <div
      onMouseEnter={() => {
        if (id && onInfoHover) onInfoHover({ id, label, detail });
      }}
      onMouseLeave={() => onInfoHover?.(null)}
    >
      {/**
       * 터치 타깃 (P1-6): 행 전체가 라벨이므로 행 높이가 곧 타깃 크기다.
       * 기존 py-1.5(≈36px)를 min-h 44px로 올려 WCAG 권장치를 맞춘다.
       * 체크박스 자체(16px)는 시각 요소일 뿐 — 실제로 눌리는 건 행 전체다.
       */}
      <label
        className={`flex min-h-[var(--tap-target-min)] items-center justify-between gap-3 rounded-lg px-2 py-2 transition ${
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-cv-layer/40"
        } ${rejected ? "layer-reject-shake bg-cv-warn/10" : ""}`}
        {...(id ? { "data-layer-toggle": id } : {})}
      >
        <span className="min-w-0">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="block truncate text-cv-text">{label}</span>
            {cautionTag && cautionHint ? (
              <LayerCautionTag tag={cautionTag} hint={cautionHint} />
            ) : null}
          </span>
          <span className="block truncate text-xs text-cv-text3">{detail}</span>
        </span>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked)}
          className={`h-5 w-5 shrink-0 ${accentClass(accent)}`}
        />
      </label>
      {/* 거부 사유는 목록 맨 위 배너가 아니라 **누른 행 바로 아래**에 둔다 */}
      {rejected && rejectedNote ? (
        <p role="alert" className="px-2 pb-1.5 text-xs leading-snug text-cv-warn/90">
          {rejectedNote}
        </p>
      ) : null}
    </div>
  );
}

/**
 * 검색어 필터 (P1-3).
 *
 * 부모가 일치하면 하위를 통째로 보여주고, 하위만 일치하면 그 하위만 남긴 부모를
 * 돌려준다. 중첩 드롭다운이 있어서 재귀로 처리한다.
 * 라벨과 설명(detail)을 모두 본다 — 사용자는 "배" 같은 설명 단어로도 찾는다.
 */
export function filterLayerItem(
  item: LayerToggleItem,
  term: string,
): LayerToggleItem | null {
  const hit =
    item.label.toLowerCase().includes(term) || item.detail.toLowerCase().includes(term);

  if (item.options?.length) {
    if (hit) return item;
    const kept = item.options
      .map((opt) => filterLayerItem(opt, term))
      .filter((opt): opt is LayerToggleItem => opt !== null);
    return kept.length > 0 ? { ...item, options: kept } : null;
  }

  return hit ? item : null;
}

/** 드롭다운/중첩 포함 리프 체크 수 */
export function countLayerLeaves(item: LayerToggleItem): { on: number; total: number } {
  if (item.presentation === "dropdown" && item.options?.length) {
    return item.options.reduce(
      (acc, opt) => {
        const c = countLayerLeaves(opt);
        return { on: acc.on + c.on, total: acc.total + c.total };
      },
      { on: 0, total: 0 },
    );
  }
  return { on: item.checked ? 1 : 0, total: 1 };
}

/** 하위 전장 체크를 접는 드롭다운 행 (중첩 드롭다운 지원) */
export function LayerDropdownToggle({
  label,
  detail,
  options,
  accent = "emerald",
  onInfoHover,
}: {
  label: string;
  detail: string;
  options: LayerToggleItem[];
  accent?: LayerToggleAccent;
  onInfoHover?: (target: LayerInfoHoverTarget | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const leaf = options.reduce(
    (acc, o) => {
      const c = countLayerLeaves(o);
      return { on: acc.on + c.on, total: acc.total + c.total };
    },
    { on: 0, total: 0 },
  );

  return (
    <div className="rounded-lg px-1 py-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[var(--tap-target-min)] w-full items-center justify-between gap-3 rounded-lg px-1 py-2 text-left transition hover:bg-cv-layer/40"
      >
        <span className="min-w-0">
          <span className="block truncate text-cv-text">{label}</span>
          <span className="block truncate text-xs text-cv-text3">{detail}</span>
        </span>
        <span className="flex shrink-0 items-center gap-2 text-xs text-cv-text3">
          <span
            className={
              leaf.on > 0
                ? `rounded-full px-2 py-0.5 ${
                    accent === "fuchsia"
                      ? "bg-fuchsia-500/15 text-fuchsia-200"
                      : accent === "violet"
                        ? "bg-cv-info/15 text-cv-info"
                      : accent === "orange"
                        ? "bg-cv-warn/15 text-cv-warn"
                        : accent === "amber"
                          ? "bg-cv-warn/15 text-cv-warn"
                          : accent === "green"
                            ? "bg-green-500/15 text-green-200"
                            : "bg-cv-focus/15 text-cv-text2"
                  }`
                : ""
            }
          >
            {leaf.on}/{leaf.total}
          </span>
          <span className="text-cv-text3" aria-hidden>
            {open ? "▾" : "▸"}
          </span>
        </span>
      </button>
      {open ? (
        <div className="ml-2 space-y-0.5 border-l border-cv-line/70 pl-2.5">
          {options.map((opt) =>
            opt.presentation === "dropdown" && opt.options?.length ? (
              <LayerDropdownToggle
                key={opt.id}
                label={opt.label}
                detail={opt.detail}
                options={opt.options}
                accent={opt.accent ?? accent}
                onInfoHover={onInfoHover}
              />
            ) : (
              <LayerToggle
                key={opt.id}
                id={opt.id}
                label={opt.label}
                detail={opt.detail}
                checked={opt.checked}
                onChange={opt.onChange}
                accent={opt.accent ?? accent}
                disabled={opt.disabled}
                cautionTag={opt.cautionTag}
                cautionHint={opt.cautionHint}
                onInfoHover={onInfoHover}
              />
            ),
          )}
        </div>
      ) : null}
    </div>
  );
}

export function LayerCategoryPanel({
  categories,
  batchStatus,
  autoExpandCategoryId,
  autoExpandWhen,
  expandActiveCategories = false,
  onLayerInfoHover,
}: {
  categories: LayerCategory[];
  batchStatus?: string | null;
  /** 조건이 true일 때 해당 카테고리를 자동 펼침 */
  autoExpandCategoryId?: string;
  autoExpandWhen?: boolean;
  /** 켜진 레이어가 있는 카테고리를 자동 펼침 (저장된 접기 상태는 존중) */
  expandActiveCategories?: boolean;
  /** 레이어 행 호버 — 데이터/출처 패널 */
  onLayerInfoHover?: (target: LayerInfoHoverTarget | null) => void;
}) {
  const { t } = useLocale();
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  const [storageLoaded, setStorageLoaded] = useState(false);
  /**
   * 레이어 검색 (P1-3).
   * 100개가 넘는 레이어를 카테고리 아코디언 + 중첩 드롭다운으로만 찾아야 했다.
   * **이름을 아는 사용자조차 찾을 수 없었다.** 검색은 이 패널의 최소 요구사항이다.
   */
  const [query, setQuery] = useState("");
  const searchTerm = query.trim().toLowerCase();
  const searching = searchTerm.length > 0;
  /** P3-5: 카테고리별 "더보기" 펼침 */
  const [showAllMap, setShowAllMap] = useState<Record<string, boolean>>({});
  const RECOMMENDED_N = 3;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(OPEN_STATE_KEY);
      if (raw) {
        setOpenMap(JSON.parse(raw) as Record<string, boolean>);
      }
    } catch {
      // ignore — default collapsed
    }
    setStorageLoaded(true);
  }, []);

  useEffect(() => {
    if (!autoExpandCategoryId || !autoExpandWhen) return;
    setOpenMap((prev) => {
      if (prev[autoExpandCategoryId]) return prev;
      const next = { ...prev, [autoExpandCategoryId]: true };
      try {
        localStorage.setItem(OPEN_STATE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [autoExpandCategoryId, autoExpandWhen]);

  useEffect(() => {
    if (!expandActiveCategories || !storageLoaded) return;
    setOpenMap((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const category of categories) {
        const hasActive = category.items.some((item) => countLayerLeaves(item).on > 0);
        if (hasActive && prev[category.id] !== false && !next[category.id]) {
          next[category.id] = true;
          changed = true;
        }
      }
      if (!changed) return prev;
      try {
        localStorage.setItem(OPEN_STATE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [categories, expandActiveCategories, storageLoaded]);

  const toggleCategory = useCallback((id: string) => {
    setOpenMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(OPEN_STATE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  /** 검색어와 일치하는 항목만 남긴 카테고리 (검색 중이 아니면 원본) */
  const visibleCategories = searching
    ? categories
        .map((category) => ({
          ...category,
          items: category.items
            .map((item) => filterLayerItem(item, searchTerm))
            .filter((item): item is LayerToggleItem => item !== null),
        }))
        .filter((category) => category.items.length > 0)
    : categories;

  const matchCount = searching
    ? visibleCategories.reduce(
        (n, c) => n + c.items.reduce((m, i) => m + countLayerLeaves(i).total, 0),
        0,
      )
    : 0;

  const primaryCategories = searching
    ? visibleCategories
    : visibleCategories.filter((c) => !ADVANCED_LAYER_CATEGORY_IDS.has(c.id));
  const advancedCategories = searching
    ? []
    : visibleCategories.filter((c) => ADVANCED_LAYER_CATEGORY_IDS.has(c.id));
  /** 역사 모드처럼 1차가 비면 접지 않음 — 전부 바로 노출 */
  const foldAdvanced =
    !searching && primaryCategories.length > 0 && advancedCategories.length > 0;
  const advancedHasActive = advancedCategories.some((category) =>
    category.items.some((item) => countLayerLeaves(item).on > 0),
  );

  const renderCategory = (category: LayerCategory) => {
        const activeCount = category.items.reduce((n, item) => n + countLayerLeaves(item).on, 0);
        const totalCount = category.items.reduce((n, item) => n + countLayerLeaves(item).total, 0);
        // 검색 중에는 결과를 바로 보여준다 — 다시 펼치게 하지 않는다
        const isOpen = searching || (openMap[category.id] ?? false);

        return (
          <div
            key={category.id}
            className={`rounded-lg border border-cv-line/60 bg-cv-layer/30 ${
              isOpen ? "overflow-visible" : "overflow-hidden"
            }`}
          >
            <div className="flex w-full items-center justify-between gap-2 px-3 py-2.5">
              <button
                type="button"
                onClick={() => toggleCategory(category.id)}
                className="min-w-0 flex-1 text-left transition hover:opacity-90"
                aria-expanded={isOpen}
              >
                <span className="block text-sm font-medium text-cv-text">{category.title}</span>
                {category.hint ? (
                  <span className="block text-meta text-cv-text3">{category.hint}</span>
                ) : null}
              </button>
              <div className="flex shrink-0 items-center gap-2 text-xs text-cv-text3">
                {category.onToggleAll ? (
                  <span className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => category.onToggleAll?.(true)}
                      className="rounded border border-cv-line/80 px-1.5 py-0.5 text-micro text-cv-text3 transition hover:border-cv-focus/40 hover:text-cv-text2"
                    >
                      {t("layerToggleAll")}
                    </button>
                    <button
                      type="button"
                      onClick={() => category.onToggleAll?.(false)}
                      className="rounded border border-cv-line/80 px-1.5 py-0.5 text-micro text-cv-text3 transition hover:border-cv-line hover:text-cv-text2"
                    >
                      {t("layerToggleOff")}
                    </button>
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => toggleCategory(category.id)}
                  className="flex items-center gap-2 transition hover:text-cv-text2"
                  aria-expanded={isOpen}
                  aria-label={`${category.title} ${isOpen ? t("layerCategoryCollapse") : t("layerCategoryExpand")}`}
                >
                  <span
                    className={
                      activeCount > 0 ? "rounded-full bg-cv-focus/15 px-2 py-0.5 text-cv-text2" : ""
                    }
                  >
                    {activeCount}/{totalCount}
                  </span>
                  <span className="text-cv-text3" aria-hidden>
                    {isOpen ? "▾" : "▸"}
                  </span>
                </button>
              </div>
            </div>

            {isOpen ? (
              <div className="space-y-0.5 overflow-visible border-t border-cv-line/60 px-2 py-2">
                {category.items.some((item) => item.presentation === "tag") ? (
                  <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {category.items
                      .filter((item) => item.presentation === "tag")
                      .map((item) => (
                        <LayerTagToggle
                          key={item.id}
                          id={item.id}
                          label={item.label}
                          detail={item.detail}
                          checked={item.checked}
                          onChange={item.onChange}
                          accent={item.accent}
                          cautionTag={item.cautionTag}
                          cautionHint={item.cautionHint}
                          onInfoHover={onLayerInfoHover}
                        />
                      ))}
                  </div>
                ) : null}
                {(() => {
                  const leafItems = category.items.filter(
                    (item) => item.presentation !== "tag",
                  );
                  const ids = leafItems.map((i) => i.id);
                  const seeds = CATEGORY_SEED_RECOMMENDED[category.id] ?? [];
                  const recommended = new Set(
                    topLayerItemIds(ids, RECOMMENDED_N, seeds),
                  );
                  const expanded =
                    searching ||
                    showAllMap[category.id] ||
                    leafItems.length <= RECOMMENDED_N;
                  const visible = expanded
                    ? leafItems
                    : pickCollapsedVisibleItems(leafItems, recommended);
                  const hiddenCount = leafItems.length - visible.length;
                  return (
                    <>
                      {visible.map((item) =>
                        item.presentation === "dropdown" && item.options?.length ? (
                          <LayerDropdownToggle
                            key={item.id}
                            label={item.label}
                            detail={item.detail}
                            options={item.options}
                            accent={item.accent}
                            onInfoHover={onLayerInfoHover}
                          />
                        ) : (
                          <LayerToggle
                            key={item.id}
                            id={item.id}
                            label={item.label}
                            detail={item.detail}
                            checked={item.checked}
                            onChange={item.onChange}
                            accent={item.accent}
                            disabled={item.disabled}
                            cautionTag={item.cautionTag}
                            cautionHint={item.cautionHint}
                            rejected={item.rejected}
                            rejectedNote={item.rejectedNote}
                            onInfoHover={onLayerInfoHover}
                          />
                        ),
                      )}
                      {!expanded && hiddenCount > 0 ? (
                        <button
                          type="button"
                          className="mt-1 w-full rounded-md border border-cv-line/10 bg-white/[0.03] px-2 py-1.5 text-meta text-cv-text2 transition hover:bg-white/[0.06]"
                          onClick={() =>
                            setShowAllMap((prev) => ({ ...prev, [category.id]: true }))
                          }
                        >
                          {t("layerShowMore").replace("{n}", String(hiddenCount))}
                        </button>
                      ) : null}
                      {expanded &&
                      !searching &&
                      leafItems.length > RECOMMENDED_N &&
                      showAllMap[category.id] ? (
                        <button
                          type="button"
                          className="mt-1 w-full rounded-md border border-cv-line/10 bg-white/[0.03] px-2 py-1.5 text-meta text-cv-text3 transition hover:bg-white/[0.06]"
                          onClick={() =>
                            setShowAllMap((prev) => ({ ...prev, [category.id]: false }))
                          }
                        >
                          {t("layerShowLess")}
                        </button>
                      ) : null}
                    </>
                  );
                })()}
                {category.footer ? (
                  <div className="mt-2 border-t border-cv-line/60 pt-2">{category.footer}</div>
                ) : null}
              </div>
            ) : null}
          </div>
        );
  };

  return (
    <div className="space-y-2">
      {/* 레이어 검색 (P1-3) — 100개 넘는 목록에서 이름으로 바로 찾는다 */}
      <div className="relative">
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("layerSearchPlaceholder")}
          aria-label={t("layerSearchPlaceholder")}
          className="min-h-[var(--tap-target-min)] w-full rounded-lg border border-cv-line/80 bg-black/30 px-3 py-2 pr-9 text-sm text-cv-text placeholder:text-cv-text3 focus:border-cv-focus/50 focus:outline-none"
        />
        {searching ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            aria-label={t("layerSearchClear")}
            className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-cv-text3 transition hover:text-cv-text"
          >
            ✕
          </button>
        ) : null}
      </div>
      {searching ? (
        <p className="px-1 text-meta text-cv-text3">
          {matchCount > 0
            ? t("layerSearchCount").replace("{n}", String(matchCount))
            : t("layerSearchEmpty")}
        </p>
      ) : null}
      {batchStatus ? (
        <p className="rounded-lg border border-cv-focus/25 bg-cv-focus/10 px-2.5 py-2 text-meta leading-4 text-cv-text">
          {batchStatus}
        </p>
      ) : null}
      {(foldAdvanced ? primaryCategories : visibleCategories).map(renderCategory)}
      {foldAdvanced ? (
        <details
          className="rounded-lg border border-cv-line/60 bg-cv-layer/20"
          open={advancedHasActive || undefined}
        >
          <summary className="cursor-pointer list-none px-3 py-2.5 marker:content-none [&::-webkit-details-marker]:hidden">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="block text-sm font-medium text-cv-text">
                  {t("layerAdvanced")}
                </span>
                <span className="block text-meta text-cv-text3">
                  {t("layerAdvancedHint")}
                </span>
              </div>
              <span className="shrink-0 text-xs text-cv-text3">
                {advancedCategories.length}
              </span>
            </div>
          </summary>
          <div className="space-y-2 border-t border-cv-line/60 px-2 py-2">
            {advancedCategories.map(renderCategory)}
          </div>
        </details>
      ) : null}
    </div>
  );
}
