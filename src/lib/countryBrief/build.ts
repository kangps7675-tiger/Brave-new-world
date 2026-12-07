import { ageLabel, buildKoreaBrief, FRESH_NEWS_MS, RECENT_DOC_MS } from "@/lib/insight/koreaBrief";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { docKey, scoreAxisDocs, scoreAxisNews } from "./match";
import { COUNTRY_PROFILE_BY_CODE, COUNTRY_BRIEF_PROFILES } from "./profiles";
import type {
  CountryAxisDef,
  CountryAxisResult,
  CountryBrief,
  CountryBriefDoc,
  CountryBriefInput,
  CountryBriefLang,
  CountryBriefNews,
  CountryBriefProfile,
  CountryCode,
} from "./types";
import { COUNTRY_CODES } from "./types";

/** 한 갈래에 화면에 싣는 소식 수 */
export const NEWS_PER_AXIS = 5;
/** 한 갈래에 화면에 싣는 공식 문서 수 */
export const DOCS_PER_AXIS = 3;
/** 자국 발표가 이보다 적으면 화면이 그 사실을 적는다 */
export const OWN_DOCS_ENOUGH = 3;
/** 한 갈래에서 같은 나라 문서가 차지할 수 있는 자리 */
export const MAX_DOCS_PER_ISSUER = 2;

export function isCountryCode(raw: unknown): raw is CountryCode {
  return typeof raw === "string" && (COUNTRY_CODES as readonly string[]).includes(raw);
}

export function countryName(code: CountryCode, lang: CountryBriefLang = "ko"): string {
  return COUNTRY_PROFILE_BY_CODE[code].name[lang];
}

function isHttp(url: unknown): url is string {
  return typeof url === "string" && /^https?:\/\//i.test(url);
}

function normTitle(title: string): string {
  return title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 40);
}

function ownDocsNote(shown: number, lang: CountryBriefLang): string | null {
  if (shown >= OWN_DOCS_ENOUGH) return null;
  if (lang === "en") {
    return shown === 0
      ? "No official statement from this country came in. This page is built from other governments' documents and cross-checked reporting."
      : `Only ${shown} official statement${shown === 1 ? "" : "s"} from this country came in. The rest is built from other governments' documents and cross-checked reporting.`;
  }
  return shown === 0
    ? "자국 공식 발표 0건입니다. 다른 나라 공식 문서와 교차 검증 보도로 정리했습니다."
    : `자국 공식 발표가 ${shown}건뿐입니다. 나머지는 다른 나라 공식 문서와 교차 검증 보도로 정리했습니다.`;
}

function headline(name: string, newsCount: number, docCount: number, lang: CountryBriefLang): string {
  if (lang === "en") {
    if (newsCount === 0 && docCount === 0) return `No new reporting reaches ${name} right now.`;
    return `${newsCount} reports and ${docCount} official documents reach ${name} right now.`;
  }
  if (newsCount === 0 && docCount === 0) return `${name}에 닿는 새 소식이 지금 없습니다.`;
  return `지금 ${name}에 닿는 소식은 ${newsCount}건, 공식 문서는 ${docCount}건입니다.`;
}

/** 갈래 하나에서 소식 목록을 만든다 — 같은 사건은 한 번만 */
function pickNews(
  items: readonly NewsStreamItem[],
  axis: CountryAxisDef,
  now: number,
  lang: CountryBriefLang,
  onDropStale: () => void,
): { news: CountryBriefNews[]; total: number } {
  const scored = scoreAxisNews(items, axis, now);
  const seenTitle = new Set<string>();
  const seenId = new Set<string>();
  const news: CountryBriefNews[] = [];
  let total = 0;
  for (const { item, hits } of scored) {
    const at = Date.parse(item.pubDate);
    if (!Number.isFinite(at)) continue;
    if (now - at > FRESH_NEWS_MS || at - now > 3_600_000) {
      onDropStale();
      continue;
    }
    const title = lang === "en" ? item.title.trim() : item.titleKo?.trim() || item.title.trim();
    if (!title || !isHttp(item.link)) continue;
    total += 1;
    if (news.length >= NEWS_PER_AXIS) continue;
    const key = normTitle(title);
    if (seenId.has(item.id) || seenTitle.has(key)) continue;
    seenId.add(item.id);
    seenTitle.add(key);
    news.push({
      id: item.id,
      title,
      source: (item.publisher || item.source || "").trim(),
      link: item.link,
      at,
      age: ageLabel(at, now),
      why: hits.slice(0, 3).join(", "),
    });
  }
  return { news, total };
}

