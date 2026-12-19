/**
 * 중·러·이·북 감시 판(CN·RU·IR·KP Watch) — 순수 계산만 둔다(React·네트워크 없음).
 *
 * 하는 일
 *  - 사진·좌표·키워드만 있는 카드 데이터에 실제 들어온 뉴스·USGS 천층 지진을 붙여
 *    상태(경보/정상/미확인)와 근거 줄을 만든다.
 *  - 4국 요약 Hero(가장 많이 겹친 카드)와 나라별 펄스를 고른다.
 *  - 고위급 이상 동정 스트립(조직도 인물 매칭), 외교 채널 상태, 사거리 도달 계산을 한다.
 *  - 속보수신함 필터 칩(`중·러·이·북 · 사이버 · 외교 · 핵/사보타주`) 분류와 행 목록을 만든다.
 *
 * 지키는 것
 *  - 자료가 없으면 "없음"이 아니라 "미확인"이다. 뉴스·지진 배열이 null이면 아직 못 받은 것이다.
 *  - 지진은 0~5km 천층만 분류 근거로 쓴다. 인공 지진이라는 단정은 하지 않는다.
 *  - 같은 거점·같은 키워드의 기사 여러 건은 최신순 타임라인으로 묶어 카드 한 장에 붙인다.
 */

import { LEADERS } from "@/data/leadership";
import { MISSILE_RANGES, type MissileRangeSpec } from "@/data/missileRanges";
import {
  CRINK_DIPLOMACY_CARDS,
  CRINK_INBOX_TAGS,
  CRINK_LEADER_WATCH,
  CRINK_MISSILE_SITES,
  CRINK_REACH_TARGETS,
  CRINK_WATCH_CARDS,
  CRINK_WATCH_COUNTRIES,
  type CrinkAssetId,
  type CrinkCardKind,
  type CrinkCountryId,
  type CrinkDiplomacyCard,
  type CrinkDiplomacySide,
  type CrinkInboxTag,
  type CrinkLeaderWatch,
  type CrinkLeaderWatchKind,
  type CrinkMissileSite,
  type CrinkWatchCard,
} from "@/data/crinkWatch";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import { isAiCyberText } from "@/lib/aiCyber";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";

export const CRINK_SHALLOW_MAX_KM = 5;
export const CRINK_SHALLOW_MIN_MAG = 2;

export type CrinkLang = "ko" | "en";

export type CrinkStatus = "alert" | "steady" | "unknown";

export const CRINK_STATUS_LABEL: Record<CrinkStatus, { ko: string; en: string }> = {
  alert: { ko: "경보", en: "Alert" },
  steady: { ko: "정상", en: "Steady" },
  unknown: { ko: "미확인", en: "Unconfirmed" },
};

export function crinkCountryMeta(id: CrinkCountryId) {
  return CRINK_WATCH_COUNTRIES.find((c) => c.id === id)!;
}

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371.0088;
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

function lower(s: string | null | undefined): string {
  return (s ?? "").toLowerCase();
}

function matchesKeywords(text: string, keywords: readonly string[]): boolean {
  const low = lower(text);
  for (const kw of keywords) {
    if (!kw) continue;
    if (low.includes(lower(kw))) return true;
  }
  return false;
}

function itemTime(item: NewsStreamItem): number {
  const t = Date.parse(item.pubDate ?? "");
  return Number.isFinite(t) ? t : 0;
}

/* ── 카드 상태 ─────────────────────────────────────────────── */

export type CrinkReason = { ko: string; en: string; kind: "news" | "quake" };

export type CrinkCardView = {
  card: CrinkWatchCard;
  status: CrinkStatus;
  reasons: CrinkReason[];
  /** 이 카드 키워드에 걸린 최신 보도(최대 5건) — 타임라인에 그대로 쓴다 */
  news: NewsStreamItem[];
  /** 반경 안 0~5km 천층 지진 */
  quakes: UsgsQuakeRow[];
  latestAt: number | null;
  /** Hero 선택 점수: 천층 지진 4점 + 보도 2점 + 종류 가중 */
  score: number;
};

