/**
 * 원인 미상 선행 신호 → 후속 속보 교차확인 재알림 — 순수 판정 엔진.
 *
 * 이 서비스의 알림은 두 갈래다. 속보가 먼저 오고 시장이 반응하거나, 시장·물리 신호가 먼저
 * 움직이고 속보가 뒤늦게 붙는다. 뒤엣것은 «왜 움직였는지»를 그 순간 말해 줄 기사가 없어서
 * 한 번 뜨고 끝난다. 그 뒤에 원인일 수 있는 기사가 나와도 다시 알리지 않았다.
 *
 * 여기서는 «당시 연관 속보가 없던 신호»만 최대 12시간 대기열에 담아 두고, 새 속보가 들어올 때
 * 같은 사안(예측시장) 또는 같은 위치·사안(시설·열점·물리 경보)으로 엄격하게 걸리면
 * 한 번만 다시 알린다.
 *
 * 지키는 것
 *  - 인과를 단정하지 않는다. 문구는 «연관 가능성 (미확인)» «직접 인과는 아직 확인되지 않음»
 *    «평시 가동·별개 사안일 가능성 있음»으로만 말한다(UI·푸시 모두 같은 문구를 쓴다).
 *  - 시장 급변은 기존 `issueMatchOf`(수신함 딱지·배너와 같은 규칙)를 그대로 쓴다.
 *  - 에너지 시설 이상·NASA FIRMS 위성 열점은 «시설명·좌표 반경»만으로는 절대 울리지 않는다.
 *    폭발·화재·타격·가동중단·정전·누출 같은 실제 사건성/이상 키워드가 함께 있어야 한다.
 *    생산 확대·증설·실적·풀가동 같은 평시 기사(반도체 호황으로 공장이 돌아가는 등)는
 *    지명·시설명이 함께 나와도 통과하지 못한다.
 *  - 대기열은 `localStorage`에 남길 수 있는 모양 그대로다. 새로고침이 돼도 아직 안 울린
 *    신호는 남고, 한 번 울린 신호는 다시 울리지 않는다.
 *
 * React·네트워크·저장소에 기대지 않는 순수 함수만 둔다. 화면 연결은
 * `retroactiveFollowupStore`·`useRetroactiveFollowup`, 서버 푸시는 cron Worker가 같은 함수를 쓴다.
 */

import { issueMatchOf, prepareMarket } from "./polymarket/newsLinks";
import { haversineKm, ENERGY_FACILITIES } from "./energyAnomaly";

/* ── 상수 ─────────────────────────────────────────────────────── */

/** 선행 신호를 추적하는 최대 시간 — 이보다 오래된 신호는 대기열에서 버린다 */
export const RETRO_FOLLOWUP_TTL_MS = 12 * 60 * 60 * 1000;
/** 대기열에 두는 항목 상한(대기 + 발동 기록) */
export const RETRO_QUEUE_MAX = 24;
/** 속보 시각이 신호보다 이만큼 먼저여도 인정한다(시계·수집 지연) */
export const RETRO_SIGNAL_SKEW_MS = 60 * 1000;
/** 신호가 뜬 «당시» 이미 관련 속보가 있었는지 되짚는 창 — 배너 원인 탐색과 같은 12시간 */
export const RETRO_COVER_WINDOW_MS = 12 * 60 * 60 * 1000;
/** NASA FIRMS 열점을 «이상»으로 볼 최소 FRP(MW) — 에너지 시설 열점 경보의 critical과 같은 값 */
export const RETRO_FIRMS_MIN_FRP = 100;
/** FIRMS 열점이 이보다 오래전에 찍힌 화소면 새 신호로 담지 않는다 */
export const RETRO_FIRMS_RECENT_MS = 6 * 60 * 60 * 1000;
/** 한 번의 갱신에서 새로 보인 FIRMS 화소가 이보다 많으면 지도 이동으로 보고 담지 않는다 */
export const RETRO_FIRMS_BATCH_MAX = 12;
/** 반경 기본값(km) — 시설 이상·열점·UKMTO·비상 스쿽 */
export const RETRO_RADIUS_ENERGY = 50;
export const RETRO_RADIUS_SEISMIC = 80;
export const RETRO_RADIUS_FIRMS = 50;
export const RETRO_RADIUS_UKMTO = 120;
export const RETRO_RADIUS_SQUAWK = 150;

/* ── 타입 ─────────────────────────────────────────────────────── */

export type RetroSignalKind = "market" | "energy" | "firms" | "physical";
/** 어떤 사건성 키워드를 요구할지 */
export type RetroEventGroup = "market" | "incident" | "seismic" | "maritime" | "aviation";
/** 두 기록의 관계 표기 — 인과 단정 없이 어느 문구를 쓸지 */
export type RetroRelation = "signal_followup" | "same_area";
export type RetroCopyLang = "ko" | "en";

export type RetroMarketSpec = {
  id: string;
  question: string;
  eventTitle: string;
  tags: string;
};

export type RetroFollowupNews = {
  id: string | null;
  title: string;
  source: string | null;
  /** epoch ms */
  at: number;
  url: string | null;
  publishedAt: string | null;
};

