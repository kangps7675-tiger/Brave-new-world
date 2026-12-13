"use client";

type MilitaryZoneRow = { label: string; value: string };

type MilitaryZoneHoverCardProps = {
  title: string;
  badge?: string;
  rows: MilitaryZoneRow[];
  meta?: string;
  hint?: string;
};

/**
 * 군사훈련·실사격 통제구역 호버 카드.
 *
 * 기본 CursorHoverCard 는 본문을 "의미 · What this is" 상자에 넣는다.
 * 이 카드에 필요한 건 해석이 아니라 국가·경보 번호·내용·발효 네 줄이라
 * 라벨이 붙은 행으로 따로 그린다. 색은 구역 빗금과 같은 앰버 계열.
 */
export function MilitaryZoneHoverCard({
  title,
  badge,
  rows,
  meta,
  hint,
}: MilitaryZoneHoverCardProps) {
  return (
    <div className="pointer-events-none absolute z-[200] w-[min(88vw,332px)] rounded-xl border border-amber-300/30 bg-[#0a1830]/92 px-3 py-2 text-xs shadow-xl backdrop-blur-md">
      {badge ? (
        <span className="inline-flex rounded-full border border-amber-300/40 bg-amber-400/15 px-2 py-0.5 text-micro font-medium text-amber-100">
          {badge}
        </span>
      ) : null}
      <p className="mt-1 font-medium text-amber-50">{title}</p>
      <dl className="mt-1.5 space-y-0.5">
        {rows.map((row) => (
          <div key={row.label} className="flex gap-2">
            <dt className="w-7 shrink-0 text-micro text-sky-300/60">{row.label}</dt>
            <dd className="min-w-0 flex-1 text-meta leading-4 text-sky-100/85">{row.value}</dd>
          </div>
        ))}
      </dl>
      {meta ? <p className="mt-1 text-micro leading-4 text-sky-200/55">{meta}</p> : null}
      {hint ? <p className="mt-0.5 text-micro text-sky-200/45">{hint}</p> : null}
    </div>
  );
}
