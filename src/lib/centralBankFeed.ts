import { parseRssItems } from "@/lib/warRisk/rss";

/**
 * 중앙은행(Fed·ECB·BOJ) 직통 발표 피드.
 *
 * 공개된 공식 RSS만 키 없이 읽는다. 기관마다 주소가 다르고, 한 기관이 죽어도 나머지는 살린다.
 * 셋 다 실패하면 빈 배열과 `ok:false`다 — 발표를 지어내지 않는다.
 *
 * - Fed: `press_monetary.xml`(통화정책)과 `press_all.xml`(전체 보도자료). 전체 피드에는 규제·집행
 *   조치가 대부분이라 통화정책·긴급 유동성·스왑·외환·QT/QE와 걸리는 항목만 더한다.
 * - ECB: `press.html`(보도자료·연설·인터뷰).
 * - BOJ: `whatsnew.xml`(영문 공지 전체 — 통화정책 결정·통계·연구논문).
 */

export type CentralBankCode = "FED" | "ECB" | "BOJ";
export type CentralBankTier = "high" | "normal";

export type CentralBankItem = {
  id: string;
  bank: CentralBankCode;
  bankName: string;
  title: string;
  summary: string;
  /** 발표 시각 ISO 8601 (UTC) */
  publishedAt: string;
  tier: CentralBankTier;
  /** 핵심어 태그 id — 화면 이름은 CENTRAL_BANK_KEYWORD_LABELS */
  keywords: string[];
  sourceUrl: string;
  lat: number;
  lng: number;
};

export type CentralBankSourceStatus = {
  bank: CentralBankCode;
  ok: boolean;
  count: number;
  /** 실패 사유 — 화면에는 쓰지 않고 진단에만 쓴다 */
  error?: string;
};

export type CentralBankFeedPayload = {
  ok: boolean;
  fetchedAt: string;
  items: CentralBankItem[];
  sources: CentralBankSourceStatus[];
};

type BankConfig = {
  bankName: string;
  lat: number;
  lng: number;
  feeds: readonly string[];
};

/** 중앙은행 본부 좌표 — 지구본 이동에 쓴다 */
export const CENTRAL_BANKS: Record<CentralBankCode, BankConfig> = {
  FED: {
    bankName: "Federal Reserve",
    lat: 38.8921,
    lng: -77.044,
    feeds: [
      "https://www.federalreserve.gov/feeds/press_monetary.xml",
      "https://www.federalreserve.gov/feeds/press_all.xml",
    ],
  },
  ECB: {
    bankName: "European Central Bank",
    lat: 50.1094,
    lng: 8.7036,
    feeds: ["https://www.ecb.europa.eu/rss/press.html"],
  },
  BOJ: {
    bankName: "Bank of Japan",
    lat: 35.6856,
    lng: 139.7514,
    feeds: ["https://www.boj.or.jp/en/rss/whatsnew.xml"],
  },
};

export const CENTRAL_BANK_ORDER: readonly CentralBankCode[] = ["FED", "ECB", "BOJ"];

export const CENTRAL_BANK_META: Record<
  CentralBankCode,
  { name: { ko: string; en: string }; city: { ko: string; en: string } }
> = {
  FED: {
    name: { ko: "미국 연방준비제도", en: "Federal Reserve" },
    city: { ko: "워싱턴 DC", en: "Washington, D.C." },
  },
  ECB: {
    name: { ko: "유럽중앙은행", en: "European Central Bank" },
    city: { ko: "프랑크푸르트", en: "Frankfurt" },
  },
  BOJ: {
    name: { ko: "일본은행", en: "Bank of Japan" },
    city: { ko: "도쿄", en: "Tokyo" },
  },
};

export const CENTRAL_BANK_KEYWORD_LABELS: Record<string, { ko: string; en: string }> = {
  "rate-decision": { ko: "금리 결정", en: "Rate decision" },
  fomc: { ko: "FOMC", en: "FOMC" },
  minutes: { ko: "의사록", en: "Minutes" },
  projections: { ko: "경제 전망", en: "Projections" },
  "monetary-policy": { ko: "통화정책", en: "Monetary policy" },
  liquidity: { ko: "유동성", en: "Liquidity" },
  swap: { ko: "스왑", en: "Swap" },
  "fx-intervention": { ko: "외환 개입", en: "FX intervention" },
  qe: { ko: "양적 완화", en: "QE" },
  qt: { ko: "양적 긴축", en: "QT" },
  inflation: { ko: "물가", en: "Inflation" },
  employment: { ko: "고용", en: "Employment" },
  growth: { ko: "성장", en: "Growth" },
  tankan: { ko: "단칸", en: "Tankan" },
  "digital-euro": { ko: "디지털 유로", en: "Digital euro" },
  speech: { ko: "연설·인터뷰", en: "Speech / interview" },
};

