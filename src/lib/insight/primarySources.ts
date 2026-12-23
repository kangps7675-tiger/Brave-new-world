/**
 * 브리핑 메일의 「원문 1차 자료」 — 브리핑에 붙은 원문 문서를 네 갈래로 나눠 한곳에 모은다.
 *
 *   정부 관보        연방관보·EU 관보(EUR-Lex)·각국 관보
 *   정부 공식 발표문  부처·외교부·국방부 성명, 공동성명, 조약, 회담 요약
 *   팩트시트·백서     팩트시트·백서·정책 브리프(PDF 포함)
 *   싱크탱크 보고서    CSIS·IISS·채텀하우스·RAND·SIPRI 등 연구기관 원문
 *
 * 지키는 것
 *  - 보도 기사(언론사 주소)는 1차 자료가 아니므로 넣지 않는다. 분류가 안 되는 주소는 버린다.
 *  - 주소가 http(s)가 아니거나 제목이 비면 버린다. 같은 원문을 두 번 세지 않는다(정규화 주소로 비교).
 *  - 빈 갈래는 그리지 않는다. 갈래 순서와 항목 순서는 늘 같다(날짜 최신 먼저, 같으면 제목순) — 메일이 실행마다 달라지지 않게.
 *  - 이 모듈은 순수 함수만 둔다(워커·테스트 공용, 앱 별칭(@/) import 금지).
 */

import { esc } from "../emailLinkCard";
import { a } from "../emailTheme";

export type PrimarySourceGroupId = "gazette" | "statement" | "factsheet" | "research";

export const PRIMARY_SOURCE_GROUP_LABEL: Record<PrimarySourceGroupId, string> = {
  gazette: "정부 관보",
  statement: "각국 정부 공식 발표문",
  factsheet: "팩트시트 · 백서",
  research: "싱크탱크 보고서",
};

/** 메일에 싣는 갈래 순서 — 이 순서를 바꾸면 테스트도 같이 바꾼다 */
export const PRIMARY_SOURCE_ORDER: readonly PrimarySourceGroupId[] = ["gazette", "statement", "factsheet", "research"];

export type PrimarySourceInput = {
  url: string;
  title: string;
  /** 낸 곳 — "미 국무부", "CSIS"처럼 사람이 읽는 이름 */
  publisher?: string;
  /** 문서에 적힌 날짜(YYYY-MM-DD). 모르면 비운다 */
  date?: string;
  /** 어느 전선·사건에 붙는 원문인가 — "중동", "러시아·우크라이나 전선" */
  section?: string;
  /** 문서 종류 힌트(공식 문서의 kind: factsheet·joint-statement·statement 등, 또는 "gazette") */
  kind?: string;
};

export type PrimarySourceItem = {
  url: string;
  title: string;
  publisher?: string;
  date?: string;
  section?: string;
};

export type PrimarySourceGroup = {
  id: PrimarySourceGroupId;
  label: string;
  items: PrimarySourceItem[];
};

/** 한 갈래에 싣는 최대 항목 — 메일이 Gmail의 102KB에서 잘리지 않게 */
export const MAX_PER_GROUP = 6;

/** 연구기관 주소 — 하위 도메인(amti.csis.org 등)도 같은 기관으로 본다 */
const RESEARCH_HOSTS: readonly string[] = [
  "csis.org",
  "iiss.org",
  "chathamhouse.org",
  "rand.org",
  "sipri.org",
  "brookings.edu",
  "carnegieendowment.org",
  "carnegieeurope.eu",
  "ecfr.eu",
  "rusi.org",
  "atlanticcouncil.org",
  "crisisgroup.org",
  "gmfus.org",
  "swp-berlin.org",
  "ifri.org",
  "lowyinstitute.org",
  "cfr.org",
  "stimson.org",
  "hudson.org",
  "aei.org",
  "fpri.org",
  "understandingwar.org",
  "merics.org",
  "csbaonline.org",
];