export type RetroFollowupEntry = {
  id: string;
  kind: RetroSignalKind;
  eventGroup: RetroEventGroup;
  /** 예: "아무아이 정유 고열점 36.7MW" · "'호르무즈 봉쇄' 확률 +8.2%p 급등" */
  titleKo: string;
  titleEn: string;
  /** 신호 출처 — "Polymarket" · "NASA FIRMS" · "UKMTO" · "ADS-B" … */
  provider: string | null;
  /** 신호가 알림으로 떴던 시각(epoch ms) */
  signaledAt: number;
  lat: number | null;
  lng: number | null;
  sourceUrl: string | null;
  /** 시장 급변 매칭용 — `prepareMarket`에 그대로 넣는다 */
  market: RetroMarketSpec | null;
  /** 시설명·지명 별칭(소문자) */
  aliases: string[];
  /** 좌표 반경 매칭(km) */
  radiusKm: number | null;
  status: "pending" | "fired";
  firedAt: number | null;
  firedNewsId: string | null;
  firedNews: RetroFollowupNews | null;
};

/** 새 속보 한 건 — `bannerArrivals`·`/api/news-stream` 어느 쪽에서도 같은 모양으로 만든다 */
export type RetroNewsItem = {
  id: string;
  title: string;
  /** 매칭 글 — 제목·본문·원문을 합친 것 */
  text: string;
  /** epoch ms */
  at: number;
  source: string | null;
  url: string | null;
  lat: number | null;
  lng: number | null;
  publishedAt?: string | null;
};

export type RetroFollowupMatch = {
  entry: RetroFollowupEntry;
  news: RetroFollowupNews;
};

/* ── 문구 (화면·인박스·푸시가 같은 글을 쓴다) ─────────────────── */

export const RETRO_COPY = {
  badge: { ko: "후속 교차확인", en: "FOLLOW-UP CHECK" },
  signalLabel: { ko: "선행 신호", en: "EARLIER SIGNAL" },
  newsLabel: { ko: "후속 속보", en: "FOLLOW-UP REPORT" },
  relation: {
    signal_followup: {
      ko: "후속 속보와 연관 가능성 (미확인)",
      en: "Possible link (unconfirmed)",
    },
    same_area: {
      ko: "같은 지역·시간창 보도 — 직접 인과는 아직 확인되지 않음",
      en: "Same area and time window — direct cause not confirmed",
    },
  },
  caveat: {
    ko: "평시 가동·별개 사안일 가능성 있음",
    en: "Could be routine operation or an unrelated event",
  },
  openOriginal: { ko: "원문 열기", en: "Open original" },
  openCrossCheck: { ko: "지구본에서 교차확인", en: "Cross-check on globe" },
  sectionTitle: { ko: "후속 교차확인", en: "Follow-up cross-check" },
  sectionEmpty: {
    ko: "아직 포착된 후속 교차확인 기록이 없습니다.",
    en: "No follow-up cross-checks recorded yet.",
  },
} as const;

export function retroRelationOf(entry: Pick<RetroFollowupEntry, "kind">): RetroRelation {
  return entry.kind === "market" ? "signal_followup" : "same_area";
}

/** 신호 갈래 이름 — 배지·인박스·푸시 제목에 쓴다 */
export function retroKindLabel(entry: Pick<RetroFollowupEntry, "kind" | "eventGroup">, en: boolean): string {
  switch (entry.kind) {
    case "market":
      return en ? "Prediction market move" : "예측시장 급변";
    case "energy":
      return en ? "Energy facility anomaly" : "에너지 시설 이상신호";
    case "firms":
      return en ? "Satellite hotspot anomaly" : "위성 열점 이상";
    case "physical":
      return entry.eventGroup === "maritime"
        ? en
          ? "UKMTO maritime incident"
          : "UKMTO 해상 사건"
        : en
          ? "Aircraft emergency signal"
          : "항공기 비상신호";
    default:
      return en ? "Earlier signal" : "선행 신호";
  }
}

/** "2시간 전" 꼴의 짧은 경과 시간 */
export function retroAgo(at: number, now: number, en: boolean): string {
  if (!Number.isFinite(at) || !Number.isFinite(now)) return "";
  const diff = Math.max(0, now - at);
  if (diff < 60_000) return en ? "just now" : "방금 전";
  if (diff < 3_600_000) {
    const m = Math.floor(diff / 60_000);
    return en ? `${m}m ago` : `${m}분 전`;
  }
  const h = Math.floor(diff / 3_600_000);
  if (h < 24) return en ? `${h}h ago` : `${h}시간 전`;
  const d = Math.floor(h / 24);
  return en ? `${d}d ago` : `${d}일 전`;
}

/** ① 원래 언제 무슨 신호가 떴는지 — "2시간 전 · 아무아이 정유 고열점 36.7MW" */
export function formatRetroSignalLine(
  entry: Pick<RetroFollowupEntry, "signaledAt" | "titleKo" | "titleEn">,
  now: number,
  en: boolean,
): string {
  const title = en ? entry.titleEn : entry.titleKo;
  const ago = retroAgo(entry.signaledAt, now, en);
  return ago ? `${ago} · ${title}` : title;
}

