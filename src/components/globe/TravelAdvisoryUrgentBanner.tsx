"use client";

import { useMemo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { zc } from "@/lib/uiStack";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import { buildTravelAdvisoryA4Model } from "@/lib/travelAdvisoryA4";

export type TravelAdvisoryUrgentBannerProps = {
  advisory: TravelAdvisoryItem;
  lang: LabelLanguage;
  /** 속보 배너(`[data-flash-banner]`)가 떠 있으면 그 아래로 비켜선다 */
  pushDown?: boolean;
  onOpen: () => void;
  onDismiss: () => void;
};

/**
 * 여행경보 긴급 알림 배너 — 지금 유효한(활성·최신·신선) 철수·대피 권고 / Level 4 여행금지 1건.
 *
 *  - 화면 위쪽 가운데, 속보 배너(z 1000) 아래 층(z 900)에 선다.
 *    속보 배너와 겹치지 않도록 붙지 않고, 속보 배너의 `data-flash-banner` 속성은 쓰지 않는다
 *    (그 속성은 「핵심 선행 신호」 히어로를 감추는 기존 규칙과 물려 있다).
 *  - 누르면 A4 문서 창이 열리고, 닫으면 다시 뜨지 않는다(같은 건은 localStorage 로 기억).
 *  - 일반 경보(Level 3 등)는 여기 오지 않는다 — 아래 목록에만 조용히 둔다.
 *  - 모바일(390px)에서는 한 줄에 밀어 넣지 않고, 글줄과 버튼줄을 좌우 여백만 남기고
 *    접어 내려 배너 높이를 줄인다 — 화면 전체를 가리지 않는다(바깥은 pointer-events-none).
 */
export function TravelAdvisoryUrgentBanner({
  advisory,
  lang,
  pushDown = false,
  onOpen,
  onDismiss,
}: TravelAdvisoryUrgentBannerProps) {
  const en = lang === "en";
  const model = useMemo(
    () => buildTravelAdvisoryA4Model(advisory, en ? "en" : "ko"),
    [advisory, en],
  );
  const keywords = model.keywords.slice(0, 4);

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 top-[calc(max(var(--hover-nav-height,4.5rem),3.5rem)+0.5rem)] flex justify-center px-2 ${zc("alert")} ${
        pushDown ? "mt-20 sm:mt-24" : ""
      }`}
      data-travel-advisory-banner-host
    >
      <div
        role="alert"
        data-travel-advisory-banner
        data-advisory-id={advisory.id}
        data-advisory-severity={advisory.severity}
        data-advisory-source={advisory.source}
        className="pointer-events-auto flex w-full max-w-[min(46rem,100%)] flex-wrap items-start gap-x-2.5 gap-y-1.5 rounded-[2px] border-2 border-cv-danger bg-cv-bg/95 px-2.5 py-2 font-mono text-cv-text shadow-[0_14px_34px_rgba(0,0,0,0.65)] backdrop-blur-sm sm:flex-nowrap sm:px-3"
      >
        <span
          className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 rounded-[2px] bg-cv-danger px-1.5 py-1 text-micro font-bold uppercase leading-none tracking-[0.1em] text-cv-bg"
          data-advisory-banner-badge
        >
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-cv-bg motion-safe:animate-pulse" />
          {en ? "URGENT" : "긴급"}
        </span>

        <div className="min-w-0 shrink grow basis-[10rem]">
          <p
            className="truncate text-micro font-bold uppercase leading-tight tracking-[0.08em] text-cv-danger"
            data-advisory-banner-severity
          >
            {model.severityLabel}
            <span className="text-cv-text2"> · {model.levelBadge}</span>
          </p>
          <p className="mt-0.5 truncate text-meta font-semibold leading-snug text-cv-text" data-advisory-banner-title>
            <span className="text-cv-text2">{en ? advisory.agencyEn : advisory.agencyKo}</span>
            {" · "}
            {model.country}
          </p>
          {keywords.length > 0 || model.issuedText ? (
            <p
              className="mt-0.5 truncate text-micro leading-snug text-cv-text3"
              data-advisory-banner-evidence
            >
              {en ? "Matched: " : "근거: "}
              {keywords.join(" · ")}
              {keywords.length > 0 && model.issuedText ? " · " : ""}
              {model.issuedText}
            </p>
          ) : null}
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:ml-0">
          <button
            type="button"
            onClick={onOpen}
            className="tap-target whitespace-nowrap border-2 border-cv-danger bg-cv-danger/15 px-2 py-1 text-micro font-bold uppercase leading-none tracking-[0.06em] text-cv-text transition hover:bg-cv-danger/30 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
            data-advisory-banner-open
          >
            {en ? "A4 document" : "A4 문서 보기"}
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={en ? "Dismiss urgent travel advisory" : "긴급 여행경보 닫기"}
            className="tap-target flex h-7 w-7 items-center justify-center border border-cv-line bg-cv-bg text-micro text-cv-text2 transition hover:border-cv-danger hover:text-cv-danger focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
            data-advisory-banner-dismiss
          >
            ✕
          </button>
        </div>
      </div>
    </div>
  );
}

export default TravelAdvisoryUrgentBanner;
