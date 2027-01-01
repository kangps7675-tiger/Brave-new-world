"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  aisShadowHeadlineFor,
  aisShadowSignalRows,
  getAisShadowTarget,
  type AisShadowCrossObservation,
} from "@/lib/aisShadowCrossObservation";
import { useAisShadowCrossObservations } from "@/hooks/useAisShadowCrossObservations";
import { ChokepointLoadingSkeleton } from "@/components/chokepoints/ChokepointLoadingSkeleton";

/**
 * 초크포인트 카드 안 「지상 AIS 음영 · 교차 관측」 칸.
 *
 * 무료 지상 AIS가 0~1척이거나 스테일이면 가짜 선박을 채우지 않고 그 사실을 먼저 적는다.
 * 그 아래 UKMTO·NAVAREA·IMF PortWatch·GPS 재밍·선사 우회·중단 다섯 갈래를 한데 묶어
 * 보여 준다. 받지 못한 갈래는 0이 아니라 「미수신」이다.
 *
 * 핵심 해역(호르무즈·바브엘만데브·대만해협·수에즈·믈라카)이 아닌 초크포인트는 그리지 않는다.
 */

const STATUS_TONE: Record<AisShadowCrossObservation["ais"]["status"], string> = {
  shadow: "text-cv-amberText",
  stale: "text-cv-amberText",
  observed: "text-cv-text",
  unavailable: "text-cv-text3",
};

export function AisShadowCrossObservationBoard({
  obs,
  en,
  loaded = true,
}: {
  obs: AisShadowCrossObservation | null;
  en: boolean;
  loaded?: boolean;
}) {
  if (!loaded || !obs) {
    return (
      <section
        data-ais-shadow-card
        data-ais-shadow-status="loading"
        aria-busy="true"
        data-nosnippet
        className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4"
      >
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
          {en ? "Terrestrial AIS shadow · cross-observation" : "지상 AIS 음영 · 교차 관측"}
        </p>
        <ChokepointLoadingSkeleton className="mt-2" lines={2} tone="cv" />
      </section>
    );
  }

  const headline = aisShadowHeadlineFor(obs, en);
  const rows = aisShadowSignalRows(obs, en);
  const status = obs.ais.status;
  const tone = STATUS_TONE[status];

  return (
    <section
      data-ais-shadow-card={obs.target.id}
      data-ais-shadow-status={status}
      data-ais-shadow-vessels={obs.ais.vesselCount == null ? "" : String(obs.ais.vesselCount)}
      data-ais-shadow-active={String(obs.activeSignalCount)}
      className="rounded-[3px] border border-cv-line/70 bg-cv-bg p-4"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
        <p className="font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
          {en ? "Terrestrial AIS shadow · cross-observation" : "지상 AIS 음영 · 교차 관측"}
        </p>
        <span className="font-mono text-micro text-cv-text3">
          {en ? obs.target.nameEn : obs.target.nameKo}
        </span>
      </div>

      <p data-ais-shadow-headline={status} className={`mt-2 text-caption font-semibold leading-snug ${tone}`}>
        {headline}
      </p>

      <ul className="mt-2 space-y-1">
        {rows.map((row) => (
          <li
            key={row.key}
            data-ais-shadow-signal={row.key}
            data-ais-shadow-signal-active={row.active ? "true" : "false"}
            className="flex flex-wrap items-baseline gap-x-2 border-b border-cv-line/40 py-1 last:border-b-0"
          >
            <span className="w-36 shrink-0 text-micro text-cv-text3">{row.label}</span>
            <span
              className={`font-mono text-micro font-semibold tabular-nums ${
                row.active ? "text-cv-amberText" : "text-cv-text2"
              }`}
            >
              {row.value}
            </span>
            {row.detail ? (
              <span className="min-w-0 flex-1 truncate font-mono text-micro text-cv-text3">{row.detail}</span>
            ) : null}
          </li>
        ))}
      </ul>

      <p className="mt-2 text-micro leading-snug text-cv-text3">
        {en
          ? "Vessels are never made up. Cross-observation covers an AIS shadow with other public feeds; it is not a vessel position."
          : "선박을 지어내지 않습니다. 교차 관측은 AIS 음영을 다른 공개 신호로 보완해 보여 줄 뿐, 선박 위치가 아닙니다."}
      </p>
    </section>
  );
}

export function AisShadowCrossObservationCard({
  chokeId,
  lang,
}: {
  chokeId: string;
  lang: LabelLanguage;
}) {
  const target = getAisShadowTarget(chokeId);
  const snapshot = useAisShadowCrossObservations(target ? [target.id] : []);
  if (!target) return null;
  const obs = snapshot.byId[target.id] ?? null;
  return <AisShadowCrossObservationBoard obs={obs} en={lang === "en"} loaded={snapshot.loaded} />;
}

export default AisShadowCrossObservationCard;
