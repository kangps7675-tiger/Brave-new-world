"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ExitLinks } from "@/components/nav/ExitLinks";
import { COUNTRIES, COUNTRY_ORDER, EXPERT_VOICES, LEADERS, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS, REGIONS } from "@/data/leadership";
import { dateLabel, docsToFeedItems, newsToFeedItems, reportsToFeedItems, timeAgo } from "@/lib/leadership/feed";
import type { LatestState } from "@/lib/leadership/latestNews";
import { reportsForLeader } from "@/lib/leadership/reportMatch";
import type { ReportRow } from "@/lib/leadership/reportParse";
import {
  badgeOf,
  buildExpertMentions,
  buildLeaderMentions,
  groupOfRole,
  rankMoving,
  recentChanges,
  type LeaderBadge,
} from "@/lib/leadership/trends";
import type { CountryId, Leader, LeaderMentions, LeadershipFeedItem, RegionId } from "@/lib/leadership/types";
import { NAV_EXIT_GROUP_LABEL, GLOBE_ENTER_HREF } from "@/lib/navExits";
import { publishLandingLanguage, useLandingLanguage } from "@/lib/landingLanguage";
import { recentDocsQuery } from "@/lib/officialDocs/docWindows";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import type { NewsStreamPayload } from "@/lib/news/types";
import { KeyEnvoysCard } from "./KeyEnvoysCard";
import { PersonPanel } from "./PersonPanel";
import styles from "./LeadershipDirectory.module.css";
import { fetchSettledNewsStream } from "@/lib/news/newsPendingRetry";

/**
 * `/leadership` — 주요국 조직도 및 인물동향 (안보·외교 수뇌부 조직도와 인사 동향).
 *
 * 조직도는 나라별로 네 파트(행정부·외교부·국방부·정보부처)로 나눈다.
 * 동향은 지구본이 이미 받는 속보·공식문서를 이름과 직책으로 붙여 만든다. 새로 수집하지 않는다.
 * 인물 정보는 2026-12-09에 대조한 `src/data/leadership.ts`가 유일한 출처다.
 */

type ReportsPayload = { reports: ReportRow[]; sources: { id: string; ok: boolean; count: number; error?: string }[] };

type TrendTab = "all" | "admin" | "command" | "expert";
type PartId = "admin" | "foreign" | "defense" | "intel";

const PARTS: readonly PartId[] = ["admin", "foreign", "defense", "intel"];

const PART_LABEL: Record<PartId, { ko: string; en: string }> = {
  admin: { ko: "행정부", en: "Executive" },
  foreign: { ko: "외교부", en: "Foreign affairs" },
  defense: { ko: "국방부", en: "Defense" },
  intel: { ko: "정보부처", en: "Intelligence" },
};

function partOf(leader: Leader): PartId {
  if (leader.role === "foreign") return "foreign";
  if (leader.role === "defense") return "defense";
  if (leader.role === "intel" || leader.role === "security") return "intel";
  return "admin";
}

function pick(lang: "ko" | "en", ko: string, en: string): string {
  return lang === "ko" ? ko : en;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (/[가-힣]/.test(name)) return name.trim().slice(0, 1);
  return parts.slice(0, 2).map((p) => p[0]).join("").toUpperCase();
}

function Avatar({ src, name, large }: { src?: string; name: string; large?: boolean }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className={`${styles.avatar} ${large ? styles.avatarLg : ""}`} aria-hidden="true">
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : (
        <span className={styles.avatarFallback}>{initials(name)}</span>
      )}
    </span>
  );
}

function badgeLabel(badge: LeaderBadge, leader: Leader, lang: "ko" | "en"): string | null {
  if (leader.vacant) return null;
  if (leader.acting) return pick(lang, "직무대행", "Acting");
  switch (badge) {
    case "new":
      return pick(lang, "신임", "New");
    case "update":
      return pick(lang, "변동", "Updated");
    case "pending":
      return pick(lang, "교체 예정", "Nominee");
    default:
      return null;
  }
}

