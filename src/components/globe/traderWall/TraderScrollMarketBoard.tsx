"use client";

import { memo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { MarketGridDesk } from "@/components/globe/markets/MarketGridDesk";

/**
 * 3키 트레이딩 월 — 히어로 차트 월 바로 아래(첫 화면 다음, 스크롤 첫 칸)에 붙는 시장 보드.
 *
 * 2026-12-28 필성 「트레이딩창 선물옵션중국주식 등 역시 히어로 호가창 아래쪽에 붙여라」.
 *  - 기존 호가창 격자(`MarketGridDesk`)를 새로 만들지 않고 그대로 옮겨 붙인다:
 *    선물 · 옵션(변동성 지수 · 옵션↔선물 괴리) · 환율 · 방산·주식 · 지정학·공급망 · 중국·전략기업 · 원전·조선·전력망 · AI 메모리·반도체 · 채권·신용·금융.
 *  - 자료는 기존 무료 라우트(`/api/stock-tickers` · 기존 물리 신호 라우트)만 쓴다 — 새 유료 API·AI·번역 0건.
 *  - 30초 시세 폴링으로 부모(`TraderSituationBoard`)가 다시 그려져도 `memo`라 lang·active가 그대로면 안 다시 그린다.
 *  - `active`가 false(시장 큰 창에 가려짐 등)면 안쪽 `MarketGridDesk`가 시세 요청을 멈춘다.
 */

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-cv-amber";

export const TraderScrollMarketBoard = memo(function TraderScrollMarketBoard({
  lang,
  active,
  onOpenFullWindow,
}: {
  lang: LabelLanguage;
  active: boolean;
  onOpenFullWindow?: () => void;
}) {
  const en = lang === "en";
  return (
    <section
      data-trader-scroll-markets
      aria-label={en ? "Futures, options, China stocks and other markets" : "선물 · 옵션 · 중국주식 등 시장 보드"}
      className="border-b border-cv-termLine px-2 py-2"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2 className="font-mono text-meta font-bold uppercase tracking-[0.08em] text-cv-amberText">
          {en ? "Futures · options · China stocks · FX · defense" : "선물 · 옵션 · 중국주식 · 환율 · 방산"}
        </h2>
        <span className="font-mono text-micro leading-none text-cv-termMuted">
          {en
            ? "right below the hero chart wall · vs prior close · delay/closed on badge"
            : "히어로 차트 월 바로 아래 · 전일 대비 · 지연·휴장은 배지에 표시"}
        </span>
        {onOpenFullWindow ? (
          <button
            type="button"
            data-trader-scroll-markets-window
            onClick={onOpenFullWindow}
            title={en ? "Open the order book window" : "전체 호가창 창 열기"}
            className={`ml-auto shrink-0 rounded-[2px] border border-cv-termLine bg-cv-termBg px-1.5 py-0.5 font-mono text-micro leading-none text-cv-text2 transition hover:border-cv-amber/60 hover:text-cv-amberText motion-reduce:transition-none ${FOCUS_RING}`}
          >
            {en ? "Full order book window ↗" : "전체 호가창 창 ↗"}
          </button>
        ) : null}
      </div>
      <div className="mt-1.5 overflow-hidden rounded-[2px] border border-cv-termLine bg-cv-termBg">
        <MarketGridDesk lang={lang} active={active} />
      </div>
    </section>
  );
});
