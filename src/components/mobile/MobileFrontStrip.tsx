"use client";

import { useEffect, useMemo, useState } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import {
  MOBILE_FRONT_BOX,
  MOBILE_FRONT_LAND_PATH,
  MOBILE_FRONT_VIEW_HEIGHT,
  MOBILE_FRONT_VIEW_WIDTH,
} from "@/data/mobileFrontLand";
import { FRONT_CHIPS, type FrontChipId } from "@/lib/mobileApp/frontChips";
import { haptic } from "@/lib/mobileApp/haptics";
import { MT } from "@/components/mobile/mobileTerminal";
import { visibleInterval } from "@/lib/visibleInterval";

const PAPER = MT.bg;
const MUTED = MT.text3;
const RULE = MT.line;

/** 판(지도) 바탕·바다·땅·해안선 — 사건 지도(MapLibre 다크)와 같은 결 */
const SEA = "#0E1A24";
const LAND = "#33424F";
const COAST = "#5F7891";
const GRID = "rgba(148,180,204,0.11)";

/** 지도에 찍는 점 상한 — 폰에서 마커가 겹치지 않을 만큼만 */
const MAX_DOTS = 26;
/** 이 시간 안에 들어온 사건은 깜빡이는 점 */
const FRESH_MS = 6 * 60 * 60 * 1000;
/** 누를 수 있는 점 — 가장 최근 몇 건만. 나머지는 흐린 점으로만 찍는다 */
const TAPPABLE = 5;

type Dot = {
  id: string;
  title: string;
  x: number;
  y: number;
  fresh: boolean;
  strong: boolean;
};

function hasCoord(item: StackItem): boolean {
  return (
    Number.isFinite(item.lat) &&
    Number.isFinite(item.lng) &&
    !(item.lat === 0 && item.lng === 0) &&
    item.lng >= MOBILE_FRONT_BOX.lngMin &&
    item.lng <= MOBILE_FRONT_BOX.lngMax &&
    item.lat >= MOBILE_FRONT_BOX.latMin &&
    item.lat <= MOBILE_FRONT_BOX.latMax
  );
}

function project(lat: number, lng: number): { x: number; y: number } {
  return {
    x: ((lng - MOBILE_FRONT_BOX.lngMin) / (MOBILE_FRONT_BOX.lngMax - MOBILE_FRONT_BOX.lngMin)) * 100,
    y: ((MOBILE_FRONT_BOX.latMax - lat) / (MOBILE_FRONT_BOX.latMax - MOBILE_FRONT_BOX.latMin)) * 100,
  };
}

/**
 * 폰 사건 탭 맨 위의 "지금 전선" — 기본은 두 줄 요약이다(2026-12-20).
 *
 * 전에 여기 있던 미니 지도(256px)는 지도 탭과 같은 것을 두 번 보여 주면서 첫 화면을
 * 잡아먹었다. 이제 첫 화면에는 다섯 전선 칩과 「지도에서 보기 →」만 두고, 미니 지도는
 * 건수 옆 화살표를 눌러야 펼쳐진다(기본 접힘).
 *
 * 타일도 지도 라이브러리도 받지 않는다. 땅 윤곽은 저장소에 미리 잘라 둔 SVG path 한 줄이고
 * (`src/data/mobileFrontLand.ts`), 점은 지금 들고 있는 사건 좌표를 그대로 옮겨 찍는다.
 * 그래서 첫 화면을 열 때 네트워크도, 지도 초기화도 늘지 않는다.
 *
 * 읽는 법: 땅 위의 점이 보도된 사건, 노란 점은 6시간 안에 들어온 사건, 이름표는 다섯 전선.
 * 점을 누르면 그 사건 파일이 열리고, 판을 누르면 지도 칸으로 넘어간다.
 */
