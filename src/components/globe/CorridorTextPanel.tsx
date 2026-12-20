"use client";

import { useMemo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { buildCorridorTextDirectory } from "@/lib/corridorTextDirectory";

type Props = {
  lang: LabelLanguage;
  /** 폰 도크 — 바깥 여백을 조금 줄인다 */
  compact?: boolean;
  /** 우측 도크 안 — 별도 테두리 없이 내용만 그린다 */
  flush?: boolean;
};

function Section({
  id,
  title,
  count,
  open = false,
  children,
}: {
  id: string;
  title: string;
  count: number;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details
      className="border-t border-amber-600/20 first:border-t-0"
      data-corridor-section={id}
      open={open}
    >
      <summary className="flex cursor-pointer select-none items-center justify-between gap-2 px-2 py-1.5 text-micro font-semibold text-amber-100">
        <span>{title}</span>
        <span className="font-mono text-amber-200/65">{count.toLocaleString()}</span>
      </summary>
      <div className="space-y-2 px-2 pb-2">{children}</div>
    </details>
  );
}

/**
 * 지구본 위 점선 회랑을 걷어 낸 뒤 남은 회랑 정보의 텍스트 목록.
 * INSTC·미들 코리도 같은 전략 회랑, CRINK 축 관계망, BRI 무역 연결, DFC 개발금융망을
 * 지도 선 없이 이름·구간·상태·설명으로만 보여 준다.
 */
export function CorridorTextPanel({ lang, compact = false, flush = false }: Props) {
  const en = lang === "en";
  const directory = useMemo(() => buildCorridorTextDirectory(en ? "en" : "ko"), [en]);

  return (
    <div
      data-corridor-text-panel
      className={`intel-scroll-y flex flex-col text-amber-50 ${compact ? "gap-1.5" : "gap-2"} ${
        flush ? "" : "rounded-xl border border-amber-500/20 bg-[#0d0a06]/80 p-2"
      }`}
    >
      <p className="px-2 pt-1 text-micro leading-snug text-amber-100/70">
        {en
          ? "Corridor lines were removed from the globe. Corridor information is shown only in this text list."
          : "지구본 위 점선 회랑은 걷어 냈습니다. 회랑 정보는 이 텍스트 목록으로만 봅니다."}
      </p>

      <Section
        id="strategic"
        title={en ? "Strategic corridors" : "전략 회랑"}
        count={directory.strategic.length}
        open
      >
        {directory.strategicByCategory.map((group) => (
          <div key={group.category} className="space-y-1.5">
            <p className="text-micro font-semibold uppercase tracking-[0.08em] text-amber-200/60">
              {group.label} · {group.entries.length}
            </p>
            {group.entries.map((entry) => (
              <article
                key={entry.id}
                data-corridor-card={entry.id}
                className="rounded-sm border border-amber-600/20 bg-amber-500/[0.04] px-2 py-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-meta font-semibold leading-snug text-amber-50">{entry.name}</h3>
                  <span className="shrink-0 rounded-sm border border-amber-500/30 px-1 py-0.5 font-mono text-micro text-amber-200/80">
                    {entry.statusLabel}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-micro text-amber-200/60">
                  {[entry.modeLabel, entry.categoryLabel, entry.indicatorLabel]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="mt-1 text-micro leading-snug text-amber-50/85">
                  <span className="text-amber-200/55">{en ? "Route " : "구간 "}</span>
                  {entry.routeText}
                </p>
                {entry.note ? (
                  <p className="mt-1 text-micro leading-snug text-amber-100/65">{entry.note}</p>
                ) : null}
                {entry.sources.length > 0 ? (
                  <p className="mt-1 break-words text-micro leading-snug text-amber-200/40">
                    {en ? "Source " : "출처 "}
                    {entry.sources.join(" · ")}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        ))}
      </Section>

      <Section
        id="axis"
        title={en ? "CRINK axis links" : "CRINK 축 관계망"}
        count={directory.axisLinks.length}
      >
        <ul className="space-y-1">
          {directory.axisLinks.map((entry) => (
            <li
              key={entry.id}
              data-axis-card={entry.id}
              className="rounded-sm border border-amber-600/20 bg-amber-500/[0.03] px-2 py-1"
            >
              <p className="text-meta leading-snug text-amber-50">{entry.label}</p>
              <p className="font-mono text-micro text-amber-200/60">
                {entry.pairLabel} · {entry.relationLabel}
                {entry.hubsLabel ? ` · ${entry.hubsLabel}` : ""}
              </p>
              <p className="text-micro leading-snug text-amber-100/60">{entry.blurb}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section
        id="bri"
        title={en ? "Belt & Road trade links (BRI)" : "일대일로 무역 연결 (BRI)"}
        count={directory.bri.countries.length + directory.bri.cities.length}
      >
        <p className="text-micro leading-snug text-amber-100/55">
          {en
            ? "World Bank BRI trade-cost estimates: ship-time reduction to each destination."
            : "세계은행 BRI 무역비용 추정치입니다. 목적지별 운송시간 절감률을 보여 줍니다."}
        </p>
        <p className="text-micro font-semibold text-amber-200/60">
          {en ? "Countries" : "국가"} · {directory.bri.countries.length}
        </p>
        <ul className="space-y-0.5">
          {directory.bri.countries.map((row) => (
            <li key={row.id} className="flex items-baseline justify-between gap-2 text-micro">
              <span className="text-amber-50/90">{row.name}</span>
              <span className="shrink-0 font-mono text-amber-200/70">
                −{row.impactPct.toFixed(1)}%
              </span>
            </li>
          ))}
        </ul>
        <p className="pt-1 text-micro font-semibold text-amber-200/60">
          {en ? "City pairs" : "도시 구간"} · {directory.bri.cities.length}
        </p>
        <ul className="space-y-0.5">
          {directory.bri.cities.map((row) => (
            <li key={row.id} className="flex items-baseline justify-between gap-2 text-micro">
              <span className="text-amber-50/90">{row.name}</span>
              <span className="shrink-0 font-mono text-amber-200/70">
                −{row.impactPct.toFixed(1)}%
              </span>
            </li>
          ))}
        </ul>
        <p className="break-words text-micro leading-snug text-amber-200/40">
          {directory.bri.source} · {directory.bri.attribution}
        </p>
      </Section>

      <Section
        id="dfc"
        title={en ? "U.S. DFC development finance" : "미국 DFC 개발금융망"}
        count={directory.dfc.links.length}
      >
        <p className="text-micro leading-snug text-amber-100/55">
          {en
            ? `Active DFC projects by country: ${directory.dfc.summary.mappedCountries} countries, ${directory.dfc.summary.mappedProjects} projects.`
            : `국가별 DFC 활성 프로젝트입니다. ${directory.dfc.summary.mappedCountries}개국 ${directory.dfc.summary.mappedProjects}개 사업.`}
        </p>
        <ul className="space-y-1">
          {directory.dfc.links.map((row) => (
            <li
              key={row.id}
              data-dfc-row={row.id}
              className="rounded-sm border border-amber-600/15 bg-amber-500/[0.03] px-2 py-1 text-micro"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-amber-50/90">{row.country}</span>
                <span className="shrink-0 font-mono text-amber-200/70">
                  {en ? `${row.projectCount} projects` : `${row.projectCount}개`} ·{" "}
                  {row.committedLabel}
                </span>
              </div>
              <p className="leading-snug text-amber-100/55">
                {row.topSector} · {row.topProject}
              </p>
            </li>
          ))}
        </ul>
        <p className="break-words text-micro leading-snug text-amber-200/40">
          {directory.dfc.source} · {directory.dfc.attribution}
        </p>
      </Section>
    </div>
  );
}
