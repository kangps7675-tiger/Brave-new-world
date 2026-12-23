"use client";

import { useCallback, useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  AGSI_SITE_URL,
  type EuGasCountry,
  type EuGasStoragePayload,
  type EuGasSnapshot,
} from "@/lib/euGasStorage";
import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM, LiveDot } from "@/components/globe/desk/DeskPanel";

/**
 * 「에너지·지진」 칸에서 전력 도매가 바로 아래에 붙는 EU 가스 저장고 요약.
 *
 * GIE AGSI+의 EU 전체 충전율과 하루 변화(%p), 순유입·순인출(GWh/d), 저장량을 보여 주고
 * 주요국(독일·이탈리아·프랑스·네덜란드) 충전율을 한 줄씩 잇는다.
 * 상류가 실패하거나 키를 요구하면 값을 지어내지 않고 비워 둔다.
 */

const REFRESH_MS = 30 * 60_000;

export type EuGasFeedState =
  | { kind: "loading" }
  | { kind: "ok"; payload: EuGasStoragePayload }
  | { kind: "needs-key"; payload: EuGasStoragePayload }
  | { kind: "error" };

export function formatFillPct(value: number): string {
  return `${value.toFixed(2)}%`;
}

export function formatSignedPctPt(value: number): string {
  const rounded = Number(value.toFixed(2));
  const sign = rounded > 0 ? "+" : rounded < 0 ? "−" : "";
  return `${sign}${Math.abs(rounded).toFixed(2)}%p`;
}

export function formatGwhPerDay(value: number): string {
  return `${Math.round(value).toLocaleString("en-US")} GWh/d`;
}

function formatTwh(value: number): string {
  return `${value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} TWh`;
}

function statusLabel(status: EuGasSnapshot["status"], en: boolean): string | null {
  if (status === "E") return en ? "est." : "추정";
  if (status === "C") return en ? "confirmed" : "확정";
  if (status === "N") return en ? "no data" : "자료 없음";
  return null;
}

function FlowBits({ snapshot, en }: { snapshot: EuGasSnapshot; en: boolean }) {
  const net = snapshot.netWithdrawalGwhD;
  if (net == null) return null;
  const withdrawing = net > 0.05;
  const injecting = net < -0.05;
  const netText = withdrawing
    ? `${en ? "Net withdrawal" : "순인출"} ${formatGwhPerDay(net)}`
    : injecting
      ? `${en ? "Net injection" : "순주입"} ${formatGwhPerDay(Math.abs(net))}`
      : en
        ? "Net flow flat"
        : "순유입·인출 없음";
  return (
    <span
      data-eu-gas-net={withdrawing ? "withdraw" : injecting ? "inject" : "flat"}
      className={`${DESK_NUM} text-micro font-semibold ${
        withdrawing ? "text-cv-warn" : injecting ? "text-cv-ok" : "text-cv-text2"
      }`}
    >
      {netText}
    </span>
  );
}

function FillChange({ snapshot, en }: { snapshot: EuGasSnapshot; en: boolean }) {
  const change = snapshot.fillChangePctPt;
  if (change == null) {
    return <span className="text-micro text-cv-text2">{en ? "prior day n/a" : "직전 가스데이 없음"}</span>;
  }
  const up = change > 0.005;
  const down = change < -0.005;
  return (
    <span
      data-eu-gas-day-change
      className={`${DESK_NUM} text-micro font-semibold ${
        up ? "text-cv-ok" : down ? "text-cv-warn" : "text-cv-text2"
      }`}
    >
      {up ? "▲" : down ? "▼" : "■"} {formatSignedPctPt(change)}
      <span className="ml-1 font-normal text-cv-text2">{en ? "d/d" : "전일"}</span>
    </span>
  );
}

function CountryRow({ country, lang }: { country: EuGasCountry; lang: LabelLanguage }) {
  const en = lang === "en";
  const name = en ? country.nameEn : country.nameKo;
  if (!country.ok || country.fillPct == null) {
    return (
      <li
        data-eu-gas-country={country.code}
        data-eu-gas-missing
        className="flex items-baseline gap-1.5 px-2.5 py-1 text-micro text-cv-termMuted"
      >
        <span className="shrink-0 rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel px-1 font-mono text-micro font-semibold text-cv-text2">
          {country.code}
        </span>
        <span className="truncate">{name}</span>
        <span className="ml-auto">{en ? "no data" : "자료 없음"}</span>
      </li>
    );
  }

  return (
    <li
      data-eu-gas-country={country.code}
      data-eu-gas-country-ok="1"
      className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 px-2.5 py-1 hover:bg-cv-termLine/30"
    >
      <span
        className="shrink-0 rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel px-1 font-mono text-micro font-semibold text-cv-text2"
        aria-hidden
      >
        {country.code}
      </span>
      <span className="sr-only">{name}</span>
      <span className={`${DESK_NUM} text-meta font-semibold text-cv-termText`}>
        {formatFillPct(country.fillPct)}
      </span>
      <FillChange snapshot={country} en={en} />
      <FlowBits snapshot={country} en={en} />
    </li>
  );
}

