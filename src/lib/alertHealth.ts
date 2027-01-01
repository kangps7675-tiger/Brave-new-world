import type { PipelineHealthPayload } from "@/lib/pipelineHealth";

/**
 * 외부 감시(UptimeRobot)가 읽는 알림 판정. 상태줄의 `allOk`와 달리
 * 사람이 손봐야 하는 것만 센다. 핵심 해역 선박은 지상 수신이 얇아 0척이 흔해 뺀다.
 * 숫자는 시작값이다.
 */
export const ALERT_NEWS_MAX_AGE_MS = 60 * 60_000;
export const ALERT_SOURCES_DOWN_MIN = 2;

export type AlertReason = "news_stale" | "news_unreadable" | "quote_stale" | "sources_down";

export function assessAlertHealth(input: {
  health: Pick<PipelineHealthPayload, "sources" | "freshness">;
  /** 기본 한국어 뉴스 사본의 생성 시각. 못 읽었거나 없으면 null */
  newsFetchedAt: string | null;
  nowMs: number;
}): AlertReason[] {
  const reasons: AlertReason[] = [];
  const newsAt = input.newsFetchedAt ? Date.parse(input.newsFetchedAt) : NaN;
  if (!Number.isFinite(newsAt)) reasons.push("news_unreadable");
  else if (input.nowMs - newsAt > ALERT_NEWS_MAX_AGE_MS) reasons.push("news_stale");

  // "unknown"(이번에 못 읽음)은 일시적일 수 있어 알리지 않는다
  if (input.health.freshness?.some((c) => c.kind === "quote" && c.status === "down")) {
    reasons.push("quote_stale");
  }
  if (input.health.sources.filter((s) => s.status === "down").length >= ALERT_SOURCES_DOWN_MIN) {
    reasons.push("sources_down");
  }
  return reasons;
}
