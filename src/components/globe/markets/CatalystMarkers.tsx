"use client";

import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  CATALYST_KIND_COLOR,
  CATALYST_KIND_LABEL,
  relativeAgeLabel,
  usdCompact,
  whaleTapeLine,
  type CatalystMarker,
} from "@/lib/marketCatalysts";
import type { PolymarketWhalesPayload } from "@/lib/polymarket/types";

/**
 * 차트 촉발 마커와 고래 체결 테이프 — 호가창 스타일 차트 위에 얹는 조각.
 *
 * 마커는 차트 위에 절대 위치로 얹은 단추다. hover(title)로 내용이 뜨고 누르면 아래에 그 사건의
 * 시각·제목·출처가 펼쳐진다. 색은 Figma 터미널 신호색: 공식 문서 호박(#f59e0b),
 * 속보 하늘(#38bdf8), 고래 체결 보라(#a78bfa).
 */

export type CatalystPlotBox = { left: number; right: number; top: number; bottom: number };

export function CatalystMarkerOverlay({
  markers,
  plot,
  width,
  height,
  selectedId = null,
  onSelect,
  en,
}: {
  markers: readonly CatalystMarker[];
  plot: CatalystPlotBox;
  width: number;
  height: number;
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  en: boolean;
}) {
  if (markers.length === 0 || width <= 0 || height <= 0) return null;
  const span = plot.right - plot.left;
  const top = Math.max(0, plot.top - 2);
  const lineHeight = Math.max(4, plot.bottom - plot.top + 2);
  return (
    <div className="pointer-events-none absolute inset-0" data-catalyst-overlay>
      {markers.map((marker) => {
        const x = plot.left + marker.ratio * span;
        const pct = Math.min(100, Math.max(0, (x / width) * 100));
        const color = CATALYST_KIND_COLOR[marker.kind];
        const selected = marker.id === selectedId;
        const kindLabel = CATALYST_KIND_LABEL[marker.kind][en ? "en" : "ko"];
        const label = `${kindLabel} · ${marker.timeLabel} · ${marker.title}`;
        return (
          <button
            key={marker.id}
            type="button"
            data-catalyst-marker={marker.kind}
            data-catalyst-id={marker.id}
            data-catalyst-selected={selected ? "1" : undefined}
            aria-pressed={selected}
            aria-label={label}
            title={label}
            onClick={(event) => {
              event.stopPropagation();
              onSelect?.(selected ? null : marker.id);
            }}
            className="pointer-events-auto absolute flex w-[11px] -translate-x-1/2 flex-col items-center border-0 bg-transparent p-0 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            style={{ left: `${pct}%`, top, height: lineHeight }}
          >
            <span
              aria-hidden
              className="block w-px flex-1"
              style={{ background: color, opacity: selected ? 1 : 0.72 }}
            />
            <span
              aria-hidden
              className="block h-[5px] w-[5px] rounded-full"
              style={{
                background: color,
                boxShadow: selected ? "0 0 0 1px #e2e8f0" : undefined,
              }}
            />
          </button>
        );
      })}
    </div>
  );
}

export function CatalystMarkerDetail({
  marker,
  en,
  onClear,
}: {
  marker: CatalystMarker;
  en: boolean;
  onClear?: () => void;
}) {
  const color = CATALYST_KIND_COLOR[marker.kind];
  const kindLabel = CATALYST_KIND_LABEL[marker.kind][en ? "en" : "ko"];
  return (
    <div
      data-catalyst-detail={marker.kind}
      className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-l-2 pl-1.5 font-mono text-micro leading-snug"
      style={{ borderColor: color }}
    >
      <span className="font-bold" style={{ color }}>
        {kindLabel}
      </span>
      <span className="text-cv-termMuted">{marker.timeLabel}</span>
      <span className="text-cv-termText">{marker.title}</span>
      <span className="text-cv-termMuted">{marker.meta}</span>
      {marker.url ? (
        <a
          href={marker.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-cv-amberText underline decoration-dotted underline-offset-2"
        >
          {en ? "Source ↗" : "원문 ↗"}
        </a>
      ) : null}
      {onClear ? (
        <button
          type="button"
          onClick={onClear}
          aria-label={en ? "Close catalyst detail" : "촉발 마커 닫기"}
          className="ml-auto text-cv-termMuted hover:text-cv-termText"
        >
          ✕
        </button>
      ) : null}
    </div>
  );
}

export type WhaleTapeState = {
  status: "idle" | "loading" | "ready" | "failed";
  payload: PolymarketWhalesPayload | null;
  minUsd: number;
};

/** 호가창 차트 아래에 붙는 «실시간 고래 체결 테이프» — 받은 체결만, 없으면 없다고 적는다 */
export function WhaleTape({
  state,
  lang,
  now,
}: {
  state: WhaleTapeState;
  lang: LabelLanguage;
  now: number;
}) {
  const en = lang === "en";
  const minUsd = state.minUsd;
  const trades = state.status === "ready" && state.payload
    ? state.payload.trades.filter((t) => t && Number.isFinite(t.usd) && t.usd >= minUsd)
    : [];
  return (
    <div data-whale-tape data-whale-tape-state={state.status} className="mt-1.5 border-t border-cv-termLine/40 pt-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className={DESK_LABEL}>{en ? "Live whale tape" : "실시간 고래 체결"}</span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termMuted`}>
          {en ? `${usdCompact(minUsd)}+` : `${usdCompact(minUsd)}+`}
          {trades.length > 0 ? ` · ${trades.length}` : ""}
        </span>
      </div>
      {state.status === "loading" ? (
        <p className="mt-0.5 font-mono text-micro text-cv-termMuted" data-whale-tape-loading>
          {en ? "Loading large trades…" : "큰손 체결을 불러오는 중…"}
        </p>
      ) : state.status === "failed" ? (
        <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted" data-whale-tape-failed>
          {en
            ? "Large trades could not be loaded. This is not the same as no large trades."
            : "큰손 체결 자료를 받지 못했습니다. 체결 없음과는 다릅니다."}
        </p>
      ) : state.status === "idle" ? (
        <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted" data-whale-tape-idle>
          {en ? "No condition id for this market — tape unavailable." : "이 마켓에는 컨디션 id가 없어 체결을 조회하지 못합니다."}
        </p>
      ) : trades.length === 0 ? (
        <p className="mt-0.5 font-mono text-micro leading-snug text-cv-termMuted" data-whale-tape-empty>
          {en
            ? `No trade of ${usdCompact(minUsd)} or more in the loaded window.`
            : `불러온 창 안에 ${usdCompact(minUsd)} 이상 큰손 체결이 없습니다.`}
        </p>
      ) : (
        <ul className="mt-0.5 divide-y divide-cv-termLine/30" data-whale-tape-rows>
          {trades.slice(0, 8).map((trade, index) => {
            const wallet = trade.alias ?? `${trade.wallet.slice(0, 6)}…${trade.wallet.slice(-4)}`;
            const side = trade.side === "buy" ? (en ? "BUY" : "매수") : en ? "SELL" : "매도";
            const age = relativeAgeLabel(Date.parse(trade.at), now, en);
            return (
              <li
                key={`${trade.txHash ?? trade.wallet}-${trade.at}-${index}`}
                data-whale-row
                className="flex items-baseline justify-between gap-2 py-0.5 font-mono text-micro"
                title={`${side} · ${wallet} · ${trade.at}`}
              >
                <span className="text-cv-termText" data-whale-line>
                  {whaleTapeLine(trade, now, en)}
                </span>
                <span className="shrink-0 text-cv-termMuted">{wallet}</span>
                <span className="sr-only">{age}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
