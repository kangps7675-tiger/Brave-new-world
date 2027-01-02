/**
 * 좌표 없는 사건의 비좌표 1차 신호 연결.
 *
 * `useFlashPhysical`은 좌표가 있는 타격·선박 피격만 센서로 대조한다.
 * 제재·거시·사이버·공역·해역처럼 좌표가 없는 사건도 이미 받아 둔 1차 자료
 * (BGP 라우팅·전력 도매가·중앙은행 발표·SEC 공시·DSCA 무기수출·EU 가스 저장고)와
 * 시간창·나라·사안이 명확히 맞으면 근거 목록에 올려야 한다.
 *
 * 지키는 것
 *  - 좌표가 있는 사건은 여기서 다루지 않는다(사건 파일의 교차검증 축이 맡는다).
 *  - 나라가 사건 글에 이름으로 나와야 하고, 사안 낱말도 맞아야 한다.
 *  - 시간창을 벗어난 기록은 붙이지 않는다(스냅샷 7일, 공시·정책 30일, 가스 저장고 7일).
 *  - 판정 배지(확인·유력·자료 없음)는 바꾸지 않는다. 여기서 만드는 것은 근거 줄이다.
 *  - 직접 인과는 미확인임을 줄마다 적는다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크·저장소 없음).
 */

import type { StackItem } from "@/lib/incidentStack/build";
import { flashMatchText } from "@/lib/news/matchText";
import { bridgeKoToEn } from "@/lib/news/koEnBridge";
import { iso2ForCountryName } from "@/lib/dossierSignals";
import {
  DEFENSE_TOPIC,
  ENERGY_TOPIC,
  EU_MEMBERS,
  EUROZONE,
  FILINGS_WINDOW_DAYS,
} from "@/lib/dossierCrossVerify";
import type { BgpAnomalyKind, BgpRoutingPayload } from "@/lib/bgpRouting";
import type { PowerGridAlertKind, PowerGridPayload } from "@/lib/powerGrid";
import {
  CENTRAL_BANK_KEYWORD_LABELS,
  CENTRAL_BANK_META,
  type CentralBankCode,
  type CentralBankItem,
} from "@/lib/centralBankFeed";
import { secItemLabel, type SecFilingItem } from "@/lib/secFilings";
import { formatUsdCompact, type DscaFmsItem } from "@/lib/dscaFms";
import { AGSI_SITE_URL, type EuGasStoragePayload } from "@/lib/euGasStorage";
import type { EasaCzibPayload } from "@/lib/easaCzib";
import type { AirspaceClosureHit } from "@/lib/airspaceClosure";

const DAY_MS = 86_400_000;
/** BGP·전력 스냅샷은 지금 받은 값이다. 사건 시각과 이만큼 벌어지면 같은 때로 보지 않는다 */
export const NON_COORD_SNAPSHOT_WINDOW_DAYS = 7;
/** EU 가스 저장고 가스데이가 사건 시각과 이만큼 벌어지면 대조하지 않는다 */
export const NON_COORD_GAS_WINDOW_DAYS = 7;
/** 근거 목록에 올리는 최대 줄 수 */
export const NON_COORD_MAX_ROWS = 8;

export type NonCoordSignalRow = {
  id: string;
  title: string;
  issuer: string;
  /** 화면에 쓰는 날짜/시각 문자열 */
  date: string;
  href: string;
  kindLabel: string;
  note: string | null;
  summaryExcerpt: string | null;
  supports: string | null;
};

/* ── 사건 글이 가리킨 나라 ────────────────────────────────────── */