export function shallowQuakesNear(
  lat: number,
  lng: number,
  radiusKm: number,
  quakes: readonly UsgsQuakeRow[] | null | undefined,
): UsgsQuakeRow[] {
  if (!quakes || quakes.length === 0) return [];
  return quakes
    .filter((q) => {
      if (q.depthKm == null || q.depthKm > CRINK_SHALLOW_MAX_KM) return false;
      if (q.mag != null && q.mag < CRINK_SHALLOW_MIN_MAG) return false;
      return haversineKm(lat, lng, q.lat, q.lng) <= radiusKm;
    })
    .sort((a, b) => b.at - a.at);
}

function kindWeight(kind: CrinkCardKind): number {
  switch (kind) {
    case "nuclear":
      return 2;
    case "missile":
      return 1;
    case "sabotage":
      return 1;
    default:
      return 0;
  }
}

export function buildCardView(
  card: CrinkWatchCard,
  news: readonly NewsStreamItem[] | null,
  quakes: readonly UsgsQuakeRow[] | null,
): CrinkCardView {
  const newsList = news ?? [];
  const matchedNews = newsList
    .filter((n) => {
      const text = `${n.title ?? ""} ${n.titleKo ?? ""} ${n.summary ?? ""} ${n.bodyKo ?? ""}`;
      return matchesKeywords(text, card.keywords);
    })
    .sort((a, b) => itemTime(b) - itemTime(a))
    .slice(0, 5);

  const matchedQuakes = card.quakeKm
    ? shallowQuakesNear(card.lat, card.lng, card.quakeKm, quakes)
    : [];

  const reasons: CrinkReason[] = [];
  for (const q of matchedQuakes.slice(0, 2)) {
    const mag = q.mag != null ? `M${q.mag.toFixed(1)}` : "규모 미상";
    const depth = q.depthKm != null ? `깊이 ${q.depthKm.toFixed(1)}km` : "깊이 미상";
    reasons.push({
      kind: "quake",
      ko: `USGS 천층 지진 ${mag} · ${depth} · 반경 ${card.quakeKm}km 안`,
      en: `USGS shallow quake ${mag}, ${depth}, within ${card.quakeKm} km`,
    });
  }
  for (const n of matchedNews.slice(0, 2)) {
    const label = (n.publisher || n.source || "보도").trim();
    reasons.push({
      kind: "news",
      ko: `${label} 보도가 이 거점을 언급`,
      en: `${label} report mentions this site`,
    });
  }

  const dataReady = (news != null && news.length > 0) || quakes != null;
  const status: CrinkStatus =
    matchedQuakes.length > 0 || matchedNews.length > 0 ? "alert" : dataReady ? "steady" : "unknown";

  const latestAt = matchedNews.length > 0 ? itemTime(matchedNews[0]!) || null : null;
  const quakeRecent =
    matchedQuakes.length > 0 ? matchedQuakes[0]!.at : 0;
  const score =
    matchedQuakes.length * 4 +
    matchedNews.length * 2 +
    kindWeight(card.kind) +
    (reasons.length > 0 ? 1 : 0);

  return {
    card,
    status,
    reasons,
    news: matchedNews,
    quakes: matchedQuakes,
    latestAt: latestAt ?? (quakeRecent || null),
    score,
  };
}

/* ── 외교 채널 상태 ─────────────────────────────────────────── */

export type CrinkDiplomacyView = {
  card: CrinkDiplomacyCard;
  status: CrinkStatus;
  news: NewsStreamItem[];
  latestAt: number | null;
  reasons: CrinkReason[];
};

export function buildDiplomacyView(
  card: CrinkDiplomacyCard,
  news: readonly NewsStreamItem[] | null,
): CrinkDiplomacyView {
  const newsList = news ?? [];
  const matched = newsList
    .filter((n) => {
      const text = `${n.title ?? ""} ${n.titleKo ?? ""} ${n.summary ?? ""} ${n.bodyKo ?? ""}`;
      return matchesKeywords(text, card.keywords);
    })
    .sort((a, b) => itemTime(b) - itemTime(a))
    .slice(0, 4);
  const dataReady = news != null;
  const status: CrinkStatus = matched.length > 0 ? "alert" : dataReady ? "steady" : "unknown";
  const reasons: CrinkReason[] = matched.slice(0, 2).map((n) => ({
    kind: "news",
    ko: `${(n.publisher || n.source || "보도").trim()} 보도`,
    en: `${(n.publisher || n.source || "Reporting").trim()} report`,
  }));
  return {
    card,
    status,
    news: matched,
    latestAt: matched.length > 0 ? itemTime(matched[0]!) || null : null,
    reasons,
  };
}

