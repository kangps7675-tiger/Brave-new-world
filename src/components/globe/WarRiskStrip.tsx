"use client";

import { useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatUtcFull, parseTime } from "@/lib/provenance";
import { DESK_HAIRLINE, DESK_NUM, DESK_PANEL, DeskPanelHeader } from "@/components/globe/desk/DeskPanel";
import {
  formatWarRiskRate as fmtRate,
  latestPerRegion as latestRegionQuotes,
  WAR_RISK_REGION_LABEL as REGION_LABEL,
  type WarRiskQuote as Quote,
} from "@/lib/warRiskQuotes";

/**
 * 선박 사건 옆 한 칸 — "보도 기준" 전쟁위험 보험료, 해역별 최신 한 건.
 * 시세가 아니다: 기사에 실린 수치이고 실제 견적은 선박·선주·브로커마다 다르다.
 * 이 안내 문구는 빼지 않는다 (시세처럼 보이면 오보).
 */

const ARROW: Record<string, string> = { up: "▲", down: "▼", flat: "■" };
const ARROW_CLASS: Record<string, string> = {
  up: "text-rose-300",
  down: "text-emerald-300",
  flat: "text-slate-300",
};

const latestPerRegion = latestRegionQuotes;

export function WarRiskStrip({
  lang,
  compact = false,
  flush = false,
}: {
  lang: LabelLanguage;
  compact?: boolean;
  /** 우측 도크 안 — 테두리·배경은 도크 것이므로 카드 틀을 벗긴다 */
  flush?: boolean;
}) {
  const en = lang === "en";
  const [quotes, setQuotes] = useState<Quote[] | null>(null);

  useEffect(() => {
    let alive = true;
    const pull = () =>
      fetch("/api/war-risk?days=120")
        .then((r) => (r.ok ? (r.json() as Promise<{ quotes?: Quote[] }>) : { quotes: [] as Quote[] }))
        .then((d) => {
          if (alive) setQuotes(Array.isArray(d.quotes) ? d.quotes : []);
        })
        .catch(() => alive && setQuotes((prev) => prev ?? []));
    void pull();
    const timer = window.setInterval(pull, 30 * 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  const rows = useMemo(() => latestPerRegion(quotes ?? []), [quotes]);

  return (
    <section
      aria-label={en ? "War-risk insurance as reported" : "보도 기준 전쟁위험 보험료"}
      className={`${
        flush ? "w-full" : `${DESK_PANEL} w-[min(20rem,84vw)] self-end`
      } ${compact ? "text-micro" : ""}`}
    >
      <DeskPanelHeader
        label={en ? "War-risk premium · reported" : "전쟁위험 보험료 · 보도 기준"}
        right={en ? "% hull" : "선가 대비"}
      />
      {quotes === null ? (
        <p className="px-2 py-1.5 text-micro text-amber-200/50">{en ? "Loading…" : "불러오는 중…"}</p>
      ) : rows.length === 0 ? (
        <p className="px-2 py-1.5 text-micro text-amber-200/55">
          {en
            ? "No premium figure reported in the last 120 days."
            : "최근 120일간 보험료 수치가 보도된 해역이 없습니다."}
        </p>
      ) : (
        <ul className={`divide-y divide-amber-600/15`}>
          {rows.slice(0, 4).map((q) => {
            const at = parseTime(q.publishedAt);
            return (
              <li key={q.id} className="grid grid-cols-[4.2rem_1fr_auto] items-baseline gap-x-2 px-2 py-1">
                <span className="truncate text-micro text-amber-200/70">
                  {en ? REGION_LABEL[q.region]!.en : REGION_LABEL[q.region]!.ko}
                </span>
                <span className={`${DESK_NUM} text-meta font-semibold text-amber-50`}>
                  {q.ratePrevPct !== null ? (
                    <span className="font-normal text-amber-200/45">{q.ratePrevPct}% → </span>
                  ) : null}
                  {fmtRate(q)}
                  {q.direction ? (
                    <span className={`ml-1 text-micro ${ARROW_CLASS[q.direction] ?? ""}`}>{ARROW[q.direction]}</span>
                  ) : null}
                  {q.confidence === "medium" ? (
                    <span className="ml-1.5 rounded-sm border border-amber-200/25 px-1 font-sans text-micro font-normal text-amber-200/55">
                      {en ? "unclear" : "근거 불확실"}
                    </span>
                  ) : null}
                </span>
                <a
                  href={q.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${DESK_NUM} max-w-[7.5rem] truncate text-micro text-amber-200/55 underline-offset-2 hover:text-amber-50 hover:underline`}
                  title={`${q.outlet ?? "news"} — ${q.headline}`}
                >
                  {q.outlet ?? "news"} {at != null ? formatUtcFull(at, lang).slice(5, 10) : "—"}
                </a>
              </li>
            );
          })}
        </ul>
      )}
      <p className={`border-t ${DESK_HAIRLINE} px-2 py-1 text-micro leading-snug text-amber-200/45`}>
        {en
          ? "Figures quoted in news reports, not a live market price. Actual quotes vary by vessel, owner, flag and broker."
          : "시세가 아니라 기사에 실린 수치입니다. 실제 견적은 선박·선주·국적·브로커마다 다릅니다."}
      </p>
    </section>
  );
}
