"use client";

import type { EvidenceBreakdown as EvidenceBreakdownModel, EvidenceStatus } from "@/lib/crossCheck/evidenceBreakdown";
import { safeHttpUrl } from "@/lib/safeHttpUrl";

/**
 * 양피지 「교차근거 뜯어보기」 — 출처 한 줄씩 나란히 놓는다.
 *
 * 받아 둔 판정 번들(`flashVerdictFor`)의 기사 목록과 판정을 규칙(`buildEvidenceBreakdown`)으로
 * 풀어 놓은 것만 그린다. 새 번역·AI 호출 없음.
 *  - 각 줄: 상태 배지 · 매체 · 발행 시각 · 원문 제목 · 왜 그 상태인지 · 원문 링크
 *  - 위 요약: 판정 규칙과 지금 숫자(독립 출처 / 통신사 전재 / 중복 제목 / 미확인·단독 / 차이·충돌)
 */

const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const WELL = "#E4DACA";

const STATUS_INK: Record<EvidenceStatus, { fg: string; bg: string; border: string }> = {
  match: { fg: "#1F6B52", bg: "rgba(31,107,82,0.12)", border: "#A9C2B4" },
  conflict: { fg: "#B42318", bg: "rgba(180,35,24,0.12)", border: "#C08A80" },
  unconfirmed: { fg: "#7A5B13", bg: "rgba(148,98,11,0.12)", border: "#D9C79A" },
};

function utcStamp(at: number | null): string {
  if (at == null || !Number.isFinite(at)) return "";
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

export type EvidenceBreakdownProps = {
  en: boolean;
  breakdown: EvidenceBreakdownModel;
  className?: string;
};

export function EvidenceBreakdown({ en, breakdown, className = "" }: EvidenceBreakdownProps) {
  const { rows, counts } = breakdown;
  const c = counts;

  return (
    <section
      data-evidence-breakdown={rows.length}
      data-evidence-verdict={breakdown.verdict}
      aria-label={en ? "Cross-check breakdown by source" : "교차근거 뜯어보기"}
      className={`mt-3 ${className}`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {en ? "Cross-check breakdown · source by source" : "교차근거 뜯어보기 — 출처별 대조"}
        </h3>
        <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
          {en
            ? `${c.sources} source(s) · ${c.independentOrigins} independent`
            : `출처 ${c.sources}곳 · 독립 ${c.independentOrigins}곳`}
        </span>
      </div>

      <div className="mt-2 rounded-[2px] px-2.5 py-2" style={{ background: WELL }}>
        <p className="text-micro leading-relaxed" style={{ color: BODY }} data-evidence-verdict-rule>
          <span className="font-semibold" style={{ color: INK }}>
            {en ? "Why this verdict · " : "왜 이 판정인가 · "}
          </span>
          {breakdown.verdictLabel}: {breakdown.verdictRule}
          {en ? " → now " : " → 지금 "}
          {c.independentOrigins}
          {en ? ` independent → ${breakdown.verdictLabel}` : `곳 독립 → ${breakdown.verdictLabel}`}
        </p>
        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-micro" data-evidence-counts>
          <span style={{ color: MUTED }}>
            {en ? "Independent " : "독립 출처 "}
            <span className="tabular-nums font-semibold" style={{ color: INK }}>{c.independentOrigins}</span>
          </span>
          <span style={{ color: MUTED }}>
            {en ? "Syndicated/dup " : "통신사 전재·중복 "}
            <span className="tabular-nums font-semibold" style={{ color: INK }}>{c.syndicatedCopies}</span>
          </span>
          <span style={{ color: MUTED }}>
            {en ? "Matches " : "일치 "}
            <span className="tabular-nums font-semibold" style={{ color: INK }}>{c.matches}</span>
          </span>
          <span style={{ color: MUTED }}>
            {en ? "Differs " : "차이·충돌 "}
            <span className="tabular-nums font-semibold" style={{ color: c.conflicts > 0 ? "#B42318" : INK }}>{c.conflicts}</span>
          </span>
          <span style={{ color: MUTED }}>
            {en ? "Unconfirmed/solo " : "미확인·단독 "}
            <span className="tabular-nums font-semibold" style={{ color: INK }}>{c.unconfirmed}</span>
          </span>
        </p>
      </div>

      {rows.length === 0 ? (
        <p className="mt-2 border-b py-2 text-meta leading-snug" style={{ borderColor: RULE, color: MUTED }} data-evidence-breakdown-empty>
          {en
            ? "No other source to compare yet — unconfirmed. We do not attach an unrelated source."
            : "대조할 다른 출처가 아직 없습니다 — 미확인. 다른 기사를 억지로 붙이지 않습니다."}
        </p>
      ) : (
        <ul className="mt-1" data-evidence-rows>
          {rows.map((row) => {
            const tone = STATUS_INK[row.status];
            const href = safeHttpUrl(row.url);
            const stamp = utcStamp(row.at);
            return (
              <li
                key={row.id}
                data-evidence-row={row.kind}
                data-evidence-status={row.status}
                className="border-b py-2"
                style={{ borderColor: RULE_ROW }}
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span
                    data-evidence-status-badge
                    className="inline-flex shrink-0 items-center rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-bold leading-none"
                    style={{ borderColor: tone.border, color: tone.fg, background: tone.bg }}
                  >
                    {row.statusLabel}
                  </span>
                  <span className="font-mono text-micro font-semibold" style={{ color: INK }}>
                    {row.publisher}
                  </span>
                  <span className="font-mono text-micro" style={{ color: FAINT }}>
                    {row.tierLabel}
                  </span>
                  <span className="font-mono text-micro" style={{ color: FAINT }}>
                    · {row.kindLabel}
                  </span>
                  {stamp ? (
                    <span className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                      · {stamp}
                    </span>
                  ) : (
                    <span className="font-mono text-micro" style={{ color: FAINT }}>
                      · {en ? "time unknown" : "시각 없음"}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-meta font-semibold leading-snug" style={{ color: INK }} data-evidence-claim>
                  {row.claim}
                </p>
                <p className="mt-0.5 text-micro leading-relaxed" style={{ color: BODY }} data-evidence-note>
                  {row.note}
                </p>
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-evidence-link
                    className="mt-0.5 inline-block text-micro font-semibold underline decoration-1 underline-offset-2"
                    style={{ color: INK }}
                  >
                    {en ? "Open source ↗" : "원문 열기 ↗"}
                  </a>
                ) : (
                  <span className="mt-0.5 inline-block font-mono text-micro" style={{ color: FAINT }}>
                    {en ? "no link" : "원문 주소 없음"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-1.5 text-micro leading-relaxed" style={{ color: FAINT }} data-evidence-footnote>
        {breakdown.footnote}
      </p>
    </section>
  );
}

export default EvidenceBreakdown;