/* ── 고위급 이상 동정 ───────────────────────────────────────── */

export type CrinkLeaderWatchView = {
  watch: CrinkLeaderWatch;
  leaderId: string;
  nameKo: string;
  nameEn: string;
  titleKo: string;
  titleEn: string;
  kind: CrinkLeaderWatchKind;
  /** 최근 보도에서 이 인물이 잡혔는지 */
  mentioned: boolean;
  news: NewsStreamItem[];
};

export function buildLeaderWatch(
  news: readonly NewsStreamItem[] | null,
  entries: readonly CrinkLeaderWatch[] = CRINK_LEADER_WATCH,
): CrinkLeaderWatchView[] {
  const newsList = news ?? [];
  const out: CrinkLeaderWatchView[] = [];
  for (const w of entries) {
    const leader = LEADERS.find((l) => l.id === w.leaderId);
    if (!leader) continue;
    const names = [leader.nameKo, leader.nameEn, ...(leader.aliases ?? [])]
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 2);
    const matched = newsList
      .filter((n) => {
        const text = lower(`${n.title ?? ""} ${n.titleKo ?? ""} ${n.summary ?? ""} ${n.bodyKo ?? ""}`);
        return names.some((nm) => text.includes(nm));
      })
      .sort((a, b) => itemTime(b) - itemTime(a))
      .slice(0, 2);
    out.push({
      watch: w,
      leaderId: leader.id,
      nameKo: leader.nameKo,
      nameEn: leader.nameEn,
      titleKo: leader.titleKo,
      titleEn: leader.titleEn,
      kind: w.kind,
      mentioned: matched.length > 0,
      news: matched,
    });
  }
  // 최근 보도에 잡힌 인물을 앞으로
  return out.sort((a, b) => Number(b.mentioned) - Number(a.mentioned));
}

/* ── 감시 판 전체 ───────────────────────────────────────────── */

export type CrinkPulse = {
  country: CrinkCountryId;
  status: CrinkStatus;
  alerts: number;
  total: number;
  latestAt: number | null;
  top: CrinkCardView | null;
};

export type CrinkWatchBoard = {
  cards: CrinkCardView[];
  hero: CrinkCardView;
  pulses: Record<CrinkCountryId, CrinkPulse>;
  diplomacy: CrinkDiplomacyView[];
  leadership: CrinkLeaderWatchView[];
  /** 감시 반경 안 0~5km 천층 지진 전체 */
  shallowQuakes: Array<{ quake: UsgsQuakeRow; cardId: string }>;
  /** 0~5km 천층 지진 (감시 반경 밖 포함) — 없으면 null(아직 못 받음) */
  allShallowQuakes: UsgsQuakeRow[] | null;
  generatedAt: number;
};

export function buildCrinkWatchBoard(args: {
  news?: readonly NewsStreamItem[] | null;
  quakes?: readonly UsgsQuakeRow[] | null;
  now?: number;
}): CrinkWatchBoard {
  const news = args.news ?? null;
  const quakes = args.quakes ?? null;
  const now = args.now ?? Date.now();

  const cards = CRINK_WATCH_CARDS.map((card) => buildCardView(card, news, quakes));

  const ranked = [...cards].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if ((b.latestAt ?? 0) !== (a.latestAt ?? 0)) return (b.latestAt ?? 0) - (a.latestAt ?? 0);
    return 0;
  });
  const hero = ranked[0] ?? cards[0]!;

  const pulses = {} as Record<CrinkCountryId, CrinkPulse>;
  for (const c of CRINK_WATCH_COUNTRIES) {
    const rows = cards.filter((v) => v.card.country === c.id);
    const alerts = rows.filter((v) => v.status === "alert").length;
    const dataReady = (news != null && news.length > 0) || quakes != null;
    const latestAt = rows.reduce<number | null>((max, v) => {
      if (v.latestAt == null) return max;
      return max == null || v.latestAt > max ? v.latestAt : max;
    }, null);
    const top = [...rows].sort((a, b) => b.score - a.score || (b.latestAt ?? 0) - (a.latestAt ?? 0))[0] ?? null;
    pulses[c.id] = {
      country: c.id,
      status: alerts > 0 ? "alert" : dataReady ? "steady" : "unknown",
      alerts,
      total: rows.length,
      latestAt,
      top,
    };
  }

  const diplomacy = CRINK_DIPLOMACY_CARDS.map((c) => buildDiplomacyView(c, news));
  const leadership = buildLeaderWatch(news);

  const shallowQuakes: Array<{ quake: UsgsQuakeRow; cardId: string }> = [];
  const seen = new Set<string>();
  for (const v of cards) {
    for (const q of v.quakes) {
      if (seen.has(q.id)) continue;
      seen.add(q.id);
      shallowQuakes.push({ quake: q, cardId: v.card.id });
    }
  }
  shallowQuakes.sort((a, b) => b.quake.at - a.quake.at);

  const allShallowQuakes = quakes
    ? quakes
        .filter((q) => q.depthKm != null && q.depthKm <= CRINK_SHALLOW_MAX_KM)
        .sort((a, b) => b.at - a.at)
    : null;

  return {
    cards,
    hero,
    pulses,
    diplomacy,
    leadership,
    shallowQuakes,
    allShallowQuakes,
    generatedAt: now,
  };
}

