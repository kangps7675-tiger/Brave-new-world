/**
 * 「국영통신사 동시 논조 변화」 감지기 — 국영·공식 창구(타스·신화·IRNA·조선중앙통신·RIA 등)가
 * 같은 시간 창(기본 24시간)에 함께 강경 또는 완화로 어조를 급변시켰는지 보는 순수 함수.
 *
 * 기존 `officialToneShift.ts`의 사전 채점·급변 판정(`detectToneShift`)을 그대로 재사용한다.
 * LLM 호출 0건, 유료 API 호출 0건.
 *
 * 판정
 *  - 서로 다른 2곳 이상의 국영 창구가 창 안에서 같은 방향(`escalation_shift` 또는
 *    `deescalation_shift`)으로 급변했을 때만 `synchronized_shift`다.
 *  - 1곳만 급변하면 `single_outlet`으로 따로 세어 오탐을 막는다.
 *  - 강경과 완화가 창구별로 갈리면 `mixed_shift` — 한 방향 동시 변화로 보지 않는다.
 *  - 창 안에서 급변한 창구가 없으면 `no_shift`, 창 안에 발행된 성명이 없으면 `insufficient_data`.
 *
 * 지키는 것
 *  - 매칭된 실제 문구(`evidenceQuotes`)와 기관명·발행 시각을 원문 그대로 돌려준다. 지어내지 않는다.
 *  - 어조 급변은 같은 창구의 과거 성명 평균과 비교해야만 판정한다(과거 표본이 모자라면
 *    `officialToneShift`가 `insufficient_history`로 남긴다 — 급변으로 세지 않는다).
 *  - 여러 창구가 같은 방향으로 어조를 바꿨다는 사실만 적으며 조율·공모를 뜻하지 않는다.
 *
 * React·네트워크·저장소 없음.
 */

import {
  detectToneShift,
  type ToneDirection,
  type ToneDocument,
  type TonePhraseHit,
  type ToneShiftKind,
  type ToneShiftOptions,
  type ToneShiftSignal,
} from "@/lib/officialToneShift";
import type { LabelLanguage } from "@/lib/layerPrefs";

/* ── 국영 창구 정의 테이블 (확장: 여기에 한 줄 추가) ─────────── */

export type StateMediaOutletId =
  | "tass"
  | "ria"
  | "xinhua"
  | "cgtn"
  | "kcna"
  | "irna"
  | "tasnim"
  | "sana";

export type StateMediaOutletDef = {
  id: StateMediaOutletId;
  /** 정규 기관 이름 — 매체 레지스트리(`MEDIA_REGISTRY`)의 국영 매체 이름과 맞춘다 */
  agency: string;
  /** 같은 창구로 묶을 이름·약칭·도메인 (대소문자·앞뒤 공백 무시) */
  aliases: readonly string[];
  labelKo: string;
  labelEn: string;
  countryKo: string;
  countryEn: string;
};