/** 제목에 걸리는 핵심어 순서. 앞에서부터 최대 4개만 단다 */
const KEYWORD_RULES: ReadonlyArray<{ id: string; pattern: RegExp }> = [
  {
    id: "rate-decision",
    pattern:
      /\bFOMC statement\b|\bmonetary policy decisions?\b|change in the guideline for money market operations|\b(?:interest|policy|key|benchmark) rates?\b|\brate (?:decision|cut|hike|increase|decrease)\b/i,
  },
  { id: "fomc", pattern: /\bFOMC\b|Federal Open Market Committee/i },
  { id: "minutes", pattern: /\bminutes\b/i },
  { id: "projections", pattern: /\bprojections?\b|\boutlook report\b/i },
  { id: "monetary-policy", pattern: /monetary policy|money market operations|monetary control/i },
  {
    id: "liquidity",
    pattern: /\bliquidity\b|\bdiscount window\b|\brepurchases?\b|\brepo\b|complementary deposit facility/i,
  },
  { id: "swap", pattern: /\bswaps?\b/i },
  {
    id: "fx-intervention",
    pattern: /foreign exchange|exchange[- ]rates?|\bFX\b.*intervention|currency intervention/i,
  },
  {
    id: "qe",
    pattern:
      /quantitative easing|asset purchases?|bond purchases?|securities purchases?|outright purchases?|ETF purchases?|JGB purchases?|\bPEPP\b|pandemic emergency purchase/i,
  },
  { id: "qt", pattern: /quantitative tightening|balance sheet|run-?off/i },
  { id: "inflation", pattern: /inflation|consumer prices?|price index|\bCPI\b|\bwages?\b/i },
  { id: "employment", pattern: /employment|unemployment|payrolls?|labou?r market|\bjobs\b/i },
  { id: "growth", pattern: /\bgrowth\b|\bGDP\b|real exports|real imports|economic activity/i },
  { id: "tankan", pattern: /\btankan\b/i },
  { id: "digital-euro", pattern: /digital euro/i },
  { id: "speech", pattern: /\binterview\b|\bspeech\b|\bremarks\b/i },
];

const MAX_KEYWORDS = 4;

/**
 * 중요도 분류 — 금리 결정, 통화정책 성명·의사록·전망, 긴급 유동성·스왑·외환 개입, QT/QE.
 * 연구논문·통계 표는 제목에 ETF 매입 같은 말이 있어도 normal로 둔다.
 */
const HIGH_IMPACT_PATTERNS: readonly RegExp[] = [
  /\bFOMC statement\b/i,
  /\bminutes of the federal open market committee\b/i,
  /\beconomic projections\b/i,
  /\bmonetary policy (?:decisions?|statements?)\b/i,
  /\bstatement on monetary policy\b/i,
  /\bchange in the guideline for money market operations\b/i,
  /\bcomplementary deposit facility\b/i,
  /\bkey ECB interest rates\b/i,
  /\b(?:cuts?|raises?|lowers?|lifts?|holds?) (?:its )?(?:key |benchmark |policy )?(?:interest )?rates?\b/i,
  /\b(?:rate|rates) (?:cut|hike|increase|decrease)\b/i,
  /\bemergency\b/i,
  /\bliquidity (?:facility|swap|support|injection|provision|assistance)\b/i,
  /\bswap (?:line|facility|arrangement)\b|\bcurrency swap\b|\bFX swap\b/i,
  /\b(?:foreign exchange|currency|FX) (?:intervention|operations?)\b|\bexchange[- ]rate intervention\b/i,
  /\b(?:quantitative easing|quantitative tightening|asset purchases?|bond purchases?|outright purchases?|securities purchases?|balance sheet|pandemic emergency purchase)\b/i,
  /\bdiscount window\b/i,
];

export function classifyCentralBankTier(title: string): CentralBankTier {
  const text = title.trim();
  if (!text) return "normal";
  if (/^\(research paper\)/i.test(text)) return "normal";
  return HIGH_IMPACT_PATTERNS.some((re) => re.test(text)) ? "high" : "normal";
}

export function extractCentralBankKeywords(bank: CentralBankCode, title: string): string[] {
  const text = title.trim();
  if (!text) return [];
  const found: string[] = [];
  for (const rule of KEYWORD_RULES) {
    if (found.length >= MAX_KEYWORDS) break;
    if (rule.pattern.test(text)) found.push(rule.id);
  }
  // FOMC 문건은 통화정책 문서다 — 제목에 'monetary policy'가 없어도 태그를 붙인다
  if (found.includes("fomc") && !found.includes("monetary-policy") && found.length < MAX_KEYWORDS) {
    found.push("monetary-policy");
  }
  // ECB 연설·인터뷰 제목은 "이름: 제목" 꼴이다 ("Tankan (Dec.): ..." 같은 통계 제목과 겹치지 않게 ECB만 본다)
  if (bank === "ECB" && found.length < MAX_KEYWORDS && !found.includes("speech") && /^[^:]{2,60}:\s/.test(text)) {
    found.push("speech");
  }
  return found;
}

