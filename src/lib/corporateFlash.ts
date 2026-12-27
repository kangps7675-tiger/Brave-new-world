/**
 * 트레이더 월 좌측 「기업 속보 · 시장 영향」 — 경제 판 뉴스에서 S&P 500 기업 기사를 골라 등급을 매긴다(순수 계산).
 *
 * 2026-12-27 필성 「트레이딩 뷰 좌측에 시장 전체에 영향을 줄만한 기업속보도 같이 매길 수 있도록」.
 *
 *  1) 회사 매칭: 제목(원문)에서 S&P 500 회사 이름·별칭·티커 표기(「(NASDAQ: NVDA)」·「$NVDA」)를 찾는다.
 *     흔한 영어 낱말과 겹치는 이름(Target·Visa·Block·Southern…)은 「Target Corp」처럼 꼬리가 붙을 때만 잡는다.
 *  2) 사건 갈래: 수출 통제·파산·반독점 판결처럼 시장 전체에 번지는 사건(3), 실적·인수합병·규제·경영진(2), 그 밖(1).
 *  3) 보도 판정: 같은 회사·같은 사건을 다룬 기사를 묶어 사이트 공용 판정(`computeFlashVerdict`, 확인·유력·단독 보도)을 쓴다.
 *     단독 보도라도 데스크가 분명한 1등급 매체가 보도하면 유력으로 오르고, 비슷한 급 매체가 늘어나는 것만으로는 확인이 되지 않는다.
 *  4) 시장 영향 등급(A·B·C): 화면이 히트맵 시가총액으로 지수 비중을 넣어 `gradeCorporateFlash`로 매긴다.
 *  투자 권유 문구가 제목에 있는 기사는 뺀다. 매매 의견을 붙이지 않는다.
 */

import { groupSameEventKeys } from "@/lib/news/clusterKey";
import { computeFlashVerdict, type FlashVerdict, type FlashVerdictInfo } from "@/lib/news/flashVerdict";
import type { NewsStreamItem } from "@/lib/news/types";
import { hasCompanyNewsAdviceWording } from "@/lib/companyNews";
import { SP500_CONSTITUENTS, sp500ShortName, type Sp500Constituent } from "@/lib/sp500";
import {
  classifyCorporateEvent,
  type CorporateEventDef,
  type CorporateFlashEntry,
} from "@/lib/corporateFlashModel";

export * from "@/lib/corporateFlashModel";

/* ── 회사 매칭 ───────────────────────────────────────────────── */

/** 짧은 이름이 흔한 낱말·지명·사람 이름과 겹쳐 꼬리 없이는 잡지 않는 회사(표의 짧은 이름 기준) */
const AMBIGUOUS_SHORT_NAMES = new Set([
  "Target",
  "Ball",
  "Block",
  "Progressive",
  "Southern",
  "Mosaic",
  "Flex",
  "Coherent",
  "Waters",
  "Fox",
  "Dover",
  "Everest",
  "Visa",
  "Travelers",
  "Hartford",
  "Lilly",
  "Nasdaq",
  "MSCI",
  "Dow",
  "Booking",
  "Carnival",
  "Rollins",
  "Tapestry",
  "Williams",
  "Apollo",
  "Vertex",
  "Equity",
  "Delta",
  "United",
]);

