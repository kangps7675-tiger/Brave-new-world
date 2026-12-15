import { COUNTRIES } from "@/data/leadership";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { LEADER_INDEX } from "./leaderIndex";
import { leadersInText, normalizeText, recencyScore, type LeaderHit, type LeaderIndex } from "./trends";
import type { CountryId, Leader, RegionId } from "./types";

/**
 * 지구본 첫 화면의 「핵심 인물」 줄.
 *
 * 지구본 오른쪽 속보 데스크 맨 위에 오늘 이름이 오간 사람을 올린다. 조직도(`/leadership`)에
 * 들어가야만 보이던 사람을 첫 화면으로 끌어올리는 것이 목적이다.
 *
 * 이 파일이 지키는 선:
 *  - 이름은 `LEADERS`(현직 확인 자료)에 있는 사람만 쓴다. 전임자·퇴임자는 목록에 없다.
 *    그래서 "수지 와일스"나 "털시 개버드"가 제목에 나와도 그 자리에 사람이 없다.
 *  - 문장은 속보 제목 그대로다. 인용문을 새로 만들지 않는다. 「발언」과 「언급」도 제목에
 *    적힌 말로만 가른다.
 *  - 급증은 지금 받아 둔 속보 안에서 센 건수다. 표본이 모자라면 급증이라고 하지 않는다.
 */

/** 이 줄이 읽는 속보 한 건. 제목·출처만 본다(카드 인물 뱃지와 같은 규칙) */
export type KeyVoiceItem = {
  id: string;
  /** 화면에 그리는 제목(한국어 화면이면 한국어) */
  title: string;
  /** 원문 제목. 영어 화면과 발언 판별에 함께 쓴다 */
  titleEn?: string | null;
  /** 출처 표기(예: "Reuters") */
  source?: string | null;
  sourceLabel?: string | null;
  /** 원문 주소 */
  url?: string | null;
  /** 화면에 그릴 제목. 번역이 있으면 이 값을 쓴다(없으면 title·titleEn에서 고른다) */
  headlineKo?: string | null;
  headlineEn?: string | null;
  /** epoch ms */
  at: number;
  lat?: number;
  lng?: number;
};

/** 제목이 「그 사람이 말했다」고 적은 것인지 「이름이 나왔다」인지 */
export type KeyVoiceKind = "said" | "mentioned";

/**
 * 줄을 세우는 순서.
 *
 * 3 수장급·정보 수장 — 국가원수·정부수반, 정보기관장, 국가안보보좌관.
 * 2 직속 지도부·외교·국방·안보 장관 — 부통령, 비서실장, 외교·국방 장관.
 * 1 그 밖의 부처·기관장.
 *
 * 지구본 첫 화면은 좁다. 누가 말했는지가 중요한 자리라 수장과 정보 수장을 먼저 세운다.
 */
export type KeyVoiceRank = 1 | 2 | 3;

export type KeyVoice = {
  leaderId: string;
  nameKo: string;
  nameEn: string;
  titleKo: string;
  titleEn: string;
  countryId: CountryId;
  region: RegionId;
  countryKo: string;
  countryEn: string;
  /** 발언으로 읽히는 제목인지, 이름만 오간 것인지 */
  kind: KeyVoiceKind;
  /** 이름으로 찾았는지(name), 직책만 나왔는지(post) */
  via: LeaderHit["via"];
  /** 이 사람이 어느 줄인지. 3이 가장 위다 */
  rank: KeyVoiceRank;
  /** 그 속보의 제목. 화면 언어로 고른 값 */
  headline: string;
  source: string;
  /** epoch ms */
  at: number;
  url: string | null;
  itemId: string;
  /** 속보가 준 좌표. 없으면 null이고, 화면은 지구본 대신 인물 칸으로 보낸다 */
  lat: number | null;
  lng: number | null;
  /** 창 안에서 이 이름이 나온 건수 */
  mentions: number;
  /** 그 앞 창에서 나온 건수. 급증 판단의 비교값 */
  priorMentions: number;
  /** 창 안에서 눈에 띄게 늘었는가 */
  surge: boolean;
};

/** 며칠 안에 이름이 몇 번 나와야 급증이라고 할지. 한두 건은 급증이 아니다 */
const SURGE_MIN_MENTIONS = 3;
/** 최근 창 길이. 속보 수집 주기와 맞춰 하루로 둔다 */
export const SURGE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * 「말했다」로 읽히는 표지. 제목에 이 말이 있어야 발언으로 적는다.
 * 없으면 언급으로 적는다. 표지가 없는데 발언이라고 쓰면 기자가 쓴 말을 인물의 말로 바꾸는 셈이다.
 */
