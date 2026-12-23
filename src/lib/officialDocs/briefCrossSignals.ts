/**
 * 공식문서 브리핑 03 「향후 파장 예상」에 쓰는 교차 신호 계산.
 *
 * 문서 한 건만 읽으면 "무엇을 말했나"까지만 나온다. 파장은 그 문서에 다른 재료가 붙었는지로 갈리므로,
 * 다섯 축(RSS 보도·텔레그램 현장 글·GDELT 언급·싱크탱크 보고서·팩트시트·관보)에서 같은 사안을 찾아
 * 건수·다양성·시점 근접도·온도차를 숫자로 만든다. 문장은 이 숫자를 받아 LLM(또는 규칙 폴백)이 쓴다.
 *
 * 원칙
 *  - 붙이는 기준은 저장소의 엄격 기준(`strictMatch`)을 따른다. 같은 희귀 지명(호르무즈·홍해·가자 등)이
 *    겹치거나, 범용 낱말을 뺀 핵심어가 3개 이상(짧은 글은 2개) 겹쳐야 붙는다. 지역이 다른 전선이면
 *    낱말이 겹쳐도 붙이지 않는다. "미국"과 "제재"처럼 넓은 낱말만 겹치는 다른 사안은 붙이지 않는다.
 *  - 조회하지 못한 축은 "신호 없음"이 아니다. `looked=false`로 남기고 문장에서도 그렇게 밝힌다.
 *  - 이 파일은 순수 함수만 둔다(저장소·네트워크·React 없음). 화면 번들에도 들어가므로 `@/db`를 부르지 않는다.
 *    실제 조회는 `briefCrossSignalsLoad.ts`가 맡는다.
 */

import { rareTagsOf } from "@/lib/news/eventScenarios";
import type { DocBriefInput } from "@/lib/officialDocs/docBrief";
import { coreOverlapPasses, coreTerms, regionMismatch, withinMatchWindow } from "@/lib/officialDocs/strictMatch";

const DAY_MS = 86_400_000;

export type CrossAxisId = "rss" | "telegram" | "gdelt" | "thinktank" | "factsheet";

export const CROSS_AXES: readonly CrossAxisId[] = ["rss", "telegram", "gdelt", "thinktank", "factsheet"];

/** 축 이름. 화면과 프롬프트가 같은 이름을 쓴다 */
export const CROSS_AXIS_LABEL: Record<CrossAxisId, { ko: string; en: string }> = {
  rss: { ko: "RSS 보도", en: "RSS press" },
  telegram: { ko: "텔레그램", en: "Telegram" },
  gdelt: { ko: "GDELT", en: "GDELT" },
  thinktank: { ko: "싱크탱크 보고서", en: "Think-tank reports" },
  factsheet: { ko: "팩트시트·관보", en: "Fact sheets and gazettes" },
};

/**
 * 축마다 무게가 다르다. 현장에서 사람이 직접 올린 텔레그램이 가장 빠르고, 연구기관 글은 해석이라
 * 조금 낮게, 팩트시트·관보는 문서라 낮게 둔다. 합은 4.7이다.
 */
export const AXIS_WEIGHT: Record<CrossAxisId, number> = {
  rss: 1,
  telegram: 1.2,
  gdelt: 1,
  thinktank: 0.8,
  factsheet: 0.7,
};

/** 조회한 축의 무게 합으로 나눈다 — 못 본 축을 "신호 없음"으로 세지 않으려는 것 */
const WEIGHT_TOTAL = CROSS_AXES.reduce((sum, id) => sum + AXIS_WEIGHT[id], 0);

export const HIGH_INDEX = 60;
export const SPREADING_INDEX = 40;
export const LOCAL_INDEX = 20;
export const HIGH_MIN_AXES = 3;
export const SPREADING_MIN_AXES = 2;
/** 축 하나에만 신호가 몰려도 이만큼이면 국지 주시로 올린다 */
export const LOCAL_MIN_INDEX = 20;
/** 문서의 말과 현장 신호가 이만큼 벌어지면 엇박자로 본다 */
export const DIVERGENCE_GAP = 0.3;

