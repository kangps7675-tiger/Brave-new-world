"use client";

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import type { RefObject } from "react";
import { useMobileFlashBlocked } from "@/hooks/useMobileFlashBlocked";
import {
  getRememberedSpotlightTargets,
  pickActiveSpotlightTarget,
  playSpotlightPing,
  readSpotlightAudioEnv,
  rememberConvergenceSpotlightAlert,
  shouldPlaySpotlightPing,
  subscribeSpotlightTargets,
  type ConvergenceSpotlightTarget,
} from "@/lib/convergenceSpotlight";
import { getFlashAlertState, subscribeFlashAlert } from "@/lib/flashAlert";
import type { MapGlobeMethods } from "@/lib/mapGlobeRef";
import { hasSoundChoice, readSoundEnabled, writeSoundEnabled } from "@/lib/soundPrefs";
import { zc } from "@/lib/uiStack";

/**
 * 3축 이상 수렴 경보 순간의 「집중 조명」(Focus Dim).
 *
 *  - 독립 축 3개 이상인 수렴 경보가 최근 30분 안에 울렸을 때만 왼쪽 위에 「◎ 집중 조명」 알약이 선다.
 *  - 알약을 누르면 지구본 나머지 영역이 40% 어두워지고(`.cv-convergence-spotlight-dim`, `pointer-events: none`
 *    이라 지도 드래그·확대는 그대로 된다) 대상 좌표 주변에 얇은 전술 그리드 링과 원형 포커스 창이 뜬다.
 *  - 링 위치는 MapLibre `project()` 값만 읽어 CSS 변수(`--cv-spot-x/y`)로 옮긴다. 지도가 움직일 때만
 *    한 프레임에 한 번 계산한다(React 리렌더 없음). 지구본을 다시 그리지 않는다.
 *  - 소리는 데스크톱에서 사용자가 명시적으로 소리를 켠 경우에만 켜는 순간 1회 저음 레이더 핑.
 *    모바일·터치·좁은 화면은 무조건 무음이고 소리 토글 자체도 보이지 않는다.
 *  - z-index: 어둠·링은 지도 캔버스(z 0) 바로 위 `z-[10]`(하단 기둥 z 20·지도 크롬 z 100 아래라 글자가 그대로 읽힌다),
 *    알약·카드·닫기 단추는 `mapControl`(200) — 상단 배너(900·1000)와 닫기 버튼(600 이상)과 겹치지 않는다.
 */

/* ── 좌표 추적 ──────────────────────────────────────────────── */

function useSpotlightProjection(
  active: boolean,
  target: ConvergenceSpotlightTarget | null,
  globeRef: RefObject<MapGlobeMethods | null> | undefined,
  layerRef: RefObject<HTMLDivElement>,
): void {
  useEffect(() => {
    if (!active || !target) return undefined;
    const root = layerRef.current;
    if (!root || typeof window === "undefined") return undefined;

    let stopped = false;
    let raf = 0;
    let lastX = Number.NaN;
    let lastY = Number.NaN;
    let lastVisible = "";

    const apply = () => {
      if (stopped) return;
      const methods = globeRef?.current ?? null;
      let x = Number.NaN;
      let y = Number.NaN;
      try {
        const map = methods?.getMapLibreMap?.() ?? null;
        const canvas = methods?.renderer?.()?.domElement ?? null;
        if (map && canvas) {
          const p = map.project([target.lng, target.lat]);
          const rect = canvas.getBoundingClientRect();
          if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) {
            x = rect.left + p.x;
            y = rect.top + p.y;
          }
        }
      } catch {
        /* 지도가 아직 없거나 스타일 전환 중 — 기본 자리(화면 가운데)에 둔다 */
      }
      const vw = window.innerWidth || 0;
      const vh = window.innerHeight || 0;
      const visible =
        Number.isFinite(x) && Number.isFinite(y) && x >= -40 && y >= -40 && x <= vw + 40 && y <= vh + 40;
      const fx = Math.round(Number.isFinite(x) ? x : vw / 2);
      const fy = Math.round(Number.isFinite(y) ? y : vh / 2);
      const visibleFlag = visible ? "1" : "0";
      if (fx !== lastX || fy !== lastY || visibleFlag !== lastVisible) {
        lastX = fx;
        lastY = fy;
        lastVisible = visibleFlag;
        root.style.setProperty("--cv-spot-x", `${fx}px`);
        root.style.setProperty("--cv-spot-y", `${fy}px`);
        root.dataset.spotVisible = visibleFlag;
      }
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
      /* 리스너를 못 걸어도 처음 한 번은 그렸다 */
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
  }, [active, target, globeRef, layerRef]);
}

