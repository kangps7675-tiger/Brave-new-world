/**
 * 「공식 성명 어조 급변(Tone Shift)」 — 같은 기관이 예전에 쓰던 말과 지금 쓴 말의 어조 차이를
 * 결정적 사전(lexicon)만으로 재는 순수 모듈.
 *
 * LLM·유료 API 호출 0건. 입력은 호출측이 넘긴 공식 성명 원문(영/한), 기관, 발행 시각뿐이고
 * 이 모듈은 네트워크·저장소·React 를 쓰지 않는다.
 *
 * 재는 방식
 *  - 강경(escalation)·완화(deescalation) 어휘 사전에서 문구를 찾는다. 영어는 단어 경계로,
 *    한국어는 낱말 안에서 찾는다. 더 긴 문구가 덮는 자리의 짧은 문구는 겹침으로 보고 버린다
 *    (「강력히 규탄」 하나를 「강력히 규탄」+「규탄」으로 두 번 세지 않는다).
 *  - 같은 문구가 반복돼도 기본 3회까지만 센다(반복으로 점수를 부풀리지 않는다).
 *  - 어조 점수 = (강경 가중합 − 완화 가중합) / (강경 + 완화 + 1) × 100, −100(완화 일색)~+100(강경 일색).
 *    어휘가 하나도 없으면 0점이다.
 *  - 과거 같은 기관 성명(기본 최근 90일, 최소 3건)의 어조 점수 평균과 지금 성명의 차이(deltaScore)를
 *    낸다. 차이가 기준(기본 ±35점) 이상이면 `escalation_shift`·`deescalation_shift`, 아니면 `steady`,
 *    과거 표본이 모자라면 비교하지 않고 `insufficient_history`로 둔다.
 *  - evidence quotes 는 입력 원문에서 실제로 매칭된 문구와 그 주변 글을 잘라 온 것이다. 지어내지 않는다.
 *
 * 한계
 *  - 사전 기반이라 부정문을 해석하지 않는다. 「대화를 거부한다」는 「대화」가 잡혀 완화 쪽으로
 *    점수가 간다. 문맥·반어·인용(다른 나라 발언을 옮긴 문장)도 구분하지 못한다.
 *  - 사전 문구와 가중치, 급변 기준(±35점)·최소 표본(3건)·창(90일)은 시작값이지 적중률로 맞춘 값이 아니다.
 *  - 어조 점수는 문장 길이가 아니라 어휘의 방향 비율이다. 강경 어휘와 완화 어휘가 똑같이 많은 성명은
 *    0점 근처가 된다.
 *  - 완화 어휘가 사라진 것만으로도 delta 가 오른다. 강경 어휘가 새로 나오지 않았는데도
 *    `escalation_shift`가 될 수 있다(evidence quotes 가 빈 배열이면 그 경우다).
 */

export type ToneDirection = "escalation" | "deescalation";

export type ToneLexiconEntry = {
  /** 사전에 적은 문구(영어는 소문자). 매칭은 대소문자를 가리지 않는다 */
  phrase: string;
  lang: "en" | "ko";
  direction: ToneDirection;
  weight: number;
  /** 문구 뜻(한국어) */
  ko: string;
};