/** 관보를 내는 곳 — 주소만 보고 알아본다 */
const GAZETTE_HOSTS: readonly string[] = [
  "federalregister.gov",
  "govinfo.gov",
  "gpo.gov",
  "eur-lex.europa.eu",
  "legislation.gov.uk",
  "legifrance.gouv.fr",
  "gwanbo.go.kr",
  "boe.es",
  "gesetze-im-internet.de",
  "officialgazette.gov.ph",
];

const GAZETTE_TEXT = /관보|official gazette|federal register|eur-lex|gazette officielle/i;

const FACTSHEET_TEXT = /fact[\s_-]?sheet|팩트 ?시트|white[\s_-]?paper|백서|白書|policy[\s_-]?brief|정책 ?브리프/i;

/** 공식 문서 종류 — 이 kind가 붙으면 발표문 갈래로 보낸다 */
const STATEMENT_KINDS: readonly string[] = ["statement", "joint-statement", "readout", "remarks", "treaty", "press-release"];

/**
 * 정부·공공기관 주소인가. `.gov`·`.gov.uk`·`.mil` 같은 꼴과, 정부가 쓰는 국제기구 도메인을 본다.
 * `gov.test` 같은 시험용 주소는 `.gov`로 끝나지 않으므로 걸리지 않는다.
 */