/* ── 화면(순수 뷰) ────────────────────────────────────────────── */

const pad2 = (n: number) => (n < 10 ? `0${n}` : String(n));

function formatSpotlightTime(ms: number): string {
  if (!Number.isFinite(ms)) return "--:--";
  const d = new Date(ms);
  return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export type ConvergenceSpotlightViewProps = {
  en: boolean;
  /** 지금 집중 조명을 켤 수 있는 3축 이상 수렴 경보. 없으면 아무것도 그리지 않는다 */
  target: ConvergenceSpotlightTarget | null;
  /** 집중 조명이 켜져 있는가 */
  active: boolean;
  /** 데스크톱에서만 소리 토글을 보여 준다 — 모바일은 무음 강제라 토글 자체가 없다 */
  showSoundToggle: boolean;
  /** 명시적으로 소리 ON을 고른 상태인가 */
  soundOn: boolean;
  onToggle: () => void;
  onClose: () => void;
  onToggleSound: () => void;
  layerRef?: RefObject<HTMLDivElement>;
};

/** 얇은 전술 그리드 링 + 원형 포커스 창. viewBox 400×400(반지름 190), CSS가 크기·자리를 맞춘다 */
export function SpotlightReticle({ uid }: { uid: string }) {
  const gridId = `ccg-spot-grid-${uid}`;
  const clipId = `ccg-spot-clip-${uid}`;
  const cx = 200;
  const cy = 200;
  const r = 190;
  const ticks = Array.from({ length: 12 }, (_, i) => {
    const angle = (i * 30 * Math.PI) / 180;
    const major = i % 3 === 0;
    const inner = r - (major ? 18 : 10);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
      x1: cx + cos * inner,
      y1: cy + sin * inner,
      x2: cx + cos * r,
      y2: cy + sin * r,
      major,
    };
  });
  return (
    <svg viewBox="0 0 400 400" width="100%" height="100%" aria-hidden focusable="false">
      <defs>
        <clipPath id={clipId}>
          <circle cx={cx} cy={cy} r={r - 2} />
        </clipPath>
        <pattern id={gridId} width="20" height="20" patternUnits="userSpaceOnUse">
          <path d="M20 0H0V20" fill="none" stroke="rgba(245,158,11,0.22)" strokeWidth="0.6" />
        </pattern>
      </defs>
      {/* 원형 포커스 창 안쪽의 얇은 전술 그리드 */}
      <g clipPath={`url(#${clipId})`}>
        <rect x="0" y="0" width="400" height="400" fill={`url(#${gridId})`} />
        <line x1={cx} y1="0" x2={cx} y2="400" stroke="rgba(245,158,11,0.42)" strokeWidth="1" strokeDasharray="4 6" />
        <line x1="0" y1={cy} x2="400" y2={cy} stroke="rgba(245,158,11,0.42)" strokeWidth="1" strokeDasharray="4 6" />
        <circle cx={cx} cy={cy} r="96" fill="none" stroke="rgba(245,158,11,0.2)" strokeWidth="1" />
      </g>
      {/* 바깥 링과 눈금 */}
      <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(245,158,11,0.9)" strokeWidth="1.5" />
      <circle
        className="motion-safe:animate-pulse"
        cx={cx}
        cy={cy}
        r={r - 22}
        fill="none"
        stroke="rgba(245,158,11,0.28)"
        strokeWidth="1"
        strokeDasharray="2 6"
      />
      {ticks.map((t, i) => (
        <line
          key={i}
          x1={t.x1}
          y1={t.y1}
          x2={t.x2}
          y2={t.y2}
          stroke={t.major ? "rgba(245,158,11,0.95)" : "rgba(245,158,11,0.5)"}
          strokeWidth={t.major ? 1.5 : 1}
        />
      ))}
      {/* 중심 조준 표식 */}
      <circle cx={cx} cy={cy} r="7" fill="none" stroke="rgba(245,158,11,0.85)" strokeWidth="1.2" />
      <line x1={cx - 12} y1={cy} x2={cx - 3} y2={cy} stroke="rgba(245,158,11,0.85)" strokeWidth="1" />
      <line x1={cx + 3} y1={cy} x2={cx + 12} y2={cy} stroke="rgba(245,158,11,0.85)" strokeWidth="1" />
      <line x1={cx} y1={cy - 12} x2={cx} y2={cy - 3} stroke="rgba(245,158,11,0.85)" strokeWidth="1" />
      <line x1={cx} y1={cy + 3} x2={cx} y2={cy + 12} stroke="rgba(245,158,11,0.85)" strokeWidth="1" />
    </svg>
  );
}