function toBriefDoc(doc: PolledDoc, ownIssuer: string | null, now: number, lang: CountryBriefLang): CountryBriefDoc | null {
  if (!isHttp(doc.url) || !doc.publishedAt) return null;
  const at = Date.parse(doc.publishedAt);
  if (!Number.isFinite(at) || at - now > 86_400_000) return null;
  const title = lang === "en" ? doc.titleEn?.trim() || doc.title.trim() : doc.titleKo?.trim() || doc.title.trim();
  if (!title) return null;
  return {
    id: doc.id,
    title,
    issuer: doc.agency || doc.issuerId,
    issuerId: doc.issuerId,
    kind: doc.kind,
    link: doc.url,
    at,
    age: ageLabel(at, now),
    date: new Date(at).toISOString().slice(0, 10),
    past: now - at > RECENT_DOC_MS,
    own: Boolean(ownIssuer) && doc.issuerId === ownIssuer,
  };
}

/** 나라별 규칙 엔진 — 한국 밖의 여덟 나라가 쓰는 길 */
function buildFromProfile(profile: CountryBriefProfile, input: CountryBriefInput): CountryBrief {
  const lang = input.lang ?? "ko";
  const now = input.now;
  let dropped = 0;

  const allNews = input.news.filter((n) => {
    const at = Date.parse(n.pubDate);
    if (!Number.isFinite(at) || !n.title?.trim() || !isHttp(n.link)) return false;
    if (now - at > FRESH_NEWS_MS * 4) {
      dropped += 1;
      return false;
    }
    return true;
  });

  const allDocs = input.docs.filter((d) => isHttp(d.url) && Boolean(d.title?.trim()) && Boolean(d.publishedAt));
  /** 이번에 받은 문서 중 자국 발표 수 — 화면에 싣지 못해도 몇 건이 들어왔는지는 밝힌다 */
  const availableOwnDocs = allDocs.filter(
    (d) => profile.ownIssuer && d.issuerId === profile.ownIssuer && now - Date.parse(d.publishedAt ?? "") <= RECENT_DOC_MS,
  ).length;

  const usedDocs = new Set<string>();
  const usedKeys = new Set<string>();
  let ownShown = 0;

  const axes: CountryAxisResult[] = profile.axes.map((axis) => {
    const { news, total } = pickNews(allNews, axis, now, lang, () => {
      dropped += 1;
    });
    const docCandidates = allDocs.filter((d) => !usedDocs.has(d.id) && !usedKeys.has(docKey(d)));
    // 같은 문서의 사본(주소 대소문자만 다른 것, 번역본)은 한 건만 싣는다
    const chosen: PolledDoc[] = [];
    const localKeys = new Set<string>();
    const perIssuer = new Map<string, number>();
    for (const { doc } of scoreAxisDocs(docCandidates, axis, profile.ownIssuer)) {
      if (chosen.length >= DOCS_PER_AXIS) break;
      const key = docKey(doc);
      if (localKeys.has(key)) continue;
      // 한 나라 문서가 자리를 다 차지하지 않게 한다 — 당사자가 둘이면 양쪽 목소리가 같이 보이도록
      const used = perIssuer.get(doc.issuerId) ?? 0;
      const cap = profile.ownIssuer && doc.issuerId === profile.ownIssuer ? DOCS_PER_AXIS : MAX_DOCS_PER_ISSUER;
      if (used >= cap) continue;
      localKeys.add(key);
      perIssuer.set(doc.issuerId, used + 1);
      chosen.push(doc);
    }
    const picked: CountryBriefDoc[] = [];
    for (const raw of chosen) {
      usedDocs.add(raw.id);
      usedKeys.add(docKey(raw));
      const briefDoc = toBriefDoc(raw, profile.ownIssuer, now, lang);
      if (!briefDoc) continue;
      picked.push(briefDoc);
      if (briefDoc.own) ownShown += 1;
    }
    const active = news.length > 0 || picked.length > 0;
    return {
      id: axis.id,
      title: axis.title[lang],
      why: axis.why[lang],
      watch: axis.watch[lang],
      risk: axis.risk[lang],
      news,
      docs: picked,
      newsCount: total,
      docCount: picked.length,
      active,
    };
  });

  const totalNews = axes.reduce((n, axis) => n + axis.newsCount, 0);
  const totalDocs = axes.reduce((n, axis) => n + axis.docCount, 0);
  const times = [
    ...axes.flatMap((axis) => [...axis.news.map((n) => n.at), ...axis.docs.map((d) => d.at)]),
  ];

  return {
    country: profile.code,
    countryName: profile.name[lang],
    lang,
    generatedAt: now,
    newestAt: times.length > 0 ? Math.max(...times) : null,
    axes,
    ownDocs: { shown: ownShown, available: availableOwnDocs, note: ownDocsNote(ownShown, lang) },
    headline: headline(profile.name[lang], totalNews, totalDocs, lang),
    focus: profile.focus,
    fullPage: profile.fullPage,
    droppedStale: dropped,
    engine: "profile",
  };
}