/** 강경·완화 어휘 사전. 문구·가중치는 시작값이다(위 한계 참고). */
export const TONE_SHIFT_LEXICON: readonly ToneLexiconEntry[] = [
  // 영어 — 강경
  { phrase: "decisive action", lang: "en", direction: "escalation", weight: 2, ko: "결정적 조치" },
  { phrase: "all options", lang: "en", direction: "escalation", weight: 1.5, ko: "모든 선택지" },
  { phrase: "proportional response", lang: "en", direction: "escalation", weight: 2, ko: "비례 대응" },
  { phrase: "grave consequences", lang: "en", direction: "escalation", weight: 2, ko: "심각한 결과" },
  { phrase: "severe consequences", lang: "en", direction: "escalation", weight: 2, ko: "중대한 결과" },
  { phrase: "unacceptable", lang: "en", direction: "escalation", weight: 1, ko: "용납할 수 없음" },
  { phrase: "imminent", lang: "en", direction: "escalation", weight: 1, ko: "임박" },
  { phrase: "will not hesitate", lang: "en", direction: "escalation", weight: 1.5, ko: "주저하지 않겠다" },
  { phrase: "military options", lang: "en", direction: "escalation", weight: 1.5, ko: "군사적 선택지" },
  { phrase: "maximum pressure", lang: "en", direction: "escalation", weight: 1, ko: "최대 압박" },
  { phrase: "strongly condemn", lang: "en", direction: "escalation", weight: 1.5, ko: "강력히 규탄" },
  { phrase: "condemn", lang: "en", direction: "escalation", weight: 1, ko: "규탄" },
  { phrase: "retaliation", lang: "en", direction: "escalation", weight: 1.5, ko: "보복" },
  { phrase: "retaliate", lang: "en", direction: "escalation", weight: 1.5, ko: "보복" },
  { phrase: "act of war", lang: "en", direction: "escalation", weight: 1.5, ko: "전쟁 행위" },
  { phrase: "final warning", lang: "en", direction: "escalation", weight: 1.5, ko: "최종 경고" },
  { phrase: "red line", lang: "en", direction: "escalation", weight: 1, ko: "레드라인" },
  { phrase: "overwhelming", lang: "en", direction: "escalation", weight: 1, ko: "압도적" },
  { phrase: "preemptive strike", lang: "en", direction: "escalation", weight: 1.5, ko: "선제 타격" },
  // 영어 — 완화
  { phrase: "restraint", lang: "en", direction: "deescalation", weight: 1.5, ko: "자제" },
  { phrase: "dialogue", lang: "en", direction: "deescalation", weight: 1, ko: "대화" },
  { phrase: "de-escalation", lang: "en", direction: "deescalation", weight: 2, ko: "긴장 완화" },
  { phrase: "de-escalate", lang: "en", direction: "deescalation", weight: 2, ko: "긴장 완화" },
  { phrase: "deescalation", lang: "en", direction: "deescalation", weight: 2, ko: "긴장 완화" },
  { phrase: "deescalate", lang: "en", direction: "deescalation", weight: 2, ko: "긴장 완화" },
  { phrase: "ceasefire", lang: "en", direction: "deescalation", weight: 1.5, ko: "휴전" },
  { phrase: "cease-fire", lang: "en", direction: "deescalation", weight: 1.5, ko: "휴전" },
  { phrase: "truce", lang: "en", direction: "deescalation", weight: 1.25, ko: "정전" },
  { phrase: "diplomatic solution", lang: "en", direction: "deescalation", weight: 1.5, ko: "외교적 해결" },
  { phrase: "diplomatic path", lang: "en", direction: "deescalation", weight: 1.5, ko: "외교 경로" },
  { phrase: "diplomacy", lang: "en", direction: "deescalation", weight: 1, ko: "외교" },
  { phrase: "negotiations", lang: "en", direction: "deescalation", weight: 1, ko: "협상" },
  { phrase: "negotiation", lang: "en", direction: "deescalation", weight: 1, ko: "협상" },
  { phrase: "negotiating table", lang: "en", direction: "deescalation", weight: 1.5, ko: "협상 테이블" },
  { phrase: "peaceful resolution", lang: "en", direction: "deescalation", weight: 1.5, ko: "평화적 해결" },
  { phrase: "peaceful", lang: "en", direction: "deescalation", weight: 0.5, ko: "평화적" },
  { phrase: "off-ramp", lang: "en", direction: "deescalation", weight: 1.5, ko: "출구" },
  { phrase: "good faith", lang: "en", direction: "deescalation", weight: 1, ko: "성실 협상" },
  { phrase: "humanitarian pause", lang: "en", direction: "deescalation", weight: 1, ko: "인도적 일시 휴전" },
  { phrase: "calls for calm", lang: "en", direction: "deescalation", weight: 1, ko: "자제 촉구" },
  // 한국어 — 강경
  { phrase: "단호한 대응", lang: "ko", direction: "escalation", weight: 2, ko: "단호한 대응" },
  { phrase: "단호히", lang: "ko", direction: "escalation", weight: 1, ko: "단호히" },
  { phrase: "강력한 대응", lang: "ko", direction: "escalation", weight: 2, ko: "강력한 대응" },
  { phrase: "모든 선택지", lang: "ko", direction: "escalation", weight: 1.5, ko: "모든 선택지" },
  { phrase: "군사적 선택지", lang: "ko", direction: "escalation", weight: 1.5, ko: "군사적 선택지" },
  { phrase: "심각한 결과", lang: "ko", direction: "escalation", weight: 2, ko: "심각한 결과" },
  { phrase: "중대한 결과", lang: "ko", direction: "escalation", weight: 2, ko: "중대한 결과" },
  { phrase: "즉각 철수", lang: "ko", direction: "escalation", weight: 2, ko: "즉각 철수" },
  { phrase: "즉각 중단", lang: "ko", direction: "escalation", weight: 1.5, ko: "즉각 중단" },
  { phrase: "용납할 수 없", lang: "ko", direction: "escalation", weight: 1.5, ko: "용납할 수 없음" },
  { phrase: "용납하지 않", lang: "ko", direction: "escalation", weight: 1.5, ko: "용납하지 않음" },
  { phrase: "임박", lang: "ko", direction: "escalation", weight: 1, ko: "임박" },
  { phrase: "강력히 규탄", lang: "ko", direction: "escalation", weight: 1.5, ko: "강력히 규탄" },
  { phrase: "규탄", lang: "ko", direction: "escalation", weight: 1, ko: "규탄" },
  { phrase: "책임을 묻", lang: "ko", direction: "escalation", weight: 1, ko: "책임을 묻다" },
  { phrase: "보복", lang: "ko", direction: "escalation", weight: 1.5, ko: "보복" },
  { phrase: "결정적 조치", lang: "ko", direction: "escalation", weight: 2, ko: "결정적 조치" },
  { phrase: "최대 압박", lang: "ko", direction: "escalation", weight: 1, ko: "최대 압박" },
  { phrase: "선제 타격", lang: "ko", direction: "escalation", weight: 1.5, ko: "선제 타격" },
  { phrase: "전면전", lang: "ko", direction: "escalation", weight: 1.5, ko: "전면전" },
  { phrase: "레드라인", lang: "ko", direction: "escalation", weight: 1, ko: "레드라인" },
  // 한국어 — 완화
  { phrase: "대화", lang: "ko", direction: "deescalation", weight: 1, ko: "대화" },
  { phrase: "자제", lang: "ko", direction: "deescalation", weight: 1.5, ko: "자제" },
  { phrase: "휴전", lang: "ko", direction: "deescalation", weight: 1.5, ko: "휴전" },
  { phrase: "외교적 해결", lang: "ko", direction: "deescalation", weight: 1.5, ko: "외교적 해결" },
  { phrase: "외교적 노력", lang: "ko", direction: "deescalation", weight: 1, ko: "외교적 노력" },
  { phrase: "평화적 해결", lang: "ko", direction: "deescalation", weight: 1.5, ko: "평화적 해결" },
  { phrase: "평화", lang: "ko", direction: "deescalation", weight: 0.5, ko: "평화" },
  { phrase: "협상", lang: "ko", direction: "deescalation", weight: 1, ko: "협상" },
  { phrase: "긴장 완화", lang: "ko", direction: "deescalation", weight: 1.5, ko: "긴장 완화" },
  { phrase: "대화 재개", lang: "ko", direction: "deescalation", weight: 1.5, ko: "대화 재개" },
  { phrase: "신중한 접근", lang: "ko", direction: "deescalation", weight: 1, ko: "신중한 접근" },
];

