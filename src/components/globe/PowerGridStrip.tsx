"use client";

import { useCallback, useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PowerGridAlertKind, PowerGridMarket, PowerGridPayload } from "@/lib/powerGrid";
import { formatUtcFull, parseTime } from "@/lib/provenance";
import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM, LiveDot } from "@/components/globe/desk/DeskPanel";

/**
 * 「에너지·지진」 칸 맨 위의 얇은 전력 도매가 요약.
 *
 * 영국 Elexon BMRS 시장지수(£/MWh)와 독일 SMARD Day-ahead 도매가(€/MWh)의 최신 값을
 * 24시간 변동·고저와 함께 한두 줄로 보여 준다. 상류가 실패하면 빈칸으로 두고 이유를 적는다.
 */

const REFRESH_MS = 2 * 60_000;

export type PowerGridFeedState =
  | { kind: "loading" }
  | { kind: "ok"; payload: PowerGridPayload }
  | { kind: "error" };

const ALERT_LABEL: Record<PowerGridAlertKind, { ko: string; en: string }> = {
  negative: { ko: "마이너스 가격", en: "Negative price" },
  spike: { ko: "임계 초과", en: "Above threshold" },
  jump: { ko: "24h 급변", en: "24h swing" },
};

function symOf(market: Pick<PowerGridMarket, "unit" | "currency">): string {
  if (market.unit.startsWith("£")) return "£";
  if (market.unit.startsWith("€")) return "€";
  return market.currency === "GBP" ? "£" : "€";
}

