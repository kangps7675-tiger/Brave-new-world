"use client";

import type { FacilityFocus } from "@/lib/facilityFocus";
import type { CapexContext } from "@/lib/capexContext";
import {
  CAPEX_FOCUS_LABEL,
  CAPEX_FOCUS_MOVE_LABEL,
  CAPEX_REFERENCE_LABEL,
  CAPEX_REFERENCE_NOTE,
  CAPEX_REFERENCE_VISIBLE_MAX,
} from "@/lib/capexContext";
import {
  formatTickerChangePercent,
  formatTickerPrice,
  tickerChangeTone,
  tickerDisplayName,
  type StockTickerItem,
} from "@/lib/stockTickers";

export type CapexContextTone = "terminal" | "paper" | "mobile";

type ToneStyle = {
  box: string;
  boxStyle?: React.CSSProperties;
  label: string;
  labelStyle?: React.CSSProperties;
  chip: string;
  chipStyle?: React.CSSProperties;
  chipMuted: string;
  chipMutedStyle?: React.CSSProperties;
  focusBtn: string;
  focusBtnStyle?: React.CSSProperties;
};

const TONE: Record<CapexContextTone, ToneStyle> = {
  terminal: {
    box: "rounded-[2px] border border-yellow-400/35 bg-yellow-400/[0.06] px-1.5 py-1",
    label: "font-mono text-micro font-extrabold uppercase leading-none tracking-[0.08em] text-yellow-300",
    chip: "inline-flex items-center gap-1 border border-yellow-400/30 bg-cv-layer2/60 px-1.5 py-1 font-mono text-micro leading-none text-cv-text transition hover:border-yellow-300/70 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus",
    chipMuted: "inline-flex items-center gap-1 border border-cv-line/70 bg-cv-layer2/40 px-1.5 py-1 font-mono text-micro leading-none text-cv-text2",
    focusBtn: "font-mono text-micro font-bold text-yellow-300 underline-offset-2 hover:underline",
  },
  paper: {
    box: "rounded-[2px] border px-2 py-1.5",
    boxStyle: { borderColor: "rgba(107,74,34,0.35)", background: "#FBF0D8" },
    label: "font-mono text-micro font-extrabold uppercase leading-none tracking-[0.06em]",
    labelStyle: { color: "#7A4A12" },
    chip: "inline-flex items-center gap-1 border px-1.5 py-1 font-mono text-micro leading-none transition hover:brightness-95",
    chipStyle: { borderColor: "rgba(107,74,34,0.35)", background: "#F5E6C8", color: "#2B2113" },
    chipMuted: "inline-flex items-center gap-1 border px-1.5 py-1 font-mono text-micro leading-none",
    chipMutedStyle: { borderColor: "rgba(107,74,34,0.22)", background: "transparent", color: "#5C4020" },
    focusBtn: "font-mono text-micro font-bold underline-offset-2 hover:underline",
    focusBtnStyle: { color: "#7A4A12" },
  },
  mobile: {
    box: "rounded-[2px] border px-2 py-1.5",
    boxStyle: { borderColor: "rgba(107,74,34,0.3)", background: "#FBF0D8" },
    label: "font-mono text-micro font-extrabold uppercase leading-none tracking-[0.04em]",
    labelStyle: { color: "#7A4A12" },
    chip: "inline-flex items-center gap-1 border px-1.5 py-1 font-mono text-micro leading-none",
    chipStyle: { borderColor: "rgba(107,74,34,0.3)", background: "#F5E6C8", color: "#2B2113" },
    chipMuted: "inline-flex items-center gap-1 border px-1.5 py-1 font-mono text-micro leading-none",
    chipMutedStyle: { borderColor: "rgba(107,74,34,0.2)", background: "transparent", color: "#5C4020" },
    focusBtn: "font-mono text-micro font-bold underline-offset-2",
    focusBtnStyle: { color: "#7A4A12" },
  },
};

/**
 * 국책·전략 투자 속보에 붙는 「동일 산업군 참고 상장사 · 대표 거점」 줄.
 *
 * - 상장사 칩은 심볼·표시명을 항상 보여 주고, 시세 응답이 있으면 전일 대비 등락률만 덧붙인다.
 *   값이 없으면 없는 대로 둔다(0%로 채우지 않는다).
 * - 칩을 누르면 `onTicker`, 대표 거점을 누르면 `onFocus`가 지구본을 옮긴다. 없으면 글자만 둔다.
 * - 문구는 「동일 산업군 참고 상장사 · 투자 권유 아님」 하나만 쓴다.
 */