/**
 * 한국은 이미 자기 엔진(buildKoreaBrief)이 네 갈래와 근거 표를 갖고 있다.
 * 같은 재료를 두 번 만들지 않고 그 결과를 같은 규격으로 옮겨 담는다. 한국도 아홉 나라 중 하나라서
 * 다른 나라와 똑같은 자리에 놓인다.
 */
function buildFromKoreaEngine(profile: CountryBriefProfile, input: CountryBriefInput): CountryBrief {
  const lang = input.lang ?? "ko";
  const korea = buildKoreaBrief({ news: input.news, docs: input.docs, now: input.now, lang });
  const byLink = new Map(input.docs.filter((d) => isHttp(d.url)).map((d) => [d.url, d] as const));

  let ownShown = 0;
  const availableOwnDocs = input.docs.filter(
    (d) => profile.ownIssuer && d.issuerId === profile.ownIssuer && d.publishedAt && input.now - Date.parse(d.publishedAt) <= RECENT_DOC_MS,
  ).length;

  const axes: CountryAxisResult[] = korea.sections.map((section) => {
    const docs: CountryBriefDoc[] = section.docs.map((d) => {
      const own = Boolean(profile.ownIssuer) && byLink.get(d.link)?.issuerId === profile.ownIssuer;
      if (own) ownShown += 1;
      return {
        id: d.id,
        title: d.title,
        issuer: d.issuer,
        issuerId: byLink.get(d.link)?.issuerId ?? "",
        kind: d.kind,
        link: d.link,
        at: d.at,
        age: d.age,
        date: d.date,
        past: d.past,
        own,
      };
    });
    const implication = section.implication;
    return {
      id: section.id,
      title: section.title,
      why: section.subtitle,
      watch: implication?.watch ?? "",
      risk: implication?.risk.text ?? "",
      news: section.news.map((n) => ({
        id: n.id,
        title: n.title,
        source: n.source,
        link: n.link,
        at: n.at,
        age: n.age,
        why: "",
      })),
      docs,
      newsCount: section.news.length,
      docCount: docs.length,
      active: section.active,
      deep: implication
        ? {
            facts: implication.facts.map((f) => ({ tag: f.tag, text: f.text })),
            gain: implication.gain.text,
            risk: implication.risk.text,
          }
        : undefined,
    };
  });

  const totalNews = axes.reduce((n, axis) => n + axis.newsCount, 0);
  const totalDocs = axes.reduce((n, axis) => n + axis.docCount, 0);

  return {
    country: profile.code,
    countryName: profile.name[lang],
    lang,
    generatedAt: input.now,
    newestAt: korea.newestAt,
    axes,
    ownDocs: { shown: ownShown, available: availableOwnDocs, note: ownDocsNote(ownShown, lang) },
    headline: headline(profile.name[lang], totalNews, totalDocs, lang),
    focus: profile.focus,
    fullPage: profile.fullPage,
    droppedStale: korea.droppedStale,
    engine: "korea-brief",
  };
}

/** 어느 나라든 같은 규격으로 한 번에 만든다 */
export function buildCountryBrief(country: CountryCode, input: CountryBriefInput): CountryBrief {
  const profile = COUNTRY_PROFILE_BY_CODE[country];
  return profile.engine === "korea-brief" ? buildFromKoreaEngine(profile, input) : buildFromProfile(profile, input);
}

/** 지원하는 나라 목록 — 화면 칩과 API가 같이 쓴다 */
export function countryChoices(lang: CountryBriefLang = "ko") {
  return COUNTRY_BRIEF_PROFILES.map((p) => ({ code: p.code, name: p.name[lang] }));
}
