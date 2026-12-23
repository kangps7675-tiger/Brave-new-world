"use client";

import type { ReactNode } from "react";

/**
 * 우측 상황판 패널 공통 말투 — 블룸버그 터미널식 고밀도.
 *
 * 기하는 IBM Carbon 그대로다: 2px 모서리, 1px 헤어라인, 둥근 알약·반투명 blur 없음,
 * 등폭(tabular) 숫자. 색만 터미널 팔레트(cv-term-*·cv-amber)로 바꿨다(2026-12-19) —
 * 흑요석 바탕 위에 호박색 섹션 머리, 은백색 본문, 슬레이트 시각.
 * 종이색(cv-paper)은 사건 파일·공식 원문·심층 보고서 안에만 남긴다.
 */
export const DESK_PANEL =
  "pointer-events-auto overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg text-cv-termText shadow-[0_10px_28px_rgba(0,0,0,0.6)]";
export const DESK_HAIRLINE = "border-cv-termLine";
export const DESK_ROW_LINE = "border-cv-termLine/60";
/**
 * 데스크톱 우측 도크(과 그 위 사건 카드)의 폭.
 * 20rem이던 때는 이름표가 `선박 ...`처럼 잘리고, 안쪽 칩 줄이 가로 스크롤로 넘쳐
 * 브라우저 기본 스크롤바가 두 줄 떴다. 26rem으로 넓혀 이름표·칩·건수·`지구본` 스위치가 한 줄에 앉게 한다 (2026-12-11).
 * 폰(compact)은 예전처럼 화면 폭을 다 쓴다.
 */
export const DESK_COLUMN_WIDTH = "w-[min(26rem,92vw)]";
/** 섹션 머리 — 터미널의 호박색 대문자 라벨 */
export const DESK_LABEL =
  "font-mono text-micro font-semibold uppercase tracking-[0.14em] text-cv-amberText";
export const DESK_NUM = "font-mono tabular-nums";
/** 주요 수치 — 은백색 본문 */
export const DESK_VALUE = "text-cv-termText";
/** 시각·보조 — 슬레이트 */
export const DESK_MUTED = "text-cv-termMuted";
/** 터미널 미세 동작(SOURCE ↗ · OPEN ▸) — 호박색 모노 */
export const DESK_ACTION =
  "font-mono text-micro font-bold uppercase tracking-[0.08em] text-cv-amberText transition-colors hover:text-amber-300";

export function LiveDot({ on = true }: { on?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-1.5 w-1.5 rounded-full ${on ? "bg-cv-up" : "bg-cv-termMuted/40"}`}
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
      className={`flex items-center justify-between gap-3 border-b ${DESK_HAIRLINE} bg-cv-termPanel px-2.5 py-1.5`}
    >
      {/* 이름이 길어도 오른쪽 건수·스위치는 밀리지 않는다 — 이름 쪽이 먼저 줄어든다 */}
      <h3 className={`flex min-w-0 items-center gap-1.5 ${DESK_LABEL}`}>
        {live ? <LiveDot /> : null}
        <span className="truncate">{label}</span>
      </h3>
      {right ? (
        <span className={`${DESK_NUM} shrink-0 whitespace-nowrap text-micro text-cv-termMuted`}>
          {right}
        </span>
      ) : null}
    </header>
  );
}