export function cardViewsByCountry(board: CrinkWatchBoard, country: CrinkCountryId): CrinkCardView[] {
  return board.cards.filter((v) => v.card.country === country);
}

export function diplomacyBySide(board: CrinkWatchBoard, side: CrinkDiplomacySide): CrinkDiplomacyView[] {
  return board.diplomacy.filter((v) => v.card.side === side);
}

/** 자산 칩이 걸린 카드 — 어느 카드가 이 자산을 같이 보는지 */
export function cardViewsForAsset(board: CrinkWatchBoard, asset: CrinkAssetId): CrinkCardView[] {
  return board.cards.filter((v) => v.card.assets.includes(asset));
}

/* ── 미사일 사거리 ─────────────────────────────────────────── */

export function missileSiteById(id: string): CrinkMissileSite | undefined {
  return CRINK_MISSILE_SITES.find((s) => s.id === id);
}

export function missileSpecById(id: string): MissileRangeSpec | undefined {
  return MISSILE_RANGES.find((s) => s.id === id);
}

export function missileSpecsForSite(site: CrinkMissileSite): MissileRangeSpec[] {
  const out: MissileRangeSpec[] = [];
  for (const id of site.specIds) {
    const spec = MISSILE_RANGES.find((s) => s.id === id);
    if (spec) out.push(spec);
  }
  return out;
}

export type CrinkReachRow = {
  id: string;
  labelKo: string;
  labelEn: string;
  km: number;
  /** 최대 사거리 안에 드는가 */
  reachable: boolean;
};

/** 발사 거점에서 기준 도시까지 직선거리와 최대 사거리 도달 여부 */
export function reachFromSite(site: CrinkMissileSite, spec: MissileRangeSpec): CrinkReachRow[] {
  const maxKm = spec.rangeKm[1];
  return CRINK_REACH_TARGETS.map((t) => {
    const km = Math.round(haversineKm(site.lat, site.lng, t.lat, t.lng));
    return { id: t.id, labelKo: t.labelKo, labelEn: t.labelEn, km, reachable: km <= maxKm };
  }).sort((a, b) => a.km - b.km);
}

/* ── 속보수신함 필터 칩 분류 ──────────────────────────────── */