export function MobileFrontStrip({
  items,
  en,
  onOpen,
  onOpenMap,
  loading = false,
  /** 검사용 고정 시각 — 화면은 스스로 시계를 든다 */
  now: nowProp,
}: {
  items: readonly StackItem[];
  en: boolean;
  /** 점을 눌렀을 때 — 그 사건의 사건 파일 */
  onOpen: (id: string) => void;
  /** 판이나 칩을 눌렀을 때 — 지도 칸. 전선 칩이면 그 해역을 가운데에 둔다 */
  onOpenMap: (front?: FrontChipId) => void;
  /** 첫 속보를 기다리는 중 — 점이 비어 있는 것을 "사건 없음"으로 읽히게 두지 않는다 */
  loading?: boolean;
  now?: number;
}) {
  /** 미니 지도는 기본 접힘 — 첫 화면은 칩과 지도 링크만 보여 준다 */
  const [mapOpen, setMapOpen] = useState(false);
  const [clock, setClock] = useState(() => nowProp ?? Date.now());
  useEffect(() => {
    if (nowProp != null) return;
    return visibleInterval(() => setClock(Date.now()), 60_000);
  }, [nowProp]);
  const now = nowProp ?? clock;

  const { dots, total, freshCount } = useMemo(() => {
    const withCoord = items
      .filter(hasCoord)
      .slice()
      .sort((a, b) => (Number.isFinite(b.at) ? b.at : 0) - (Number.isFinite(a.at) ? a.at : 0));
    const top = withCoord.slice(0, MAX_DOTS);
    const out: Dot[] = top.map((item, index) => {
      const point = project(item.lat, item.lng);
      return {
        id: item.id,
        title: item.title,
        x: point.x,
        y: point.y,
        fresh: Number.isFinite(item.at) && now - item.at < FRESH_MS && now >= item.at,
        strong: index < TAPPABLE,
      };
    });
    return {
      dots: out,
      total: withCoord.length,
      freshCount: withCoord.filter((i) => Number.isFinite(i.at) && now - i.at < FRESH_MS && now >= i.at)
        .length,
    };
  }, [items, now]);

  const tappable = dots.filter((d) => d.strong).slice(0, TAPPABLE);
  const countText =
    loading && total === 0
      ? en
        ? "loading…"
        : "불러오는 중…"
      : total > 0
        ? en
          ? `${total} on the board${freshCount > 0 ? ` · ${freshCount} in 6h` : ""}`
          : `사건 ${total}건${freshCount > 0 ? ` · 6시간 ${freshCount}건` : ""}`
        : en
          ? "no event placed yet"
          : "올릴 사건 없음";

  return (
    <section
      className="border-b px-3 pb-1.5 pt-1.5"
      style={{ borderColor: RULE, background: PAPER }}
      aria-label={en ? "Fronts right now" : "지금 전선"}
      data-mobile-front-strip
    >
      <div className="flex items-center gap-2">
        <h2 className="shrink-0 font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MT.amber }}>
          {en ? "Fronts right now" : "지금 전선"}
        </h2>
        <button
          type="button"
          onClick={() => {
            haptic("tap");
            setMapOpen((v) => !v);
          }}
          aria-expanded={mapOpen}
          aria-controls="mobile-front-mini-map"
          aria-label={en ? "Show the mini map" : "미니 지도 펼치기"}
          data-mobile-front-count
          data-mobile-front-map-toggle
          className="flex min-h-[44px] min-w-0 items-center gap-1 text-left text-meta tabular-nums"
          style={{ color: MUTED }}
        >
          <span className="min-w-0 truncate">{countText}</span>
          <span aria-hidden className="shrink-0 text-micro">
            {mapOpen ? "▴" : "▾"}
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            haptic("front");
            onOpenMap();
          }}
          className="ml-auto flex min-h-[44px] shrink-0 items-center rounded-[2px] border px-2.5 font-mono text-micro font-semibold active:bg-cv-termLine/40 motion-reduce:transition-none"
          style={{ borderColor: "rgba(245,158,11,0.55)", background: MT.amberWash, color: MT.amber }}
          data-mobile-front-open-map
        >
          {en ? "Map →" : "지도에서 보기 →"}
        </button>
      </div>

      <div
        role="group"
        aria-label={en ? "Jump to a front on the map" : "지도에서 전선 보기"}
        className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
        data-mobile-front-chips
      >
        {FRONT_CHIPS.map((front) => (
          <button
            key={front.id}
            type="button"
            onClick={() => {
              haptic("front");
              onOpenMap(front.id);
            }}
            data-mobile-front-chip={front.id}
            className="flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-[2px] border px-2.5 text-micro font-semibold active:bg-cv-termLine/40 motion-reduce:transition-none"
            style={{ borderColor: RULE, background: MT.panel, color: MT.text2 }}
          >
            {en ? front.labelEn : front.labelKo}
          </button>
        ))}
      </div>

      <div id="mobile-front-mini-map" hidden={!mapOpen}>
      <div
        className="relative mt-1.5 overflow-hidden rounded-[2px] border"
        style={{ borderColor: RULE, background: SEA }}
      >
        <svg
          viewBox={`0 0 ${MOBILE_FRONT_VIEW_WIDTH} ${MOBILE_FRONT_VIEW_HEIGHT}`}
          className="block h-auto w-full"
          role="img"
          aria-label={
            en
              ? "Small map of Europe, the Middle East and East Asia with reported events marked"
              : "유럽·중동·동아시아 작은 지도 — 보도된 사건 위치 표시"
          }
          data-mobile-front-map
        >
          {/* 위선·경선 — 지도라는 것만 알려 주는 옅은 격자 */}
          <g stroke={GRID} strokeWidth="0.14">
            {[0, 20, 40, 60, 80, 100].map((step) => (
              <line key={`v${step}`} x1={step} y1={0} x2={step} y2={MOBILE_FRONT_VIEW_HEIGHT} />
            ))}
            {[0, 18, 36, 54].map((step) => (
              <line key={`h${step}`} x1={0} y1={step} x2={MOBILE_FRONT_VIEW_WIDTH} y2={step} />
            ))}
          </g>
          <path d={MOBILE_FRONT_LAND_PATH} fill={LAND} fillRule="evenodd" stroke={COAST} strokeWidth="0.22" />
          {/* 다섯 전선 이름표 */}
          {FRONT_CHIPS.map((front) => {
            const point = project(front.lat, front.lng);
            const x = (point.x / 100) * MOBILE_FRONT_VIEW_WIDTH;
            const y = (point.y / 100) * MOBILE_FRONT_VIEW_HEIGHT;
            // 이름표가 띠 밖으로 나가거나 옆 이름표와 겹치지 않게 점의 왼쪽에 붙이는 자리
            const onLeft = front.id === "korea" || front.id === "blackSea";
            return (
              <g key={front.id} data-mobile-front-label={front.id}>
                <circle cx={x} cy={y} r={0.55} fill="#8FB4CE" />
                <text
                  x={onLeft ? x - 1.3 : x + 1.3}
                  y={y + 1.1}
                  fontSize={3.2}
                  textAnchor={onLeft ? "end" : "start"}
                  fill="#BCD3E4"
                  className="font-mono"
                >
                  {en ? front.labelEn : front.labelKo}
                </text>
              </g>
            );
          })}
          {/* 누를 수 없는 점 — 흐리게만 */}
          {dots
            .filter((d) => !d.strong)
            .map((dot) => (
              <circle
                key={dot.id}
                cx={(dot.x / 100) * MOBILE_FRONT_VIEW_WIDTH}
                cy={(dot.y / 100) * MOBILE_FRONT_VIEW_HEIGHT}
                r={dot.fresh ? 0.9 : 0.65}
                fill={dot.fresh ? "#FBBF63" : "#E48181"}
                opacity={dot.fresh ? 0.85 : 0.55}
              />
            ))}
        </svg>

        {/* 누를 수 있는 점 — 손가락 크기를 지키려고 HTML 단추로 얹는다 */}
        {tappable.map((dot) => (
          <button
            key={dot.id}
            type="button"
            onClick={() => {
              haptic("tap");
              onOpen(dot.id);
            }}
            aria-label={en ? `Open case file: ${dot.title}` : `사건 파일 열기: ${dot.title}`}
            data-mobile-front-dot={dot.id}
            className="absolute flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full"
            style={{ left: `${dot.x}%`, top: `${dot.y}%` }}
          >
            <span className="relative flex h-3 w-3 items-center justify-center">
              {dot.fresh ? (
                <span
                  aria-hidden
                  className="absolute inset-0 animate-ping rounded-full bg-amber-300/40 motion-reduce:animate-none"
                />
              ) : null}
              <span
                className="relative block h-2 w-2 rounded-full ring-1 ring-white/60"
                style={{ background: dot.fresh ? "#FBBF63" : "#F87171" }}
              />
            </span>
          </button>
        ))}

        {total === 0 && !loading ? (
          <p
            className="absolute inset-x-0 bottom-0 px-2 pb-1 text-micro"
            style={{ color: "#9FB6C8" }}
            data-mobile-front-empty
          >
            {en ? "No event to place yet." : "지도에 찍을 사건이 없습니다."}
          </p>
        ) : null}
      </div>

      <p className="mt-1 text-micro" style={{ color: MUTED }}>
        {en
          ? "Dots are reported events at approximate positions. Tap one to open its case file."
          : "점은 보도된 사건의 대략 위치입니다. 점을 누르면 그 사건 파일이 열립니다."}
      </p>
      </div>
    </section>
  );
}

export default MobileFrontStrip;
