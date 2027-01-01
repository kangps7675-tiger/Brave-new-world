import type { PipelineHealthPayload } from "@/lib/pipelineHealth";

/**
 * 외부 감시(UptimeRobot)가 읽는 알림 판정. 상태줄의 `allOk`와 달리
 * 사람이 손봐야 하는 것만 센다. 핵심 해역 선박은 지상 수신이 얇아 0척이 흔해 뺀다.
 * 숫자는 시작값이다.
 */
export const ALERT_NEWS_MAX_AGE_MS = 60 * 60_000;
export const ALERT_SOURCES_DOWN_MIN = 2;
/** 가장 새 기사가 이보다 오래면 사본이 새로 쓰여도 수집이 멈춘 것으로 본다 */
export const ALERT_ARTICLE_MAX_AGE_MS = 3 * 60 * 60_000;

export type AlertReason = "news_stale" | "news_unreadable" | "news_empty" | "news_no_new" | "quote_stale" | "sources_down";

export function assessAlertHealth(input: {
  health: Pick<PipelineHealthPayload, "sources" | "freshness">;
  /** 기본 한국어 뉴스 사본의 생성 시각. 못 읽었거나 없으면 null */
  newsFetchedAt: string | null;
  /** 그 사본에 든 기사 발행 시각들 */
  articleDates: readonly string[];
  nowMs: number;
}): AlertReason[] {
  const reasons: AlertReason[] = [];
  const newsAt = input.newsFetchedAt ? Date.parse(input.newsFetchedAt) : NaN;
  if (!Number.isFinite(newsAt)) reasons.push("news_unreadable");
  else if (input.nowMs - newsAt > ALERT_NEWS_MAX_AGE_MS) reasons.push("news_stale");

  if (Number.isFinite(newsAt)) {
    // 앞날짜로 찍힌 기사(예정 공지)는 새 기사로 치지 않는다
    const dates = input.articleDates.map((d) => Date.parse(d)).filter((t) => t <= input.nowMs + 10 * 60_000);
    if (input.articleDates.length === 0) reasons.push("news_empty");
    else if (!dates.some((t) => input.nowMs - t <= ALERT_ARTICLE_MAX_AGE_MS)) reasons.push("news_no_new");
  }

  // "unknown"(이번에 못 읽음)은 일시적일 수 있어 알리지 않는다
  if (input.health.freshness?.some((c) => c.kind === "quote" && c.status === "down")) {
    reasons.push("quote_stale");
  }
  if (input.health.sources.filter((s) => s.status === "down").length >= ALERT_SOURCES_DOWN_MIN) {
    reasons.push("sources_down");
  }
  return reasons;
}
