"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PolymarketPanel } from "@/components/globe/PolymarketPanel";
import { usePolymarketMarketsFeed } from "@/components/globe/polymarket/usePolymarketMarketsFeed";
import { PM_ALERT, PM_INK, PM_OK, PM_PAPER, PM_RULE } from "@/components/globe/polymarket/paper";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatChangePoints, formatProbabilityPercent } from "@/lib/polymarket/format";

/**
 * 상단 nav 의 Polymarket 칩 — 늘 보이는 대표 마켓 확률·24시간 변동.
 *
 * 누르면 종이 팝오버가 내려오고, 그 안에 20개 목록(미니 그래프 포함)이 있다.
 * 마켓 한 줄을 누르면 보고서 창이 열린다. 첫 진입 자동 열기도 이 칸이 맡는다
 * (팝오버가 닫혀 있어도 패널이 살아 있어야 자동 열기가 걸린다).
 *
 * 목록과 실시간 값은 이 칸이 한 번만 받아 칩과 팝오버에 같이 내려 준다. 전에는 둘이
 * 각자 받아서 칩의 25.4%와 목록 첫 줄의 28%가 서로 다른 순간의 값이었다.
 */
export function PolymarketNavChip({
  lang,
  onGoToLocation,
  focusMarketId = null,
  onFocusConsumed,
  autoOpen = true,
  variant = "chip",
}: {
  lang: LabelLanguage;
  onGoToLocation?: (lat: number, lng: number) => void;
  focusMarketId?: string | null;
  onFocusConsumed?: () => void;
  /** 첫 진입 자동 열기 허용 — 랜딩 막이 떠 있는 동안에는 false로 받아 대기한다 */
  autoOpen?: boolean;
  /**
   * chip: 상단 바의 가로 칩(기본). rail: 왼쪽 세로 독의 정사각 아이콘.
   * 독에 꽂으면 팝오버를 오른쪽으로 열어야 한다 — 아래쪽으로 열면 화면 밖으로 나간다.
   */
  variant?: "chip" | "rail";
}) {
  const en = lang === "en";
  const [open, setOpen] = useState(false);
  /** 보고서 창으로 크게 본 마켓 — 팝오버를 닫아도 이 토큰은 계속 받는다 */
  const [focusTokenId, setFocusTokenId] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const feed = usePolymarketMarketsFeed({ active: open, focusTokenId });

  // 바깥을 누르거나 Escape면 접는다
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const headline = feed.headline;
  const toggle = useCallback(() => setOpen((v) => !v), []);

  const change = headline?.change24h ?? null;
  const changeText = change == null ? "" : formatChangePoints(change);

  return (
    <div className="relative" ref={wrapRef} data-polymarket-nav-chip data-polymarket-variant={variant}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={en ? "Open prediction markets" : "예측 시장 열기"}
        className={
          variant === "rail"
            ? "flex h-11 w-11 flex-col items-center justify-center rounded-xl border transition"
            : "flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-meta transition"
        }
        style={
          variant === "rail"
            ? open
              ? { borderColor: "rgba(125,211,252,0.6)", background: "rgba(56,189,248,0.2)", color: "#F7F1E6" }
              : { borderColor: "transparent", background: "transparent", color: "#F7F1E6" }
            : open
              ? { borderColor: PM_INK, background: PM_PAPER, color: PM_INK }
              : { borderColor: "rgba(245,239,228,0.55)", background: "rgba(245,239,228,0.08)", color: "#F7F1E6" }
        }
      >
        {variant === "rail" ? (
          <>
            <span aria-hidden className="text-base leading-none">
              📈
            </span>
            <span className="mt-0.5 text-micro leading-[1.05] opacity-85">
              {headline ? formatProbabilityPercent(headline.probability) : en ? "PM" : "시장"}
            </span>
          </>
        ) : (
          <>
            <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: headline ? PM_OK : PM_RULE }} />
            <span className="font-semibold">{en ? "Polymarket" : "예측 시장"}</span>
            {headline ? (
              <span className="font-mono text-micro tabular-nums">{formatProbabilityPercent(headline.probability)}</span>
            ) : feed.listError ? (
              <span className="font-mono text-micro">—</span>
            ) : null}
            {changeText ? (
              <span
                className="font-mono text-micro tabular-nums"
                style={{ color: open ? (change != null && change < 0 ? PM_ALERT : PM_OK) : "rgba(247,241,230,0.85)" }}
              >
                {changeText}
              </span>
            ) : null}
          </>
        )}
      </button>

      {headline ? (
        <span className="sr-only">
          {en
            ? `Headline market: ${headline.question} at ${formatProbabilityPercent(headline.probability)}`
            : `대표 마켓: ${headline.question} ${formatProbabilityPercent(headline.probability)}`}
        </span>
      ) : null}

      {/*
        팝오버는 닫혀 있어도 마운트해 둔다 — 첫 진입 자동 열기와 목록 로딩이 여기서 걸린다.
        display:none 이면 화면·스크린리더에 남지 않고, 포털로 뜨는 보고서 창만 따로 뜬다.
      */}
      <div
        className={`absolute ${
          variant === "rail" ? "left-full top-0 ml-1" : "right-0 top-full mt-1"
        } w-[min(26rem,92vw)] border shadow-2xl ${open ? "" : "hidden"} ${zc("navMenu")}`}
        style={{ borderColor: PM_RULE, background: PM_PAPER, color: PM_INK }}
        aria-hidden={open ? undefined : true}
        data-pm-popover-open={open ? "" : undefined}
      >
        <PolymarketPanel
          lang={lang}
          compact
          feed={feed}
          onGoToLocation={onGoToLocation}
          focusMarketId={focusMarketId}
          onFocusConsumed={onFocusConsumed}
          autoOpenHeadline={autoOpen}
          onLiveFocusChange={setFocusTokenId}
        />
      </div>
    </div>
  );
}
