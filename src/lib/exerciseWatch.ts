/**
 * 뉴스 후보 → 지도에 올릴 군사훈련.
 *
 * `collectExerciseCandidates()`가 모으는 Google News 결과는 대부분 검토 전 후보다.
 * 그중에서 (1) 실제로 열렸거나 열린다고 발표된 훈련이고 (2) 지명이 분명하고
 * (3) 공식 발표·신뢰 매체·복수 출처 중 하나를 만족하는 것만 지도·목록에 합친다.
 * 좌표는 지명 대표점이며 훈련 구역 경계가 아니다.
 */
import type { MilitaryExercise } from "@/lib/militaryExercises";
import {
  inferActorsFromText,
  inferCoalition,
  inferExerciseDomain,
  theaterFromExerciseCoords,
} from "@/lib/militaryExercises";
import { findExercisePlace } from "@/lib/exerciseGeoIndex";
import {
  hasExerciseEventCue,
  hasExerciseName,
  isExerciseAnalysisOrGearTitle,
  type ExerciseArticleCandidate,
} from "@/lib/exerciseReports";

/** 발행처가 정부·군이면 공식 발표로 본다. */
const OFFICIAL_PUBLISHER =
  /합동참모본부|합참|국방부|국방청|방위사업청|국방과학연구소|국방일보|해군|공군|육군|해병대|자위대|방위성|NATO|나토|Ministry of Defen[cs]e|Department of Defense|USNI|Pentagon|Marine Corps|Indo-Pacific Command|US Navy|U\.S\. Navy|\bDVIDS\b|\.mil\b|defense\.gov/i;

/** 공식은 아니어도 사실 보도로 신뢰하는 매체 — 단독 보도라도 사건으로 올린다. */
const TRUSTED_PUBLISHER =
  // 38차 점검: 미 군사 전문지·영문 통신·러시아 국영 통신 단독 보도가 신뢰 관문에서 빠졌다 — 데스크가 분명한 곳을 더한다
  /Military Times|Navy Times|Army Times|Air Force Times|Marine Corps Times|Stars and Stripes|USNI News|Breaking Defense|The War Zone|Naval News|Military\.com|Air & Space Forces|Defense One|Yonhap|Korea Herald|Korea JoongAng Daily|Korea Times|Japan Times|Nikkei|CNN|New York Times|Washington Post|Wall Street Journal|Bloomberg|Financial Times|Guardian|TASS|RIA Novosti|Interfax|CGTN|China Daily|Taiwan News|Kyiv Independent|Ukrinform|연합뉴스|뉴시스|뉴스1|KBS|MBC|SBS|YTN|JTBC|한국일보|경향신문|국민일보|서울신문|한겨레|조선일보|중앙일보|동아일보|매일경제|한국경제|VOA|RFA|자유아시아|Reuters|로이터|Associated Press|\bAP\b|AFP|BBC|Al Jazeera|DW|Newsweek|Defense News|Janes|South China Morning Post|\bSCMP\b|Focus Taiwan|Taipei Times|Anadolu|Indo-Pacific Defense FORUM|\bNHK\b|Kyodo|교도통신|\bRti\b|인민망|신화통신|Xinhua|Global Times/i;

/** 훈련 기사지만 지도에 올릴 사건이 아닌 것 — 민간 대응 훈련·행사·사고 처리 */
const CIVIL_DRILL =
  /소방|경찰|방재|화재|감염병|전염병|금융|은행|전력|터널|지진|태풍|폭설|폭우|민방위|구급|인신매매|마약|밀수|보이스피싱|사이버|랜섬|선거|입시|취업|행군|군사학과|학원|체험|견학|캠프|박람회|전시회|fire\s*(?:safety|chief|department)|police|traffic|holiday/i;
