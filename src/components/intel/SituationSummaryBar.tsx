"use client";

import type { IntelWatch } from "@/components/intel/useIntelWatch";
import { SITUATION_BUCKETS, type SituationBucket } from "@/lib/intel/situationSummary";

const INK = "#141310";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";
const WARM = "#8A5A12";

/** 터미널 — 폰 앱 껍데기와 같은 IBM Carbon + 블룸버그 팔레트(2026-12-21) */
const TERMINAL_INK = "#f1f5f9";
const TERMINAL_MUTED = "#94a3b8";
const TERMINAL_RULE = "#334155";
const TERMINAL_WARM = "#f59e0b";

const BUCKET_LABEL: Record<SituationBucket, { ko: string; en: string }> = {
  diplomatic: { ko: "외교·수사", en: "Diplomatic" },
  local: { ko: "국지 교전", en: "Local clashes" },
  infrastructure: { ko: "인프라·항로", en: "Infrastructure" },
  nuclear: { ko: "핵·전략", en: "Nuclear" },
};

function hhmm(iso: string | number | null): string | null {
  if (iso === null) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/**
 * 상황 요약 바.
 *
 * 세계 긴장도처럼 숫자 하나로 줄이지 않는다. 사건이 확전 계단마다 몇 건인지,
 * 지난 확인 이후 새로 「확인」이 된 사건이 몇 건인지, 자료를 언제 받았는지를 나란히 놓고,
 * 그 옆에 전장별 징후 평가의 맨 윗줄을 붙인다. 누르면 정보 브리핑 판이 열린다.
 */
export function SituationSummaryBar({
  watch,
  en,
  updatedAt,
  expanded,
  onToggle,
  controlsId,
  className = "",
  stacked = false,
  tone = "paper",
}: {
  watch: IntelWatch;
  en: boolean;
  /** 사건 자료를 마지막으로 받은 시각 */
  updatedAt: string | number | null;
  expanded?: boolean;
  onToggle?: () => void;
  controlsId?: string;
  className?: string;
  /** 폰처럼 좁은 화면 — 한 줄에 밀어 넣지 않고 줄을 나눠 정돈한다(2026-12-20) */
  stacked?: boolean;
  /** paper — 종이 바탕(요약 데스크). terminal — 흑요석 터미널 바탕(폰 앱) */
  tone?: "paper" | "terminal";
}) {
  const { summary, theaters } = watch;
  const top = theaters[0] ?? null;
  const time = hhmm(updatedAt);
  const stackedInk = tone === "terminal" ? TERMINAL_INK : INK;
  const stackedMuted = tone === "terminal" ? TERMINAL_MUTED : MUTED;
  const stackedWarm = tone === "terminal" ? TERMINAL_WARM : WARM;
  const stackedRule = tone === "terminal" ? TERMINAL_RULE : RULE;
  const body = (
    <>
      <span className="font-bold" style={{ color: INK }}>
        {en ? "Situation" : "상황 요약"}
      </span>
      {SITUATION_BUCKETS.map((b) => (
        <span key={b} className="tabular-nums" data-situation-bucket={b}>
          {en ? BUCKET_LABEL[b].en : BUCKET_LABEL[b].ko} {summary.counts[b]}
        </span>
      ))}
      {summary.newlyConfirmed !== null ? (
        <span className="tabular-nums" data-situation-newly-confirmed>
          {en ? `Newly confirmed since last check ${summary.newlyConfirmed}` : `지난 확인 이후 새로 확인 ${summary.newlyConfirmed}건`}
        </span>
      ) : null}
      {time ? <span className="tabular-nums">{en ? `Updated ${time}` : `${time} 갱신`}</span> : null}
      <span data-situation-warning-head>
        <span className="font-semibold" style={{ color: top?.changed ? WARM : INK }}>
          {en ? "Indications: " : "징후 평가: "}
        </span>
        {top
          ? `${en ? top.label.en : top.label.ko} ${en ? top.levelLabel.en : top.levelLabel.ko}${top.changed ? (en ? " (changed)" : " (바뀜)") : ""}`
          : en
            ? "no raised step"
            : "올라간 단계 없음"}
      </span>
    </>
  );
  /**
   * 11px 마이크로 글자는 숫자 여섯 개를 한 줄에 붙여 놓으면 읽히지 않는다.
   * 12px·줄간이 넓은 목록으로 올리고, 칸 사이를 넓혀 두었다(2026-12-13).
   */
  if (stacked) {
    /**
     * 폰(2026-12-20) — 좁은 폭에서 「상황 요약 / 외교·수사 5 국지 교전 6 …」이 단어 중간에서
     * 끊기고 「징후 평가」가 토막 나던 줄을 세 덩어리로 나눈다.
     *   ① 제목 + 갈래별 건수(칸마다 통째로) + 펼치기
     *   ② 갱신 시각 + 새로 확인
     *   ③ 징후 평가(한 덩어리로 줄바꿈)
     */
    const content = (
      <>
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-meta leading-[1.5]">
          <span className="shrink-0 font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: stackedWarm }}>
            {en ? "Situation" : "상황 요약"}
          </span>
          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0 text-meta">
            {SITUATION_BUCKETS.map((b) => (
              <span key={b} className="whitespace-nowrap font-mono tabular-nums" data-situation-bucket={b}>
                {en ? BUCKET_LABEL[b].en : BUCKET_LABEL[b].ko} {summary.counts[b]}
              </span>
            ))}
          </span>
          {onToggle ? (
            <span className="ml-auto shrink-0 font-mono text-micro font-semibold underline decoration-1 underline-offset-2" style={{ color: stackedInk }}>
              {expanded ? (en ? "Close" : "닫기") : en ? "Open briefing" : "브리핑 열기"}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro leading-[1.5]" style={{ color: stackedMuted }}>
          {time ? (
            <span className="whitespace-nowrap tabular-nums">{en ? `Updated ${time}` : `${time} 갱신`}</span>
          ) : null}
          {summary.newlyConfirmed !== null ? (
            <span className="whitespace-nowrap tabular-nums" data-situation-newly-confirmed>
              {en ? `Newly confirmed since last check ${summary.newlyConfirmed}` : `지난 확인 이후 새로 확인 ${summary.newlyConfirmed}건`}
            </span>
          ) : null}
          <span data-situation-warning-head className="min-w-0 basis-full">
            <span className="font-semibold" style={{ color: top?.changed ? stackedWarm : stackedInk }}>
              {en ? "Indications: " : "징후 평가: "}
            </span>
            {top
              ? `${en ? top.label.en : top.label.ko} ${en ? top.levelLabel.en : top.levelLabel.ko}${top.changed ? (en ? " (changed)" : " (바뀜)") : ""}`
              : en
                ? "no raised step"
                : "올라간 단계 없음"}
          </span>
        </span>
      </>
    );
    if (!onToggle) {
      return (
        <div className={`flex flex-col ${className}`} style={{ color: stackedMuted }} data-situation-summary-bar data-situation-stacked>
          {content}
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={controlsId}
        className={`flex w-full flex-col text-left ${className}`}
        style={{ color: stackedMuted, borderColor: stackedRule }}
        data-situation-summary-bar
        data-situation-stacked
        data-situation-tone={tone}
      >
        {content}
      </button>
    );
  }

  const cls = `flex flex-wrap items-baseline gap-x-2.5 gap-y-1 text-meta leading-[1.5] ${className}`;
  if (!onToggle) {
    return (
      <div className={cls} style={{ color: MUTED }} data-situation-summary-bar>
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={expanded}
      aria-controls={controlsId}
      className={`${cls} w-full text-left`}
      style={{ color: MUTED, borderColor: RULE }}
      data-situation-summary-bar
    >
      {body}
      <span className="ml-auto shrink-0 font-semibold underline" style={{ color: INK }}>
        {expanded ? (en ? "Close" : "닫기") : en ? "Open briefing" : "브리핑 열기"}
      </span>
    </button>
  );
}