const COUNTRY_PATTERNS: ReadonlyArray<{ id: CrinkCountryId; re: RegExp }> = [
  {
    id: "cn",
    re: /\b(china|chinese|beijing|pla|plaaf|plan|xi jinping|cctv|xinhua|taiwan strait|south china sea|hong kong|shanghai|shenzhen|smic|ymtc|fujian carrier)\b|중국|중화|베이징|시진핑|대만해협|대만 해협|남중국해|인민해방군|푸젠함|반도체 수출통제|희토류/i,
  },
  {
    id: "ru",
    re: /\b(russia|russian|kremlin|putin|moscow|lavrov|belousov|gerasimov|nato|ukraine|kyiv|donetsk|crimea|kaliningrad|nord stream|novaya zemlya|severodvinsk|plesetsk|shadow fleet|sandworm|apt28|apt29)\b|러시아|크렘린|푸틴|모스크바|우크라이나|칼리닌그라드|노바야젬랴|노르트스트림|그림자\s*유조선|발트해/i,
  },
  {
    id: "ir",
    re: /\b(iran|iranian|irgc|tehran|khamenei|pezeshkian|aragchi|natanz|fordow|isfahan|hormuz|kharg|bushehr|hezbollah|houthi|axis of resistance)\b|이란|테헤란|하메네이|호르무즈|나탄즈|포르도|하르그|부셰르|혁명수비대|저항의 축/i,
  },
  {
    id: "kp",
    re: /\b(north korea|north korean|dprk|pyongyang|kim jong[- ]?un|kim yo[- ]?jong|kcna|hwasong|yongbyon|sohae|tongchang[- ]?ri|punggye|sinpo|sunan|lazarus|kimsuky)\b|북한|평양|김정은|김여정|조선중앙통신|영변|풍계리|동창리|화성-\d|신포|순안|라자루스|김수키/i,
  },
];

const CYBER_RE =
  /\b(cyber\s?attacks?|cyberattacks?|ransomware|malware|spyware|zero[- ]?day|apt\d+|hack(?:er|ers|ed|ing)?|intrusion|breach(?:ed|es)?|data breach|cisa|fbi|ncsc|nsa|doj|indict(?:ed|ment)?|sanction(?:s|ed)?\s+.*(?:hack|cyber)|volt typhoon|salt typhoon|sandworm|cyberav3ngers|kimsuky|lazarus|apt28|apt29|apt33|apt34|muddywater|charming kitten|storm-0940|ta419)\b|사이버|해킹|랜섬웨어|악성코드|정보 유출|보안 권고|사이버 권고|기소/i;

const DIPLOMACY_RE =
  /\b(summit|talks?|meeting|met with|visit(?:s|ed|ing)?|state visit|agreement|ceasefire|truce|peace plan|negotiat(?:e|ion|ions|ing)|dialogue|normalization|normalisation|hotline|mediat(?:e|ion|or)|envoy|delegation|sanctions relief|detente)\b|정상회담|회담|협상|종전|휴전|평화 협정|정상화|대화|방중|방러|방미|순방|중재|실무 접촉|제재 완화|외교부|외무상|외교장관/i;

const NUCLEAR_SABOTAGE_RE =
  /\b(nuclear|nuclear test|enrichment|uranium|plutonium|centrifuge|warhead|icbm|ballistic missile|missile (?:launch|test|fired|strikes?)|test[- ]?fired|intercontinental|hypersonic|rocket launch|earthquake|quake|seismic|shallow|undersea cable|subsea cable|sea cable|pipeline|sabotage|sabotaged|explosion|blast|drone strike|gps jamming|gps spoofing|jamming)\b|핵|농축|우라늄|플루토늄|원심분리기|탄두|미사일|탄도미사일|지진|천층|해저\s*케이블|가스관|사보타주|폭발|드론 공격|gps 교란|gps 재밍/i;

export function crinkCountryOfText(text: string): CrinkCountryId | null {
  for (const row of COUNTRY_PATTERNS) {
    if (row.re.test(text)) return row.id;
  }
  return null;
}

export function crinkInboxTags(text: string): CrinkInboxTag[] {
  const tags: CrinkInboxTag[] = [];
  if (crinkCountryOfText(text)) tags.push("crink");
  // AI 악용 사이버 해킹(AI 피싱·딥페이크·자동 익스플로잇·AI 공급망)도 같은 사이버 칩으로 잡는다
  if (CYBER_RE.test(text) || isAiCyberText(text)) tags.push("cyber");
  if (DIPLOMACY_RE.test(text)) tags.push("diplomacy");
  if (NUCLEAR_SABOTAGE_RE.test(text)) tags.push("nuclear-sabotage");
  return tags;
}

export type CrinkInboxRow = {
  key: string;
  kind: "stack" | "news";
  /** StackItem이면 그 id, NewsStreamItem이면 그 id */
  id: string;
  title: string;
  source: string;
  at: number;
  /** 1차 근거·원문 링크 */
  url: string | null;
  tags: CrinkInboxTag[];
  country: CrinkCountryId | null;
};

function normalizeTitle(title: string): string {
  return title.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 64);
}

