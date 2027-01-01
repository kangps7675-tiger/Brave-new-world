import { isDefensePhotoBlocked } from "@/lib/officialDocs/defensePhotoPolicy";
import feedsJson from "@/data/officialFeeds.json";
import listPagesJson from "@/data/officialListPages.json";
import partyFeedsJson from "@/data/partyStatementFeeds.json";
import { ISSUERS } from "@/data/officialDocs";
import { parseOfficialFeed, worthKeeping, type DocCandidate } from "@/lib/officialDocs/feed";
import { weightOf } from "@/lib/officialDocs/classify";
import { agencyDocVerdict } from "@/lib/officialDocs/macroAgencies";
import { parseFederalRegister } from "@/lib/officialDocs/federalRegister";
import { congressBillListUrl, parseCongressBills } from "@/lib/officialDocs/congressBills";
import { securityRelevant } from "@/lib/officialDocs/feedRelevance";
import { parseListPage } from "@/lib/officialDocs/listPages";
import { parsePartyListPage, type PartyParserKind } from "@/lib/officialDocs/partyListPages";
import { rareTagsOf } from "@/lib/news/eventScenarios";
import { applyCommandSourceRules } from "@/lib/officialDocs/commandFeeds";
import { defenseOpsRelevant, spokespersonRelevant } from "@/lib/officialDocs/defenseRelevance";

/**
 * 공식 문서 수집의 순수 부분(워커 환경 타입에 기대지 않는다). 워커(workers/cron-ingest/src/officialDocsIngest.ts)와 테스트가 함께 쓴다.
 * 이 파일이 워커 타입(@cloudflare/workers-types)을 끌어오면 Next 쪽 타입체크에서 fetch().json()이 unknown이 되어 깨진다.
 */

const MAX_NEW_PER_FEED = 60;

/**
 * page = RSS가 없어 목록 페이지를 직접 읽는 곳(listPages.ts)
 * filter = 일반 피드에서 국방·외교·안보·제재·통상·거시와 닿는 항목만 남긴다(feedRelevance.ts),
 *          military-ops = 작전·전개·타격 등만, dod-contracts = 일일 방산 계약 공고만,
 *          public-briefings = 대변인 브리핑·성명 (commandFeeds.ts)
 *          defense-ops = 주요국 국방부·군 피드의 작전·전개·훈련·침범·미사일·무기체계,
 *          spokesperson = 각국 정부·외교부 대변인 발표 (defenseRelevance.ts)
 * kind = 조사 보고서·브리핑처럼 피드 전체의 문서 종류를 고정한다
 */
export type OfficialDocFeedSource = {
  issuerId: string;
  url: string;
  label: string;
  page?: boolean;
  format?: "federal-register" | "congress-bill";
  filter?: "security" | "military-ops" | "dod-contracts" | "public-briefings" | "defense-ops" | "spokesperson";
  kind?: "report" | "briefing";
  /** 문서에 발행 기관 이름이 없을 때 채울 이름(예: govdelivery로 배포되는 해안경비대 소식) */
  agency?: string;
  /** 교전국·당사자 피드의 진영(partyStatementFeeds.json). 있으면 「당사자 성명」으로 분리하고 관련성 필터를 탄다 */
  partySide?: string;
  /** RSS가 없는 당사자 사이트의 HTML 목록을 읽는 파서(partyListPages.ts): telegram·kcna·sepah·cn81 */
  partyParser?: PartyParserKind;
};

export function officialFeedSources(): OfficialDocFeedSource[] {
  const out: OfficialDocFeedSource[] = [];
  const seen = new Set<string>();
  const add = (s: OfficialDocFeedSource) => {
    if (seen.has(s.url)) return;
    seen.add(s.url);
    out.push(s);
  };
  for (const f of feedsJson as OfficialDocFeedSource[]) add(f);
  for (const f of listPagesJson as OfficialDocFeedSource[]) add({ ...f, page: true });
  for (const f of partyFeedsJson as OfficialDocFeedSource[]) add(f);
  for (const issuer of ISSUERS) {
    for (const f of issuer.feeds) if (f.url) add({ issuerId: issuer.id, url: f.url, label: f.label });
  }
  return out;
}

/**
 * 미 의회 본회의 법안 소스. 열쇠(CONGRESS_API_KEY)가 있는 실행에서만 수집원에 넣는다.
 * 주소에는 열쇠가 없고, 워커가 요청 직전에 `congressApiRequestUrl`로 붙인다.
 */
export function congressBillSource(): OfficialDocFeedSource {
  return {
    issuerId: "us",
    url: congressBillListUrl(),
    label: "미 의회 본회의 법안(congress.gov · 주요 법안)",
    format: "congress-bill",
  };
}

