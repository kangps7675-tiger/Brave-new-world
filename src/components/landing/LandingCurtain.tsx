"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/hooks/useReducedMotion";
import { useDialog } from "@/hooks/useDialog";
import { setLandingCurtainActive } from "@/lib/landingCurtainState";
import { holdLandingSound } from "@/lib/landingSoundGate";
import { z } from "@/lib/uiStack";
import { readLangChoiceDone } from "@/components/globe/formatters";
import { loadLayerPrefs } from "@/lib/layerPrefs";
import { landingCopy } from "@/components/landing/landingCopy";
import { LandingContent, type EnterPlace, type FlyPointHandler } from "@/components/landing/LandingContent";
import { LANDING_FLY_ALTITUDE, type LandingFlyTarget } from "@/lib/landingFly";
import { requestGlobeFlight } from "@/lib/globeFlightRequest";
import { armKeyboardGuide } from "@/lib/keyboardGuide";
import { publishLandingLanguage, readLandingLanguageChoice, useLandingLanguage } from "@/lib/landingLanguage";
import {
  isLandingCurtainLifted,
  markLandingCurtainLifted,
  nextLandingCurtainPhase,
  type LandingCurtainEvent,
  type LandingCurtainPhase,
} from "@/lib/landingCurtainEntry";

/**
 * 첫 화면 — 로딩 창 자리에 랜딩을 덮는다. 첫 방문이든 재방문이든 매번 보인다(2026-12-07).
 * 공유 링크로 온 사람에게만 덮지 않는다(판단은 `@/lib/landingCurtainPolicy`).
 * 지구본만 봐서는 반짝이는 게 무슨 뜻인지 모르고 닫아 버리기 때문이다(2026-10-20 결정).
 *
 * 지구본(GlobeDashboard)은 이 막 아래에서 평소처럼 부팅한다. 사람이 랜딩을 읽는 동안
 * 로딩이 끝나고, "지구본 열기"를 누르면 안개가 걷히듯 막이 사라지면서 이미 떠 있는 지구본이 드러난다.
 * 준비 전에 누르면 예약해 두었다가 준비되는 즉시 걷는다.
 *
 * ── 진입은 한 방향이다 (2026-12-13) ─────────────────────────────
 * "지구본 열기"를 누른 뒤 로딩이 18%에서 88%로 오르거나 리렌더가 일어나도 막이 다시
 * 덮이면 안 된다. 그래서 상태를 `@/lib/landingCurtainEntry`의 표 하나로만 움직이고,
 * 걷었다는 사실은 컴포넌트가 아니라 **모듈 래치**에 남긴다 — 이 페이지 로드에서
 * 막이 어떤 이유로 다시 마운트되어도 걷힌 막은 두 번 다시 서지 않는다.
 *
 * 안개는 WebGL이 아니라 저해상도 2D 캔버스다(약 200×110 픽셀을 CSS로 늘리고 blur).
 * 지구본이 GPU를 쓰는 순간에 셰이더를 하나 더 띄우면 저사양 기기에서 끊긴다.
 *
 * ── 눌렀으면 그 자리로 간다 (2026-12-15) ─────────────────────
 * 막 위의 사건 카드·길목 점은 "어디서 났는지"를 보여 주는 자리다. 눌러도 기본 자리에 서면
 * 보여 준 것과 도착한 곳이 달라진다. 그래서 누를 때 좌표를 `requestGlobeFlight`로 남기고
 * 막을 걷는다. 지구본이 아직 부팅 중이면 그 훅이 들고 있다가 준비되는 순간 날아간다
 * (`@/components/globe/hooks/useGlobeFlightRequest`).
 */

/**
 * 안개가 걷히는 시간. 누르고 나서 지구본이 드러나기까지 1초 안쪽이어야 "눌렀더니 열렸다"로 읽힌다.
 */