/** 짧은 이름 말고도 기사에 자주 쓰는 별칭(Yahoo 심볼) */
const EXTRA_ALIASES: ReadonlyArray<[string, string]> = [
  ["Google", "GOOGL"],
  ["Meta", "META"],
  ["Palantir", "PLTR"],
  ["AMD", "AMD"],
  ["Micron", "MU"],
  ["Arista", "ANET"],
  ["Dell", "DELL"],
  ["Robinhood", "HOOD"],
  ["Marriott", "MAR"],
  ["NextEra", "NEE"],
  ["Occidental", "OXY"],
  ["Paramount", "PSKY"],
  ["Cadence", "CDNS"],
  ["Marvell", "MRVL"],
  ["Seagate", "STX"],
  ["Ford", "F"],
  ["General Electric", "GE"],
  ["T-Mobile", "TMUS"],
  ["Facebook", "META"],
  ["Berkshire", "BRK-B"],
  ["JPMorgan", "JPM"],
  ["Goldman", "GS"],
  ["Exxon", "XOM"],
  ["Lockheed", "LMT"],
  ["Northrop", "NOC"],
  ["Raytheon", "RTX"],
  ["Disney", "DIS"],
  ["Eli Lilly", "LLY"],
  ["Citi", "C"],
  ["Citibank", "C"],
  ["Gilead", "GILD"],
  ["Honeywell", "HON"],
  ["Grainger", "GWW"],
  ["Con Edison", "ED"],
  ["Super Micro", "SMCI"],
  ["SLB", "SLB"],
  ["UPS", "UPS"],
  ["GM", "GM"],
  ["CVS", "CVS"],
  ["Bunge", "BG"],
  ["Target Corp", "TGT"],
  ["Visa Inc", "V"],
  ["Block Inc", "XYZ"],
  ["Southern Co", "SO"],
  ["Dow Inc", "DOW"],
  ["Fox Corp", "FOXA"],
  ["Booking Holdings", "BKNG"],
  ["Carnival Corp", "CCL"],
  ["Nasdaq Inc", "NDAQ"],
  ["Travelers Cos", "TRV"],
  ["Williams Cos", "WMB"],
  ["Vertex Pharmaceuticals", "VRTX"],
  ["Apollo Global", "APO"],
  ["Delta Air Lines", "DAL"],
  ["United Airlines", "UAL"],
  ["Mosaic Co", "MOS"],
  ["Progressive Corp", "PGR"],
  ["Ball Corp", "BALL"],
  ["Generac", "GNRC"],
  // 한국어 판 제목
  ["애플", "AAPL"],
  ["마이크로소프트", "MSFT"],
  ["엔비디아", "NVDA"],
  ["아마존", "AMZN"],
  ["알파벳", "GOOGL"],
  ["구글", "GOOGL"],
  ["메타", "META"],
  ["테슬라", "TSLA"],
  ["브로드컴", "AVGO"],
  ["버크셔", "BRK-B"],
  ["JP모건", "JPM"],
  ["일라이 릴리", "LLY"],
  ["월마트", "WMT"],
  ["오라클", "ORCL"],
  ["엑슨모빌", "XOM"],
  ["넷플릭스", "NFLX"],
  ["팔란티어", "PLTR"],
  ["인텔", "INTC"],
  ["마이크론", "MU"],
  ["퀄컴", "QCOM"],
  ["보잉", "BA"],
  ["록히드마틴", "LMT"],
  ["셰브론", "CVX"],
  ["골드만삭스", "GS"],
  ["블랙록", "BLK"],
  ["코인베이스", "COIN"],
];

export type CompanyAlias = { alias: string; yahoo: string; re: RegExp };

