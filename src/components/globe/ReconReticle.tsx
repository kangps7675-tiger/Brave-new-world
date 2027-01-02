"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { Map as MapLibreMap } from "maplibre-gl";
import { zc } from "@/lib/uiStack";
import type { ReticleTarget } from "@/lib/showreel/reconReticle";

/**
 * 조준경 오버레이 — 열린 가운데 십자선 + 네 모서리 L 브래킷(Option 1).
 *
 * - HTML/SVG 로만 그린다(지도 캔버스·WebGL 추가 없음). `pointer-events: none`.
 * - 화면에는 목표 좌표·출처·좌표 신뢰 등급(`정확한 주소 미공개` / `추정 위치` / `원문 명시 좌표`)을
 *   함께 띄운다. 확실하지 않은 좌표를 확실한 것처럼 보여 주지 않는다.
 * - `calm`(모션 감소·저사양)이면 펄스 링을 멈춘다. 위치 이동은 transform 만 쓴다.
 */

export const RECON_RETICLE_SIZE = 232;

export type ReconReticleState = "locking" | "locked";

export type ReconReticlePosition =
  | { x: number; y: number }
  | { cssVarX: string; cssVarY: string };

export type ReconReticleProps = {
  en: boolean;
  target: ReticleTarget;
  state: ReconReticleState;
  /** 모션 감소·저사양 — 펄스 정지 */
  calm?: boolean;
  /** 없으면 부모 기준 흐름 배치(테스트·중첩용) */
  position?: ReconReticlePosition;
  zClass?: string;
  style?: CSSProperties;
};

function transformFor(position?: ReconReticlePosition): string {
  if (!position) return "none";
  if ("cssVarX" in position) {
    return `translate3d(var(${position.cssVarX}, 50vw), var(${position.cssVarY}, 50vh), 0)`;
  }
  return `translate3d(${Math.round(position.x)}px, ${Math.round(position.y)}px, 0)`;
}

const AMBER = "#f5b14c";

