"use client";

/**
 * 속보를 아직 못 받았을 때 세우는 빈 카드 골격.
 *
 * 예전에는 이 자리에 「아직 소식이 없습니다」 한 줄만 있어서, 처음 들어온 사람은
 * 글이 없는 서비스인지 멈췄다 서비스인지 알 수 없었다. 지금은 카드 자리를 빈 상자로 채워 두고,
 * 위에 지금 무엇을 하는지 한 줄만 적는다. 실제 글자는 오면 채운다.
 *
 * 화면 읽기 프로그램에는 위 한 줄만 읽히고, 상자는 `aria-hidden`으로 숨긴다.
 */

const MUTED = "#5B4F3D";
const FAINT = "#665E50";

type Tone = "parchment" | "navy" | "terminal";

const TONE: Record<Tone, { card: string; rule: string; bar: string; text: string; faint: string; head: string }> = {
  parchment: { card: "#F7F2E7", rule: "#DDD4C3", bar: "#E7DDC8", text: MUTED, faint: FAINT, head: "#141310" },
  navy: {
    card: "rgba(148, 197, 255, 0.06)",
    rule: "rgba(125, 211, 252, 0.18)",
    bar: "rgba(186, 230, 253, 0.16)",
    text: "rgba(224, 242, 254, 0.72)",
    faint: "rgba(186, 230, 253, 0.55)",
    head: "rgba(224, 242, 254, 0.72)",
  },
  /** 블룸버그 터미널 흑요석 바탕 — 호박색 머리, 슬레이트 골격 */
  terminal: { card: "#0d1117", rule: "#1e2633", bar: "#1b2431", text: "#8b949e", faint: "#8b949e", head: "#fbbf24" },
};

export type NewsFeedSkeletonProps = {
  en: boolean;
  /** 빈 카드 몇 장을 그릴지 */
  rows?: number;
  /** 양피지 데스크(parchment) / 남색 인텔 시트(navy) / 터미널 수신함(terminal) */
  tone?: Tone;
  /** 아래에 붙는 안내 줄. 「모으는 중」일 때만 쓴다 */
  showHint?: boolean;
};

export function NewsFeedSkeleton({
  en,
  rows = 4,
  tone = "parchment",
  showHint = true,
}: NewsFeedSkeletonProps) {
  const c = TONE[tone];
  return (
    <div role="status" aria-live="polite" data-news-feed-skeleton>
      <p
        className="flex items-center gap-1.5 px-3 pt-2 font-mono text-micro font-semibold uppercase tracking-[0.08em]"
        style={{ color: c.head }}
      >
        <span
          aria-hidden
          className="inline-block h-1.5 w-1.5 animate-pulse rounded-full motion-reduce:animate-none"
          style={{ background: c.faint }}
        />
        <span>{en ? "Collecting the latest flashes…" : "속보를 모으는 중…"}</span>
      </p>

      <ul className="mt-2 space-y-2 px-3 pb-2" aria-hidden>
        {Array.from({ length: Math.max(1, rows) }).map((_, index) => (
          <li
            key={index}
            className="rounded-[2px] border px-3 py-2.5"
            style={{ borderColor: c.rule, background: c.card }}
          >
            <span className="flex items-center gap-1.5">
              <span className="h-3 w-12 rounded-[1px]" style={{ background: c.bar }} />
              <span className="h-3 w-16 rounded-[1px]" style={{ background: c.bar }} />
              <span className="ml-auto h-3 w-8 rounded-[1px]" style={{ background: c.bar }} />
            </span>
            <span className="mt-2 block h-3.5 w-[94%] rounded-[1px]" style={{ background: c.bar }} />
            <span className="mt-1.5 block h-3 w-[72%] rounded-[1px]" style={{ background: c.bar }} />
            <span className="mt-1.5 block h-3 w-[48%] rounded-[1px]" style={{ background: c.bar }} />
          </li>
        ))}
      </ul>

      {showHint ? (
        <p className="px-3 pb-3 text-micro leading-relaxed" style={{ color: c.faint }}>
          {en
            ? "Cards fill in as soon as the first batch arrives. Your filters stay as they are."
            : "첫 묶음이 도착하면 카드가 바로 채워집니다. 고른 필터는 그대로 둡니다."}
        </p>
      ) : null}
    </div>
  );
}

export default NewsFeedSkeleton;
