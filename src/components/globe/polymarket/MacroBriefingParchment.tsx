"use client";

import { useEffect, useState } from "react";
import { ParchmentLetter } from "@/components/ParchmentLetter";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { flattenNewsStreamPayload, formatNewsTimestamp, selectMacroNews } from "@/lib/macroNews";
import { zc } from "@/lib/uiStack";
import { formatProbabilityPercent } from "@/lib/polymarket/format";
import { displayOutcomeLabel, type MacroCountdownRow } from "@/lib/polymarket/macroMarkets";
import type { NewsStreamItem, NewsStreamPayload } from "@/lib/news/types";

/**
 * 매크로 일정 양피지 리포트 — 카운트다운 그래프의 줄이나 위쪽 매크로 배너를 누르면 열린다.
 *
 * 한 장에 세 가지를 싣는다.
 *  - 공식 일정과 D-day (announcementCalendar의 확인된 날짜)
 *  - 붙은 Polymarket 시장의 대표 결과 확률·막대 (맞는 시장이 없으면 «없음»)
 *  - 지금 소식 창의 관련 기사 (없으면 «0건»)
 *
 * 숫자와 기사는 받은 값만 쓴다. 붙는 시장이 없거나 기사가 없으면 그 자리를 0이나 빈 글로
 * 메우지 않고 없다고 적는다.
 */

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

function formatOfficialDate(isoDate: string, lang: "ko" | "en"): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  if (lang === "en") return `${MONTHS_EN[m - 1] ?? String(m)} ${d}, ${y}`;
  return `${y}년 ${m}월 ${d}일`;
}

