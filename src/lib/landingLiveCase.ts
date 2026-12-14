/**
 * 첫 화면 「오늘의 대표 사건」 카드가 보여 줄 한 건을 고른다.
 *
 * ── 왜 필요한가 ────────────────────────────────────────────────────
 * X·스레드에서 링크를 타고 온 사람은 첫 화면에서 바로 「무엇을 보여 주는 곳인지」를
 * 확인해야 한다. 지금은 히어로 문장과 지구본 로딩뿐이라, 3D 지구본이 뜨기를 기다리다
 * 나가는 사람이 있다. 그래서 오늘 실제로 교차검증이 끝난 사건 한 건을 글자로 먼저 건다.
 *
 * ── 무엇을 고르나 ─────────────────────────────────────────────────
 *  ① 후보는 `/api/news-stream`이 이미 계산해 둔 속보(hero·flashHeroes)만 쓴다.
 *     판정(확인·유력·자료 없음)이 붙은 것만 후보가 된다. 판정이 없으면 화면에
 *     「확인 상태」를 붙일 수 없고, 그건 이 카드의 존재 이유를 지운다.
 *  ② 판정이 「자료 없음」인 건은 다른 후보가 하나라도 있으면 뺀다. 이 카드는
 *     교차검증이 실제로 된 사건을 보여 주는 자리다.
 *  ③ 남은 후보는 판정이 센 독립 매체 수가 많은 쪽(확인 → 유력)을 먼저 보고,
 *     같으면 최신을 본다. 화면의 목적이 「최신 속보 목록」이 아니라 「검증 한 건」이라
 *     최신순만으로 줄 세우지 않는다. (지구본 속보창과 순서가 달라도 되는 이유)
 *  ④ 쓸 수 있는 후보가 없으면(로딩 중·RSS 실패·판정 없는 날) 가상 예시를 쓴다.
 *     예시는 화면에 반드시 「예시」라고 적는다 — 오늘 사건인 척하지 않는다.
 *
 * 여기서는 문장을 새로 쓰지 않는다. 제목·요약은 원문(RSS)을 다듬어 짧게 보여 주는
 * 것이고, 다듬는 규칙(태그·공백·줄표)만 이 파일이 정한다.
 */

import type { FlashVerdict, FlashVerdictInfo } from "@/lib/news/flashVerdict";
import type { HeroBreakingItem, NewsStreamPayload } from "@/lib/news/types";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { mostlyKorean } from "@/lib/markerLang";

/** 지금 실제 사건인지, 짜임을 보여 주는 예시인지 */
export type LandingCaseKind = "live" | "example";

export type LandingCaseCard = {
  kind: LandingCaseKind;
  verdict: FlashVerdict;
  /** 판정에 든 독립 매체 수 (예시는 0) */
  independentCount: number;
  /** 판정에 든 매체 이름 (예시는 자리표시) */
  sourceNames: string[];
  /** 사건 제목 — 원문 제목(번역본 우선)을 다듬은 것 */
  title: string;
  /** 핵심 한 줄 — 원문 요약을 짧게 자른 것. 제목을 되풀이하기만 하면 null */
  line: string | null;
  /** 한국어 화면인데 번역 제목이 없어 원문(영문 등) 제목을 그대로 보여 주는가 */
  titleUntranslated: boolean;
  /** 사건 시각 epoch ms. 못 읽었으면 null */
  at: number | null;
  /** 사건이 한국 시간 기준 오늘 것인가 */
  todayKst: boolean;
  /**
   * 사건 자리 — 제목·요약에서 지명을 찾아 붙인 값(`withFlashPlace`).
   * 못 찾았으면 null이고, 그때는 지구본 첫 화면으로만 들어간다(엉뚱한 자리로 보내지 않는다).
   */
  lat: number | null;
  lng: number | null;
  /** 같은 사건을 묶는 열쇠 — 화면 이동에 직접 쓰지는 않고 중복 제거·추적에 쓴다 */
  caseId: string | null;
};

/**
 * 카드에 걸 제목 — 화면 언어의 칸을 먼저 쓴다.
 * EN 응답에서도 `titleKo`(한국어 원문·번역)가 남아 있을 수 있으므로,
 * `titleKo || title`로 고르면 영문 화면에 한국어 제목이 걸린다(2026-12-13 실서버 확인).
 */
function titleFor(item: HeroBreakingItem, lang: LabelLanguage): string {
  return lang === "en" ? item.title || item.titleKo || "" : item.titleKo || item.title || "";
}

