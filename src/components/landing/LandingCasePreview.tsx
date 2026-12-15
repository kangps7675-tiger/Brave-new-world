"use client";

import { landingCopy } from "@/components/landing/landingCopy";
import { CLAIM_CHIP } from "@/components/landing/landingCopy";
import { Icon } from "@/components/landing/LandingIcons";
import { useLandingLanguage } from "@/lib/landingLanguage";

/**
 * 사건 파일 카드 두 벌 — 히어로 오른쪽의 작은 한 장과, 「사건 파일」 절의 큰 표.
 *
 * 둘 다 짜임을 보여 주는 **예시**다. 실제 사건 판정은 `/api/news-stream`과 사건 파일
 * (`/case/<id>`)이 하고, 여기서는 그 모양만 그린다. 예시라는 사실은 카드마다 글로 적는다.
 */

/** 네 귀퉁이에 초록 조준선을 세우는 테두리 — 시안의 `border-cv-neon/45` 네 조각 */
function Reticle() {
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      <span className="absolute -left-px -top-px h-2 w-2 border-l border-t border-cv-neon/45" />
      <span className="absolute -right-px -top-px h-2 w-2 border-r border-t border-cv-neon/45" />
      <span className="absolute -bottom-px -left-px h-2 w-2 border-b border-l border-cv-neon/45" />
      <span className="absolute -bottom-px -right-px h-2 w-2 border-b border-r border-cv-neon/45" />
    </div>
  );
}

const AXIS_DOT = {
  hit: "bg-cv-ok",
  none: "bg-cv-text/25",
} as const;

