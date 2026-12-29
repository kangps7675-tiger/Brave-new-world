/**
 * 구글 뉴스 스트림 → 지도 네온 태그
 * (전쟁=빨강 / 긴장=주황 / 시장·지경학=초록 / 외교=파랑).
 * 지정학·지경학은 서로 겹치지 않게 mode로 가른다.
 * 좌표는 제목·요약 지명 매칭 — 위치 불명은 찍지 않음.
 */

import type { NewsStreamItem, NewsTheater } from "@/lib/news/types";
import type { NeonRippleAccent } from "@/lib/neonRippleIncidentMarker";
import { resolveImpactPlace } from "@/lib/telegramPlaceMatch";
import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";

export type NewsMapTagKind = "war" | "tension" | "diplomatic" | "market";
export type NewsMapViewerMode = "conflict" | "economy";

/** 한 사건을 보도한 개별 매체 관점 */
export type NewsPerspective = {
  title: string;
  link: string;
  source: string;
  /** 매체 신뢰 등급 (1 최상 ~ 3 국영/미검증) */
  trustTier: number;
};

export type NewsStreamMapTag = {
  markerId: string;
  displayKind: "news-stream-neon";
  id: string;
  lat: number;
  lng: number;
  title: string;
  link: string;
  kind: NewsMapTagKind;
  accent: NeonRippleAccent;
  intensity: number;
  theater: NewsTheater;
  /** 위치 매칭 근거 라벨 (검증·툴팁용) */
  placeLabel?: string;
  /** 대표 기사 경과 분 — 시장 반응 카드용 */
  ageMinutes: number;
  /**
   * 같은 사건(같은 좌표·성격)을 보도한 여러 매체 관점.
   * 대표 기사 포함, 신뢰등급 순. 클릭 시 "한 사건, 여러 관점"으로 표시.
   */
  perspectives: NewsPerspective[];
};

/**
 * 군사 맥락 없이 쓰이는 'war·strike·공격' 같은 사건어 — 전쟁 태그로 승격하기 전에
 * 문맥(WAR_CONTEXT_RE)을 요구하거나, 다른 뜻으로 굳어진 표현은 지운다.
 * (2026-12-29 상-6) 'trade war'·'workers strike'가 빨간 전쟁 점이 되지 않게.
 */
const NON_WAR_COMPOUND_RE = new RegExp(
  [
    "\\b(?:trade|tariff|tariffs|price|pricing|bidding|turf|culture|class|chip|tech|talent|gas|oil|rate|currency|subsidy|sanction|economic|commercial|marketing|ad|advertising|delivery|fare)\\s+wars?\\b",
    "\\bwar\\s+of\\s+words\\b",
    "\\bwar\\s+on\\s+(?:drugs|poverty|talent|prices|inflation|waste)\\b",
    "\\b(?:post|pre|inter)[- ]?war\\b",
    "\\bworld\\s+war\\s+(?:i|ii|1|2)\\b",
    "\\banti-?war\\b",
    "\\bwar\\s+(?:film|movie|games?|memorial|museum|history|reparation|drama)\\b",
    "(?:무역|관세|가격|기술|반도체|세대|방송|입시|경제|배달|치킨|총성\\s*없는)\\s*전쟁",
    "전쟁\\s*(?:영화|드라마|게임|기념관|박물관)",
  ].join("|"),
  "gi",
);

/** 스포츠·연예와 함께 노동·금융 문맥의 'strike' — 전쟁이 아니다 */
const NON_MILITARY_STRIKE_RE =
  /\b(?:workers?|union|trade\s+union|labou?r|general|hunger|climate|teachers?|nurses?|doctors?|students?|staff|pilots?|train|metro|subway|truckers?|farmers?|actors?|writers?|nationwide|wage|pay|protest|schools?|flight|baggage|postal)\s+strikes?\b|\bstrikes?\s+(?:a\s+deal|deal|back|down|out|price|prices|notice|action|vote|ballot|over|a\s+balance|a\s+chord)\b|\bstrik(?:es|ing)\s+(?:for|against)\s+(?:higher|better|pay|wages|benefits)\b/i;