export function CapexContextRow({
  lang,
  context,
  tickers = null,
  tone = "terminal",
  onTicker,
  onFocus,
  maxTickers = CAPEX_REFERENCE_VISIBLE_MAX,
  showFocus = true,
}: {
  lang: "ko" | "en";
  context: CapexContext;
  tickers?: readonly StockTickerItem[] | null;
  tone?: CapexContextTone;
  onTicker?: (symbol: string) => void;
  onFocus?: (focus: FacilityFocus) => void;
  maxTickers?: number;
  showFocus?: boolean;
}) {
  const style = TONE[tone];
  const bySymbol = new Map((tickers ?? []).map((t) => [t.symbol, t] as const));
  const shown = context.tickers.slice(0, Math.max(1, maxTickers));
  const focus = context.focus;
  const focusName = lang === "en" ? focus.nameEn : focus.nameKo;
  const label = CAPEX_REFERENCE_LABEL[lang];
  const note = CAPEX_REFERENCE_NOTE[lang];
  const focusLabel = CAPEX_FOCUS_LABEL[lang];
  const moveLabel = CAPEX_FOCUS_MOVE_LABEL[lang];

  return (
    <div
      className={`flex flex-col gap-1 ${style.box}`}
      style={style.boxStyle}
      title={note}
      data-capex-context
      data-capex-kind={context.kind}
    >
      <div className="flex flex-wrap items-center gap-1">
        <span className={style.label} style={style.labelStyle} data-capex-label>
          {label}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1" data-capex-tickers>
        {shown.map((symbol) => {
          const quote = bySymbol.get(symbol);
          const change = quote && typeof quote.changePercent === "number" && Number.isFinite(quote.changePercent)
            ? quote.changePercent
            : null;
          const price = quote && typeof quote.price === "number" && Number.isFinite(quote.price) ? quote.price : null;
          const toneKey = tickerChangeTone(change);
          const changeColor =
            tone === "terminal"
              ? toneKey === "up"
                ? "text-cv-up"
                : toneKey === "down"
                  ? "text-cv-down"
                  : "text-cv-termMuted"
              : undefined;
          const inner = (
            <>
              <span className="font-bold">{tickerDisplayName(symbol, lang)}</span>
              <span className="opacity-75" dir="ltr">
                {symbol}
              </span>
              {price != null ? <span className="tabular-nums opacity-80">{formatTickerPrice(price)}</span> : null}
              {change != null ? (
                <span
                  className={`tabular-nums font-bold ${changeColor ?? ""}`}
                  style={
                    tone === "terminal"
                      ? undefined
                      : { color: toneKey === "up" ? "#A03020" : toneKey === "down" ? "#1E5B8A" : "#6B5A3A" }
                  }
                >
                  {formatTickerChangePercent(change)}
                </span>
              ) : null}
            </>
          );
          const chipClass = quote ? style.chip : style.chipMuted;
          const chipStyle = quote ? style.chipStyle : style.chipMutedStyle;
          return onTicker ? (
            <button
              key={symbol}
              type="button"
              onClick={() => onTicker(symbol)}
              title={
                lang === "en"
                  ? `${tickerDisplayName(symbol, lang)} · ${symbol} — open chart at breaking time`
                  : `${tickerDisplayName(symbol, lang)} · ${symbol} — 속보 시점 시세 열기`
              }
              aria-label={
                lang === "en"
                  ? `${tickerDisplayName(symbol, lang)} ${symbol} chart at breaking time`
                  : `${tickerDisplayName(symbol, lang)} ${symbol} 속보 시점 시세`
              }
              className={chipClass}
              style={chipStyle}
              data-capex-ticker={symbol}
            >
              {inner}
            </button>
          ) : (
            <span key={symbol} className={chipClass} style={chipStyle} data-capex-ticker={symbol}>
              {inner}
            </span>
          );
        })}
      </div>
      {showFocus && focusName ? (
        <div className="flex flex-wrap items-center gap-1 font-mono text-micro leading-none" data-capex-focus-row>
          <span className={style.label} style={style.labelStyle}>
            {focusLabel}
          </span>
          <span style={tone === "terminal" ? undefined : { color: "#2B2113" }} className={tone === "terminal" ? "text-cv-text2" : ""} data-capex-focus={context.focusKind}>
            {focusName}
          </span>
          {onFocus ? (
            <button
              type="button"
              onClick={() => onFocus(focus)}
              className={style.focusBtn}
              style={style.focusBtnStyle}
              aria-label={
                lang === "en" ? `Go to ${focusName} on the globe` : `${focusName}로 지구본 이동`
              }
              data-capex-focus-move
            >
              {moveLabel} →
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
