"use client";

import { useEffect, useRef } from "react";
import { badgeOf } from "@/lib/leadership/trends";
import { LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS } from "@/data/leadership";
import { dateLabel, timeAgo } from "@/lib/leadership/feed";
import type { ExpertVoice, Leader, LeaderMentions } from "@/lib/leadership/types";
import styles from "./LeadershipDirectory.module.css";

/**
 * 인물 카드를 눌렀을 때 열리는 칸.
 *
 * 왼쪽은 신상(직책·취임일·전임자·후임 내정), 오른쪽은 이 사람을 다룬 속보·문서 목록이다.
 * 화면 폭이 좁으면 전체 화면으로 바뀐다.
 */

function pick(lang: "ko" | "en", ko: string, en: string): string {
  return lang === "ko" ? ko : en;
}

function initials(name: string): string {
  if (/[가-힣]/.test(name)) return name.trim().slice(0, 1);
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
}

export function PersonPanel({
  lang,
  now,
  leader,
  expert,
  mentions,
  onClose,
}: {
  lang: "ko" | "en";
  now: number;
  leader: Leader | null;
  expert: ExpertVoice | null;
  mentions: LeaderMentions | null;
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

  const badge = leader ? badgeOf(leader, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS) : null;
  const title = leader ? (lang === "ko" ? leader.titleKo : leader.titleEn) : expert ? (lang === "ko" ? expert.orgKo : expert.orgEn) : "";
  // 영어 화면에 원어 이름(한글)을 그대로 두면 읽지 못한다. 한국어 화면에서만 영어 이름을 덧붙인다.
  const subtitle = leader ? (lang === "ko" ? leader.nameEn : "") : expert ? (lang === "ko" ? expert.nameEn : "") : "";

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
              {expert ? pick(lang, "전문가 발언", "Expert voice") : pick(lang, "조직도 인물", "Org chart")}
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

          {leader ? (
            <>
              <dl className={styles.meta}>
                <div className={styles.metaRow}>
                  <dt>{pick(lang, "취임", "In office since")}</dt>
                  <dd>
                    {dateLabel(leader.since, lang, lang === "ko" ? leader.sinceDisplayKo : leader.sinceDisplayEn)}
                  </dd>
                </div>
                {leader.predecessor ? (
                  <div className={styles.metaRow}>
                    <dt>{pick(lang, "전임", "Predecessor")}</dt>
                    <dd>
                      {lang === "ko" ? leader.predecessor.nameKo : leader.predecessor.nameEn}
                      {" · "}
                      {dateLabel(leader.predecessor.endedAt, lang)}
                      {leader.predecessor.reasonKo
                        ? ` · ${lang === "ko" ? leader.predecessor.reasonKo : leader.predecessor.reasonEn}`
                        : ""}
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

              {leader.update ? (
                <section className={styles.noteBlock}>
                  <h3>
                    {pick(lang, "최근 변동", "Recent change")} · {leader.update.date}
                  </h3>
                  <p>{lang === "ko" ? leader.update.ko : leader.update.en}</p>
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

          <section className={styles.timeline} aria-labelledby="timeline-title">
            <h3 id="timeline-title" className={styles.timelineTitle}>
              {pick(lang, "최근 언급", "Recent mentions")}
              {mentions ? (
                <span className={styles.timelineCount}>
                  {pick(lang, "속보", "News")} {mentions.newsCount} · {pick(lang, "문서", "Docs")} {mentions.docCount}
                </span>
              ) : null}
            </h3>
            {mentions && mentions.mentions.length > 0 ? (
              <ol className={styles.timelineList}>
                {mentions.mentions.map((mention) => (
                  <li key={`${mention.item.kind}-${mention.item.id}-${mention.item.url}`} className={styles.timelineItem}>
                    <span className={styles.timelineMeta}>
                      <span className={styles.kindChip}>
                        {mention.item.kind === "news" ? pick(lang, "속보", "News") : pick(lang, "문서", "Doc")}
                      </span>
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
                {pick(
                  lang,
                  "최근 속보·공식문서에서 이 이름이나 직책이 잡히지 않았습니다.",
                  "No recent news or official document names this person or post.",
                )}
              </p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