export const STATE_MEDIA_OUTLETS: readonly StateMediaOutletDef[] = [
  {
    id: "tass",
    agency: "TASS",
    aliases: ["TASS", "ITAR-TASS", "ITAR TASS", "TASS Russian News Agency", "타스", "타스 통신", "타스통신", "tass.com", "tass.ru"],
    labelKo: "타스 통신(국영)",
    labelEn: "TASS (Russian state news agency)",
    countryKo: "러시아",
    countryEn: "Russia",
  },
  {
    id: "ria",
    agency: "RIA Novosti",
    aliases: ["RIA Novosti", "RIA", "RIA-Novosti", "RIAN", "РИА Новости", "리아노보시티", "리아노보스티", "리아노보시티 통신", "ria.ru", "rian.ru"],
    labelKo: "리아노보시티(국영)",
    labelEn: "RIA Novosti (state-owned)",
    countryKo: "러시아",
    countryEn: "Russia",
  },
  {
    id: "xinhua",
    agency: "Xinhua",
    aliases: ["Xinhua", "Xinhua News Agency", "신화통신", "신화사", "新华社", "xinhuanet.com", "news.cn"],
    labelKo: "신화통신(국영)",
    labelEn: "Xinhua (state news agency)",
    countryKo: "중국",
    countryEn: "China",
  },
  {
    id: "cgtn",
    agency: "CGTN",
    aliases: ["CGTN", "China Global Television Network", "cgtn.com"],
    labelKo: "CGTN(중국 국영방송)",
    labelEn: "CGTN (Chinese state broadcaster)",
    countryKo: "중국",
    countryEn: "China",
  },
  {
    id: "kcna",
    agency: "KCNA",
    aliases: ["KCNA", "Korean Central News Agency", "조선중앙통신", "조선중앙통신사", "kcna.kp", "kcna.co.jp"],
    labelKo: "조선중앙통신(KCNA)",
    labelEn: "KCNA (Korean Central News Agency)",
    countryKo: "북한",
    countryEn: "North Korea",
  },
  {
    id: "irna",
    agency: "IRNA",
    aliases: ["IRNA", "Islamic Republic News Agency", "이란 국영 IRNA 통신", "이르나", "irna.ir"],
    labelKo: "이란 국영 IRNA 통신",
    labelEn: "IRNA (Iranian state news agency)",
    countryKo: "이란",
    countryEn: "Iran",
  },
  {
    id: "tasnim",
    agency: "Tasnim",
    aliases: ["Tasnim", "Tasnim News Agency", "타스님", "타스님 통신", "tasnimnews.com"],
    labelKo: "타스님 통신(IRGC 계열)",
    labelEn: "Tasnim News Agency (IRGC-affiliated)",
    countryKo: "이란",
    countryEn: "Iran",
  },
  {
    id: "sana",
    agency: "SANA",
    aliases: ["SANA", "SANA News Agency", "Syrian Arab News Agency", "sana.sy"],
    labelKo: "시리아 국영 SANA 통신",
    labelEn: "SANA (Syrian Arab News Agency)",
    countryKo: "시리아",
    countryEn: "Syria",
  },
];

const OUTLET_ORDER: ReadonlyMap<StateMediaOutletId, number> = new Map(
  STATE_MEDIA_OUTLETS.map((def, idx) => [def.id, idx]),
);

function foldName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

const OUTLET_LOOKUP: ReadonlyMap<string, StateMediaOutletDef> = (() => {
  const map = new Map<string, StateMediaOutletDef>();
  for (const def of STATE_MEDIA_OUTLETS) {
    for (const name of [def.agency, def.id, ...def.aliases]) {
      const key = foldName(name);
      if (key && !map.has(key)) map.set(key, def);
    }
  }
  return map;
})();

/** 기관 이름(또는 약칭·도메인)을 국영 창구 정의로 잇는다. 모르는 이름이면 null. */
export function matchStateMediaOutlet(agency: string | null | undefined): StateMediaOutletDef | null {
  if (typeof agency !== "string") return null;
  const key = foldName(agency);
  if (!key) return null;
  return OUTLET_LOOKUP.get(key) ?? null;
}

/* ── 기본값 ─────────────────────────────────────────────────── */

export const STATE_MEDIA_TONE_DEFAULTS = {
  /** 「동시」로 보는 시간 창(시간) */
  windowHours: 24,
  /** 동시 판정 근거로 싣는 인용 최대 수 */
  maxEvidenceQuotes: 12,
  /** 창구 하나에서 싣는 인용 최대 수 */
  maxQuotesPerOutlet: 2,
} as const;

/** 동시 변화로 인정하는 최소 서로 다른 창구 수 — 2곳 이상. 1곳 단독은 single_outlet. */
export const STATE_MEDIA_SYNC_MIN_OUTLETS = 2;

/* ── 입력 ──────────────────────────────────────────────────── */

/** `officialToneShift`의 ToneDocument(기관·발행 시각 ISO 8601·원문) 그대로 받는다. */
export type StateMediaToneDocument = ToneDocument;