export type CrossGrade = "high" | "spreading" | "local" | "thin" | "single";

export const CROSS_GRADE_LABEL: Record<CrossGrade, { ko: string; en: string }> = {
  high: { ko: "고위험", en: "High risk" },
  spreading: { ko: "확산 경계", en: "Spillover watch" },
  local: { ko: "국지 주시", en: "Local watch" },
  thin: { ko: "교차 신호 부족", en: "Thin cross-signal" },
  single: { ko: "단독 문서", en: "Single document" },
};

export type CrossDivergenceLabel = "field-hot" | "words-ahead" | "aligned" | "unknown";

export const CROSS_DIVERGENCE_LABEL: Record<CrossDivergenceLabel, { ko: string; en: string }> = {
  "field-hot": { ko: "현장이 더 뜨겁다", en: "field hotter than the text" },
  "words-ahead": { ko: "말이 앞선다", en: "text ahead of the field" },
  aligned: { ko: "말과 현장이 맞물린다", en: "text and field in step" },
  unknown: { ko: "현장 신호로 견줄 수 없다", en: "no field signal to compare" },
};

export type CrossDomain = "military" | "diplomacy" | "shipping" | "market";

export const CROSS_DOMAIN_LABEL: Record<CrossDomain, { ko: string; en: string }> = {
  military: { ko: "군사", en: "military" },
  diplomacy: { ko: "외교", en: "diplomatic" },
  shipping: { ko: "해운", en: "shipping" },
  market: { ko: "시장", en: "market" },
};

/** 조회한 자료 한 건. text는 매칭에만 쓰고 화면에는 title만 보낸다 */
export type CrossSignalSeed = {
  id: string;
  title: string;
  /** 제목+요약(원문). 매칭용 */
  text: string;
  source: string;
  /** ISO 시각. 없으면 null */
  at: string | null;
  url?: string | null;
};

/** 축 하나의 조회 결과 */
export type CrossAxisInput = {
  id: CrossAxisId;
  /** 실제로 자료를 읽었는가. false면 "신호 없음"이 아니라 "못 봄"이다 */
  looked: boolean;
  /** 이번에 훑은 자료 수 */
  scanned: number;
  signals: CrossSignalSeed[];
  /** 조회가 실패했으면 짧은 사유 */
  error?: string;
};

export type CrossSignal = {
  id: string;
  title: string;
  source: string;
  at: string | null;
  url?: string | null;
};

export type CrossAxisStat = {
  id: CrossAxisId;
  looked: boolean;
  scanned: number;
  /** 같은 사안으로 붙은 건수(전체) */
  total: number;
  recent24h: number;
  recent72h: number;
  /** 프롬프트에 싣는 표본 */
  shown: CrossSignal[];
  error?: string;
};

export type CrossDivergence = {
  label: CrossDivergenceLabel;
  /** 공식문서 문구의 강도 0~1 */
  official: number;
  /** 현장 신호의 열기 0~1 */
  field: number;
  /** field - official. 양수면 현장이 더 뜨겁다 */
  gap: number;
};

export type CrossSignalReport = {
  asOf: string;
  axes: CrossAxisStat[];
  axesFired: number;
  axesLooked: number;
  totalMatched: number;
  recent24h: number;
  recent72h: number;
  /** 조회한 축 가중치 대비 붙은 신호의 양 0~1 */
  coverage: number;
  /** 다섯 축 중 몇 축이 함께 움직였는지 0~1 */
  diversity: number;
  /** 최근 24시간·72시간 집중도 0~1 */
  recency: number;
  /** 종합 파장 지수 0~100 */
  index: number;
  grade: CrossGrade;
  divergence: CrossDivergence;
  domains: CrossDomain[];
  perAxis: Record<CrossAxisId, number>;
  watchHints: string[];
};

