import { ACTOR_OF_ISSUER } from "@/lib/officialDocs/match";
import { macroConceptTopics, macroDocFlashMatch, isMacroAgencyUrl } from "@/lib/officialDocs/macroAgencies";
import { topicsOf } from "@/lib/officialDocs/federalRegister";
import { actorsOf, participantsOf, rareTagsOf } from "@/lib/news/eventScenarios";
import { activeRivalPairs, rivalPairOf } from "@/lib/officialDocs/rivals";
import {
  eventFamilies,
  sharedDistinctiveTerms,
  sharedEventFamilies,
  type EventFamily,
} from "@/lib/officialDocs/relevance";
import { isStandingMeta, coreOverlapNeeded, regionMismatch, sharedCoreTerms, MIN_SHARED_CORE_FLOOR } from "@/lib/officialDocs/strictMatch";
import { bridgeKoToEn } from "@/lib/news/koEnBridge";

/**
 * 워커가 자동으로 모은 공식 문서(`/api/official-docs`)를 속보에 붙이는 규칙.
 * 사람이 승인한 문서(OFFICIAL_DOCS)와 달리 검수 전이라, 잡음을 줄이려고 "한 가지 단서만으로는" 붙이지 않는다.
 *
 * 점수(합계 3 이상이면서 교차 조건을 넘어야 붙는다):
 *  - 속보와 문서에 같은 희귀 지명(hormuz·gaza 등)이 읽힌다 → 2
 *  - 같은 사안 유형이 겹친다(공격·나포·통항·제재·핵·회담…) → 2
 *  - 같은 주제(반도체·제재·수출통제·방산…)가 걸린다 → 1
 *  - 문서를 낸 나라가 속보에 당사자로 나온다 → 1
 *  - 제목·요약의 같은 고유 낱말(회사·품목·조약 이름 등) 1개 → 1, 2개 이상 → 2
 *  - 발행일이 속보 7일 안 → 1 (몇 해 전 규범에는 주지 않는다)
 *  - 발행일이 속보 14일 전 ~ 3일 후 범위 밖이면 점수와 상관없이 뺀다
 *
 * 교차 조건: 고유 낱말이나 사안 유형이 하나라도 겹쳐야 한다. 지명·주제·나라만 겹친 문서는 붙이지 않는다 —
 * 그것만으로 붙이면 딴 날 다른 사안의 성명이나 몇십 년 전 조약이 근거 자리에 앉는다.
 * 그리고 어느 길로 붙든 **핵심어(지명·인물·기관·구체 사안 낱말)가 겹쳐야 한다**
 * (`strictMatch.coreOverlapNeeded` — 3개, 짧은 글은 2개, 조약·관보는 2개).
 * 사안 유형(공격·제재)과 당사국만 맞아 3점이 되는 문서는 핵심어가 하나도 겹치지 않아도 붙던
 * 구멍이 있었다 — 이제 그 길은 막혀 있다. 맞서는 당사국 문서를 조금 느슨하게 받는 예외
 * (`MIN_SCORE_RIVAL`)도 핵심어 겹침 없이는 통과하지 못한다.
 *
 * 고를 때는 점수순으로 보되 한 나라(issuerId)에서 2건까지만 담아, 당사국이 둘 이상이면 양쪽 입장이 같이 보이게 한다(최대 4건).
 */

