import { evidenceForRefs } from "./koreaCard";
import {
  IMPLICATIONS,
  implicationRefs,
  type BriefDoc,
  type BriefNews,
  type KoreaBrief,
} from "./koreaBrief";
import { classifyPrimarySource, type PrimarySourceInput } from "./primarySources";

/**
 * 메일용 브리핑 정리 — 화면은 그대로 두고 **메일만** 두 가지 규칙을 더한다.
 *
 *  1) 최신 24시간만. 매일 아침 메일은 「어제 아침 이후 새로 일어난 일」이다. 72시간 창(화면)을 그대로 실으면
 *     같은 기사가 사흘 내내 다시 실린다. 기사·문서 모두 `at`(발행·공개 시각)이 지금부터 24시간 안일 때만 남기고,
 *     남는 것이 없으면 메일 자체를 만들지 않는다(옛 기사로 채우지 않는다).
 *  2) 관보·근거법령은 싣지 않는다. 독자는 「오늘 무슨 일이 일어났나」를 읽으려는 것이지 법령 원문을 찾으려는 것이 아니다.
 *     연방관보·EU 관보·관보 호스트, `kind: gazette`, 제목·발행처가 법령·관보인 문서는 본문·1차 자료 어디에도 넣지 않는다.
 *
 * 분야가 비면 시사점도 뺀다(화면과 같은 규칙) — 새 소식 없이 「한국에는 이렇다」만 남기지 않는다.
 */

export const EMAIL_FRESH_MS = 24 * 3_600_000;

/** 앞으로 조금 미래로 찍힌 발행 시각(시계 오차)은 오늘 것으로 본다 */
const FUTURE_SLACK_MS = 3_600_000;

const LEGAL_BASIS_HOSTS = [
  "federalregister.gov",
  "govinfo.gov",
  "eur-lex.europa.eu",
  "gwanbo.go.kr",
  "legislation.gov.uk",
  "gesetze-im-internet.de",
  "legifrance.gouv.fr",
  "law.go.kr",
  "officialgazette.gov",
];

const LEGAL_BASIS_TEXT = /근거\s*법령|시행령|시행규칙|관보|statutory|statute|federal register|eur-lex|official journal/i;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** 관보·근거법령 문서인가 — 메일에서는 싣지 않는다 */
export function isLegalBasisDoc(doc: {
  link: string;
  kind?: string;
  title?: string;
  issuer?: string;
}): boolean {
  if ((doc.kind ?? "").trim().toLowerCase() === "gazette") return true;
  const host = hostOf(doc.link);
  if (host && LEGAL_BASIS_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) return true;
  return LEGAL_BASIS_TEXT.test(`${doc.title ?? ""} ${doc.issuer ?? ""}`);
}

const isFresh = (at: number, now: number): boolean =>
  Number.isFinite(at) && at >= now - EMAIL_FRESH_MS && at <= now + FUTURE_SLACK_MS;

/** 기사 하나를 메일에 실을 수 있는가 (24시간 안에 난 것) */
export function isFreshNews(n: Pick<BriefNews, "at">, now: number): boolean {
  return isFresh(n.at, now);
}

/** 공식 문서 하나를 메일에 실을 수 있는가 (24시간 안에 나온 것, 관보·근거법령 아님) */
export function isFreshDoc(d: Pick<BriefDoc, "at" | "link" | "kind" | "title" | "issuer">, now: number): boolean {
  return isFresh(d.at, now) && !isLegalBasisDoc(d);
}

/** 화면용 브리핑을 메일용으로 줄인다. 남는 것이 없으면 분야가 전부 비고, 부르는 쪽이 메일을 만들지 않는다. */
export function briefForEmail(brief: KoreaBrief, now: number = brief.generatedAt): KoreaBrief {
  let dropped = brief.droppedStale;

  const sections = brief.sections.map((s) => {
    const news = s.news.filter((n) => {
      const keep = isFreshNews(n, now);
      if (!keep) dropped += 1;
      return keep;
    });
    const docs = s.docs.filter((d) => {
      const keep = isFreshDoc(d, now);
      if (!keep) dropped += 1;
      return keep;
    });
    const active = news.length > 0 || docs.length > 0;
    const implication = active ? IMPLICATIONS[s.id] : null;
    return {
      ...s,
      news,
      docs,
      active,
      implication,
      evidence: implication ? evidenceForRefs(implicationRefs(implication), now) : null,
    };
  });

  const diplomacyDocs = brief.diplomacy.docs
    .filter((d) => {
      const keep = isFreshDoc(d, now);
      if (!keep) dropped += 1;
      return keep;
    })
    .slice(0, 8);
  const diplomacyImplication = diplomacyDocs.length > 0 ? IMPLICATIONS.diplomacy : null;

  const activeIds = new Set(sections.filter((s) => s.active).map((s) => s.id));
  const crossOn = activeIds.has("middle-east") && activeIds.has("china-taiwan");

  const times = [
    ...sections.flatMap((s) => [...s.news.map((n) => n.at), ...s.docs.map((d) => d.at)]),
    ...diplomacyDocs.map((d) => d.at),
  ];

  return {
    ...brief,
    sections,
    diplomacy: {
      docs: diplomacyDocs,
      implication: diplomacyImplication,
      evidence: diplomacyImplication ? evidenceForRefs(implicationRefs(diplomacyImplication), now) : null,
    },
    cross: crossOn
      ? { implication: IMPLICATIONS.cross, evidence: evidenceForRefs(implicationRefs(IMPLICATIONS.cross), now) }
      : null,
    newestAt: times.length ? Math.max(...times) : null,
    droppedStale: dropped,
  };
}

/**
 * 「원문 1차 자료」도 최신 24시간 문서만, 관보·근거법령은 빼고.
 * 문서 날짜(YYYY-MM-DD)는 UTC 날짜로 비교한다 — 시각이 없는 자료라 하루 경계까지만 본다.
 */
export function primarySourcesForEmail(
  items: readonly PrimarySourceInput[],
  now: number,
): PrimarySourceInput[] {
  const cutoffDate = new Date(now - EMAIL_FRESH_MS).toISOString().slice(0, 10);
  return items.filter((item) => {
    if (isLegalBasisDoc({ link: item.url, kind: item.kind, title: item.title, issuer: item.publisher })) return false;
    if (classifyPrimarySource(item) === "gazette") return false;
    const date = (item.date ?? "").trim();
    return date !== "" && date >= cutoffDate;
  });
}