function isOfficialHost(host: string): boolean {
  if (host === "gov.uk") return true;
  if (/\.gov(\.[a-z]{2})?$/.test(host) || /\.(mil|int)$/.test(host)) return true;
  if (host.endsWith(".go.kr") || host.endsWith(".go.jp")) return true;
  return ["europa.eu", "un.org", "iaea.org", "oecd.org", "imf.org", "worldbank.org", "who.int"].some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

function hostMatches(host: string, domains: readonly string[]): boolean {
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

function parseUrl(raw: string): URL | null {
  const text = (raw ?? "").trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    return url.protocol === "https:" || url.protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/**
 * 주소·제목·종류 힌트로 1차 자료 갈래를 정한다. 1차 자료가 아니면 null.
 *
 * 순서가 중요하다 — 싱크탱크 PDF가 정부 도메인 규칙에 먼저 걸리지 않게 연구기관을 먼저 보고,
 * 연방관보(.gov)가 발표문으로 새지 않게 관보를 그다음에 본다.
 */
export function classifyPrimarySource(input: Pick<PrimarySourceInput, "url" | "title" | "kind">): PrimarySourceGroupId | null {
  const url = parseUrl(input.url);
  if (!url) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const pathname = url.pathname;
  const title = input.title ?? "";
  const kind = (input.kind ?? "").trim().toLowerCase();
  const haystack = `${title} ${pathname}`;

  if (kind === "gazette") return "gazette";
  if (hostMatches(host, RESEARCH_HOSTS)) return "research";
  if (hostMatches(host, GAZETTE_HOSTS) || GAZETTE_TEXT.test(haystack)) return "gazette";
  if (kind === "factsheet" || FACTSHEET_TEXT.test(haystack)) return "factsheet";
  if (STATEMENT_KINDS.includes(kind) || isOfficialHost(host)) return "statement";
  return null;
}

/** 같은 원문을 두 번 세지 않기 위한 주소 정규화 — 호스트 소문자, 조각(#) 제거, 끝 슬래시·추적 파라미터 제거 */
export function canonicalSourceUrl(raw: string): string {
  const url = parseUrl(raw);
  if (!url) return (raw ?? "").trim();
  const params = [...url.searchParams.entries()].filter(([key]) => !/^utm_/i.test(key));
  params.sort(([x], [y]) => (x < y ? -1 : x > y ? 1 : 0));
  const query = params.length ? `?${params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&")}` : "";
  const path = url.pathname.replace(/\/+$/, "");
  return `${url.protocol}//${url.hostname.toLowerCase()}${path}${query}`;
}

function plainCompare(x: string, y: string): number {
  return x < y ? -1 : x > y ? 1 : 0;
}

function byNewestThenTitle(x: PrimarySourceItem, y: PrimarySourceItem): number {
  const dx = x.date ?? "";
  const dy = y.date ?? "";
  if (dx !== dy) {
    if (!dx) return 1;
    if (!dy) return -1;
    return dx < dy ? 1 : -1;
  }
  return plainCompare(x.title, y.title) || plainCompare(x.url, y.url);
}

function titleOf(input: PrimarySourceInput, url: URL): string {
  const title = input.title.trim();
  if (title) return title;
  const publisher = input.publisher?.trim();
  return publisher ? publisher : url.hostname.replace(/^www\./, "");
}

/**
 * 1차 자료를 갈래별로 모은다. 빈 갈래는 담지 않고, 갈래 순서는 PRIMARY_SOURCE_ORDER를 따른다.
 * 같은 (정규화) 주소는 처음 나온 하나만 남긴다 — 전선 본문과 외교 칸에 같은 문서가 있어도 한 번만.
 * `excludeGroups`는 메일처럼 갈래를 빼야 할 때 쓴다(예: 브리핑 메일은 관보·근거법령을 싣지 않는다).
 */
export function collectPrimarySources(
  items: readonly PrimarySourceInput[],
  options: { maxPerGroup?: number; excludeGroups?: readonly PrimarySourceGroupId[] } = {},
): PrimarySourceGroup[] {
  const maxPerGroup = options.maxPerGroup ?? MAX_PER_GROUP;
  const excluded = new Set(options.excludeGroups ?? []);
  const seen = new Set<string>();
  const buckets = new Map<PrimarySourceGroupId, PrimarySourceItem[]>();

  for (const input of items) {
    const url = parseUrl(input.url);
    if (!url) continue;
    const key = canonicalSourceUrl(input.url);
    if (seen.has(key)) continue;
    const group = classifyPrimarySource(input);
    if (!group || excluded.has(group)) continue;
    seen.add(key);
    const bucket = buckets.get(group) ?? [];
    bucket.push({
      url: input.url.trim(),
      title: titleOf(input, url),
      publisher: input.publisher?.trim() || undefined,
      date: input.date?.trim() || undefined,
      section: input.section?.trim() || undefined,
    });
    buckets.set(group, bucket);
  }

  const groups: PrimarySourceGroup[] = [];
  for (const id of PRIMARY_SOURCE_ORDER) {
    const bucket = buckets.get(id);
    if (!bucket || bucket.length === 0) continue;
    const sorted = [...bucket].sort(byNewestThenTitle).slice(0, maxPerGroup);
    groups.push({ id, label: PRIMARY_SOURCE_GROUP_LABEL[id], items: sorted });
  }
  return groups;
}

export function countPrimarySources(groups: readonly PrimarySourceGroup[]): number {
  return groups.reduce((sum, group) => sum + group.items.length, 0);
}

function metaLine(item: PrimarySourceItem): string {
  return [item.publisher, item.date, item.section].filter((x): x is string => Boolean(x)).join(" · ");
}

/**
 * 갈래별 원문 목록을 메일 본문(텍스트·HTML)으로 만든다. 그릴 것이 없으면 null.
 * 카드가 아니라 줄 목록이다 — 여기는 "한곳에서 원문을 찾는 색인"이고, 문서 카드는 위 본문에 이미 있다.
 */
export function renderPrimarySourceGroups(groups: readonly PrimarySourceGroup[]): { text: string; html: string } | null {
  if (groups.length === 0) return null;
  const text: string[] = [];
  const html: string[] = [];

  for (const group of groups) {
    if (group.items.length === 0) continue;
    text.push(`[${group.label}] ${group.items.length}건`);
    html.push(
      `<h3 ${a("srcGroup")}>${esc(group.label)} <span ${a("h2sub")}>${group.items.length}건</span></h3>`,
    );
    for (const item of group.items) {
      const meta = metaLine(item);
      text.push(`- ${item.title}${meta ? ` — ${meta}` : ""}\n  ${item.url}`);
      html.push(
        `<p ${a("srcRow")}><a href="${esc(item.url)}" ${a("srcLink")}>${esc(item.title)}</a>${
          meta ? `<br><span ${a("srcMeta")}">${esc(meta)}</span>` : ""
        }</p>`,
      );
    }
  }

  if (html.length === 0) return null;
  return { text: text.join("\n"), html: html.join("") };
}
