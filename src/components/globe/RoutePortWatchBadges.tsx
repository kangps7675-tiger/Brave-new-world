"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  PORTWATCH_CHOKE_LABEL,
  chokesForRouteNodes,
  type ChokeTransitStress,
} from "@/lib/portWatch";

type Props = {
  lang: LabelLanguage;
  /** 항로가 지나는 무역로 노드 id (RouteOption.nodeIds) */
  nodeIds: readonly string[];
  transits: Record<string, ChokeTransitStress>;
  /** 응답에 든 가장 최근 관측일 (YYYY-MM-DD) */
  latestDate: string | null;
  /** 요청이 끝났는지. 끝나기 전에는 "불러오는 중"으로 둔다. */
  loaded?: boolean;
  className?: string;
};

function Badge({ pct }: { pct: number }) {
  if (pct > 1) return <span className="text-emerald-300">▲ {pct}%</span>;
  if (pct < -1) return <span className="text-rose-300">▼ {Math.abs(pct)}%</span>;
  return <span className="text-sky-100/60">■ {Math.abs(pct)}%</span>;
}

/**
 * 항로가 지나는 해협의 통과량 변화 배지 (IMF PortWatch).
 * 최근 7일 평균과 30일 평균을 비교한 값이고, 관측일을 항상 함께 적는다.
 */
export function RoutePortWatchBadges({ lang, nodeIds, transits, latestDate, loaded = true, className = "" }: Props) {
  const en = lang === "en";
  const chokes = chokesForRouteNodes(nodeIds);
  if (chokes.length === 0) return null;

  const date = latestDate ? latestDate.slice(5) : null;
  return (
    <div className={`flex flex-wrap items-center gap-1 text-micro ${className}`}>
      <span className="text-sky-200/70">{en ? "Transits" : "통과량"}</span>
      {chokes.map((id) => {
        const label = PORTWATCH_CHOKE_LABEL[id];
        const stress = transits[id];
        const name = en ? label?.en ?? id : label?.ko ?? id;
        if (!stress || stress.changePct === null) {
          return (
            <span key={id} className="rounded-sm bg-sky-950/60 px-1.5 py-0.5 text-sky-100/55">
              {name}{" "}
              {!loaded ? (en ? "loading" : "불러오는 중") : en ? "no data" : "자료 없음"}
            </span>
          );
        }
        const pct = Math.round(stress.changePct);
        return (
          <span
            key={id}
            className="rounded-sm bg-violet-500/15 px-1.5 py-0.5 text-violet-100"
            title={
              en
                ? `${name}: 7-day average ${Math.round(stress.recentAvg)} vs 30-day average ${Math.round(stress.baselineAvg)} vessels/day, observed ${stress.latestDate ?? "unknown"}`
                : `${name}: 최근 7일 하루 평균 ${Math.round(stress.recentAvg)}척, 30일 평균 ${Math.round(stress.baselineAvg)}척 (관측 ${stress.latestDate ?? "미상"})`
            }
          >
            {name} <Badge pct={pct} />
          </span>
        );
      })}
      {date ? (
        <span className="text-sky-100/45">{en ? `as of ${date}` : `${date} 기준`}</span>
      ) : null}
    </div>
  );
}
