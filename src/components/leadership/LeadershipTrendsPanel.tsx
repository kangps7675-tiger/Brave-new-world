"use client";

import Link from "next/link";
import { useMemo } from "react";
import { COUNTRIES, LEADERS, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS } from "@/data/leadership";
import { dateLabel, timeAgo } from "@/lib/leadership/feed";
import { leaderPanelHref, type LeaderNewsRow } from "@/lib/leadership/leaderIndex";
import { recentChanges } from "@/lib/leadership/trends";
import type { Leader } from "@/lib/leadership/types";
import type { NewsStreamItem } from "@/lib/news/types";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 하단 뉴스 창의 「인물동향」 탭.
 *
 * 위에는 지금 들어오는 속보 중 조직도 인물의 이름이 제목에 나온 것만 모으고,
 * 아래에는 최근 반년 사이 자리가 바뀌었거나 후임이 지명된 사람을 날짜순으로 둔다.
 * 이름이나 인사 교체 줄을 누르면 그 사람의 칸이 바로 열린 `/leadership`으로 간다.
 * 새로 수집하지 않는다. 뉴스는 지구본이 이미 받아 둔 것만 쓴다.
 */

const CHANGE_LIMIT = 30;

function pick(lang: LabelLanguage, ko: string, en: string): string {
  return lang === "en" ? en : ko;
}

function nameOf(leader: Leader, lang: LabelLanguage): string {
  return lang === "en" ? leader.nameEn : leader.nameKo;
}

function titleOf(leader: Leader, lang: LabelLanguage): string {
  return lang === "en" ? leader.titleEn : leader.titleKo;
}

function changeReason(leader: Leader, kind: "new" | "update" | "pending", lang: LabelLanguage): string {
  if (kind === "pending") {
    const nominee = lang === "en" ? leader.pending?.nameEn : leader.pending?.nameKo;
    return nominee
      ? pick(lang, `후임 ${nominee} 지명`, `Nominee: ${nominee}`)
      : pick(lang, "후임 지명", "Successor named");
  }
  if (kind === "update") {
    return (lang === "en" ? leader.update?.en : leader.update?.ko) ?? pick(lang, "역할 변동", "Role changed");
  }
  if (leader.vacant) {
    const prev = lang === "en" ? leader.predecessor?.nameEn : leader.predecessor?.nameKo;
    return prev ? pick(lang, `전임 ${prev}, 후임 없음`, `Held by no one since ${prev}`) : pick(lang, "후임 없음", "No successor named");
  }
  if (leader.predecessor) {
    const prev = lang === "en" ? leader.predecessor.nameEn : leader.predecessor.nameKo;
    return pick(lang, `${prev}에서 교체`, `Succeeded ${prev}`);
  }
  return pick(lang, "새로 취임", "Took office");
}