/** 해설·논평·인터뷰 — 사건 보도가 아니다. `how`·`what … reveals/shows/signal`·`takeaways`·한국어 분석 표지를 포함한다. */
const ANALYSIS =
  /분석|전망|논평|사설|칼럼|인터뷰|기고|해설|우려|비판|반발|논란|비난|질문|왜\s|이유는|어떻게|무엇을|비결|역량|시사점|특집|기획기사|오피니언|\banalysis\b|\bopinion\b|\bexplainer\b|\bexplained\b|\bwhat to know\b|\bwhy\b|\bhow\b|\bwhat\b[^?]{0,100}?\b(?:reveals?|shows?|signals?|means?|spells?|tells)\b|\bcould mean\b|\btakeaways?\b|\bimplications?\b/i;
/** 판매·도입·계약·예산 — 훈련이 아니다 (장비·시스템 낱말은 isExerciseAnalysisOrGearTitle이 훈련 동사 동반 여부까지 본다) */
const PROCUREMENT =
  /수출|도입|구매|계약|양산|납품|판매|예산|조달|현대화\s*사업|개발\s*완료|\bsale\b|\bdeal\b|\bcontract\b|\bprocure|\bbudget\b/i;
/** 계획·검토 단계 — 공식 발표가 아니면 지도에 올리지 않는다 */
const PLAN_ONLY =
  /전환할|계획|검토|논의|추진|방침|예고|할 것|하겠|겠다|\bplans?\b|\bplanning\b|\bweighs\b|\bconsider|\bto oust\b/i;

const DRILL_WORD = /훈련|연습|실사격|war\s*game|live[- ]?fire|exercise|drill/i;
const MILITARY_WORD =
  /해군|공군|육군|해병|국방부|합참|합동참모|군사|장병|전투기|폭격기|구축함|호위함|상륙함|항모|항공모함|잠수함|군함|군용기|무인기|드론|미사일|미군|주한미군|주일미군|자위대|인민해방군|PLA|NATO|나토|연합훈련|합동훈련|해경|함대|기갑|포병|전차|장갑차|상륙|사단|여단|대대|기동훈련|\bnavy\b|\barmy\b|\bair force\b|\bmarines?\b|\bmilitary\b|\btroops\b|\bwarship|\bfighter\b|\bbomber\b|\bdrone|\bmissile|\bsoldiers?\b|\bfleet\b|\bcarrier\b|\btanks?\b|\barmo(?:u)?red\b|\bartillery\b|\binfantry\b|\bamphibious\b|brigade|division|battalion|mechani[sz]ed|\bhowitzer|\bmortar|\bmlrs\b|\bhimars\b|ground\s+(?:forces?|troops?)|\blive[- ]fire\b/i;
/** 이미 끝난 훈련을 가리키는 과거형 — 계획 기사와 갈라내는 데만 쓴다 */
const PAST_EVENT =
  /실시했|실시한|개최했|개최한|진행했|돌입했|종료했|벌였|벌인|conducted|\bheld\b|took place|kicked off/i;

/** "제목 - 언론사" 꼬리표와 머리말 표시를 걷어낸다. */
export function cleanExerciseHeadline(title: string): string {
  const withoutPrefix = title.replace(/^\s*(\[[^\]]{1,12}\]\s*)+/, "").replace(/\s+/g, " ").trim();
  // Google News는 끝에 " - 언론사"를 붙인다. 제목 안쪽 대시를 잘라 먹지 않도록 앞부분이 남을 때만 자른다.
  const spaced = withoutPrefix.search(/\s+-\s+/);
  const tight = withoutPrefix.search(/\s+-[^\s]/);
  const cut = spaced >= 8 ? spaced : tight >= 8 ? tight : -1;
  return (cut > 0 ? withoutPrefix.slice(0, cut) : withoutPrefix).replace(/\s+/g, " ").trim();
}

export function isMapWorthyExerciseHeadline(title: string): boolean {
  const text = title.trim();
  if (text.length < 8) return false;
  const named = hasExerciseName(text);
  if (!DRILL_WORD.test(text) && !named) return false;
  if (!MILITARY_WORD.test(text) && !named) return false;
  if (CIVIL_DRILL.test(text)) return false;
  if (ANALYSIS.test(text)) return false;
  if (PROCUREMENT.test(text)) return false;
  if (isExerciseAnalysisOrGearTitle(text)) return false;
  if (!hasExerciseEventCue(text)) return false;
  if (text.endsWith("?")) return false;
  return true;
}

