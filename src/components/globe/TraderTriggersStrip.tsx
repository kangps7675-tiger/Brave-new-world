"use client";

import { useMemo } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  TRADER_TRIGGER_EMPTY,
  TRADER_TRIGGER_STRIP_LABEL,
  selectTraderTriggers,
  traderTriggerCaveat,
  traderTriggerKindLabel,
  traderTriggerStateLabel,
  traderTriggerSymbols,
  type TraderTriggerClassification,
  type TraderTriggerState,
} from "@/lib/traderGeopoliticalTriggers";

/**
 * 「트레이더 선행 트리거」 독립 스트립.
 *
 * 트레이더가 시장 가격에 반영되기 전후에 먼저 보는 네 갈래(선사 우회·운항 중단, 공급 불가항력·수출통제,
 * 대사관 철수·비행금지, 금융제재·결제망 차단)의 **실제 실행·발효·중단·철수·재개 팩트**만 모아 보여 준다.
 * 판별·매체 필터·추측 차단은 `lib/traderGeopoliticalTriggers`가 한다.
 *
 * 관측된 트리거가 없으면 빈 화면을 지어내지 않고 「현재 관측된 추가 트레이더 선행 트리거 없음」을 적는다.
 * 참고 심볼은 「연관 참고 지표 · 투자 권유 아님」으로만 표기하고, 원문 주소는 문자열로 찍지 않고
 * 「원문 열기」 링크로만 건다.
 */

type Tone = "terminal" | "navy";

const TONE: Record<
  Tone,
  { rule: string; bg: string; ink: string; body: string; muted: string; accent: string; chip: string }
> = {
  terminal: {
    rule: "#334155",
    bg: "#0f172a",
    ink: "#f1f5f9",
    body: "#cbd5e1",
    muted: "#94a3b8",
    accent: "#f59e0b",
    chip: "#1e293b",
  },
  navy: {
    rule: "rgba(125,211,252,0.14)",
    bg: "rgba(10,20,40,0.6)",
    ink: "#f1f5f9",
    body: "#cbd5e1",
    muted: "#7dd3fc",
    accent: "#fcd34d",
    chip: "rgba(30,58,95,0.5)",
  },
};

/** 상태별 배지 색 — 발효·단행은 붉게, 임시 경보는 호박색, 완화·재개는 초록색 */
export const TRADER_TRIGGER_TONE: Record<TraderTriggerState, { border: string; ink: string; bg: string }> = {
  active_trigger: { border: "rgba(248,113,113,0.6)", ink: "#fca5a5", bg: "rgba(248,113,113,0.12)" },
  pre_escalation: { border: "rgba(245,158,11,0.55)", ink: "#fbbf24", bg: "rgba(245,158,11,0.12)" },
  deescalation: { border: "rgba(52,211,153,0.55)", ink: "#6ee7b7", bg: "rgba(52,211,153,0.12)" },
};