const SAID_MARKERS = [
  "말했다",
  "밝혔다",
  "전했다",
  "강조",
  "경고",
  "촉구",
  "주장",
  "성명",
  "발표",
  "예고",
  "지적",
  "반박",
  "요구",
  "약속",
  "연설",
  "기자회견",
  "논평",
  "비판",
  "선언",
  "발언",
  "said",
  "says",
  "told",
  "warned",
  "warns",
  "urged",
  "urges",
  "stated",
  "statement",
  "announced",
  "remarks",
  "speech",
  "press conference",
  "called for",
  "calls for",
  "declared",
  "criticized",
  "criticised",
  "condemned",
];

const COUNTRY_BY_ID = new Map(COUNTRIES.map((c) => [c.id, c]));

/**
 * 이미 자리를 떠난 사람의 이름.
 *
 * 전임자·사퇴자·지명만 된 사람의 이름이 제목에 있으면, 그 직책만 보고 현직자를 붙이지 않는다.
 * "털시 개버드 전 국가정보국장"이라는 제목이 현직 DNI의 발언으로 바뀌던 자리다(2026-12-15).
 * 이름이 잡히지 않은 제목에서만 직책 매칭을 쓰므로, 이 목록은 그 예외를 막는 데만 쓴다.
 */
const PAST_HOLDER_NAMES: readonly string[] = LEADER_INDEX.flatMap((entry) => {
  const names: string[] = [];
  const predecessor = entry.leader.predecessor;
  if (predecessor) names.push(predecessor.nameKo, predecessor.nameEn);
  const pending = entry.leader.pending;
  if (pending) names.push(pending.nameKo, pending.nameEn);
  return names;
})
  .map((name) => name.trim().toLowerCase())
  .filter((name) => name.length >= 2);

/**
 * 한 제목에 여러 사람이 걸렸을 때, 이름이 온전히 적힌 사람만 남긴다.
 *
 * "셰이크 압둘라 빈 자이드"라는 제목에서 '빈 자이드'만 보고 대통령(무함마드 빈 자이드)을
 * 붙이던 자리다(2026-12-15 라이브 확인). 성(家名)만으로 붙은 사람은 다른 사람 기사에
 * 현직 수장으로 올라간다. 온전한 이름이 하나라도 있으면 그 사람만 남기고, 없으면 그대로 둔다.
 */
export function preciseHits(text: string, hits: readonly LeaderHit[]): LeaderHit[] {
  if (hits.length <= 1) return [...hits];
  const haystack = normalizeText(text);
  const full = hits.filter((hit) => {
    const names = [hit.leader.nameKo, hit.leader.nameEn].map(normalizeText).filter(Boolean);
    return names.some((name) => haystack.includes(name));
  });
  return full.length > 0 ? full : [...hits];
}

function namesPastHolder(text: string): boolean {
  const haystack = text.toLowerCase();
  return PAST_HOLDER_NAMES.some((name) => haystack.includes(name));
}

function looksLikeStatement(text: string): boolean {
  const haystack = text.toLowerCase();
  return SAID_MARKERS.some((marker) => haystack.includes(marker));
}

/** 정부 수반. 부총리·부수상은 빼야 한다 */
const HEAD_OF_GOVERNMENT = [
  "국무총리",
  "총리",
  "수상",
  "prime minister",
  "premier",
  "chancellor",
  "taoiseach",
];

/** 부총리·부수상은 정부 수반이 아니다 */
const DEPUTY_HEAD = ["부총리", "부수상", "deputy prime minister", "vice premier", "deputy premier", "vice chancellor", "deputy chancellor"];

/** 정보·안보 수장. 직책 이름에 이 말이 있으면 그 줄로 본다 */
const INTEL_CHIEF_PHRASES = [
  "국가안보보좌관",
  "안보보좌관",
  "안전보장회의",
  "국가안보회의",
  "국가정보국",
  "국가정보원",
  "national security adviser",
  "security council",
  "director of national intelligence",
];

/**
 * 기관 이름 약어는 낱말 경계를 본다. "special"이나 "financial" 안의 글자를 잡으면
 * 아무 장관이나 정보 수장이 된다.
 */
const INTEL_CHIEF_ACRONYMS = /\b(cia|fsb|svr|gru|mi5|mi6|mossad|shin bet|mss|bnd|bfv|nis)\b/;

/**
 * 이 사람이 어느 줄인지. 자료에 적힌 `tier`와 `role`, 직책 이름만 본다.
 * 없는 지위를 지어내지 않는다. 자료가 2층이라고 하면 2층이다.
 */
