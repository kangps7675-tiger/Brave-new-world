"use client";

import { useEffect, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StraitTransitClientSnapshot } from "@/hooks/useStraitTransit";
import { setStraitReplayEnabled } from "@/lib/straitReplay/uiBridge";
import {
  replayStraitIdForTransit,
  StraitReplaySection,
} from "@/components/globe/StraitReplaySection";
import {
  STRAIT_TRANSIT_ATTRIBUTION,
  STRAIT_TRANSIT_SOURCE,
  STRAIT_TRANSIT_SOURCE_URL,
  sortStraitsBySeverity,
  type StraitTransit,
  type StraitTransitStatus,
} from "@/lib/straitTransit";
import { DESK_NUM } from "@/components/globe/desk/DeskPanel";
import {
  aisShadowCrossBrief,
  aisShadowHeadlineFor,
  aisShadowTargetForStraitId,
} from "@/lib/aisShadowCrossObservation";
import { useAisShadowCrossObservations } from "@/hooks/useAisShadowCrossObservations";

type Props = {
  lang: LabelLanguage;
  snapshot: StraitTransitClientSnapshot;
  onClose?: () => void;
  onGoToLocation?: (lat: number, lng: number) => void;
};

function fmtAvg(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function fmtPct(pct: number | null): string {
  if (pct == null || !Number.isFinite(pct)) return "—";
  return `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`;
}

function worstChangePct(s: StraitTransit): number | null {
  const values = [s.total.changePct, s.tanker.changePct, s.cargo.changePct].filter(
    (v): v is number => v != null && Number.isFinite(v),
  );
  return values.length > 0 ? Math.min(...values) : null;
}

function statusLabel(status: StraitTransitStatus, en: boolean): string {
  if (status === "severe_drop") return en ? "severe drop" : "심각 급감";
  if (status === "drop") return en ? "drop" : "급감";
  if (status === "normal") return en ? "normal" : "정상";
  return en ? "unverified" : "미확인";
}

function statusBadgeClass(status: StraitTransitStatus): string {
  if (status === "severe_drop") return "border-cv-danger/40 bg-cv-danger/15 text-cv-danger";
  if (status === "drop") return "border-cv-warn/40 bg-cv-warn/15 text-cv-warn";
  if (status === "normal") return "border-cv-ok/40 bg-cv-ok/15 text-cv-ok";
  return "border-cv-termLine/60 bg-cv-termLine/30 text-cv-termMuted";
}

function statusPctClass(status: StraitTransitStatus): string {
  if (status === "severe_drop") return "text-cv-danger";
  if (status === "drop") return "text-cv-warn";
  if (status === "normal") return "text-cv-text2";
  return "text-cv-termMuted";
}

/**
 * 해협 통과량 급감 지수 패널 — IMF PortWatch 일일 통과량으로 호르무즈·홍해(바브엘만데브)·
 * 수에즈·믈라카의 최근 7일 평균을 평소 기준선과 견준다.
 *
 * 자료가 없거나 상류가 실패하면 수치를 지어내지 않고 미확인으로 둔다.
 * 줄을 누르면 그 해협으로 지구본이 날아가고, 출처 링크는 IMF PortWatch 로 간다.
 */
export function StraitTransitPanel({ lang, snapshot, onClose, onGoToLocation }: Props) {
  const en = lang === "en";
  const rows = sortStraitsBySeverity(snapshot.straits);
  // 한 번에 한 해협만 펼친다 — 펼친 동안 관측 모드 자동 순회를 멈춘다
  const [replayOpenId, setReplayOpenId] = useState<string | null>(null);

  useEffect(() => {
    setStraitReplayEnabled(replayOpenId != null);
    return () => {
      setStraitReplayEnabled(false);
    };
  }, [replayOpenId]);
  const sourceHref = snapshot.sourceUrl ?? STRAIT_TRANSIT_SOURCE_URL;
  const sourceName = snapshot.source ?? STRAIT_TRANSIT_SOURCE;
  const sourceLabel = en ? "IMF PortWatch" : "국제통화기금(IMF) 항만 물동량";
  // 핵심 해역 지상 AIS 음영·교차 관측 — 패널을 열 때만 한 번 읽는다
  const shadowTargetIds = rows
    .map((s) => aisShadowTargetForStraitId(s.id)?.id)
    .filter((id): id is string => Boolean(id));
  const shadowSnapshot = useAisShadowCrossObservations(shadowTargetIds);

  return (
    <section
      aria-label={en ? "Strait transit drop index" : "해협 통과량 급감 지수"}
      data-strait-transit-panel
      className="pointer-events-auto overflow-hidden rounded-[2px] border border-cv-termLine/60 bg-cv-termBg/95 text-cv-termText shadow-lg"
    >
      <header className="flex items-center justify-between gap-2 border-b border-cv-termLine/40 bg-cv-termPanel/60 px-2.5 py-1.5">
        <h3 className="flex min-w-0 items-center gap-1.5 font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
          <span className="truncate">
            {en ? "Strait transit drop index" : "해협 통과량 급감 지수"}
          </span>
        </h3>
        <div className="flex shrink-0 items-center gap-1.5">
          <span className={`${DESK_NUM} whitespace-nowrap text-micro text-cv-termMuted`}>
            {snapshot.latestDate
              ? en
                ? `as of ${snapshot.latestDate}`
                : `${snapshot.latestDate} 기준`
              : sourceLabel}
          </span>
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              aria-label={en ? "Close" : "닫기"}
              className="rounded-[2px] px-1 text-caption leading-none text-cv-text2 hover:bg-cv-termLine/35 hover:text-cv-termText"
            >
              ✕
            </button>
          ) : null}
        </div>
      </header>

      {!snapshot.loaded ? (
        <p className="px-2.5 py-2 text-micro text-cv-termMuted">
          {en
            ? "Checking IMF PortWatch transits…"
            : "국제통화기금(IMF) 항만 물동량을 확인하는 중…"}
        </p>
      ) : !snapshot.ok ? (
        <p
          className="px-2.5 py-2 text-micro leading-snug text-cv-text2"
          data-strait-transit-unverified
        >
          {en
            ? "Could not confirm IMF PortWatch transits right now. Nothing is filled in rather than guessed."
            : "지금은 국제통화기금(IMF) 항만 물동량을 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다."}
        </p>
      ) : rows.length === 0 ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-termMuted" data-strait-transit-empty>
          {en ? "No strait transit rows in the response." : "응답에 해협 통과량 행이 없습니다."}
        </p>
      ) : (
        <ul className="divide-y divide-cv-termLine/30">
          {rows.map((s) => {
            const name = en ? s.name.en : s.name.ko;
            const status = s.status;
            const dropping = status === "drop" || status === "severe_drop";
            const mainPct = dropping ? worstChangePct(s) : s.total.changePct;
            const drivenBy =
              dropping && mainPct != null && s.tanker.changePct === mainPct
                ? en
                  ? "tanker "
                  : "유조선 "
                : dropping && mainPct != null && s.cargo.changePct === mainPct
                  ? en
                    ? "cargo "
                    : "화물선 "
                  : "";
            const rowHref = s.sourceUrl || sourceHref;
            const hasData = s.latestDate != null;
            const replayId = replayStraitIdForTransit(s.id);
            const shadowTarget = aisShadowTargetForStraitId(s.id);
            const shadowObs = shadowTarget ? shadowSnapshot.byId[shadowTarget.id] ?? null : null;
            const shadowTone =
              shadowObs && (shadowObs.ais.status === "shadow" || shadowObs.ais.status === "stale")
                ? "text-cv-amberText"
                : shadowObs && shadowObs.ais.status === "observed"
                  ? "text-cv-text2"
                  : "text-cv-termMuted";
            return (
              <li
                key={s.id}
                data-strait-id={s.id}
                data-strait-status={status}
                className="px-2.5 py-1.5 hover:bg-cv-termLine/30"
              >
                <div className="flex items-start gap-1.5">
                <button
                  type="button"
                  onClick={() => onGoToLocation?.(s.lat, s.lng)}
                  className="block min-w-0 flex-1 text-left"
                  aria-label={
                    en
                      ? `${name}, ${statusLabel(status, true)}. Move the globe to ${name}.`
                      : `${name}, ${statusLabel(status, false)}. 지구본을 ${name} 쪽으로 옮깁니다.`
                  }
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="flex min-w-0 items-baseline gap-1.5">
                      <span
                        className={`shrink-0 rounded-[2px] border px-1 font-mono text-micro font-semibold ${statusBadgeClass(status)}`}
                      >
                        {statusLabel(status, en)}
                      </span>
                      <span className="truncate text-meta font-semibold text-cv-termText">{name}</span>
                    </span>
                    <span
                      className={`${DESK_NUM} shrink-0 text-micro font-semibold ${statusPctClass(status)}`}
                    >
                      {mainPct == null ? "—" : `${drivenBy}${fmtPct(mainPct)}`}
                    </span>
                  </span>

                  {hasData ? (
                    <>
                      <span className="mt-0.5 block text-micro text-cv-text2">
                        {en ? "7-day avg " : "7일 일평균 "}
                        <span className={DESK_NUM}>{fmtAvg(s.total.recentAvg)}</span>
                        {en ? "/day · baseline " : "척/일 · 기준선 "}
                        <span className={DESK_NUM}>{fmtAvg(s.total.baselineAvg)}</span>
                        {s.total.changePct != null ? (
                          <>
                            {" · "}
                            <span className={DESK_NUM}>{fmtPct(s.total.changePct)}</span>
                          </>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-micro text-cv-termMuted">
                        {en ? "Tankers " : "유조선 "}
                        <span className={DESK_NUM}>{fmtAvg(s.tanker.recentAvg)}</span>
                        {s.tanker.changePct != null ? (
                          <>
                            {" "}
                            <span className={DESK_NUM}>{fmtPct(s.tanker.changePct)}</span>
                          </>
                        ) : null}
                        {en ? " · Cargo " : " · 화물선 "}
                        <span className={DESK_NUM}>{fmtAvg(s.cargo.recentAvg)}</span>
                        {s.cargo.changePct != null ? (
                          <>
                            {" "}
                            <span className={DESK_NUM}>{fmtPct(s.cargo.changePct)}</span>
                          </>
                        ) : null}
                      </span>
                      <span className="mt-0.5 block text-micro text-cv-termMuted">
                        {en
                          ? `Latest day ${s.latestDate}: `
                          : `최신일 ${s.latestDate}: `}
                        <span className={DESK_NUM}>
                          {s.total.latestCount == null ? "—" : s.total.latestCount}
                        </span>
                        {en ? " ships" : "척"}
                        {s.tanker.latestCount != null || s.cargo.latestCount != null ? (
                          <>
                            {" ("}
                            {en ? "tankers " : "유조선 "}
                            <span className={DESK_NUM}>{s.tanker.latestCount ?? "—"}</span>
                            {en ? " · cargo " : " · 화물선 "}
                            <span className={DESK_NUM}>{s.cargo.latestCount ?? "—"}</span>
                            {")"}
                          </>
                        ) : null}
                      </span>
                    </>
                  ) : (
                    <span className="mt-0.5 block text-micro text-cv-termMuted">
                      {en
                        ? "No IMF PortWatch rows for this strait."
                        : "이 해협의 국제통화기금(IMF) 항만 물동량 자료가 없습니다."}
                    </span>
                  )}
                </button>

                <a
                  href={rowHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 pt-0.5 font-mono text-micro text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
                  aria-label={
                    en ? `Open IMF PortWatch source for ${name}` : `${name} 국제통화기금(IMF) 항만 물동량 출처 열기`
                  }
                >
                  {en ? "IMF PortWatch" : "국제통화기금(IMF) 항만 물동량"} ↗
                </a>
                </div>
                {shadowSnapshot.loaded && shadowObs ? (
                  <p
                    data-strait-ais-shadow={shadowObs.ais.status}
                    data-strait-cross-observation
                    className="mt-1 rounded-[2px] border border-cv-termLine/50 bg-cv-termBg/70 px-1.5 py-1 font-mono text-micro leading-snug"
                  >
                    <span className={shadowTone}>{aisShadowHeadlineFor(shadowObs, en)}</span>
                    <span className="text-cv-termMuted"> · {aisShadowCrossBrief(shadowObs, en)}</span>
                  </p>
                ) : null}
                {replayId ? (
                  <StraitReplaySection
                    lang={lang}
                    replayStraitId={replayId}
                    open={replayOpenId === s.id}
                    onToggle={() =>
                      setReplayOpenId((cur) => (cur === s.id ? null : s.id))
                    }
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <p className="border-t border-cv-termLine/40 px-2.5 py-1.5 text-micro leading-snug text-cv-termMuted">
        {en
          ? "7-day daily average against the normal baseline — the higher of the prior 90-day average and the same week a year ago. −20% or lower is a drop, −40% or lower a severe drop. Tap a row to fly there; the arrow opens the source."
          : "최근 7일 일평균을 평소 기준선(직전 90일 평균과 1년 전 같은 주 평균 중 높은 쪽)과 비교합니다. −20% 이하 급감, −40% 이하 심각 급감. 줄을 누르면 그 해협으로 날아가고, 화살표는 출처를 엽니다."}
      </p>
      <p className="border-t border-cv-termLine/40 px-2.5 py-1 text-micro leading-snug text-cv-termMuted">
        {en ? "Source: " : "출처: "}
        {en ? sourceName : sourceLabel} · {STRAIT_TRANSIT_ATTRIBUTION}
      </p>
    </section>
  );
}
