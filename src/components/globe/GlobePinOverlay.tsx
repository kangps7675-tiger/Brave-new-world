"use client";

import { useCallback, useEffect, useRef, type RefObject } from "react";
import type { NewsStreamItem } from "@/lib/news/types";
import { RelatedBreakingNews } from "@/components/globe/RelatedBreakingNews";
import { clearGlobePin, useGlobePin, type GlobePin } from "@/lib/globePin";
import { formatGlobeCoord } from "@/lib/globeCoordFormat";
import { collectFloatingObstacles, placeCursorTooltip } from "@/lib/floatingPlacement";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import { zc } from "@/lib/uiStack";

/**
 * 고정 핀(Pin) — 지구본 위 인프라·신호 점을 눌렀을 때 그 자리에 꽂히는 작은 링 + 카드.
 *
 *  - 카메라는 옮기지 않는다. 링 위치는 MapLibre `project()` 값만 읽어 지도 `move` 때 다시 잡는다.
 *  - 카드는 핀 옆에 뜨되, 우측 관측 범례·확대/축소·속보창·하단 기둥처럼 `data-floating-obstacle`이
 *    달린 고정 크롬과 겹치면 왼쪽·위로 뒤집는다(floatingPlacement). 뷰포트 밖으로 잘리지 않는다.
 *  - 지도가 아직 없거나 화면 밖이면 카드만 안전한 자리에 둔다(링은 숨김).
 *  - ESC 또는 카드의 ✕ 버튼으로 푼다. 소리 없음.
 */

export type GlobePinViewProps = {
  en: boolean;
  pin: GlobePin | null;
  onClose: () => void;
  /** 관측창(2번)에서만 넘긴다. 카드 본문을 누르면 예측시장 창이 열린다. */
  onOpenPredictionMarket?: () => void;
  /** 이미 받아 둔 뉴스 풀 — 있으면 이 위치의 「관련 속보»를 카드 안에 띄운다 */
  newsPool?: readonly NewsStreamItem[];
  ringRef?: RefObject<HTMLDivElement>;
  cardRef?: RefObject<HTMLElement>;
};

