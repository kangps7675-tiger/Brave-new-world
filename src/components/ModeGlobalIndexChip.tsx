"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GscpiGaugeFromData } from "@/components/GscpiGaugeFromData";
import { WorldTensionChip } from "@/components/WorldTensionChip";
import { SanctionsEvasionChip } from "@/components/SanctionsEvasionChip";
import { SanctionsEvasionPanel } from "@/components/SanctionsEvasionPanel";
import { MetricExplainPanel } from "@/components/MetricExplainPanel";
import { SwpcStatusChip } from "@/components/SwpcStatusChip";
import { FreightStressChip } from "@/components/FreightStressChip";
import { PortWatchStressChip } from "@/components/PortWatchStressChip";
import { MarketSessionChip } from "@/components/MarketSessionChip";
import { StraitTransitChip } from "@/components/StraitTransitChip";
import { StraitTransitPanel } from "@/components/globe/StraitTransitPanel";
import { ThemeCompanyBoard } from "@/components/ThemeCompanyBoard";
import { useSanctionsEvasionSnapshot } from "@/hooks/useSanctionsEvasionSnapshot";
import { useStraitTransit } from "@/hooks/useStraitTransit";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { MetricExplainId } from "@/lib/metricExplainCopy";
import type { ViewerMode } from "@/lib/viewPackages";
import { zc } from "@/lib/uiStack";

type ModeGlobalIndexChipProps = {
  viewerMode: ViewerMode;
  lang: LabelLanguage;
  wtiScore: number | null;
  wtiDelta?: number | null;
  wtiAsOf?: string | null;
  wtiIsEstimate?: boolean | null;
  showSesChip?: boolean;
  showGscpi?: boolean;
  showSwpc?: boolean;
  dense?: boolean;
  /** 지경학 데스크톱 — 해운·초크 보드를 우측 레일에 상시 표시 */
  showShippingRail?: boolean;
  className?: string;
  /** HoverSideDrawer 등 부모 안에 넣을 때 — fixed 해제 */
  embedded?: boolean;
  /** 설명/SES 패널 열림 — 부모 서랍 forceOpen용 */
  onPanelOpenChange?: (open: boolean) => void;
  /** 해협 줄을 누를 때 지구본을 그 해협으로 옮긴다 (unifiedFlyTo 연결) */
  onFlyToCoords?: (lat: number, lng: number, altitude?: number) => void;
};

/**
 * 가운데~우상단 사이 고정 — 모드별 전 세계 단일 지표 + 시계.
 * 칩 클릭 시 계산·설계 설명 패널 (알아먹기 쉬운 줄글).
 */
