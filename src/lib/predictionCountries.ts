import { resolveMarketKeywords, subjectById, type SubjectEntry } from "@/lib/polymarket/keywords";
import type { PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 「2 예측」 모드 — 예측시장 질문을 *실제로* 나온 주체에만 연결해 지도에 강조할 국가·지역을 고른다.
 *
 * 지어낸 매핑은 없다. Polymarket 마켓의 `primarySubjectId`·`keywordIds`는 이미 서버가 질문에서
 * 뽑아 둔 핵심어(`lib/polymarket/keywords.ts` SUBJECTS)이고, 그 표의 `focus` 좌표를 그대로 쓴다.
 * 국가 주체는 countries.json의 ISO3(`id`)로 국가 윤곽을 강조하고, 해협·해역·조직·인물처럼
 * 국가가 아닌 주체는 ISO3 없이 좌표 점(지역 링)으로만 표시한다 — 국가로 부풀리지 않는다.
 */

/** Polymarket 주체 id → countries.json ISO3 (실제 국가 주체만. 해역·조직·인물은 넣지 않는다) */
export const SUBJECT_COUNTRY_ISO3: Readonly<Record<string, string>> = {
  // 중동
  iran: "IRN",
  israel: "ISR",
  lebanon: "LBN",
  syria: "SYR",
  yemen: "YEM",
  saudi: "SAU",
  oman: "OMN",
  kuwait: "KWT",
  uae: "ARE",
  qatar: "QAT",
  bahrain: "BHR",
  iraq: "IRQ",
  turkey: "TUR",
  egypt: "EGY",
  jordan: "JOR",
  // 러시아·우크라이나·유럽
  ukraine: "UKR",
  russia: "RUS",
  belarus: "BLR",
  moldova: "MDA",
  poland: "POL",
  germany: "DEU",
  "united-kingdom": "GBR",
  france: "FRA",
  italy: "ITA",
  spain: "ESP",
  netherlands: "NLD",
  belgium: "BEL",
  sweden: "SWE",
  norway: "NOR",
  finland: "FIN",
  denmark: "DNK",
  ireland: "IRL",
  austria: "AUT",
  switzerland: "CHE",
  czechia: "CZE",
  hungary: "HUN",
  romania: "ROU",
  bulgaria: "BGR",
  serbia: "SRB",
  greece: "GRC",
  portugal: "PRT",
  armenia: "ARM",
  azerbaijan: "AZE",
  kazakhstan: "KAZ",
  // 아시아
  taiwan: "TWN",
  china: "CHN",
  "north-korea": "PRK",
  "south-korea": "KOR",
  japan: "JPN",
  india: "IND",
  pakistan: "PAK",
  philippines: "PHL",
  myanmar: "MMR",
  vietnam: "VNM",
  thailand: "THA",
  indonesia: "IDN",
  malaysia: "MYS",
  singapore: "SGP",
  cambodia: "KHM",
  bangladesh: "BGD",
  "sri-lanka": "LKA",
  afghanistan: "AFG",
  // 아메리카
  "united-states": "USA",
  canada: "CAN",
  mexico: "MEX",
  venezuela: "VEN",
  cuba: "CUB",
  guyana: "GUY",
  colombia: "COL",
  panama: "PAN",
  brazil: "BRA",
  argentina: "ARG",
  chile: "CHL",
  peru: "PER",
  haiti: "HTI",
  ecuador: "ECU",
  bolivia: "BOL",
  // 아프리카·오세아니아
  sudan: "SDN",
  libya: "LBY",
  nigeria: "NGA",
  kenya: "KEN",
  ethiopia: "ETH",
  somalia: "SOM",
  morocco: "MAR",
  algeria: "DZA",
  tunisia: "TUN",
  "south-africa": "ZAF",
  "congo-drc": "COD",
  rwanda: "RWA",
  uganda: "UGA",
  chad: "TCD",
  cameroon: "CMR",
  zimbabwe: "ZWE",
  mozambique: "MOZ",
  australia: "AUS",
  "new-zealand": "NZL",
};

export type PredictionHighlight = {
  /** Polymarket 주체 id (SUBJECTS) */
  subjectId: string;
  /** countries.json의 ISO3 — 국가 주체일 때만. 해역·조직·인물은 null */
  iso3: string | null;
  ko: string;
  en: string;
  /** 이 주체의 좌표 — 국가면 중심, 해역·인물은 사전에 적힌 지점. 좌표가 없으면 null */
  lat: number | null;
  lng: number | null;
};

/** 주체 하나 → 강조 표시. 모르는 id이거나 좌표·국가가 모두 없으면 null */
export function subjectHighlight(subjectId: string | null | undefined): PredictionHighlight | null {
  if (!subjectId) return null;
  const subject: SubjectEntry | null = subjectById(subjectId);
  if (!subject) return null;
  const iso3 = SUBJECT_COUNTRY_ISO3[subjectId] ?? null;
  const lat = subject.focus?.lat ?? null;
  const lng = subject.focus?.lng ?? null;
  if (iso3 == null && lat == null) return null;
  return { subjectId, iso3, ko: subject.ko, en: subject.en, lat, lng };
}

/** 마켓이 실제로 다루는 주체 — 서버(`markets.ts`)와 같은 함수로 질문에서 주체를 다시 뽑는다.
 * 시장 객체에는 primarySubjectId가 실리지 않으므로(질문·제목·태그·keywordIds만 온다) 같은 사전을 쓴다. */
export function marketHighlight(
  market:
    | Pick<PolymarketMarket, "question" | "eventTitle" | "tags" | "keywordIds" | "focus">
    | null
    | undefined,
): PredictionHighlight | null {
  if (!market) return null;
  const kw = resolveMarketKeywords([market.question, market.eventTitle, market.tags]);
  const fromPrimary = subjectHighlight(kw.primarySubjectId ?? null);
  if (fromPrimary) return fromPrimary;
  // 질문에서 주체를 못 잡았으면 질문의 주체 id → 시장 keywordIds 순으로 본다
  for (const id of [...kw.questionSubjectIds, ...(Array.isArray(market.keywordIds) ? market.keywordIds : [])]) {
    const hit = subjectHighlight(id);
    if (hit) return hit;
  }
  // 주체 사전에 없는 이름이라도 초점이 있으면 지역 점으로만 표시한다
  if (market.focus && Number.isFinite(market.focus.lat) && Number.isFinite(market.focus.lng)) {
    return {
      subjectId: "focus",
      iso3: null,
      ko: market.focus.labelKo,
      en: market.focus.labelEn,
      lat: market.focus.lat,
      lng: market.focus.lng,
    };
  }
  return null;
}

export type PredictionHighlightAggregate = {
  subjectId: string;
  iso3: string | null;
  ko: string;
  en: string;
  lat: number | null;
  lng: number | null;
  /** 이 주체에 걸린 마켓 수 */
  marketCount: number;
  /** 가장 높은 확률(0~1). 확률이 유한하지 않으면 null */
  topProbability: number | null;
  /** 가장 높은 확률 시장의 24시간 변동(0~1 비율). 없으면 null */
  topChange24h: number | null;
  /** 걸린 마켓들의 24시간 거래량 합(값이 있는 마켓만). 하나도 없으면 null */
  volume24h: number | null;
  marketIds: string[];
};

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * 마켓 목록 → 지도에 강조할 주체 묶음. 마켓 수 → 거래량 → 확률 순으로 정렬해 상위 `limit`개만.
 * 같은 주체(예: 이란)에 걸린 마켓이 여럿이면 한 국가 강조로 묶고 마켓 수를 센다.
 */
export function aggregatePredictionHighlights(
  markets: readonly PolymarketMarket[],
  limit = 6,
): PredictionHighlightAggregate[] {
  const bySubject = new Map<string, PredictionHighlightAggregate>();
  for (const market of markets) {
    if (!market) continue;
    const hit = marketHighlight(market);
    if (!hit) continue;
    const prob = isNum(market.probability) ? Math.min(1, Math.max(0, market.probability)) : null;
    const change = isNum(market.change24h) ? market.change24h : null;
    const volume = isNum(market.volume24h) ? market.volume24h : null;
    const cur = bySubject.get(hit.subjectId);
    if (!cur) {
      bySubject.set(hit.subjectId, {
        subjectId: hit.subjectId,
        iso3: hit.iso3,
        ko: hit.ko,
        en: hit.en,
        lat: hit.lat,
        lng: hit.lng,
        marketCount: 1,
        topProbability: prob,
        topChange24h: prob == null ? null : change,
        volume24h: volume,
        marketIds: [market.id],
      });
      continue;
    }
    cur.marketCount += 1;
    cur.marketIds.push(market.id);
    if (volume != null) cur.volume24h = (cur.volume24h ?? 0) + volume;
    if (prob != null && (cur.topProbability == null || prob > cur.topProbability)) {
      cur.topProbability = prob;
      cur.topChange24h = change;
    }
  }
  const list = [...bySubject.values()];
  list.sort((a, b) => {
    if (b.marketCount !== a.marketCount) return b.marketCount - a.marketCount;
    const av = a.volume24h ?? -1;
    const bv = b.volume24h ?? -1;
    if (bv !== av) return bv - av;
    return (b.topProbability ?? -1) - (a.topProbability ?? -1);
  });
  return list.slice(0, Math.max(0, limit));
}