export type PolledDoc = {
  id: string;
  issuerId: string;
  kind: string;
  weight: string;
  title: string;
  url: string;
  publishedAt: string | null;
  summary: string;
  tags: string;
  feed: string;
  agency: string;
  /** 한국어·영어 번역(0044 이후, 없으면 비어 있음) */
  titleKo?: string;
  titleEn?: string;
  summaryKo?: string;
  summaryEn?: string;
  /** 원본 파일(PDF) 보관(0045 이후). fileAvailable = 우리 서버에서 직접 열어 보여 줘도 되는 나라의 문서이고 파일이 있다 */
  fileAvailable?: boolean;
  /** 파일이 우리 보관소(R2)에 있는가 — 이용 조건 확인 전 나라라 fileAvailable=false여도 true일 수 있다(README용 안내에 쓰인다) */
  fileSaved?: boolean;
  /** true면 기관이 올린 파일이 아니라 우리가 웹페이지를 PDF로 찍은 사본 */
  fileRendered?: boolean;
  fileBytes?: number;
  fileSha256?: string;
  fileFetchedAt?: string;
  /** 웹 아카이브(archive.org) 보관본 주소 */
  archiveUrl?: string;
  /** 발행 기관이 올린 원문 PDF 주소(0047 이후). `url`(원문 페이지)과 다른 칸이고, 없으면 빈 문자열 */
  pdfUrl?: string;
  /** 발행처 피드가 직접 싣는 공식 사진·영상 주소(0067 이후). https 주소만 담긴다 */
  mediaUrl?: string;
  /** "image" | "video" | 빈 문자열 */
  mediaType?: string;
  /** 영상의 대표 이미지(있을 때만). 사진의 작은 썸네일 */
  mediaThumbUrl?: string;
  /** 국내 접속 차단 북한 매체 문서 — 요약·사진·보관본 없이 제목·원문 링크만(`dprkMedia.ts`) */
  krBlocked?: boolean;
};

export type PolledDocMatch = {
  doc: PolledDoc;
  score: number;
  /** 왜 붙었는지(화면에 그대로 보여 준다) */
  reasons: {
    places: string[];
    topics: string[];
    terms: string[];
    families: EventFamily[];
    actor: boolean;
    rival?: boolean;
  };
};

/**
 * 회담 속보에서 문서 발행처를 당사국 id(eventScenarios의 participantsOf)로 옮기는 표.
 * 기본은 속보 연결과 같은 표(ACTOR_OF_ISSUER)이고, 회담 당사국으로만 읽는 나라를 더한다.
 */
const TALK_ACTOR_OF_ISSUER: Record<string, string> = {
  ...ACTOR_OF_ISSUER,
  jp: "japan", in: "india", gb: "uk", de: "germany", eu: "eu", tr: "turkey", eg: "egypt", un: "un", fr: "france", pk: "pakistan", sa: "saudi",
};

/** 한 속보에 붙이는 문서 수. 한 나라(기관)가 자리를 독차지하지 않도록 나라별로도 상한을 둔다 */
const MAX_DOCS = 4;
const MAX_PER_SIDE = 2;
const MIN_SCORE = 3;
/** 몇 해 전 규범도 같은 교차 조건은 넘어야 한다 — 지명 하나(2점)로는 붙지 않는다 */
const MIN_SCORE_STANDING = 3;
/** 속보에 맞서는 두 당사국이 모두 나왔을 때, 그 두 나라가 낸 문서에만 적용하는 낮은 기준(당사자 1 + 겹치는 단서 하나) */
const MIN_SCORE_RIVAL = 2;
const BEFORE_MS = 14 * 86_400_000;
const AFTER_MS = 3 * 86_400_000;
/** 이 안에 낸 문서는 오늘 사안과 같은 시기로 본다 */
const RECENT_MS = 7 * 86_400_000;
/**
 * 세상에 서 있는 규범(조약·협정·관보)은 몇 해 전 문서가 오늘 사건의 배경이 된다 — 나이로 자르지 않는다.
 * 다만 지명 하나로는 붙이지 않는다: 고유한 낱말이나 사안 유형이 함께 겹쳐야 오래된 문서를 붙인다(`strongStandingMatch`).
 * (유엔해양법협약 1982, 몽트뢰 협약 1936, 한미상호방위조약 1953처럼 몇십 년 전 조약이 오늘 사건의 근거가 된다.)
 */
/**
 * 조약·협정이거나 관보·법령 원문인가 — 오늘 사건과의 관련만 따지고 나이로 자르지 않는 대상.
 * 판정은 공통 기준(`strictMatch`)과 같은 자리를 쓴다.
 */
export function isStandingDoc(doc: Pick<PolledDoc, "kind" | "url">): boolean {
  return isStandingMeta(doc);
}

/** 해상 사건의 유형 — 해협·해역 문서가 오늘 사건의 배경이 되는 자리 */
const MARITIME_FAMILIES = new Set<EventFamily>(["attack", "seizure", "passage"]);