/** 단독으로도 군사 사건인 표현 (공습·미사일 발사·포격·폭격·침공) */
const WAR_KINETIC_RE = new RegExp(
  [
    "\\bairstrikes?\\b|\\bair\\s+strikes?\\b|\\bbombings?\\b|\\bbombard\\w*\\b|\\bshelling\\b|\\binvasion\\b",
    "\\b(?:missile|drone|rocket|artillery)\\s+(?:attacks?|strikes?|barrages?|hits?|waves?)\\b",
    "\\b(?:fires?|fired|launch(?:es|ed)?|test-?fires?|test-?fired|intercepts?|intercepted|downs?|downed)\\s+(?:[\\w-]+\\s+){0,3}?(?:missiles?|rockets?|drones?|uavs?|icbms?|ballistic)\\b",
    "\\b(?:missiles?|rockets?|drones?|uavs?|icbms?)\\s+(?:hit|hits|struck|intercepted|downed|debris|fired|launched)\\b",
    "공습|포격|폭격|침공|미사일\\s*(?:발사|공격|피격|요격|낙하|포착)|드론\\s*공격|로켓\\s*(?:발사|공격)|무력\\s*공격|군사\\s*공격|대규모\\s*공격|보복\\s*공격",
  ].join("|"),
  "i",
);

/** 'war·전쟁'은 복합어를 지운 뒤에는 그대로 전쟁이다 («Sudan war» 같은 나라 이름만 있는 전쟁 보도까지 걸기 위해) */
const WAR_DIRECT_RE = /\b(?:war|warfare)\b|전쟁/i;

/** 문맥을 요구하는 사건어 — strike·clash·offensive·전선·충돌·공격·전투 */
const WAR_CONTEXT_WORD_RE =
  /\b(?:strikes?|struck|clash(?:es)?|combat|offensive|front\s?line)\b|전선|충돌|교전|공격|전투(?!기)/i;

/** 이 사건어가 정말 군사·분쟁 문맥인지 보는 최소 신호 */
const WAR_CONTEXT_RE = new RegExp(
  [
    "\\b(?:military|army|navy|air\\s?force|armed\\s+forces|troops?|soldiers?|marines?|warships?|fighter\\s+jets?|warplanes?|bombers?|artillery|air\\s+defen[cs]e|defen[cs]e\\s+(?:ministry|forces|system)|ministry\\s+of\\s+defen[cs]e|idf|pla|nato|kremlin|pentagon|houthis?|hezbollah|hamas|militia|militants?|rebels?|insurgents?|paramilitary|national\\s+guard|border\\s+guard|irgc|airstrikes?|air\\s+strikes?|missiles?|ballistic|shelling|shelled|bombard\\w*|bombing|offensive|invasion|incursion|air\\s+raid|air-raid|sirens?|intercept\\w*|uavs?|kamikaze|shahed|warheads?|weapons?|munitions?|ammunition|airbases?|air\\s+bases?|rockets?|drone\\s+(?:attack|strike|barrage|swarm)|combatants?|frontline|front\\s+line|battlefield|ceasefire|occupation|occupies|occupied)\\b",
    "\\b(?:russia|russian|ukraine|ukrainian|israel|israeli|iran|iranian|gaza|lebanon|lebanese|syria|syrian|yemen|houthi|north\\s+korea|dprk|taiwan|taiwanese|china|chinese|kyiv|kharkiv|odesa|moscow|tehran|tel\\s+aviv|beirut|damascus|baghdad|taipei|seoul|pyongyang|sanaa)\\b",
    "군사|군대|군인|군용|군함|병력|병사|장병|무기|미사일|드론|포격|공습|폭격|전투기|함정|국방부|합참|방공|반군|민병대|무장|북한군|중국군|러시아군|우크라이나군|이스라엘군|정부군|연합군|격추|요격|포탄|적군|점령|탈환|인민군|미군|국군|러시아|우크라이나|이스라엘|이란|하마스|헤즈볼라|후티|북한|대만",
  ].join("|"),
  "i",
);

function looksLikeWar(text: string): boolean {
  const cleaned = text.replace(NON_WAR_COMPOUND_RE, " ");
  if (WAR_DIRECT_RE.test(cleaned)) return true;
  if (WAR_KINETIC_RE.test(cleaned)) return true;
  const withoutCivilStrike = cleaned.replace(NON_MILITARY_STRIKE_RE, " ");
  if (!WAR_CONTEXT_WORD_RE.test(withoutCivilStrike)) return false;
  return WAR_CONTEXT_RE.test(withoutCivilStrike);
}

const TENSION_RE =
  /긴장|대치|확전|위기|경고|위협|제재|봉쇄|무력시위|tension|standoff|escalate|escalation|threat|sanction|blockade|show of force|위기 고조/i;

const DIPLOMATIC_RE =
  /외교|회담|정상회담|특사|대사|협상|휴전|합의|동맹|방문|외교부|summit|diplomat|envoy|talks|ceasefire|negotiation|treaty|foreign minister|ambassador|평화협정/i;

