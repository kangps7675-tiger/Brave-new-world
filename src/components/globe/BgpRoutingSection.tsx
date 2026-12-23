"use client";

import { useCallback, useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { visibleInterval } from "@/lib/visibleInterval";
import type { BgpAnomalyKind, BgpCountrySnapshot, BgpRoutingPayload } from "@/lib/bgpRouting";
import { parseTime } from "@/lib/provenance";
import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM, LiveDot } from "@/components/globe/desk/DeskPanel";

/**
 * 「차단」 칸 안의 '사전 BGP 라우팅 경보' 섹션.
 *
 * RIPEstat `country-resource-stats`(시간별)로 우크라이나·이란·대만·이스라엘·러시아·팔레스타인의
 * 공지 프리픽스(v4·v6)와 ASN 수를 보여 주고, 24시간·최근 1시간 변동이 기준을 넘은 곳에 표시를 단다.
 * 상류가 실패한 국가는 빼고 이유를 적는다. 값을 지어내지 않는다.
 */

const REFRESH_MS = 5 * 60_000;

export type BgpRoutingFeedState =
  | { kind: "loading" }
  | { kind: "ok"; payload: BgpRoutingPayload }
  | { kind: "error" };

const ANOMALY_LABEL: Record<BgpAnomalyKind, { ko: string; en: string }> = {
  "prefix-drop": { ko: "프리픽스 감소", en: "Prefix drop" },
  "prefix-surge": { ko: "프리픽스 급증", en: "Prefix surge" },
  "asn-change": { ko: "ASN 변화", en: "ASN change" },
};

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** "12-18 15:00 UTC" — 좁은 줄에 맞춘 짧은 시각 */
function shortUtc(iso: string): string {
  const ms = parseTime(iso);
  if (ms == null) return iso;
  const d = new Date(ms);
  return `${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

function count(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

function pctText(pct: number): string {
  const sign = pct > 0 ? "+" : "";
  return `${sign}${pct.toFixed(1)}%`;
}

function CountryRow({
  country,
  lang,
  onGoToLocation,
  onOpenCountry,
}: {
  country: BgpCountrySnapshot;
  lang: LabelLanguage;
  onGoToLocation?: (lat: number, lng: number) => void;
  onOpenCountry?: (country: BgpCountrySnapshot) => void;
}) {
  const en = lang === "en";
  const name = en ? country.nameEn : country.nameKo;
  const change = country.v4Change24h;
  const up = change != null && change.pct > 0.05;
  const down = change != null && change.pct < -0.05;

  const body = (
    <>
      <span className="flex items-baseline gap-1.5">
        <span
          className="shrink-0 rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel px-1 font-mono text-micro font-semibold text-cv-text2"
          aria-hidden
        >
          {country.code}
        </span>
        <span className="truncate text-meta font-semibold text-cv-termText">{name}</span>
        <span className={`${DESK_NUM} shrink-0 text-micro text-cv-termText`}>
          {count(country.v4)}
          <span className="ml-0.5 font-normal text-cv-text2">v4</span>
        </span>
        {change != null ? (
          <span
            className={`${DESK_NUM} shrink-0 text-micro font-semibold ${
              up ? "text-cv-danger" : down ? "text-cv-ok" : "text-cv-text2"
            }`}
            data-bgp-change={country.code}
          >
            {up ? "▲" : down ? "▼" : "■"} {pctText(change.pct)}
          </span>
        ) : null}
      </span>
      <span className={`${DESK_NUM} mt-0.5 block text-micro text-cv-text2`}>
        v6 {count(country.v6)} · ASN {count(country.asns)} · {shortUtc(country.observedAt)}
        {country.stepHours != null && country.stepHours > 1.5
          ? ` · ${en ? `${Math.round(country.stepHours)}h gap` : `${Math.round(country.stepHours)}시간 공백`}`
          : ""}
      </span>
      {country.alerts.length > 0 ? (
        <span className="mt-0.5 flex flex-wrap gap-1">
          {country.alerts.map((kind) => (
            <span
              key={kind}
              data-bgp-alert={kind}
              className={`rounded-[2px] border px-1 font-mono text-micro font-semibold ${
                kind === "prefix-drop"
                  ? "border-cv-danger/40 bg-cv-danger/15 text-cv-danger"
                  : "border-cv-warn/40 bg-cv-warn/15 text-cv-warn"
              }`}
            >
              {en ? ANOMALY_LABEL[kind].en : ANOMALY_LABEL[kind].ko}
            </span>
          ))}
        </span>
      ) : null}
    </>
  );

  return (
    <li
      data-bgp-country={country.code}
      className="flex items-start gap-1.5 px-2.5 py-1.5 hover:bg-cv-termLine/30"
    >
      {onGoToLocation || onOpenCountry ? (
        <button
          type="button"
          onClick={() =>
            onOpenCountry
              ? onOpenCountry(country)
              : onGoToLocation?.(country.lat, country.lng)
          }
          className="block min-w-0 flex-1 text-left"
          aria-label={
            en
              ? `${name}: ${count(country.v4)} IPv4 prefixes, ${count(country.v6)} IPv6, ${count(country.asns)} ASNs. Move the globe to ${name}.`
              : `${name}: IPv4 프리픽스 ${count(country.v4)}개, IPv6 ${count(country.v6)}개, ASN ${count(country.asns)}개. ${name}으로 시점을 옮깁니다.`
          }
        >
          {body}
        </button>
      ) : (
        <div className="min-w-0 flex-1">{body}</div>
      )}
      <a
        href={country.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 pt-0.5 font-mono text-micro text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
        aria-label={
          en ? `Open RIPE NCC data for ${name}` : `${name} 유럽 인터넷망 관리기구(RIPE NCC) 자료 열기`
        }
      >
        {en ? "RIPE NCC" : "유럽 인터넷망 관리기구(RIPE NCC)"} ↗
      </a>
    </li>
  );
}

export function BgpRoutingSummaryView({
  lang,
  state,
  onGoToLocation,
  onOpenCountry,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  state: BgpRoutingFeedState;
  onGoToLocation?: (lat: number, lng: number) => void;
  onOpenCountry?: (country: BgpCountrySnapshot) => void;
}) {
  const en = lang === "en";
  const payload = state.kind === "ok" ? state.payload : null;
  const countries = payload?.countries ?? [];
  const alertCount = payload?.alertCount ?? 0;

  return (
    <section
      aria-label={en ? "BGP routing early warning" : "사전 BGP 라우팅 경보"}
      data-bgp-routing-section
      className={`border-b ${DESK_HAIRLINE}`}
    >
      <div className="flex items-center justify-between gap-2 bg-cv-termPanel px-2.5 pt-1.5 pb-1">
        <h4 className={DESK_LABEL}>{en ? "BGP routing early warning" : "사전 BGP 라우팅 경보"}</h4>
        <span className="flex shrink-0 items-center gap-1 font-mono text-micro text-cv-text2">
          <LiveDot on={state.kind === "ok" && alertCount > 0} />
          {state.kind === "ok" ? `${alertCount}${en ? "" : "건"} · ` : ""}
          {en ? "RIPE NCC" : "유럽 인터넷망 관리기구(RIPE NCC)"}
        </span>
      </div>

      {state.kind === "loading" ? (
        <p className="px-2.5 py-2 text-micro text-cv-text2">
          {en
            ? "Checking RIPE NCC routing stats…"
            : "유럽 인터넷망 관리기구(RIPE NCC) 라우팅 집계를 확인하는 중…"}
        </p>
      ) : state.kind === "error" ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-bgp-unverified>
          {en
            ? "Could not confirm RIPE NCC routing stats right now. Nothing is shown rather than guessing."
            : "지금은 유럽 인터넷망 관리기구(RIPE NCC) 라우팅 집계를 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다."}
        </p>
      ) : (
        <>
          {countries.length === 0 ? (
            <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-bgp-empty>
              {en ? "No routing stats came back for the six tracked countries." : "감시 국가 6곳의 라우팅 집계를 받지 못했습니다."}
            </p>
          ) : (
            <ul className="divide-y divide-cv-termLine/30" data-bgp-country-list>
              {countries.map((country) => (
                <CountryRow
                  key={country.code}
                  country={country}
                  lang={lang}
                  onGoToLocation={onGoToLocation}
                  onOpenCountry={onOpenCountry}
                />
              ))}
            </ul>
          )}
          {payload && payload.failures.length > 0 ? (
            <p
              data-bgp-failures
              className="border-t border-cv-termLine/30 px-2.5 py-1 text-micro leading-snug text-cv-text2"
            >
              {en
                ? `No answer for ${payload.failures.map((f) => f.code).join(", ")} this cycle.`
                : `${payload.failures.map((f) => f.code).join(", ")}는 이번에 응답이 없어 빠졌습니다.`}
            </p>
          ) : null}
          {alertCount === 0 && countries.length > 0 ? (
            <p className="border-t border-cv-termLine/30 px-2.5 py-1 text-micro leading-snug text-cv-text2" data-bgp-calm>
              {en
                ? "No prefix or ASN move above the threshold in the last 48 hours."
                : "최근 48시간, 기준을 넘은 프리픽스·ASN 변화가 없습니다."}
            </p>
          ) : null}
        </>
      )}

      <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro leading-snug text-cv-text2`}>
        {en
          ? "RIPE NCC — RIPEstat country-resource-stats, hourly, RIPE RIS peers. Cause is not inferred. Alerts: 24h IPv4 prefix −2% / −25 (IPv6 −6% / −40), latest hour −1% / −20, surge IPv4 +5% / +25 (IPv6 +10% / +50), ASN ±2% / ±5. RIPE NCC data is for non-commercial use (written RIPE NCC permission needed before paid tiers)."
          : "유럽 인터넷망 관리기구(RIPE NCC)의 RIPEstat country-resource-stats 시간별 집계(RIPE RIS 관측 피어 기준). 원인은 단정하지 않습니다. 경보: IPv4 프리픽스 24시간 −2%·−25개(IPv6 −6%·−40개), 최근 1시간 −1%·−20개, 급증 IPv4 +5%·+25개(IPv6 +10%·+50개), ASN ±2%·±5개 이상. RIPE NCC 자료는 비상업 이용만 허용합니다."}
      </p>
    </section>
  );
}

export function BgpRoutingSection({
  lang,
  compact = false,
  onGoToLocation,
  onOpenCountry,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  onGoToLocation?: (lat: number, lng: number) => void;
  /** 있으면 카드를 누를 때 상세 창을 연다(지도가 먼저 날아가 착지) */
  onOpenCountry?: (country: BgpCountrySnapshot) => void;
}) {
  const [state, setState] = useState<BgpRoutingFeedState>({ kind: "loading" });

  const pull = useCallback(async () => {
    try {
      const res = await fetch("/api/bgp-routing", { cache: "no-store" });
      if (!res.ok) throw new Error(`http_${res.status}`);
      const payload = (await res.json()) as BgpRoutingPayload;
      if (!payload || typeof payload !== "object" || !Array.isArray(payload.countries)) {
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
    // 배경 탭에서는 인터벌을 멈춘다 — 돌아오면 한 번 바로 갱신하고 재개
    const stop = visibleInterval(run, REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [pull]);

  return (
    <BgpRoutingSummaryView
      lang={lang}
      compact={compact}
      state={state}
      onGoToLocation={onGoToLocation}
      onOpenCountry={onOpenCountry}
    />
  );
}
