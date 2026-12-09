"use client";

import { useEffect, useMemo, useRef } from "react";
import { badgeOf } from "@/lib/leadership/trends";
import { COUNTRIES, LEADERS, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS } from "@/data/leadership";
import { dateLabel, timeAgo } from "@/lib/leadership/feed";
import { CONTRAST_DAYS, shortDay, buildPersonDossier, COUNTERPART_COUNTRY } from "@/lib/leadership/dossier";
import { leaderPanelHref } from "@/lib/leadership/leaderIndex";
import { useCountrySignals } from "@/lib/leadership/useCountrySignals";
import type { ExpertVoice, Leader, LeaderMentions } from "@/lib/leadership/types";
import styles from "./LeadershipDirectory.module.css";

/**
 * 인물 카드를 눌렀을 때 열리는 칸.
 *
 * 맨 위에 정밀 보고서 네 칸이 온다: 핵심 요약과 미확인, 말과 행동 대조,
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

const ACTION_LABEL: Record<string, { ko: string; en: string }> = {
  aircraft: { ko: "항적", en: "Air" },
  exercise: { ko: "훈련", en: "Drill" },
  strike: { ko: "해상", en: "Sea" },
  drone: { ko: "공습", en: "Strike" },
};

export function PersonPanel({
  lang,
  now,
  leader,
  expert,
  mentions,
  mentionsById,
  feedState,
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
  /** 속보·공식문서 수신 상태. 못 받았으면 "없다"고 단정하지 않는다 */
  feedState?: "loading" | "ok" | "failed";
  /** 칸을 닫지 않고 다른 사람의 보고서로 넘어간다. 없으면 새 화면으로 연다 */
  onSelect?: (leaderId: string) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = "leadership-person-title";
  const { signals, state: signalState } = useCountrySignals(leader?.country ?? null);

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
            signals,
            signalState,
            feedState: feedState ?? "ok",
            now,
          })
        : null,
    [leader, mentions, mentionsById, signals, signalState, feedState, now],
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

              <section className={styles.dossierBlock} aria-labelledby="dossier-contrast-title" data-dossier-contrast>
                <h3 id="dossier-contrast-title" className={styles.dossierHead}>
                  {pick(lang, "말과 행동 대조", "Words against movement")}
                  <span className={styles.dossierHeadNote}>{pick(lang, `최근 ${CONTRAST_DAYS}일`, `Last ${CONTRAST_DAYS} days`)}</span>
                </h3>
                <div className={styles.contrastCols}>
                  <div className={styles.contrastCol}>
                    <span className={styles.contrastLabel}>{pick(lang, "발언·문서", "Words")}</span>
                    {dossier.statements.length > 0 ? (
                      <ul className={styles.contrastList}>
                        {dossier.statements.map((statement) => (
                          <li key={statement.id}>
                            <a href={statement.url} target="_blank" rel="noopener noreferrer" className={styles.contrastLink}>
                              {statement.title}
                            </a>
                            <span className={styles.contrastMeta}>
                              <span className={styles.kindChip}>{statement.kind === "doc" ? pick(lang, "문서", "Doc") : pick(lang, "보도", "News")}</span>
                              {statement.source} · {shortDay(statement.at, lang)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className={styles.contrastEmpty}>
                        {feedState === "failed"
                          ? pick(lang, "속보·문서를 받지 못해 확인하지 못했다.", "News and documents did not load.")
                          : feedState === "loading"
                            ? pick(lang, "속보·문서를 받는 중이다.", "Loading news and documents.")
                            : pick(lang, "최근 30일 안에 이 사람이 나온 문서·보도가 없다.", "Nothing naming this person in the last 30 days.")}
                      </p>
                    )}
                  </div>
                  <div className={styles.contrastCol}>
                    <span className={styles.contrastLabel}>{pick(lang, "물리 움직임", "Movement")}</span>
                    {signalState === "loading" ? (
                      <p className={styles.contrastEmpty}>{pick(lang, "군사·해상 동향을 받는 중이다.", "Loading military and maritime feeds.")}</p>
                    ) : dossier.actions.length > 0 ? (
                      <ul className={styles.contrastList}>
                        {dossier.actions.map((action) => {
                          const meta = lang === "ko" ? action.meta.ko : action.meta.en;
                          const head = lang === "ko" ? action.title.ko : action.title.en;
                          return (
                            <li key={action.id}>
                              {action.url ? (
                                <a
                                  href={action.url}
                                  target={action.url.startsWith("/") ? undefined : "_blank"}
                                  rel={action.url.startsWith("/") ? undefined : "noopener noreferrer"}
                                  className={styles.contrastLink}
                                >
                                  {head}
                                </a>
                              ) : (
                                <span className={styles.contrastStrong}>{head}</span>
                              )}
                              <span className={styles.contrastMeta}>
                                <span className={styles.actionKind}>{lang === "ko" ? ACTION_LABEL[action.kind].ko : ACTION_LABEL[action.kind].en}</span>
                                {meta}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className={styles.contrastEmpty}>
                        {signalState === "failed"
                          ? pick(lang, "군사·해상 동향을 받지 못해 확인하지 못했다.", "Military and maritime feeds did not load.")
                          : pick(lang, "최근 30일 안에 이 나라가 얽힌 군사·해상 움직임이 자료에 없다.", "No military or maritime movement tied to this country in the last 30 days.")}
                      </p>
                    )}
                  </div>
                </div>
                {signalState === "loading" || feedState === "loading" ? null : (
                  <p className={styles.verdict} data-contrast-status={dossier.contrast.status}>
                    <strong>{pick(lang, "대조 결과", "Comparison")}</strong> {lang === "ko" ? dossier.contrast.verdict.ko : dossier.contrast.verdict.en}
                  </p>
                )}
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
                      <span className={styles.kindChip}>{mention.item.kind === "news" ? pick(lang, "속보", "News") : pick(lang, "문서", "Doc")}</span>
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
                {pick(lang, "최근 속보·공식문서에서 이 이름이나 직책이 잡히지 않았습니다.", "No recent news or official document names this person or post.")}
              </p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