const MAX_SHOWN_PER_AXIS = 2;
const MAX_PROMPT_SIGNALS = 6;

/** 문서 쪽 글. 매칭에만 쓰고 문장에는 쓰지 않는다 */
export function crossDocText(input: DocBriefInput): string {
  return [
    input.title,
    input.summary,
    input.issuerName,
    input.agency ?? "",
    (input.tags ?? "").replace(/[-,]/g, " "),
    (input.relatedTitles ?? []).join(" "),
    input.context ?? "",
    input.matchText ?? "",
  ]
    .filter(Boolean)
    .join(" ");
}

/** 두 글에 함께 나오는 희귀 지명 태그(호르무즈·홍해·가자…) */
export function sharedRarePlaces(a: string, b: string): string[] {
  const right = new Set(rareTagsOf(b));
  return rareTagsOf(a).filter((tag) => right.has(tag));
}

/**
 * 같은 사안인가.
 *  1. 지역·주체가 다른 전선이면 붙이지 않는다.
 *  2. 사건 시각 앞뒤 30일 밖이면 붙이지 않는다.
 *  3. 희귀 지명이 겹치거나, 핵심어가 기준만큼 겹치면 붙인다.
 */
export function signalMatchesDoc(docText: string, signal: Pick<CrossSignalSeed, "text" | "at">, docAt: string | null): boolean {
  const text = signal.text.trim();
  if (!text) return false;
  if (regionMismatch(docText, text)) return false;
  if (docAt && signal.at && !withinMatchWindow(signal.at, docAt)) return false;
  if (sharedRarePlaces(docText, text).length > 0) return true;
  return coreOverlapPasses(coreTerms(docText), coreTerms(text));
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 건수가 늘수록 1에 가까워지되 금방 포화된다: 1건 0.39, 2건 0.63, 4건 0.86, 6건 0.95 */
export function signalStrength(count: number): number {
  if (count <= 0) return 0;
  return 1 - Math.exp(-count / 2);
}

const ESCALATION_CUES =
  /\b(condemn\w*|denounc\w*|sanction\w*|retaliat\w*|deploy\w*|mobiliz\w*|mobilis\w*|strikes?|struck|attack\w*|warn\w*|threaten\w*|impos\w*|seiz\w*|interdict\w*|expel\w*|suspend\w*|readiness|red line|will respond|resolve[a-z]*)\b|규탄|비난|제재|보복|배치|동원|공격|경고|위협|금지|나포|억류|중단|훈련|대비/g;

const RESTRAINT_CUES =
  /\b(welcome\w*|constructive\w*|continue\w*|resum\w*|talks?|dialog\w*|cooperat\w*|humanitarian|de-?escalat\w*|restraint|ceasefire|truce|agre\w*|assur\w*|aid)\b|환영|건설적|대화|협력|인도적|휴전|완화|자제|합의|재개|지원/g;

function countCues(re: RegExp, text: string): number {
  return (text.match(re) ?? []).length;
}

/** 문서 문구가 어느 쪽으로 기울었는지. 0.5가 중립, 1에 가까울수록 강경 */
export function officialTone(docText: string): number {
  const up = countCues(ESCALATION_CUES, docText);
  const down = countCues(RESTRAINT_CUES, docText);
  if (up + down === 0) return 0.5;
  return round2(clamp01(0.5 + 0.5 * ((up - down) / (up + down))));
}

/** 현장 신호의 열기. 붙은 건수와 최근 집중도를 함께 본다 */
export function fieldHeat(counts: { rss: number; telegram: number; gdelt: number }, recent72h: number): number {
  const total = counts.rss + counts.telegram + counts.gdelt;
  if (total <= 0) return 0;
  const weighted = counts.rss * AXIS_WEIGHT.rss + counts.telegram * AXIS_WEIGHT.telegram + counts.gdelt * AXIS_WEIGHT.gdelt;
  const heat = clamp01(weighted / 10);
  const concentration = 0.5 + 0.5 * clamp01(recent72h / total);
  return round2(clamp01(heat * concentration));
}

const DOMAIN_CUES: Array<{ id: CrossDomain; re: RegExp }> = [
  {
    id: "shipping",
    re: /shipping|vessel|tanker|freight|chokepoint|strait|port|hull|maritime|통항|선박|유조선|해운|해협|운임|항만|화물/gi,
  },
  {
    id: "market",
    re: /market|tariff|export control|oil price|brent|commodit|stock|currenc|trade|invest\w*|시장|관세|수출통제|유가|무역|주가|환율|투자/gi,
  },
  {
    id: "military",
    re: /troops?|deploy\w*|missile|drill|exercise|naval|air force|brigade|artillery|weapons?|군사|병력|배치|미사일|훈련|함정|포격|무기/gi,
  },
  {
    id: "diplomacy",
    re: /talks?|summit|meeting|dialog\w*|envoy|ambassador|statement|treaty|회담|정상|대화|협상|외교|대사|성명|조약/gi,
  },
];

/** 이 사안이 실제로 걸린 분야. 위에서부터 센 횟수가 많은 순으로 둘 */
export function domainsOf(text: string): CrossDomain[] {
  const scored = DOMAIN_CUES.map((row) => ({ id: row.id, n: countCues(row.re, text) }))
    .filter((row) => row.n > 0)
    .sort((a, b) => b.n - a.n);
  const picked = scored.slice(0, 2).map((row) => row.id);
  return picked.length > 0 ? picked : ["diplomacy"];
}

function gradeOf(index: number, axesFired: number): CrossGrade {
  if (axesFired === 0) return "single";
  if (index >= HIGH_INDEX && axesFired >= HIGH_MIN_AXES) return "high";
  if (index >= SPREADING_INDEX && axesFired >= SPREADING_MIN_AXES) return "spreading";
  if (axesFired >= SPREADING_MIN_AXES || index >= LOCAL_MIN_INDEX) return "local";
  return "thin";
}

/**
 * 교차 신호 보고서를 만든다.
 *
 *   coverage   = Σ(축 가중치 × signalStrength(건수)) / Σ(조회한 축 가중치)
 *   diversity  = (움직인 축 수 - 1) / 4        // 다섯 축을 기준으로 나눈다(두 축만 봤을 때 과대평가를 막는다)
 *   recency    = 0.5 × 24시간 비중 + 0.5 × 72시간 비중
 *   index      = 100 × coverage^0.6 × (0.55 + 0.45 × diversity) × (0.7 + 0.3 × recency)
 */
export function buildCrossReport(input: DocBriefInput, axes: readonly CrossAxisInput[], now: number): CrossSignalReport {
  const docText = crossDocText(input);
  const docAt = input.publishedAt && Number.isFinite(Date.parse(input.publishedAt)) ? input.publishedAt : null;
  const nowMs = Number.isFinite(now) ? now : Date.now();

  const stats: CrossAxisStat[] = axes.map((axis) => {
    const matched = axis.signals
      .filter((signal) => signalMatchesDoc(docText, signal, docAt))
      .map((signal) => {
        const atMs = signal.at ? Date.parse(signal.at) : NaN;
        return { signal, atMs };
      })
      .sort((a, b) => {
        const av = Number.isFinite(a.atMs) ? a.atMs : 0;
        const bv = Number.isFinite(b.atMs) ? b.atMs : 0;
        return bv - av;
      });
    const recent24h = matched.filter((row) => Number.isFinite(row.atMs) && nowMs - row.atMs <= DAY_MS).length;
    const recent72h = matched.filter((row) => Number.isFinite(row.atMs) && nowMs - row.atMs <= 3 * DAY_MS).length;
    return {
      id: axis.id,
      looked: axis.looked,
      scanned: axis.scanned,
      total: matched.length,
      recent24h,
      recent72h,
      shown: matched.slice(0, MAX_SHOWN_PER_AXIS).map(({ signal }) => ({
        id: signal.id,
        title: signal.title,
        source: signal.source,
        at: signal.at,
        url: signal.url ?? null,
      })),
      error: axis.error,
    };
  });
  // 축 순서를 고정한다(응답·테스트·프롬프트가 같은 순서로 읽는다)
  stats.sort((a, b) => CROSS_AXES.indexOf(a.id) - CROSS_AXES.indexOf(b.id));

  const perAxis = Object.fromEntries(CROSS_AXES.map((id) => [id, 0])) as Record<CrossAxisId, number>;
  for (const stat of stats) perAxis[stat.id] = stat.total;

  const axesFired = stats.filter((stat) => stat.total > 0).length;
  const lookedWeight = stats.filter((stat) => stat.looked).reduce((sum, stat) => sum + AXIS_WEIGHT[stat.id], 0);
  const firedWeight = CROSS_AXES.reduce((sum, id) => sum + AXIS_WEIGHT[id] * signalStrength(perAxis[id]), 0);
  const coverage = lookedWeight > 0 ? round2(clamp01(firedWeight / Math.min(WEIGHT_TOTAL, lookedWeight))) : 0;

  const totalMatched = stats.reduce((sum, stat) => sum + stat.total, 0);
  const recent24h = stats.reduce((sum, stat) => sum + stat.recent24h, 0);
  const recent72h = stats.reduce((sum, stat) => sum + stat.recent72h, 0);
  const diversity = axesFired > 0 ? round2(clamp01((axesFired - 1) / (CROSS_AXES.length - 1))) : 0;
  const recency =
    totalMatched > 0 ? round2(0.5 * clamp01(recent24h / totalMatched) + 0.5 * clamp01(recent72h / totalMatched)) : 0;
  const index = Math.round(100 * Math.pow(coverage, 0.6) * (0.55 + 0.45 * diversity) * (0.7 + 0.3 * recency));
  const grade = gradeOf(index, axesFired);

  const fieldAxes = stats.filter((stat) => stat.id === "rss" || stat.id === "telegram" || stat.id === "gdelt");
  const fieldLooked = fieldAxes.some((stat) => stat.looked);
  const fieldCounts = { rss: perAxis.rss, telegram: perAxis.telegram, gdelt: perAxis.gdelt };
  const fieldRecent = fieldAxes.reduce((sum, stat) => sum + stat.recent72h, 0);
  const official = officialTone(docText);
  const field = fieldLooked ? fieldHeat(fieldCounts, fieldRecent) : 0;
  const gap = round2(field - official);
  const divergenceLabel: CrossDivergenceLabel =
    fieldCounts.rss + fieldCounts.telegram + fieldCounts.gdelt === 0 || !fieldLooked
      ? "unknown"
      : gap >= DIVERGENCE_GAP
        ? "field-hot"
        : gap <= -DIVERGENCE_GAP
          ? "words-ahead"
          : "aligned";

  const domains = domainsOf(`${docText} ${stats.flatMap((stat) => stat.shown.map((s) => s.title)).join(" ")}`);

  const base: CrossSignalReport = {
    asOf: new Date(nowMs).toISOString(),
    axes: stats,
    axesFired,
    axesLooked: stats.filter((stat) => stat.looked).length,
    totalMatched,
    recent24h,
    recent72h,
    coverage,
    diversity,
    recency,
    index,
    grade,
    divergence: { label: divergenceLabel, official, field, gap },
    domains,
    perAxis,
    watchHints: [],
  };
  return { ...base, watchHints: crossWatchHints(base, false) };
}

/**
 * 다음 확인 지점 후보. 붙은 축과 걸린 분야에서만 만든다.
 * 조회하지 못한 축은 "확인하라"가 아니라 "이번에 못 봤다"로 남긴다.
 */
export function crossWatchHints(report: CrossSignalReport, en: boolean): string[] {
  const out: string[] = [];
  const push = (value: string) => {
    if (value && !out.includes(value) && out.length < 3) out.push(value);
  };

  const fired = report.axes.filter((axis) => axis.total > 0);
  if (report.axesFired === 0) {
    push(en ? "Official response from the other side" : "상대 당국의 공식 반응");
    push(en ? "First press report on the same matter" : "같은 사안의 첫 보도");
    const missed = report.axes.filter((axis) => !axis.looked).map((axis) => CROSS_AXIS_LABEL[axis.id][en ? "en" : "ko"]);
    if (missed.length > 0) push(en ? `Collect ${missed.join(", ")} again` : `${missed.join("·")} 다시 조회`);
    return out;
  }

  for (const axis of fired) {
    if (axis.id === "rss") push(en ? "Whether more outlets pick the story up" : "보도를 다루는 매체가 늘어나는지");
    if (axis.id === "telegram") push(en ? "Follow-up orders or movements in field channels" : "현장 채널에 후속 조치가 올라오는지");
    if (axis.id === "gdelt") push(en ? "Whether GDELT mentions keep climbing" : "GDELT 언급량이 계속 오르는지");
    if (axis.id === "thinktank") push(en ? "Follow-up analysis from the same institute" : "같은 기관의 후속 분석");
    if (axis.id === "factsheet") push(en ? "Later official documents or gazette notices" : "같은 사안의 후속 공식문서·관보");
  }

  const domainHint: Record<CrossDomain, string> = {
    shipping: en ? "Notices on transit and freight rates" : "통항·운임 공지",
    market: en ? "Sanction or tariff notices and the price reaction" : "제재·관세 발표와 가격 반응",
    military: en ? "Unit movements and exercise notices" : "부대 이동과 훈련 공지",
    diplomacy: en ? "Statements and meeting schedules on the other side" : "상대 당국 성명과 회담 일정",
  };
  for (const domain of report.domains) push(domainHint[domain]);

  return out.slice(0, 3);
}

/** 프롬프트에 싣는 요약. 여기 있는 숫자 밖으로 모델이 나가지 못하게 한다 */
export function crossPromptPayload(report: CrossSignalReport, en: boolean): Record<string, unknown> {
  const signals = report.axes
    .flatMap((axis) =>
      axis.shown.map((signal) => ({
        axis: CROSS_AXIS_LABEL[axis.id][en ? "en" : "ko"],
        title: signal.title,
        source: signal.source,
        date: signal.at ? signal.at.slice(0, 10) : null,
      })),
    )
    .slice(0, MAX_PROMPT_SIGNALS);
  return {
    asOf: report.asOf.slice(0, 16).replace("T", " ") + "Z",
    counts: {
      rss: report.perAxis.rss,
      telegram: report.perAxis.telegram,
      gdelt: report.perAxis.gdelt,
      thinktank: report.perAxis.thinktank,
      factsheet: report.perAxis.factsheet,
    },
    looked: Object.fromEntries(report.axes.map((axis) => [axis.id, axis.looked])),
    axesFired: report.axesFired,
    axesLooked: report.axesLooked,
    recent24h: report.recent24h,
    recent72h: report.recent72h,
    index: report.index,
    grade: CROSS_GRADE_LABEL[report.grade][en ? "en" : "ko"],
    divergence: {
      label: CROSS_DIVERGENCE_LABEL[report.divergence.label][en ? "en" : "ko"],
      official: report.divergence.official,
      field: report.divergence.field,
    },
    domains: report.domains.map((domain) => CROSS_DOMAIN_LABEL[domain][en ? "en" : "ko"]),
    signals,
    watchHints: crossWatchHints(report, en),
  };
}