/** 어조 점수 계산 기준값. 모두 시작값이다. */
export const TONE_SHIFT_DEFAULTS = {
  /** 같은 기관 과거 성명을 볼 기간(발행 시각 기준 며칠 전까지) */
  historyWindowDays: 90,
  /** 비교에 필요한 최소 과거 성명 수 */
  minHistory: 3,
  /** 급변으로 보는 어조 점수 차이(0~100 눈금) */
  deltaThreshold: 35,
  /** 비교에 쓰는 최대 과거 성명 수(최신 것부터) */
  maxHistory: 30,
  /** 문구 하나의 반복을 세는 최대 횟수 */
  maxOccurrencesPerPhrase: 3,
} as const;

export type ResolvedToneShiftOptions = {
  historyWindowDays: number;
  minHistory: number;
  deltaThreshold: number;
  maxHistory: number;
  maxOccurrencesPerPhrase: number;
};

export type ToneShiftOptions = Partial<ResolvedToneShiftOptions>;

/** 사전에서 매칭된 문구 하나. quote 는 입력 원문에서 잘라 온 실제 글이다. */
export type TonePhraseHit = {
  phrase: string;
  ko: string;
  direction: ToneDirection;
  weight: number;
  /** 겹침 정리 뒤 남은 매칭 횟수. 점수에는 maxOccurrencesPerPhrase 까지만 반영한다 */
  occurrences: number;
  /** 점수에 반영된 가중(weight × min(occurrences, maxOccurrencesPerPhrase)) */
  weighted: number;
  /** 입력 원문에서 그대로 잘라 온 첫 매칭 문자열(대소문자·조사 그대로) */
  matchedText: string;
  /** 매칭 앞뒤 글을 붙인 인용(최대 양옆 48자, 잘린 쪽은 …) */
  quote: string;
  /** 원문에서 첫 매칭의 시작 위치(0부터) */
  index: number;
};

