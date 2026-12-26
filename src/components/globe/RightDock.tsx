"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { DESK_COLUMN_WIDTH, DESK_HAIRLINE, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import { DockExpandedContext } from "@/components/globe/dockExpandContext";

export type RightDockEntry = {
  id: string;
  /** 이름표 — 일곱 칸이 26rem 한 줄에 다 들어가도록 두 글자로 짧게 쓴다. 온전한 이름은 title에 */
  label: string;
  /** 온전한 이름. 툴팁과 스크린리더가 이걸 읽는다 */
  title?: string;
  /** 이름표 옆 숫자 (0이면 안 보인다) */
  count?: number | null;
  content: ReactNode;
};

type Props = {
  lang: LabelLanguage;
  entries: RightDockEntry[];
  /** 폰: 화면 아래에서 올라오는 띠 */
  compact?: boolean;
  /** 하단 서랍 안에 넣을 때 — 폭·최대높이를 시트에 맡기고 한 칸만 그린다 */
  embedded?: boolean;
  /** 열린 칸이 바뀔 때 알린다 — 칸 내용이 필요한 시점에만 자료를 받게 하려는 용도 */
  onActiveChange?: (id: string | null) => void;
  /** 다른 화면(양피지 등)에서 특정 칸을 열어 달라고 할 때. nonce가 바뀌면 다시 연다 */
  openRequest?: { id: string; nonce: number } | null;
  /** 처음 열어 둘 칸. 없으면 접힌 채로 시작한다 */
  defaultOpenId?: string | null;
};

/**
 * 우측 도크 — 선박 사건·전쟁위험 보험료·충돌 추세·해역 판단·전선 속보가
 * 저마다 `fixed`로 떠서 서로 겹치던 것을 한 상자로 묶는다.
 *
 * 이름표 줄은 늘 보이고, 펼쳐진 칸은 한 번에 하나다.
 * 펼친 칸 오른쪽 위의 ⤢를 누르면 같은 칸이 화면 가운데 큰 창으로 커진다.
 * 칸의 내용은 한 번만 만들어 두고 자리만 옮기므로, 크게 키워도 불러 둔 자료와
 * 고른 달·탭이 그대로 남는다.
 */
