"use client";

import { useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { ResearchItem } from "@/lib/mobileApp/deepReport";
import { useDeepReportSources } from "@/hooks/useDeepReportSources";
import { openThinkTankReader } from "@/lib/thinkTankReaderStore";
import { openAnnualReport } from "@/lib/annualReportStore";
import { ANNUAL_REPORTS } from "@/data/annualReports";
import { DESK_HAIRLINE, DESK_NUM, DeskPanelHeader } from "@/components/globe/desk/DeskPanel";

const PAGE_SIZE = 30;
const FEED_DAYS = 14;

export type ThinkTankFeedRow = {
  id: string;
  title: string;
  url: string;
  org: string;
  at: string;
};

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

/** 응답의 연구기관 글을 화면 행으로 바꾸고 최신순으로 세운다. 주소·제목이 없는 줄은 버린다 */
export function thinkTankFeedRows(items: readonly ResearchItem[]): ThinkTankFeedRow[] {
  const rows: ThinkTankFeedRow[] = [];
  const seen = new Set<string>();
  for (const item of items) {
    const url = (item.url ?? "").trim();
    const title = (item.title ?? "").trim();
    if (!url || !title || !isHttpUrl(url) || seen.has(url)) continue;
    seen.add(url);
    rows.push({
      id: item.id || url,
      title,
      url,
      org: (item.source ?? "").trim(),
      at: typeof item.at === "string" ? item.at : "",
    });
  }
  return rows.sort((a, b) => {
    const ta = Date.parse(a.at);
    const tb = Date.parse(b.at);
    if (!Number.isFinite(ta) && !Number.isFinite(tb)) return 0;
    if (!Number.isFinite(ta)) return 1;
    if (!Number.isFinite(tb)) return -1;
    return tb - ta;
  });
}

/** 같은 날(UTC) 글을 한 묶음으로 — 최신 날이 먼저 온다 */
export function groupThinkTankByDay(rows: readonly ThinkTankFeedRow[]): { day: string; rows: ThinkTankFeedRow[] }[] {
  const groups: { day: string; rows: ThinkTankFeedRow[] }[] = [];
  for (const row of rows) {
    const ms = Date.parse(row.at);
    const day = Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : "";
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.rows.push(row);
    else groups.push({ day, rows: [row] });
  }
  return groups;
}

function atLabel(at: string): string {
  const ms = Date.parse(at);
  if (!Number.isFinite(ms)) return "";
  return `${new Date(ms).toISOString().slice(5, 16).replace("T", " ")} UTC`;
}

/**
 * 우측 도크 「싱크탱크」 — 연구기관 RSS(`/api/deep-report-sources?days=14`) 글 목록.
 *
 * 기관 배지와 제목, 발행 시각을 최신순으로 세운다. 한 줄을 누르면 앱 안 양피지 리더가 열리고,
 * `원문 ↗`는 발행처 페이지로 새 탭에서 연다. 못 받은 기관이 있으면 몇 곳인지 적는다.
 */
export function ThinkTankFeedPanel({ lang, compact = false }: { lang: LabelLanguage; compact?: boolean }) {
  const en = lang === "en";
  const research = useDeepReportSources(true, FEED_DAYS);
  const [showAll, setShowAll] = useState(false);

  const rows = useMemo(() => thinkTankFeedRows(research.items), [research.items]);
  const visible = showAll ? rows : rows.slice(0, PAGE_SIZE);
  const visibleGroups = useMemo(() => groupThinkTankByDay(visible), [visible]);
  const hidden = Math.max(0, rows.length - PAGE_SIZE);

  return (
    <section
      aria-label={en ? "Think tank analysis" : "싱크탱크 분석"}
      data-thinktank-feed-panel
      className={`w-full ${compact ? "text-micro" : ""}`}
    >
      <DeskPanelHeader
        label={en ? "Think tank analysis" : "싱크탱크 분석"}
        right={
          research.state === "ready"
            ? en
              ? `${rows.length} · 14d`
              : `${rows.length}건 · 14일`
            : en
              ? "14d"
              : "14일"
        }
        live={research.state === "ready" && rows.length > 0}
      />

      <div data-annual-report-shelf className={`border-b ${DESK_HAIRLINE} px-2.5 py-2`}>
        <p className="mb-1 font-mono text-micro text-cv-termMuted">{en ? "Annual report notes" : "연례 보고서 노트"}</p>
        <ul className="space-y-1">
          {ANNUAL_REPORTS.map((report) => (
            <li key={report.id}>
              <button
                type="button"
                onClick={() => openAnnualReport(report.id)}
                data-annual-report-open={report.id}
                className="block w-full rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel/60 px-2 py-1.5 text-left hover:bg-cv-termLine/30"
              >
                <span className="block font-mono text-micro text-cv-text2">{report.org}</span>
                <span className="block text-meta font-semibold leading-snug text-cv-termText">{report.titleKo}</span>
                <span className="block text-micro leading-snug text-cv-termMuted">{report.cardLine}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {research.state === "loading" ? (
        <p className="px-2.5 py-2 text-micro text-cv-termMuted">
          {en ? "Reading think tank feeds…" : "싱크탱크 피드를 읽는 중…"}
        </p>
      ) : research.state === "failed" ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-thinktank-feed-failed>
          {en
            ? "Could not load the think tank feeds right now. Nothing is shown rather than guessing."
            : "지금은 싱크탱크 피드를 받지 못했습니다. 추측해서 채우지 않고 비워 둡니다."}
        </p>
      ) : rows.length === 0 ? (
        <p className="px-2.5 py-2 text-micro leading-snug text-cv-termMuted" data-thinktank-feed-empty>
          {en
            ? "No think tank analysis received in the last 14 days."
            : "최근 14일 동안 받은 싱크탱크 분석 글이 없습니다."}
        </p>
      ) : (
        <div data-thinktank-feed-list>
          {visibleGroups.map((group) => (
            <div key={group.day || "unknown"}>
              <p className={`border-b ${DESK_HAIRLINE} bg-cv-termPanel/40 px-2.5 py-1 font-mono text-micro tabular-nums text-cv-termMuted`}>
                {group.day || (en ? "Date unknown" : "날짜 미확인")}
              </p>
              <ul className="divide-y divide-cv-termLine/30">
                {group.rows.map((row) => (
                  <li
                    key={row.url}
                    data-thinktank-feed-row
                    data-thinktank-feed-org={row.org}
                    className="flex items-start gap-1.5 px-2.5 py-1.5 hover:bg-cv-termLine/30"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        openThinkTankReader({
                          title: row.title,
                          url: row.url,
                          org: row.org,
                          publishedAt: row.at,
                        })
                      }
                      className="block min-w-0 flex-1 text-left"
                      aria-label={en ? `Read in the app: ${row.title}` : `앱에서 읽기: ${row.title}`}
                      data-thinktank-feed-open
                    >
                      <span className="flex items-start gap-1.5">
                        {row.org ? (
                          <span className="mt-[1px] max-w-[8.5rem] shrink-0 truncate rounded-[2px] border border-cv-termLine/60 bg-cv-termPanel/60 px-1 font-mono text-micro font-semibold text-cv-text2">
                            {row.org}
                          </span>
                        ) : null}
                        <span className="line-clamp-2 min-w-0 flex-1 text-meta font-semibold leading-snug text-cv-termText">
                          {row.title}
                        </span>
                      </span>
                      <span className={`mt-0.5 block text-micro text-cv-termMuted ${DESK_NUM}`}>{atLabel(row.at)}</span>
                    </button>
                    <a
                      href={row.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 pt-0.5 font-mono text-micro text-cv-text2 underline-offset-2 hover:text-cv-termText hover:underline"
                      aria-label={en ? `Open the original for ${row.title} in a new tab` : `${row.title} 원문을 새 탭에서 열기`}
                    >
                      {en ? "Original ↗" : "원문 ↗"}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {hidden > 0 ? (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              className={`w-full border-t ${DESK_HAIRLINE} px-2.5 py-1.5 text-left font-mono text-micro text-cv-text2 hover:text-cv-termText`}
            >
              {showAll
                ? en
                  ? "Show less"
                  : "접기"
                : en
                  ? `Show ${hidden} more`
                  : `더 보기 ${hidden}건`}
            </button>
          ) : null}
        </div>
      )}

      {research.state === "ready" && research.failedSources > 0 ? (
        <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro leading-snug text-cv-termMuted`} data-thinktank-feed-partial>
          {en
            ? `${research.failedSources} sources did not return a feed this round.`
            : `기관 ${research.failedSources}곳이 이번에 피드를 주지 않았습니다.`}
        </p>
      ) : null}

      <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro leading-snug text-cv-termMuted`}>
        {en
          ? "Research-institute RSS, newest first. Tap a row to read the text in the parchment reader. If the text cannot be loaded, the original opens in a new tab."
          : "연구기관 RSS에서 받은 글을 최신순으로 모읍니다. 줄을 누르면 양피지 리더로 본문을 읽고, 본문을 못 불러오면 원문을 새 탭에서 엽니다."}
      </p>
    </section>
  );
}
