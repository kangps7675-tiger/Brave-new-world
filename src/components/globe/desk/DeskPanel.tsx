"use client";

import type { ReactNode } from "react";

/**
 * 우측 상황판 패널 공통 말투 — 터미널식 고밀도.
 * 헤더는 작은 대문자 라벨 + 상태 점, 숫자는 전부 등폭(tabular), 구분은 1px 헤어라인.
 * 색은 Carbon 토큰(cv-*)만 쓴다. 호박색 팔레트는 2026-12-15에 걷었다.
 */
export const DESK_PANEL =
  "pointer-events-auto overflow-hidden rounded-[3px] border border-cv-line/60 bg-cv-bg/95 shadow-lg backdrop-blur-md";
export const DESK_HAIRLINE = "border-cv-line/40";
/**
 * 데스크톱 우측 도크(과 그 위 사건 카드)의 폭.
 * 20rem이던 때는 이름표가 `선박 ...`처럼 잘리고, 안쪽 칩 줄이 가로 스크롤로 넘쳐
 * 브라우저 기본 스크롤바가 두 줄 떴다. 26rem으로 넓혀 이름표·칩·건수·`지구본` 스위치가 한 줄에 앉게 한다 (2026-12-11).
 * 폰(compact)은 예전처럼 화면 폭을 다 쓴다.
 */
export const DESK_COLUMN_WIDTH = "w-[min(26rem,92vw)]";
export const DESK_LABEL =
  "font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2";
export const DESK_NUM = "font-mono tabular-nums";

export function LiveDot({ on = true }: { on?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-1.5 w-1.5 rounded-full ${on ? "bg-cv-ok" : "bg-cv-text3/40"}`}
    />
  );
}

export function DeskPanelHeader({
  label,
  right,
  live = false,
}: {
  label: ReactNode;
  right?: ReactNode;
  live?: boolean;
}) {
  return (
    <header
      className={`flex items-center justify-between gap-3 border-b ${DESK_HAIRLINE} bg-cv-layer/60 px-2.5 py-1.5`}
    >
      {/* 이름이 길어도 오른쪽 건수·스위치는 밀리지 않는다 — 이름 쪽이 먼저 줄어든다 */}
      <h3 className={`flex min-w-0 items-center gap-1.5 ${DESK_LABEL}`}>
        {live ? <LiveDot /> : null}
        <span className="truncate">{label}</span>
      </h3>
      {right ? (
        <span className={`${DESK_NUM} shrink-0 whitespace-nowrap text-micro text-cv-text3`}>
          {right}
        </span>
      ) : null}
    </header>
  );
}