export function rankOfLeader(leader: Pick<Leader, "tier" | "role" | "titleKo" | "titleEn">): KeyVoiceRank {
  const title = `${leader.titleKo} ${leader.titleEn}`.toLowerCase();
  const deputyHead = DEPUTY_HEAD.some((word) => title.includes(word));
  // 국가원수이거나, 부총리가 아닌 정부 수반
  if (leader.tier === 0) return 3;
  if (!deputyHead && HEAD_OF_GOVERNMENT.some((word) => title.includes(word))) return 3;
  // 정보기관장과 국가안보보좌관
  if (leader.role === "intel") return 3;
  if (INTEL_CHIEF_PHRASES.some((word) => title.includes(word)) || INTEL_CHIEF_ACRONYMS.test(title)) return 3;
  if (leader.tier === 1) return 2;
  if (leader.role === "foreign" || leader.role === "defense" || leader.role === "security") return 2;
  return 1;
}

function textOf(item: KeyVoiceItem): string {
  return [item.title, item.titleEn, item.sourceLabel, item.source]
    .filter((part): part is string => typeof part === "string" && part.trim().length > 0)
    .join(" ");
}

function atOf(item: KeyVoiceItem): number {
  return typeof item.at === "number" ? item.at : Date.parse(item.at);
}

function headlineOf(item: KeyVoiceItem, en: boolean): string {
  const ko = (item.headlineKo || item.title || "").trim();
  const eng = (item.headlineEn || item.titleEn || item.title || "").trim();
  return en ? eng || ko : ko || eng;
}

function sourceOf(item: KeyVoiceItem): string {
  return (item.sourceLabel || item.source || "").trim();
}

/** 좌표는 둘 다 유한할 때만 쓴다 */
function coordsOf(item: KeyVoiceItem): { lat: number | null; lng: number | null } {
  const lat = typeof item.lat === "number" && Number.isFinite(item.lat) ? item.lat : null;
  const lng = typeof item.lng === "number" && Number.isFinite(item.lng) ? item.lng : null;
  return lat != null && lng != null ? { lat, lng } : { lat: null, lng: null };
}

type Mention = { item: KeyVoiceItem; hit: LeaderHit; at: number };

/**
 * 오늘 이름이 오간 사람. 최신 제목 한 건을 그 사람의 얼굴로 쓰고, 창 안의 건수를 함께 센다.
 *
 * `leaders`를 넘기면 그 목록으로만 찾는다(테스트·다른 화면용). 기본은 현직 확인 자료 전체다.
 */
export function keyVoicesFrom(
  items: readonly KeyVoiceItem[],
  opts: {
    lang?: LabelLanguage;
    now?: number;
    windowMs?: number;
    limit?: number;
    index?: LeaderIndex;
  } = {},
): KeyVoice[] {
  const en = opts.lang === "en";
  const now = opts.now ?? Date.now();
  const windowMs = opts.windowMs ?? SURGE_WINDOW_MS;
  const limit = opts.limit ?? 24;
  const index = opts.index ?? LEADER_INDEX;

  const byLeader = new Map<string, Mention[]>();
  for (const item of items) {
    const at = atOf(item);
    if (!Number.isFinite(at)) continue;
    const text = textOf(item);
    const hits = preciseHits(text, leadersInText(text, index, 3));
    // 제목에 이미 자리를 떠난 사람 이름이 있으면 직책만 보고 현직자를 붙이지 않는다
    const safeHits = namesPastHolder(text) ? hits.filter((hit) => hit.via === "name") : hits;
    for (const hit of safeHits) {
      const rows = byLeader.get(hit.leader.id);
      if (rows) rows.push({ item, hit, at });
      else byLeader.set(hit.leader.id, [{ item, hit, at }]);
    }
  }

  const out: KeyVoice[] = [];
  for (const rows of byLeader.values()) {
    const latest = rows.reduce((best, row) => (row.at > best.at ? row : best), rows[0]!);
    const leader: Leader = latest.hit.leader;
    const country = COUNTRY_BY_ID.get(leader.country);
    const mentions = rows.filter((row) => now - row.at <= windowMs).length;
    const priorMentions = rows.filter((row) => now - row.at > windowMs && now - row.at <= windowMs * 2).length;
    const coords = coordsOf(latest.item);
    out.push({
      leaderId: leader.id,
      nameKo: leader.nameKo,
      nameEn: leader.nameEn,
      titleKo: leader.titleKo,
      titleEn: leader.titleEn,
      countryId: leader.country,
      region: country?.region ?? "eurasia",
      countryKo: country?.nameKo ?? "",
      countryEn: country?.nameEn ?? "",
      kind: looksLikeStatement(textOf(latest.item)) ? "said" : "mentioned",
      via: latest.hit.via,
      rank: rankOfLeader(leader),
      headline: headlineOf(latest.item, en),
      source: sourceOf(latest.item),
      at: latest.at,
      url: latest.item.url ?? null,
      itemId: latest.item.id,
      lat: coords.lat,
      lng: coords.lng,
      mentions,
      priorMentions,
      surge: mentions >= SURGE_MIN_MENTIONS && mentions > priorMentions,
    });
  }

  return out
    .filter((voice) => voice.headline.length > 0)
    .sort((a, b) => b.rank - a.rank || scoreOf(b, now) - scoreOf(a, now) || b.at - a.at)
    .slice(0, limit);
}