/** ② 후속 속보의 출처·시각 줄 — "Reuters · 12분 전" */
export function formatRetroNewsSource(
  news: Pick<RetroFollowupNews, "source" | "at">,
  now: number,
  en: boolean,
): string {
  const ago = retroAgo(news.at, now, en);
  return [news.source, ago].filter(Boolean).join(" · ");
}

function trimForPush(text: string, max = 90): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

/**
 * 웹 푸시 제목·본문 — 인과를 단정하지 않고 «연관 가능성(미확인)»임을 본문에 분명히 적는다.
 * 화면 배너·인박스와 같은 문구(`RETRO_COPY`)를 쓴다.
 */
export function composeRetroPushMessage(
  entry: Pick<RetroFollowupEntry, "kind" | "eventGroup" | "signaledAt" | "titleKo" | "titleEn">,
  news: RetroFollowupNews,
  lang: RetroCopyLang,
  now: number = news.at,
): { title: string; body: string } {
  const en = lang === "en";
  const relation = RETRO_COPY.relation[retroRelationOf(entry)][en ? "en" : "ko"];
  const caveat = RETRO_COPY.caveat[en ? "en" : "ko"];
  const signalLine = formatRetroSignalLine(entry, now, en);
  const source = news.source ? ` (${news.source})` : "";
  const title = en
    ? `Follow-up check · ${retroKindLabel(entry, true)}`
    : `후속 교차확인 · ${retroKindLabel(entry, false)}`;
  const body = en
    ? `${signalLine}. New: ${trimForPush(news.title)}${source} — ${relation}. ${caveat}.`
    : `${signalLine}. 방금: ${trimForPush(news.title)}${source} — ${relation}. ${caveat}.`;
  return { title, body };
}

/* ── 사건성/이상 키워드 (오탐 방지) ───────────────────────────── */

/**
 * 영어 사건성 패턴 — «주체만 스치는» 일반 기사(생산·증설·실적·시장 전망)를 막으려고
 * 실제 사건·이상만 뜻하는 꼴만 넣는다. `fires?`는 `ceasefire`에 걸리지 않고(`\b`),
 * `strike`는 «strike a deal» «labor strike»에 걸리지 않게 «공습·드론/미사일 타격·…에 대한 타격»만 받는다.
 */
const INCIDENT_EN: readonly RegExp[] = [
  /\bexplosions?\b/i,
  /\bblasts?\b/i,
  /\bfires?\b/i,
  /\bblazes?\b/i,
  /\bburning\b/i,
  /\b(air ?strikes?|drone strikes?|missile strikes?|military strikes?|strikes? on)\b/i,
  /\battack(s|ed|ing)?\b/i,
  /\bshelling\b/i,
  /\bbombardments?\b/i,
  /\bmissiles?\b/i,
  /\bdrone (attack|strike|hit|incident)s?\b/i,
  /\b(shut ?down|shutdowns?)\b/i,
  /\boutages?\b/i,
  /\bhalt(ed|s)?\b/i,
  /\bblackouts?\b/i,
  /\bleaks?\b/i,
  /\bspills?\b/i,
  /\bevacuat(e|ed|es|ion|ions)\b/i,
  /\bdamag(e|ed|es)\b/i,
  /\bdestroy(ed|s)?\b/i,
  /\bstruck\b/i,
  /\bsabotage\b/i,
  /\btargeted\b/i,
];

/** 한국어 사건성 키워드 — `공격적 투자`·`실적 타격` 같은 비물리 표현은 따로 걸러낸다 */
const INCIDENT_KO: readonly RegExp[] = [
  /폭발/,
  /화재/,
  /불길/,
  /산불/,
  /방화/,
  /폭탄/,
  /폭격/,
  /피격/,
  /미사일/,
  /공격(?!적)/,
  /타격(?!적)/,
  /가동\s*중단/,
  /가동중단/,
  /운영\s*중단/,
  /운영중단/,
  /조업\s*중단/,
  /조업중단/,
  /생산\s*중단/,
  /생산중단/,
  /정전/,
  /누출/,
  /대피/,
  /드론\s*(공격|타격|피격|폭격|급습)/,
];

const SEISMIC_EN: readonly RegExp[] = [/\bearthquakes?\b/i, /\bquakes?\b/i, /\btremors?\b/i];
const SEISMIC_KO: readonly RegExp[] = [/지진/, /진앙/, /진원/];

const MARITIME_EN: readonly RegExp[] = [
  /\bhijack(ed|ing|ers?)?\b/i,
  /\bpiracy\b/i,
  /\bpirates?\b/i,
  /\bboarded\b/i,
  /\bseized\b/i,
  /\bvessels?\b/i,
  /\bships?\b/i,
  /\btankers?\b/i,
];

const MARITIME_KO: readonly RegExp[] = [/나포/, /피랍/, /선박/, /유조선/, /해상\s*공격/];

const AVIATION_EN: readonly RegExp[] = [
  /\bemergenc(y|ies)\b/i,
  /\bmayday\b/i,
  /\bsquawk\b/i,
  /\b7700\b/,
  /\b7600\b/,
  /\b7500\b/,
  /\bemergency landing\b/i,
  /\bdivert(ed|ing)?\b/i,
  /\bcrash(ed|es|ing)?\b/i,
];

