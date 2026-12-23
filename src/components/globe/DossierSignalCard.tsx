"use client";

import { useMemo } from "react";
import type { CountryFeature, FirmsFire } from "@/data/geoTypes";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NavareaFeaturePoint } from "@/lib/navareaHatch";
import { IODA_ATTRIBUTION } from "@/lib/internetOutages";
import {
  buildDossierSignals,
  heatDetailText,
  navSignalText,
  signalsEmptyLine,
  signalsSummaryLine,
  type DossierSignalSet,
  type IodaSignal,
} from "@/lib/dossierSignals";
import { useIodaOutages } from "@/components/globe/hooks/useIodaOutages";

/**
 * 이 사건 주변 신호 — 같은 자리·같은 때에 남은 다른 관측.
 *
 * 왼쪽이 아니라 종이 위에 한 칸으로 놓는다: 열원(FIRMS)·항행경보(NAVAREA)·IODA 장애 신호.
 * 셋 다 "무엇이 일어났다"가 아니라 "무엇이 관측됐다"까지만 말한다.
 * 자료를 받지 못한 칸은 이름을 대지 않고, 겹치는 신호가 없으면 빈 줄 하나로 끝낸다.
 */

const INK = "#141310";
const MUTED = "#5B4F3D";
const BODY = "#3A362E";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const ALERT_INK = "#8E2A20";

function utcShort(iso: string | null | undefined): string {
  if (!iso) return "";
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(5, 16).replace("T", " ")} UTC`;
}

function epochShort(at: number | null): string {
  if (at == null || !Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(5, 16).replace("T", " ")} UTC`;
}

function severityLabel(signal: IodaSignal, en: boolean): string {
  if (signal.severity === "critical") return en ? "critical" : "심각";
  return en ? "warning" : "경고";
}

export type DossierSignalCardProps = {
  en: boolean;
  item: StackItem;
  fires?: readonly FirmsFire[] | null;
  navarea?: readonly NavareaFeaturePoint[] | null;
  countries?: readonly CountryFeature[] | null;
  /** 부모가 이미 만든 신호 묶음 — 쟁점 표와 같은 계산을 두 번 하지 않는다 */
  signals?: DossierSignalSet | null;
};