export type StateMediaToneSyncOptions = {
  /** 「동시」로 보는 시간 창(시간) — 기본 24 */
  windowHours?: number;
  /**
   * 시간 창의 끝 시각(epoch ms). 주지 않으면 국영 창구 최신 성명 가운데 가장 늦은 발행 시각을
   * 창의 끝으로 본다(자료가 하나도 없을 때만 현재 시각).
   */
  nowMs?: number;
  /** `officialToneShift.detectToneShift` 채점 옵션(과거 창 90일·최소 표본 3건·급변 ±35점) */
  toneShift?: ToneShiftOptions;
};

/* ── 출력 ──────────────────────────────────────────────────── */

export type StateMediaToneSyncStatus =
  | "synchronized_shift"
  | "mixed_shift"
  | "single_outlet"
  | "no_shift"
  | "insufficient_data";

/** 창구 성명 하나에서 급변 방향 쪽으로 매칭된 실제 문구 */
export type StateMediaMatchedPhrase = {
  /** 사전에 적은 문구(영어는 소문자) */
  phrase: string;
  /** 문구 뜻(한국어) */
  ko: string;
  /** 원문에서 그대로 잘라 온 매칭 문자열(대소문자·조사 그대로) */
  matchedText: string;
  /** 매칭 앞뒤 글을 붙인 원문 인용 */
  quote: string;
  /** 점수에 반영된 가중(weight × 반복 상한) */
  weight: number;
};

/** 동시 변화 근거로 돌려주는 인용 — 기관명·발행 시각·문구를 그대로 싣는다 */
export type StateMediaEvidenceQuote = {
  outletId: StateMediaOutletId;
  agency: string;
  labelKo: string;
  labelEn: string;
  publishedAt: string;
  direction: ToneDirection;
  /** 원문에서 잘라 온 인용 */
  quote: string;
  matchedText: string;
  phraseKo: string;
};

export type StateMediaOutletAssessment = {
  outletId: StateMediaOutletId;
  agency: string;
  labelKo: string;
  labelEn: string;
  countryKo: string;
  countryEn: string;
  shift: ToneShiftKind;
  /** 급변일 때만 escalation | deescalation, 아니면 null */
  direction: ToneDirection | null;
  toneScore: number;
  deltaScore: number | null;
  baselineMeanScore: number | null;
  baselineSampleCount: number;
  publishedAt: string;
  publishedAtMs: number | null;
  /** 최신 성명이 시간 창 안에 있나 */
  inWindow: boolean;
  /** `officialToneShift`가 돌려준 원문 인용 그대로 */
  evidenceQuotes: string[];
  matchedPhrases: StateMediaMatchedPhrase[];
  note: string;
};

export type StateMediaToneSyncResult = {
  status: StateMediaToneSyncStatus;
  /** 동시 변화 방향 — `synchronized_shift`일 때만 채운다 */
  direction: ToneDirection | null;
  windowHours: number;
  windowEndMs: number;
  windowEndIso: string;
  windowStartMs: number;
  minOutlets: number;
  /** 창 안에서 급변한 창구 수(강경 + 완화) */
  shiftOutletsCount: number;
  escalationOutletsCount: number;
  deescalationOutletsCount: number;
  /** 동시 변화로 판정된 창구들 — `synchronized_shift`일 때만 채운다 */
  synchronizedOutlets: StateMediaOutletAssessment[];
  /** 자료가 있던 모든 국영 창구의 판정 (창 밖 포함) */
  outlets: StateMediaOutletAssessment[];
  /** 창 안에서 급변한 창구들의 매칭 문구 — 기관명·시각 그대로 */
  evidenceQuotes: StateMediaEvidenceQuote[];
  summary: { ko: string; en: string };
  note: { ko: string; en: string };
  ignored: {
    unknownAgency: number;
    invalidDate: number;
    outOfWindow: number;
  };
};

/* ── 라벨 도우미 ───────────────────────────────────────────── */

export function toneDirectionLabel(direction: ToneDirection, lang: LabelLanguage): string {
  const en = lang === "en";
  if (direction === "escalation") return en ? "Escalation" : "강경";
  return en ? "De-escalation" : "완화";
}