const CODE_ALIASES: Array<readonly [string, string]> = [
  ["united states", "US"],
  ["united states of america", "US"],
  ["usa", "US"],
  ["u.s.", "US"],
  ["u.s.a.", "US"],
  ["america", "US"],
  ["american", "US"],
  ["washington", "US"],
  ["united kingdom", "GB"],
  ["britain", "GB"],
  ["british", "GB"],
  ["uk", "GB"],
  ["south korea", "KR"],
  ["seoul", "KR"],
  ["north korea", "KP"],
  ["dprk", "KP"],
  ["pyongyang", "KP"],
  ["iranian", "IR"],
  ["tehran", "IR"],
  ["israeli", "IL"],
  ["russian", "RU"],
  ["moscow", "RU"],
  ["ukrainian", "UA"],
  ["kyiv", "UA"],
  ["chinese", "CN"],
  ["beijing", "CN"],
  ["taiwanese", "TW"],
  ["taipei", "TW"],
  ["japanese", "JP"],
  ["tokyo", "JP"],
  ["palestinian", "PS"],
  ["palestine", "PS"],
  ["gaza", "PS"],
  ["türkiye", "TR"],
  ["turkiye", "TR"],
  ["turkey", "TR"],
  ["turkish", "TR"],
  ["uae", "AE"],
  ["emirates", "AE"],
  ["saudi", "SA"],
  ["saudi arabia", "SA"],
  ["venezuelan", "VE"],
  ["yemeni", "YE"],
  ["syrian", "SY"],
  ["iraqi", "IQ"],
  ["lebanese", "LB"],
  ["pakistani", "PK"],
  ["indian", "IN"],
  ["afghan", "AF"],
  ["libyan", "LY"],
];

let aliasIndex: { re: RegExp; byAlias: Map<string, string> } | null = null;

function normalizeForScan(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function buildAliasIndex(): { re: RegExp; byAlias: Map<string, string> } {
  if (aliasIndex) return aliasIndex;
  const byAlias = new Map<string, string>();
  try {
    const dn = new Intl.DisplayNames(["en"], { type: "region" });
    for (let a = 65; a <= 90; a += 1) {
      for (let b = 65; b <= 90; b += 1) {
        const code = String.fromCharCode(a, b);
        let name: string | undefined;
        try {
          name = dn.of(code);
        } catch {
          name = undefined;
        }
        if (!name || name === code) continue;
        const key = normalizeForScan(name).replace(/[^a-z]+/g, " ").trim();
        if (key.length >= 4) byAlias.set(key, code);
      }
    }
  } catch {
    /* Intl.DisplayNames 가 없는 환경 — 손으로 적은 별칭만 쓴다 */
  }
  for (const [alias, code] of CODE_ALIASES) {
    byAlias.set(normalizeForScan(alias).replace(/[^a-z]+/g, " ").trim(), code);
  }
  const keys = [...byAlias.keys()].filter(Boolean).sort((x, y) => y.length - x.length);
  const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`(?<![a-z])(?:${keys.map(escape).join("|")})(?![a-z])`, "g");
  aliasIndex = { re, byAlias };
  return aliasIndex;
}

/**
 * 사건 글에 이름으로 나온 나라 ISO2 코드들. 한국어 이름은 브릿지가 보탠 영문 토큰과
 * 손으로 적은 별칭으로 읽는다. 없으면 빈 배열.
 */
export function nonCoordCountryIso2s(text: string): string[] {
  const bridged = bridgeKoToEn(text ?? "");
  if (!bridged.trim()) return [];
  const { re, byAlias } = buildAliasIndex();
  const lowered = normalizeForScan(bridged);
  const out = new Set<string>();
  for (const m of lowered.matchAll(re)) {
    const key = m[0].replace(/[^a-z]+/g, " ").trim();
    const code = byAlias.get(key);
    // 공용 이름 표가 «Russia»를 옛 코드 SU로 돌려준다(2027-01-02 확인) — 나라 코드는 RU로 쓴다
    if (code) out.add(code === "SU" ? "RU" : code);
  }
  // 대문자 US 는 소문자로 내리기 전에 따로 본다(대명사 us 와 구분)
  if (/\bUS\b|\bU\.S\./.test(text)) out.add("US");
  return [...out];
}

/* ── 사안 낱말 ─────────────────────────────────────────────── */

const CYBER_NETWORK_TOPIC =
  /\b(?:cyber\w*|hack\w*|ransomware|malware|internet|outage|blackout|network|bgp|routing|telecom\w*|communication\w*|data breach)\b|사이버|해킹|랜섬웨어|악성코드|인터넷|통신|네트워크|라우팅|유출/i;