function isPlanOnly(title: string): boolean {
  return PLAN_ONLY.test(title) && !PAST_EVENT.test(title);
}

function titleTokens(title: string): Set<string> {
  return new Set(
    cleanExerciseHeadline(title)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((token) => token.length >= 2)
      .filter(
        (token) =>
          !/^(훈련|연습|실시|발표|관련|대한|위한|오늘|내일|공동|합동|연합|군사|starting|joint|military|exercise|drill|forces)$/.test(
            token,
          ),
      ),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared += 1;
  return shared / (a.size + b.size - shared);
}

function fnv1a(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

function isOfficialCandidate(candidate: ExerciseArticleCandidate): boolean {
  if (candidate.official === true) return true;
  return Boolean(candidate.publisher && OFFICIAL_PUBLISHER.test(candidate.publisher));
}

function isTrustedCandidate(candidate: ExerciseArticleCandidate): boolean {
  return Boolean(candidate.publisher && TRUSTED_PUBLISHER.test(candidate.publisher));
}

function dateOnly(value: string): string | null {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString().slice(0, 10);
}

type Cluster = {
  tokens: Set<string>;
  items: ExerciseArticleCandidate[];
  publishers: Set<string>;
};

/**
 * 후보 기사를 같은 사건끼리 묶는다. 같은 소식을 여러 매체가 받아쓴 경우가
 * "복수 출처" 판정 근거가 된다.
 */
function clusterCandidates(candidates: ExerciseArticleCandidate[]): Cluster[] {
  const clusters: Cluster[] = [];
  for (const candidate of candidates) {
    const tokens = titleTokens(candidate.title);
    if (tokens.size === 0) continue;
    let target = clusters.find((cluster) => jaccard(cluster.tokens, tokens) >= 0.5);
    if (!target) {
      target = { tokens, items: [], publishers: new Set() };
      clusters.push(target);
    }
    target.items.push(candidate);
    if (candidate.publisher) target.publishers.add(candidate.publisher);
  }
  return clusters;
}

export type DerivedExerciseOptions = {
  /** 발표·보도 시각 기준 — 테스트에서 고정한다 */
  now?: Date;
  /** 지도에 올릴 최대 건수 */
  max?: number;
  /** 이미 지도에 있는 사건(수동 검증)과 겹치면 빼기 위한 목록 */
  existing?: readonly Pick<MilitaryExercise, "title" | "lat" | "lng">[];
};

function overlapsExisting(
  lat: number,
  lng: number,
  title: string,
  existing: DerivedExerciseOptions["existing"],
): boolean {
  if (!existing?.length) return false;
  const tokens = titleTokens(title);
  return existing.some((ex) => {
    if (ex.lat == null || ex.lng == null) return false;
    if (Math.abs(ex.lat - lat) > 3 || Math.abs(ex.lng - lng) > 3) return false;
    return jaccard(titleTokens(ex.title), tokens) >= 0.3;
  });
}

/**
 * 검증을 통과한 후보만 MilitaryExercise로 만든다.
 * 지명이 없으면 지도에 올리지 않는다 — 좌표 없는 훈련은 지도 레이어의 뜻이 없다.
 */
export function deriveWatchedExercises(
  candidates: ExerciseArticleCandidate[],
  opts: DerivedExerciseOptions = {},
): MilitaryExercise[] {
  const now = opts.now ?? new Date();
  const max = opts.max ?? 12;
  const ingestedAt = now.toISOString();

  const out: MilitaryExercise[] = [];
  for (const cluster of clusterCandidates(candidates)) {
    if (cluster.items.length === 0) continue;
    const official = cluster.items.some(isOfficialCandidate);
    const trusted = cluster.items.some(isTrustedCandidate);
    const multiSource = cluster.publishers.size >= 2;
    if (!official && !trusted && !multiSource) continue;

    // 공식 발표 > 신뢰 매체 > 나머지. 대표는 그중 가장 이른 보도.
    const ordered = [...cluster.items].sort((a, b) => {
      const rank = (item: ExerciseArticleCandidate) =>
        isOfficialCandidate(item) ? 0 : isTrustedCandidate(item) ? 1 : 2;
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return Date.parse(a.pubDate) - Date.parse(b.pubDate);
    });
    const primary = ordered[0];
    const title = cleanExerciseHeadline(primary.title);
    if (!isMapWorthyExerciseHeadline(title)) continue;

    // 계획·검토만 있는 기사는 공식 발표일 때만 받고, 시작일은 비워 둔다.
    const planOnly = isPlanOnly(title) || isPlanOnly(primary.summary ?? "");
    if (planOnly && !official) continue;

    const blob = `${title} ${primary.summary ?? ""}`;
    const place = findExercisePlace(blob);
    if (!place) continue;
    // 국가 단위 지명은 나라 정중앙(예: 중국 32.0, 110.0)일 뿐 훈련 장소가 아니다 —
    // 마커 좌표로는 쓰지 않는다. 다만 38차 점검: 중·러 합동훈련 같은 실제 소식까지 버려 훈련 0건이 됐다.
    // 좌표 없이 「위치 미상」으로 목록에만 남긴다(지도 마커는 좌표가 있어야 그려진다).
    const countryOnly = place.precision === "country";
    if (
      countryOnly
        ? (opts.existing ?? []).some((ex) => jaccard(titleTokens(ex.title), titleTokens(title)) >= 0.3)
        : overlapsExisting(place.lat, place.lng, title, opts.existing)
    )
      continue;
    const lat = countryOnly ? null : place.lat;
    const lng = countryOnly ? null : place.lng;

    const announcedAt = Number.isFinite(Date.parse(primary.pubDate))
      ? new Date(Date.parse(primary.pubDate)).toISOString()
      : ingestedAt;
    const actors = inferActorsFromText(blob);
    const domain = inferExerciseDomain(blob, place.domain ?? null);
    const sources = ordered.slice(0, 4).map((item) => ({
      name: item.publisher?.trim() || "뉴스 보도",
      url: item.link,
      official: isOfficialCandidate(item),
    }));

    out.push({
      id: `news-ex-${fnv1a(primary.link)}`,
      title,
      summary: primary.summary?.trim() || null,
      performer: null,
      exerciseKind: official ? "official_statement" : "news_reported",
      locationLabel: countryOnly ? `${place.labelKo} (정확한 위치 미상)` : place.labelKo,
      domain,
      actors,
      coalition: inferCoalition(actors),
      theater: theaterFromExerciseCoords(place.lat, place.lng),
      lat,
      lng,
      geojson: null,
      startsAt: planOnly ? null : dateOnly(primary.pubDate),
      endsAt: null,
      announcedAt,
      confidence: "announced_osint",
      sources,
      rfGapNote: null,
      active: true,
      ingestedAt,
    });
  }

  return dedupeWatchedExercises(out).slice(0, max);
}

/**
 * 같은 해역에서 하루엇갈린 같은 훈련이 여러 기사로 갈라져 들어온다.
 * 좌표(지명)와 발표일이 하루 이내면 한 건으로 합친다. 출처가 많은 쪽을 남긴다.
 */
export function dedupeWatchedExercises(exercises: MilitaryExercise[]): MilitaryExercise[] {
  const kept: MilitaryExercise[] = [];
  for (const ex of [...exercises].sort((a, b) => (b.sources.length ?? 0) - (a.sources.length ?? 0))) {
    const time = Date.parse(ex.announcedAt ?? "");
    const duplicate = kept.some((other) => {
      if (other.lat == null || other.lng == null || ex.lat == null || ex.lng == null) return false;
      if (Math.abs(other.lat - ex.lat) > 0.01 || Math.abs(other.lng - ex.lng) > 0.01) return false;
      const otherTime = Date.parse(other.announcedAt ?? "");
      if (!Number.isFinite(time) || !Number.isFinite(otherTime)) return false;
      return Math.abs(otherTime - time) <= 36 * 3600_000;
    });
    if (!duplicate) kept.push(ex);
  }
  return kept.sort((a, b) => Date.parse(b.announcedAt ?? "") - Date.parse(a.announcedAt ?? ""));
}