/**
 * 오래된 문서를 붙일 만큼 오늘 사건과 강하게 맞물리는가.
 * 나라 이름 하나(actor)나 주제 하나(topic)로는 부족하다.
 *  - 해협·해역 문서(지명 태그)라면 그 곳에서 해상 사건(공격·나포·통항)이 있었다는 것까지 미뤄야 한다
 *  - 그 밖에는 고유 낱말 둘 이상, 또는 주제+낱말
 */
function strongStandingMatch(
  m: { places: string[]; topics: string[]; terms: string[]; families: EventFamily[] },
  flashFamilies: readonly EventFamily[],
): boolean {
  if (m.places.length > 0 && flashFamilies.some((id) => MARITIME_FAMILIES.has(id))) return true;
  const substantive = m.terms.length > 0 || m.families.length > 0;
  if (!substantive) return false;
  if (m.terms.length >= 2) return true;
  return m.topics.length > 0 && m.terms.length > 0;
}

/**
 * 뉴스를 모으는 쪽에서 문서 태그를 어떤 순서로 두든 같은 자리를 읽는다.
 * 태그 칸에는 희귀 지명 id와 `topic:<id>`가 쉼표로 들어 있다.
 */
function placeTagsOf(tags: string): string[] {
  return tags
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t && !t.startsWith("topic:"));
}

function topicTagsOf(tags: string): string[] {
  return tags
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t.startsWith("topic:"))
    .map((t) => t.slice(6));
}

/** 문서 쪽 글 — 제목과 영어 제목. 사안 유형·고유 낱말은 이 글에서만 읽는다 */
function docTitleText(doc: PolledDoc): string {
  return bridgeKoToEn([doc.title, doc.titleEn ?? ""].filter(Boolean).join(" "));
}

/**
 * 핵심어 겹침을 재는 문서 쪽 글 — 제목·영어 제목에 영어 요약까지 더한다.
 * 제목이 "Notice of proposed rulemaking"처럼 절차만 말하는 관보도, 요약이 사안의 낱말을 담고 있으면
 * 그 낱말로 맞물릴 수 있다(요구하는 겹침 수는 속보 쪽 글에서 정해지므로 느슨해지지 않는다).
 */
function docCoreText(doc: PolledDoc): string {
  return bridgeKoToEn(
    [doc.title, doc.titleEn ?? "", doc.summaryEn ?? "", doc.summary ?? ""]
      .filter((part) => Boolean(part && part.trim()))
      .join(" "),
  );
}

