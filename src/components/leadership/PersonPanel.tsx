"use client";

import { useEffect, useMemo, useRef } from "react";
import { badgeOf } from "@/lib/leadership/trends";
import { COUNTRIES, LEADERS, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS } from "@/data/leadership";
import { dateLabel, timeAgo } from "@/lib/leadership/feed";
import { MAX_RECORDS_PER_KIND, activitiesOf, mergeRecords, statementsOf, type LatestState } from "@/lib/leadership/latestNews";
import { useLocalizedTextMap } from "@/hooks/useLocalizedTextMap";
import {
  CONTRAST_DAYS,
  dayFull,
  shortDay,
  buildPersonDossier,
  COUNTERPART_COUNTRY,
} from "@/lib/leadership/dossier";
import { leaderPanelHref } from "@/lib/leadership/leaderIndex";
import type { ExpertVoice, Leader, LeaderMentions } from "@/lib/leadership/types";
import type { LeaderReports } from "@/lib/leadership/reportMatch";
import styles from "./LeadershipDirectory.module.css";

/**
 * 인물 카드를 눌렀을 때 열리는 칸.
 *
 * 맨 위에 정밀 보고서 네 칸이 온다: 핵심 요약과 미확인, 발언·동향·문서,
 * 직전 인사 대비, 연결 인물. 그 아래에 신상과 최근 언급이 붙는다.
 * 글은 `lib/leadership/dossier.ts`가 규칙으로 조립한다. 없는 것은 비우고 미확인으로 적는다.
 */

function pick(lang: "ko" | "en", ko: string, en: string): string {
  return lang === "ko" ? ko : en;
}

function initials(name: string): string {
  if (/[가-힣]/.test(name)) return name.trim().slice(0, 1);
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
}

