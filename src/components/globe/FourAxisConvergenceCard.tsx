"use client";

import { useMemo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { ConvergenceSpotlightTarget } from "@/lib/convergenceSpotlight";
import type { NewsStreamItem } from "@/lib/news/types";
import type { TravelAdvisoryItem } from "@/lib/travelAdvisorySignal";
import { buildFourAxisLiveEvaluation } from "@/lib/fourAxisLiveView";
import {
  FOUR_AXIS_AXIS_NOTE,
  FOUR_AXIS_IDS,
  FOUR_AXIS_LABELS,
  FOUR_AXIS_REASON_NOTE,
  FOUR_AXIS_STAGE_LABELS,
  FOUR_AXIS_STAGE_RANK,
  formatFourAxisEvidence,
  type FourAxisCluster,
  type FourAxisEvaluation,
  type FourAxisId,
  type FourAxisStage,
} from "@/lib/fourAxisConvergence";

/**
 * 4축 수렴 사다리 카드 — 조기 징후 패널이 이미 들고 있는 자료만으로 선다.
 *
 *  - 외교·철수 공식: 여행경보 저장소(이미 받아 둔 응답) · 공식 여행경보 피드
 *  - 물리적 전조: 기억된 수렴 경보(전선 수렴 Flash) — 좌표가 있는 것만 *  - 다매체 보도: 속보 풀의 1등급 매체 교차 확인
 *  - 예측시장 속도: 분 단위 이력이 이 패널에 없으면 조용히 빠진다(없는 신호를 만들지 않는다)
 *
 * 추가 요청 0건 · LLM 0회 · 애니메이션 없음. 「예측·확정 아님」을 카드 안에 늘 적는다.
 */

const STAGE_COLOR: Record<FourAxisStage, string> = {
  NONE: "text-cv-termMuted border-cv-termLine bg-cv-termRaised",
  WATCH: "text-cv-amberText border-cv-amber/70 bg-cv-amber/15",
  ELEVATED: "text-cv-amberText border-cv-amber bg-cv-amber/25",
  IMMINENT: "text-cv-down border-cv-down/80 bg-cv-down/20",
};

export type FourAxisConvergenceCardProps = {
  now: number;
  lang: LabelLanguage;
  travelAdvisories?: readonly TravelAdvisoryItem[] | null;
  newsItems?: readonly NewsStreamItem[] | null;
  convergenceAlerts?: readonly ConvergenceSpotlightTarget[] | null;
  evaluation?: FourAxisEvaluation | null;
};

function axisShortLabel(id: FourAxisId, en: boolean): string {
  return en ? FOUR_AXIS_LABELS[id].en : FOUR_AXIS_LABELS[id].ko;
}

function stageLabel(stage: FourAxisStage, en: boolean): string {
  return en ? FOUR_AXIS_STAGE_LABELS[stage].en : `${stage} · ${FOUR_AXIS_STAGE_LABELS[stage].ko}`;
}

function ClusterRow({ cluster, en, lang }: { cluster: FourAxisCluster; en: boolean; lang: LabelLanguage }) {
  const reason = FOUR_AXIS_REASON_NOTE[cluster.reason];
  return (
    <li
      data-four-axis-cluster={cluster.cellId}
      data-four-axis-stage={cluster.stage}
      data-four-axis-axes={cluster.axisCount}
      data-four-axis-single-high-risk={cluster.singleHighRisk ? "true" : "false"}
      className="rounded-[2px] border border-cv-termLine bg-cv-termBg p-2"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span
          data-four-axis-stage-badge
          className={`rounded-[2px] border px-1.5 py-0.5 text-micro font-semibold leading-none ${STAGE_COLOR[cluster.stage]}`}
        >
          {stageLabel(cluster.stage, en)}
        </span>
        <span className="text-micro font-semibold text-cv-termText">
          {cluster.axisCount}/4 {en ? "axes" : "축"}
        </span>
        <span className="font-mono text-micro text-cv-termMuted">
          {cluster.centerLat.toFixed(2)}°, {cluster.centerLng.toFixed(2)}° · {cluster.cellId}
        </span>
      </div>
      <p data-four-axis-reason className="mt-1 text-micro leading-snug text-cv-termText2">
        {en ? reason.en : reason.ko}
        {cluster.singleHighRisk ? (en ? " · single high-risk signal" : " · 단일 고위험 신호") : ""}
      </p>
      <ul data-four-axis-evidence className="mt-1.5 space-y-1 border-t border-cv-termLine/60 pt-1.5">
        {cluster.evidence.map((signal) => (
          <li
            key={signal.id}
            data-four-axis-axis={signal.axis}
            data-four-axis-severity={signal.severity}
            className="text-micro leading-snug text-cv-termText2"
          >
            <span className="font-mono text-cv-termMuted">[{axisShortLabel(signal.axis, en)} · {signal.severity}]</span>{" "}
            {signal.sourceUrl ? (
              <a
                href={signal.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-1 underline-offset-2 hover:text-cv-amberText"
              >
                {formatFourAxisEvidence(signal, lang)} ↗
              </a>
            ) : (
              <span>{formatFourAxisEvidence(signal, lang)}</span>
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}

export function FourAxisConvergenceCard({
  now,
  lang,
  travelAdvisories,
  newsItems,
  convergenceAlerts,
  evaluation = null,
}: FourAxisConvergenceCardProps) {
  const en = lang === "en";
  const computed = useMemo<FourAxisEvaluation>(() => {
    if (evaluation) return evaluation;
    return buildFourAxisLiveEvaluation({ now, travelAdvisories, newsItems, convergenceAlerts });
  }, [evaluation, now, travelAdvisories, newsItems, convergenceAlerts]);

  const topStage: FourAxisStage = computed.clusters.reduce<FourAxisStage>(
    (best, c) => (FOUR_AXIS_STAGE_RANK[c.stage] > FOUR_AXIS_STAGE_RANK[best] ? c.stage : best),
    "NONE",
  );
  const activeAxes = new Set<FourAxisId>();
  for (const cluster of computed.clusters) for (const axis of cluster.axes) activeAxes.add(axis);
  const topClusters = computed.clusters.slice(0, 3);

  return (
    <div
      data-four-axis-ladder
      data-four-axis-top-stage={topStage}
      className="rounded-[2px] border border-cv-termLine bg-cv-termPanel/95 p-3 font-mono text-cv-termText"
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="text-micro font-semibold uppercase tracking-[0.12em] text-cv-termMuted">
          {en ? "FOUR-AXIS CONVERGENCE LADDER · WATCH → ELEVATED → IMMINENT" : "4축 수렴 사다리 · WATCH → ELEVATED → IMMINENT"}
        </p>
        <span
          data-four-axis-top-stage-label
          className={`ml-auto rounded-[2px] border px-1.5 py-0.5 text-micro font-semibold leading-none ${STAGE_COLOR[topStage]}`}
        >
          {stageLabel(topStage, en)}
        </span>
      </header>
      <p data-four-axis-disclaimer className="mt-1 text-micro leading-snug text-cv-termMuted">
        {en ? computed.disclaimer.en : computed.disclaimer.ko} — {en
          ? `counts distinct axes active in the same zone within ${computed.windowHours}h. A single axis stays silent.`
          : `최근 ${computed.windowHours}시간 같은 권역에서 서로 다른 축이 몇 개 켜졌는지만 셉니다. 한 축만으로는 조용히 지나갑니다.`}
      </p>
      <ul data-four-axis-axis-states className="mt-1.5 flex flex-wrap gap-1">
        {FOUR_AXIS_IDS.map((id) => {
          const on = activeAxes.has(id);
          return (
            <li
              key={id}
              data-four-axis-axis-state={id}
              data-four-axis-axis-on={on ? "true" : "false"}
              title={en ? FOUR_AXIS_AXIS_NOTE[id].en : FOUR_AXIS_AXIS_NOTE[id].ko}
              className={`rounded-[2px] border px-1.5 py-0.5 text-micro leading-none ${
                on
                  ? "border-cv-amber/70 bg-cv-amber/15 text-cv-amberText"
                  : "border-cv-termLine bg-cv-termBg text-cv-termMuted"
              }`}
            >
              {axisShortLabel(id, en)} {on ? (en ? "on" : "켜짐") : en ? "—" : "없음"}
            </li>
          );
        })}
      </ul>
      {topClusters.length === 0 ? (
        <p data-four-axis-empty className="mt-1.5 text-micro leading-snug text-cv-termText2">
          {en
            ? "No zone has two or more independent axes on at the same time right now."
            : "지금은 서로 다른 2개 축 이상이 같은 권역에서 겹친 곳이 없습니다."}
        </p>
      ) : (
        <ul data-four-axis-clusters className="mt-1.5 space-y-1.5">
          {topClusters.map((cluster) => (
            <ClusterRow key={`${cluster.cellId}:${cluster.stage}:${cluster.centerLat}:${cluster.centerLng}`} cluster={cluster} en={en} lang={lang} />
          ))}
        </ul>
      )}
      <p data-four-axis-note className="mt-2 border-t border-cv-termLine/60 pt-1.5 text-micro leading-snug text-cv-termMuted">
        {en
          ? "Official travel feeds · remembered convergence alerts · distinct tier-1 outlets. Prediction-market velocity appears only when per-market price history is loaded. No extra calls, no probabilities."
          : "공식 여행경보 피드 · 기억된 수렴 경보 · 서로 다른 1등급 매체만 셉니다. 예측시장 속도 축은 시장별 확률 이력이 있을 때만 켜집니다. 새 호출·확률 계산 없음."}
      </p>
    </div>
  );
}

export default FourAxisConvergenceCard;