function escapeRe(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function aliasRe(alias: string): RegExp {
  // 낱말 경계 — 앞뒤가 글자·숫자가 아니어야 한다(Intel ≠ Intelligence). 한글은 조사가 붙으므로 뒤 경계를 보지 않는다
  const hangul = /[가-힣]/.test(alias);
  return new RegExp(`(?<![A-Za-z0-9가-힣])${escapeRe(alias)}${hangul ? "" : "(?![A-Za-z0-9])"}`);
}

/** 짧은 이름에서 꼬리 「&」를 떼고, 너무 짧은 소문자 이름은 버린다 */
function shortAlias(row: Sp500Constituent): string | null {
  const short = sp500ShortName(row.name).replace(/\s*&$/, "").trim();
  if (!short) return null;
  if (AMBIGUOUS_SHORT_NAMES.has(short)) return null;
  if (short.length < 3 && !/^[A-Z0-9]{2,}$/.test(short)) return null;
  return short;
}

export function buildCompanyAliases(constituents: readonly Sp500Constituent[] = SP500_CONSTITUENTS): CompanyAlias[] {
  const seen = new Set<string>();
  const out: CompanyAlias[] = [];
  const push = (alias: string, yahoo: string) => {
    if (seen.has(alias)) return;
    seen.add(alias);
    out.push({ alias, yahoo, re: aliasRe(alias) });
  };
  for (const [alias, yahoo] of EXTRA_ALIASES) push(alias, yahoo);
  for (const row of constituents) {
    const alias = shortAlias(row);
    if (alias) push(alias, row.yahoo);
  }
  // 긴 이름을 먼저 본다(「GE Vernova」가 「GE」보다 먼저)
  return out.sort((a, b) => b.alias.length - a.alias.length || a.alias.localeCompare(b.alias));
}

let aliasCache: CompanyAlias[] | null = null;
function aliases(): CompanyAlias[] {
  if (!aliasCache) aliasCache = buildCompanyAliases();
  return aliasCache;
}

const YAHOO_BY_TABLE = new Map(SP500_CONSTITUENTS.map((row) => [row.symbol, row.yahoo] as const));
const TICKER_TAG_RE = /\((?:NYSE|NASDAQ|Nasdaq|NYSE American|Cboe)\s*:\s*([A-Z]{1,5}(?:\.[A-Z])?)\)|\$([A-Z]{1,5})\b/g;

/** 제목 → 언급된 S&P 500 회사(Yahoo 심볼), 처음 나온 순서. 없으면 빈 배열 */
export function matchSp500Companies(text: string, aliasList: readonly CompanyAlias[] = aliases()): string[] {
  if (!text) return [];
  const hits: { yahoo: string; index: number }[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(TICKER_TAG_RE)) {
    const ticker = match[1] ?? match[2];
    const yahoo = ticker ? YAHOO_BY_TABLE.get(ticker) : undefined;
    if (yahoo && !seen.has(yahoo)) {
      seen.add(yahoo);
      hits.push({ yahoo, index: match.index ?? 0 });
    }
  }
  let masked = text;
  for (const entry of aliasList) {
    const found = entry.re.exec(masked);
    if (!found) continue;
    // 긴 이름이 잡은 자리는 지워서 짧은 이름이 다시 잡지 않게 한다
    masked = masked.slice(0, found.index) + " ".repeat(entry.alias.length) + masked.slice(found.index + entry.alias.length);
    if (seen.has(entry.yahoo)) continue;
    seen.add(entry.yahoo);
    hits.push({ yahoo: entry.yahoo, index: found.index });
  }
  return hits.sort((a, b) => a.index - b.index).map((hit) => hit.yahoo);
}

/* ── 묶음과 판정 ─────────────────────────────────────────────── */

export const CORPORATE_FLASH_MAX_AGE_MS = 48 * 3_600_000;
export const CORPORATE_FLASH_LIMIT = 30;

type Candidate = { item: NewsStreamItem; symbols: string[]; event: CorporateEventDef | null; at: number };

function parseAt(pubDate: string): number {
  const at = Date.parse(pubDate);
  return Number.isFinite(at) ? at : 0;
}

/**
 * 뉴스 풀 → 기업 속보 목록. `verdictPool`은 판정에만 쓰는 넓은 풀(편집 데스크가 접은 같은 사건 기사 포함).
 */
export function selectCorporateFlash(
  items: readonly NewsStreamItem[],
  options: {
    lang?: "ko" | "en";
    now?: number;
    limit?: number;
    maxAgeMs?: number;
    verdictPool?: readonly NewsStreamItem[];
    aliasList?: readonly CompanyAlias[];
  } = {},
): CorporateFlashEntry[] {
  const lang = options.lang ?? "ko";
  const now = options.now ?? Date.now();
  const maxAge = options.maxAgeMs ?? CORPORATE_FLASH_MAX_AGE_MS;
  const limit = options.limit ?? CORPORATE_FLASH_LIMIT;
  const aliasList = options.aliasList ?? aliases();

  const toCandidate = (item: NewsStreamItem): Candidate | null => {
    const title = (item.title ?? "").trim();
    if (!title || hasCompanyNewsAdviceWording(title)) return null;
    const symbols = matchSp500Companies(title, aliasList);
    if (symbols.length === 0) return null;
    return { item, symbols, event: classifyCorporateEvent(title), at: parseAt(item.pubDate) };
  };

  const seenLinks = new Set<string>();
  const candidates: Candidate[] = [];
  for (const item of items) {
    const key = item.link || item.id;
    if (!key || seenLinks.has(key)) continue;
    seenLinks.add(key);
    const candidate = toCandidate(item);
    if (!candidate) continue;
    if (candidate.at > 0 && now - candidate.at > maxAge) continue;
    candidates.push(candidate);
  }
  if (candidates.length === 0) return [];

  // 판정용 풀 — 목록 기사 + 접힌 같은 사건 기사
  const pool: Candidate[] = [...candidates];
  const poolLinks = new Set(candidates.map((c) => c.item.link || c.item.id));
  for (const item of options.verdictPool ?? []) {
    const key = item.link || item.id;
    if (!key || poolLinks.has(key)) continue;
    poolLinks.add(key);
    const candidate = toCandidate(item);
    if (candidate) pool.push(candidate);
  }

  const keys = groupSameEventKeys(pool.map((c) => ({ title: c.item.title, pubDate: c.item.pubDate })));
  const groups = new Map<string, Candidate[]>();
  pool.forEach((candidate, index) => {
    const groupKey = `${candidate.symbols[0]}|${keys[index]}`;
    const list = groups.get(groupKey) ?? [];
    list.push(candidate);
    groups.set(groupKey, list);
  });

  const listed = new Set(candidates.map((c) => c.item.link || c.item.id));
  const out: CorporateFlashEntry[] = [];
  for (const group of groups.values()) {
    const shown = group.filter((c) => listed.has(c.item.link || c.item.id));
    if (shown.length === 0) continue;
    const info: FlashVerdictInfo = computeFlashVerdict(
      group.map((c) => ({
        publisher: c.item.publisher,
        source: c.item.source,
        trustTier: c.item.trustTier,
        title: c.item.title,
        summary: c.item.summary,
        link: c.item.link,
        outletVetted: c.item.outletVetted,
      })),
    );
    // 대표 기사 — 1등급 매체 먼저, 같으면 최신
    const lead = shown
      .slice()
      .sort((a, b) => (a.item.trustTier ?? 3) - (b.item.trustTier ?? 3) || b.at - a.at)[0]!;
    const symbols: string[] = [];
    for (const c of group) for (const s of c.symbols) if (!symbols.includes(s)) symbols.push(s);
    const event = group.map((c) => c.event).filter((e): e is CorporateEventDef => e != null).sort((a, b) => b.severity - a.severity)[0];
    const latest = Math.max(...group.map((c) => c.at));
    out.push({
      id: lead.item.id || lead.item.link,
      title: lang === "ko" && lead.item.titleKo ? lead.item.titleKo : lead.item.title,
      titleOriginal: lead.item.title,
      link: lead.item.link,
      source: lead.item.publisher || lead.item.source,
      trustTier: lead.item.trustTier ?? 3,
      summary: (lang === "ko" && lead.item.bodyKo ? lead.item.bodyKo : lead.item.summary) ?? null,
      pubDate: latest > 0 ? new Date(latest).toISOString() : lead.item.pubDate,
      symbols: [lead.symbols[0]!, ...symbols.filter((s) => s !== lead.symbols[0])].slice(0, 4),
      kind: event?.kind ?? "other",
      severity: event?.severity ?? 1,
      verdict: info.verdict,
      independentCount: info.independentCount,
      verdictSources: info.sources,
      tier1Confirmed: info.tier1Confirmed === true,
      clusterSize: group.length,
    });
  }
  return out
    .sort((a, b) => b.severity - a.severity || verdictOrder(a.verdict) - verdictOrder(b.verdict) || parseAt(b.pubDate) - parseAt(a.pubDate))
    .slice(0, limit);
}

function verdictOrder(verdict: FlashVerdict): number {
  return verdict === "confirmed" ? 0 : verdict === "likely" ? 1 : verdict === "solo" ? 2 : 3;
}
