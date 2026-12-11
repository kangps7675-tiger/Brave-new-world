"use client";

import { useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";

type Props = {
  lang: LabelLanguage;
  className?: string;
  /**
   * top — 상단 중앙 스트립용 한 줄 (레이어 버튼 위).
   * stack — 우측 지표 스택용 블록 (레거시; 기본은 top).
   */
  variant?: "top" | "stack";
};

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

/**
 * 로컬 시각 전자시계.
 * 상단 중앙(레이어 위) 고정용 `top`이 기본 — 지표 호버 서랍과 분리.
 *
 * 초 아래 자릿수(밀리초)는 그리지 않는다. 30ms 마다 다시 그리면 숫자가 쉼 없이
 * 번쩍여 옆의 글을 읽기 어렵다는 지적(2026-12-11)에 따라 초 단위로만 갱신한다.
 * 갱신은 매초 경계에 맞춰 한 번 — 초가 바뀌는 순간에만 숫자가 움직인다.
 */
export function ImmersionDigitalClock({
  lang,
  className = "",
  variant = "top",
}: Props) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    let timer = 0;
    let stopped = false;
    const schedule = () => {
      if (stopped) return;
      timer = window.setTimeout(() => {
        if (stopped) return;
        setNow(new Date());
        schedule();
      }, 1000 - (Date.now() % 1000) + 4);
    };
    schedule();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, []);

  const y = now.getFullYear();
  const mo = pad2(now.getMonth() + 1);
  const d = pad2(now.getDate());
  const h = pad2(now.getHours());
  const mi = pad2(now.getMinutes());
  const s = pad2(now.getSeconds());
  const ko = lang !== "en";
  const dateStr = ko ? `${y}.${mo}.${d}` : `${y}-${mo}-${d}`;

  if (variant === "top") {
    return (
      <div
        className={`immersion-digital-clock pointer-events-none select-none ${className}`}
        aria-live="off"
        title={ko ? "로컬 시각" : "Local time"}
      >
        <p className="font-data-mono text-center text-micro tabular-nums tracking-wide text-cyan-100/80">
          <span className="text-cyan-200/55">{dateStr}</span>
          <span className="mx-1.5 text-cyan-300/35" aria-hidden>
            ·
          </span>
          <span className="font-semibold text-cyan-50">
            {h}:{mi}:{s}
          </span>
        </p>
      </div>
    );
  }

  return (
    <div
      className={`immersion-digital-clock pointer-events-none select-none rounded-lg border border-cyan-300/25 bg-black/70 px-2.5 py-1.5 shadow-lg backdrop-blur-md ${className}`}
      aria-live="off"
      title={ko ? "로컬 시각" : "Local time"}
    >
      <p className="font-data-mono text-micro font-semibold uppercase tracking-[0.16em] text-cyan-200/70">
        LOCAL TIME
      </p>
      <p className="mt-0.5 font-data-mono text-meta tabular-nums tracking-wide text-cyan-100/85">
        {dateStr}
      </p>
      <p className="font-data-mono text-sm font-semibold tabular-nums leading-tight text-cyan-50">
        {h}:{mi}:{s}
      </p>
    </div>
  );
}