export type OfficialDocFeedWriteRow = {
  id: string;
  issuer_id: string;
  kind: string;
  weight: string;
  title: string;
  url: string;
  published_at: string | null;
  summary: string;
  tags: string;
  feed: string;
  agency: string;
  /** 발행처 피드가 직접 준 공식 사진·영상 주소(https만). 없으면 빈 문자열 */
  media_url: string;
  media_type: string;
  media_thumb_url: string;
};

async function sha1Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 20);
}

/**
 * 발행처·주제 태그를 붙인다. 거시 기관(연준·EIA·ECB·일본은행) 문서만 해당되고, 나머지는 그대로 둔다.
 * 남길지(`keep`)는 여기서 따지지 않는다 — 한 건도 못 읽은 응답과 "이번에 쓸 문서가 없었다"를
 * 워커가 구분해야 하므로 후보는 그대로 넘기고 `worthKeeping`이 가른다.
 */
function withAgencyMeta(candidate: DocCandidate): DocCandidate {
  const macro = agencyDocVerdict(candidate);
  if (!macro) return candidate;
  return {
    ...candidate,
    agency: macro.agency,
    topics: [...new Set([...(candidate.topics ?? []), ...macro.topics])],
  };
}

/** 응답 본문 → 후보. 소스 종류(RSS·목록 페이지·연방관보·의회 법안 JSON)에 맞는 읽기 함수를 고른다. */
export function candidatesOfBody(body: string, source: OfficialDocFeedSource): DocCandidate[] {
  if (source.format === "federal-register") {
    try {
      return parseFederalRegister(JSON.parse(body), source.issuerId);
    } catch {
      return [];
    }
  }
  if (source.format === "congress-bill") {
    try {
      return parseCongressBills(JSON.parse(body), source.issuerId);
    } catch {
      return [];
    }
  }
  if (source.partyParser) {
    const parsed = parsePartyListPage(body, source.url, source.issuerId, source.partyParser);
    return parsed.map(withAgencyMeta).map((c) => (source.partySide ? { ...c, partySide: source.partySide } : c));
  }
  const parsed = source.page ? parseListPage(body, source.url, source.issuerId) : parseOfficialFeed(body, source.issuerId, source.url);
  return parsed.map(withAgencyMeta).map((c) => (source.partySide ? { ...c, partySide: source.partySide } : c));
}

/**
 * 관련성 필터와 고정 문서 종류를 적용한다.
 * 필터를 건 피드에서는 이미 국방·외교·안보·제재·통상·거시로 거른 것만 남으므로,
 * 분류기가 보도자료·발언으로 떨어뜨린 항목도 성명과 같은 무게로 둔다(연방관보와 같은 규칙).
 */
export function appliedSourceRules(parsed: DocCandidate[], source: OfficialDocFeedSource): DocCandidate[] {
  let out = parsed;
  if (source.filter === "security") out = out.filter((c) => securityRelevant(c.title, c.summary));
  else if (source.filter === "defense-ops") out = out.filter((c) => defenseOpsRelevant(c.title, c.summary));
  else if (source.filter === "spokesperson") out = out.filter((c) => spokespersonRelevant(c.title, c.summary));
  if (source.kind) out = out.map((c) => ({ ...c, kind: source.kind!, weight: weightOf(source.kind!) }));
  else if (source.filter) {
    out = out.map((c) =>
      c.kind === "press-release" || c.kind === "remarks" ? { ...c, kind: "statement" as const, weight: weightOf("statement" as const) } : c,
    );
  }
  return out;
}

/** 피드 XML → 저장할 행 (테스트용으로 export) */
export async function rowsFromOfficialFeed(xml: string, source: OfficialDocFeedSource): Promise<OfficialDocFeedWriteRow[]> {
  const rows: OfficialDocFeedWriteRow[] = [];
  const parsed = appliedSourceRules(candidatesOfBody(xml, source), source);
  const gated = applyCommandSourceRules(parsed, source);
  const candidates: DocCandidate[] = gated.filter(worthKeeping);
  for (const c of candidates.slice(0, MAX_NEW_PER_FEED)) {
    const photoBlocked = isDefensePhotoBlocked(c.url, c.mediaUrl);
    rows.push({
      id: await sha1Hex(c.url),
      issuer_id: c.issuerId,
      kind: c.kind,
      weight: c.weight,
      title: c.title.slice(0, 300),
      url: c.url,
      published_at: c.publishedAt,
      summary: c.summary,
      tags: [...rareTagsOf(`${c.title}. ${c.summary}`), ...(c.topics ?? []).map((t) => `topic:${t}`), ...(c.tags ?? [])].join(","),
      feed: source.label,
      agency: c.agency ?? "",
      // 허용 6곳 밖 국방부·군 사진은 저장하지 않는다(`defensePhotoPolicy.ts`)
      media_url: photoBlocked ? "" : c.mediaUrl ?? "",
      media_type: photoBlocked ? "" : c.mediaType ?? "",
      media_thumb_url: photoBlocked ? "" : c.mediaThumbUrl ?? "",
    });
  }
  return rows;
}