/**
 * 같은 줄 안의 순위. 급증이 가장 세고, 발언이 언급보다 앞서고, 이름으로 잡힌 쪽이 직책만
 * 잡힌 쪽보다 앞선다. 최신성은 마지막에 본다. 줄(rank)이 다르면 이 값보다 줄이 먼저다.
 */
export function scoreOf(voice: KeyVoice, now: number): number {
  const fresh = recencyScore(new Date(voice.at).toISOString(), now);
  return (
    (voice.surge ? 6 : 0) +
    (voice.kind === "said" ? 2 : 0) +
    (voice.via === "name" ? 2 : 0) +
    Math.min(3, voice.mentions) +
    fresh * 0.5
  );
}

/**
 * 한 나라·한 지역이 줄을 다 차지하지 않게 고른다.
 *
 * 수장급(3)부터 차례로, 같은 줄 안에서는 지역마다 한 명씩 먼저 채운다. 수장이 여러 명이면
 * 한 나라가 둘을 먹지 않고 다른 대륙의 수장이 함께 선다. 그 줄이 모자라면 다음 줄로 내려간다.
 * 미국 인물만 넷이 서는 일을 막는 장치다.
 */
export function spreadVoices(voices: readonly KeyVoice[], limit: number): KeyVoice[] {
  if (limit <= 0) return [];
  if (voices.length <= limit) return [...voices];

  const picked: KeyVoice[] = [];
  const taken = new Set<string>();

  const take = (voice: KeyVoice) => {
    if (taken.has(voice.leaderId) || picked.length >= limit) return;
    taken.add(voice.leaderId);
    picked.push(voice);
  };

  for (const rank of [3, 2, 1] as const) {
    const rows = voices.filter((voice) => voice.rank === rank);
    if (rows.length === 0) continue;
    const regions = new Set<string>();
    for (const voice of rows) {
      if (picked.length >= limit) return picked;
      if (regions.has(voice.region)) continue;
      regions.add(voice.region);
      take(voice);
    }
    const countries = new Set<string>();
    for (const voice of rows) {
      if (picked.length >= limit) return picked;
      if (countries.has(voice.countryId)) continue;
      countries.add(voice.countryId);
      take(voice);
    }
  }

  for (const voice of voices) {
    if (picked.length >= limit) break;
    take(voice);
  }

  return picked;
}

/** 화면 문구. 「키맨」 대신 성별이 드러나지 않는 말만 쓴다 */
export type KeyVoiceLabels = {
  eyebrow: string;
  tag: string;
  said: string;
  mentioned: string;
  surge: string;
  mentions: (count: number) => string;
  saidHint: string;
  mentionedHint: string;
  flyHint: string;
  openPerson: string;
};

export function keyVoiceLabels(en: boolean): KeyVoiceLabels {
  if (en) {
    return {
      eyebrow: "KEY FIGURES",
      tag: "KEY FIGURE",
      said: "Spoke",
      mentioned: "Named",
      surge: "SURGE",
      mentions: (count) => `${count} in 24h`,
      saidHint: "The headline says this person spoke. The text below is the headline, not a quote.",
      mentionedHint: "The headline names this person. It does not say they spoke.",
      flyHint: "Fly to this event on the globe, then open the case file",
      openPerson: "Open this person in the org chart (new tab)",
    };
  }
  return {
    eyebrow: "핵심 인물",
    tag: "핵심 인물",
    said: "발언",
    mentioned: "언급",
    surge: "급증",
    mentions: (count) => `24시간 ${count}건`,
    saidHint: "제목이 이 사람의 발언을 전한 기사입니다. 아래 글은 제목이고 인용문이 아닙니다.",
    mentionedHint: "제목에 이 사람 이름이 나온 기사입니다. 발언했다고 적혀 있지는 않습니다.",
    flyHint: "지구본이 이 사건 자리로 날아간 뒤 사건 파일을 엽니다",
    openPerson: "조직도에서 이 사람 열기(새 탭)",
  };
}
