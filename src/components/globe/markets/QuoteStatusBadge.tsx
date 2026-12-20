"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import {
  quoteStatusLabel,
  quoteStatusTitle,
  type QuoteStatus,
  type QuoteStatusKind,
} from "@/lib/quoteStatus";

/**
 * 시세가 실시간인지, 15분 지연인지, 프리·애프터마켓인지, 휴장 종가인지 한 눈에 보이는 컴팩트 배지.
 *
 * 상태 메타를 못 읽은 시세(status == null)에는 아무것도 그리지 않는다.
 * 없는 메타를 배지로 지어내지 않는다.
 */

const TONE: Record<QuoteStatusKind, string> = {
  live: "border-cv-up/50 text-cv-up",
  delayed: "border-cv-amber/50 text-cv-amberText",
  pre: "border-cv-info/50 text-cv-info",
  post: "border-cv-info/50 text-cv-info",
  closed: "border-cv-termLine text-cv-termMuted",
  daily: "border-cv-termLine text-cv-termMuted",
};

export function QuoteStatusBadge({
  status,
  lang,
  compact = true,
  className = "",
}: {
  status: QuoteStatus | null | undefined;
  lang: LabelLanguage;
  /** true면 좁은 줄용 — 휴장 배지에서 `KST`를 줄인다. 날짜·시각 글자는 같다 */
  compact?: boolean;
  className?: string;
}) {
  if (!status) return null;
  const text = quoteStatusLabel(status, lang, { compact });
  if (!text) return null;
  return (
    <span
      data-quote-status={status.kind}
      title={quoteStatusTitle(status, lang) ?? undefined}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-[2px] border px-1 font-mono text-micro leading-none ${TONE[status.kind]} ${className}`}
    >
      {text}
    </span>
  );
}
