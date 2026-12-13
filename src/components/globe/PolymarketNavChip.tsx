"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PolymarketPanel } from "@/components/globe/PolymarketPanel";
import { PM_ALERT, PM_INK, PM_OK, PM_PAPER, PM_RULE } from "@/components/globe/polymarket/paper";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { pickHeadlineMarket } from "@/lib/polymarket/markets";
import type { PolymarketListPayload } from "@/lib/polymarket/types";

/**
 * 상단 nav 의 Polymarket 칩 — 늘 보이는 대표 마켓 확률·24시간 변동.
 *
 * 누르면 종이 팝오버가 내려오고, 그 안에 20개 목록(미니 그래프 포함)이 있다.
 * 마켓 한 줄을 누르면 보고서 창이 열린다. 첫 진입 자동 열기도 이 칸이 맡는다
 * (팝오버가 닫혀 있어도 패널이 살아 있어야 자동 열기가 걸린다).
 */
export function PolymarketNavChip({
  lang,
  onGoToLocation,
  focusMarketId = null,
  onFocusConsumed,
  autoOpen = true,
}: {
  lang: LabelLanguage;
  onGoToLocation?: (lat: number, lng: number) => void;
  focusMarketId?: string | null;
  onFocusConsumed?: () => void;
  /** 첫 진입 자동 열기 허용 — 랜딩 막이 떠 있는 동안에는 false로 받아 대기한다 */
  autoOpen?: boolean;
}) {
  const en = lang === "en";
  const [open, setOpen] = useState(false);
  const [payload, setPayload] = useState<PolymarketListPayload | null>(null);
  const [failed, setFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/polymarket?limit=20");
        const json = (await res.json()) as PolymarketListPayload;
        if (!alive) return;
        setPayload(json);
        setFailed(!json.ok);
      } catch {
        if (alive) setFailed(true);
      }
    };
    void load();
    const timer = window.setInterval(() => void load(), 10 * 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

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

  const headline = useMemo(() => (payload ? pickHeadlineMarket(payload.markets) : null), [payload]);
  const toggle = useCallback(() => setOpen((v) => !v), []);

  const change = headline?.change24h ?? null;
  const changeText =
    change == null ? "" : `${change > 0 ? "+" : ""}${(change * 100).toFixed(1).replace(/\.0$/, "")}%p`;

  return (
    <div className="relative" ref={wrapRef} data-polymarket-nav-chip>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={en ? "Open prediction markets" : "예측 시장 열기"}
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-meta transition"
        style={
          open
            ? { borderColor: PM_INK, background: PM_PAPER, color: PM_INK }
            : { borderColor: "rgba(245,239,228,0.55)", background: "rgba(245,239,228,0.08)", color: "#F7F1E6" }
        }
      >
        <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: headline ? PM_OK : PM_RULE }} />
        <span className="font-semibold">{en ? "Polymarket" : "예측 시장"}</span>
        {headline ? (
          <span className="font-mono text-micro tabular-nums">
            {(headline.probability * 100).toFixed(1).replace(/\.0$/, "")}%
          </span>
        ) : failed ? (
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
      </button>

      {headline ? (
        <span className="sr-only">
          {en
            ? `Headline market: ${headline.question} at ${Math.round(headline.probability * 100)} percent`
            : `대표 마켓: ${headline.question} ${Math.round(headline.probability * 100)}%`}
        </span>
      ) : null}

      {/*
        팝오버는 닫혀 있어도 마운트해 둔다 — 첫 진입 자동 열기와 목록 로딩이 여기서 걸린다.
        display:none 이면 화면·스크린리더에 남지 않고, 포털로 뜨는 보고서 창만 따로 뜬다.
      */}
      <div
        className={`absolute right-0 top-full mt-1 w-[min(26rem,92vw)] border shadow-2xl ${open ? "" : "hidden"} ${zc("navMenu")}`}
        style={{ borderColor: PM_RULE, background: PM_PAPER, color: PM_INK }}
        aria-hidden={open ? undefined : true}
        data-pm-popover-open={open ? "" : undefined}
      >
        <PolymarketPanel
          lang={lang}
          compact
          onGoToLocation={onGoToLocation}
          focusMarketId={focusMarketId}
          onFocusConsumed={onFocusConsumed}
          autoOpenHeadline={autoOpen}
          active={open}
        />
      </div>
    </div>
  );
}
