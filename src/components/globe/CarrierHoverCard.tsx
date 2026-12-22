"use client";

type CarrierHoverRow = { label: string; value: string };

export type CarrierHoverCardProps = {
  title: string;
  badge?: string;
  rows: CarrierHoverRow[];
  meta?: string;
  hint?: string;
  body?: string;
  /** 근거 출처 URL — 링크 텍스트로 그대로 보여 준다 */
  sourceUrl?: string;
  /** 출처 라벨 (출처 / Source) */
  sourceLabel?: string;
  /** 국가 테두리 색 — FOREIGN_CARRIER_PALETTES.stroke */
  accent?: string;
  /** [심층 OSINT 보고서 ↗] CTA — 있으면 카드 아래에 버튼을 붙인다 */
  onOpenDossier?: () => void;
  ctaLabel?: string;
  /** 출처 등급 배지 — 1차 공식 / 검증 매체 / 위성 OSINT / 미검증 */
  evidenceBadge?: string;
  /** 30일 초과 노후 경고 — "n일 전 확인 · 최신 변동 가능" */
  staleNote?: string;
};

/**
 * 주요국 항모·러시아 키로프급 기함 호버 카드.
 *
 * 기본 CursorHoverCard 는 제목·한 줄·의미 상자만 있어서, 함번·함급·소속·상태·
 * 확인 해역·기준 시각·근거 출처를 라벨 붙은 행으로 따로 그린다.
 * 좌표가 모항 기준임을 숨기지 않도록 `hint`(기준 배지)와 `sourceUrl`을 항상 함께 보여 준다.
 */
export function CarrierHoverCard({
  title,
  badge,
  rows,
  meta,
  hint,
  body,
  sourceUrl,
  sourceLabel = "출처",
  accent = "#64748b",
  onOpenDossier,
  ctaLabel,
  evidenceBadge,
  staleNote,
}: CarrierHoverCardProps) {
  return (
    <div
      className={`${onOpenDossier ? "pointer-events-auto relative" : "pointer-events-none absolute"} z-[200] w-[min(88vw,344px)] rounded-[3px] border bg-cv-bg px-3 py-2 text-xs shadow-xl`}
      style={{ borderColor: `${accent}99` }}
    >
      {badge ? (
        <span
          className="inline-flex rounded-[2px] border px-2 py-0.5 font-mono text-micro font-medium uppercase tracking-wider text-cv-text"
          style={{ borderColor: `${accent}aa`, backgroundColor: `${accent}22` }}
        >
          {badge}
        </span>
      ) : null}
      <p className="mt-1 font-medium text-cv-text">{title}</p>
      {evidenceBadge || staleNote ? (
        <div
          className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5"
          data-carrier-evidence
        >
          {evidenceBadge ? (
            <span
              data-carrier-evidence-tier
              className="inline-flex rounded-[2px] border border-cv-line px-1.5 py-0.5 font-mono text-micro font-semibold leading-none text-cv-text2"
            >
              {evidenceBadge}
            </span>
          ) : null}
          {staleNote ? (
            <span data-carrier-evidence-stale className="text-micro leading-none text-cv-warn">
              {staleNote}
            </span>
          ) : null}
        </div>
      ) : null}
      <dl className="mt-1.5 space-y-0.5">
        {rows.map((row) => (
          <div key={row.label} className="flex gap-2">
            <dt className="w-14 shrink-0 text-micro text-cv-text3">{row.label}</dt>
            <dd className="min-w-0 flex-1 break-words text-meta leading-4 text-cv-text2">{row.value}</dd>
          </div>
        ))}
      </dl>
      {body ? <p className="mt-1.5 text-micro leading-4 text-cv-text3">{body}</p> : null}
      {meta ? <p className="mt-0.5 text-micro leading-4 text-cv-text3">{meta}</p> : null}
      {hint ? <p className="mt-0.5 text-micro text-cv-text3">{hint}</p> : null}
      {sourceUrl ? (
        <p className="mt-1 break-all text-micro leading-4 text-cv-text3">
          {sourceLabel}: <span className="text-cv-text2">{sourceUrl}</span>
        </p>
      ) : null}
      {onOpenDossier ? (
        <button
          type="button"
          onClick={onOpenDossier}
          data-carrier-osint-cta="hover-card"
          className="pointer-events-auto mt-1.5 flex w-full items-center justify-between gap-2 rounded-[2px] border px-2 py-1.5 text-left font-mono text-micro font-bold uppercase leading-tight tracking-[0.05em] text-cv-text transition"
          style={{ borderColor: `${accent}cc`, background: `${accent}26` }}
        >
          <span>{ctaLabel ?? "심층 OSINT 보고서 ↗"}</span>
          <span aria-hidden>→</span>
        </button>
      ) : null}
    </div>
  );
}