const LIFT_MS = 1000;
const REDUCED_LIFT_MS = 250;
const FOG_W = 260;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 타일 반복되는 값 노이즈(fbm). 한 번만 만든다. */
function buildNoise(w: number, h: number): Float32Array {
  const lattice = (cells: number) => {
    const g = new Float32Array((cells + 1) * (cells + 1));
    for (let i = 0; i < g.length; i++) g[i] = Math.random();
    return { g, cells };
  };
  const octaves = [lattice(4), lattice(8), lattice(16), lattice(32)];
  const weights = [0.46, 0.3, 0.16, 0.08];
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      octaves.forEach(({ g, cells }, k) => {
        const fx = (x / w) * cells;
        const fy = (y / h) * cells;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        const tx = fx - x0;
        const ty = fy - y0;
        const sx = tx * tx * (3 - 2 * tx);
        const sy = ty * ty * (3 - 2 * ty);
        const row = cells + 1;
        const a = g[y0 * row + x0];
        const b = g[y0 * row + x0 + 1];
        const c = g[(y0 + 1) * row + x0];
        const d = g[(y0 + 1) * row + x0 + 1];
        v += weights[k] * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      });
      out[y * w + x] = v;
    }
  }
  return out;
}

/**
 * 막 위의 「지구본 열기」 — 랜딩 본문(LandingContent의 ENTER_CLASS)과 같은 관제판 단추다.
 * 막이 걷히는 1초 동안에도 같은 자리에 같은 색이 남아야 "눌렀더니 열렸다"로 읽힌다.
 */
const ENTER_CLASS: Record<EnterPlace, string> = {
  nav: "inline-flex cursor-pointer items-center gap-1.5 border border-cv-neon/50 bg-cv-neon/10 px-3 py-2 font-mono text-meta uppercase tracking-[0.12em] text-cv-neon no-underline transition-colors hover:bg-cv-neon/20 motion-reduce:transition-none",
  hero: "group inline-flex cursor-pointer items-center justify-center gap-2 bg-cv-neon px-5 py-3 font-mono text-meta font-semibold uppercase tracking-[0.12em] text-cv-void no-underline transition-all hover:bg-cv-neon/90 hover:shadow-[0_0_32px_-8px_rgb(var(--cv-neon)/0.65)] motion-reduce:transition-none",
  footer:
    "group inline-flex cursor-pointer items-center justify-center gap-2 bg-cv-neon px-5 py-3 font-mono text-meta font-semibold uppercase tracking-[0.12em] text-cv-void no-underline transition-all hover:bg-cv-neon/90 hover:shadow-[0_0_32px_-8px_rgb(var(--cv-neon)/0.65)] motion-reduce:transition-none",
};