export function ReconReticle({
  en,
  target,
  state,
  calm = false,
  position,
  zClass,
  style,
}: ReconReticleProps) {
  const label = en ? target.labelEn || target.label : target.label;
  const badge = en ? target.badge.en : target.badge.ko;
  const stateLabel =
    state === "locking" ? (en ? "LOCKING ON" : "조준 중") : en ? "LOCKED" : "조준 완료";
  const zoomLabel =
    typeof target.zoom === "number" && Number.isFinite(target.zoom) ? `z ${target.zoom.toFixed(1)}` : null;

  return (
    <div
      data-recon-reticle
      data-reticle-state={state}
      data-reticle-certainty={target.certainty}
      data-reticle-id={target.id}
      aria-hidden="true"
      className={`pointer-events-none fixed left-0 top-0 ${zClass ?? zc("mapControl")}`}
      style={{
        transform: transformFor(position),
        color: AMBER,
        ...style,
      }}
    >
      <div
        className="relative -translate-x-1/2 -translate-y-1/2"
        style={{ width: RECON_RETICLE_SIZE, height: RECON_RETICLE_SIZE }}
      >
        <svg
          viewBox={`0 0 ${RECON_RETICLE_SIZE} ${RECON_RETICLE_SIZE}`}
          width={RECON_RETICLE_SIZE}
          height={RECON_RETICLE_SIZE}
          className="block overflow-visible"
          data-recon-reticle-svg
          fill="none"
          stroke="currentColor"
        >
          {/* 열린 가운데 십자선 — 중심 48px 는 비워 둔다 */}
          <g strokeWidth={1.1} strokeOpacity={0.9}>
            <line x1={116} y1={10} x2={116} y2={90} />
            <line x1={116} y1={142} x2={116} y2={222} />
            <line x1={10} y1={116} x2={90} y2={116} />
            <line x1={142} y1={116} x2={222} y2={116} />
          </g>
          {/* 눈금 */}
          <g strokeWidth={1} strokeOpacity={0.55}>
            <line x1={110} y1={34} x2={122} y2={34} />
            <line x1={110} y1={66} x2={122} y2={66} />
            <line x1={110} y1={166} x2={122} y2={166} />
            <line x1={110} y1={198} x2={122} y2={198} />
            <line x1={34} y1={110} x2={34} y2={122} />
            <line x1={66} y1={110} x2={66} y2={122} />
            <line x1={166} y1={110} x2={166} y2={122} />
            <line x1={198} y1={110} x2={198} y2={122} />
          </g>
          {/* 점선 거리 원 */}
          <circle cx={116} cy={116} r={58} strokeWidth={1} strokeOpacity={0.5} strokeDasharray="2 7" />
          {/* 네 모서리 L 브래킷 */}
          <g strokeWidth={2} strokeOpacity={0.95} strokeLinecap="square">
            <path d="M6 34 V6 H34" />
            <path d="M198 6 H226 V34" />
            <path d="M226 198 V226 H198" />
            <path d="M34 226 H6 V198" />
          </g>
        </svg>

        {/* 펄스 링 — 모션 감소·저사양이면 멈춘다 */}
        <span
          data-reticle-pulse={calm ? "off" : "on"}
          className={`pointer-events-none absolute left-1/2 top-1/2 block h-[122px] w-[122px] -translate-x-1/2 -translate-y-1/2 rounded-full border ${
            calm ? "" : "animate-pulse motion-reduce:animate-none"
          }`}
          style={{ borderColor: "rgba(245,177,76,0.5)" }}
        />

        {/* 위: 잠금 상태 */}
        <div className="absolute -top-7 left-0 right-0 flex items-center justify-between gap-2 whitespace-nowrap font-mono text-micro font-bold uppercase tracking-[0.14em]">
          <span data-reticle-state-label className="rounded-[2px] bg-black/70 px-1.5 py-0.5 text-[#f7c873]">
            ◎ {stateLabel}
          </span>
          {zoomLabel ? (
            <span data-reticle-zoom className="rounded-[2px] bg-black/70 px-1.5 py-0.5 tabular-nums text-[#f7c873]/80">
              {zoomLabel}
            </span>
          ) : null}
        </div>

        {/* 아래: 목표 좌표 · 신뢰 등급 · 출처 · 이름 */}
        <div className="absolute left-0 top-full mt-2 w-[max(232px,18rem)] max-w-[70vw] rounded-[2px] border border-[#f5b14c]/50 bg-black/80 px-2 py-1 font-mono leading-tight">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span data-reticle-coords className="text-meta font-bold tabular-nums text-[#f7c873]">
              {target.coordText}
            </span>
            <span
              data-reticle-badge
              className={`rounded-[2px] border px-1 text-micro font-semibold ${
                target.certainty === "estimated"
                  ? "border-red-400/60 bg-red-500/15 text-red-200"
                  : "border-[#f5b14c]/60 bg-[#f5b14c]/15 text-[#ffd591]"
              }`}
            >
              {badge}
            </span>
          </div>
          <div className="mt-0.5 truncate text-micro font-semibold text-white/90" data-reticle-label>
            {label}
          </div>
          <div className="mt-0.5 truncate text-micro text-white/60" data-reticle-source>
            {en ? "Source" : "출처"} · {target.source}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * 지도 좌표를 따라다니는 조준경 — MapLibre `move`/`resize` 때만 rAF 한 번으로 transform 을 옮긴다.
 * 지도 컨테이너 안에 `position: absolute` 로 놓고 `map.project()` 의 컨테이너 기준 픽셀을 그대로 쓴다.
 * 리렌더 없이 DOM transform 만 바꾼다(초당 프레임 비용 거의 없음).
 */
export function ReconReticleOnMap({
  map,
  en,
  target,
  state,
  calm = false,
}: {
  map: MapLibreMap | null;
  en: boolean;
  target: ReticleTarget;
  state: ReconReticleState;
  calm?: boolean;
}) {
  const anchorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const anchor = anchorRef.current;
    if (!map || !anchor) return undefined;
    let stopped = false;
    let raf = 0;

    const apply = () => {
      if (stopped) return;
      try {
        const p = map.project([target.lng, target.lat]);
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
        anchor.style.transform = `translate3d(${Math.round(p.x)}px, ${Math.round(p.y)}px, 0)`;
        anchor.dataset.reticleVisible = "1";
      } catch {
        /* 지도가 스타일 전환 중이면 다음 move 에서 다시 붙는다 */
      }
    };
    const schedule = () => {
      if (stopped || raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        apply();
      });
    };

    schedule();
    try {
      map.on("move", schedule);
      map.on("resize", schedule);
    } catch {
      /* ignore */
    }
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      stopped = true;
      if (raf) window.cancelAnimationFrame(raf);
      try {
        map.off("move", schedule);
        map.off("resize", schedule);
      } catch {
        /* ignore */
      }
      window.removeEventListener("resize", schedule);
    };
  }, [map, target.lat, target.lng]);

  return (
    <div
      ref={anchorRef}
      data-recon-reticle-anchor
      className="pointer-events-none absolute left-0 top-0"
      style={{ transform: "translate3d(-9999px, -9999px, 0)" }}
    >
      <ReconReticle en={en} target={target} state={state} calm={calm} position={{ x: 0, y: 0 }} />
    </div>
  );
}