export function stateMediaToneSyncStatusLabel(
  status: StateMediaToneSyncStatus,
  lang: LabelLanguage,
): string {
  const en = lang === "en";
  switch (status) {
    case "synchronized_shift":
      return en ? "Synchronized tone shift" : "동시 논조 급변";
    case "mixed_shift":
      return en ? "Mixed directions" : "방향 엇갈림";
    case "single_outlet":
      return en ? "Single outlet only" : "1곳 단독 변화";
    case "no_shift":
      return en ? "No tone shift" : "급변 없음";
    default:
      return en ? "Insufficient data" : "자료 없음";
  }
}

/* ── 도우미 ────────────────────────────────────────────────── */

function positiveOr(value: number | undefined, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : fallback;
}

function directionOf(shift: ToneShiftKind): ToneDirection | null {
  if (shift === "escalation_shift") return "escalation";
  if (shift === "deescalation_shift") return "deescalation";
  return null;
}

function matchedPhrasesFor(signal: ToneShiftSignal): StateMediaMatchedPhrase[] {
  const hits: TonePhraseHit[] =
    signal.shift === "escalation_shift"
      ? signal.document.escalationHits
      : signal.shift === "deescalation_shift"
        ? signal.document.deescalationHits
        : [];
  return hits
    .slice()
    .sort((a, b) => b.weighted - a.weighted || a.index - b.index)
    .map((hit) => ({
      phrase: hit.phrase,
      ko: hit.ko,
      matchedText: hit.matchedText,
      quote: hit.quote,
      weight: hit.weighted,
    }));
}

function outletName(a: StateMediaOutletAssessment, lang: LabelLanguage): string {
  return lang === "en" ? a.labelEn : a.labelKo;
}

function shiftRank(shift: ToneShiftKind): number {
  if (shift === "escalation_shift" || shift === "deescalation_shift") return 0;
  if (shift === "steady") return 1;
  return 2;
}

function buildSummary(args: {
  status: StateMediaToneSyncStatus;
  direction: ToneDirection | null;
  contributing: readonly StateMediaOutletAssessment[];
  escalationOutlets: readonly StateMediaOutletAssessment[];
  deescalationOutlets: readonly StateMediaOutletAssessment[];
  inWindowCount: number;
  assessmentCount: number;
  windowHours: number;
  minOutlets: number;
}): { ko: string; en: string } {
  const {
    status,
    direction,
    contributing,
    escalationOutlets,
    deescalationOutlets,
    inWindowCount,
    assessmentCount,
    windowHours,
    minOutlets,
  } = args;

  if (status === "synchronized_shift" && direction) {
    const namesKo = contributing.map((a) => a.labelKo).join(" · ");
    const namesEn = contributing.map((a) => a.labelEn).join(" · ");
    const dirKo = toneDirectionLabel(direction, "ko");
    const dirEn = toneDirectionLabel(direction, "en").toLowerCase();
    return {
      ko: `국영 창구 ${contributing.length}곳(${namesKo})이 최근 ${windowHours}시간 안에 같은 방향(${dirKo})으로 어조를 급변시켰다. 단독 창구 변화는 동시 변화로 세지 않는다.`,
      en: `${contributing.length} state outlets (${namesEn}) shifted tone toward ${dirEn} within the last ${windowHours}h. A single outlet's shift is not counted as synchronized.`,
    };
  }
  if (status === "mixed_shift") {
    return {
      ko: `최근 ${windowHours}시간 안에 강경 전환 ${escalationOutlets.length}곳 · 완화 전환 ${deescalationOutlets.length}곳으로 방향이 갈렸다. 한 방향 동시 변화로 보지 않는다.`,
      en: `Within the last ${windowHours}h, ${escalationOutlets.length} outlet(s) shifted toward escalation and ${deescalationOutlets.length} toward de-escalation. Not counted as a single synchronized direction.`,
    };
  }
  if (status === "single_outlet") {
    const only = contributing[0]!;
    const dir = only.direction ?? "escalation";
    return {
      ko: `최근 ${windowHours}시간 안에 ${only.labelKo} 1곳만 ${toneDirectionLabel(dir, "ko")} 전환을 보였다. 서로 다른 ${minOutlets}곳 이상이 같은 방향으로 움직여야 동시 변화로 본다.`,
      en: `Only one outlet (${only.labelEn}) shifted toward ${toneDirectionLabel(dir, "en").toLowerCase()} within the last ${windowHours}h. At least ${minOutlets} distinct outlets moving the same way is required for a synchronized shift.`,
    };
  }
  if (status === "no_shift") {
    return {
      ko: `최근 ${windowHours}시간 안에 어조가 급변한 국영 창구가 없다(창 안 평가 ${inWindowCount}곳).`,
      en: `No state outlet showed a tone shift within the last ${windowHours}h (${inWindowCount} assessed in window).`,
    };
  }
  if (assessmentCount === 0) {
    return {
      ko: "국영 창구 성명 자료가 없다.",
      en: "No statements from state outlets were provided.",
    };
  }
  if (inWindowCount === 0) {
    return {
      ko: `최근 ${windowHours}시간 안에 발행된 국영 창구 성명이 없다(창 밖 성명 ${assessmentCount}곳).`,
      en: `No state-outlet statement was published within the last ${windowHours}h (${assessmentCount} outlet(s) outside the window).`,
    };
  }
  return {
    ko: `최근 ${windowHours}시간 안에 국영 창구 성명 ${inWindowCount}곳이 있지만, 과거 성명이 모자라(최소 3건) 어조 급변을 판정한 창구가 없다.`,
    en: `State-outlet statements exist for ${inWindowCount} outlet(s) within the last ${windowHours}h, but none has enough prior statements (minimum 3) to judge a tone shift.`,
  };
}