/** 좌표 없는 사건에서도 1차 신호를 확인해 볼 만한 사안인가(센서 호출을 아끼기 위한 관문) */
const SIGNAL_TOPIC =
  /\b(?:cyber\w*|hack\w*|ransomware|malware|internet|outage|blackout|power grid|electricity|energy|natural gas|petroleum|crude|pipeline|refinery|storage|sanctions?|export control\w*|embargo|tariff\w*|defense|defence|missile\w*|weapons?|munitions|interest rates?|policy rate|inflation|central bank|federal reserve|european central bank|bank of japan|monetary policy|treasury|recession|unemployment|payrolls)\b|사이버|해킹|랜섬웨어|악성코드|인터넷|정전|전력|전기|에너지|가스|석유|원유|천연가스|제재|수출\s*통제|관세|방산|무기|미사일|금리|기준금리|물가|인플레이션|중앙은행|연준|국채|경기\s*침체|실업/i;

/** 공역·항공·공중 타격 사안 — EASA 분쟁지역 공지를 붙일 만한 글 */
const AIRSPACE_TOPIC =
  /\b(?:airspace|aviation|airports?|airlines?|flights?|air defen[cs]e|missiles?|drones?|air ?strikes?|strikes?|shot down|military|attack(?:s|ed)?|war|ceasefire|invasion|bombing)\b|공역|항공|공항|비행|방공|미사일|드론|공습|타격|격추|군사|전쟁|휴전|침공|폭격/i;

/** EASA 공지를 사건 뒤 이만큼 늦게 내도 같은 사건에 대한 반응으로 본다 */
export const NON_COORD_CZIB_AFTER_DAYS = 7;

export function needsNonCoordSignalSources(text: string): boolean {
  const bridged = bridgeKoToEn(text ?? "");
  return Boolean(bridged.trim()) && (SIGNAL_TOPIC.test(bridged) || AIRSPACE_TOPIC.test(bridged));
}

const BGP_ALERT_LABEL: Record<BgpAnomalyKind, { ko: string; en: string }> = {
  "prefix-drop": { ko: "프리픽스 감소", en: "prefix drop" },
  "prefix-surge": { ko: "프리픽스 급증", en: "prefix surge" },
  "asn-change": { ko: "ASN 수 변화", en: "ASN change" },
};
const POWER_ALERT_LABEL: Record<PowerGridAlertKind, { ko: string; en: string }> = {
  negative: { ko: "도매가 마이너스", en: "negative price" },
  spike: { ko: "도매가 스파이크", en: "price spike" },
  jump: { ko: "24시간 급변", en: "24h jump" },
};
const POWER_MARKET_ISO: Record<string, string> = { uk: "GB", de: "DE" };

const BANK_NAME_RE: Record<CentralBankCode, RegExp> = {
  FED: /\b(?:federal reserve|fomc|powell)\b|연준|연방준비/i,
  ECB: /\b(?:european central bank|ecb|lagarde)\b|유럽중앙은행/i,
  BOJ: /\b(?:bank of japan|boj|ueda)\b|일본은행/i,
};

type MacroCategory = "rates" | "inflation" | "employment" | "growth" | "monetary";

const KEYWORD_CATEGORY: Record<string, MacroCategory | undefined> = {
  "rate-decision": "rates",
  fomc: "rates",
  "monetary-policy": "monetary",
  projections: "monetary",
  minutes: "monetary",
  inflation: "inflation",
  employment: "employment",
  growth: "growth",
  tankan: "growth",
  liquidity: "monetary",
  swap: "monetary",
  "fx-intervention": "monetary",
  qe: "monetary",
  qt: "monetary",
  "digital-euro": "monetary",
};

function macroCategoriesOf(blob: string): Record<MacroCategory, boolean> {
  return {
    rates: /\b(?:interest rates?|rate (?:cut|hike|hold|decision|change)|policy rate|federal funds)\b|금리|기준금리/i.test(blob),
    inflation: /\b(?:inflation|cpi|consumer prices|price stability|disinflation|deflation)\b|물가|인플레이션|디플레이션/i.test(blob),
    employment: /\b(?:employment|payrolls?|unemployment|jobless|hiring)\b|고용|실업/i.test(blob),
    growth: /\b(?:economic growth|gdp|recession|slowdown)\b|성장률|경제\s?성장|경기\s?침체|불황/i.test(blob),
    monetary: /\b(?:monetary policy|central bank|federal reserve|fomc|quantitative (?:easing|tightening)|asset purchases?|liquidity|swap)\b|통화정책|중앙은행|연준|양적|유동성|스왑/i.test(blob),
  };
}