function pctText(pct: number): string {
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

function MarketRow({ market, lang }: { market: PowerGridMarket; lang: LabelLanguage }) {
  const en = lang === "en";
  const at = parseTime(market.observedAt);
  const pct = market.change24hPct;
  const up = pct != null && pct > 0.05;
  const down = pct != null && pct < -0.05;
  const sym = symOf(market);
  const name = en ? market.nameEn : market.nameKo;
  const sourceLabel = en
    ? market.id === "uk"
      ? "UK Elexon"
      : "Germany BNetzA (SMARD)"
    : market.id === "uk"
      ? "영국 전력망(Elexon)"
      : "독일 연방전력망청(SMARD)";

  return (
    <li
      data-power-grid-market={market.id}
      className="flex items-start gap-1.5 px-2.5 py-1.5 hover:bg-cv-termLine/30"
    >
      <span
        className="mt-0.5 shrink-0 rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel px-1 font-mono text-micro font-semibold text-cv-text2"
        aria-hidden
      >
        {market.id.toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="sr-only">{name}</span>
          <span className={`${DESK_NUM} text-body font-semibold text-cv-termText`}>
            {sym}
            {market.price.toFixed(2)}
            <span className="ml-0.5 text-micro font-normal text-cv-text2">/MWh</span>
          </span>
          {pct != null ? (
            <span
              className={`${DESK_NUM} text-micro font-semibold ${
                up ? "text-cv-danger" : down ? "text-cv-ok" : "text-cv-text2"
              }`}
              data-power-grid-change={market.id}
            >
              {up ? "▲" : down ? "▼" : "■"} {pctText(pct)}
              <span className="ml-1 font-normal text-cv-text2">{en ? "24h" : "24h"}</span>
            </span>
          ) : (
            <span className="text-micro text-cv-text2">{en ? "24h comparison n/a" : "24시간 비교 없음"}</span>
          )}
          {market.alerts.map((kind) => (
            <span
              key={kind}
              data-power-grid-alert={kind}
              className={`rounded-[2px] border px-1 font-mono text-micro font-semibold ${
                kind === "negative"
                  ? "border-cv-danger/40 bg-cv-danger/15 text-cv-danger"
                  : "border-cv-warn/40 bg-cv-warn/15 text-cv-warn"
              }`}
            >
              {en ? ALERT_LABEL[kind].en : ALERT_LABEL[kind].ko}
            </span>
          ))}
        </div>
        <div className={`${DESK_NUM} mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-micro text-cv-text2`}>
          {market.high24h != null && market.low24h != null ? (
            <span>
              {en ? "24h hi" : "24h 고"} {sym}
              {market.high24h.toFixed(2)} · {en ? "lo" : "저"} {sym}
              {market.low24h.toFixed(2)}
            </span>
          ) : null}
          <span>{at != null ? formatUtcFull(at, lang) : market.observedAt}</span>
        </div>
      </div>
      <a
        href={market.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 pt-0.5 font-mono text-micro text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
        aria-label={
          en ? `Open ${sourceLabel} source for ${name}` : `${name} ${sourceLabel} 원문 열기`
        }
      >
        {sourceLabel} ↗
      </a>
    </li>
  );
}

export function PowerGridSummaryView({
  lang,
  state,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  state: PowerGridFeedState;
}) {
  const en = lang === "en";
  const payload = state.kind === "ok" ? state.payload : null;
  const markets = payload?.markets ?? [];
  const missing = (["uk", "de"] as const).filter((id) => !markets.some((m) => m.id === id));

  return (
    <section
      aria-label={en ? "European wholesale power prices" : "유럽 전력 도매가"}
      data-power-grid-summary
      className={`border-b ${DESK_HAIRLINE}`}
    >
      <div className="flex items-center justify-between gap-2 bg-cv-termPanel px-2.5 pt-1.5 pb-1">
        <h4 className={DESK_LABEL}>{en ? "Wholesale power · live" : "전력 도매가 · 실시간"}</h4>
        <span className="flex shrink-0 items-center gap-1 font-mono text-micro text-cv-text2">
          <LiveDot on={state.kind === "ok"} />
          {en ? "UK Elexon · Germany BNetzA (SMARD)" : "영국 전력망(Elexon) · 독일 연방전력망청(SMARD)"}
        </span>
      </div>

      {state.kind === "loading" ? (
        <p className="px-2.5 py-2 text-micro text-cv-text2">
          {en
            ? "Checking UK Elexon and Germany BNetzA (SMARD) prices…"
            : "영국 전력망(Elexon)·독일 연방전력망청(SMARD) 가격을 확인하는 중…"}
        </p>
      ) : state.kind === "error" ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-power-grid-unverified>
          {en
            ? "Could not confirm UK/German wholesale prices right now. Nothing is shown rather than guessing."
            : "지금은 영국·독일 도매가를 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다."}
        </p>
      ) : (
        <>
          {markets.length > 0 ? (
            <ul className="divide-y divide-cv-termLine/30">
              {markets.map((market) => (
                <MarketRow key={market.id} market={market} lang={lang} />
              ))}
            </ul>
          ) : null}
          {missing.map((id) => (
            <p
              key={id}
              data-power-grid-unavailable={id}
              className="border-t border-cv-termLine/30 px-2.5 py-1 text-micro leading-snug text-cv-text2"
            >
              {id === "uk"
                ? en
                  ? "UK Elexon did not answer this cycle · UK price unavailable."
                  : "영국 전력망(Elexon) 응답이 없어 영국 가격은 확인하지 못했습니다."
                : en
                  ? "Germany BNetzA (SMARD) did not answer this cycle · German price unavailable."
                  : "독일 연방전력망청(SMARD) 응답이 없어 독일 가격은 확인하지 못했습니다."}
            </p>
          ))}
        </>
      )}

      <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro leading-snug text-cv-text2`}>
        {en
          ? "Alerts: negative price, above £150/€150 per MWh, or 24h move of 20%+. Attribution: Contains BMRS data © Elexon Limited copyright and database right · Bundesnetzagentur | SMARD.de (CC BY 4.0)."
          : "경보: 마이너스 가격, MWh당 £150·€150 초과, 24시간 ±20% 변동. 출처: Contains BMRS data © Elexon Limited copyright and database right · Bundesnetzagentur | SMARD.de (CC BY 4.0)."}
      </p>
    </section>
  );
}

export function PowerGridStrip({ lang, compact = false }: { lang: LabelLanguage; compact?: boolean }) {
  const [state, setState] = useState<PowerGridFeedState>({ kind: "loading" });

  const pull = useCallback(async () => {
    try {
      const res = await fetch("/api/power-grid", { cache: "no-store" });
      if (!res.ok) throw new Error(`http_${res.status}`);
      const payload = (await res.json()) as PowerGridPayload;
      if (!payload || typeof payload !== "object" || !Array.isArray(payload.markets)) {
        throw new Error("invalid_payload");
      }
      if (payload.ok !== true) {
        setState({ kind: "error" });
        return;
      }
      setState({ kind: "ok", payload });
    } catch {
      setState({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    let alive = true;
    const run = () => {
      if (!alive) return;
      void pull();
    };
    run();
    const timer = window.setInterval(run, REFRESH_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [pull]);

  return <PowerGridSummaryView lang={lang} compact={compact} state={state} />;
}