const AVIATION_KO: readonly RegExp[] = [/비상\s*착륙/, /비상\s*신호/, /회항/, /추락/, /스쿽크|스쿼크/, /조난/];

const EVENT_GROUP_KEYWORDS: Record<
  Exclude<RetroEventGroup, "market">,
  { en: readonly RegExp[]; ko: readonly RegExp[] }
> = {
  incident: { en: INCIDENT_EN, ko: INCIDENT_KO },
  seismic: { en: [...INCIDENT_EN, ...SEISMIC_EN], ko: [...INCIDENT_KO, ...SEISMIC_KO] },
  maritime: { en: [...INCIDENT_EN, ...MARITIME_EN], ko: [...INCIDENT_KO, ...MARITIME_KO] },
  aviation: { en: [...INCIDENT_EN, ...AVIATION_EN], ko: [...INCIDENT_KO, ...AVIATION_KO] },
};

/**
 * 부정·유보 표현이 바로 앞에 붙으면 사건이 아닌 것으로 본다.
 * "가동 중단 없이 풀가동", "no shutdown", "폭발 우려" 같은 표현을 사건으로 읽지 않기 위해서다.
 */
const NEGATION_BEFORE_RE =
  /(없이|없는|않은|않고|아닌|부인|우려|가능성|no|not|without|denied|denies|ruled out|unlikely)\s*$/i;
/** "가동 중단 없이" "폭발 우려 일축"처럼 바로 뒤에 부정·유보가 붙는 꼴 */
const NEGATION_AFTER_RE =
  /^\s*(?:은|는|이|가|도|의|을|를|에|에서|으로|로|과|와)?\s*(?:없이|없는|없다|않은|않고|않았다|우려|가능성|일축|부인|아닌|아니다|was ruled out|ruled out|denied|not confirmed|unlikely|reports? of)/i;

function matchWithoutNegation(text: string, re: RegExp): boolean {
  const flags = re.flags.includes("g") ? re.flags : `${re.flags}g`;
  const global = new RegExp(re.source, flags);
  let m: RegExpExecArray | null;
  while ((m = global.exec(text)) !== null) {
    const before = text.slice(Math.max(0, m.index - 20), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 24);
    if (!NEGATION_BEFORE_RE.test(before) && !NEGATION_AFTER_RE.test(after)) return true;
    if (m[0].length === 0) global.lastIndex += 1;
  }
  return false;
}

/**
 * 글에 실제 사건성/이상 키워드가 있는가 — 일반 생산·증설·실적 기사는 여기서 false다.
 * 소문자로 맞춘 글을 넣는다.
 */
export function hasRetroEventKeyword(eventGroup: RetroEventGroup, text: string): boolean {
  if (eventGroup === "market") return false;
  const group = EVENT_GROUP_KEYWORDS[eventGroup];
  const flat = text.toLowerCase();
  for (const re of group.en) {
    if (matchWithoutNegation(flat, re)) return true;
  }
  for (const re of group.ko) {
    if (matchWithoutNegation(flat, re)) return true;
  }
  return false;
}

/* ── 대기열 ───────────────────────────────────────────────────── */