export function EuGasStorageView({
  lang,
  state,
}: {
  lang: LabelLanguage;
  state: EuGasFeedState;
}) {
  const en = lang === "en";
  const payload = state.kind === "ok" || state.kind === "needs-key" ? state.payload : null;
  const eu = payload?.eu ?? null;

  return (
    <section
      aria-label={en ? "EU natural gas storage fill" : "유럽 천연가스 저장고 충전율"}
      data-eu-gas-summary
      className={`border-b ${DESK_HAIRLINE}`}
    >
      <div className="flex items-center justify-between gap-2 bg-cv-termPanel px-2.5 pt-1.5 pb-1">
        <h4 className={DESK_LABEL}>
          {en ? "EU gas storage · Gas Infrastructure Europe (GIE)" : "EU 가스 저장고 · 유럽 가스인프라협회(GIE)"}
        </h4>
        <a
          href={AGSI_SITE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex shrink-0 items-center gap-1 font-mono text-micro text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
          aria-label={en ? "Open Gas Infrastructure Europe (GIE) source" : "유럽 가스인프라협회(GIE) 원문 열기"}
        >
          <LiveDot on={state.kind === "ok"} />
          {en ? "Gas Infrastructure Europe (GIE)" : "유럽 가스인프라협회(GIE)"} ↗
        </a>
      </div>

      {state.kind === "loading" ? (
        <p className="px-2.5 py-2 text-micro text-cv-text2">
          {en
            ? "Checking Gas Infrastructure Europe (GIE) storage fill…"
            : "유럽 가스인프라협회(GIE) 저장고 충전율을 확인하는 중…"}
        </p>
      ) : state.kind === "needs-key" ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-eu-gas-needs-key>
          {en
            ? "Gas Infrastructure Europe (GIE) refused the keyless request right now. Set GIE_API_KEY (free at agsi.gie.eu/account) to show storage fill. Nothing is shown rather than guessing."
            : "지금은 유럽 가스인프라협회(GIE)가 키 없는 요청을 거부했습니다. GIE_API_KEY(agsi.gie.eu/account 무료 발급)를 설정하면 충전율이 표시됩니다. 추측해서 채우지 않고 비워 둡니다."}
        </p>
      ) : state.kind === "error" || !eu || !eu.ok ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-eu-gas-unverified>
          {en
            ? "Could not confirm EU gas storage right now. Nothing is shown rather than guessing."
            : "지금은 유럽 가스 저장고 자료를 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다."}
        </p>
      ) : (
        <>
          <div data-eu-gas-eu className="px-2.5 py-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span
                className="shrink-0 rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel px-1 font-mono text-micro font-semibold text-cv-text2"
                aria-hidden
              >
                EU
              </span>
              <span className="sr-only">{en ? "European Union aggregate" : "유럽연합 전체"}</span>
              <span data-eu-gas-fill className={`${DESK_NUM} text-body font-semibold text-cv-termText`}>
                {eu.fillPct != null ? formatFillPct(eu.fillPct) : "—"}
              </span>
              <FillChange snapshot={eu} en={en} />
              <FlowBits snapshot={eu} en={en} />
            </div>
            <div className={`${DESK_NUM} mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-micro text-cv-text2`}>
              {eu.gasInStorageTwh != null && eu.workingGasVolumeTwh != null ? (
                <span>
                  {en ? "in storage" : "저장"} {formatTwh(eu.gasInStorageTwh)} / {en ? "capacity" : "용량"}{" "}
                  {formatTwh(eu.workingGasVolumeTwh)}
                </span>
              ) : null}
              {eu.injectionGwhD != null || eu.withdrawalGwhD != null ? (
                <span>
                  {en ? "inj" : "주입"} {eu.injectionGwhD != null ? formatGwhPerDay(eu.injectionGwhD) : "—"} ·{" "}
                  {en ? "wd" : "인출"} {eu.withdrawalGwhD != null ? formatGwhPerDay(eu.withdrawalGwhD) : "—"}
                </span>
              ) : null}
              <span>
                {eu.gasDay}
                {statusLabel(eu.status, en) ? ` (${statusLabel(eu.status, en)})` : ""}
              </span>
            </div>
          </div>
          {payload && payload.countries.length > 0 ? (
            <ul className="divide-y divide-cv-termLine/30 border-t border-cv-termLine/30" data-eu-gas-countries>
              {payload.countries.map((country) => (
                <CountryRow key={country.code} country={country} lang={lang} />
              ))}
            </ul>
          ) : null}
        </>
      )}

      <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro leading-snug text-cv-text2`}>
        {en
          ? "Source: Gas Infrastructure Europe (GIE) — Aggregated Gas Storage Inventory (AGSI+). Fill is at the end of the gas day; daily change is %p versus the previous gas day. Net flow is GIE netWithdrawal (GWh/d, positive = withdrawal)."
          : "출처: 유럽 가스인프라협회(GIE) 가스 저장고 통계(AGSI+). 충전율은 가스데이 종료 기준이고 하루 변화는 직전 가스데이와의 차이(%p)입니다. 순인출·주입은 GIE netWithdrawal(GWh/d) 값입니다."}
      </p>
    </section>
  );
}

export function EuGasStorageStrip({ lang }: { lang: LabelLanguage }) {
  const [state, setState] = useState<EuGasFeedState>({ kind: "loading" });

  const pull = useCallback(async () => {
    try {
      const res = await fetch("/api/eu-gas-storage", { cache: "no-store" });
      if (!res.ok) throw new Error(`http_${res.status}`);
      const payload = (await res.json()) as EuGasStoragePayload;
      if (!payload || typeof payload !== "object" || !payload.eu || typeof payload.eu !== "object") {
        throw new Error("invalid_payload");
      }
      if (payload.ok === true && payload.available !== false) {
        setState({ kind: "ok", payload });
        return;
      }
      if (payload.needsKey === "GIE_API_KEY") {
        setState({ kind: "needs-key", payload });
        return;
      }
      setState({ kind: "error" });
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

  return <EuGasStorageView lang={lang} state={state} />;
}