/** 화면 언어로 읽을 수 없는(한글로만 된) 제목인가 — EN 화면에는 걸지 않는다 */
function unreadableFor(item: HeroBreakingItem, lang: LabelLanguage): boolean {
  if (lang !== "en") return false;
  const text = titleFor(item, lang);
  return !text.trim() || mostlyKorean(text);
}

/** 판정 세 칸의 세기 순서 — 작을수록 근거가 두껍다 */
const VERDICT_RANK: Record<FlashVerdict, number> = {
  confirmed: 0,
  likely: 1,
  solo: 2,
  nodata: 3,
};

/** 화면에 넣기 전에 지우는 태그 조각 */
const TAG_RE = /<[^>]*>/g;

/** RSS 요약에 섞여 오는 대표 엔티티만 푼다 (라이브러리를 끌어오지 않는다) */
const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

export function stripMarkup(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw
    .replace(TAG_RE, " ")
    .replace(/&[a-z#0-9]+;/gi, (m) => ENTITIES[m.toLowerCase()] ?? " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * 줄표는 화면 문장 규칙상 쓰지 않는다. 원문 제목·요약에 들어 있으면 쉼표로 바꾼다.
 * (제목을 새로 쓰는 게 아니라, 그대로 옮기면 안 되는 기호만 바꾸는 것)
 */
function normalizeDashes(text: string): string {
  return text
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/\s*,\s*,/g, ",")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** 제목에 쓸 수 있는가 — 비었거나 한두 글자짜리 쓰레기 값은 버린다 */
function usableTitle(title: string): boolean {
  return stripMarkup(title).length >= 4;
}

/**
 * 지정학 사건인가. 속보 목록은 분류가 느슨해서 영화학교 강사 사임, 항공사 재취항, 가격 전망 기사도
 * `defense` 주제와 등급 8로 들어온다(2026-12-15 실서버 확인). 첫 화면 카드는 「이 서비스가 무엇을 보여 주는가」를
 * 말하는 자리라, 제목·요약에 군사·외교·제재·해상 위협 낱말이 하나도 없으면 후보에서 뺀다.
 * 낱말 목록은 일부러 좁다. 놓치면 다음 후보로 넘어가고, 다 놓치면 예시 카드가 선다.
 */
const CONFLICT_TERMS_EN =
  /\b(attack|strike|missile|drone|troop|military|army|navy|air ?force|warship|war|ceasefire|truce|sanction|tanker|mine[sd]?|explosion|blast|shell(?:ing|ed)|killed|casualt|border|nuclear|defen[cs]e|diplomat|treaty|summit|embassy|invasion|offensive|front ?line|reinforcement|junta|rebel|militant|hostage|blockade|airspace|cyber-?attack|coup|armed)/i;
const CONFLICT_TERMS_KO =
  /(공습|공격|미사일|드론|군사|군대|병력|전쟁|휴전|제재|유조선|기뢰|폭발|사망|국경|핵|국방|외교|정상회담|조약|대사관|침공|반군|인질|봉쇄|영공|쿠데타|무장|해군|공군|전투)/;

export function isConflictRelevant(item: { title?: string; titleKo?: string; summary?: string; bodyKo?: string }): boolean {
  const text = [item.title, item.titleKo, item.summary, item.bodyKo].filter(Boolean).join(" ");
  return CONFLICT_TERMS_EN.test(text) || CONFLICT_TERMS_KO.test(text);
}

const MAX_LINE_KO = 78;
const MAX_LINE_EN = 130;

function cutAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max);
  const space = Math.max(head.lastIndexOf(" "), head.lastIndexOf(","));
  const cut = space > max * 0.6 ? head.slice(0, space) : head;
  return `${cut.replace(/[\s,.;:]+$/, "")}…`;
}

/**
 * 원문 요약 앞에 붙는 발신지·기자 표기.
 * RSS 요약은 `(워싱턴=연합뉴스) 박성민 특파원 = …` 처럼 시작하는 경우가 많은데,
 * 카드의 「핵심 한 줄」에 기자 이름과 발신지가 먼저 나오면 사건이 읽히지 않는다.
 * 제목은 그대로 두고, 우리가 줄여 쓰는 요약에서만 이 머리표를 뗀다.
 */
const DATELINE_PATTERNS: readonly RegExp[] = [
  // (워싱턴=연합뉴스) 박성민 특파원 =
  /^\([^)]{1,40}\)\s*(?:[가-힣]{2,5}\s*(?:특파원|기자)\s*)?[=:]\s*/,
  // 박성민 기자 =
  /^[가-힣]{2,5}\s*(?:특파원|기자)\s*=\s*/,
  // WASHINGTON (Reuters) -
  /^[A-Z][A-Z0-9 ,.'’\-]{1,40}\((?:Reuters|AP|AFP|dpa|Kyodo|Yonhap)\)\s*[-–—]\s*/,
];

export function stripDateline(text: string): string {
  let out = text;
  for (const re of DATELINE_PATTERNS) out = out.replace(re, "");
  return out.trim();
}

/**
 * 원문 요약을 카드의 「핵심 한 줄」로 줄인다.
 * 첫 문장이 짧으면 그대로, 길면 단어 경계에서 자르고 말줄임표를 붙인다.
 * 요약이 없으면 null — 빈칸을 지어내지 않는다.
 */
export function coreLine(raw: string | null | undefined, lang: LabelLanguage): string | null {
  const clean = normalizeDashes(stripDateline(stripMarkup(raw)));
  if (!clean) return null;
  const max = lang === "en" ? MAX_LINE_EN : MAX_LINE_KO;
  // 문장이 두 개 이상이면 첫 문장만 쓴다. 마침표 뒤에 공백이 오는 경우만 문장 경계로 본다
  // (소수·약어의 마침표까지 자르지 않게). 첫 문장이 너무 짧으면 잘라 봐야 뜻이 서지 않는다.
  const firstSentence = clean.split(/(?<=[.!?])\s+/)[0] ?? clean;
  const picked = firstSentence.length >= 12 ? firstSentence : clean;
  return cutAtWord(picked, max);
}

/** epoch ms → 한국 시간 날짜 키 `2026-12-08` */
export function kstDateKey(at: number): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(at));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 사건 시각 → `12월 8일 01:40` (한국 시간 고정). 못 읽은 값은 null */
export function formatCaseTime(at: number | null | undefined, lang: LabelLanguage): string | null {
  if (at == null || !Number.isFinite(at)) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(at));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const month = Number(get("month"));
  const day = Number(get("day"));
  const time = `${get("hour")}:${get("minute")}`;
  if (lang === "en") return `${EN_MONTHS[month - 1] ?? get("month")} ${day}, ${time} KST`;
  return `${month}월 ${day}일 ${time} KST`;
}