export function RightDock({ lang, entries, compact = false, embedded = false, onActiveChange, openRequest, defaultOpenId = null }: Props) {
  const en = lang === "en";
  const [openId, setOpenId] = useState<string | null>(defaultOpenId);
  const [expanded, setExpanded] = useState(false);
  const active = entries.find((entry) => entry.id === openId) ?? null;

  const hostRef = useRef<HTMLDivElement | null>(null);
  const inlineSlotRef = useRef<HTMLDivElement | null>(null);
  const bigSlotRef = useRef<HTMLDivElement | null>(null);
  if (hostRef.current == null && typeof document !== "undefined") {
    const el = document.createElement("div");
    el.className = "min-h-0";
    hostRef.current = el;
  }

  const isExpanded = expanded && active != null;

  // 양피지의 「추이 보기」처럼 밖에서 칸을 열어 달라고 하면 그 칸을 연다
  const seenRequest = useRef<number | null>(null);
  useEffect(() => {
    if (!openRequest || seenRequest.current === openRequest.nonce) return;
    seenRequest.current = openRequest.nonce;
    setOpenId(openRequest.id);
    setExpanded(false);
    onActiveChange?.(openRequest.id);
  }, [openRequest, onActiveChange]);

  // 내용이 담긴 상자를 작은 자리와 큰 자리 사이로 옮긴다 (다시 만들지 않는다)
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const slot = isExpanded ? bigSlotRef.current : inlineSlotRef.current;
    if (slot && host.parentElement !== slot) slot.appendChild(host);
  });

  useEffect(() => {
    if (!isExpanded) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isExpanded]);

  const select = (id: string) => {
    if (id === openId) {
      setOpenId(null);
      setExpanded(false);
      onActiveChange?.(null);
    } else {
      setOpenId(id);
      onActiveChange?.(id);
    }
  };

  return (
    <section
      className={`pointer-events-auto flex min-h-0 flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_10px_28px_rgba(0,0,0,0.6)] ${
        compact || embedded ? "w-full" : `${DESK_COLUMN_WIDTH} self-end`
      }`}
      aria-label={en ? "Map dock" : "지도 옆 도크"}
      data-right-dock
    >
      {/* 이름표 줄은 기둥이 좁아져도 절대 줄지 않는다 — 줄어들 몫은 아래 칸이 스크롤로 감당한다.
          활성 탭은 터미널 호박색 밑줄과 글자로 표시한다. */}
      <div
        role="tablist"
        aria-label={en ? "Map dock panels" : "지도 옆 도크 칸"}
        className={`shrink-0 flex-wrap divide-x divide-cv-termLine border-b border-cv-termLine bg-cv-termPanel ${
          embedded && entries.length === 1 ? "hidden" : "flex"
        }`}
      >
        {entries.map((entry) => {
          const on = active?.id === entry.id;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              id={`right-dock-tab-${entry.id}`}
              aria-selected={on}
              aria-controls={`right-dock-panel-${entry.id}`}
              title={entry.title ?? entry.label}
              className={`flex min-w-0 flex-auto items-center justify-center gap-1 px-1.5 py-1.5 font-mono text-micro font-semibold uppercase tracking-[0.08em] transition motion-reduce:transition-none ${
                on
                  ? "bg-cv-termBg text-cv-amberText shadow-[inset_0_-2px_0_0_rgb(var(--cv-amber))]"
                  : "bg-cv-termPanel text-cv-termMuted hover:bg-cv-termRaised hover:text-cv-termText"
              }`}
              onClick={() => select(entry.id)}
            >
              <span className="truncate">{entry.label}</span>
              {typeof entry.count === "number" && entry.count > 0 ? (
                <span
                  className={`${DESK_NUM} shrink-0 border px-1 text-micro leading-[1.3] ${
                    on
                      ? "border-cv-amber/45 bg-cv-amber/10 text-cv-amberText"
                      : "border-cv-termLine bg-cv-termLine/40 text-cv-termMuted"
                  }`}
                >
                  {entry.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {active ? (
        <div
          id={`right-dock-panel-${active.id}`}
          role="tabpanel"
          aria-labelledby={`right-dock-tab-${active.id}`}
          className={`min-h-0 flex-1 border-t ${DESK_HAIRLINE}`}
          data-right-dock-panel={active.id}
        >
          <div className="flex justify-end border-b border-cv-termLine bg-cv-termPanel px-1.5 py-0.5">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label={en ? "Enlarge this panel" : "이 칸을 크게 보기"}
              title={en ? "Enlarge" : "크게 보기"}
              className="font-mono text-micro font-semibold uppercase tracking-[0.08em] text-cv-amberText transition-colors hover:text-amber-300"
              data-dock-expand
            >
              {en ? "Enlarge ⤢" : "크게 보기 ⤢"}
            </button>
          </div>
          <div
            ref={inlineSlotRef}
            className={`intel-scroll-y min-h-0 overflow-y-auto ${compact && !embedded ? "max-h-[42dvh]" : ""}`}
          />
        </div>
      ) : null}

      {active && hostRef.current
        ? createPortal(
            <DockExpandedContext.Provider value={isExpanded}>{active.content}</DockExpandedContext.Provider>,
            hostRef.current,
          )
        : null}

      {isExpanded && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed inset-0 z-[600] flex items-stretch justify-center bg-black/80 p-2 sm:p-6"
              onMouseDown={(event) => {
                if (event.target === event.currentTarget) setExpanded(false);
              }}
              data-dock-expanded
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label={active?.title ?? active?.label}
                className="flex min-h-0 w-full max-w-[64rem] flex-col overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_16px_48px_rgba(0,0,0,0.7)]"
              >
                <div className="flex items-center justify-between border-b border-cv-termLine bg-cv-termPanel px-3 py-1.5">
                  <span className="font-mono text-caption font-semibold uppercase tracking-[0.08em] text-cv-amberText">
                    {active?.title ?? active?.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpanded(false)}
                    className="border border-cv-termLine px-2 py-0.5 font-mono text-micro text-cv-termText transition-colors hover:border-cv-amber/45 hover:text-cv-amberText"
                    data-dock-collapse
                  >
                    {en ? "Close ✕  (Esc)" : "닫기 ✕  (Esc)"}
                  </button>
                </div>
                <div
                  ref={bigSlotRef}
                  className="intel-scroll-y min-h-0 flex-1 overflow-y-auto"
                  style={{ zoom: compact ? 1.1 : 1.3 }}
                />
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  );
}