function titleOf(leader: Leader, lang: "ko" | "en"): string {
  return lang === "ko" ? leader.titleKo : leader.titleEn;
}

function nameOf(leader: Leader, lang: "ko" | "en"): string {
  return leader.vacant ? pick(lang, "공석", "Vacant") : lang === "ko" ? leader.nameKo : leader.nameEn;
}

/** 인물 칸을 바로 열 주소의 `leader` 값. 모르는 값이면 null */
function leaderIdFromLocation(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const id = new URLSearchParams(window.location.search).get("leader");
    if (!id) return null;
    return LEADERS.some((l) => l.id === id) || EXPERT_VOICES.some((e) => e.id === id) ? id : null;
  } catch {
    return null;
  }
}

export function LeadershipDirectory({
  initialLeaderId = null,
}: {
  /** 중·러·이·북 감시 창에서 인물을 눌러 들어올 때 그 인물 id — 주소에 `?leader=`가 없어도 바로 연다 */
  initialLeaderId?: string | null;
} = {}) {
  const lang = useLandingLanguage();
  const [region, setRegion] = useState<RegionId | "all">("all");
  const [country, setCountry] = useState<CountryId>("us");
  const [tab, setTab] = useState<TrendTab>("all");
  const [recentOnly, setRecentOnly] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [news, setNews] = useState<NewsStreamPayload | null>(null);
  const [docs, setDocs] = useState<PolledDoc[]>([]);
  const [reports, setReports] = useState<ReportsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  /** 인물마다 이름으로 따로 찾은 가장 최근 발언·동향(기간 제한 없음) */
  const [latestById, setLatestById] = useState<Record<string, LatestState>>({});
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    const [newsResult, docsResult, reportsResult] = await Promise.allSettled([
      fetchSettledNewsStream<NewsStreamPayload>(`/api/news-stream?lang=${lang}`),
      fetch(recentDocsQuery(30) + "&limit=200", { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<{ docs?: PolledDoc[] }>) : Promise.reject(new Error(String(r.status))),
      ),
      fetch("/api/leadership-reports", { cache: "no-store" }).then((r) =>
        r.ok ? (r.json() as Promise<ReportsPayload>) : Promise.reject(new Error(String(r.status))),
      ),
    ]);
    if (reportsResult.status === "fulfilled" && Array.isArray(reportsResult.value.reports)) setReports(reportsResult.value);
    if (newsResult.status === "fulfilled") setNews(newsResult.value);
    if (docsResult.status === "fulfilled" && Array.isArray(docsResult.value.docs)) setDocs(docsResult.value.docs);
    setFailed(newsResult.status === "rejected" && docsResult.status === "rejected");
    setLoading(false);
    setNow(Date.now());
  }, [lang]);

  useEffect(() => {
    void load();
    const poll = setInterval(() => void load(), 5 * 60_000);
    const tick = setInterval(() => setNow(Date.now()), 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  useEffect(() => {
    if (!selected || !LEADERS.some((l) => l.id === selected) || latestById[selected]) return;
    const id = selected;
    setLatestById((prev) => ({ ...prev, [id]: { state: "loading", statement: null, activity: null } }));
    fetch(`/api/leadership-latest?id=${encodeURIComponent(id)}&lang=${lang}`, { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<LatestState>) : Promise.reject(new Error(String(r.status)))))
      .then((value) => setLatestById((prev) => ({ ...prev, [id]: value })))
      // 못 받은 결과는 남기지 않아 칸을 다시 열면 다시 시도한다
      .catch(() => setLatestById((prev) => ({ ...prev, [id]: { state: "failed", statement: null, activity: null } })));
  }, [selected, latestById, lang]);

  /**
   * `?leader=trump` — 하단 뉴스 창의 인물 뱃지와 인사 교체 줄이 이 주소로 들어온다.
   * 그 사람의 칸을 바로 열고, 아래 조직도도 그 나라로 맞춰 둔다.
   */
  useEffect(() => {
    const id = initialLeaderId && LEADERS.some((l) => l.id === initialLeaderId) ? initialLeaderId : leaderIdFromLocation();
    if (!id) return;
    const leader = LEADERS.find((l) => l.id === id);
    if (leader) {
      setRegion("all");
      setCountry(leader.country);
    }
    setSelected(id);
  }, [initialLeaderId]);

  /**
   * 칸 안에서 연결 인물을 누르면 그 사람으로 갈아 끼운다.
   * 화면을 새로 열지 않고, 주소도 같이 맞춰 새로고침해도 같은 사람이 열리게 둔다.
   */
  const openPerson = useCallback((id: string) => {
    setSelected(id);
    const leader = LEADERS.find((l) => l.id === id);
    if (leader) {
      setRegion("all");
      setCountry(leader.country);
    }
    if (typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("leader", id);
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // 주소를 고치지 못해도 칸은 바뀐다
    }
  }, []);

  /** 칸을 닫으면 주소에 남은 `leader`도 지운다 — 새로고침해도 다시 열리지 않게 */
  const closePanel = useCallback(() => {
    setSelected(null);
    if (typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      if (!url.searchParams.has("leader")) return;
      url.searchParams.delete("leader");
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // 주소를 읽지 못해도 칸은 닿는다
    }
  }, []);

  const items = useMemo<LeadershipFeedItem[]>(
    () => [...newsToFeedItems(news, lang), ...docsToFeedItems(docs, lang)],
    [news, docs, lang],
  );

  const leaderMentions = useMemo(() => buildLeaderMentions(LEADERS, items, now), [items, now]);
  const reportItems = useMemo(() => reportsToFeedItems(reports?.reports ?? null), [reports]);
  const expertMentions = useMemo(() => buildExpertMentions(EXPERT_VOICES, reportItems, now), [reportItems, now]);
  const missingSources = (reports?.sources ?? []).filter((row) => !row.ok);
  const mentionById = useMemo(() => {
    const map = new Map<string, LeaderMentions>();
    for (const row of [...leaderMentions, ...expertMentions]) map.set(row.leaderId, row);
    return map;
  }, [leaderMentions, expertMentions]);

  const moving = useMemo(() => {
    if (tab === "expert") return rankMoving(expertMentions, 6);
    const pool =
      tab === "all"
        ? leaderMentions
        : leaderMentions.filter((row) => {
            const leader = LEADERS.find((l) => l.id === row.leaderId);
            return leader ? groupOfRole(leader.role) === tab : false;
          });
    return rankMoving(pool, 6);
  }, [tab, leaderMentions, expertMentions]);

  const recentFeed = useMemo(() => {
    const source = tab === "expert" ? expertMentions : moving;
    const seen = new Set<string>();
    const rows: { item: LeadershipFeedItem; who: string }[] = [];
    const all = [...source]
      .flatMap((row) => row.mentions.map((mention) => ({ mention, rowId: row.leaderId })))
      .sort((a, b) => Date.parse(b.mention.item.at) - Date.parse(a.mention.item.at));
    for (const { mention, rowId } of all) {
      if (seen.has(mention.item.url)) continue;
      seen.add(mention.item.url);
      const leader = LEADERS.find((l) => l.id === rowId);
      const expert = EXPERT_VOICES.find((e) => e.id === rowId);
      const who = leader ? nameOf(leader, lang) : expert ? (lang === "ko" ? expert.nameKo : expert.nameEn) : "";
      rows.push({ item: mention.item, who });
      if (rows.length >= 6) break;
    }
    return rows;
  }, [tab, moving, expertMentions, lang]);

  const countryMeta = COUNTRIES.find((c) => c.id === country) ?? COUNTRIES[0];
  const countryLeaders = useMemo(
    () =>
      LEADERS.filter((l) => l.country === country).sort((a, b) => {
        if (a.tier !== b.tier) return a.tier - b.tier;
        const order = PARTS.indexOf(partOf(a)) - PARTS.indexOf(partOf(b));
        if (order !== 0) return order;
        return Date.parse(b.since) - Date.parse(a.since);
      }),
    [country],
  );

  const changes = useMemo(() => recentChanges(LEADERS, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS), []);
  const recentIdSet = useMemo(() => new Set(changes.map((c) => c.leader.id)), [changes]);
  const countryChanges = changes.filter((c) => c.leader.country === country);
  const visibleCount = countryLeaders.length;
  const highlighted = countryLeaders.filter((l) => recentIdSet.has(l.id)).length;

  const selectedLeader = selected ? LEADERS.find((l) => l.id === selected) ?? null : null;
  const selectedExpert = selected ? EXPERT_VOICES.find((e) => e.id === selected) ?? null : null;
  const selectedMentions = selected ? mentionById.get(selected) ?? null : null;

  const tabLabel: Record<TrendTab, { ko: string; en: string }> = {
    all: { ko: "전체", en: "All" },
    admin: { ko: "행정·외교", en: "Executive" },
    command: { ko: "군·정보 수뇌부", en: "Military and intelligence" },
    expert: { ko: "동향 보고서", en: "Reports" },
  };

  return (
    <main className={styles.page} data-leadership-page>
      <div className={styles.wrap}>
        <nav aria-label={NAV_EXIT_GROUP_LABEL.leadership[lang]} className={styles.topbar}>
          <Link href={GLOBE_ENTER_HREF} className={`${styles.crumbLink} ${styles.backBtn}`} data-back-to-globe>
            <span aria-hidden="true">← </span>
            {pick(lang, "지구본으로 돌아가기", "Back to globe")}
          </Link>
          <span aria-hidden="true" className={styles.slash}>
            /
          </span>
          <span className={styles.crumbNow}>{pick(lang, "주요국 조직도 및 인물동향", "Org chart & people watch")}</span>
          <span className={styles.topbarRule} aria-hidden="true" />
          <ExitLinks screen="leadership" lang={lang} linkClassName={styles.crumbLink} />
          <span className={styles.spacer} />
          <span className={styles.langGroup} role="group" aria-label={pick(lang, "화면 언어", "Screen language")}>
            <button
              type="button"
              className={`${styles.langBtn} ${lang === "ko" ? styles.langOn : ""}`}
              onClick={() => publishLandingLanguage("ko")}
              aria-pressed={lang === "ko"}
            >
              한국어
            </button>
            <button
              type="button"
              className={`${styles.langBtn} ${lang === "en" ? styles.langOn : ""}`}
              onClick={() => publishLandingLanguage("en")}
              aria-pressed={lang === "en"}
            >
              English
            </button>
          </span>
        </nav>

        <header className={styles.hero}>
          <p className={styles.kicker}>{pick(lang, "인물동향", "People watch")}</p>
          <h1 className={styles.title}>
            {pick(lang, "주요국 조직도 및 인물동향", "Org chart & people watch")}
          </h1>
          <p className={styles.lede}>
            {pick(
              lang,
              `${COUNTRIES.length}개국·기구의 수장과 외교·국방·정보 수뇌부를 한 장에 담았습니다. 유엔·IAEA·EU·OPEC·IMF·IMO 같은 국제기구는 「국제기구」 탭에 모았습니다. 카드를 누르면 그 사람을 다룬 최근 속보와 공식문서가 나옵니다.`,
              `Heads of state and government, foreign, defense and intelligence chiefs across ${COUNTRIES.length} countries and bodies. International organizations such as the UN, IAEA, EU, OPEC, IMF and IMO are gathered under the International organizations tab. Open a card to see recent coverage and official documents that name the person or the post.`,
            )}
          </p>
          <p className={styles.asOf}>
            {pick(
              lang,
              `현직 확인 ${LEADERSHIP_AS_OF} · ${LEADERS.length}명 · 최근 ${RECENT_CHANGE_DAYS}일 안 변동 ${changes.length}건`,
              `Verified ${LEADERSHIP_AS_OF} · ${LEADERS.length} people · ${changes.length} changes in the last ${RECENT_CHANGE_DAYS} days`,
            )}
          </p>
        </header>

        <div className={styles.section}>
          <KeyEnvoysCard lang={lang} items={items} feedState={loading ? "loading" : failed ? "failed" : "ok"} />
        </div>

        <section className={styles.section} aria-labelledby="moving-title">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="moving-title" className={styles.sectionTitle}>
                {pick(lang, "지금 움직이는 사람", "Moving now")}
              </h2>
              <p className={styles.hint}>
                {tab === "expert"
                  ? pick(
                      lang,
                      "미 의회조사국(CRS)의 공식 보고서와 세계 주요 연구기관의 글 중, 나라의 인사·지휘부·정부 조직을 다룬 것만 제목과 원문 링크로 모읍니다. 연구기관 글은 분석·논평이 섞여 있어 「연구기관 분석」으로 따로 표시합니다.",
                      "Official reports from the U.S. Congressional Research Service plus pieces from major think tanks that deal with a country's personnel, command or government structure. Titles and links only. Think-tank pieces mix analysis and opinion, so they are labelled separately.",
                    )
                  : pick(
                      lang,
                      "나라 구분 없이 전체에서, 속보와 공식문서에 이름이나 직책이 나온 횟수와 최근 시각으로 줄을 세웁니다.",
                      "Across all countries, ranked by how recently and how often the name or post appears in news and official documents.",
                    )}
              </p>
              {tab === "expert" && missingSources.length > 0 ? (
                <p className={styles.hint} data-report-missing>
                  {pick(
                    lang,
                    `받지 못한 곳: ${missingSources.map((row) => (row.error === "no_api_key" ? `${row.id}(열쇠 없음)` : row.id)).join(", ")}. 이 곳의 보고서는 아직 없는 것이 아니라 확인하지 못한 것입니다.`,
                    `Not loaded: ${missingSources.map((row) => (row.error === "no_api_key" ? `${row.id} (no key)` : row.id)).join(", ")}. Reports from these sources are unchecked, not absent.`,
                  )}
                </p>
              ) : null}
            </div>
            <div className={styles.tabs} role="tablist" aria-label={pick(lang, "동향 갈래", "Trend filter")}>
              {(Object.keys(tabLabel) as TrendTab[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={tab === key}
                  className={`${styles.tab} ${tab === key ? styles.tabOn : ""}`}
                  onClick={() => setTab(key)}
                >
                  {lang === "ko" ? tabLabel[key].ko : tabLabel[key].en}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className={styles.empty}>{pick(lang, "속보와 공식문서를 받는 중입니다.", "Loading news and official documents.")}</p>
          ) : moving.length === 0 ? (
            <p className={styles.empty}>
              {failed
                ? pick(lang, "속보·문서를 받지 못했습니다. 잠시 뒤 다시 시도합니다.", "News and documents did not load. Retrying shortly.")
                : pick(lang, "지금은 이 갈래에 잡힌 언급이 없습니다.", "No mentions in this filter right now.")}
            </p>
          ) : (
            <ul className={styles.rail}>
              {moving.map((row) => {
                const leader = LEADERS.find((l) => l.id === row.leaderId);
                const expert = EXPERT_VOICES.find((e) => e.id === row.leaderId);
                const name = leader ? nameOf(leader, lang) : expert ? (lang === "ko" ? expert.nameKo : expert.nameEn) : "";
                const role = leader
                  ? titleOf(leader, lang)
                  : expert
                    ? lang === "ko"
                      ? expert.orgKo
                      : expert.orgEn
                    : "";
                const latest = row.mentions[0]?.item;
                return (
                  <li key={row.leaderId}>
                    <button type="button" className={styles.trendCard} onClick={() => setSelected(row.leaderId)}>
                      <span className={styles.trendTop}>
                        <Avatar src={leader?.photo} name={name} />
                        <span className={styles.trendNames}>
                          <span className={styles.trendName}>{name}</span>
                          <span className={styles.trendRole}>{role}</span>
                        </span>
                        {expert ? <span className={styles.expertTag}>{pick(lang, "전문가", "Expert")}</span> : null}
                      </span>
                      <span className={styles.counts}>
                        {pick(lang, "속보", "News")} {row.newsCount} · {pick(lang, "문서", "Docs")} {row.docCount}
                      </span>
                      {latest ? (
                        <>
                          <span className={styles.headline}>{latest.title}</span>
                          <span className={styles.when}>{timeAgo(latest.at, lang, now)}</span>
                        </>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {recentFeed.length > 0 ? (
            <ul className={styles.feedList} aria-label={pick(lang, "최근 언급", "Recent mentions")}>
              {recentFeed.map(({ item, who }) => (
                <li key={`${item.kind}-${item.id}-${item.url}`} className={styles.feedItem}>
                  <span className={styles.kindChip}>{item.kind === "news" ? pick(lang, "속보", "News") : item.kind === "report" ? pick(lang, "보고서", "Report") : pick(lang, "문서", "Doc")}</span>
                  <span className={styles.feedBody}>
                    <a href={item.url} target="_blank" rel="noopener noreferrer" className={styles.feedTitle}>
                      {item.title}
                    </a>
                    <span className={styles.feedMeta}>
                      {who} · {item.source} · {timeAgo(item.at, lang, now)}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <section className={styles.section} aria-labelledby="chart-title">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="chart-title" className={styles.sectionTitle}>
                {pick(lang, "조직도", "Org chart")}
              </h2>
              <p className={styles.hint}>
                {countryMeta.region === "intl"
                  ? pick(
                      lang,
                      "국제기구는 사무국의 수장·부수장을 행정부 칸에, 대외·법률 부서를 외교부 칸에, 군사·안전 부서를 국방부 칸에, 감시·보안 부서를 정보부처 칸에 놓았습니다. 윗줄에 수장, 아래로 갈수록 실무 부서입니다.",
                      "For international bodies, the chief and deputies sit in the executive column, external and legal offices in foreign affairs, military and safety offices in defense, and monitoring or security offices in intelligence.",
                    )
                  : pick(
                      lang,
                      "행정부·외교부·국방부·정보부처 네 칸으로 나눴습니다. 윗줄에 국가원수와 정부 수반, 아래로 갈수록 실무 부처입니다.",
                      "Four columns: executive, foreign affairs, defense, intelligence. Heads of state and government sit at the top of each column, ministries below.",
                    )}
              </p>
            </div>
            <label className={styles.switch}>
              <input type="checkbox" checked={recentOnly} onChange={(e) => setRecentOnly(e.target.checked)} />
              <span>{pick(lang, "최근 교체만 보기", "Recent changes only")}</span>
            </label>
          </div>

          <div className={styles.regionTabs} role="tablist" aria-label={pick(lang, "지역 고르기", "Choose a region")}>
            <button
              type="button"
              role="tab"
              aria-selected={region === "all"}
              className={`${styles.regionTab} ${region === "all" ? styles.regionTabOn : ""}`}
              onClick={() => setRegion("all")}
            >
              {pick(lang, "전체", "All")}
            </button>
            {REGIONS.map((row) => (
              <button
                key={row.id}
                type="button"
                role="tab"
                aria-selected={region === row.id}
                className={`${styles.regionTab} ${region === row.id ? styles.regionTabOn : ""}`}
                onClick={() => {
                  setRegion(row.id);
                  const first = COUNTRY_ORDER.find((id) => COUNTRIES.find((c) => c.id === id)?.region === row.id);
                  if (first) setCountry(first);
                }}
              >
                {lang === "ko" ? row.nameKo : row.nameEn}
              </button>
            ))}
          </div>

          <div className={styles.countryTabs} role="tablist" aria-label={pick(lang, "나라 고르기", "Choose a country")}>
            {COUNTRY_ORDER.filter((id) => region === "all" || COUNTRIES.find((c) => c.id === id)?.region === region).map((id) => {
              const meta = COUNTRIES.find((c) => c.id === id);
              if (!meta) return null;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={country === id}
                  className={`${styles.countryTab} ${country === id ? styles.countryTabOn : ""}`}
                  onClick={() => setCountry(id)}
                >
                  {lang === "ko" ? meta.nameKo : meta.nameEn}
                </button>
              );
            })}
          </div>

          <div className={styles.countryHead}>
            <div className={styles.countryTitleRow}>
              <h3 className={styles.countryName}>{lang === "ko" ? countryMeta.nameKo : countryMeta.nameEn}</h3>
              {countryMeta.region === "intl" ? (
                <span className={styles.intlTag}>{pick(lang, "국제기구", "International organization")}</span>
              ) : null}
            </div>
            <p className={styles.countryLine}>{lang === "ko" ? countryMeta.lineKo : countryMeta.lineEn}</p>
            <p className={styles.countryStats}>
              {pick(lang, `${visibleCount}명`, `${visibleCount} people`)}
              {highlighted > 0 ? ` · ${pick(lang, `최근 변동 ${highlighted}명`, `${highlighted} recent changes`)}` : ""}
              {countryChanges.some((c) => c.kind === "pending") ? ` · ${pick(lang, "후임 내정 있음", "nominee pending")}` : ""}
            </p>
          </div>

          <div className={styles.parts}>
            {PARTS.map((part) => {
              const rows = countryLeaders.filter((l) => partOf(l) === part);
              if (rows.length === 0) return null;
              return (
                <section key={part} className={styles.part} aria-label={lang === "ko" ? PART_LABEL[part].ko : PART_LABEL[part].en}>
                  <h4 className={styles.partTitle}>
                    {lang === "ko" ? PART_LABEL[part].ko : PART_LABEL[part].en}
                    <span className={styles.partCount}>{rows.length}</span>
                  </h4>
                  <div className={styles.cards}>
                    {rows.map((leader) => {
                      const badge = badgeOf(leader, LEADERSHIP_AS_OF, RECENT_CHANGE_DAYS);
                      const label = badgeLabel(badge, leader, lang);
                      const dim = recentOnly && !recentIdSet.has(leader.id);
                      return (
                        <button
                          key={leader.id}
                          type="button"
                          className={`${styles.card} ${leader.tier === 0 ? styles.headCard : ""} ${dim ? styles.dim : ""}`}
                          onClick={() => setSelected(leader.id)}
                          data-leader-id={leader.id}
                        >
                          <span className={styles.cardHead}>
                            <Avatar src={leader.photo} name={nameOf(leader, lang)} large={leader.tier === 0} />
                            <span className={styles.cardNames}>
                              <span className={styles.cardName}>{nameOf(leader, lang)}</span>
                              <span className={styles.cardTitle}>{titleOf(leader, lang)}</span>
                            </span>
                          </span>
                          <span className={styles.cardFoot}>
                            <span className={styles.since}>
                              {pick(lang, "취임", "Since")}{" "}
                              {dateLabel(leader.since, lang, lang === "ko" ? leader.sinceDisplayKo : leader.sinceDisplayEn)}
                            </span>
                            {label ? (
                              <span
                                className={`${styles.badge} ${
                                  leader.acting || leader.vacant
                                    ? styles.badgeActing
                                    : badge === "new"
                                      ? styles.badgeNew
                                      : badge === "update"
                                        ? styles.badgeUpdate
                                        : styles.badgePending
                                }`}
                              >
                                {label}
                              </span>
                            ) : null}
                          </span>
                          {leader.vacant ? <span className={styles.vacantNote}>{pick(lang, "후임 발표 없음", "No successor named")}</span> : null}
                          {leader.predecessor && badge === "new" ? (
                            <span className={styles.prevNote}>
                              {pick(lang, "전임", "From")} {lang === "ko" ? leader.predecessor.nameKo : leader.predecessor.nameEn}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>

          <p className={styles.sourceLine}>
            {pick(lang, "대조한 곳", "Checked against")}:{" "}
            {countryMeta.sources.map((source, index) => (
              <span key={source.url}>
                {index > 0 ? " · " : ""}
                <a href={source.url} target="_blank" rel="noopener noreferrer">
                  {source.label}
                </a>
              </span>
            ))}
            . {pick(lang, "사진은 위키미디어 공용. 사진이 없거나 안 열리면 이니셜로 표시합니다.", "Photos from Wikimedia Commons. Missing or blocked photos fall back to initials.")}
          </p>
        </section>

        <section className={styles.section} aria-labelledby="changes-title">
          <h2 id="changes-title" className={styles.sectionTitle}>
            {pick(lang, "인물 교체 동향", "Recent changes")}
          </h2>
          <p className={styles.hint}>
            {pick(
              lang,
              `최근 ${RECENT_CHANGE_DAYS}일 안에 자리가 바뀌었거나 후임이 지명된 사람입니다. 오른쪽 날짜는 취임일 또는 지명일입니다.`,
              `Posts that changed hands, or where a successor has been named, in the last ${RECENT_CHANGE_DAYS} days.`,
            )}
          </p>
          <ul className={styles.changeList}>
            {changes.slice(0, 30).map((change) => {
              const leader = change.leader;
              const meta = COUNTRIES.find((c) => c.id === leader.country);
              return (
                <li key={`${leader.id}-${change.kind}`} className={styles.changeItem}>
                  <span className={styles.changeDate}>{dateLabel(change.date, lang)}</span>
                  <span className={styles.changeBody}>
                    <span className={styles.changeCountry}>{meta ? (lang === "ko" ? meta.nameKo : meta.nameEn) : ""}</span>
                    <button type="button" className={styles.changeLink} onClick={() => setSelected(leader.id)}>
                      {nameOf(leader, lang)}
                    </button>
                    <span className={styles.changeTitle}>{titleOf(leader, lang)}</span>
                    <span className={styles.changeWhat}>
                      {change.kind === "pending"
                        ? pick(
                            lang,
                            `후임 ${lang === "ko" ? leader.pending?.nameKo : leader.pending?.nameEn} 지명`,
                            `Nominee: ${leader.pending?.nameEn ?? ""}`,
                          )
                        : change.kind === "update"
                          ? lang === "ko"
                            ? (leader.update?.ko ?? "")
                            : (leader.update?.en ?? "")
                          : leader.vacant
                            ? pick(
                                lang,
                                `전임 ${lang === "ko" ? (leader.predecessor?.nameKo ?? "") : (leader.predecessor?.nameEn ?? "")}, 후임 없음`,
                                `Held by no one since ${leader.predecessor?.nameEn ?? "the last postholder"}`,
                              )
                            : leader.predecessor
                              ? pick(
                                  lang,
                                  `${lang === "ko" ? leader.predecessor.nameKo : leader.predecessor.nameEn}에서 교체`,
                                  `Succeeded ${leader.predecessor.nameEn}`,
                                )
                              : pick(lang, "새로 취임", "Took office")}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        <footer className={styles.footer}>
          <p>
            {pick(
              lang,
              `인물 정보는 위키백과와 각국 정부 발표를 ${LEADERSHIP_AS_OF}에 대조했습니다. 이후 인사가 바뀌면 카드와 날짜가 어긋날 수 있습니다.`,
              `People and dates were checked against Wikipedia and government releases on ${LEADERSHIP_AS_OF}. Later personnel changes may make a card or date stale.`,
            )}
          </p>
          <p>
            {pick(
              lang,
              "동향은 속보 제목과 공식문서 제목에 이름·직책이 나온 것만 셉니다. 동명이인이나 직책만 나온 기사가 섞일 수 있어, 카드의 근거 목록을 함께 보세요.",
              "Trends count only items whose title names the person or the post. Namesakes and post-only mentions can slip in, so check the source list on each card.",
            )}
          </p>
        </footer>
      </div>

      {selectedLeader || selectedExpert ? (
        <PersonPanel
          lang={lang}
          now={now}
          leader={selectedLeader}
          expert={selectedExpert}
          mentions={selectedMentions}
          mentionsById={mentionById}
          reports={selectedLeader ? reportsForLeader(selectedLeader, reportItems) : null}
          feedState={loading ? "loading" : failed ? "failed" : "ok"}
          latest={selected ? (latestById[selected] ?? null) : null}
          onSelect={openPerson}
          onClose={closePanel}
        />
      ) : null}
    </main>
  );
}
