"use client";

import { useEffect } from "react";
import { zc } from "@/lib/uiStack";
import type { NewsSpotItem } from "@/lib/newsSpotCluster";

/**
 * 지구본 위 속보 점을 눌렀을 때 그 자리에 겹친 속보를 모아 보여 주는 사이드바 목록.
 *
 *  · 여러 건이 겹쳐 있으면 이 창이 한 번에 뜬다(`N건` 배지). 한 건이면 바로 사건 파일을 연다.
 *  · 목록 행을 누르면 그 속보를 연다 — 카메라는 그대로 둔다(flyTo 금지, 2026-12-27 필성 지시
 *    「눌렀다고 애먼데 확대되지 않게 해주고」).
 *  · 판정 칩은 실제로 들어 있는 필드(flashVerdict·flashIndependentCount·outletVetted·trustTier)만
 *    보여 준다. 없는 값을 지어내지 않는다.
 *  · ESC 또는 ✕로 닫는다.
 */

export type NewsSpotSidebarViewProps = {
  en: boolean;
  items: readonly NewsSpotItem[];
  placeLabel?: string;
  /** 목록 머리말 — 기본은 「이 지점 속보」. 전장 사건 출처 목록은 다른 제목을 넘긴다 */
  title?: string;
  selectedId?: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
};

function clockText(at: number, en: boolean): string {
  if (!Number.isFinite(at)) return "";
  const d = new Date(at);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const age = Date.now() - at;
  if (age > 24 * 3_600_000) {
    const mo = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${mo}-${day} ${hh}:${mm}`;
  }
  return en ? `${hh}:${mm}` : `${hh}:${mm}`;
}

const VERDICT_TONE: Record<string, string> = {
  confirmed: "border-emerald-400/50 text-emerald-200",
  likely: "border-amber-400/50 text-amber-200",
  solo: "border-stone-400/50 text-stone-200",
  nodata: "border-white/25 text-white/60",
};

export function NewsSpotSidebarView({
  en,
  items,
  placeLabel,
  title,
  selectedId = null,
  onSelect,
  onClose,
}: NewsSpotSidebarViewProps) {
  if (items.length === 0) return null;
  return (
    <aside
      data-news-spot-sidebar
      aria-label={en ? "News at this spot" : "이 지점 속보 목록"}
      className={`pointer-events-auto fixed left-[4.5rem] top-[4.75rem] flex w-[min(22rem,calc(100vw-5.5rem))] flex-col overflow-hidden rounded-[2px] border border-white/15 bg-[#050a14] text-white shadow-[0_18px_48px_rgba(0,0,0,0.7)] ${zc("panel")}`}
      style={{ maxHeight: "min(62dvh, 34rem)" }}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-white/90">
            {title ?? (en ? "NEWS AT THIS SPOT" : "이 지점 속보")}
          </span>
          <span
            data-news-spot-count
            className="shrink-0 rounded-full border border-[#ff6a2b]/60 bg-[#ff6a2b]/15 px-1.5 py-0.5 font-mono text-micro font-bold tabular-nums text-[#ffb08a]"
          >
            {en ? `${items.length} items` : `${items.length}건`}
          </span>
          {placeLabel ? (
            <span className="min-w-0 truncate font-sans text-micro text-white/50">{placeLabel}</span>
          ) : null}
        </div>
        <button
          type="button"
          data-news-spot-close
          onClick={onClose}
          aria-label={en ? "Close news list" : "속보 목록 닫기"}
          title={en ? "Close (Esc)" : "닫기 (Esc)"}
          className="h-6 w-6 shrink-0 rounded-[2px] border border-white/15 font-mono text-micro text-white/70 transition duration-150 ease-out hover:border-white/40 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b] motion-reduce:transition-none"
        >
          ✕
        </button>
      </header>

      <ul className="min-h-0 flex-1 overflow-y-auto divide-y divide-white/5" data-news-spot-list>
        {items.map((item) => {
          const selected = item.id === selectedId;
          return (
            <li key={item.id}>
              <button
                type="button"
                data-news-spot-item={item.id}
                data-news-spot-selected={selected ? "1" : "0"}
                onClick={() => onSelect(item.id)}
                className={`flex w-full flex-col gap-1 px-3 py-2 text-left transition duration-150 ease-out focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b] motion-reduce:transition-none ${
                  selected ? "bg-[#ff6a2b]/10" : "hover:bg-white/5"
                }`}
              >
                <span className="flex items-center gap-1.5 font-mono text-micro tabular-nums text-white/50">
                  {item.heading ? (
                    <span
                      data-news-spot-heading
                      className="shrink-0 rounded-[2px] border border-[#c0392b]/60 bg-[#c0392b]/15 px-1 font-bold text-[#ffb3a8]"
                    >
                      {item.heading}
                    </span>
                  ) : null}
                  <span>{clockText(item.at, en)}</span>
                  {item.place ? <span className="truncate text-white/40">· {item.place}</span> : null}
                  {item.source ? <span className="truncate text-white/55">· {item.source}</span> : null}
                </span>
                <span className="font-sans text-meta leading-snug text-white/95">{item.title}</span>
                {item.verdict || item.vetted || item.tier != null || item.independentCount != null ? (
                  <span className="flex flex-wrap items-center gap-1">
                    {item.verdict && item.verdictKey ? (
                      <span
                        data-news-spot-verdict={item.verdictKey}
                        className={`rounded-[2px] border px-1 font-mono text-micro ${
                          VERDICT_TONE[item.verdictKey] ?? "border-white/25 text-white/70"
                        }`}
                      >
                        {item.verdict}
                      </span>
                    ) : null}
                    {item.independentCount != null ? (
                      <span className="rounded-[2px] border border-white/15 px-1 font-mono text-micro text-white/60">
                        {en ? `${item.independentCount} independent` : `독립 매체 ${item.independentCount}곳`}
                      </span>
                    ) : null}
                    {item.vetted ? (
                      <span className="rounded-[2px] border border-white/15 px-1 font-mono text-micro text-white/60">
                        {en ? "Vetted outlet" : "편집 데스크 확인"}
                      </span>
                    ) : null}
                    {item.tier != null ? (
                      <span className="rounded-[2px] border border-white/15 px-1 font-mono text-micro text-white/60">
                        {en ? `Tier ${item.tier}` : `출처 등급 ${item.tier}`}
                      </span>
                    ) : null}
                  </span>
                ) : null}
              </button>
              {item.url ? (
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-news-spot-link={item.id}
                  className="inline-block px-3 pb-2 font-mono text-micro text-[#ffb08a] hover:underline"
                >
                  {en ? "Source link ↗" : "출처 링크 ↗"}
                </a>
              ) : null}
            </li>
          );
        })}
      </ul>

      <p className="shrink-0 border-t border-white/10 px-3 py-1.5 font-sans text-micro leading-snug text-white/45">
        {en
          ? "Same area (≤250 km, last 7 days). Opening a item keeps your camera where it is."
          : "같은 지역(250km 안, 최근 7일)의 속보입니다. 하나를 눌러도 카메라는 그대로입니다."}
      </p>
    </aside>
  );
}

export type NewsSpotSidebarProps = {
  en: boolean;
  items: readonly NewsSpotItem[];
  placeLabel?: string;
  title?: string;
  selectedId?: string | null;
  onSelect: (id: string) => void;
  onClose: () => void;
};

/** ESC로 닫히는 컨테이너 */
export function NewsSpotSidebar({ onClose, ...rest }: NewsSpotSidebarProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return <NewsSpotSidebarView {...rest} onClose={onClose} />;
}