const MARKET_RE =
  /시장|증시|환율|금리|유가|원유|가스|무역|관세|인플레|GDP|공급망|초크|항만|물류|반도체|희토류|원자재|중앙은행|연준|ECB|\bstocks?\b|\bmarkets?\b|\boil\b|\bgas\b|\btrade\b|\btariffs?\b|\binflation\b|\bsupply.?chain\b|\bcommodit(?:y|ies)\b|\bfreight\b|\bshipping\b|\bchokepoints?\b|\bports?\b|\bsemiconductors?\b|\brare.?earth\b|\bcurrenc(?:y|ies)\b|\bforex\b|\byields?\b|\bfed\b|\becb\b|\bmacro\b|\bgeoeconom\w*/i;

/**
 * 뉴스 → 지도 네온 성격. 어느 하나에도 안 걸리면 null — 지도에 찍지 않는다.
 * (2026-12-29 상-6) 전에는 마지막 기본값이 "tension"이라, 대학 순위·칩 수출 같은
 * 일반 기사도 주황 '긴장' 점이 됐다. 이제는 긴장·위협 낱말이 있을 때만 tension이다.
 */
export function classifyNewsKind(text: string, feedTopic?: string | null): NewsMapTagKind | null {
  const hasMarket = feedTopic === "economy" || MARKET_RE.test(text);
  const hasWar = looksLikeWar(text);
  // 전쟁·시장이 겹치면 지정학(전쟁)으로 — 지경학 모드에서 제외되어 중복 없음
  if (hasWar) return "war";
  if (hasMarket) return "market";
  if (DIPLOMATIC_RE.test(text)) return "diplomatic";
  if (TENSION_RE.test(text)) return "tension";
  return null;
}

function accentForKind(kind: NewsMapTagKind): NeonRippleAccent {
  if (kind === "war") return "red";
  if (kind === "diplomatic") return "blue";
  if (kind === "market") return "green";
  return "orange";
}

function allowsKind(mode: NewsMapViewerMode | undefined, kind: NewsMapTagKind): boolean {
  if (mode === "economy") return kind === "market";
  if (mode === "conflict") return kind !== "market";
  return true;
}

function theaterRegionHint(theater: NewsTheater) {
  if (theater === "russia-ukraine") return "ukraine" as const;
  if (theater === "middle-east") return "middle-east" as const;
  return undefined;
}

/**
 * 뉴스 → 좌표. 정확도 우선:
 *  1) 제목의 지명이 **도시·시설·해역(city)** 정밀도일 때 채택
 *     나라 이름만 있는 제목(국가 중심 좌표, precision="country")은 거절한다 —
 *     나라 한가운데에 네온 점을 꽂으면 내용과 다른 곳이 된다
 *     (flashLocation.ts의 country-rep 거부와 같은 원칙)
 *  2) 제목에서 못 찾으면 요약을 보되, **도시(city) 정밀도일 때만** 채택
 *  3) 둘 다 확신 없으면 null — 지도에 찍지 않는다 (전장 중심 지터 폴백 제거)
 */
export function resolveNewsCoords(
  item: NewsStreamItem,
): { lat: number; lng: number; label: string } | null {
  const hint = theaterRegionHint(item.theater);

  const titleHit = resolveImpactPlace(item.title ?? "", hint);
  if (titleHit && titleHit.precision === "city") {
    return { lat: titleHit.lat, lng: titleHit.lng, label: titleHit.label };
  }

  const summaryHit = resolveImpactPlace(item.summary ?? "", hint);
  if (summaryHit && summaryHit.precision === "city") {
    return { lat: summaryHit.lat, lng: summaryHit.lng, label: summaryHit.label };
  }

  return null;
}

function intensityFromItem(item: NewsStreamItem): number {
  if (item.trustTier === 1) return 0.92;
  if (item.trustTier === 2) return 0.72;
  return 0.55;
}

const MAX_NEWS_MAP_TAGS = 72;

/**
 * 지도 네온 신선도 상한(시간). 지도는 "지금 벌어지는 일"을 보여주는 곳이라
 * 기본 24시간. 배포 후 점 개수를 보고 이 값만 조정하면 된다.
 */
const NEWS_MAP_MAX_AGE_H = 24;
/** 24시간 내 결과가 이보다 적으면 48시간까지 완화 (조용한 날 휑함 방지) */
const NEWS_MAP_MIN_COUNT_BEFORE_RELAX = 8;
const NEWS_MAP_RELAX_AGE_H = 48;

/** 기사 나이(시간). pubDate 없거나 파싱 실패면 null (=시점 불명) */
function ageHours(pubDate: string | undefined): number | null {
  if (!pubDate) return null;
  const ts = Date.parse(pubDate);
  if (!Number.isFinite(ts)) return null;
  return (Date.now() - ts) / 3_600_000;
}

function ageMinutesOf(item: NewsStreamItem): number {
  const h = ageHours(item.pubDate);
  if (h == null) return 60;
  return Math.max(0, Math.round(h * 60));
}