export function LeadershipTrendsPanel({
  lang,
  peopleNews,
  now,
  onOpenNewsDossier,
}: {
  lang: LabelLanguage;
  /** 이름이 잡힌 속보만 최신순으로 추린 목록 — 거르는 일은 부르는 쪽에서 이미 했다 */
  peopleNews: readonly LeaderNewsRow<NewsStreamItem>[];
  now: number;
  /** 속보 줄을 누르면 외부 원문 대신 그 사건의 양피지 사건 파일을 연다 */
  onOpenNewsDossier?: (item: NewsStreamItem) => void;
}) {
  const changes = useMemo(
    () => recentChanges(LEADERS, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS).slice(0, CHANGE_LIMIT),
    [],
  );

  const countryName = (id: Leader["country"]): string => {
    const meta = COUNTRIES.find((c) => c.id === id);
    if (!meta) return "";
    return lang === "en" ? meta.nameEn : meta.nameKo;
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mx-4 mt-3 shrink-0 rounded-xl border border-sky-400/20 bg-sky-950/25 px-3 py-2.5">
        <p className="text-xs font-semibold text-sky-50">
          {pick(lang, "조직도 인물 · 인사 교체", "Org chart people · personnel changes")}
        </p>
        <p className="mt-1 text-meta leading-5 text-sky-100/60">
          {pick(
            lang,
            "속보 제목에 이름이 나온 사람과 최근 자리가 바뀐 사람입니다. 이름을 누르면 최근 발언과 군사·해상 움직임을 맞춰 본 정밀 보고서가 열립니다.",
            "People named in flash headlines, plus posts that changed hands. Open a name for the file that sets their words against military and maritime movement.",
          )}
        </p>
        <p className="mt-1.5 text-meta text-slate-400">
          {pick(
            lang,
            `인물 ${LEADERS.length}명 · 최근 ${RECENT_CHANGE_DAYS}일 변동 ${changes.length}건 · 현직 확인 ${LEADERSHIP_AS_OF}`,
            `${LEADERS.length} people · ${changes.length} changes in ${RECENT_CHANGE_DAYS} days · verified ${LEADERSHIP_AS_OF}`,
          )}
        </p>
      </div>

      <div className="intel-scroll-y min-h-0 flex-1 px-1 py-2">
        <section aria-labelledby="people-news-title" className="mx-3">
          <h3
            id="people-news-title"
            className="flex items-baseline justify-between px-1 pb-1.5 text-micro font-semibold uppercase tracking-[0.18em] text-sky-200/70"
          >
            {pick(lang, "인물 속보", "Named in flashes")}
            <span className="font-mono tabular-nums text-sky-200/45">{peopleNews.length}</span>
          </h3>
          {peopleNews.length === 0 ? (
            <p className="rounded-xl border border-sky-300/10 bg-[#0a1428]/60 px-4 py-6 text-center text-sm text-slate-500">
              {pick(
                lang,
                "지금 들어온 속보 가운데 조직도 인물의 이름이 제목에 나온 것이 없습니다.",
                "No current flash headline names someone on the org chart.",
              )}
            </p>
          ) : (
            <ul className="divide-y divide-sky-300/10 overflow-hidden rounded-xl border border-sky-300/10 bg-[#0a1428]/60">
              {peopleNews.map(({ item, leaders }) => {
                const head = (lang === "en" ? item.title : item.titleKo || item.title) ?? item.title;
                return (
                  <li key={item.id} className="px-3 py-2.5">
                    <span className="mb-1 flex flex-wrap items-center gap-1.5">
                      {leaders.map((leader) => (
                        <Link
                          key={leader.id}
                          href={leaderPanelHref(leader.id)}
                          title={titleOf(leader, lang)}
                          className="rounded-full border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-micro font-semibold text-sky-50 transition hover:border-sky-200/60 hover:bg-sky-400/25"
                        >
                          {nameOf(leader, lang)}
                        </Link>
                      ))}
                      {leaders[0] ? (
                        <span className="truncate text-micro text-sky-200/50">{titleOf(leaders[0], lang)}</span>
                      ) : null}
                      {leaders[0] ? (
                        <Link
                          href={leaderPanelHref(leaders[0].id)}
                          className="ml-auto shrink-0 text-micro font-semibold text-sky-200/70 underline-offset-2 transition hover:text-sky-50 hover:underline"
                        >
                          {pick(lang, "정밀 보고서 ↗", "Person file ↗")}
                        </Link>
                      ) : null}
                    </span>
                    {onOpenNewsDossier ? (
                      <button
                        type="button"
                        onClick={() => onOpenNewsDossier(item)}
                        className="line-clamp-2 block text-left text-sm font-medium leading-5 text-slate-100 transition hover:text-white"
                      >
                        {head}
                      </button>
                    ) : (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="line-clamp-2 block text-sm font-medium leading-5 text-slate-100 transition hover:text-white"
                      >
                        {head}
                      </a>
                    )}
                    <span className="mt-1 block text-meta text-slate-500">
                      {item.source} · {timeAgo(item.pubDate, lang, now)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="people-changes-title" className="mx-3 mt-4">
          <h3
            id="people-changes-title"
            className="flex items-baseline justify-between px-1 pb-1.5 text-micro font-semibold uppercase tracking-[0.18em] text-sky-200/70"
          >
            {pick(lang, "인사 교체", "Personnel changes")}
            <span className="font-mono tabular-nums text-sky-200/45">{changes.length}</span>
          </h3>
          <p className="px-1 pb-2 text-meta leading-5 text-sky-100/45">
            {pick(
              lang,
              `최근 ${RECENT_CHANGE_DAYS}일 안에 자리가 바뀌었거나 후임이 지명된 사람을 날짜순으로 놓았습니다.`,
              `Posts that changed hands, or where a successor was named, in the last ${RECENT_CHANGE_DAYS} days.`,
            )}
          </p>
          <ul className="divide-y divide-sky-300/10 overflow-hidden rounded-xl border border-sky-300/10 bg-[#0a1428]/60">
            {changes.map((change) => {
              const leader = change.leader;
              return (
                <li key={`${leader.id}-${change.kind}`} className="flex gap-2.5 px-3 py-2.5">
                  <span className="w-[4.6rem] shrink-0 pt-0.5 font-mono text-micro tabular-nums text-sky-200/55">
                    {dateLabel(change.date, lang)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                      <span className="text-micro text-sky-200/55">{countryName(leader.country)}</span>
                      <Link
                        href={leaderPanelHref(leader.id)}
                        className="text-sm font-semibold text-sky-50 underline-offset-2 transition hover:underline"
                      >
                        {nameOf(leader, lang)}
                      </Link>
                      <span className="text-micro text-sky-100/55">{titleOf(leader, lang)}</span>
                    </span>
                    <span className="mt-0.5 block line-clamp-2 text-micro leading-5 text-slate-400">
                      {changeReason(leader, change.kind, lang)}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <p className="mx-3 mt-3 px-1 pb-2 text-meta leading-5 text-sky-100/35">
          {pick(
            lang,
            "이름은 속보 제목에 나온 것만 셉니다. 동명이인이나 직책만 나온 기사가 섞일 수 있습니다.",
            "Only names in headlines are counted. Namesakes and post-only mentions can slip in.",
          )}
        </p>
      </div>
    </div>
  );
}