export function polledDocsForFlash(
  text: string,
  at: number,
  docs: readonly PolledDoc[],
  opts: { excludeUrls?: ReadonlySet<string> } = {},
): PolledDocMatch[] {
  if (!text.trim() || docs.length === 0) return [];
  // 원문 영어가 없는 한국어 단신은 핵심 지명·기관·제재·에너지·해협·무기 낱말을
  // 대응 영문 토큰으로 보탠다. 아래 엄격한 가드(지역 불일치·회담 당국·거시 기관)는 그대로다.
  const bridged = bridgeKoToEn(text);
  const places = new Set(rareTagsOf(bridged));
  const actors = new Set(actorsOf(bridged));
  const flashTopics = new Set(topicsOf(bridged, "").filter((t) => t !== "geopolitics"));
  // 속보에 서로 맞서는 두 나라가 함께 나오면, 그 두 나라의 문서는 상대 입장으로서 약간 느슨하게 받는다
  const rivalIssuers = new Set(activeRivalPairs(actors).flat());
  // 회담·협상 속보는 마주 앉은 나라의 문서만 붙인다. 두 나라 이상이 읽힐 때만 적용하고, 당사국으로 읽는 표(TALK_ACTOR_OF_ISSUER)에 없는 발행처 문서는 이 경우 붙이지 않는다
  const talkSides = eventFamilies(bridged).includes("talks") ? new Set(participantsOf(bridged)) : null;
  const talksOnly = talkSides !== null && talkSides.size >= 2;

  const out: PolledDocMatch[] = [];
  for (const doc of docs) {
    if (opts.excludeUrls?.has(doc.url)) continue;
    // 거시 기관(연준·EIA·ECB·일본은행) 문서는 금리·물가·경기 갈래의 속보에만 붙는다.
    // 군사·전선 글에는 거시 사안 낱말이 없으므로 이 길로 붙지 않는다(`macroDocFlashMatch`).
    const macroShared = macroDocFlashMatch(bridged, {
      url: doc.url,
      title: [doc.title, doc.titleEn ?? ""].filter(Boolean).join(" "),
      summary: [doc.summary, doc.summaryEn ?? ""].filter(Boolean).join(" "),
    });
    if (macroShared.length > 0) {
      // 거시 분기가 아래의 지역·전선 가드를 우회하지 않게 한다 — 전선 타격·훈련 속보나 다른 전선 문서에는 붙이지 않는다.
      const macroFamilies = eventFamilies(bridged);
      if (
        regionMismatch(bridged, docTitleText(doc)) ||
        macroFamilies.includes("attack") ||
        macroFamilies.includes("exercise")
      ) {
        continue;
      }
      // 이유는 화면에 그대로 적힌다 — 사안 이름(금리·물가)을 한국어·영어 라벨로 바꿀 수 있게 태그로 넘긴다
      out.push({
        doc,
        score: MIN_SCORE,
        reasons: {
          places: [],
          topics: [...new Set([...macroConceptTopics(macroShared), "macro"])],
          terms: [],
          families: [],
          actor: actors.has(ACTOR_OF_ISSUER[doc.issuerId] ?? ""),
        },
      });
      continue;
    }
    // 거시 기관 문서는 거시 갈래로만 붙인다. 군사·전선 속보에 금리·에너지 문서가 섞이지 않게.
    if (isMacroAgencyUrl(doc.url)) continue;
    if (talksOnly && !talkSides.has(TALK_ACTOR_OF_ISSUER[doc.issuerId] ?? "")) continue;
    // 지역·주체가 다른 전선을 가리키는 문서는 낱말이 겹쳐도 붙이지 않는다
    if (regionMismatch(bridged, docTitleText(doc))) continue;
    const standing = isStandingDoc(doc);
    // 핵심어 겹침 — 어느 길로 붙든(맞서는 당사국 예외 포함) 공통 조건이다.
    // 사안 유형(공격·제재)·당사국만 맞고 낱말이 하나도 겹치지 않는 문서는 붙이지 않는다.
    // 조약·관보는 오늘 사건의 낱말을 본문에 드물게 담으므로(UNCLOS 제3부의 transit passage처럼)
    // 문턱을 MIN_SHARED_CORE_FLOOR(2)로 두되, 지명 태그·사안 유형만 겹치는 문서는 여기서 막힌다.
    const needed = standing ? MIN_SHARED_CORE_FLOOR : coreOverlapNeeded(bridged);
    if (needed === 0 || sharedCoreTerms(bridged, docCoreText(doc)).length < needed) continue;
    const published = doc.publishedAt ? Date.parse(doc.publishedAt) : NaN;
    if (!Number.isFinite(published) || published > at + AFTER_MS) continue;
    // 조약·관보는 몇 해 전 것이어도 오늘 사건의 배경이다 — 날짜로 먼저 자르지 않고 아래에서 강한 단서를 따진다
    const oldStanding = standing && published < at - BEFORE_MS;
    if (!standing && published < at - BEFORE_MS) continue;

    const samePlaces = placeTagsOf(doc.tags).filter((t) => places.has(t));
    const sameTopics = topicTagsOf(doc.tags).filter((t) => t !== "geopolitics" && flashTopics.has(t));
    const actor = actors.has(ACTOR_OF_ISSUER[doc.issuerId] ?? "");
    // 영어가 아닌 제목은 영어 번역과 요약의 단어로도 맞춰 본다
    const sameTerms = sharedDistinctiveTerms(bridged, docTitleText(doc));
    const families = sharedEventFamilies(bridged, docTitleText(doc));
    const flashFamilies = eventFamilies(bridged);

    let score = 0;
    if (samePlaces.length > 0) score += 2;
    if (sameTopics.length > 0) score += 1;
    if (actor) score += 1;
    score += Math.min(sameTerms.length, 2);
    if (families.length > 0) score += 2;
    const recent = !oldStanding && published >= at - RECENT_MS;
    if (recent) score += 1;

    // 고유 낱말이나 사안 유형이 겹쳐야 붙는다 — 지명·주제·나라만으로는 붙지 않는다
    const substantive = sameTerms.length > 0 || families.length > 0;
    const rival =
      score >= MIN_SCORE_RIVAL && score < MIN_SCORE && actor && rivalIssuers.has(doc.issuerId);
    const reasons = { places: samePlaces, topics: sameTopics, terms: sameTerms.slice(0, 3), families, actor };

    if (oldStanding) {
      // 몇 해 전 규범은 오늘 사건과 「강하게」 맞물릴 때만
      const strong = strongStandingMatch(reasons, flashFamilies);
      if (!strong && !(score >= MIN_SCORE_STANDING && substantive)) continue;
    } else if (score < MIN_SCORE && !rival) continue;
    else if (!substantive && !rival) continue;

    out.push({ doc, score, reasons: { ...reasons, ...(rival ? { rival: true } : {}) } });
  }
  out.sort((a, b) => b.score - a.score || (b.doc.publishedAt ?? "").localeCompare(a.doc.publishedAt ?? ""));
  const perSide = new Map<string, number>();
  const picked: PolledDocMatch[] = [];
  const take = (m: PolledDocMatch): boolean => {
    const n = perSide.get(m.doc.issuerId) ?? 0;
    if (picked.length >= MAX_DOCS || n >= MAX_PER_SIDE || picked.includes(m)) return false;
    perSide.set(m.doc.issuerId, n + 1);
    picked.push(m);
    return true;
  };
  // 맞서는 두 나라가 모두 나온 속보는 양쪽 문서를 먼저 한 건씩 확보한다(한쪽 점수가 높다고 상대 쪽이 밀려나지 않게)
  for (const [a, b] of activeRivalPairs(actors)) {
    const bestA = out.find((m) => m.doc.issuerId === a);
    const bestB = out.find((m) => m.doc.issuerId === b);
    if (bestA && bestB) {
      take(bestA);
      take(bestB);
    }
  }
  for (const m of out) take(m);
  return picked;
}

