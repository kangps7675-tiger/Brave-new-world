"use client";

type MilitaryZoneRow = { label: string; value: string };

export type MilitaryZoneTone = "amber" | "maritime" | "land" | "joint" | "tactical";

type MilitaryZoneHoverCardProps = {
  title: string;
  badge?: string;
  rows: MilitaryZoneRow[];
  meta?: string;
  hint?: string;
  /** amber = 항행경보 통제구역, maritime/land/joint = 군사훈련 구역(구분색) */
  tone?: MilitaryZoneTone;
};

const TONE_CLASS: Record<MilitaryZoneTone, { card: string; badge: string }> = {
  amber: {
    card: "border-cv-warn/50",
    badge: "border-cv-warn/50 bg-cv-warn/15 text-cv-warn",
  },
  maritime: {
    card: "border-cyan-400/60",
    badge: "border-cyan-400/60 bg-cyan-400/15 text-cyan-300",
  },
  land: {
    card: "border-amber-400/70",
    badge: "border-amber-400/70 bg-amber-400/15 text-amber-300",
  },
  joint: {
    card: "border-violet-400/60",
    badge: "border-violet-400/60 bg-violet-400/15 text-violet-300",
  },
  /** 미사일·발사체 낙하 위험구역 — 택티컬 적색 */
  tactical: {
    card: "border-red-400/60",
    badge: "border-red-400/60 bg-red-400/15 text-red-300",
  },
};

/**
 * 군사훈련·실사격 통제구역과 군사훈련 구역의 호버 카드.
 *
 * 기본 CursorHoverCard 는 본문을 "의미 · What this is" 상자에 넣는다.
 * 이 카드에 필요한 건 국가·경보 번호·내용·발효(또는 훈련 구분·국가·기간·출처)라
 * 라벨이 붙은 행으로 따로 그린다. 색은 구역 빗금과 같은 계열이다.
 */
export function MilitaryZoneHoverCard({
  title,
  badge,
  rows,
  meta,
  hint,
  tone = "amber",
}: MilitaryZoneHoverCardProps) {
  const palette = TONE_CLASS[tone] ?? TONE_CLASS.amber;
  return (
    <div
      className={`pointer-events-none absolute z-[200] w-[min(88vw,332px)] rounded-[3px] border bg-cv-bg px-3 py-2 text-xs shadow-xl ${palette.card}`}
    >
      {badge ? (
        <span
          className={`inline-flex rounded-[2px] border px-2 py-0.5 font-mono text-micro font-medium uppercase tracking-wider ${palette.badge}`}
        >
          {badge}
        </span>
      ) : null}
      <p className="mt-1 font-medium text-cv-text">{title}</p>
      <dl className="mt-1.5 space-y-0.5">
        {rows.map((row) => (
          <div key={row.label} className="flex gap-2">
            <dt className="w-7 shrink-0 text-micro text-cv-text3">{row.label}</dt>
            <dd className="min-w-0 flex-1 text-meta leading-4 text-cv-text2">{row.value}</dd>
          </div>
        ))}
      </dl>
      {meta ? <p className="mt-1 text-micro leading-4 text-cv-text3">{meta}</p> : null}
      {hint ? <p className="mt-0.5 text-micro text-cv-text3">{hint}</p> : null}
    </div>
  );
}