/* ── 감지 ──────────────────────────────────────────────────── */

type OutletSignal = {
  outlet: StateMediaOutletDef;
  latestMs: number;
  signal: ToneShiftSignal;
};

/**
 * 국영 창구 성명 목록을 받아 「같은 시간 창에 서로 다른 2곳 이상이 같은 방향으로 어조 급변」 여부를 낸다.
 */
export function detectStateMediaToneSync(
  documents: readonly StateMediaToneDocument[] | null | undefined,
  options: StateMediaToneSyncOptions = {},
): StateMediaToneSyncResult {
  const windowHours = positiveOr(options.windowHours, STATE_MEDIA_TONE_DEFAULTS.windowHours);
  const minOutlets = STATE_MEDIA_SYNC_MIN_OUTLETS;
  const ignored = { unknownAgency: 0, invalidDate: 0, outOfWindow: 0 };

  // 1) 창구별로 묶는다. 모르는 기관·날짜 오류는 버리고 센다.
  const docsByOutlet = new Map<StateMediaOutletId, { outlet: StateMediaOutletDef; docs: ToneDocument[] }>();
  for (const raw of documents ?? []) {
    if (!raw || typeof raw !== "object") continue;
    const outlet = matchStateMediaOutlet(raw.agency);
    if (!outlet) {
      ignored.unknownAgency += 1;
      continue;
    }
    if (!Number.isFinite(Date.parse(raw.publishedAt))) {
      ignored.invalidDate += 1;
      continue;
    }
    const bucket = docsByOutlet.get(outlet.id) ?? { outlet, docs: [] };
    bucket.docs.push(raw);
    docsByOutlet.set(outlet.id, bucket);
  }

  // 2) 창구마다 가장 최근 성명 하나를 골라 과거 성명과 맞댄다(어조 이름은 정규 기관 이름으로 통일).
  const signals: OutletSignal[] = [];
  let latestMsOverall: number | null = null;
  for (const { outlet, docs } of docsByOutlet.values()) {
    let latestIdx = -1;
    let latestMs = -Infinity;
    docs.forEach((doc, idx) => {
      const ms = Date.parse(doc.publishedAt);
      if (ms >= latestMs) {
        latestMs = ms;
        latestIdx = idx;
      }
    });
    if (latestIdx < 0) continue;
    const latest = docs[latestIdx]!;
    const history = docs
      .filter((_, idx) => idx !== latestIdx)
      .map((doc) => ({ ...doc, agency: outlet.agency }));
    const signal = detectToneShift({ ...latest, agency: outlet.agency }, history, options.toneShift);
    signals.push({ outlet, latestMs, signal });
    if (latestMsOverall == null || latestMs > latestMsOverall) latestMsOverall = latestMs;
  }

  // 3) 시간 창 — nowMs 가 있으면 그 시각, 없으면 가장 늦은 최신 성명 시각을 창의 끝으로 본다.
  const windowEndMs = Number.isFinite(options.nowMs)
    ? (options.nowMs as number)
    : latestMsOverall != null
      ? latestMsOverall
      : Date.now();
  const windowStartMs = windowEndMs - windowHours * 3_600_000;

  // 4) 창구별 평가
  const assessments: StateMediaOutletAssessment[] = signals.map(({ outlet, latestMs, signal }) => {
    const inWindow = latestMs >= windowStartMs && latestMs <= windowEndMs;
    if (!inWindow) ignored.outOfWindow += 1;
    const direction = directionOf(signal.shift);
    return {
      outletId: outlet.id,
      agency: outlet.agency,
      labelKo: outlet.labelKo,
      labelEn: outlet.labelEn,
      countryKo: outlet.countryKo,
      countryEn: outlet.countryEn,
      shift: signal.shift,
      direction,
      toneScore: signal.document.toneScore,
      deltaScore: signal.deltaScore,
      baselineMeanScore: signal.baseline.meanToneScore,
      baselineSampleCount: signal.baseline.sampleCount,
      publishedAt: signal.document.publishedAt,
      publishedAtMs: latestMs,
      inWindow,
      evidenceQuotes: [...signal.evidenceQuotes],
      matchedPhrases: matchedPhrasesFor(signal),
      note: signal.note,
    };
  });

  // 5) 동시성 판정
  const inWindowAssessments = assessments.filter((a) => a.inWindow);
  const escalationOutlets = inWindowAssessments.filter((a) => a.shift === "escalation_shift");
  const deescalationOutlets = inWindowAssessments.filter((a) => a.shift === "deescalation_shift");

  let status: StateMediaToneSyncStatus;
  let direction: ToneDirection | null = null;
  let contributing: StateMediaOutletAssessment[] = [];

  if (escalationOutlets.length >= minOutlets && deescalationOutlets.length >= minOutlets) {
    status = "mixed_shift";
    contributing = [...escalationOutlets, ...deescalationOutlets];
  } else if (escalationOutlets.length >= minOutlets) {
    status = "synchronized_shift";
    direction = "escalation";
    contributing = escalationOutlets;
  } else if (deescalationOutlets.length >= minOutlets) {
    status = "synchronized_shift";
    direction = "deescalation";
    contributing = deescalationOutlets;
  } else if (escalationOutlets.length >= 1 && deescalationOutlets.length >= 1) {
    status = "mixed_shift";
    contributing = [...escalationOutlets, ...deescalationOutlets];
  } else if (escalationOutlets.length + deescalationOutlets.length === 1) {
    status = "single_outlet";
    contributing = [...escalationOutlets, ...deescalationOutlets];
  } else if (inWindowAssessments.some((a) => a.shift !== "insufficient_history")) {
    status = "no_shift";
  } else {
    status = "insufficient_data";
  }

  const byDelta = (a: StateMediaOutletAssessment, b: StateMediaOutletAssessment) =>
    Math.abs(b.deltaScore ?? -1) - Math.abs(a.deltaScore ?? -1) ||
    (OUTLET_ORDER.get(a.outletId) ?? 99) - (OUTLET_ORDER.get(b.outletId) ?? 99);

  const synchronizedOutlets =
    status === "synchronized_shift" ? [...contributing].sort(byDelta) : [];

  // 6) 근거 인용 — 창구마다 상위 문구를 원문 그대로 싣는다
  const evidenceQuotes: StateMediaEvidenceQuote[] = [];
  for (const assessment of contributing) {
    if (!assessment.direction) continue;
    for (const hit of assessment.matchedPhrases.slice(0, STATE_MEDIA_TONE_DEFAULTS.maxQuotesPerOutlet)) {
      evidenceQuotes.push({
        outletId: assessment.outletId,
        agency: assessment.agency,
        labelKo: assessment.labelKo,
        labelEn: assessment.labelEn,
        publishedAt: assessment.publishedAt,
        direction: assessment.direction,
        quote: hit.quote,
        matchedText: hit.matchedText,
        phraseKo: hit.ko,
      });
    }
  }
  evidenceQuotes.sort(
    (a, b) =>
      Date.parse(b.publishedAt) - Date.parse(a.publishedAt) || a.outletId.localeCompare(b.outletId),
  );

  const outlets = [...assessments].sort(
    (a, b) =>
      Number(b.inWindow) - Number(a.inWindow) ||
      shiftRank(a.shift) - shiftRank(b.shift) ||
      byDelta(a, b),
  );

  const summary = buildSummary({
    status,
    direction,
    contributing,
    escalationOutlets,
    deescalationOutlets,
    inWindowCount: inWindowAssessments.length,
    assessmentCount: assessments.length,
    windowHours,
    minOutlets,
  });

  return {
    status,
    direction,
    windowHours,
    windowEndMs,
    windowEndIso: new Date(windowEndMs).toISOString(),
    windowStartMs,
    minOutlets,
    shiftOutletsCount: escalationOutlets.length + deescalationOutlets.length,
    escalationOutletsCount: escalationOutlets.length,
    deescalationOutletsCount: deescalationOutlets.length,
    synchronizedOutlets,
    outlets,
    evidenceQuotes: evidenceQuotes.slice(0, STATE_MEDIA_TONE_DEFAULTS.maxEvidenceQuotes),
    summary,
    note: {
      ko: `사전(lexicon) 어조 점수라 부정문·반어·인용을 구분하지 못한다. 급변 기준(±35점)·최소 과거 표본 3건·과거 비교 창 90일·동시 창 ${windowHours}시간은 시작값이지 적중률로 맞춘 값이 아니다. 여러 창구가 같은 방향으로 어조를 바꿨다는 사실만 적으며 조율이나 공모를 뜻하지 않는다.`,
      en: `Tone scores come from a fixed lexicon and cannot read negation, irony or quoted speech. The shift threshold (±35 points), minimum 3 prior statements, 90-day history window and ${windowHours}h sync window are starting values, not back-tested. Synchronized wording records only that several outlets shifted tone the same way; it does not establish coordination.`,
    },
    ignored,
  };
}