/** 한 마커에 담을 최대 관점 수 (UI 과부하 방지) */
const MAX_PERSPECTIVES_PER_MARKER = 8;

/**
 * 폴링된 뉴스 → 지도 네온 태그.
 * "한 사건, 여러 관점": 같은 좌표·성격의 기사들을 버리지 않고 하나의 마커에
 * perspectives[]로 묶는다. 대표 기사(가장 최근·신뢰도 높은)가 마커 제목.
 *
 * 신선도: 기본 24시간 이내만. 결과가 너무 적으면 48시간까지 자동 완화.
 * 시점 불명(pubDate 없음) 기사는 "지금"이라 확신 못 하므로 제외.
 *
 * mode: conflict=전쟁·긴장·외교(빨강 계열), economy=거시·지경학 시장만(초록).
 */
export function buildNewsStreamMapTags(
  items: NewsStreamItem[],
  options?: { mode?: NewsMapViewerMode },
): NewsStreamMapTag[] {
  const mode = options?.mode;
  // 1차: 24시간 이내. 부족하면 2차: 48시간까지 완화.
  const fresh24 = items.filter((it) => {
    const h = ageHours(it.pubDate);
    return h != null && h <= NEWS_MAP_MAX_AGE_H;
  });
  const pool =
    fresh24.length >= NEWS_MAP_MIN_COUNT_BEFORE_RELAX
      ? fresh24
      : items.filter((it) => {
          const h = ageHours(it.pubDate);
          return h != null && h <= NEWS_MAP_RELAX_AGE_H;
        });

  // 셀(좌표+성격)별로 기사를 묶는다.
  const byCell = new Map<string, NewsStreamMapTag>();
  const order: string[] = [];

  // 사건 성격 심각도 (강한 색이 이김): 전쟁 > 긴장 > 시장 > 외교
  const severity: Record<NewsMapTagKind, number> = {
    war: 3,
    tension: 2,
    market: 1,
    diplomatic: 0,
  };

  for (const item of pool) {
    const text = `${item.title} ${item.summary ?? ""} ${item.category ?? ""}`;
    // 스포츠·연예 기사의 clash·strike를 전쟁 태그로 찍지 않는다
    if (isSportsOrEntertainmentText(text)) continue;
    const kind = classifyNewsKind(text, item.feedTopic);
    if (!kind) continue; // 일반 기사 — 지도 네온 점 대상에서 뺌
    if (!allowsKind(mode, kind)) continue;
    const accent = accentForKind(kind);
    const coords = resolveNewsCoords(item);
    if (!coords) continue; // 위치 불명은 지도에 안 찍음
    const { lat, lng, label } = coords;
    // 셀은 "위치"만 — 같은 곳의 사건은 매체가 다르게 표현해도 한 사건으로 묶는다.
    const cell = `${lat.toFixed(1)},${lng.toFixed(1)}`;

    const perspective: NewsPerspective = {
      title: item.title,
      link: item.link,
      source: item.source ?? item.publisher ?? "",
      trustTier: item.trustTier ?? 3,
    };

    const existing = byCell.get(cell);
    if (existing) {
      // 같은 사건 — 관점으로 추가 (중복 링크 제외, 상한)
      if (
        existing.perspectives.length < MAX_PERSPECTIVES_PER_MARKER &&
        !existing.perspectives.some((p) => p.link === perspective.link)
      ) {
        existing.perspectives.push(perspective);
      }
      // 더 강한 성격이면 마커 색·종류 승격 (전쟁이 긴장/외교를 이김)
      if (severity[kind] > severity[existing.kind]) {
        existing.kind = kind;
        existing.accent = accent;
      }
      // 최신 기사 age로 갱신
      const age = ageMinutesOf(item);
      if (age < existing.ageMinutes) existing.ageMinutes = age;
      continue;
    }

    if (order.length >= MAX_NEWS_MAP_TAGS) continue;
    order.push(cell);
    byCell.set(cell, {
      markerId: `news-neon-${item.id}`,
      displayKind: "news-stream-neon",
      id: item.id,
      lat,
      lng,
      title: item.title,
      link: item.link,
      kind,
      accent,
      intensity: intensityFromItem(item),
      theater: item.theater,
      placeLabel: label,
      ageMinutes: ageMinutesOf(item),
      perspectives: [perspective],
    });
  }

  // 대표 기사 정렬: 각 마커의 perspectives를 신뢰등급 순으로 (1 먼저)
  const out = order.map((cell) => byCell.get(cell)!);
  for (const tag of out) {
    tag.perspectives.sort((a, b) => a.trustTier - b.trustTier);
  }
  return out;
}