/** 화면에 보이는 글에서 원문 주소·도메인 문자열을 걷어 낸다 (생 URL 노출 금지) */
export function cleanTriggerHeadline(text: string): string {
  return (text ?? "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\b(?:www\.)?[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|kr|io|co\.uk|gov|eu|int)(?:\/\S*)?\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function ageLabel(at: number, now: number, en: boolean): string {
  if (!Number.isFinite(at)) return "";
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

function headlineOf(item: NewsStreamItem, en: boolean): string {
  const raw = (en ? item.title : item.titleKo?.trim() || item.title) ?? "";
  return cleanTriggerHeadline(raw) || cleanTriggerHeadline(item.title);
}

/**
 * 한 건짜리 배지 — 속보 카드·배너 옆에 「갈래 · 단계」만 작게 붙인다.
 * 참고 심볼 문구는 스트립과 배너가 따로 단다.
 */
export function TraderTriggerBadge({
  hit,
  en,
  className = "",
}: {
  hit: Pick<TraderTriggerClassification, "kind" | "state">;
  en: boolean;
  className?: string;
}) {
  const tone = TRADER_TRIGGER_TONE[hit.state];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 border px-1 font-mono text-micro font-bold leading-[1.35] ${className}`}
      style={{ borderColor: tone.border, color: tone.ink, background: tone.bg }}
      title={traderTriggerCaveat(en ? "en" : "ko")}
      data-trader-trigger-badge={hit.kind}
      data-trader-trigger-badge-state={hit.state}
    >
      <span>{en ? "TRADER" : "트레이더"}</span>
      <span>{traderTriggerKindLabel(hit.kind, en ? "en" : "ko")}</span>
      <span aria-hidden>·</span>
      <span>{traderTriggerStateLabel(hit.state, en ? "en" : "ko")}</span>
    </span>
  );
}

export function TraderTriggersStrip({
  items,
  lang,
  tone = "terminal",
  now,
  limit,
  onOpenSignal,
}: {
  items: readonly NewsStreamItem[];
  lang: LabelLanguage;
  tone?: Tone;
  /** 기준 시각 — 없으면 지금 */
  now?: number;
  limit?: number;
  /** 사건 제목을 눌렀을 때 사건 파일을 연다 (없으면 글자로 둔다) */
  onOpenSignal?: (item: NewsStreamItem) => void;
}) {
  const en = lang === "en";
  const at = now ?? Date.now();
  const rows = useMemo(() => selectTraderTriggers(items, { now: at, limit }), [items, at, limit]);
  const c = TONE[tone];
  const label = en ? TRADER_TRIGGER_STRIP_LABEL.en : TRADER_TRIGGER_STRIP_LABEL.ko;
  const empty = en ? TRADER_TRIGGER_EMPTY.en : TRADER_TRIGGER_EMPTY.ko;
  const caveat = traderTriggerCaveat(en ? "en" : "ko");

  return (
    <section
      aria-label={label}
      data-trader-triggers-strip
      data-trader-trigger-tone={tone}
      className="w-full shrink-0 border-b"
      style={{ borderColor: c.rule, background: c.bg }}
    >
      <header
        className="flex items-center justify-between gap-2 border-b px-2.5 py-1.5"
        style={{ borderColor: c.rule }}
      >
        <h3 className="flex min-w-0 items-center gap-1.5 font-mono text-micro font-semibold uppercase tracking-[0.14em]">
          <span aria-hidden className="inline-block h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c.accent }} />
          <span className="truncate" style={{ color: c.accent }}>
            {label}
          </span>
        </h3>
        <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: c.muted }}>
          {rows.length}
        </span>
      </header>

      {rows.length === 0 ? (
        <p className="px-2.5 py-2 text-micro leading-snug" style={{ color: c.muted }} data-trader-trigger-empty>
          {empty}
        </p>
      ) : (
        <ul>
          {rows.map((row, i) => {
            const title = headlineOf(row.item, en);
            const source = cleanTriggerHeadline(row.item.publisher || row.item.source || "");
            const link = row.item.link?.trim() ?? "";
            const toneStyle = TRADER_TRIGGER_TONE[row.state];
            return (
              <li
                key={row.item.id}
                className="px-2.5 py-2"
                style={i > 0 ? { borderTop: `1px solid ${c.rule}` } : undefined}
                data-trader-trigger-row
                data-trader-trigger-kind={row.kind}
                data-trader-trigger-state={row.state}
              >
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                  <span
                    className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.35]"
                    style={{ borderColor: toneStyle.border, color: toneStyle.ink, background: toneStyle.bg }}
                    data-trader-trigger-badge={row.kind}
                  >
                    {traderTriggerKindLabel(row.kind, en ? "en" : "ko")}
                  </span>
                  <span
                    className="shrink-0 border px-1 font-mono text-micro font-bold leading-[1.35]"
                    style={{ borderColor: toneStyle.border, color: toneStyle.ink, background: "transparent" }}
                    data-trader-trigger-state-label={row.state}
                  >
                    {traderTriggerStateLabel(row.state, en ? "en" : "ko")}
                  </span>
                  <span className="font-mono text-micro tabular-nums" style={{ color: c.muted }}>
                    {ageLabel(row.at, at, en)}
                  </span>
                  {source ? (
                    <span className="min-w-0 truncate font-mono text-micro" style={{ color: c.muted }}>
                      {source}
                    </span>
                  ) : null}
                </div>

                {title ? (
                  onOpenSignal ? (
                    <button
                      type="button"
                      onClick={() => onOpenSignal(row.item)}
                      className="mt-1 block w-full text-left text-meta font-semibold leading-snug hover:underline"
                      style={{ color: c.ink }}
                      data-trader-trigger-title
                    >
                      {title}
                    </button>
                  ) : (
                    <p className="mt-1 text-meta font-semibold leading-snug" style={{ color: c.ink }} data-trader-trigger-title>
                      {title}
                    </p>
                  )
                ) : null}

                <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-mono text-micro" style={{ color: c.body }} data-trader-trigger-symbols>
                    <span style={{ color: c.muted }}>{en ? "Reference " : "참고 "}</span>
                    {traderTriggerSymbols(row.kind).join(" · ")}
                  </span>
                  <span className="font-mono text-micro" style={{ color: c.muted }} data-trader-trigger-caveat>
                    {caveat}
                  </span>
                  {link ? (
                    <a
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-micro font-bold underline-offset-2 hover:underline"
                      style={{ color: c.accent }}
                      data-trader-trigger-original
                    >
                      {en ? "Open original ↗" : "원문 열기 ↗"}
                    </a>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