const FETCH_TIMEOUT_MS = 9_000;
const USER_AGENT = "conflict-view/0.2 (+https://conflict-view.vercel.app; central bank direct feed)";
const MAX_ITEMS_PER_BANK = 10;
const SUMMARY_MAX = 280;

type RawFeedItem = {
  title: string;
  link: string;
  pubDate: string | null;
  description: string;
};

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function cleanSummary(title: string, description: string): string {
  const desc = description.replace(/\s+/g, " ").trim();
  if (!desc || desc.toLowerCase() === title.toLowerCase()) return "";
  return desc.length > SUMMARY_MAX ? `${desc.slice(0, SUMMARY_MAX - 1)}…` : desc;
}

function toIsoDate(raw: string | null): string | null {
  if (!raw) return null;
  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return null;
  return new Date(ts).toISOString();
}

async function fetchFeedItems(url: string, fetchImpl: typeof fetch): Promise<RawFeedItem[] | null> {
  try {
    const res = await fetchImpl(url, {
      headers: {
        Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.1",
        "User-Agent": USER_AGENT,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const xml = await res.text();
    if (!/<(?:rss|channel|item)[\s>]/i.test(xml)) return null;
    const items = parseRssItems(xml);
    return items.length > 0 ? items : null;
  } catch {
    return null;
  }
}

/** Fed 전체 보도자료에서 통화정책과 직접 걸리는 것만 고른다 */
function isFedAllRelevant(title: string): boolean {
  if (classifyCentralBankTier(title) === "high") return true;
  return /monetary policy|\bFOMC\b|Federal Open Market Committee|federal funds|discount rate|reserve requirements?/i.test(
    title,
  );
}

async function loadBankItems(bank: CentralBankCode, fetchImpl: typeof fetch): Promise<CentralBankItem[]> {
  const config = CENTRAL_BANKS[bank];
  const settled = await Promise.allSettled(config.feeds.map((url) => fetchFeedItems(url, fetchImpl)));
  const perFeed = settled.map((result) => (result.status === "fulfilled" ? result.value : null));
  if (perFeed.every((feed) => feed === null)) {
    throw new Error(`${bank} feeds unavailable`);
  }

  const raw: RawFeedItem[] = [];
  if (bank === "FED") {
    const [monetary, all] = perFeed;
    if (monetary) raw.push(...monetary);
    if (all) raw.push(...all.filter((item) => isFedAllRelevant(item.title)));
  } else {
    for (const feed of perFeed) {
      if (feed) raw.push(...feed);
    }
  }

  const seenLinks = new Set<string>();
  const items: CentralBankItem[] = [];
  for (const item of raw) {
    const title = item.title.replace(/\s+/g, " ").trim();
    const link = item.link.trim();
    if (!title || !link) continue;
    if (seenLinks.has(link)) continue;
    const publishedAt = toIsoDate(item.pubDate);
    if (!publishedAt) continue;
    seenLinks.add(link);
    items.push({
      id: `cb-${bank.toLowerCase()}-${fnv1aHex(`${link}|${title}`)}`,
      bank,
      bankName: config.bankName,
      title,
      summary: cleanSummary(title, item.description ?? ""),
      publishedAt,
      tier: classifyCentralBankTier(title),
      keywords: extractCentralBankKeywords(bank, title),
      sourceUrl: link,
      lat: config.lat,
      lng: config.lng,
    });
  }

  items.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return items.slice(0, MAX_ITEMS_PER_BANK);
}

/**
 * 세 기관 피드를 한 번에 읽는다.
 *
 * 기관 하나가 실패해도 나머지는 그대로 싣는다(`Promise.allSettled`). 전부 실패하면 `ok:false`와
 * 빈 배열이다. 받은 항목은 발표 시각 내림차순으로 섞는다.
 */
export async function loadCentralBankFeed(
  options: { fetchImpl?: typeof fetch } = {},
): Promise<CentralBankFeedPayload> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const settled = await Promise.allSettled(
    CENTRAL_BANK_ORDER.map(async (bank) => ({ bank, items: await loadBankItems(bank, fetchImpl) })),
  );

  const items: CentralBankItem[] = [];
  const sources: CentralBankSourceStatus[] = [];
  settled.forEach((result, index) => {
    const bank = CENTRAL_BANK_ORDER[index]!;
    if (result.status === "fulfilled" && result.value.items.length > 0) {
      items.push(...result.value.items);
      sources.push({ bank, ok: true, count: result.value.items.length });
      return;
    }
    const reason =
      result.status === "rejected"
        ? result.reason instanceof Error
          ? result.reason.message
          : String(result.reason)
        : "empty";
    sources.push({ bank, ok: false, count: 0, error: reason });
  });

  items.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return {
    ok: items.length > 0,
    fetchedAt: new Date().toISOString(),
    items,
    sources,
  };
}