/**
 * 속보수신함 CRINK 행 — 들어온 속보(StackItem)와 RSS 목록(news)에서
 * 4국·사이버·외교·핵/사보타주 중 하나에 걸리는 것만 추린다. 최신순, 같은 제목은 한 번만.
 */
export function buildCrinkInboxRows(args: {
  items?: readonly StackItem[];
  news?: readonly NewsStreamItem[];
  limit?: number;
}): CrinkInboxRow[] {
  const rows: CrinkInboxRow[] = [];
  const seenTitles = new Set<string>();
  for (const item of args.items ?? []) {
    const text = [item.title, item.titleEn, item.detail, item.detailEn].filter(Boolean).join(" ");
    const tags = crinkInboxTags(text);
    if (tags.length === 0) continue;
    const key = normalizeTitle(item.titleEn ?? item.title);
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    rows.push({
      key: `stack:${item.id}`,
      kind: "stack",
      id: item.id,
      title: item.title,
      source: item.sourceLabel ?? item.source,
      at: Number.isFinite(item.at) ? item.at : 0,
      url: item.url ?? null,
      tags,
      country: crinkCountryOfText(text),
    });
  }
  for (const n of args.news ?? []) {
    const text = [n.title, n.titleKo, n.summary, n.bodyKo].filter(Boolean).join(" ");
    const tags = crinkInboxTags(text);
    if (tags.length === 0) continue;
    const key = normalizeTitle(n.title);
    if (seenTitles.has(key)) continue;
    seenTitles.add(key);
    rows.push({
      key: `news:${n.id}`,
      kind: "news",
      id: n.id,
      title: n.titleKo || n.title,
      source: n.publisher || n.source,
      at: itemTime(n),
      url: n.link || null,
      tags,
      country: crinkCountryOfText(text),
    });
  }
  rows.sort((a, b) => b.at - a.at);
  return rows.slice(0, args.limit ?? 80);
}

export function filterInboxRowsByTag(rows: readonly CrinkInboxRow[], tag: CrinkInboxTag | null): CrinkInboxRow[] {
  if (!tag) return [...rows];
  return rows.filter((r) => r.tags.includes(tag));
}

export function countInboxRowsByTag(rows: readonly CrinkInboxRow[]): Record<CrinkInboxTag, number> {
  const out = { crink: 0, cyber: 0, diplomacy: 0, "nuclear-sabotage": 0 } as Record<CrinkInboxTag, number>;
  for (const r of rows) for (const t of r.tags) out[t] += 1;
  return out;
}

export function crinkInboxTagLabel(tag: CrinkInboxTag, lang: CrinkLang): string {
  return CRINK_INBOX_TAGS.find((t) => t.id === tag)?.[lang] ?? tag;
}

/** 화면 배지용 짧은 이름 — 카드에 붙는 「중국 · 사이버」 꼴 */
export function crinkInboxBadges(row: CrinkInboxRow, lang: CrinkLang): string[] {
  const out: string[] = [];
  if (row.country) {
    const meta = crinkCountryMeta(row.country);
    out.push(lang === "en" ? meta.nameEn : meta.nameKo);
  }
  for (const t of row.tags) {
    if (t === "crink") continue;
    const label = crinkInboxTagLabel(t, lang);
    if (!out.includes(label)) out.push(label);
  }
  return out.slice(0, 3);
}

/** 날짜/시각 표기 — 목록용 짧은 KST 시각 */
export function kstShort(at: number | null | undefined): string {
  if (at == null || !Number.isFinite(at) || at <= 0) return "—";
  const d = new Date(at + 9 * 3_600_000);
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mi = String(d.getUTCMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi} KST`;
}

/** 좌표 표기 — 예: 39.80°N 125.75°E */
export function coordLabel(lat: number, lng: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns} ${Math.abs(lng).toFixed(2)}°${ew}`;
}

/** 카드·상세 보기 아래에 붙는 한계 문구 */
export function safetyNote(en: boolean): string {
  return en
    ? "Confirmed facts and unconfirmed boundaries are kept separate. Attribution, intent and causality stay unconfirmed until official evidence."
    : "확인된 사실과 미확인 경계를 나눠 적었습니다. 배후·의도·인과는 공식 근거가 나오기 전까지 미확인입니다.";
}