export function ModeGlobalIndexChip({
  viewerMode,
  lang,
  wtiScore,
  wtiDelta,
  wtiAsOf,
  wtiIsEstimate,
  showSesChip = true,
  showGscpi = true,
  showSwpc = true,
  dense = false,
  showShippingRail = false,
  className = "",
  embedded = false,
  onPanelOpenChange,
  onFlyToCoords,
}: ModeGlobalIndexChipProps) {
  const isEconomy = viewerMode === "economy";
  const stackRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [sesPanelOpen, setSesPanelOpen] = useState(false);
  const [explainId, setExplainId] = useState<MetricExplainId | null>(null);
  const [straitOpen, setStraitOpen] = useState(false);
  const sesEntry = useSanctionsEvasionSnapshot();
  /* 어느 모드든 상단 지표 더미에 해협 통과량 칩을 둔다 — 마운트 때 한 번 받는다 */
  const straitTransit = useStraitTransit();

  const showStraitPanel = straitOpen;

  useEffect(() => {
    onPanelOpenChange?.(sesPanelOpen || Boolean(explainId) || showStraitPanel);
  }, [sesPanelOpen, explainId, showStraitPanel, onPanelOpenChange]);

  const openExplain = useCallback((id: MetricExplainId) => {
    setSesPanelOpen(false);
    setStraitOpen(false);
    setExplainId((prev) => (prev === id ? null : id));
  }, []);

  const toggleStraitPanel = useCallback(() => {
    setExplainId(null);
    setSesPanelOpen(false);
    setStraitOpen((prev) => !prev);
  }, []);

  const publishChromeObstacles = useCallback(() => {
    const root = document.documentElement;
    const stackEl = stackRef.current;
    if (!stackEl) {
      root.style.setProperty("--mode-index-chip-height", "0px");
      root.style.setProperty("--mode-index-chip-stack-bottom", "0px");
      root.style.setProperty("--mode-index-chip-bottom", "0px");
      root.style.setProperty("--mode-index-chip-width", "0px");
      return;
    }
    const stackRect = stackEl.getBoundingClientRect();
    /* 호버 서랍이 접혀 translate로 화면 밖이면 장애물 폭을 0으로 — 모바일 peep 측정 오차 방지 */
    const offScreen =
      embedded &&
      (stackRect.right <= 8 ||
        stackRect.left >= window.innerWidth - 8 ||
        stackRect.width < 4);
    if (offScreen) {
      root.style.setProperty("--mode-index-chip-height", "0px");
      root.style.setProperty("--mode-index-chip-stack-bottom", "0px");
      root.style.setProperty("--mode-index-chip-bottom", "0px");
      root.style.setProperty("--mode-index-chip-width", "0px");
      return;
    }
    const stackBottom = Math.max(0, Math.ceil(stackRect.bottom));
    const stackHeight = Math.max(0, Math.ceil(stackRect.height));
    const stackWidth = Math.max(0, Math.ceil(stackRect.width));

    let chromeBottom = stackBottom;
    const panelEl = panelRef.current;
    if ((sesPanelOpen || explainId || showStraitPanel) && panelEl) {
      const panelBottom = Math.ceil(panelEl.getBoundingClientRect().bottom);
      chromeBottom = Math.max(stackBottom, panelBottom);
    }

    root.style.setProperty("--mode-index-chip-height", `${stackHeight}px`);
    root.style.setProperty("--mode-index-chip-stack-bottom", `${stackBottom}px`);
    root.style.setProperty("--mode-index-chip-bottom", `${chromeBottom}px`);
    root.style.setProperty("--mode-index-chip-width", `${stackWidth}px`);
  }, [sesPanelOpen, explainId, showStraitPanel, embedded]);

  useEffect(() => {
    publishChromeObstacles();
    const stackEl = stackRef.current;
    if (!stackEl) return;

    const ro = new ResizeObserver(publishChromeObstacles);
    ro.observe(stackEl);
    const panelEl = panelRef.current;
    if (panelEl) ro.observe(panelEl);

    window.addEventListener("resize", publishChromeObstacles);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", publishChromeObstacles);
      const root = document.documentElement;
      root.style.setProperty("--mode-index-chip-height", "0px");
      root.style.setProperty("--mode-index-chip-stack-bottom", "0px");
      root.style.setProperty("--mode-index-chip-bottom", "0px");
      root.style.setProperty("--mode-index-chip-width", "0px");
    };
  }, [publishChromeObstacles, sesPanelOpen, explainId, showStraitPanel]);

  useEffect(() => {
    if (!sesPanelOpen && !explainId && !showStraitPanel) return;
    const id = window.requestAnimationFrame(publishChromeObstacles);
    return () => window.cancelAnimationFrame(id);
  }, [sesPanelOpen, explainId, showStraitPanel, publishChromeObstacles]);

  const showAuxSwpc = showSwpc && !dense;
  const showSesPanel = !isEconomy && showSesChip && sesPanelOpen;
  const showExplain = Boolean(explainId);

  const chipBtn =
    "cursor-pointer text-left transition ring-offset-1 hover:ring-1 hover:ring-sky-300/40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400/70";

  return (
    <>
      <div
        ref={stackRef}
        className={`pointer-events-auto flex max-w-[min(18rem,calc(100vw-1.5rem))] flex-col items-end gap-1.5 ${
          embedded ? "relative z-auto" : "fixed z-[300]"
        } ${className}`}
        style={
          embedded
            ? undefined
            : {
                top: "max(0.75rem, env(safe-area-inset-top, 0px))",
                /* 화면 가운데와 우상단 사이 — 맨 끝 엣지(호버 서랍)보다 안쪽 */
                right:
                  "clamp(4.75rem, 16vw, 13.5rem)",
              }
        }
        data-chrome-obstacle="mode-index-chip"
        data-chrome-density={dense ? "dense" : "full"}
      >
        <div
          className={`flex w-full flex-col items-end gap-1.5 ${
            dense && isEconomy ? "flex-row flex-wrap justify-end" : ""
          }`}
        >
          {isEconomy ? (
            <>
              {showGscpi ? (
                <button
                  type="button"
                  className={`${chipBtn} w-full max-w-full`}
                  onClick={() => openExplain("gscpi")}
                  aria-expanded={explainId === "gscpi"}
                  aria-label={lang === "en" ? "Explain supply-chain pressure" : "공급망 압력 설명"}
                >
                  <GscpiGaugeFromData lang={lang} compact className="shadow-lg" />
                </button>
              ) : null}
              <div className="flex flex-wrap justify-end gap-1.5">
                <button
                  type="button"
                  className={chipBtn}
                  onClick={() => openExplain("freight")}
                  aria-expanded={explainId === "freight"}
                >
                  <FreightStressChip lang={lang} />
                </button>
                <button
                  type="button"
                  className={chipBtn}
                  onClick={() => openExplain("portwatch")}
                  aria-expanded={explainId === "portwatch"}
                >
                  <PortWatchStressChip lang={lang} />
                </button>
                {dense ? (
                  <button
                    type="button"
                    className={chipBtn}
                    onClick={() => openExplain("market-session")}
                    aria-expanded={explainId === "market-session"}
                  >
                    <MarketSessionChip lang={lang} />
                  </button>
                ) : null}
              </div>
              {!dense ? (
                <button
                  type="button"
                  className={chipBtn}
                  onClick={() => openExplain("market-session")}
                  aria-expanded={explainId === "market-session"}
                >
                  <MarketSessionChip lang={lang} />
                </button>
              ) : null}
            </>
          ) : (
            <>
              <button
                type="button"
                className={`${chipBtn} w-full max-w-full`}
                onClick={() => openExplain("gts")}
                aria-expanded={explainId === "gts"}
                aria-label={lang === "en" ? "Explain DEFCON stage" : "DEFCON 단계 설명"}
              >
                <WorldTensionChip
                  score={wtiScore}
                  deltaScore={wtiDelta}
                  asOf={wtiAsOf}
                  isEstimate={Boolean(wtiIsEstimate)}
                  lang={lang}
                  className="w-full max-w-full shadow-lg"
                />
              </button>
              {showSesChip ? (
                <div className="flex w-full max-w-full flex-col items-stretch gap-1">
                  <SanctionsEvasionChip
                    score={sesEntry.snapshot?.score ?? null}
                    deltaScore={sesEntry.snapshot?.deltaScore}
                    asOf={sesEntry.snapshot?.generatedAt ?? sesEntry.loadedAt}
                    lang={lang}
                    dense={dense}
                    active={sesPanelOpen}
                    onClick={() => {
                      setExplainId(null);
                      setStraitOpen(false);
                      setSesPanelOpen((v) => !v);
                    }}
                    className="w-full max-w-full shadow-lg"
                  />
                  <button
                    type="button"
                    className="self-end rounded px-1.5 py-0.5 text-micro text-amber-200/70 underline-offset-2 hover:text-amber-100 hover:underline"
                    onClick={() => openExplain("ses")}
                  >
                    {lang === "en" ? "How this score works" : "이 점수 어떻게 나오나요?"}
                  </button>
                </div>
              ) : null}
            </>
          )}
          <button
            type="button"
            className={chipBtn}
            onClick={toggleStraitPanel}
            aria-expanded={straitOpen}
            aria-label={
              lang === "en" ? "Strait transit drop index" : "해협 통과량 급감 지수"
            }
          >
            <StraitTransitChip lang={lang} snapshot={straitTransit} active={straitOpen} />
          </button>
          {showAuxSwpc ? (
            <button
              type="button"
              className={chipBtn}
              onClick={() => openExplain("swpc")}
              aria-expanded={explainId === "swpc"}
            >
              <SwpcStatusChip lang={lang} className="shadow-lg" />
            </button>
          ) : null}
        </div>

        {showSesPanel ? (
          <div
            ref={panelRef}
            className={`pointer-events-auto w-full max-w-full ${zc("navMenu")} ${
              embedded ? "relative" : "fixed w-[min(20rem,calc(100vw-1.5rem))]"
            }`}
            style={
              embedded
                ? {
                    maxHeight:
                      "min(22rem, calc(100dvh - var(--bottom-intel-stack-clearance, 8.5rem) - 8rem))",
                  }
                : {
                    top: "calc(var(--mode-index-chip-stack-bottom, 3.5rem) + 0.4rem)",
                    right: "clamp(4.75rem, 16vw, 13.5rem)",
                    maxHeight:
                      "calc(100dvh - var(--mode-index-chip-stack-bottom, 3.5rem) - var(--bottom-intel-stack-clearance, 8.5rem) - 1.5rem)",
                  }
            }
            data-chrome-obstacle="ses-panel"
          >
            <SanctionsEvasionPanel lang={lang} onClose={() => setSesPanelOpen(false)} />
          </div>
        ) : null}

        {showExplain && explainId ? (
          <div
            ref={panelRef}
            className={`pointer-events-auto w-full max-w-full ${zc("navMenu")} ${
              embedded ? "relative" : "fixed w-[min(22rem,calc(100vw-1.5rem))]"
            }`}
            style={
              embedded
                ? {
                    maxHeight:
                      "min(22rem, calc(100dvh - var(--bottom-intel-stack-clearance, 8.5rem) - 8rem))",
                  }
                : {
                    top: "calc(var(--mode-index-chip-stack-bottom, 3.5rem) + 0.4rem)",
                    right: "clamp(4.75rem, 16vw, 13.5rem)",
                    maxHeight:
                      "calc(100dvh - var(--mode-index-chip-stack-bottom, 3.5rem) - var(--bottom-intel-stack-clearance, 8.5rem) - 1.5rem)",
                  }
            }
            data-chrome-obstacle="metric-explain"
          >
            <MetricExplainPanel
              metricId={explainId}
              lang={lang}
              onClose={() => setExplainId(null)}
            />
          </div>
        ) : null}

        {showStraitPanel ? (
          <div
            ref={panelRef}
            className={`pointer-events-auto w-full max-w-full ${zc("navMenu")} ${
              embedded ? "relative" : "fixed w-[min(22rem,calc(100vw-1.5rem))]"
            }`}
            style={
              embedded
                ? {
                    maxHeight:
                      "min(24rem, calc(100dvh - var(--bottom-intel-stack-clearance, 8.5rem) - 8rem))",
                    overflowY: "auto",
                  }
                : {
                    top: "calc(var(--mode-index-chip-stack-bottom, 3.5rem) + 0.4rem)",
                    right: "clamp(4.75rem, 16vw, 13.5rem)",
                    maxHeight:
                      "calc(100dvh - var(--mode-index-chip-stack-bottom, 3.5rem) - var(--bottom-intel-stack-clearance, 8.5rem) - 1.5rem)",
                    overflowY: "auto",
                  }
            }
            data-chrome-obstacle="strait-transit"
          >
            <StraitTransitPanel
              lang={lang}
              snapshot={straitTransit}
              onClose={() => setStraitOpen(false)}
              onGoToLocation={(lat, lng) => onFlyToCoords?.(lat, lng, 1.2)}
            />
          </div>
        ) : null}

        {showShippingRail ? (
          <div
            className="mt-0.5 w-full max-w-full overflow-hidden rounded-xl border border-emerald-400/20 bg-[#071018]/88 shadow-lg"
            data-chrome-obstacle="shipping-rail"
          >
            <div className="border-b border-emerald-400/15 px-2.5 py-1.5">
              <p className="text-micro font-semibold tracking-wide text-emerald-100/90">
                {lang === "en" ? "Shipping · choke" : "해운·초크"}
              </p>
            </div>
            <ThemeCompanyBoard themeId="shipping-choke" rail />
          </div>
        ) : null}
      </div>
    </>
  );
}