export function ConvergenceSpotlightView({
  en,
  target,
  active,
  showSoundToggle,
  soundOn,
  onToggle,
  onClose,
  onToggleSound,
  layerRef,
}: ConvergenceSpotlightViewProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "") || "spot";
  if (!target) return null;

  const name = en ? target.nameEn : target.nameKo;
  const axes = en ? target.axesEn : target.axesKo;
  const timeLabel = formatSpotlightTime(target.at);

  return (
    <>
      {active ? (
        <div
          ref={layerRef}
          data-convergence-spotlight
          data-convergence-spotlight-active="1"
          data-convergence-spotlight-tier={target.tier}
          aria-hidden="true"
          className="cv-convergence-spotlight-root pointer-events-none fixed inset-0 z-[10]"
        >
          <div className="cv-convergence-spotlight-dim" data-convergence-spotlight-dim />
          <div className="cv-convergence-spotlight-ring" data-convergence-spotlight-ring>
            <SpotlightReticle uid={uid} />
          </div>
        </div>
      ) : null}

      {active ? (
        <div
          data-convergence-spotlight-card
          className={`cv-spotlight-dock pointer-events-auto w-[min(20rem,calc(100vw-1.25rem))] rounded-[2px] border border-cv-amber/70 bg-cv-termBg p-2 shadow-[0_12px_32px_rgba(0,0,0,0.65)] ${zc("mapControl")}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-micro font-bold uppercase tracking-[0.12em] text-cv-amberText">
              ◎ {en ? "Spotlight" : "집중 조명"}
            </span>
            <button
              type="button"
              onClick={onClose}
              data-convergence-spotlight-close
              aria-label={en ? "Close the convergence spotlight" : "수렴 집중 조명 닫기"}
              className="flex h-5 w-5 items-center justify-center rounded-[2px] border border-cv-termLine font-mono text-micro text-cv-text2 transition hover:border-cv-amber/70 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              ✕
            </button>
          </div>
          <p
            className="mt-1 font-sans text-body font-bold leading-tight text-cv-text"
            data-convergence-spotlight-name
          >
            {name}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {axes.map((label, i) => (
              <span
                key={`${label}:${i}`}
                data-convergence-spotlight-axis
                className="rounded-[2px] border border-cv-amber/50 px-1 font-mono text-micro font-bold leading-[1.5] text-cv-amberText"
              >
                {label}
              </span>
            ))}
            <span className="ml-0.5 font-mono text-micro text-cv-termMuted" data-convergence-spotlight-axes>
              {en ? `${target.axisCount} independent axes` : `독립 축 ${target.axisCount}개`}
            </span>
          </div>
          <p
            className="mt-1 font-mono text-micro leading-snug text-cv-termMuted"
            data-convergence-spotlight-time
          >
            {en ? `Observed ${timeLabel}` : `관측 ${timeLabel}`} ·{" "}
            {en ? "open for 30 min after the alert" : "경보 후 30분간 열림"}
          </p>
          <p className="mt-1 font-sans text-micro leading-snug text-cv-termMuted">
            {en
              ? "Observed facts and axis names only. No forecast or trade call."
              : "관측 사실과 축 이름만 표시. 예측·매매 의견 없음."}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={onToggle}
              aria-pressed={true}
              data-convergence-spotlight-toggle
              className="h-6 rounded-[2px] border border-cv-amber/70 px-2 font-mono text-micro font-semibold text-cv-amberText transition hover:border-cv-amber focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
            >
              {en ? "Exit spotlight" : "집중 조명 끄기"}
            </button>
            {showSoundToggle ? (
              <button
                type="button"
                onClick={onToggleSound}
                aria-pressed={soundOn}
                data-convergence-spotlight-sound={soundOn ? "on" : "off"}
                className={`h-6 rounded-[2px] border px-2 font-mono text-micro font-semibold transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
                  soundOn
                    ? "border-cv-amber text-cv-amberText"
                    : "border-cv-termLine text-cv-text2 hover:text-cv-text"
                }`}
              >
                {soundOn
                  ? en
                    ? "Ping sound ON"
                    : "핑 소리 ON"
                  : en
                    ? "Ping sound OFF"
                    : "핑 소리 OFF"}
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div
          data-convergence-spotlight-pill
          className={`cv-spotlight-pill pointer-events-auto ${zc("mapControl")}`}
        >
          <button
            type="button"
            onClick={onToggle}
            aria-pressed={false}
            data-convergence-spotlight-toggle
            className="flex h-7 items-center gap-1.5 rounded-[2px] border border-cv-amber/70 bg-cv-termBg px-2 font-mono text-micro font-semibold uppercase tracking-wider text-cv-amberText transition hover:border-cv-amber focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber"
          >
            <span aria-hidden>◎</span>
            <span className="whitespace-nowrap">{en ? "Spotlight" : "집중 조명"}</span>
            <span className="whitespace-nowrap text-cv-text2" data-convergence-spotlight-pill-name>
              {name}
            </span>
            <span className="whitespace-nowrap text-cv-termMuted">
              {en ? `${target.axisCount} axes` : `${target.axisCount}축`}
            </span>
          </button>
        </div>
      )}
    </>
  );
}

/* ── 상태를 든 컨테이너 ───────────────────────────────────────── */

const EMPTY_TARGETS: readonly ConvergenceSpotlightTarget[] = [];

export type ConvergenceSpotlightOverlayProps = {
  en: boolean;
  /** 지구본 접근자 — 대상 좌표를 화면 픽셀로 옮기는 데만 읽는다 */
  globeRef?: RefObject<MapGlobeMethods | null>;
  /** 알약을 눌러 켤 때 대상 좌표로 지구본을 옮긴다(GlobeDashboard의 flyTo) */
  onFocus?: (lat: number, lng: number) => void;
};

function readSoundUiState(): boolean {
  try {
    return readSoundEnabled() && hasSoundChoice();
  } catch {
    return false;
  }
}

export function ConvergenceSpotlightOverlay({
  en,
  globeRef,
  onFocus,
}: ConvergenceSpotlightOverlayProps) {
  const flashState = useSyncExternalStore(subscribeFlashAlert, getFlashAlertState, getFlashAlertState);
  const targets = useSyncExternalStore(
    subscribeSpotlightTargets,
    getRememberedSpotlightTargets,
    () => EMPTY_TARGETS,
  );
  const mobileBlocked = useMobileFlashBlocked();
  const [nowMs, setNowMs] = useState(0);
  const [dismissedId, setDismissedId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [soundOn, setSoundOn] = useState(false);
  const layerRef = useRef<HTMLDivElement | null>(null);

  // 수렴 경보가 울릴 때마다 기억한다 — 배너가 10초 만에 내려가도 30분 안이면 조명을 켤 수 있다
  useEffect(() => {
    if (flashState.banner) rememberConvergenceSpotlightAlert(flashState.banner);
    if (flashState.edge) rememberConvergenceSpotlightAlert(flashState.edge);
  }, [flashState.banner, flashState.edge]);

  // 클라이언트 시계 — SSR·첫 하이드레이션에서는 0(아무것도 그리지 않는다)
  useEffect(() => {
    setNowMs(Date.now());
    setSoundOn(readSoundUiState());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      setSoundOn(readSoundUiState());
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const target = nowMs > 0 ? pickActiveSpotlightTarget(targets, nowMs, dismissedId) : null;
  const active = Boolean(target && activeId && target.id === activeId);

  // 대상이 바뀌거나 30분이 지나면 조명을 내린다
  useEffect(() => {
    if (activeId && (!target || target.id !== activeId)) setActiveId(null);
  }, [activeId, target]);

  const targetRef = useRef<ConvergenceSpotlightTarget | null>(target);
  targetRef.current = target;
  useSpotlightProjection(active, target, globeRef, layerRef);

  const handleToggle = useCallback(() => {
    const current = targetRef.current;
    if (!current) return;
    if (activeId === current.id) {
      setActiveId(null);
      return;
    }
    setActiveId(current.id);
    // 켜는 순간 1회 — 데스크톱 + 명시적 소리 ON일 때만. 모바일·터치·좁은 화면은 무음
    try {
      const env = readSpotlightAudioEnv();
      if (shouldPlaySpotlightPing(env)) playSpotlightPing(env);
    } catch {
      /* 소리를 못 내도 조명은 그대로 켠다 */
    }
    onFocus?.(current.lat, current.lng);
  }, [activeId, onFocus]);

  const handleClose = useCallback(() => {
    const current = targetRef.current;
    setActiveId(null);
    if (current) setDismissedId(current.id);
  }, []);

  const handleToggleSound = useCallback(() => {
    if (mobileBlocked) return;
    const next = !readSoundUiState();
    try {
      writeSoundEnabled(next);
    } catch {
      /* 저장소를 못 쓰면 화면 상태만 바꾼다 */
    }
    setSoundOn(next);
  }, [mobileBlocked]);

  return (
    <ConvergenceSpotlightView
      en={en}
      target={target}
      active={active}
      showSoundToggle={!mobileBlocked}
      soundOn={soundOn}
      onToggle={handleToggle}
      onClose={handleClose}
      onToggleSound={handleToggleSound}
      layerRef={layerRef}
    />
  );
}

export default ConvergenceSpotlightOverlay;