/**
 * 붙은 문서를 낸 나라(기관)별로 묶는다. 순서는 점수가 가장 높은 문서를 낸 나라부터.
 * 나라가 둘 이상이면 화면이 "당사국별 공식 입장"으로 나란히 보여 준다.
 */
export function groupBySide(matches: readonly PolledDocMatch[]): Array<{ issuerId: string; matches: PolledDocMatch[] }> {
  const groups = new Map<string, PolledDocMatch[]>();
  for (const m of matches) {
    const list = groups.get(m.doc.issuerId);
    if (list) list.push(m);
    else groups.set(m.doc.issuerId, [m]);
  }
  return [...groups].map(([issuerId, list]) => ({ issuerId, matches: list }));
}

/**
 * 붙은 문서 중 서로 맞서는 두 나라(RIVAL_PAIRS)가 모두 있으면 그 쌍과 나머지 묶음으로 나눈다. 없으면 pair는 null.
 * 화면이 맞서는 양측을 좌우로 나란히 놓는 데 쓴다.
 */
export function splitRivalSides(groups: ReadonlyArray<{ issuerId: string; matches: PolledDocMatch[] }>): {
  pair: [{ issuerId: string; matches: PolledDocMatch[] }, { issuerId: string; matches: PolledDocMatch[] }] | null;
  rest: Array<{ issuerId: string; matches: PolledDocMatch[] }>;
} {
  for (let i = 0; i < groups.length; i++) {
    for (let j = i + 1; j < groups.length; j++) {
      const pair = rivalPairOf(groups[i].issuerId, groups[j].issuerId);
      if (!pair) continue;
      // 쌍에 적힌 순서(예: 미국 → 중국)대로 왼쪽·오른쪽을 정한다
      const first = groups[i].issuerId === pair[0] ? groups[i] : groups[j];
      const second = first === groups[i] ? groups[j] : groups[i];
      return { pair: [first, second], rest: groups.filter((g) => g !== first && g !== second) };
    }
  }
  return { pair: null, rest: [...groups] };
}
