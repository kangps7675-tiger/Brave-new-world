"use client";

import { useMemo } from "react";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  RELATED_NEWS_LIMIT,
  relatedBreakingNewsFromStream,
  relatedNewsReason,
  type RelatedNewsAnchor,
} from "@/lib/relatedBreakingNews";
import { safeHttpUrl } from "@/lib/safeHttpUrl";

/**
 * 모달·위치 카드 안의 「관련 속보」 목록.
 *
 * 이미 받아 둔 뉴스 풀만 규칙(`relatedBreakingNews`)으로 훑어 이 사건과
 * 고유 낱말·좌표가 겹치는 기사만 고른다. 새 번역·AI·유료 호출 없음.
 * 맞는 기사가 없으면 «관련 속보 없음»을 그대로 보여 준다 — 엉뚱한 머리기사를 채우지 않는다.
 */

const PAPER_INK = "#141310";
const PAPER_BODY = "#3A362E";
const PAPER_MUTED = "#5B4F3D";
const PAPER_FAINT = "#665E50";
const PAPER_RULE = "#DDD4C3";
const PAPER_ROW = "#E8E0D1";

function utcStamp(at: number): string {
  if (!Number.isFinite(at)) return "";
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} UTC`;
}

export type RelatedBreakingNewsProps = {
  anchor: RelatedNewsAnchor;
  pool: readonly NewsStreamItem[];
  en: boolean;
  limit?: number;
  tone?: "parchment" | "dark";
  compact?: boolean;
  className?: string;
  /** 섹션 제목을 바꿔 달 때 */
  heading?: string;
};

export function RelatedBreakingNews({
  anchor,
  pool,
  en,
  limit = RELATED_NEWS_LIMIT,
  tone = "parchment",
  compact = false,
  className = "",
  heading,
}: RelatedBreakingNewsProps) {
  const matches = useMemo(
    () => relatedBreakingNewsFromStream(anchor, pool, { limit }),
    [anchor, pool, limit],
  );
  const dark = tone === "dark";
  const ink = dark ? "#f5f7fa" : PAPER_INK;
  const body = dark ? "rgba(255,255,255,0.82)" : PAPER_BODY;
  const muted = dark ? "rgba(255,255,255,0.62)" : PAPER_MUTED;
  const faint = dark ? "rgba(255,255,255,0.46)" : PAPER_FAINT;
  const rule = dark ? "rgba(255,255,255,0.14)" : PAPER_RULE;
  const row = dark ? "rgba(255,255,255,0.08)" : PAPER_ROW;
  const accent = dark ? "#ffd591" : PAPER_INK;
  const title = heading ?? (en ? "Related breaking news" : "관련 속보");

  return (
    <section
      data-related-breaking-news={matches.length}
      data-related-breaking-tone={tone}
      aria-label={en ? "Related breaking news" : "관련 속보"}
      className={
        dark
          ? `mt-2 border-t pt-1.5 ${className}`
          : `border-t pt-2.5 ${compact ? "" : "mt-5"} ${className}`
      }
      style={{ borderColor: rule }}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3
          className="font-mono text-micro uppercase tracking-[0.12em]"
          style={{ color: faint }}
        >
          {title}
        </h3>
        <span className="font-mono text-micro tabular-nums" style={{ color: faint }}>
          {en ? `${matches.length}` : `${matches.length}건`}
        </span>
      </div>

      {matches.length === 0 ? (
        <p
          data-related-breaking-empty
          className={`${compact ? "mt-1 text-micro" : "mt-1.5 text-meta"} leading-snug`}
          style={{ color: muted }}
        >
          {en
            ? "No related breaking news — only articles sharing this event's places or terms are shown."
            : "관련 속보 없음 — 이 사건과 지명·낱말·좌표가 겹치는 기사만 고릅니다. 다른 기사를 억지로 붙이지 않습니다."}
        </p>
      ) : (
        <ul className="mt-1">
          {matches.map((m) => {
            const item = m.item;
            const href = safeHttpUrl(item.url);
            const showKo = !en && item.titleKo && item.titleKo.trim();
            const headline = showKo ? (item.titleKo as string).trim() : item.title;
            const reason = relatedNewsReason(m, en);
            return (
              <li
                key={item.id}
                data-related-news-item={item.id}
                data-related-news-basis={m.basis}
                className="border-b py-1.5 last:border-b-0"
                style={{ borderColor: row }}
              >
                {href ? (
                  <a
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-related-news-link
                    className={`block ${compact ? "text-micro" : "text-meta"} font-semibold leading-snug underline decoration-1 underline-offset-2`}
                    style={{ color: ink }}
                  >
                    {headline} <span aria-hidden="true">↗</span>
                  </a>
                ) : (
                  <span
                    data-related-news-title
                    className={`block ${compact ? "text-micro" : "text-meta"} font-semibold leading-snug`}
                    style={{ color: ink }}
                  >
                    {headline}
                  </span>
                )}
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro leading-snug">
                  <span style={{ color: body }} data-related-news-source>
                    {item.publisher || (en ? "Unknown source" : "출처 미상")}
                  </span>
                  <span className="tabular-nums" style={{ color: faint }}>
                    {utcStamp(item.at)}
                  </span>
                  {reason ? (
                    <span data-related-news-reason style={{ color: accent, opacity: dark ? 0.85 : 1 }}>
                      {reason}
                    </span>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {matches.length > 0 && !compact ? (
        <p className="mt-1 text-micro leading-snug" style={{ color: faint }}>
          {en
            ? "Rule-picked from articles already held: shared rare terms or nearby coordinates, then closest in time. Nothing was generated."
            : "이미 받아 둔 기사 중 고유 낱말·좌표가 겹치는 것만 규칙으로 골랐습니다. 새로 쓴 문장은 없습니다."}
        </p>
      ) : null}
    </section>
  );
}

export default RelatedBreakingNews;
