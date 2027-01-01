"use client";

import { useCallback, useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { InternetOutage } from "@/lib/internetOutages";
import { visibleInterval } from "@/lib/visibleInterval";
import type { BgpCountrySnapshot } from "@/lib/bgpRouting";
import { formatUtcFull, parseTime } from "@/lib/provenance";
import {
  DESK_HAIRLINE,
  DESK_NUM,
  DeskPanelHeader,
} from "@/components/globe/desk/DeskPanel";
import { BgpRoutingSection } from "@/components/globe/BgpRoutingSection";

type OutageLayerPayload = {
  ok?: boolean;
  receivedAt?: string;
  source?: string;
  outages?: InternetOutage[];
};

type LoadState =
  | { kind: "loading" }
  | { kind: "ok"; outages: InternetOutage[]; receivedAt: string | null }
  | { kind: "error" };

const REFRESH_MS = 5 * 60_000;

function isOutage(value: unknown): value is InternetOutage {
  if (!value || typeof value !== "object") return false;
  const o = value as Partial<InternetOutage>;
  return (
    typeof o.id === "string" &&
    typeof o.countryCode === "string" &&
    typeof o.countryNameKo === "string" &&
    typeof o.countryNameEn === "string" &&
    typeof o.datasource === "string" &&
    typeof o.level === "string" &&
    typeof o.score === "number" &&
    typeof o.lat === "number" &&
    typeof o.lng === "number" &&
    typeof o.dropRatio === "number" &&
    typeof o.observedValue === "number" &&
    typeof o.baselineValue === "number" &&
    typeof o.startedAt === "string" &&
    typeof o.sourceUrl === "string"
  );
}

/**
 * 지구본 옆 상황판 「차단」 — IODA(Georgia Tech)가 낸 국가 단위 인터넷 차단 경보.
 *
 * 경보가 없거나 상류가 실패하면 빈 목록/미확인으로 둔다. 없는 경보를 지어내지 않는다.
 * 한 줄을 누르면 그 나라 중심으로 시점을 옮기고, 출처 링크는 IODA 국가 페이지로 간다.
 */
export function InternetOutagePanel({
  lang,
  compact = false,
  onGoToLocation,
  onOpenOutage,
  onOpenCountry,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  onGoToLocation: (lat: number, lng: number) => void;
  /** 카드에 상세 창이 연결돼 있으면 — 지도가 먼저 그 나라로 날아가 착지한 뒤 창이 열린다 */
  onOpenOutage?: (outage: InternetOutage) => void;
  onOpenCountry?: (country: BgpCountrySnapshot) => void;
}) {
  const en = lang === "en";
  const [state, setState] = useState<LoadState>({ kind: "loading" });

  const pull = useCallback(async () => {
    try {
      const res = await fetch("/api/layers/internet-outages", { cache: "no-store" });
      if (!res.ok) throw new Error(`http_${res.status}`);
      const body = (await res.json()) as OutageLayerPayload;
      if (body?.ok !== true || !Array.isArray(body.outages)) throw new Error("upstream_unavailable");
      const outages = body.outages.filter(isOutage);
      setState({
        kind: "ok",
        outages,
        receivedAt: typeof body.receivedAt === "string" ? body.receivedAt : null,
      });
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
    const stop = visibleInterval(run, REFRESH_MS);
    return () => {
      alive = false;
      stop();
    };
  }, [pull]);

  const count = state.kind === "ok" ? state.outages.length : 0;

  return (
    <section
      aria-label={en ? "Internet blackout alerts" : "인터넷 차단 경보"}
      data-internet-outage-panel
      className={`w-full ${compact ? "text-micro" : ""}`}
    >
      <DeskPanelHeader
        label={en ? "Internet blackouts" : "인터넷 차단 경보"}
        right={
          state.kind === "ok"
            ? en
              ? `${count} · Georgia Tech IODA · 24h`
              : `${count}건 · 조지아텍 IODA · 24h`
            : en
              ? "Georgia Tech IODA · 24h"
              : "조지아텍 IODA · 24h"
        }
        live={state.kind === "ok" && count > 0}
      />

      {/* 사전 BGP 라우팅 경보 — 국가 단위 차단(IODA)보다 먼저 잡히는 프리픽스·ASN 급변 */}
      <BgpRoutingSection
        lang={lang}
        compact={compact}
        onGoToLocation={onGoToLocation}
        onOpenCountry={onOpenCountry}
      />

      {state.kind === "loading" ? (
        <p className="px-2.5 py-2 text-micro text-cv-text2">
          {en
            ? "Checking Georgia Tech IODA alerts…"
            : "조지아텍 인터넷 차단 감시(IODA) 경보를 확인하는 중…"}
        </p>
      ) : state.kind === "error" ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-outage-unverified>
          {en
            ? "Could not confirm Georgia Tech IODA alerts right now. Nothing is shown rather than guessing."
            : "지금은 조지아텍 인터넷 차단 감시(IODA) 경보를 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다."}
        </p>
      ) : state.outages.length === 0 ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-outage-empty>
          {en
            ? "No country-wide outage alert above the noise threshold in the last 24 hours."
            : "최근 24시간, 잡음 기준을 넘은 국가 단위 차단 경보가 없습니다."}
        </p>
      ) : (
        <ul className="divide-y divide-cv-termLine/30">
          {state.outages.map((o) => {
            const at = parseTime(o.startedAt);
            const critical = o.level === "critical";
            const name = en ? o.countryNameEn || o.countryName : o.countryNameKo || o.countryName;
            const share = Math.round(o.dropRatio * 100);
            return (
              <li key={o.id} data-outage-id={o.id} className="flex items-start gap-1.5 px-2.5 py-1.5 hover:bg-cv-termLine/30">
                <button
                  type="button"
                  onClick={() =>
                    onOpenOutage ? onOpenOutage(o) : onGoToLocation(o.lat, o.lng)
                  }
                  className="block min-w-0 flex-1 text-left"
                  aria-label={
                    en
                      ? `${name}, ${critical ? "critical" : "warning"}, ${share}% of baseline traffic. Move the globe to ${name}.`
                      : `${name} ${critical ? "심각" : "경고"} 경보, 평소 트래픽의 ${share}%. ${name} 쪽으로 시점을 옮깁니다.`
                  }
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="flex min-w-0 items-baseline gap-1.5">
                      <span
                        className={`shrink-0 rounded-[2px] border px-1 font-mono text-micro font-semibold ${
                          critical
                            ? "border-cv-danger/40 bg-cv-danger/15 text-cv-danger"
                            : "border-cv-warn/40 bg-cv-warn/15 text-cv-warn"
                        }`}
                      >
                        {critical ? (en ? "critical" : "심각") : en ? "warning" : "경고"}
                      </span>
                      <span className="truncate text-meta font-semibold text-cv-termText">{name}</span>
                    </span>
                    <span className={`${DESK_NUM} shrink-0 text-micro text-cv-text2`}>
                      {en ? `${share}% of baseline` : `평소의 ${share}%`}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-micro text-cv-text2">
                    {at != null ? formatUtcFull(at, lang) : o.startedAt} · {o.datasource} ·{" "}
                    <span className={DESK_NUM}>
                      {o.observedValue}/{o.baselineValue}
                    </span>
                  </span>
                </button>
                <a
                  href={o.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 pt-0.5 font-mono text-micro text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
                  aria-label={
                    en
                      ? `Open Georgia Tech IODA page for ${name}`
                      : `${name} 조지아텍 인터넷 차단 감시(IODA) 페이지 열기`
                  }
                >
                  {en ? "Georgia Tech IODA" : "조지아텍 IODA"} ↗
                </a>
              </li>
            );
          })}
        </ul>
      )}

      <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro leading-snug text-cv-text2`}>
        {en
          ? `Country-level drops that Georgia Tech IODA flags above the noise threshold (traffic under half of baseline). Cause is not inferred. ${
              onOpenOutage
                ? "Tap a row to fly there and open its detail."
                : "Tap a row to fly there."
            }`
          : `조지아텍 인터넷 차단 감시(IODA)가 국가 단위로 포착한 급락(평소 트래픽의 절반 아래)만 추립니다. 원인은 단정하지 않습니다. ${
              onOpenOutage
                ? "줄을 누르면 그 나라로 날아간 뒤 상세가 열립니다."
                : "줄을 누르면 그 나라로 이동합니다."
            }`}
      </p>
    </section>
  );
}