export function LandingCurtain({
  progress,
  ready,
  onLifted,
}: {
  /** 지구본 부팅 진행률 0–100 */
  progress: number;
  /** 지구본이 다 떴는지 (onBootReady) */
  ready: boolean;
  /** 막이 완전히 사라진 뒤 — 부모가 언마운트한다 */
  onLifted: () => void;
}) {
  /**
   * 진입 칸. 이미 걷힌 페이지 로드라면(재마운트) 곧바로 종착점에서 시작해
   * 한 프레임도 다시 덮지 않는다.
   */
  const [phase, setPhase] = useState<LandingCurtainPhase>(() =>
    isLandingCurtainLifted() ? "lifted" : "covered",
  );
  const lifting = phase === "lifting";
  const queued = phase === "queued";
  const originRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const contentRef = useRef<HTMLDivElement>(null);
  const fogRef = useRef<HTMLCanvasElement>(null);
  /** 막이 떠 있는 동안 Tab이 아래 지구본 컨트롤로 새지 않게 가둔다. Esc로는 닫지 않는다. */
  const dialogRef = useDialog<HTMLDivElement>({ open: phase === "covered" || queued, closeOnEscape: false });
  /** 걷힘 애니메이션은 한 번만 시작한다 — 재렌더가 되감아 랜딩을 되살리지 못하게. */
  const liftStartedRef = useRef(false);
  const liftedReportedRef = useRef(false);
  // 막이 떠 있는 동안 속보 팝업·타전음·본 지구본 소리를 막는다 (막이 언마운트되면 풀린다)
  useLayoutEffect(() => {
    setLandingCurtainActive(true);
    const releaseSound = holdLandingSound();
    return () => {
      setLandingCurtainActive(false);
      releaseSound();
    };
  }, []);
  const onLiftedRef = useRef(onLifted);
  onLiftedRef.current = onLifted;

  const copy = landingCopy(useLandingLanguage());
  const pct = Math.min(100, Math.max(0, Math.round(progress)));

  const send = useCallback((event: LandingCurtainEvent) => {
    setPhase((cur) => nextLandingCurtainPhase(cur, event));
  }, []);

  const requestLift = useCallback(
    (event: React.MouseEvent<HTMLElement>, target?: LandingFlyTarget | null) => {
      if (!readLangChoiceDone()) {
        publishLandingLanguage(readLandingLanguageChoice() ?? loadLayerPrefs().labelLanguage);
      }
      const r = event.currentTarget.getBoundingClientRect();
      originRef.current = {
        x: (r.left + r.width / 2) / window.innerWidth,
        y: (r.top + r.height / 2) / window.innerHeight,
      };
      // 눌러서 고른 자리 — 막이 걷히는 동안 지구본이 미리 거기로 간다
      if (target) {
        requestGlobeFlight({
          lat: target.lat,
          lng: target.lng,
          altitude: target.altitude ?? LANDING_FLY_ALTITUDE,
        });
      }
      // 누른 시각을 적어 둔다. 2초 뒤 키보드 안내 창이 같이 열린다(`@/lib/keyboardGuide`)
      armKeyboardGuide();
      send({ type: "click", ready });
    },
    [ready, send],
  );

  /** 길목 점·칩 — 막을 걷으며 그 자리로 간다 */
  const flyToPoint = useCallback<FlyPointHandler>(
    (target, event) => requestLift(event, target),
    [requestLift],
  );

  /** 예약해 둔 사람 — 준비가 끝나는 순간 함께 걷는다. 진행률은 여기에 닿지 않는다. */
  useEffect(() => {
    if (ready) send({ type: "boot-ready" });
  }, [ready, send]);

  useEffect(() => {
    if (phase !== "lifting" || liftStartedRef.current) return;
    liftStartedRef.current = true;
    const content = contentRef.current;
    const reduced = prefersReducedMotion();
    const start = performance.now();
    let raf = 0;

    const finish = () => {
      markLandingCurtainLifted();
      send({ type: "lift-finished" });
    };

    if (reduced) {
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / REDUCED_LIFT_MS);
        if (content) content.style.opacity = String(1 - t);
        if (t < 1) raf = requestAnimationFrame(tick);
        else finish();
      };
      raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }

    const canvas = fogRef.current;
    const ctx = canvas?.getContext("2d");
    const w = FOG_W;
    const h = Math.max(60, Math.min(400, Math.round((FOG_W * window.innerHeight) / Math.max(1, window.innerWidth))));
    const pad = 40;
    // 결이 다른 노이즈 두 겹을 반대 방향으로 흘려 솜뭉치가 서로 스치며 풀리는 느낌을 낸다
    const noise = buildNoise(w + pad, h);
    const noise2 = buildNoise(w + pad, h);
    const img = ctx ? ctx.createImageData(w, h) : null;
    if (canvas) {
      canvas.width = w;
      canvas.height = h;
    }
    const { x: ox, y: oy } = originRef.current;
    const maxD = Math.hypot(Math.max(ox, 1 - ox), Math.max(oy, 1 - oy));
    const dist = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        dist[y * w + x] = Math.hypot(x / w - ox, y / h - oy) / maxD;
      }
    }

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / LIFT_MS);
      // 랜딩은 안개에 먼저 잠기고, 그 다음 안개가 버튼 쪽부터 바깥으로 흩어진다.
      if (content) {
        content.style.opacity = String(1 - smooth(0.1, 0.55, t));
        content.style.filter = `blur(${(smooth(0, 0.55, t) * 12).toFixed(1)}px)`;
        content.style.transform = `scale(${1 + smooth(0, 0.55, t) * 0.03})`;
      }
      if (ctx && img) {
        const cover = smooth(0, 0.35, t) * (1 - smooth(0.85, 1, t));
        const thr = smooth(0.12, 0.98, t) * 1.9 - 0.45;
        const drift = Math.floor(t * pad);
        const data = img.data;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = y * w + x;
            const row = y * (w + pad);
            const raw = noise[row + x + drift] * 0.62 + noise2[row + x + (pad - drift)] * 0.38;
            // 중간값을 부풀려 덩어리(솜뭉치)는 도톰하게, 가장자리는 올이 풀리듯 옅게
            const n = smooth(0.2, 0.8, raw);
            const s = n * 0.72 + dist[i] * 0.28;
            const a = cover * smooth(thr - 0.45, thr + 0.25, s);
            const p = i * 4;
            // 뭉친 곳은 하얗고 얇은 곳은 살짝 푸른 회색 — 솜털의 명암
            data[p] = 214 + n * 36;
            data[p + 1] = 222 + n * 29;
            data[p + 2] = 230 + n * 23;
            data[p + 3] = a * 244;
          }
        }
        ctx.putImageData(img, 0, 0);
      }
      if (t < 1) raf = requestAnimationFrame(tick);
      else finish();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, send]);

  /** 걷힘 끝 — 부모에게 알린다. 한 번만. */
  useEffect(() => {
    if (phase !== "lifted" || liftedReportedRef.current) return;
    liftedReportedRef.current = true;
    onLiftedRef.current();
  }, [phase]);

  const label = (place: EnterPlace) => {
    if (ready || lifting) return copy.openGlobe;
    if (queued) return place === "nav" ? copy.curtainSoonNav(pct) : copy.curtainSoon(pct);
    return place === "nav" ? copy.curtainPct(pct) : copy.curtainPrep(pct);
  };

  // 걷힌 페이지 로드 — 덮는 것은 아무것도 그리지 않는다(부모가 곧 언마운트한다).
  if (phase === "lifted") return null;

  return (
    <>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal={lifting ? undefined : true}
        aria-label={copy.curtainAria}
        /**
         * 걷히는 동안 이 막은 이미 장식이다 — 클릭은 아래 지구본으로 통과시키고,
         * 포커스·스크린리더에는 보이지 않게 한다. 걷히는 1초 사이에 Tab이
         * 사라지는 랜딩 버튼으로 빨려 들어가는 일을 막는다.
         */
        {...(lifting ? ({ inert: "" } as Record<string, string>) : {})}
        aria-hidden={lifting || undefined}
        style={{
          position: "fixed",
          inset: 0,
          // 양피지·전체화면 창(immersive 700)이 막 위로 뜨지 않게 한 칸 위, 진입 게이트(800) 아래
          zIndex: z("gate") - 2,
          overflowX: "hidden",
          overflowY: lifting ? "hidden" : "auto",
          pointerEvents: lifting ? "none" : "auto",
          overscrollBehavior: "contain",
        }}
      >
        <div ref={contentRef} style={{ transformOrigin: "50% 30%", willChange: lifting ? "opacity, filter, transform" : undefined }}>
          <LandingContent
            onFlyPoint={flyToPoint}
            renderEnter={(place) => (
              <button
                type="button"
                onClick={requestLift}
                aria-busy={!ready}
                className={`${ENTER_CLASS[place]} cursor-pointer border-0 font-[inherit] tabular-nums`}
              >
                {label(place)}
              </button>
            )}
            renderCaseOpen={(className, children, target) => (
              <button
                type="button"
                onClick={(event) => requestLift(event, target)}
                aria-busy={!ready}
                className={`${className} cursor-pointer border-0 font-[inherit] tabular-nums`}
              >
                {ready || lifting ? children : queued ? copy.curtainSoon(pct) : copy.curtainPrep(pct)}
              </button>
            )}
          />
        </div>
      </div>
      {lifting ? (
        <canvas
          ref={fogRef}
          aria-hidden
          style={{
            position: "fixed",
            left: "-3%",
            top: "-3%",
            width: "106%",
            height: "106%",
            zIndex: z("gate") - 1,
            pointerEvents: "none",
            filter: "blur(18px)",
          }}
        />
      ) : null}
    </>
  );
}