export type ToneScoreResult = {
  /** −100(완화 일색)~+100(강경 일색), 어휘가 없으면 0 */
  toneScore: number;
  escalationWeighted: number;
  deescalationWeighted: number;
  escalationHits: TonePhraseHit[];
  deescalationHits: TonePhraseHit[];
};

export type ToneDocument = {
  id?: string;
  /** 기관·출처 이름. 앞뒤 공백과 대소문자를 가리지 않고 같은 기관으로 묶는다 */
  agency: string;
  /** 발행 시각(ISO 8601) */
  publishedAt: string;
  /** 성명 원문(제목+본문, 영/한) */
  text: string;
};

export type ToneShiftKind = "escalation_shift" | "deescalation_shift" | "steady" | "insufficient_history";

export type ToneShiftBaseline = {
  meanToneScore: number | null;
  sampleCount: number;
  windowDays: number;
  /** 비교에 쓴 과거 성명의 가장 이른/가장 늦은 발행 시각(ISO). 없으면 null */
  from: string | null;
  to: string | null;
  ignoredOtherAgency: number;
  ignoredOutOfWindow: number;
  ignoredInvalidDate: number;
  ignoredDuplicateId: number;
  ignoredOverMaxHistory: number;
};

export type ToneShiftSignal = {
  agency: string;
  document: {
    id: string | null;
    publishedAt: string;
    /** 발행 시각이 해석 가능한지 */
    publishedAtValid: boolean;
  } & ToneScoreResult;
  baseline: ToneShiftBaseline;
  /** 현재 성명 어조 점수 − 과거 평균. 계산할 수 없으면 null */
  deltaScore: number | null;
  shift: ToneShiftKind;
  /** 지금 성명에서 급변 방향 쪽으로 매칭된 실제 문구 인용(원문 그대로). 없을 수 있다 */
  evidenceQuotes: string[];
  thresholds: {
    deltaThreshold: number;
    minHistory: number;
  };
  /** 사실만 적은 한국어 한 줄 설명 */
  note: string;
};