export function GlobePinView({ en, pin, onClose, onOpenPredictionMarket, newsPool = [], ringRef, cardRef }: GlobePinViewProps) {
  if (!pin) return null;
  const coord = formatGlobeCoord(pin) ?? "";
  const categoryLabel =
    pin.category === "infra"
      ? en
        ? "infra"
        : "인프라"
      : en
        ? "signal"
        : "신호";
  return (
    <>
      <div
        ref={ringRef}
        data-globe-pin-ring
        aria-hidden="true"
        className="pointer-events-none fixed left-0 top-0 z-10 -translate-x-1/2 -translate-y-1/2"
        style={{ display: "none" }}
      >
        <span className="block h-8 w-8 animate-pulse rounded-full border border-[#ffb08a] bg-[#ff6a2b]/10 motion-reduce:animate-none" />
        <span className="absolute left-1/2 top-1/2 block h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#ffb08a]" />
        <span className="absolute left-1/2 top-full block h-3 w-px -translate-x-1/2 bg-[#ffb08a]/70" />
      </div>
      <section
        ref={cardRef}
        data-globe-pin-card
        data-globe-pin-category={pin.category}
        data-floating-obstacle="globe-pin-card"
        aria-label={en ? "Pinned point" : "고정 핀"}
        data-globe-pin-opens-market={onOpenPredictionMarket ? "true" : undefined}
        onClick={
          onOpenPredictionMarket
            ? (e) => {
                if ((e.target as HTMLElement).closest("[data-globe-pin-close]")) return;
                onOpenPredictionMarket();
              }
            : undefined
        }
        className={`pointer-events-auto fixed left-0 top-0 w-[min(17rem,calc(100vw-1rem))] rounded-[2px] border border-white/20 bg-[#03070f] p-2 text-white shadow-[0_12px_32px_rgba(0,0,0,0.65)] ${zc("mapControl")} ${onOpenPredictionMarket ? "cursor-pointer" : ""}`}
        style={{ display: "none" }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-[#ffb08a]">
            ⌖ {en ? "PIN" : "고정 핀"} · {categoryLabel}
          </span>
          <button
            type="button"
            onClick={onClose}
            data-globe-pin-close
            aria-label={en ? "Close pin" : "고정 핀 닫기"}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-[2px] border border-white/20 font-mono text-micro text-white/80 transition hover:border-[#ff6a2b]/70 hover:text-white focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ff6a2b] motion-reduce:transition-none"
          >
            ✕
          </button>
        </div>
        <p
          data-globe-pin-title
          className="mt-1 break-words font-sans text-body font-bold leading-tight text-white"
        >
          {pin.title}
        </p>
        {pin.detail ? (
          <p className="mt-0.5 font-sans text-micro leading-snug text-white/80" data-globe-pin-detail>
            {pin.detail}
          </p>
        ) : null}
        {pin.facts.length > 0 ? (
          <ul className="mt-1 flex flex-col gap-0.5" data-globe-pin-facts>
            {pin.facts.slice(0, 3).map((fact, i) => (
              <li key={`${i}:${fact}`} className="font-mono text-micro leading-snug text-white/80">
                {fact}
              </li>
            ))}
          </ul>
        ) : null}
        {pin.source ? (
          <p className="mt-1 font-mono text-micro leading-snug text-white/55" data-globe-pin-source>
            {en ? "Source" : "출처"}: {pin.source}
          </p>
        ) : null}
        {newsPool.length > 0 ? (
          <RelatedBreakingNews
            anchor={{
              id: pin.id,
              title: pin.title,
              detail: [pin.detail, ...pin.facts].filter(Boolean).join(" ") || null,
              lat: Number.isFinite(pin.lat) ? pin.lat : null,
              lng: Number.isFinite(pin.lng) ? pin.lng : null,
            }}
            pool={newsPool}
            en={en}
            tone="dark"
            compact
            limit={2}
          />
        ) : null}
        <div className="mt-1 flex items-center justify-between gap-2">
          <span
            data-globe-pin-coord
            className="font-mono text-micro tabular-nums text-white/55"
          >
            {coord}
          </span>
          <span className="font-mono text-micro text-white/55">
            {onOpenPredictionMarket ? (en ? "Click: prediction markets · ESC" : "누르면 예측시장 · ESC") : "ESC"}
          </span>
        </div>
      </section>
    </>
  );
}

export type GlobePinOverlayProps = {
  en: boolean;
  onOpenPredictionMarket?: () => void;
  globeRef?: RefObject<MapGlobeMethods | null>;
  newsPool?: readonly NewsStreamItem[];
};

export function GlobePinOverlay({ en, globeRef, onOpenPredictionMarket, newsPool = [] }: GlobePinOverlayProps) {
  const pin = useGlobePin();
  const ringRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLElement>(null);

  const onClose = useCallback(() => clearGlobePin(), []);

  // ESC — 핀을 푼다 (다른 창이 이미 처리한 ESC는 건드리지 않는다)
  useEffect(() => {
    if (!pin) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      clearGlobePin();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pin]);

  // 링·카드 위치 — 지도가 움직일 때만 다시 계산한다(React 리렌더 없음)
  useEffect(() => {
    if (!pin) return undefined;
    const ring = ringRef.current;
    const card = cardRef.current;
    if (!ring || !card || typeof window === "undefined") return undefined;

    let stopped = false;
    let raf = 0;

    const placeCard = (px: number, py: number, ringVisible: boolean) => {
      const w = card.offsetWidth || 272;
      const h = card.offsetHeight || 120;
      const viewport = { width: window.innerWidth || 0, height: window.innerHeight || 0 };
      const obstacles = collectFloatingObstacles(card).map((box) => ({
        left: box.left,
        top: box.top,
        width: box.width,
        height: box.height,
      }));
      const next = placeCursorTooltip({
        x: px,
        y: py,
        width: w,
        height: h,
        viewport,
        obstacles,
        offset: 16,
        padding: 10,
      });
      card.style.left = `${next.left}px`;
      card.style.top = `${next.top}px`;
      card.style.display = "";
      ring.style.display = ringVisible ? "" : "none";
      if (ringVisible) {
        ring.style.left = `${Math.round(px)}px`;
        ring.style.top = `${Math.round(py)}px`;
      }
    };

    const apply = () => {
      if (stopped) return;
      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;
      let px = Number.NaN;
      let py = Number.NaN;
      try {
        const methods = globeRef?.current ?? null;
        const map = methods?.getMapLibreMap?.() ?? null;
        const canvas = methods?.renderer?.()?.domElement ?? null;
        if (map && canvas) {
          const p = map.project([pin.lng, pin.lat]);
          const rect = canvas.getBoundingClientRect();
          if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            px = rect.left + p.x;
            py = rect.top + p.y;
          }
        }
      } catch {
        /* 지도가 아직 없거나 스타일 전환 중 — 아래 폴백으로 둔다 */
      }
      const onScreen =
        Number.isFinite(px) && Number.isFinite(py) && px >= -16 && py >= -16 && px <= vw + 16 && py <= vh + 16;
      if (onScreen) {
        placeCard(px, py, true);
        return;
      }
      // 지도가 없거나 핀이 화면 밖(지구 반대편) — 링은 숨기고 카드만 안전한 자리에 둔다
      const safeX = 0;
      const safeY = Math.round(vh * 0.35);
      placeCard(safeX, safeY, false);
    };

    const schedule = () => {
      if (stopped || raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        apply();
      });
    };

    apply();
    let map: ReturnType<NonNullable<MapGlobeMethods["getMapLibreMap"]>> | null = null;
    try {
      map = globeRef?.current?.getMapLibreMap?.() ?? null;
    } catch {
      map = null;
    }
    try {
      map?.on?.("move", schedule);
      map?.on?.("resize", schedule);
    } catch {
      /* 리스너를 못 걸어도 처음 한 번은 자리를 잡았다 */
    }
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      stopped = true;
      if (raf) window.cancelAnimationFrame(raf);
      try {
        map?.off?.("move", schedule);
        map?.off?.("resize", schedule);
      } catch {
        /* ignore */
      }
      window.removeEventListener("resize", schedule);
    };
  }, [pin, globeRef]);

  return <GlobePinView en={en} pin={pin} onClose={onClose} onOpenPredictionMarket={onOpenPredictionMarket} newsPool={newsPool} ringRef={ringRef} cardRef={cardRef} />;
}

export default GlobePinOverlay;