/** 창구 정의 하나를 언어에 맞는 이름으로 — 화면용 */
export function stateMediaOutletLabel(
  outlet: Pick<StateMediaOutletDef, "labelKo" | "labelEn">,
  lang: LabelLanguage,
): string {
  return lang === "en" ? outlet.labelEn : outlet.labelKo;
}

/** 결과에서 창 하나의 평가를 꺼낸다 */
export function outletAssessment(
  result: StateMediaToneSyncResult,
  outletId: StateMediaOutletId,
): StateMediaOutletAssessment | null {
  return result.outlets.find((o) => o.outletId === outletId) ?? null;
}

/** 평가 하나를 한 줄로 — 「타스 통신(국영) · 강경 +84.6점 · 과거 3건」 */
export function formatOutletAssessmentLine(
  assessment: StateMediaOutletAssessment,
  lang: LabelLanguage,
): string {
  const en = lang === "en";
  const name = outletName(assessment, lang);
  if (assessment.deltaScore == null) {
    return en
      ? `${name} · insufficient history (${assessment.baselineSampleCount})`
      : `${name} · 과거 표본 부족(${assessment.baselineSampleCount}건)`;
  }
  const delta = `${assessment.deltaScore > 0 ? "+" : ""}${assessment.deltaScore.toFixed(1)}`;
  const state =
    assessment.shift === "escalation_shift"
      ? en
        ? "escalation shift"
        : "강경 전환"
      : assessment.shift === "deescalation_shift"
        ? en
          ? "de-escalation shift"
          : "완화 전환"
        : en
          ? "steady"
          : "급변 없음";
  return en
    ? `${name} · ${state} · delta ${delta} (history ${assessment.baselineSampleCount})`
    : `${name} · ${state} · 차이 ${delta}점(과거 ${assessment.baselineSampleCount}건)`;
}