function finiteCoord(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/**
 * 오래된 항목을 버리고 상한에 맞춘다.
 *  - 아직 안 울린 신호(pending): 신호가 뜬 뒤 12시간까지
 *  - 울린 기록(fired): 울린 뒤 12시간까지 — 인박스에 남겨 두는 시간이다
 */
export function pruneRetroQueue(
  queue: readonly RetroFollowupEntry[],
  now: number,
): RetroFollowupEntry[] {
  const kept = queue.filter((entry) => {
    if (!entry || typeof entry.id !== "string" || !entry.id) return false;
    if (!Number.isFinite(entry.signaledAt)) return false;
    if (entry.status === "fired") {
      const base = Number.isFinite(entry.firedAt ?? NaN) ? (entry.firedAt as number) : entry.signaledAt;
      return now - base <= RETRO_FOLLOWUP_TTL_MS && base - now <= RETRO_FOLLOWUP_TTL_MS;
    }
    return now - entry.signaledAt <= RETRO_FOLLOWUP_TTL_MS && entry.signaledAt - now <= RETRO_FOLLOWUP_TTL_MS;
  });
  const sorted = [...kept].sort((a, b) => b.signaledAt - a.signaledAt);
  return sorted.slice(0, RETRO_QUEUE_MAX);
}

/** 새 선행 신호를 대기열에 넣는다. 같은 id가 이미 있으면(대기든 발동이든) 그대로 둔다 */
export function enqueueRetroSignal(
  queue: readonly RetroFollowupEntry[],
  entry: RetroFollowupEntry,
  now: number,
): RetroFollowupEntry[] {
  const pruned = pruneRetroQueue(queue, now);
  if (pruned.some((existing) => existing.id === entry.id)) return pruned;
  const fresh: RetroFollowupEntry = {
    ...entry,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
  return pruneRetroQueue([fresh, ...pruned], now);
}

/* ── 매칭 ─────────────────────────────────────────────────────── */

function aliasHit(aliases: readonly string[], text: string): boolean {
  for (const raw of aliases) {
    const alias = raw.trim().toLowerCase();
    if (alias.length < 2) continue;
    if (text.includes(alias)) return true;
  }
  return false;
}

function coordHit(entry: RetroFollowupEntry, news: RetroNewsItem): boolean {
  const lat = finiteCoord(entry.lat);
  const lng = finiteCoord(entry.lng);
  const nLat = finiteCoord(news.lat);
  const nLng = finiteCoord(news.lng);
  const radius = finiteCoord(entry.radiusKm);
  if (lat == null || lng == null || nLat == null || nLng == null || radius == null) return false;
  return haversineKm(lat, lng, nLat, nLng) <= radius;
}

/**
 * 이 속보가 이 선행 신호의 «후속»인가 — 순수 판정.
 *
 *  - 시장: 기존 `issueMatchOf`(주체 + 행위어, 직함 제외)를 그대로 쓴다.
 *  - 시설·열점·물리 경보: (시설명·지명 별칭 또는 좌표 반경) AND 사건성/이상 키워드.
 *    둘 중 하나만 맞으면 통과하지 않는다 — 시설 이름이 스쳐 지나가는 생산·실적 기사,
 *    사건 키워드만 있고 먼 곳 이야기인 기사 둘 다 막힌다.
 *  - 속보 시각은 신호 시각보다 뒤여야 한다(`allowEarlierMs`로 좁게 허용).
 */
export function retroFollowupMatch(
  entry: RetroFollowupEntry,
  news: RetroNewsItem,
  now: number,
  options: { allowEarlierMs?: number } = {},
): boolean {
  if (entry.status === "fired") return false;
  if (!news || typeof news.id !== "string" || !news.id) return false;
  if (!Number.isFinite(news.at)) return false;
  const allowEarlier = options.allowEarlierMs ?? RETRO_SIGNAL_SKEW_MS;
  if (news.at < entry.signaledAt - allowEarlier) return false;
  if (news.at > now + 5 * 60_000) return false;
  const rawText = typeof news.text === "string" ? news.text : "";
  if (!rawText.trim()) return false;

  if (entry.kind === "market") {
    if (!entry.market) return false;
    const prepared = prepareMarket(entry.market);
    return issueMatchOf(rawText, prepared.signal) != null;
  }

  const text = rawText.toLowerCase();
  if (!hasRetroEventKeyword(entry.eventGroup, text)) return false;
  return aliasHit(entry.aliases, text) || coordHit(entry, news);
}

/**
 * 신호가 뜬 «당시» 이미 관련 속보가 있었는가 — 있으면 대기열에 넣지 않는다(기존 동작 유지).
 * 신호 시각 앞뒤 12시간 안의 속보를 같은 엄격 매칭으로 훑는다.
 */
export function hasRelatedNewsAtSignal(
  entry: RetroFollowupEntry,
  newsItems: readonly RetroNewsItem[],
  now: number,
): boolean {
  const probe: RetroFollowupEntry = { ...entry, status: "pending" };
  return newsItems.some((item) =>
    retroFollowupMatch(probe, item, now, { allowEarlierMs: RETRO_COVER_WINDOW_MS }),
  );
}

function toFollowupNews(news: RetroNewsItem): RetroFollowupNews {
  return {
    id: textOrNull(news.id),
    title: news.title,
    source: textOrNull(news.source),
    at: news.at,
    url: textOrNull(news.url),
    publishedAt: textOrNull(news.publishedAt),
  };
}

/**
 * 대기 중인 신호들과 새로 들어온 속보를 맞춰 본다.
 * 한 신호는 첫로 걸린 속보 하나로 한 번만 발동한다(이미 발동한 신호는 다시 보지 않는다).
 */
export function scanRetroFollowups(
  queue: readonly RetroFollowupEntry[],
  newsItems: readonly RetroNewsItem[],
  now: number,
): { queue: RetroFollowupEntry[]; fired: RetroFollowupMatch[] } {
  const pruned = pruneRetroQueue(queue, now);
  const pending = pruned.filter((entry) => entry.status === "pending");
  if (pending.length === 0 || newsItems.length === 0) return { queue: pruned, fired: [] };

  const ordered = [...newsItems]
    .filter((item) => item && typeof item.id === "string" && item.id && Number.isFinite(item.at))
    .sort((a, b) => a.at - b.at);
  if (ordered.length === 0) return { queue: pruned, fired: [] };

  const firedById = new Map<string, RetroFollowupEntry>();
  const fired: RetroFollowupMatch[] = [];
  for (const entry of pending) {
    const hit = ordered.find((item) => retroFollowupMatch(entry, item, now));
    if (!hit) continue;
    const nextEntry: RetroFollowupEntry = {
      ...entry,
      status: "fired",
      firedAt: now,
      firedNewsId: hit.id,
      firedNews: toFollowupNews(hit),
    };
    firedById.set(entry.id, nextEntry);
    fired.push({ entry: nextEntry, news: nextEntry.firedNews as RetroFollowupNews });
  }
  if (fired.length === 0) return { queue: pruned, fired: [] };
  return {
    queue: pruneRetroQueue(
      pruned.map((entry) => firedById.get(entry.id) ?? entry),
      now,
    ),
    fired,
  };
}

/* ── 별칭·제목 만들기 ─────────────────────────────────────────── */

const HAS_HANGUL_RE = /[가-힣]/;

const GENERIC_KO_RE =
  /(석유처리시설|정유·수출터미널|정유·터미널|정유·항만|석유·가스터미널|석유화학단지|해저케이블\s*거점|해저케이블|석유터미널|수출터미널|유로포트|나프토포르트|산업단지|원전|정유|LNG|석유항|터미널|항만|단지)/g;

const GENERIC_EN_RE =
  /\b(refinery|terminal|oil|gas|lng|npp|nuclear|power|plant|port|hub|landing|complex|industrial|petrochemical|subsea|cable|export|processing|&)\b/gi;

function cleanAlias(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().toLowerCase();
}

function pushAlias(out: Set<string>, raw: string): void {
  const alias = cleanAlias(raw);
  if (!alias) return;
  const min = HAS_HANGUL_RE.test(alias) ? 2 : 3;
  if (alias.length < min) return;
  out.add(alias);
}

/** 시설 이름에서 별칭을 만든다 — 전체 이름과 일반 수식어를 뗀 앞부분("아무아이", "Ras Tanura") */
export function facilityAliases(nameKo: string, nameEn: string): string[] {
  const out = new Set<string>();
  pushAlias(out, nameKo);
  pushAlias(out, nameEn);
  pushAlias(out, nameKo.replace(GENERIC_KO_RE, " "));
  pushAlias(out, nameEn.replace(GENERIC_EN_RE, " "));
  return [...out];
}

function formatDeltaPp(delta: number): string {
  const value = delta * 100;
  const sign = value > 0 ? "+" : "";
  return `${sign}${value.toFixed(1)}%p`;
}

function trimTitle(text: string, max: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1).trimEnd()}…`;
}

/* ── 신호 만들기 ──────────────────────────────────────────────── */

export type RetroMarketInput = {
  market: {
    id: string;
    question: string;
    eventTitle: string;
    tags: string;
    url?: string | null;
    focus?: { lat: number; lng: number } | null;
  };
  direction: "spike" | "drop";
  /** 확률 변화(0.082 = +8.2%p) */
  delta: number;
  /** 알림이 난 시각 */
  at: number;
  provider?: string;
};

/** 예측시장 급변 — 연관 속보가 없을 때만 대기열로 간다(부르는 쪽이 cause==null을 확인한다) */
export function marketFollowupEntry(input: RetroMarketInput): RetroFollowupEntry {
  const question = trimTitle(input.market.question, 46);
  const deltaText = formatDeltaPp(input.delta);
  const up = input.direction === "spike";
  const focus = input.market.focus;
  return {
    id: `market:${input.market.id}:${Math.round(input.at)}`,
    kind: "market",
    eventGroup: "market",
    titleKo: `${question} 확률 ${deltaText} ${up ? "급등" : "급락"}`,
    titleEn: `${question} odds ${deltaText} ${up ? "surge" : "drop"}`,
    provider: input.provider ?? "Polymarket",
    signaledAt: input.at,
    lat: finiteCoord(focus?.lat),
    lng: finiteCoord(focus?.lng),
    sourceUrl: textOrNull(input.market.url),
    market: {
      id: input.market.id,
      question: input.market.question,
      eventTitle: input.market.eventTitle,
      tags: input.market.tags,
    },
    aliases: [],
    radiusKm: null,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

export type RetroEnergyInput = {
  id: string;
  kind: "seismic" | "thermal";
  facilityId: string;
  facilityNameKo: string;
  facilityName: string;
  facilityType: string;
  countryCode: string;
  severity: "critical" | "warning";
  magnitudeOrFrp: number;
  distanceKm: number;
  lat: number;
  lng: number;
  eventLat?: number;
  eventLng?: number;
  occurredAt?: string;
  sourceUrl?: string;
};

/** 에너지 시설 이상신호 — 시설명·좌표 반경으로만 «위치»를 보고, 사건성 키워드가 있어야 울린다 */
export function energyAnomalyEntry(anomaly: RetroEnergyInput, now: number): RetroFollowupEntry {
  const thermal = anomaly.kind === "thermal";
  const value = Number.isFinite(anomaly.magnitudeOrFrp) ? anomaly.magnitudeOrFrp : 0;
  const valueText = thermal
    ? `${Math.round(value * 10) / 10}MW`
    : `M${Math.round(value * 10) / 10}`;
  return {
    id: `energy:${anomaly.id}`,
    kind: "energy",
    eventGroup: thermal ? "incident" : "seismic",
    titleKo: thermal
      ? `${anomaly.facilityNameKo} 고열점 ${valueText}`
      : `${anomaly.facilityNameKo} 주변 지진 ${valueText} (${Math.round(anomaly.distanceKm)}km)`,
    titleEn: thermal
      ? `${anomaly.facilityName} thermal hotspot ${valueText}`
      : `${anomaly.facilityName} nearby quake ${valueText} (${Math.round(anomaly.distanceKm)}km)`,
    provider: thermal ? "NASA FIRMS" : "USGS",
    signaledAt: now,
    lat: finiteCoord(anomaly.lat),
    lng: finiteCoord(anomaly.lng),
    sourceUrl: textOrNull(anomaly.sourceUrl),
    market: null,
    aliases: facilityAliases(anomaly.facilityNameKo, anomaly.facilityName),
    radiusKm: thermal ? RETRO_RADIUS_ENERGY : RETRO_RADIUS_SEISMIC,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

export type RetroFirmsInput = {
  id?: string;
  lat: number;
  lng: number;
  frp: number;
  confidence?: string | null;
};

function firmsMapUrl(lat: number, lng: number): string {
  return `https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@${lng.toFixed(3)},${lat.toFixed(3)},8z`;
}

/** 위성 열점 화소에서 가장 가까운 핵심 에너지 시설(30km 안) — 이름을 알면 제목·별칭에 붙인다 */
function nearestEnergyFacility(lat: number, lng: number, withinKm = 30) {
  let best: { facility: (typeof ENERGY_FACILITIES)[number]; km: number } | null = null;
  for (const facility of ENERGY_FACILITIES) {
    const km = haversineKm(lat, lng, facility.lat, facility.lng);
    if (km > withinKm) continue;
    if (!best || km < best.km) best = { facility, km };
  }
  return best?.facility ?? null;
}

/** NASA FIRMS 위성 열점 이상 — 좌표 반경 + 사건성 키워드가 있어야 울린다 */
export function firmsHotspotEntry(fire: RetroFirmsInput, now: number): RetroFollowupEntry {
  const frp = Math.round((Number.isFinite(fire.frp) ? fire.frp : 0) * 10) / 10;
  const nearest = nearestEnergyFacility(fire.lat, fire.lng);
  return {
    id: `firms:${Math.round(fire.lat * 20)}:${Math.round(fire.lng * 20)}`,
    kind: "firms",
    eventGroup: "incident",
    titleKo: nearest ? `${nearest.nameKo} 인근 위성 열점 ${frp}MW` : `위성 열점 ${frp}MW`,
    titleEn: nearest ? `${nearest.nameEn} nearby satellite hotspot ${frp}MW` : `Satellite hotspot ${frp}MW`,
    provider: "NASA FIRMS",
    signaledAt: now,
    lat: finiteCoord(fire.lat),
    lng: finiteCoord(fire.lng),
    sourceUrl: firmsMapUrl(fire.lat, fire.lng),
    market: null,
    aliases: nearest ? facilityAliases(nearest.nameKo, nearest.nameEn) : [],
    radiusKm: RETRO_RADIUS_FIRMS,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

/** 해역 이름 → 한국어·영어 별칭. UKMTO 지명이 영어로 와도 한국어 속보와 맞출 수 있게 */
const PLACE_ALIAS_TABLE: ReadonlyArray<{ key: string; aliases: readonly string[] }> = [
  { key: "strait of hormuz", aliases: ["호르무즈", "Strait of Hormuz"] },
  { key: "persian gulf", aliases: ["페르시아만", "Persian Gulf"] },
  { key: "arabian gulf", aliases: ["페르시아만", "Arabian Gulf"] },
  { key: "gulf of oman", aliases: ["오만만", "Gulf of Oman"] },
  { key: "gulf of aden", aliases: ["아덴만", "Gulf of Aden"] },
  { key: "red sea", aliases: ["홍해", "Red Sea"] },
  { key: "bab el mandeb", aliases: ["바브엘만데브", "Bab el-Mandeb", "Bab el Mandeb"] },
  { key: "arabian sea", aliases: ["아라비아해", "Arabian Sea"] },
  { key: "indian ocean", aliases: ["인도양", "Indian Ocean"] },
  { key: "black sea", aliases: ["흑해", "Black Sea"] },
  { key: "mediterranean", aliases: ["지중해", "Mediterranean"] },
  { key: "south china sea", aliases: ["남중국해", "South China Sea"] },
  { key: "singapore strait", aliases: ["싱가포르 해협", "Singapore Strait"] },
];

function placeAliases(...places: Array<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const raw of places) {
    const place = textOrNull(raw);
    if (!place) continue;
    pushAlias(out, place);
    // "Gulf of Aden (Yemen)" 꼴에서 괄호 앞부분만
    pushAlias(out, place.replace(/\(.*$/, ""));
    const lower = place.toLowerCase();
    for (const row of PLACE_ALIAS_TABLE) {
      if (lower.includes(row.key)) {
        for (const alias of row.aliases) pushAlias(out, alias);
      }
    }
  }
  return [...out];
}

export type RetroUkmtoInput = {
  id: string;
  incidentNumber?: number | null;
  incidentTypeName: string;
  lat: number;
  lng: number;
  region?: string | null;
  place?: string | null;
  detail?: string | null;
  utcDateOfIncident?: string | null;
};

/** UKMTO 해상 사건 — 지명·해역 별칭과 좌표 반경 + 해상 사건 키워드 */
export function ukmtoIncidentEntry(incident: RetroUkmtoInput, now: number): RetroFollowupEntry {
  const where = textOrNull(incident.place) ?? textOrNull(incident.region) ?? (incident.lat >= 0 ? "해상" : "해상");
  const number = incident.incidentNumber != null ? ` #${incident.incidentNumber}` : "";
  return {
    id: `physical:ukmto:${incident.id}`,
    kind: "physical",
    eventGroup: "maritime",
    titleKo: `UKMTO${number} 해상 사건 · ${where} · ${incident.incidentTypeName}`,
    titleEn: `UKMTO${number} maritime incident · ${where} · ${incident.incidentTypeName}`,
    provider: "UKMTO",
    signaledAt: now,
    lat: finiteCoord(incident.lat),
    lng: finiteCoord(incident.lng),
    sourceUrl: null,
    market: null,
    aliases: placeAliases(incident.place, incident.region),
    radiusKm: RETRO_RADIUS_UKMTO,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

export type RetroSquawkInput = {
  key: string;
  squawk: string;
  aircraft: {
    hex: string;
    callsign?: string | null;
    lat: number;
    lng: number;
  };
};

/** 항공기 비상 스쿽(7700 등) — 기체 식별자·좌표 반경 + 항공 비상 키워드 */
export function adsbEmergencyEntry(offer: RetroSquawkInput, now: number): RetroFollowupEntry {
  const callsign = textOrNull(offer.aircraft.callsign);
  const hex = textOrNull(offer.aircraft.hex) ?? "";
  const name = callsign ?? hex ?? "기체 미상";
  const aliases = new Set<string>();
  if (callsign) pushAlias(aliases, callsign);
  if (hex) pushAlias(aliases, hex);
  return {
    id: `physical:squawk:${hex}:${offer.squawk}`,
    kind: "physical",
    eventGroup: "aviation",
    titleKo: `항공기 ${name} · ${offer.squawk} 비상신호`,
    titleEn: `Aircraft ${name} · emergency squawk ${offer.squawk}`,
    provider: "ADS-B",
    signaledAt: now,
    lat: finiteCoord(offer.aircraft.lat),
    lng: finiteCoord(offer.aircraft.lng),
    sourceUrl: null,
    market: null,
    aliases: [...aliases],
    radiusKm: RETRO_RADIUS_SQUAWK,
    status: "pending",
    firedAt: null,
    firedNewsId: null,
    firedNews: null,
  };
}

/* ── 저장 모양 검증 ───────────────────────────────────────────── */

export function parseRetroFollowupEntry(raw: unknown): RetroFollowupEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const id = textOrNull(o.id);
  const kind = o.kind;
  const eventGroup = o.eventGroup;
  const signaledAt = typeof o.signaledAt === "number" && Number.isFinite(o.signaledAt) ? o.signaledAt : null;
  if (!id || signaledAt == null) return null;
  if (kind !== "market" && kind !== "energy" && kind !== "firms" && kind !== "physical") return null;
  if (
    eventGroup !== "market" &&
    eventGroup !== "incident" &&
    eventGroup !== "seismic" &&
    eventGroup !== "maritime" &&
    eventGroup !== "aviation"
  ) {
    return null;
  }
  const status = o.status === "fired" ? "fired" : "pending";
  const marketRaw = o.market && typeof o.market === "object" ? (o.market as Record<string, unknown>) : null;
  const market =
    marketRaw && textOrNull(marketRaw.id) && textOrNull(marketRaw.question)
      ? {
          id: marketRaw.id as string,
          question: marketRaw.question as string,
          eventTitle: typeof marketRaw.eventTitle === "string" ? marketRaw.eventTitle : "",
          tags: typeof marketRaw.tags === "string" ? marketRaw.tags : "",
        }
      : null;
  const aliases = Array.isArray(o.aliases)
    ? o.aliases.filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    : [];
  const firedRaw = o.firedNews && typeof o.firedNews === "object" ? (o.firedNews as Record<string, unknown>) : null;
  const firedNews =
    firedRaw && typeof firedRaw.title === "string" && typeof firedRaw.at === "number"
      ? {
          id: textOrNull(firedRaw.id),
          title: firedRaw.title,
          source: textOrNull(firedRaw.source),
          at: firedRaw.at,
          url: textOrNull(firedRaw.url),
          publishedAt: textOrNull(firedRaw.publishedAt),
        }
      : null;
  return {
    id,
    kind,
    eventGroup,
    titleKo: textOrNull(o.titleKo) ?? "",
    titleEn: textOrNull(o.titleEn) ?? "",
    provider: textOrNull(o.provider),
    signaledAt,
    lat: finiteCoord(o.lat as number),
    lng: finiteCoord(o.lng as number),
    sourceUrl: textOrNull(o.sourceUrl),
    market,
    aliases,
    radiusKm: finiteCoord(o.radiusKm as number),
    status,
    firedAt: typeof o.firedAt === "number" && Number.isFinite(o.firedAt) ? o.firedAt : null,
    firedNewsId: textOrNull(o.firedNewsId),
    firedNews: status === "fired" ? firedNews : null,
  };
}

/** localStorage에서 읽은 문자열 → 대기열. 깨진 항목은 버리고 쓸 수 있는 것만 남긴다 */
export function parseRetroQueueJson(raw: string | null | undefined, now: number): RetroFollowupEntry[] {
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const entries: RetroFollowupEntry[] = [];
  for (const item of parsed) {
    const entry = parseRetroFollowupEntry(item);
    if (entry) entries.push(entry);
  }
  return pruneRetroQueue(entries, now);
}