/* ── 도우미 ────────────────────────────────────────────────── */

function hasPoint(item: Pick<StackItem, "lat" | "lng">): boolean {
  return Number.isFinite(item.lat) && Number.isFinite(item.lng);
}

function stamp(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function dateOnlyMs(value: string | null | undefined): number {
  if (!value) return NaN;
  return Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00Z` : value);
}

function withinDays(atMs: number, baseMs: number, days: number): boolean {
  return Number.isFinite(atMs) && Number.isFinite(baseMs) && Math.abs(atMs - baseMs) <= days * DAY_MS;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeName(value: string | null | undefined): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim();
}

export type NonCoordEvidenceInput = {
  item: StackItem;
  /** 이미 보탠 매칭 글(`verdict.text`). 없으면 `flashMatchText(item)` */
  text?: string;
  en: boolean;
  powerGrid?: PowerGridPayload | null;
  bgpRouting?: BgpRoutingPayload | null;
  secFilings?: readonly SecFilingItem[] | null;
  dscaFms?: readonly DscaFmsItem[] | null;
  centralBank?: readonly CentralBankItem[] | null;
  euGas?: EuGasStoragePayload | null;
  easaCzib?: EasaCzibPayload | null;
  /** 뉴스 목록에서 잡은 공역 폐쇄 보도(`airspaceClosureHits`) */
  airspaceClosures?: readonly AirspaceClosureHit[] | null;
};

/**
 * 좌표 없는 사건에서 이미 받아 둔 1차 신호 가운데 시간창·나라·사안이 맞는 것만 근거 줄로 만든다.
 * 좌표가 있거나 사건 시각을 모르면 빈 배열을 돌려준다.
 */
export function nonCoordPrimarySignals(args: NonCoordEvidenceInput): NonCoordSignalRow[] {
  const { item, en } = args;
  if (hasPoint(item)) return [];
  const at = item.at;
  if (!Number.isFinite(at)) return [];
  const rawText = args.text?.trim() ? args.text : flashMatchText(item);
  const text = bridgeKoToEn(rawText);
  const blob = `${text} ${item.place ?? ""}`;
  const isoSet = new Set(nonCoordCountryIso2s(text));
  const rows: NonCoordSignalRow[] = [];
  const lang = en ? "en" : "ko";

  /* 1) BGP 라우팅 — 사건 글이 그 나라를 이름으로 부르고 통신·사이버 사안일 때 */
  const bgp =
    args.bgpRouting && args.bgpRouting.ok === true && Array.isArray(args.bgpRouting.countries)
      ? args.bgpRouting
      : null;
  if (bgp && CYBER_NETWORK_TOPIC.test(blob)) {
    for (const country of bgp.countries) {
      if (country.alerts.length === 0 || !isoSet.has(country.code) || !country.sourceUrl) continue;
      const observed = Date.parse(country.observedAt);
      if (!withinDays(observed, at, NON_COORD_SNAPSHOT_WINDOW_DAYS)) continue;
      const name = en ? country.nameEn : country.nameKo;
      const alerts = country.alerts.map((kind) => BGP_ALERT_LABEL[kind][lang]).join(", ");
      rows.push({
        id: `nc:bgp:${country.code}`,
        title: `${name} BGP ${alerts} · ${stamp(observed)}`,
        issuer: "RIPE NCC (RIPEstat)",
        date: stamp(observed),
        href: country.sourceUrl,
        kindLabel: en ? "Primary signal · BGP routing" : "1차 신호 · BGP 라우팅",
        note: en
          ? `Linked because the event text names ${country.nameEn} and a cyber or network topic. Current snapshot; no causal link confirmed.`
          : `사건 글에 나온 나라(${name})와 통신·사이버 사안이 맞아 연결했습니다. 지금 스냅샷 기준이고 직접 인과는 미확인입니다.`,
        summaryExcerpt: null,
        supports: null,
      });
    }
  }

  /* 2) 전력 도매가 — 그 나라(영국·독일)를 이름으로 부르고 에너지 사안일 때 */
  const power =
    args.powerGrid && args.powerGrid.ok === true && Array.isArray(args.powerGrid.markets)
      ? args.powerGrid
      : null;
  if (power && ENERGY_TOPIC.test(blob)) {
    for (const market of power.markets) {
      if (market.alerts.length === 0 || !market.sourceUrl) continue;
      const iso = POWER_MARKET_ISO[market.id];
      if (!iso || !isoSet.has(iso)) continue;
      const observed = Date.parse(market.observedAt);
      if (!withinDays(observed, at, NON_COORD_SNAPSHOT_WINDOW_DAYS)) continue;
      const name = en ? market.nameEn : market.nameKo;
      const alerts = market.alerts.map((kind) => POWER_ALERT_LABEL[kind][lang]).join(", ");
      const price = `${market.currency === "GBP" ? "£" : "€"}${market.price.toFixed(2)}/MWh`;
      rows.push({
        id: `nc:power:${market.id}`,
        title: `${name} ${alerts} ${price} · ${stamp(observed)}`,
        issuer: market.sourceName || (market.id === "uk" ? "Elexon BMRS" : "SMARD"),
        date: stamp(observed),
        href: market.sourceUrl,
        kindLabel: en ? "Primary signal · Power wholesale" : "1차 신호 · 전력 도매가",
        note: en
          ? `Linked because the event text names ${market.nameEn} and an energy topic. Current snapshot; no causal link confirmed.`
          : `사건 글에 나온 나라(${name})와 에너지 사안이 맞아 연결했습니다. 지금 스냅샷 기준이고 직접 인과는 미확인입니다.`,
        summaryExcerpt: null,
        supports: null,
      });
    }
  }

  /* 3) 중앙은행 발표 — 은행을 이름으로 부르거나 나라가 맞고, 사안 낱말이 함께 있을 때 */
  const cb: readonly CentralBankItem[] | null = Array.isArray(args.centralBank) ? args.centralBank : null;
  if (cb) {
    const categories = macroCategoriesOf(blob);
    const anyCategory = Object.values(categories).some(Boolean);
    const namedBanks = new Set<CentralBankCode>();
    for (const code of ["FED", "ECB", "BOJ"] as const) if (BANK_NAME_RE[code].test(blob)) namedBanks.add(code);
    if (/\bFed\b/.test(rawText)) namedBanks.add("FED");
    if (anyCategory) {
      let added = 0;
      for (const release of cb) {
        if (added >= 2) break;
        if (release.tier !== "high" || !release.sourceUrl) continue;
        const published = Date.parse(release.publishedAt);
        if (!withinDays(published, at, FILINGS_WINDOW_DAYS)) continue;
        const countryMatch =
          release.bank === "FED"
            ? isoSet.has("US")
            : release.bank === "BOJ"
              ? isoSet.has("JP")
              : [...isoSet].some((code) => EUROZONE.has(code));
        if (!namedBanks.has(release.bank) && !countryMatch) continue;
        const categoryHit = release.keywords.some((key) => {
          const category = KEYWORD_CATEGORY[key];
          return category != null && categories[category];
        });
        if (!categoryHit) continue;
        const meta = CENTRAL_BANK_META[release.bank as CentralBankCode];
        const bankName = meta ? meta.name[lang] : release.bankName;
        const keywords = release.keywords
          .slice(0, 2)
          .map((key) => CENTRAL_BANK_KEYWORD_LABELS[key]?.[lang] ?? key)
          .join(" · ");
        const date = release.publishedAt.slice(0, 10);
        rows.push({
          id: `nc:cb:${release.id}`,
          title: en
            ? `${bankName} release · ${release.title}${keywords ? ` · ${keywords}` : ""} · ${date}`
            : `${bankName} 발표 · ${release.title}${keywords ? ` · ${keywords}` : ""} · ${date}`,
          issuer: bankName,
          date: stamp(published),
          href: release.sourceUrl,
          kindLabel: en ? "Primary signal · Central bank" : "1차 신호 · 중앙은행 발표",
          note: en
            ? `Linked because the event text names the central bank or its country and a matching topic keyword. Recent ${FILINGS_WINDOW_DAYS}-day record; no causal link confirmed.`
            : `사건 글의 중앙은행·나라와 사안 핵심어가 맞아 연결한 최근 ${FILINGS_WINDOW_DAYS}일 발표입니다. 직접 인과는 미확인입니다.`,
          summaryExcerpt: release.summary ? release.summary.slice(0, 240) : null,
          supports: null,
        });
        added += 1;
      }
    }
  }

  /* 4) SEC 공시 — 기업 이름이 글에 직접 나오거나, 미국의 방산·에너지 사안일 때 */
  const sec: readonly SecFilingItem[] | null = Array.isArray(args.secFilings) ? args.secFilings : null;
  if (sec) {
    const defense = DEFENSE_TOPIC.test(blob);
    const energy = ENERGY_TOPIC.test(blob);
    for (const filing of sec) {
      const filed = dateOnlyMs(filing.filingDate);
      if (!withinDays(filed, at, FILINGS_WINDOW_DAYS) || !filing.documentUrl) continue;
      const mentioned = new RegExp(
        `\\b${escapeRegExp(filing.ticker)}\\b|\\b${escapeRegExp(filing.company)}\\b`,
        "i",
      ).test(blob);
      const sectorTopic = (filing.sector === "defense" && defense) || (filing.sector === "energy" && energy);
      if (!mentioned && !(isoSet.has("US") && sectorTopic)) continue;
      const items = filing.items
        .filter((code) => code !== "9.01")
        .slice(0, 2)
        .map((code) => secItemLabel(code, en))
        .join(" · ");
      rows.push({
        id: `nc:sec:${filing.id}`,
        title: en
          ? `${filing.company} (${filing.ticker}) ${filing.form} filing · ${filing.filingDate}${items ? ` · ${items}` : ""}`
          : `${filing.company}(${filing.ticker}) ${filing.form} 공시 · ${filing.filingDate}${items ? ` · ${items}` : ""}`,
        issuer: "SEC EDGAR",
        date: stamp(filed),
        href: filing.documentUrl,
        kindLabel: en ? "Primary signal · SEC filing" : "1차 신호 · SEC 공시",
        note: en
          ? mentioned
            ? `The event text names ${filing.company}. Recent ${FILINGS_WINDOW_DAYS}-day filing; no causal link confirmed.`
            : `US and ${filing.sector} topic match. Recent ${FILINGS_WINDOW_DAYS}-day filing; no causal link confirmed.`
          : mentioned
            ? `사건 글에 나온 기업 이름(${filing.company})이 있는 최근 ${FILINGS_WINDOW_DAYS}일 공시입니다. 직접 인과는 미확인입니다.`
            : `사건 글의 나라(미국)와 주제(${filing.sector === "defense" ? "방산" : "에너지"})가 맞는 최근 ${FILINGS_WINDOW_DAYS}일 공시입니다. 직접 인과는 미확인입니다.`,
        summaryExcerpt: null,
        supports: null,
      });
    }
  }

  /* 5) DSCA 무기수출 공고 — 나라와 방산 사안이 맞을 때 */
  const dsca: readonly DscaFmsItem[] | null = Array.isArray(args.dscaFms) ? args.dscaFms : null;
  const placeNorm = normalizeName(item.place);
  if (dsca) {
    const defense = DEFENSE_TOPIC.test(blob);
    for (const notice of dsca) {
      const published = dateOnlyMs(notice.publishedDate);
      if (!withinDays(published, at, FILINGS_WINDOW_DAYS) || !notice.sourceUrl) continue;
      const noticeIso = iso2ForCountryName(notice.country) ?? iso2ForCountryName(notice.purchaser);
      const countryNorm = normalizeName(notice.country);
      const countryMatch =
        (noticeIso != null && isoSet.has(noticeIso)) ||
        (countryNorm.length >= 3 &&
          placeNorm.length >= 3 &&
          (placeNorm === countryNorm ||
            (placeNorm.includes(countryNorm) && countryNorm.length >= 4) ||
            (countryNorm.includes(placeNorm) && placeNorm.length >= 4)));
      const systemMentioned = Boolean(notice.system) && blob.toLowerCase().includes(notice.system.toLowerCase());
      if (!countryMatch || !(defense || systemMentioned)) continue;
      const value = formatUsdCompact(notice.valueUsd) || notice.valueText;
      rows.push({
        id: `nc:dsca:${notice.id}`,
        title: en
          ? `${notice.country} arms sales notice · ${notice.system || notice.title}${value ? ` · ${value}` : ""} · ${notice.publishedDate}`
          : `${notice.country} 무기수출 공고 · ${notice.system || notice.title}${value ? ` · ${value}` : ""} · ${notice.publishedDate}`,
        issuer: "DSCA FMS",
        date: stamp(published),
        href: notice.sourceUrl,
        kindLabel: en ? "Primary signal · Arms sales notice" : "1차 신호 · 무기수출 공고",
        note: en
          ? `The event text names the purchaser country and a defense topic. Recent ${FILINGS_WINDOW_DAYS}-day notice; no causal link confirmed.`
          : `사건 글에 나온 나라와 무기·방산 사안이 맞는 최근 ${FILINGS_WINDOW_DAYS}일 무기수출 공고입니다. 직접 인과는 미확인입니다.`,
        summaryExcerpt: notice.summary ? notice.summary.slice(0, 240) : null,
        supports: null,
      });
    }
  }

  /* 6) EU 가스 저장고 — 에너지 사안이고 그 나라(또는 EU)의 가스데이가 가까울 때 */
  const gas = args.euGas && args.euGas.ok === true && args.euGas.available !== false ? args.euGas : null;
  if (gas && ENERGY_TOPIC.test(blob)) {
    let countryRow: (typeof gas.countries)[number] | null = null;
    for (const code of isoSet) {
      const row = gas.countries.find((gasRow) => gasRow.code === code) ?? null;
      if (row && row.fillPct != null) {
        countryRow = row;
        break;
      }
    }
    const euRow = !countryRow && [...isoSet].some((code) => EU_MEMBERS.has(code)) ? gas.eu : null;
    const row = countryRow ?? euRow;
    if (row && row.fillPct != null) {
      const gasDay = row.gasDay ?? gas.gasDay;
      const gasDayMs = dateOnlyMs(gasDay);
      if (Number.isFinite(gasDayMs) && withinDays(gasDayMs, at, NON_COORD_GAS_WINDOW_DAYS)) {
        const name = countryRow ? (en ? countryRow.nameEn : countryRow.nameKo) : "EU";
        const change = row.fillChangePctPt;
        const changeText = change != null ? `${change > 0 ? "+" : ""}${change.toFixed(1)}%p` : null;
        rows.push({
          id: `nc:gas:${countryRow?.code ?? "EU"}`,
          title: en
            ? `${name} gas storage ${row.fillPct.toFixed(1)}% full (${gasDay})${changeText ? ` · ${changeText} vs previous day` : ""}`
            : `${name} 가스 저장고 충전율 ${row.fillPct.toFixed(1)}% (${gasDay})${changeText ? ` · 전일 대비 ${changeText}` : ""}`,
          issuer: "GIE AGSI+",
          date: stamp(gasDayMs),
          href: AGSI_SITE_URL,
          kindLabel: en ? "Primary signal · EU gas storage" : "1차 신호 · EU 가스 저장고",
          note: en
            ? `Linked because the event text names ${name} and an energy topic. Gas-day snapshot; no causal link confirmed.`
            : `사건 글에 나온 나라(${name})와 에너지 사안이 맞아 연결한 가스데이 저장고 충전율입니다. 직접 인과는 미확인입니다.`,
          summaryExcerpt: null,
          supports: null,
        });
      }
    }
  }

  /* 7) EASA 분쟁지역 공지 — 그 나라를 이름으로 부르고 공역·군사 사안일 때. 공지는 «고위험 경고»이지 «공역 폐쇄»가 아니다 */
  const czib = args.easaCzib && args.easaCzib.ok === true && Array.isArray(args.easaCzib.items) ? args.easaCzib : null;
  if (czib && AIRSPACE_TOPIC.test(blob)) {
    let added = 0;
    for (const notice of czib.items) {
      if (added >= 2) break;
      if (!notice.url || !notice.countries.some((code) => isoSet.has(code))) continue;
      const issued = dateOnlyMs(notice.issuedOn);
      if (!Number.isFinite(issued) || issued > at + NON_COORD_CZIB_AFTER_DAYS * DAY_MS) continue;
      const validUntil = notice.validUntil ? dateOnlyMs(notice.validUntil) : Number.NaN;
      if (Number.isFinite(validUntil) && validUntil + DAY_MS <= at) continue;
      const after = issued > at;
      const validText = notice.validUntil
        ? en
          ? `valid until ${notice.validUntil}, unless reviewed earlier`
          : `유효 ${notice.validUntil}까지(그 전에 바뀔 수 있음)`
        : en
          ? "no end date listed"
          : "유효 기간 표시 없음";
      rows.push({
        id: `nc:easa:${notice.number}`,
        title: en
          ? `EASA conflict zone bulletin · ${notice.subject} (${notice.number}) · issued ${notice.issuedOn}`
          : `EASA 분쟁지역 공지 · ${notice.subject} (${notice.number}) · 발행 ${notice.issuedOn}`,
        issuer: "EASA",
        date: stamp(issued),
        href: notice.url,
        kindLabel: en ? "Primary signal · Airspace risk notice" : "1차 신호 · 공역 위험 공지",
        note: en
          ? `Linked because the event text names ${notice.countryNames.join(", ")} and an airspace or military topic. EASA rates the airspace high-risk (${validText}). ${
              after ? "The bulletin was issued after the event. " : ""
            }It is a risk warning, not a closure: closures are declared by the country's own NOTAM, which we do not collect. No causal link confirmed.`
          : `사건 글에 나온 나라(${notice.countryNames.join(", ")})와 공역·군사 사안이 맞아 연결했습니다. EASA가 그 공역을 고위험으로 알린 공지이며 ${validText}. ${
              after ? "공지는 사건 뒤에 나왔습니다. " : ""
            }위험 경고이지 공역 폐쇄가 아닙니다. 폐쇄는 그 나라가 NOTAM으로 선언하고 우리는 NOTAM 원문을 모으지 않습니다. 직접 인과는 미확인입니다.`,
        summaryExcerpt: notice.airspace ? notice.airspace.slice(0, 240) : null,
        supports: null,
      });
      added += 1;
    }
  }

  /* 8) 공역 폐쇄 보도 — 사건 글이 그 나라를 이름으로 부르고, 24시간 안에 «그 나라가 공역을 닫았다»는 보도가 있을 때 */
  const closures: readonly AirspaceClosureHit[] = Array.isArray(args.airspaceClosures) ? args.airspaceClosures : [];
  if (closures.length > 0) {
    let added = 0;
    for (const hit of closures) {
      if (added >= 2) break;
      if (hit.id === item.id || !hit.link || !hit.countries.some((code) => isoSet.has(code))) continue;
      if (Math.abs(hit.at - at) > DAY_MS) continue;
      const code = hit.countries[0]!;
      const kindText =
        hit.kind === "closed"
          ? en ? "airspace closure reported" : "공역 폐쇄 보도"
          : hit.kind === "restricted"
            ? en ? "partial airspace restriction reported" : "공역 일부 제한 보도"
            : en ? "airspace reopening reported" : "공역 재개방 보도";
      rows.push({
        id: `nc:closure:${code}:${hit.kind}`,
        title: `${code} ${kindText} · ${hit.source} · ${stamp(hit.at)}`,
        issuer: hit.source,
        date: stamp(hit.at),
        href: hit.link,
        kindLabel: en ? "Report · Airspace closure" : "보도 · 공역 폐쇄",
        note: en
          ? `A news item (“${hit.title.slice(0, 120)}”) says this. It is a report, not a NOTAM: we do not collect NOTAMs, so the closure itself is unconfirmed. Counted by the normal media rules; no causal link confirmed.`
          : `뉴스 기사(「${hit.title.slice(0, 120)}」)가 이렇게 전합니다. 보도일 뿐 NOTAM 확인이 아니며 우리는 NOTAM을 모으지 않아 폐쇄 자체는 미확인입니다. 확인·유력 판정은 기존 매체 규칙으로 셉니다. 직접 인과는 미확인입니다.`,
        summaryExcerpt: null,
        supports: null,
      });
      added += 1;
    }
  }

  const seen = new Set<string>();
  const unique = rows.filter((row) => {
    if (!row.href || seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
  return unique
    .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0))
    .slice(0, NON_COORD_MAX_ROWS);
}