export function DossierSignalCard({
  en,
  item,
  fires,
  navarea,
  countries,
  signals: preset = null,
}: DossierSignalCardProps) {
  const outages = useIodaOutages();

  const signals = useMemo(
    () =>
      preset ??
      buildDossierSignals({
        item,
        fires,
        navarea,
        outages,
        countries,
        lang: en ? "en" : "ko",
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preset, item.id, item.lat, item.lng, item.at, fires, navarea, outages, countries, en],
  );

  const anyLoaded = signals.loaded.fires || signals.loaded.navarea || signals.loaded.outages;
  if (!anyLoaded) return null;

  const summary = signals.matched
    ? signalsSummaryLine(signals, en ? "en" : "ko")
    : signalsEmptyLine(signals, en ? "en" : "ko");
  if (!summary) return null;

  return (
    <section aria-label={en ? "Signals around this event" : "이 사건 주변 신호"} data-dossier-signals>
      <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {en ? "Signals around this event" : "이 사건 주변 신호"}
        </h3>
        <span className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: FAINT }}>
          {en
            ? "NASA Satellite Thermal · NAVAREA · Georgia Tech IODA"
            : "미 항공우주국(NASA) 위성 열점 · NAVAREA · 조지아텍 인터넷 차단 감시(IODA)"}
        </span>
      </div>

      <p
        className="mt-1.5 text-meta leading-snug"
        style={{ color: signals.matched ? INK : MUTED, fontWeight: signals.matched ? 600 : 400 }}
        data-dossier-signals-summary
      >
        {summary}
      </p>

      {signals.matched ? (
        <ul className="mt-1.5">
          {signals.heat ? (
            <li className="border-b py-2" style={{ borderColor: RULE_ROW }} data-dossier-signal="heat">
              <p className="text-meta font-semibold leading-snug" style={{ color: INK }}>
                {en ? "Heat detections · NASA Satellite Thermal" : "위성 열원 · 미 항공우주국(NASA) 위성 열점"}
              </p>
              <p className="mt-0.5 text-micro leading-snug" style={{ color: BODY }}>
                {signals.heat.count} · {heatDetailText(signals.heat, en ? "en" : "ko")}
              </p>
              <p className="font-mono text-micro leading-snug" style={{ color: FAINT }}>
                {en ? "nearest seen " : "가장 가까운 관측 "}
                {epochShort(signals.heat.nearestAt)}
                {signals.heat.items[0]?.satellite ? ` · ${signals.heat.items[0].satellite}` : ""}
              </p>
            </li>
          ) : null}

          {signals.navarea.map((warn) => (
            <li
              key={warn.id}
              className="border-b py-2"
              style={{ borderColor: RULE_ROW }}
              data-dossier-signal="navarea"
            >
              <p className="text-meta font-semibold leading-snug" style={{ color: INK }}>
                {en ? "Navigational warning" : "항행경보"}
                {warn.region ? ` · NAVAREA ${warn.region}` : " · NAVAREA"}
                {warn.areaHint ? ` · ${warn.areaHint}` : ""}
              </p>
              <p className="mt-0.5 line-clamp-2 text-micro leading-snug" style={{ color: BODY }}>
                {warn.description}
              </p>
              <p className="font-mono text-micro leading-snug" style={{ color: FAINT }}>
                {warn.date ? `${warn.date} · ` : ""}
                {navSignalText(warn, en ? "en" : "ko")}
              </p>
            </li>
          ))}

          {signals.outages.map((alert) => (
            <li
              key={alert.id}
              className="border-b py-2"
              style={{ borderColor: RULE_ROW }}
              data-dossier-signal="ioda"
            >
              <p className="text-meta font-semibold leading-snug" style={{ color: INK }}>
                {en ? "Georgia Tech IODA outage signal" : "조지아텍 인터넷 차단 감시(IODA) 장애 신호"}
                {` · ${alert.countryLabel}`}
                <span style={{ color: alert.severity === "critical" ? ALERT_INK : FAINT }}>
                  {` · ${severityLabel(alert, en)}`}
                </span>
              </p>
              <p className="mt-0.5 font-mono text-micro leading-snug" style={{ color: FAINT }}>
                {en ? "last seen " : "마지막 감지 "}
                {utcShort(alert.lastSeenTime)}
                {alert.sources.length > 0 ? ` · ${alert.sources.join(", ")}` : ""}
              </p>
              <p className="mt-0.5 text-micro leading-snug" style={{ color: BODY }}>
                {en
                  ? "Georgia Tech IODA reports a signal, not a cause. It is not a confirmed blackout."
                  : "조지아텍 인터넷 차단 감시(IODA)가 이상 신호를 냈다는 뜻입니다. 원인이나 단절 확정은 아닙니다."}
                {" "}
                <a
                  href={alert.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold underline decoration-1 underline-offset-2"
                  style={{ color: INK }}
                >
                  {en ? "Georgia Tech IODA ↗" : "조지아텍 IODA에서 보기 ↗"}
                </a>
              </p>
            </li>
          ))}
        </ul>
      ) : null}

      {signals.matched ? (
        <p className="mt-2 border-t pt-1.5 text-micro leading-relaxed" style={{ borderColor: RULE, color: FAINT, opacity: 0.9 }}>
          {en
            ? "Signals are other observations at the same place and time. They are not a cause and not a verdict."
            : "신호는 같은 자리·같은 때에 다른 관측이 있었다는 뜻입니다. 원인도, 판정도 아닙니다."}
          {signals.heat
            ? en
              ? " NASA Satellite Thermal heat can be any fire."
              : " 미 항공우주국(NASA) 위성 열원은 화재일 수도 있습니다."
            : ""}
          {signals.navarea.length > 0
            ? en
              ? " NAVAREA warnings are in force now, not necessarily new."
              : " 항행경보는 지금 발효 중인 것이지 새로 난 것만은 아닙니다."
            : ""}
          {signals.outages.length > 0 ? ` ${IODA_ATTRIBUTION}.` : ""}
        </p>
      ) : null}
    </section>
  );
}