function clampProbability(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function MacroBriefingParchment({
  lang,
  row,
  newsPool,
  onClose,
}: {
  lang: LabelLanguage;
  row: MacroCountdownRow;
  /** 지금 화면의 소식 창(라이브 풀). 없으면 열 때 /api/news-stream에서 받아 온다 */
  newsPool?: readonly NewsStreamItem[] | null;
  onClose: () => void;
}) {
  const en = lang === "en";
  const { event, match } = row;
  const days = event.daysUntil;
  const probability = match ? clampProbability(row.liveProbability ?? match.outcome.probability) : null;
  const pctText = probability != null ? formatProbabilityPercent(probability) : "";
  const barWidth = probability != null ? Math.round(probability * 1000) / 10 : 0;
  const outcomeText = match ? displayOutcomeLabel(match.outcome.label, en ? "en" : "ko") : "";
  const dateText = formatOfficialDate(event.date, en ? "en" : "ko");
  const ddayShort = days <= 0 ? "D-0" : `D-${days}`;
  const isLive = match != null && row.liveProbability != null;

  const externalPool = newsPool != null;
  const [fetched, setFetched] = useState<NewsStreamItem[] | null>(null);
  const [fetchState, setFetchState] = useState<"loading" | "ok" | "error">(externalPool ? "ok" : "loading");

  useEffect(() => {
    if (externalPool) return undefined;
    let alive = true;
    void (async () => {
      try {
        const res = await fetch(`/api/news-stream?lang=${en ? "en" : "ko"}`);
        const json = (await res.json()) as Partial<NewsStreamPayload>;
        if (!alive) return;
        if (!res.ok) {
          setFetchState("error");
          return;
        }
        setFetched(flattenNewsStreamPayload(json));
        setFetchState("ok");
      } catch {
        if (alive) setFetchState("error");
      }
    })();
    return () => {
      alive = false;
    };
  }, [externalPool, en]);

  const pool: readonly NewsStreamItem[] = externalPool ? newsPool : (fetched ?? []);
  const newsState = externalPool ? "ok" : fetchState;
  const related = selectMacroNews(event, pool, 3);

  const paragraph = en
    ? `${event.label.en} is on the official calendar for ${dateText}. ${
        days <= 0 ? "It is due today." : `That is D-${days} from today.`
      }`
    : `${event.label.ko} 일정은 공식 캘린더에 ${dateText}로 실려 있습니다. ${
        days <= 0 ? "오늘 일정입니다." : `오늘 기준 D-${days}입니다.`
      }`;

  const reportBody = (
    <div data-macro-report className="space-y-3 text-[#3f2e1c]">
      {/* 공식 일정 */}
      <div
        data-macro-report-schedule
        className="flex items-center gap-3 rounded-sm border px-3 py-2"
        style={{ borderColor: "rgba(139,105,20,0.35)", background: "rgba(247,236,212,0.72)" }}
      >
        <span
          data-macro-report-dday
          className="shrink-0 font-mono text-3xl font-bold leading-none tabular-nums"
          style={{ color: "#8b3a1a" }}
        >
          {ddayShort}
        </span>
        <div className="min-w-0">
          <p className="text-caption font-semibold" style={{ color: "#3d2a18" }}>
            {event.label[lang]}
          </p>
          <p className="font-mono text-micro tabular-nums" style={{ color: "#5a4428" }}>
            {dateText} · {event.date}
          </p>
        </div>
      </div>

      {/* Polymarket 확률 */}
      <section data-macro-report-market>
        <p className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.12em]" style={{ color: "#6b4a22" }}>
          {en ? "Polymarket odds" : "Polymarket 확률"}
        </p>
        {match && probability != null ? (
          <div>
            <p className="text-caption font-semibold" style={{ color: "#3d2a18" }}>
              {match.event.title}
            </p>
            <div className="mt-1.5 flex items-baseline gap-2">
              <span className="min-w-0 truncate text-caption" style={{ color: "#3f2e1c" }} data-macro-report-outcome>
                {outcomeText}
              </span>
              {isLive ? (
                <span className="shrink-0 font-mono text-micro uppercase" style={{ color: "#1F6B62" }}>
                  {en ? "live" : "실시간"}
                </span>
              ) : null}
              <span
                className="ml-auto shrink-0 font-mono text-lg font-bold tabular-nums"
                style={{ color: "#141310" }}
                data-macro-report-prob
              >
                {pctText}
              </span>
            </div>
            <div
              className="mt-1.5 h-[8px] overflow-hidden rounded-sm"
              style={{ background: "rgba(221,212,195,0.7)", boxShadow: "inset 0 0 0 1px rgba(139,105,20,0.3)" }}
              role="img"
              aria-label={
                en
                  ? `Polymarket implied probability ${pctText}: ${outcomeText}`
                  : `Polymarket 확률 ${pctText}: ${outcomeText}`
              }
            >
              <span
                className="block h-full rounded-sm"
                style={{ width: `${barWidth}%`, background: "#1F6B62" }}
                data-macro-report-bar={barWidth}
              />
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <a
                href={match.event.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-micro underline decoration-dotted underline-offset-2"
                style={{ color: "#6b4a22" }}
                data-macro-report-market-link
              >
                {en ? "Open on Polymarket ↗" : "Polymarket에서 보기 ↗"}
              </a>
              <span className="text-micro leading-snug" style={{ color: "#6b4a22" }}>
                {en
                  ? "Prices are Polymarket participants' Yes price. Not a call to trade."
                  : "확률은 Polymarket 참여자가 매긴 Yes 가격입니다. 매매를 권하지 않습니다."}
              </span>
            </div>
          </div>
        ) : (
          <p className="text-caption" style={{ color: "#5a4428" }} data-macro-report-no-market>
            {en ? "No linked Polymarket market for this event yet." : "이 일정에 붙은 Polymarket 시장이 아직 없습니다."}
          </p>
        )}
      </section>

      {/* 관련 소식 */}
      <section data-macro-report-news data-macro-news-count={newsState === "ok" ? related.length : -1}>
        <p className="mb-1.5 font-mono text-micro font-semibold uppercase tracking-[0.12em]" style={{ color: "#6b4a22" }}>
          {newsState === "ok"
            ? en
              ? `Related news · ${related.length}`
              : `관련 소식 · ${related.length}건`
            : en
              ? "Related news"
              : "관련 소식"}
        </p>
        {newsState === "loading" ? (
          <p className="text-caption" style={{ color: "#5a4428" }} data-macro-news-loading>
            {en ? "Loading the news pool…" : "소식 창을 불러오는 중…"}
          </p>
        ) : null}
        {newsState === "error" ? (
          <p className="text-caption" style={{ color: "#5a4428" }} data-macro-news-error>
            {en ? "Could not load the news pool." : "소식 창을 받지 못했습니다."}
          </p>
        ) : null}
        {newsState === "ok" && related.length === 0 ? (
          <p className="text-caption" style={{ color: "#5a4428" }} data-macro-news-empty>
            {en
              ? "No matching news in the live pool right now — 0 items."
              : "지금 소식 창에 이 일정과 맞는 기사가 없습니다 — 0건."}
          </p>
        ) : null}
        {newsState === "ok" && related.length > 0 ? (
          <ul className="space-y-2">
            {related.map((item) => {
              const title = en ? item.title : item.titleKo?.trim() || item.title;
              const meta = [item.source, formatNewsTimestamp(item.pubDate, en ? "en" : "ko")].filter(Boolean).join(" · ");
              return (
                <li key={item.id} data-macro-news-item>
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-caption font-semibold leading-snug underline decoration-dotted underline-offset-2"
                    style={{ color: "#3d2a18" }}
                  >
                    {title} ↗
                  </a>
                  {meta ? (
                    <span className="mt-0.5 block font-mono text-micro" style={{ color: "#6b4a22" }}>
                      {meta}
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </section>
    </div>
  );

  return (
    <ParchmentLetter
      lang={lang}
      title={event.label[lang]}
      paragraphs={[paragraph]}
      signOff={
        en
          ? "Schedule: official calendars\nOdds: Polymarket Yes price"
          : "일정: 각 기관 공식 캘린더\n확률: Polymarket Yes 가격"
      }
      ctaLabel={en ? "Close" : "닫기"}
      onContinue={onClose}
      playUnfoldSound
      bodyExtra={reportBody}
      newsFlashFont
      blackInk
      titleId="macro-briefing-title"
      zIndexClass={zc("alert")}
    />
  );
}