function readAt(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : null;
}

type VerdictItem = HeroBreakingItem & { verdict: FlashVerdictInfo };

function hasVerdict(item: HeroBreakingItem | null | undefined): item is VerdictItem {
  const v = item?.verdict;
  return Boolean(v && (v.verdict === "confirmed" || v.verdict === "likely" || v.verdict === "solo" || v.verdict === "nodata"));
}

/** 비교용: 글자·숫자만 남긴 소문자 */
function squash(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

/**
 * 요약 한 줄이 제목에 새 정보를 더하는가.
 * RSS 요약이 「제목 + 매체 이름」뿐인 경우가 많아서, 그대로 두면 같은 문장이 카드에 두 번 찍힌다.
 * 끝에 붙은 매체 이름을 떼고, 남은 문장이 제목을 되풀이할 뿐이면 버린다.
 */
export function distinctLine(title: string, line: string | null, sourceNames: string[] = []): string | null {
  if (!line) return null;
  let rest = line.trim();
  for (const name of sourceNames) {
    const n = name.trim();
    if (n && rest.toLowerCase().endsWith(n.toLowerCase())) {
      rest = rest.slice(0, rest.length - n.length).replace(/[\s\-–—|·:,]+$/u, "");
    }
  }
  const a = squash(title);
  const b = squash(rest);
  if (!b) return null;
  if (a.includes(b)) return null;
  // 제목으로 시작해 몇 글자만 덧붙인 요약은 새 정보가 없다
  if (b.startsWith(a) && b.length - a.length < 30) return null;
  return rest;
}

const HANGUL_RE = /[\uac00-\ud7a3]/;

/** 사건 자리로 쓸 수 있는 좌표인가 — 지구본이 받는 범위 */
function coordsOf(item: HeroBreakingItem): { lat: number | null; lng: number | null } {
  const lat = item.lat;
  const lng = item.lng;
  if (typeof lat !== "number" || typeof lng !== "number") return { lat: null, lng: null };
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return { lat: null, lng: null };
  if (Math.abs(lat) > 85 || Math.abs(lng) > 180) return { lat: null, lng: null };
  return { lat, lng };
}

function toCard(item: VerdictItem, now: number, lang: LabelLanguage): LandingCaseCard {
  const at = readAt(item.pubDate);
  const title = normalizeDashes(stripMarkup(titleFor(item, lang)));
  const sourceNames = item.verdict.sources.slice(0, 4);
  const summary = lang === "en" ? item.summary || item.bodyKo : item.bodyKo || item.summary;
  const coords = coordsOf(item);
  return {
    kind: "live",
    verdict: item.verdict.verdict,
    independentCount: item.verdict.independentCount,
    sourceNames,
    title,
    line: distinctLine(title, coreLine(summary, lang), [...sourceNames, item.source ?? ""]),
    titleUntranslated: lang === "ko" && !item.titleKo && !HANGUL_RE.test(title),
    at,
    todayKst: at != null && kstDateKey(at) === kstDateKey(now),
    lat: coords.lat,
    lng: coords.lng,
    caseId: item.clusterId ?? item.id ?? null,
  };
}

/**
 * 지금 보여 줄 사건 한 건. 쓸 수 있는 후보가 없으면 null.
 * 판정·제목은 원문 그대로 두고, 고르는 규칙만 여기에 둔다.
 */
export function pickLandingCase(
  payload: NewsStreamPayload | null | undefined,
  lang: LabelLanguage = "ko",
  now: number = Date.now(),
): LandingCaseCard | null {
  // error가 붙은 payload는 빈 뼈대다 — hero가 없으므로 그대로 null로 떨어진다.
  const raw = [payload?.hero, ...(payload?.flashHeroes ?? [])];
  const candidates = raw
    .filter((item): item is VerdictItem => hasVerdict(item))
    // EN 화면에는 영문으로 읽을 수 있는 제목만 건다. 한국어만 남은 속보는 다음 후보로 넘긴다
    .filter((item) => !unreadableFor(item, lang))
    .filter((item) => usableTitle(titleFor(item, lang)))
    .filter((item) => isConflictRelevant(item));

  // 같은 사건이 hero와 flashHeroes에 같이 들어 있으면 한 번만 센다
  const seen = new Set<string>();
  const unique = candidates.filter((item) => {
    const key = item.clusterId || item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const withEvidence = unique.filter((item) => item.verdict.verdict !== "nodata");
  const pool = withEvidence.length > 0 ? withEvidence : unique;
  if (pool.length === 0) return null;

  const sorted = [...pool].sort((a, b) => {
    const rank = VERDICT_RANK[a.verdict.verdict] - VERDICT_RANK[b.verdict.verdict];
    if (rank !== 0) return rank;
    return (readAt(b.pubDate) ?? 0) - (readAt(a.pubDate) ?? 0);
  });

  return toCard(sorted[0], now, lang);
}

/**
 * 로딩 중이거나 쓸 사건이 없을 때 보여 줄 예시.
 * 화면은 이 카드에 「예시」를 반드시 붙인다. 사건·출처 이름은 자리표시다.
 */
export function exampleLandingCase(lang: LabelLanguage, now: number = Date.now()): LandingCaseCard {
  const ko = lang !== "en";
  return {
    kind: "example",
    verdict: "likely",
    independentCount: 0,
    sourceNames: ko ? ["통신사 A", "현지 매체 B"] : ["Wire A", "Local outlet B"],
    title: ko
      ? "걸프 정유시설에서 폭발, 세 곳이 같은 시설을 지목"
      : "Blast at a Gulf refinery; three sources name the same plant",
    line: ko
      ? "통신사 보도와 위성 열 감지가 같은 시각을 가리켰습니다. 사상자 수는 매체마다 달라 아직 확정하지 않았습니다."
      : "A wire report and satellite heat data pointed to the same time. Casualty counts differ by outlet and are not settled.",
    titleUntranslated: false,
    at: now,
    todayKst: true,
    lat: null,
    lng: null,
    caseId: null,
  };
}

/** 카드에 그릴 최종 값 — 실제 사건이 있으면 그것, 없으면 예시 */
export function landingCaseFor(
  payload: NewsStreamPayload | null | undefined,
  lang: LabelLanguage = "ko",
  now: number = Date.now(),
): LandingCaseCard {
  return pickLandingCase(payload, lang, now) ?? exampleLandingCase(lang, now);
}
