"use client";

import { useEffect, useRef, useState } from "react";
import styles from "@/components/globe/realtime/LiveStreamPulse.module.css";
import { useGpuMotionGate } from "@/hooks/useGpuMotionGate";
import { subscribeStreamActivity, type StreamActivity } from "@/lib/realtime/streamBus";
import { zc } from "@/lib/uiStack";

/**
 * 중앙 실시간 스트림 버스의 「새 데이터 도착」을 눈에 보이게 하는 펄스.
 *
 *  · 버스에 **새 데이터가 실제로 들어온 순간에만** 상단 가장자리를 가로지르는
 *    얇은 빛줄기(2px)와 좌하단 `● LIVE HH:MM:SS` 알약이 잠깐 떴다 사라진다.
 *  · 응답이 그대로인 폴링에서는 버스가 활동 이벤트를 내지 않으므로 펄스도 없다.
 *  · 구독자 수를 늘리지 않는다(활동 리스너) — 이 컴포넌트 때문에 폴링이 살아나지 않는다.
 *  · ultraLite · prefers-reduced-motion · 숨은 탭에서는 펄스를 그리지 않는다.
 *  · 애니메이션은 transform·opacity만 쓴다(LiveStreamPulse.module.css).
 */

/** 펄스 한 번의 수명(ms) — CSS 애니메이션(1.9초)이 끝나면 DOM에서 치운다 */
export const LIVE_STREAM_PULSE_MS = 1_900;

function clockOf(at: number): string {
  try {
    return new Date(at).toLocaleTimeString("ko-KR", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone: "Asia/Seoul",
    });
  } catch {
    return "";
  }
}

export function LiveStreamPulse() {
  const gate = useGpuMotionGate();
  const [pulse, setPulse] = useState<{ seq: number; activity: StreamActivity } | null>(null);
  const seqRef = useRef(0);
  const clearRef = useRef<number | null>(null);

  useEffect(() => {
    return subscribeStreamActivity((activity) => {
      seqRef.current += 1;
      setPulse({ seq: seqRef.current, activity });
      if (clearRef.current != null) window.clearTimeout(clearRef.current);
      clearRef.current = window.setTimeout(() => {
        clearRef.current = null;
        setPulse(null);
      }, LIVE_STREAM_PULSE_MS);
    });
  }, []);

  useEffect(
    () => () => {
      if (clearRef.current != null) window.clearTimeout(clearRef.current);
      clearRef.current = null;
    },
    [],
  );

  if (!pulse || !gate.animationsEnabled) return null;
  const time = clockOf(pulse.activity.changedAt);
  return (
    <div
      aria-hidden="true"
      data-live-stream-pulse={pulse.activity.channelId}
      data-live-stream-version={pulse.activity.version}
      className={`pointer-events-none fixed inset-0 overflow-hidden ${zc("toast")}`}
    >
      <div key={`s-${pulse.seq}`} className={styles.sweep} />
      <div key={`p-${pulse.seq}`} className={styles.pill}>
        <span className={styles.dot} />
        <span>LIVE{pulse.activity.channelId === "stock-tickers" ? " · 시세" : ""}</span>
        <span className="tabular-nums">{time}</span>
      </div>
    </div>
  );
}

export default LiveStreamPulse;