const QUOTE_CONTEXT_CHARS = 48;
const TONE_SCORE_DAMPING = 1;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** 영어 문구는 단어 경계 + 흔한 어미(s·es·ed·d·ing)까지 허용한다. 한국어는 낱말 안에서 찾는다. */
function buildPhraseRegex(entry: ToneLexiconEntry): RegExp {
  const body = entry.phrase
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map(escapeRegExp)
    .join("\\s+");
  if (entry.lang === "en") {
    return new RegExp(`\\b${body}(?:s|es|ed|d|ing)?\\b`, "gi");
  }
  return new RegExp(body, "g");
}

type RawMatch = {
  entry: ToneLexiconEntry;
  index: number;
  end: number;
  matchedText: string;
};

function normalizeQuoteSlice(slice: string): string {
  return slice.replace(/\s+/g, " ").trim();
}

function quoteAround(text: string, index: number, length: number): string {
  const start = Math.max(0, index - QUOTE_CONTEXT_CHARS);
  const end = Math.min(text.length, index + length + QUOTE_CONTEXT_CHARS);
  let quote = normalizeQuoteSlice(text.slice(start, end));
  if (start > 0) quote = `…${quote}`;
  if (end < text.length) quote = `${quote}…`;
  return quote;
}

function collectMatches(text: string, entries: readonly ToneLexiconEntry[]): RawMatch[] {
  const all: RawMatch[] = [];
  for (const entry of entries) {
    const re = buildPhraseRegex(entry);
    let m: RegExpExecArray | null;
    let guard = 0;
    while ((m = re.exec(text)) !== null) {
      const matchedText = m[0];
      if (matchedText.length === 0) {
        re.lastIndex += 1;
        continue;
      }
      all.push({ entry, index: m.index, end: m.index + matchedText.length, matchedText });
      guard += 1;
      // 비정상적으로 긴 글에서 무한정 쌓지 않는다. 겹침 정리 전 상한일 뿐이다.
      if (guard >= 200) break;
    }
  }
  // 같은 자리에서 시작하면 긴 문구를 먼저, 그다음 짧은 문구를 본다.
  all.sort((a, b) => a.index - b.index || b.end - b.index - (a.end - a.index));
  const kept: RawMatch[] = [];
  let lastEnd = -1;
  for (const match of all) {
    if (match.index < lastEnd) continue; // 더 긴 문구가 덮는 자리
    kept.push(match);
    lastEnd = match.end;
  }
  return kept;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function formatScore(value: number): string {
  const rounded = round1(value);
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  const text = safe.toFixed(1);
  return safe > 0 ? `+${text}` : text;
}

/** 성명 글 하나의 어조 점수와 매칭 문구를 낸다. */
export function scoreToneText(
  text: string,
  options: { maxOccurrencesPerPhrase?: number } = {},
): ToneScoreResult {
  const maxPerPhrase = Math.max(
    1,
    Math.floor(options.maxOccurrencesPerPhrase ?? TONE_SHIFT_DEFAULTS.maxOccurrencesPerPhrase),
  );
  const source = typeof text === "string" ? text : "";
  if (source.trim() === "") {
    return {
      toneScore: 0,
      escalationWeighted: 0,
      deescalationWeighted: 0,
      escalationHits: [],
      deescalationHits: [],
    };
  }

  const matches = collectMatches(source, TONE_SHIFT_LEXICON);
  const byEntry = new Map<ToneLexiconEntry, RawMatch[]>();
  for (const match of matches) {
    const list = byEntry.get(match.entry) ?? [];
    list.push(match);
    byEntry.set(match.entry, list);
  }

  const escalationHits: TonePhraseHit[] = [];
  const deescalationHits: TonePhraseHit[] = [];
  let escalationWeighted = 0;
  let deescalationWeighted = 0;

  for (const [entry, list] of byEntry) {
    const occurrences = list.length;
    const counted = Math.min(occurrences, maxPerPhrase);
    const weighted = round1(counted * entry.weight);
    const first = list[0]!;
    const hit: TonePhraseHit = {
      phrase: entry.phrase,
      ko: entry.ko,
      direction: entry.direction,
      weight: entry.weight,
      occurrences,
      weighted,
      matchedText: first.matchedText,
      quote: quoteAround(source, first.index, first.matchedText.length),
      index: first.index,
    };
    if (entry.direction === "escalation") {
      escalationHits.push(hit);
      escalationWeighted += weighted;
    } else {
      deescalationHits.push(hit);
      deescalationWeighted += weighted;
    }
  }

  escalationHits.sort((a, b) => a.index - b.index);
  deescalationHits.sort((a, b) => a.index - b.index);

  const esc = round1(escalationWeighted);
  const deesc = round1(deescalationWeighted);
  const net = esc - deesc;
  const toneScore = clamp(round1((100 * net) / (esc + deesc + TONE_SCORE_DAMPING)), -100, 100);

  return {
    toneScore,
    escalationWeighted: esc,
    deescalationWeighted: deesc,
    escalationHits,
    deescalationHits,
  };
}

export function normalizeAgency(agency: string | null | undefined): string {
  return (agency ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

export function resolveToneShiftOptions(options: ToneShiftOptions = {}): ResolvedToneShiftOptions {
  const windowDays = Number(options.historyWindowDays);
  const minHistory = Number(options.minHistory);
  const deltaThreshold = Number(options.deltaThreshold);
  const maxHistory = Number(options.maxHistory);
  const maxOccurrences = Number(options.maxOccurrencesPerPhrase);
  return {
    historyWindowDays:
      Number.isFinite(windowDays) && windowDays > 0
        ? windowDays
        : TONE_SHIFT_DEFAULTS.historyWindowDays,
    minHistory:
      Number.isFinite(minHistory) && minHistory >= 1
        ? Math.floor(minHistory)
        : TONE_SHIFT_DEFAULTS.minHistory,
    deltaThreshold:
      Number.isFinite(deltaThreshold) && deltaThreshold >= 0
        ? deltaThreshold
        : TONE_SHIFT_DEFAULTS.deltaThreshold,
    maxHistory:
      Number.isFinite(maxHistory) && maxHistory >= 1
        ? Math.floor(maxHistory)
        : TONE_SHIFT_DEFAULTS.maxHistory,
    maxOccurrencesPerPhrase:
      Number.isFinite(maxOccurrences) && maxOccurrences >= 1
        ? Math.floor(maxOccurrences)
        : TONE_SHIFT_DEFAULTS.maxOccurrencesPerPhrase,
  };
}

function buildToneNote(
  shift: ToneShiftKind,
  toneScore: number,
  baselineMean: number | null,
  sampleCount: number,
  delta: number | null,
  thresholds: { deltaThreshold: number; minHistory: number },
  windowDays: number,
): string {
  if (shift === "insufficient_history") {
    return `같은 기관의 최근 ${windowDays}일 과거 성명이 ${sampleCount}건이라 비교 최소 ${thresholds.minHistory}건에 미치지 못했다. 이번 성명의 어조 점수는 ${formatScore(toneScore)}점이다.`;
  }
  if (baselineMean == null || delta == null) {
    return `이번 성명의 어조 점수는 ${formatScore(toneScore)}점이다. 과거 평균을 내지 못해 급변 여부를 판정하지 않았다.`;
  }
  if (shift === "escalation_shift") {
    return `어조 점수 ${formatScore(toneScore)}점이 같은 기관 과거 ${sampleCount}건 평균 ${formatScore(baselineMean)}점보다 ${formatScore(delta)}점 높다. 기준 +${thresholds.deltaThreshold}점 이상이라 강경 전환으로 표시한다.`;
  }
  if (shift === "deescalation_shift") {
    return `어조 점수 ${formatScore(toneScore)}점이 같은 기관 과거 ${sampleCount}건 평균 ${formatScore(baselineMean)}점보다 ${formatScore(delta)}점 낮다. 기준 −${thresholds.deltaThreshold}점 이하라 완화 전환으로 표시한다.`;
  }
  return `어조 점수 ${formatScore(toneScore)}점은 같은 기관 과거 ${sampleCount}건 평균 ${formatScore(baselineMean)}점과 ${formatScore(delta)}점 차이로 기준(±${thresholds.deltaThreshold}점) 안이다.`;
}

function buildSignal(
  current: ToneDocument,
  scored: ToneScoreResult,
  baseline: ToneShiftBaseline,
  deltaScore: number | null,
  shift: ToneShiftKind,
  thresholds: { deltaThreshold: number; minHistory: number },
  publishedAtValid: boolean,
): ToneShiftSignal {
  const sideHits =
    shift === "escalation_shift"
      ? scored.escalationHits
      : shift === "deescalation_shift"
        ? scored.deescalationHits
        : [];
  const evidenceQuotes = sideHits
    .slice()
    .sort((a, b) => b.weighted - a.weighted || a.index - b.index)
    .map((hit) => hit.quote);
  return {
    agency: current.agency,
    document: {
      id: current.id ?? null,
      publishedAt: current.publishedAt,
      publishedAtValid,
      ...scored,
    },
    baseline,
    deltaScore,
    shift,
    evidenceQuotes,
    thresholds,
    note: buildToneNote(
      shift,
      scored.toneScore,
      baseline.meanToneScore,
      baseline.sampleCount,
      deltaScore,
      thresholds,
      baseline.windowDays,
    ),
  };
}

/** 성명 하나를 같은 기관의 과거 성명과 맞대어 어조 급변 여부를 낸다. */
export function detectToneShift(
  current: ToneDocument,
  history: readonly ToneDocument[],
  options: ToneShiftOptions = {},
): ToneShiftSignal {
  const opts = resolveToneShiftOptions(options);
  const agencyKey = normalizeAgency(current.agency);
  const scored = scoreToneText(current.text, {
    maxOccurrencesPerPhrase: opts.maxOccurrencesPerPhrase,
  });
  const curMs = Date.parse(current.publishedAt);
  const publishedAtValid = Number.isFinite(curMs);
  const windowStartMs = publishedAtValid ? curMs - opts.historyWindowDays * 86_400_000 : NaN;

  const emptyBaseline = (): ToneShiftBaseline => ({
    meanToneScore: null,
    sampleCount: 0,
    windowDays: opts.historyWindowDays,
    from: null,
    to: null,
    ignoredOtherAgency: 0,
    ignoredOutOfWindow: 0,
    ignoredInvalidDate: 0,
    ignoredDuplicateId: 0,
    ignoredOverMaxHistory: 0,
  });

  if (!publishedAtValid || agencyKey === "") {
    const baseline = emptyBaseline();
    // 기관 이름이 비어 있으면 같은 기관으로 묶을 수 없다. 날짜가 틀려도 비교하지 않는다.
    if (!publishedAtValid) {
      for (const doc of history ?? []) {
        if (!Number.isFinite(Date.parse(doc.publishedAt))) baseline.ignoredInvalidDate += 1;
        else if (normalizeAgency(doc.agency) !== agencyKey) baseline.ignoredOtherAgency += 1;
        else baseline.ignoredOutOfWindow += 1;
      }
    } else {
      baseline.ignoredOtherAgency = (history ?? []).length;
    }
    return buildSignal(
      current,
      scored,
      baseline,
      null,
      "insufficient_history",
      { deltaThreshold: opts.deltaThreshold, minHistory: opts.minHistory },
      publishedAtValid,
    );
  }

  const usable: Array<{ ms: number; score: number }> = [];
  let ignoredOtherAgency = 0;
  let ignoredOutOfWindow = 0;
  let ignoredInvalidDate = 0;
  let ignoredDuplicateId = 0;

  for (const doc of history ?? []) {
    if (normalizeAgency(doc.agency) !== agencyKey) {
      ignoredOtherAgency += 1;
      continue;
    }
    if (current.id && doc.id && current.id === doc.id) {
      ignoredDuplicateId += 1;
      continue;
    }
    const ms = Date.parse(doc.publishedAt);
    if (!Number.isFinite(ms)) {
      ignoredInvalidDate += 1;
      continue;
    }
    if (ms >= curMs || ms < windowStartMs) {
      ignoredOutOfWindow += 1;
      continue;
    }
    const historyScore = scoreToneText(doc.text, {
      maxOccurrencesPerPhrase: opts.maxOccurrencesPerPhrase,
    });
    usable.push({ ms, score: historyScore.toneScore });
  }

  usable.sort((a, b) => b.ms - a.ms);
  const used = usable.slice(0, opts.maxHistory);
  const ignoredOverMaxHistory = usable.length - used.length;
  const sampleCount = used.length;
  const meanToneScore =
    sampleCount > 0
      ? round1(used.reduce((sum, item) => sum + item.score, 0) / sampleCount)
      : null;
  const deltaScore =
    meanToneScore == null ? null : round1(scored.toneScore - meanToneScore);

  let shift: ToneShiftKind;
  if (sampleCount < opts.minHistory || deltaScore == null || meanToneScore == null) {
    shift = "insufficient_history";
  } else if (deltaScore >= opts.deltaThreshold) {
    shift = "escalation_shift";
  } else if (deltaScore <= -opts.deltaThreshold) {
    shift = "deescalation_shift";
  } else {
    shift = "steady";
  }

  const baseline: ToneShiftBaseline = {
    meanToneScore,
    sampleCount,
    windowDays: opts.historyWindowDays,
    from: sampleCount > 0 ? new Date(used[sampleCount - 1]!.ms).toISOString() : null,
    to: sampleCount > 0 ? new Date(used[0]!.ms).toISOString() : null,
    ignoredOtherAgency,
    ignoredOutOfWindow,
    ignoredInvalidDate,
    ignoredDuplicateId,
    ignoredOverMaxHistory,
  };

  return buildSignal(
    current,
    scored,
    baseline,
    deltaScore,
    shift,
    { deltaThreshold: opts.deltaThreshold, minHistory: opts.minHistory },
    publishedAtValid,
  );
}

const SHIFT_ORDER: Record<ToneShiftKind, number> = {
  escalation_shift: 0,
  deescalation_shift: 0,
  steady: 1,
  insufficient_history: 2,
};

/**
 * 여러 기관 성명을 한꺼번에 넣으면 기관마다 가장 최근 성명 하나를 골라 과거 성명과 비교한다.
 * 급변 신호를 먼저, 그다음 |delta| 가 큰 순으로 놓는다.
 */
export function detectAgencyToneShifts(
  documents: readonly ToneDocument[],
  options: ToneShiftOptions = {},
): ToneShiftSignal[] {
  const byAgency = new Map<string, ToneDocument[]>();
  for (const doc of documents ?? []) {
    const key = normalizeAgency(doc.agency);
    if (key === "") continue;
    const list = byAgency.get(key) ?? [];
    list.push(doc);
    byAgency.set(key, list);
  }

  const signals: ToneShiftSignal[] = [];
  for (const docs of byAgency.values()) {
    let latestIdx = -1;
    let latestMs = -Infinity;
    docs.forEach((doc, idx) => {
      const ms = Date.parse(doc.publishedAt);
      if (Number.isFinite(ms) && ms >= latestMs) {
        latestMs = ms;
        latestIdx = idx;
      }
    });
    if (latestIdx < 0) {
      signals.push(detectToneShift(docs[0]!, [], options));
      continue;
    }
    const latest = docs[latestIdx]!;
    const history = docs.filter((_, idx) => idx !== latestIdx);
    signals.push(detectToneShift(latest, history, options));
  }

  signals.sort((a, b) => {
    const rank = SHIFT_ORDER[a.shift] - SHIFT_ORDER[b.shift];
    if (rank !== 0) return rank;
    const da = a.deltaScore == null ? -1 : Math.abs(a.deltaScore);
    const db = b.deltaScore == null ? -1 : Math.abs(b.deltaScore);
    if (db !== da) return db - da;
    return normalizeAgency(a.agency).localeCompare(normalizeAgency(b.agency));
  });

  return signals;
}