/** 올해 기사는 월·일만, 지난해 기사는 해를 붙인다 */
function recordDay(iso: string, lang: "ko" | "en", now: number): string {
  const time = Date.parse(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  if (!Number.isFinite(time)) return iso;
  const sameYear = new Date(time).getUTCFullYear() === new Date(now).getUTCFullYear();
  return sameYear ? shortDay(iso, lang) : dayFull(iso, lang);
}

const RECORD_COLUMNS = [
  {
    kind: "statement",
    ko: "발언",
    en: "Statements",
    hintKo: "이 사람이 실제로 말한 것",
    hintEn: "What this person actually said",
    emptyKo: "최근 30일 안에 이 사람이 직접 말한 것으로 확인된 기사가 없다.",
    emptyEn: "No report of this person speaking in the last 30 days.",
  },
  {
    kind: "activity",
    ko: "동향",
    en: "Activity",
    hintKo: "참석·서명·만남 같은 행동 보도",
    hintEn: "Attendance, signings, meetings",
    emptyKo: "최근 30일 안에 이 사람의 행동으로 확인된 보도가 없다.",
    emptyEn: "No report of this person's activity in the last 30 days.",
  },
  {
    kind: "document",
    ko: "문서",
    en: "Documents",
    hintKo: "이 사람이 서명했거나 소속 부처가 낸 공식 문서",
    hintEn: "Signed by this person or issued by the ministry",
    emptyKo: "최근 30일 안에 이 사람의 공식 문서로 확인된 것이 없다.",
    emptyEn: "No official document by this person in the last 30 days.",
  },
] as const;

export function PersonPanel({
  lang,
  now,
  leader,
  expert,
  mentions,
  mentionsById,
  reports,
  feedState,
  latest,
  onSelect,
  onClose,
}: {
  lang: "ko" | "en";
  now: number;
  leader: Leader | null;
  expert: ExpertVoice | null;
  mentions: LeaderMentions | null;
  /** 상대국 카운터파트가 마지막으로 언급된 시각을 붙이는 데 쓴다 */
  mentionsById?: Map<string, LeaderMentions>;
  /** 이 사람·이 나라를 다룬 연구기관 보고서. 제목·날짜·원문 링크만 있다 */
  reports?: LeaderReports | null;
  /** 속보·공식문서 수신 상태. 못 받았으면 "없다"고 단정하지 않는다 */
  feedState?: "loading" | "ok" | "failed";
  /** 이름으로 따로 찾은 가장 최근 발언·동향(기간 제한 없음). 속보 풀이 좁아 비는 칸을 채운다 */
  latest?: LatestState | null;
  /** 칸을 닫지 않고 다른 사람의 보고서로 넘어간다. 없으면 새 화면으로 연다 */
  onSelect?: (leaderId: string) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = "leadership-person-title";

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const dossier = useMemo(
    () =>
      leader
        ? buildPersonDossier({
            leader,
            mentions,
            leaders: LEADERS,
            mentionLookup: (id) => mentionsById?.get(id) ?? null,
            feedState: feedState ?? "ok",
            now,
          })
        : null,
    [leader, mentions, mentionsById, feedState, now],
  );

  const name = leader
    ? leader.vacant
      ? pick(lang, "공석", "Vacant")
      : lang === "ko"
        ? leader.nameKo
        : leader.nameEn
    : expert
      ? lang === "ko"
        ? expert.nameKo
        : expert.nameEn
      : "";

  /**
   * 발언·동향·문서 줄. 이름으로 찾은 기사와 속보·공식문서에서 잡힌 기록을 합쳐 최신순으로 최대 8건씩.
   * 두 곳에 같은 기사가 있으면 요약이 붙은 쪽을 남긴다(mergeRecords).
   */
  const recordRows = useMemo(() => {
    if (!dossier) return { statement: [], activity: [], document: [] };
    return {
      statement: mergeRecords(statementsOf(latest), dossier.records.statement),
      activity: mergeRecords(activitiesOf(latest), dossier.records.activity),
      document: mergeRecords(dossier.records.document, []),
    };
  }, [dossier, latest]);

  // 화면 언어로 옮기지 못한 제목·발췌는 브라우저 번역으로 한 번 더 시도한다. 서버가 옮겨 준 항목은 건너뛴다
  const translationEntries = useMemo(
    () =>
      [...recordRows.statement, ...recordRows.activity, ...recordRows.document].flatMap((row) => {
        const titleDone = row.translatedLang === lang && row.translatedTitle;
        const summaryDone = row.translatedLang === lang && row.translatedSummary;
        return [
          ...(titleDone ? [] : [{ key: `${row.id}:title`, text: row.title }]),
          ...(row.summary && !summaryDone ? [{ key: `${row.id}:summary`, text: row.summary }] : []),
        ];
      }),
    [recordRows, lang],
  );
  const translated = useLocalizedTextMap(translationEntries, lang);

  const badge = leader ? badgeOf(leader, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS) : null;
  const title = leader ? (lang === "ko" ? leader.titleKo : leader.titleEn) : expert ? (lang === "ko" ? expert.orgKo : expert.orgEn) : "";
  // 영어 화면에 원어 이름(한글)을 그대로 두면 읽지 못한다. 한국어 화면에서만 영어 이름을 덧붙인다.
  const subtitle = leader ? (lang === "ko" ? leader.nameEn : "") : expert ? (lang === "ko" ? expert.nameEn : "") : "";

  const counterpartName = leader?.country ? COUNTRIES.find((c) => c.id === COUNTERPART_COUNTRY[leader.country]) : null;

  return (
    <div className={styles.panelLayer}>
      <button type="button" className={styles.panelBackdrop} aria-label={pick(lang, "닫기", "Close")} onClick={onClose} />
      <aside className={styles.panel} role="dialog" aria-modal="true" aria-labelledby={titleId} data-person-panel>
        <header className={styles.panelHead}>
          <span className={styles.panelAvatar} aria-hidden="true">
            {leader?.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={leader.photo} alt="" referrerPolicy="no-referrer" />
            ) : (
              <span className={styles.avatarFallback}>{initials(name)}</span>
            )}
          </span>
          <span className={styles.panelHeadText}>
            <span className={styles.panelKicker}>
              {expert ? pick(lang, "전문가 발언", "Expert voice") : pick(lang, "인물 정밀 보고서", "Person file")}
            </span>
            <h2 id={titleId} className={styles.panelName}>
              {name}
            </h2>
            <span className={styles.panelSub}>{subtitle}</span>
          </span>
          <button ref={closeRef} type="button" className={styles.closeBtn} onClick={onClose} aria-label={pick(lang, "닫기", "Close")}>
            ✕
          </button>
        </header>

        <div className={styles.panelBody}>
          <p className={styles.panelTitle}>{title}</p>

          {leader && dossier ? (
            <>
              <section className={styles.dossierBlock} aria-labelledby="dossier-summary-title" data-dossier-summary>
                <h3 id="dossier-summary-title" className={styles.dossierHead}>
                  {pick(lang, "핵심 요약", "Bottom line")}
                </h3>
                <ul className={styles.conclusions}>
                  {dossier.headline.map((line, index) => (
                    <li key={`headline-${index}`}>{lang === "ko" ? line.ko : line.en}</li>
                  ))}
                </ul>
                {dossier.unverified.length > 0 ? (
                  <div className={styles.unverified} data-dossier-unverified>
                    <h4>{pick(lang, "미확인", "Unconfirmed")}</h4>
                    <ul>
                      {dossier.unverified.map((line, index) => (
                        <li key={`unverified-${index}`}>{lang === "ko" ? line.ko : line.en}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>

              <section className={styles.dossierBlock} aria-labelledby="dossier-contrast-title" data-dossier-records>
                <h3 id="dossier-contrast-title" className={styles.dossierHead}>
                  {pick(lang, "발언 / 동향 / 문서", "Statements / Activity / Documents")}
                  <span className={styles.dossierHeadNote}>
                    {pick(
                      lang,
                      `이름으로 찾은 기사와 최근 ${CONTRAST_DAYS}일 속보·공식문서를 합쳐 최신순, 갈래마다 ${MAX_RECORDS_PER_KIND}건까지. 제목은 화면 언어로 옮기고 원문은 아래에 남긴다`,
                      `Found by name plus the last ${CONTRAST_DAYS} days of feed and official documents, newest first, up to ${MAX_RECORDS_PER_KIND} each. Headlines are translated; the original sits below`,
                    )}
                  </span>
                </h3>
                <div className={styles.contrastCols}>
                  {RECORD_COLUMNS.map((column) => {
                    const rows = recordRows[column.kind];
                    const searchState: LatestState["state"] | null = column.kind === "document" ? null : (latest?.state ?? null);
                    return (
                      <div key={column.kind} className={styles.contrastCol} data-record-kind={column.kind}>
                        <span className={styles.contrastLabel}>
                          {pick(lang, column.ko, column.en)}
                          {rows.length > 0 ? <span className={styles.contrastCount}>{rows.length}</span> : null}
                        </span>
                        <span className={styles.contrastHint}>{pick(lang, column.hintKo, column.hintEn)}</span>
                        {rows.length > 0 ? (
                          <ol className={styles.timelineList}>
                            {rows.map((row) => {
                              const title =
                                (row.translatedLang === lang ? row.translatedTitle : undefined) ??
                                translated.get(`${row.id}:title`) ??
                                row.title;
                              const summary = row.summary
                                ? ((row.translatedLang === lang ? row.translatedSummary : undefined) ??
                                  translated.get(`${row.id}:summary`) ??
                                  row.summary)
                                : "";
                              const original = title.trim() === row.title.trim() ? "" : row.title;
                              return (
                                <li key={row.id} className={styles.timelineItem} data-record-url={row.url}>
                                  <span className={styles.timelineMeta}>
                                    {row.byMinistry ? (
                                      <span className={styles.kindChip}>{pick(lang, "부처 발표", "Ministry release")}</span>
                                    ) : null}
                                    {row.source} · {recordDay(row.at, lang, now)}
                                  </span>
                                  <a href={row.url} target="_blank" rel="noopener noreferrer" className={styles.timelineLink}>
                                    {title}
                                  </a>
                                  {original ? <span className={styles.recordOriginal}>{original}</span> : null}
                                  {summary ? <p className={styles.recordSummary}>{summary}</p> : null}
                                  <a
                                    href={row.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={styles.recordSource}
                                  >
                                    {pick(lang, "원문 열기", "Open source")} <span aria-hidden="true">↗</span>
                                  </a>
                                </li>
                              );
                            })}
                          </ol>
                        ) : (
                          <p className={styles.contrastEmpty}>
                            {searchState === "loading" || feedState === "loading"
                              ? pick(lang, "이름으로 뉴스를 찾는 중이다.", "Searching news by name.")
                              : searchState === "failed" && feedState === "failed"
                                ? pick(lang, "뉴스를 받지 못해 확인하지 못했다.", "News did not load.")
                                : searchState === "ok"
                                  ? pick(
                                      lang,
                                      column.kind === "statement"
                                        ? "이름으로 찾은 뉴스 가운데 이 사람이 직접 말한 것으로 확인되는 기사를 찾지 못했다."
                                        : "이름으로 찾은 뉴스 가운데 이 사람의 행동으로 확인되는 기사를 찾지 못했다.",
                                      column.kind === "statement"
                                        ? "No article found by name where this person is the one speaking."
                                        : "No article found by name where this person is the one acting.",
                                    )
                                  : feedState === "failed"
                                    ? pick(lang, "속보·문서를 받지 못해 확인하지 못했다.", "News and documents did not load.")
                                    : pick(lang, column.emptyKo, column.emptyEn)}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className={styles.dossierBlock} aria-labelledby="dossier-change-title" data-dossier-change>
                <h3 id="dossier-change-title" className={styles.dossierHead}>
                  {pick(lang, "직전 인사 대비", "Against the last appointment")}
                </h3>
                <dl className={styles.changeTable}>
                  {dossier.change.rows.map((row) => (
                    <div key={`${row.label.ko}`} className={styles.changeRow}>
                      <dt>{lang === "ko" ? row.label.ko : row.label.en}</dt>
                      <dd>{lang === "ko" ? row.value.ko : row.value.en}</dd>
                    </div>
                  ))}
                </dl>
                <p className={styles.changeNote}>{lang === "ko" ? dossier.change.note.ko : dossier.change.note.en}</p>
              </section>

              <section className={styles.dossierBlock} aria-labelledby="dossier-links-title" data-dossier-links>
                <h3 id="dossier-links-title" className={styles.dossierHead}>
                  {pick(lang, "연결 인물", "Linked people")}
                </h3>
                {dossier.peers.length > 0 ? (
                  <p className={styles.linkRow}>
                    <span className={styles.linkLabel}>{pick(lang, "같은 나라", "Same country")}</span>
                    {dossier.peers.map((peer) => (
                      <a
                        key={peer.id}
                        href={leaderPanelHref(peer.id)}
                        className={styles.personChip}
                        onClick={(event) => {
                          if (!onSelect || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                          event.preventDefault();
                          onSelect(peer.id);
                        }}
                      >
                        {lang === "ko" ? peer.nameKo : peer.nameEn}
                      </a>
                    ))}
                  </p>
                ) : null}
                {dossier.counterpart && counterpartName ? (
                  <p className={styles.linkRow}>
                    <span className={styles.linkLabel}>{pick(lang, "상대국", "Counterpart")}</span>
                    {dossier.counterpart.leaders.map((row) => {
                      const latestAt = dossier.counterpart?.latest.get(row.id) ?? null;
                      return (
                        <a
                          key={row.id}
                          href={leaderPanelHref(row.id)}
                          className={styles.personChip}
                          onClick={(event) => {
                            if (!onSelect || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                            event.preventDefault();
                            onSelect(row.id);
                          }}
                        >
                          {lang === "ko" ? row.nameKo : row.nameEn}
                          {latestAt ? <span className={styles.chipMeta}>{timeAgo(latestAt, lang, now)}</span> : null}
                        </a>
                      );
                    })}
                    <span className={styles.counterpartNote}>
                      {pick(
                        lang,
                        `${counterpartName.nameKo} 쪽 카운터파트다. 이름을 누르면 그 사람의 보고서가 열린다.`,
                        `Counterparts in ${counterpartName.nameEn}. Open one to see that person's file.`,
                      )}
                    </span>
                  </p>
                ) : null}
              </section>

              <dl className={styles.meta}>
                <div className={styles.metaRow}>
                  <dt>{pick(lang, "취임", "In office since")}</dt>
                  <dd>{dateLabel(leader.since, lang, lang === "ko" ? leader.sinceDisplayKo : leader.sinceDisplayEn)}</dd>
                </div>
                {leader.predecessor ? (
                  <div className={styles.metaRow}>
                    <dt>{pick(lang, "전임", "Predecessor")}</dt>
                    <dd>
                      {lang === "ko" ? leader.predecessor.nameKo : leader.predecessor.nameEn}
                      {" · "}
                      {dateLabel(leader.predecessor.endedAt, lang)}
                      {leader.predecessor.reasonKo ? ` · ${lang === "ko" ? leader.predecessor.reasonKo : (leader.predecessor.reasonEn ?? "")}` : ""}
                    </dd>
                  </div>
                ) : null}
                <div className={styles.metaRow}>
                  <dt>{pick(lang, "상태", "Status")}</dt>
                  <dd>
                    {leader.vacant
                      ? pick(lang, "공석. 직무대행 이름은 공개되지 않았다.", "Vacant. The acting chief has not been named.")
                      : leader.acting
                        ? pick(lang, "직무대행", "Acting")
                        : badge === "new"
                          ? pick(lang, "최근 취임", "Took office recently")
                          : pick(lang, "재임 중", "In office")}
                  </dd>
                </div>
              </dl>

              {leader.pending ? (
                <section className={styles.noteBlock} data-pending>
                  <h3>
                    {pick(lang, "후임 내정", "Successor named")}: {lang === "ko" ? leader.pending.nameKo : leader.pending.nameEn}
                  </h3>
                  <p>{lang === "ko" ? leader.pending.noteKo : leader.pending.noteEn}</p>
                </section>
              ) : null}

              {leader.watch ? (
                <section className={styles.noteBlock}>
                  <h3>
                    {pick(lang, "지켜볼 움직임", "To watch")} · {leader.watch.date}
                  </h3>
                  <p>{lang === "ko" ? leader.watch.ko : leader.watch.en}</p>
                </section>
              ) : null}

              <p className={styles.summary}>{lang === "ko" ? leader.summaryKo : leader.summaryEn}</p>

              {leader.wikiUrl ? (
                <a className={styles.wikiLink} href={leader.wikiUrl} target="_blank" rel="noopener noreferrer">
                  {pick(lang, "위키백과에서 보기", "Open on Wikipedia")} <span aria-hidden="true">↗</span>
                </a>
              ) : null}
            </>
          ) : expert ? (
            <p className={styles.summary}>{lang === "ko" ? expert.focusKo : expert.focusEn}</p>
          ) : null}

          {leader && reports && (reports.byName.length > 0 || reports.byCountry.length > 0) ? (
            <section className={styles.timeline} aria-labelledby="reports-title" data-person-reports>
              <h3 id="reports-title" className={styles.timelineTitle}>
                {pick(lang, "근거 보고서", "Supporting reports")}
              </h3>
              <ol className={styles.timelineList}>
                {[...reports.byName.map((item) => ({ item, byName: true })), ...reports.byCountry.map((item) => ({ item, byName: false }))].map(({ item, byName }) => (
                  <li key={item.id} className={styles.timelineItem}>
                    <span className={styles.timelineMeta}>
                      <span className={styles.kindChip}>
                        {item.origin === "think-tank" ? pick(lang, "연구기관 분석", "Think-tank analysis") : pick(lang, "보고서", "Report")}
                      </span>
                      {item.source} · {timeAgo(item.at, lang, now)}
                      {byName ? null : <span className={styles.viaPost}>{pick(lang, "나라 단위", "country-level")}</span>}
                    </span>
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className={styles.timelineLink}>
                      {item.title}
                    </a>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <section className={styles.timeline} aria-labelledby="timeline-title">
            <h3 id="timeline-title" className={styles.timelineTitle}>
              {pick(lang, "최근 언급", "Recent mentions")}
              {mentions ? (
                <span className={styles.timelineCount}>
                  {expert
                    ? `${pick(lang, "보고서", "Reports")} ${mentions.reportCount}`
                    : `${pick(lang, "속보", "News")} ${mentions.newsCount} · ${pick(lang, "문서", "Docs")} ${mentions.docCount}`}
                </span>
              ) : null}
            </h3>
            {mentions && mentions.mentions.length > 0 ? (
              <ol className={styles.timelineList}>
                {mentions.mentions.map((mention) => (
                  <li key={`${mention.item.kind}-${mention.item.id}-${mention.item.url}`} className={styles.timelineItem}>
                    <span className={styles.timelineMeta}>
                      <span className={styles.kindChip}>{mention.item.kind === "news" ? pick(lang, "속보", "News") : mention.item.kind === "report" ? pick(lang, "보고서", "Report") : pick(lang, "문서", "Doc")}</span>
                      {mention.item.source} · {timeAgo(mention.item.at, lang, now)}
                      {mention.via === "post" ? <span className={styles.viaPost}>{pick(lang, "직책 언급", "post named")}</span> : null}
                    </span>
                    <a href={mention.item.url} target="_blank" rel="noopener noreferrer" className={styles.timelineLink}>
                      {mention.item.title}
                    </a>
                  </li>
                ))}
              </ol>
            ) : (
              <p className={styles.empty}>
                {expert
                  ? pick(lang, "최근 1년 안에 갱신된 인사·조직 동향 보고서가 없거나 아직 받지 못했습니다.", "No personnel or organization report was updated in the last year, or it has not loaded.")
                  : pick(lang, "최근 속보·공식문서에서 이 이름이나 직책이 잡히지 않았습니다.", "No recent news or official document names this person or post.")}
              </p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