export function LandingCasePreview() {
  const lang = useLandingLanguage();
  const copy = landingCopy(lang);
  const card = copy.caseCard;
  const mono = "font-mono";

  return (
    <aside aria-label={card.aria} className="relative">
      {/* 한 겹 뒤로 비껴 선 테두리 — 종이를 살짝 어긋나게 겹친 느낌 */}
      <div className="absolute -inset-x-3 -top-3 hidden h-full border border-cv-hairline/40 sm:block" aria-hidden="true" />
      <div className="relative border border-cv-hairline bg-[#0B0D0F]/90 shadow-[0_24px_80px_-24px_rgba(0,0,0,0.9)] backdrop-blur">
        <Reticle />
        <div className="flex items-center justify-between border-b border-cv-hairline/70 px-4 py-2.5">
          <span className={`${mono} text-micro uppercase tracking-[0.2em] text-cv-text/45`}>{card.file}</span>
          <span className={`${mono} text-micro uppercase tracking-[0.16em] text-cv-warn`}>{card.verdict}</span>
        </div>
        <div className="px-4 pb-4 pt-3.5">
          <p className={`${mono} text-micro uppercase tracking-[0.18em] text-cv-text/30`}>{card.kind}</p>
          <h3 className="mt-1.5 max-w-[280px] text-body font-medium leading-snug text-cv-text">
            {card.headline}
          </h3>

          <div className="mt-3.5 border-y border-cv-hairline/60 py-2.5">
            <div className={`flex items-center justify-between ${mono} text-micro uppercase tracking-[0.14em]`}>
              <span className="text-cv-text/35">{card.step}</span>
              <span className="text-cv-warn">{card.axesCount}</span>
            </div>
            <div className="mt-2 flex gap-1" aria-hidden="true">
              {[0, 1, 2, 3, 4].map((i) => (
                <span key={i} className={`h-1 flex-1 ${i < 3 ? "bg-cv-warn/70" : "bg-cv-hairline"}`} />
              ))}
            </div>
          </div>

          <div className="mt-2.5 divide-y divide-cv-hairline/40">
            {card.evidence.map((row) => (
              <div key={row.label} className="flex items-center gap-2 py-[6px]">
                <span
                  className={`h-1 w-1 shrink-0 rounded-full ${row.state === "hit" ? AXIS_DOT.hit : AXIS_DOT.none}`}
                />
                <span className={`${mono} text-micro uppercase tracking-[0.1em] text-cv-text/45`}>
                  {row.label}
                </span>
                <span
                  className={`ml-auto ${mono} text-micro tracking-[0.04em] ${
                    row.state === "hit" ? "text-cv-ok" : "text-cv-text/35"
                  }`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-2 border border-cv-hairline/60 bg-white/[0.015]">
            <div
              className={`border-b border-cv-hairline/50 px-2.5 py-1.5 ${mono} text-micro uppercase tracking-[0.16em] text-cv-text/25`}
            >
              {card.tableTitle}
            </div>
            {card.rows.map((row) => (
              <div
                key={row.claim}
                className="flex items-center gap-2 border-b border-cv-hairline/30 px-2.5 py-1.5 last:border-b-0"
              >
                <span className="truncate text-caption text-cv-text/65">{row.claim}</span>
                <span className={`ml-auto shrink-0 ${mono} text-micro text-cv-text/25`}>{row.source}</span>
                <span
                  className={`w-[112px] shrink-0 whitespace-nowrap text-right ${mono} text-micro uppercase tracking-[0.08em] ${CLAIM_CHIP[row.tone]}`}
                >
                  {row.grade}
                </span>
              </div>
            ))}
          </div>

          <p className={`mt-2.5 ${mono} text-micro uppercase leading-relaxed tracking-[0.12em] text-cv-text/20`}>
            {card.foot}
          </p>
        </div>
      </div>
    </aside>
  );
}

/** 「사건 파일」 절의 큰 표 — 주장 하나에 보도·물리 근거·판정을 한 줄로 놓는다 */
export function LandingClaimTable() {
  const lang = useLandingLanguage();
  const copy = landingCopy(lang);
  const table = copy.caseSection.table;
  const mono = "font-mono";

  return (
    <div className="border border-cv-hairline bg-[#0B0D0F]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cv-hairline/70 px-4 py-2.5">
        <span className={`${mono} text-micro uppercase tracking-[0.18em] text-cv-text/45`}>{table.title}</span>
        <span className={`flex items-center gap-1 ${mono} text-micro tracking-[0.12em] text-cv-text/25`}>
          <Icon name="link" className="h-2.5 w-2.5" width={2} />
          {table.share}
        </span>
      </div>
      <div
        className={`grid grid-cols-[minmax(0,1fr)_56px_56px_108px] gap-x-3 border-b border-cv-hairline/50 px-4 py-1.5 ${mono} text-micro uppercase tracking-[0.14em] text-cv-text/25`}
      >
        <span>{table.head[0]}</span>
        <span className="text-right">{table.head[1]}</span>
        <span className="text-right">{table.head[2]}</span>
        <span className="text-right">{table.head[3]}</span>
      </div>
      <div className="divide-y divide-cv-hairline/40">
        {table.rows.map((row) => (
          <div
            key={row.claim}
            className="grid grid-cols-[minmax(0,1fr)_56px_56px_108px] items-center gap-x-3 px-4 py-2.5 transition-colors hover:bg-white/[0.02] motion-reduce:transition-none"
          >
            <span className="truncate text-caption text-cv-text/70">{row.claim}</span>
            <span className={`whitespace-nowrap text-right ${mono} text-micro text-cv-text/35`}>{row.press}</span>
            <span className="truncate text-right font-mono text-micro text-cv-text/35">{row.physical}</span>
            <span
              className={`whitespace-nowrap text-right ${mono} text-micro uppercase tracking-[0.08em] ${CLAIM_CHIP[row.tone]}`}
            >
              {row.grade}
            </span>
          </div>
        ))}
      </div>
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-t border-cv-hairline/60 px-4 py-2.5 ${mono} text-micro uppercase tracking-[0.12em]`}
      >
        <span className="text-cv-text/25">{table.footLeft}</span>
        <span className="text-cv-warn">{table.footRight}</span>
      </div>
      <p className={`px-4 py-2 ${mono} text-micro uppercase tracking-[0.12em] text-cv-text/20`}>
        {table.footNote}
      </p>
    </div>
  );
}
