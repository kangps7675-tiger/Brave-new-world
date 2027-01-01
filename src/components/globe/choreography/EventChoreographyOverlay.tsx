"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import styles from "@/components/globe/choreography/EventChoreographyOverlay.module.css";
import { useGpuMotionGate } from "@/hooks/useGpuMotionGate";
import {
  getSharedChoreographyController,
  type ChoreographyRun,
} from "@/lib/motion/eventChoreography";
import {
  resolveChoreographyTarget,
  type ChoreographyAnchor,
} from "@/lib/motion/choreographyTarget";
import { zc } from "@/lib/uiStack";

/**
 * 시차 연출(Choreography) 오버레이 — 「극도로 동적인 웹」 4대 기반 ④의 실제 화면 배선.
 *
 * 속보 카드·하단 속보 줄·지구본 속보 목록·지도 캔버스를 **클릭하면**
 * 그 자리에서 0ms 포커스 테두리 → 120ms 발광선 → 240ms 판정 배지·시세 칩 →
 * 360ms 파동이 차례로 드러난다. 클릭은 문서 캡처 단계에서 듣기 때문에
 * 기존 화면 코드(카드·피드)를 하나도 바꾸지 않는다.
 *
 *  · 동시 활성 연출 최대 2개(90% 정적 · 10% 집중). 새 주요 속보 클릭은
 *    이전 낮은 우선순위 연출을 취소한다.
 *  · ultraLite · prefers-reduced-motion · 숨은 탭이면 애니메이션 없이
 *    최종 상태(배지·테두리)만 잠깐 보여 주고 치운다.
 *  · 모든 애니메이션은 transform·opacity만 쓴다(CSS 모듈).
 *  · 포인터를 가로채지 않는다(`pointer-events-none`) — 클릭·스크롤·포커스에 영향 0.
 */

function frameGeometry(anchor: ChoreographyAnchor): {
  left: number;
  top: number;
  width: number;
  height: number;
} {
  if (anchor.kind === "rect") {
    return { left: anchor.left, top: anchor.top, width: anchor.width, height: anchor.height };
  }
  const size = 56;
  return { left: anchor.left - size / 2, top: anchor.top - size / 2, width: size, height: size };
}

const RIPPLE_SIZE = 140;

function ChoreographyRunView({
  run,
  anchor,
}: {
  run: ChoreographyRun;
  anchor: ChoreographyAnchor;
}) {
  const vw = typeof window !== "undefined" && window.innerWidth > 0 ? window.innerWidth : 1280;
  const frame = frameGeometry(anchor);
  const instant = run.instant;
  const label = anchor.label ?? (anchor.kind === "point" ? "위치" : "속보");

  // 콜아웃은 프레임 오른쪽에, 자리가 없으면 아래에 둔다
  const approxWidth = 220;
  let calloutLeft = frame.left + frame.width + 8;
  let calloutTop = frame.top;
  if (calloutLeft + approxWidth > vw - 8) {
    calloutLeft = Math.max(8, frame.left);
    calloutTop = frame.top + frame.height + 6;
  }
  const rippleLeft = frame.left + frame.width / 2 - RIPPLE_SIZE / 2;
  const rippleTop = frame.top + frame.height / 2 - RIPPLE_SIZE / 2;

  return (
    <div
      data-choreo-run={run.id}
      data-choreo-settled={run.settled ? "1" : "0"}
      data-choreo-instant={instant ? "1" : undefined}
      data-choreo-priority={run.priority}
    >
      {run.revealed.has("focus") ? (
        <div
          className={`${styles.frame} ${instant ? styles.frameInstant : styles.frameAnimated}`}
          style={{ left: frame.left, top: frame.top, width: frame.width, height: frame.height }}
          data-choreo-step="focus"
        />
      ) : null}
      {run.revealed.has("beam") && !instant ? (
        <div
          className={styles.beam}
          style={{ left: frame.left, top: frame.top - 1, width: frame.width }}
          data-choreo-step="beam"
        />
      ) : null}
      {run.revealed.has("chip") ? (
        <div
          className={`${styles.callout} ${instant ? styles.calloutInstant : styles.calloutAnimated}`}
          style={{ left: calloutLeft, top: calloutTop }}
          data-choreo-step="chip"
        >
          <div className={styles.calloutHead}>
            <span className={styles.calloutVerdict}>{label}</span>
          </div>
          {anchor.tickers.length > 0 ? (
            <div className={styles.calloutTickers}>
              {anchor.tickers.map((t) => (
                <span key={t.symbol} className={styles.ticker}>
                  {t.symbol}
                  {t.change ? ` ${t.change}` : ""}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {run.revealed.has("ripple") && !instant ? (
        <div
          className={styles.ripple}
          style={{
            left: rippleLeft,
            top: rippleTop,
            width: RIPPLE_SIZE,
            height: RIPPLE_SIZE,
          }}
          data-choreo-step="ripple"
        />
      ) : null}
    </div>
  );
}

export function EventChoreographyOverlay() {
  const gate = useGpuMotionGate();
  const controller = useMemo(() => getSharedChoreographyController(), []);
  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  const anchorsRef = useRef(new Map<string, ChoreographyAnchor>());
  const seqRef = useRef(0);

  // 게이트가 꺼지면(ultraLite·감속·숨은 탭) 진행 중 연출까지 즉시 최종 상태로 단축한다.
  useEffect(() => {
    controller.setImmediate(!gate.animationsEnabled);
  }, [controller, gate.animationsEnabled]);

  // 클릭 캡처 — 기존 컴포넌트를 고치지 않고 실제 클릭에 연출을 붙인다.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target || typeof target.closest !== "function") return;
      const found = resolveChoreographyTarget(target, event.clientX, event.clientY);
      if (!found) return;
      const id = `choreo-${++seqRef.current}`;
      anchorsRef.current.set(id, found.anchor);
      const result = controller.trigger({ id, priority: found.priority });
      if (!result.accepted) anchorsRef.current.delete(id);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [controller]);

  // 사라진 연출의 앵커를 정리한다(누수 0).
  const runs = snapshot.runs;
  useEffect(() => {
    const alive = new Set(runs.map((r) => r.id));
    for (const key of [...anchorsRef.current.keys()]) {
      if (!alive.has(key)) anchorsRef.current.delete(key);
    }
  }, [runs]);

  if (runs.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      data-event-choreography
      className={`pointer-events-none fixed inset-0 overflow-hidden ${zc("toast")}`}
    >
      {runs.map((run) => {
        const anchor = anchorsRef.current.get(run.id);
        if (!anchor) return null;
        return <ChoreographyRunView key={run.id} run={run} anchor={anchor} />;
      })}
    </div>
  );
}

export default EventChoreographyOverlay;
