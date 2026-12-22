/**
 * 「발표 vs 물리」 어긋남 대조 + 평시 30일 대비 배수.
 *
 * 「말은 평화·축소·정상이라는데, 같은 시간대 물리 센서(군용기·스쿽·GPS 재밍·훈련/NAVAREA·
 * 열점/지진·BGP·UKMTO·인터넷 차단·AIS 군함)는 평소보다 몇 배 튀고 있는가?」를 정량으로 보여 준다.
 *
 * 지키는 것 — 극단적 팩트주의
 *  - 단정하지 않는다. 발표의 진위나 의도를 판정하지 않고, 「공개 발표 문구와 동시간대 물리 지표 간
 *    괴리 관측」 수준으로만 적는다. 음모론·거짓말 규정 표현, 매수·매도·추천, 예측 점수는 쓰지 않는다.
 *  - 발표 측은 기존 `/api/official-docs` 문서 가운데 성명·공동성명·회담 요약·발언·보도자료·팩트시트
 *    갈래에서, 화약고 키워드와 완화·부인·정상 주장 문구가 결정론적으로 함께 걸린 것만 센다.
 *    원문 링크(url)가 없는 문서는 근거로 세지 않는다.
 *  - 물리 측은 기존 화약고 동시 징후 레이더(`preConflictConvergence.ts`)의 물리 4축(군용기·GPS 재밍·
 *    훈련·NAVAREA·사이버/전열)과 같은 무료 자료의 UKMTO·IODA 인터넷 장애·AIS 군함을 그대로 쓴다.
 *    예측시장 변동과 「공식 경보 보도」 두 축은 물리 관측이 아니므로 뺀다.
 *  - 한쪽이라도 비면 어긋남 판정을 만들지 않고 `대조 불가 · 데이터 미수신`으로 둔다.
 *    발표 자료를 못 받았거나, 최근 48시간 완화·부인·정상 주장 발표가 없거나, 물리 축이 하나라도
 *    확인 불가(미수신·부분 미수신)이면 괴리 관측으로 올리지 않는다.
 *  - 평시 30일 대비 배수는 실제 30일 시계열이 있는 지표에만 만든다(해협 통항량 IMF PortWatch
 *    30일 평균, D1 `signal_baseline_daily`에 쌓이는 에너지 열점 30일 일별 최대 FRP). 30일 표본이
 *    없거나 부족한 지표는 숫자를 지어내지 않고 `기준선 미확보`로 비운다.
 *
 * 순수 함수만 둔다(React·네트워크·D1 없음). 화면은 `src/components/globe/StatementVsPhysicsCard.tsx`,
 * 자료는 `src/components/globe/hooks/useStatementVsPhysics.ts`가 모은다.
 */

import type { AisVessel } from "@/data/geoTypes";
import { issuerById } from "@/data/officialDocs";
import type { EnergyAnomaly } from "@/lib/energyAnomaly";
import type { InternetOutageAlert } from "@/lib/internetOutages";
import { AIS_MILITARY_MIN_COUNT, flashpointHasCoast } from "@/lib/militaryPrepositioning";
import {
  PRECONFLICT_FLASHPOINTS,
  PRECONFLICT_WINDOW_HOURS,
  pointInFlashpoint,
  preConflictAxisDef,
  shortText,
  textHasKeyword,
  type PreConflictAxisId,
  type PreConflictAxisResult,
  type PreConflictAxisState,
  type PreConflictEvidence,
  type PreConflictFlashpoint,
  type PreConflictRadar,
} from "@/lib/preConflictConvergence";
import {
  computeBaselineFromMean,
  computeSignalBaseline,
  formatBaselineMultiple,
  type SignalBaseline,
} from "@/lib/signalBaseline";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";

/** 발표 측 시간 창(시간) — 물리 레이더와 같은 최근 48시간 */
export const STATEMENT_WINDOW_HOURS = PRECONFLICT_WINDOW_HOURS;
/** UKMTO 해상 사건을 최근으로 보는 창(시간) — `theaterConvergenceFlash.ts`와 같은 값 */
export const SVP_UKMTO_WINDOW_HOURS = 72;
/** 평시 기준선 창(일) — 30일 */
export const SVP_BASELINE_WINDOW_DAYS = 30;
/** 30일 기준선을 만들 최소 일별 표본 수 */
export const SVP_BASELINE_MIN_SAMPLES = 7;
/** 30일 기준선을 「최근 관측」으로 볼 수 있는 최대 관측 나이(일). 넘으면 기준선 미확보로 비운다 */
export const SVP_BASELINE_MAX_AGE_DAYS = 7;

/** 기준선을 만들지 못했을 때 화면·보고에 그대로 쓰는 문구 */
export const BASELINE_MISSING_LABEL = { ko: "기준선 미확보", en: "Baseline not available" } as const;

/** 화면 라벨 — 단정·음모론·매매 표현 금지 */
export const SVP_LABELS = {
  title: { ko: "발표 vs 물리 · 어긋남 대조", en: "Statement vs Physics · divergence check" },
  definition: {
    ko: "공개 발표 문구와 동시간대 물리 지표 간 괴리 관측",
    en: "Observed gap between public statement wording and same-window physical indicators",
  },
  disclaimer: {
    ko: "예측 점수가 아닙니다. 발표의 진위나 의도를 판정하지 않고, 최근 48시간 공개 발표 가운데 완화·부인·정상 주장 문구가 걸린 문서와 같은 시간대 물리 관측을 나란히 적습니다. 한쪽 자료가 비면 대조 불가 · 데이터 미수신으로 둡니다.",
    en: "Not a probability score. We do not judge whether a statement is true or what it intends: we place public statements in the last 48 hours that carry calm, denial or normal-claim wording next to same-window physical readings. When either side is missing, it stays as cannot compare · no data.",
  },
  status: {
    divergence: { ko: "괴리 관측", en: "Gap observed" },
    "no-divergence": { ko: "괴리 미관측", en: "No gap observed" },
    unavailable: { ko: "대조 불가 · 데이터 미수신", en: "Cannot compare · no data" },
  },
  reason: {
    "statement-feed-missing": {
      ko: "발표 자료(공식 문서) 미수신",
      en: "statement feed (official docs) not received",
    },
    "no-statement": {
      ko: "최근 48시간 완화·부인·정상 주장 발표 없음",
      en: "no calm, denial or normal-claim statement in the last 48h",
    },
    "physical-feed-missing": {
      ko: "물리 축 일부 또는 전부 확인 불가",
      en: "physical axes partly or wholly unavailable",
    },
  },
  statementSide: { ko: "발표 측", en: "Statement side" },
  physicalSide: { ko: "물리 측", en: "Physical side" },
  baselineHeading: { ko: "평시 30일 대비 배수", en: "Multiple vs 30-day baseline" },
  partyOnlySuffix: { ko: "당사자 발표", en: "party statement" },
  calmTone: { ko: "완화·정상 주장 문구", en: "calm / normal-claim wording" },
  denialTone: { ko: "부인 문구", en: "denial wording" },
} as const;

export type SvpLang = "ko" | "en";

export type StatementVsPhysicsStatus = "divergence" | "no-divergence" | "unavailable";

export type StatementVsPhysicsUnavailableReason =
  | "statement-feed-missing"
  | "no-statement"
  | "physical-feed-missing";

/* ── 발표 측 규칙 ─────────────────────────────────────────── */

/** 발표로 세는 공식 문서 갈래 — 조약(standing)과 관보(법령)는 뺀다 */
export const STATEMENT_DOC_KINDS: ReadonlySet<string> = new Set([
  "statement",
  "joint-statement",
  "readout",
  "remarks",
  "press-release",
  "factsheet",
]);

export type StatementClaimTone = "calm" | "denial";

/** 부인 문구 — 「우리가 그런 적 없다」 계열. 결정론적 정규식만 쓴다 */
export const DENIAL_PATTERNS: readonly RegExp[] = [
  /\bden(?:y|ies|ied|ying)\b/i,
  /\breject(?:s|ed|ing)?\b[^.]{0,40}\b(?:claim|report|allegation|accusation)s?\b/i,
  /\bfalse (?:claim|report|allegation|news)s?\b/i,
  /\bbaseless\b/i,
  /\bunfounded\b/i,
  /\bno (?:evidence|indication|sign) (?:of|that)\b/i,
  /\bnot (?:true|accurate|targeting|involved)\b/i,
  /부인(?:했|한다|하며|하고|했다|하는)/,
  /사실무근/,
  /근거\s*없/,
  /사실(?:이|과)\s*(?:아니|다르)/,
];

/** 완화·정상 주장 문구 — 「휴전·완화·철수·정례·정상」 계열. 결정론적 정규식만 쓴다 */
export const CALM_PATTERNS: readonly RegExp[] = [
  /\bcease[- ]?fire\b/i,
  /\btruce\b/i,
  /\bde[- ]?escalat(?:e|es|ed|ing|ion)\b/i,
  /\beas(?:e|es|ing) (?:military )?tensions?\b/i,
  /\breduc(?:e|es|ed|ing) (?:military )?(?:tensions?|presence|troops|forces|activity)\b/i,
  /\bpull(?:ing|s|ed)? back\b/i,
  /\bwithdraw(?:s|al|ing|n)?\b/i,
  /\brestraint\b/i,
  /\bcalm(?:s|er)?\b/i,
  /\bpeace(?:ful|fully)?\b/i,
  /\bnormal(?:ly|ize|ization|ized)?\b/i,
  /\broutine(?:ly)?\b/i,
  /\bregular (?:exercise|drill|patrol|training|activity)\b/i,
  /\bscheduled (?:exercise|drill|patrol|training)\b/i,
  /휴전/,
  /정전\s*(?:협정|합의|제안|선언)/,
  /긴장\s*완화|긴장\s*축소/,
  /(?:군사|병력|활동|훈련|전력|주둔)\s*(?:을|를|이|가)?\s*축소/,
  /(?:군사\s*)?활동\s*중단/,
  /철수/,
  /평화/,
  /(?:정례|정기)\s*(?:훈련|활동|순찰|군사\s*훈련)/,
  /정상(?:적인|적|화|이다|이라고|이라는|이라며|인\s*(?:훈련|활동|순찰|군사))/,
];

/**
 * 문서 본문(제목·요약·태그)에서 완화·부인·정상 주장 문구를 찾는다.
 * 부인 문구를 먼저 본다 — 「ceasefire를 부인」처럼 둘 다 걸리면 부인으로 센다.
 */
export function matchStatementTone(text: string): { tone: StatementClaimTone; term: string } | null {
  if (!text) return null;
  for (const re of DENIAL_PATTERNS) {
    const m = text.match(re);
    if (m && m[0]) return { tone: "denial", term: m[0].trim() };
  }
  for (const re of CALM_PATTERNS) {
    const m = text.match(re);
    if (m && m[0]) return { tone: "calm", term: m[0].trim() };
  }
  return null;
}

/** `/api/official-docs` 응답 문서에서 우리가 읽는 칸만 */
export type StatementDoc = {
  id: string;
  issuerId?: string;
  kind?: string;
  title?: string;
  titleKo?: string;
  titleEn?: string;
  summary?: string;
  summaryKo?: string;
  summaryEn?: string;
  tags?: string;
  agency?: string;
  url?: string;
  publishedAt?: string | null;
  partyOnly?: boolean;
  partySide?: string | null;
  partyVerdict?: string | null;
};

export type StatementClaim = {
  docId: string;
  titleKo: string;
  titleEn: string;
  url: string;
  publishedAt: string;
  sourceKo: string;
  sourceEn: string;
  tone: StatementClaimTone;
  /** 걸린 문구(원문 그대로의 부분 문자열) */
  matchedTerm: string;
  /** 걸린 화약고 키워드 */
  matchedKeyword: string;
  partyOnly: boolean;
};

/** 화면에 최대 몇 건까지 남기는가 */
export const MAX_STATEMENTS_PER_FLASHPOINT = 3;

function isFiniteNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function timeInWindow(value: string | null | undefined, since: number, now: number): boolean {
  if (!value) return false;
  const at = Date.parse(value);
  return Number.isFinite(at) && at >= since && at <= now + 15 * 60_000;
}

function safeUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const url = value.trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

function docText(doc: StatementDoc): string {
  return [
    doc.title,
    doc.titleKo,
    doc.titleEn,
    doc.summary,
    doc.summaryKo,
    doc.summaryEn,
    doc.tags,
    doc.agency,
  ]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .join(" ");
}

function statementSource(doc: StatementDoc): { ko: string; en: string } {
  const issuer = doc.issuerId ? issuerById(doc.issuerId) : undefined;
  if (issuer) return { ko: issuer.nameKo, en: issuer.nameEn };
  const agency = typeof doc.agency === "string" && doc.agency.trim() ? doc.agency.trim() : "";
  if (agency) return { ko: agency, en: agency };
  const id = typeof doc.issuerId === "string" && doc.issuerId.trim() ? doc.issuerId.trim() : "";
  return { ko: id || "공식 문서", en: id || "Official document" };
}

/** 한 화약고에 걸린 완화·부인·정상 주장 발표 문서를 최신순으로 고른다 */
export function matchStatementsForFlashpoint(
  fp: PreConflictFlashpoint,
  docs: readonly StatementDoc[],
  now: number,
): StatementClaim[] {
  const since = now - STATEMENT_WINDOW_HOURS * 3_600_000;
  const out: StatementClaim[] = [];
  for (const doc of docs) {
    if (!doc || typeof doc !== "object") continue;
    const kind = typeof doc.kind === "string" ? doc.kind.trim().toLowerCase() : "";
    if (!STATEMENT_DOC_KINDS.has(kind)) continue;
    const url = safeUrl(doc.url);
    if (!url) continue; // 원문 링크 없는 문서는 근거로 세지 않는다
    const at = typeof doc.publishedAt === "string" ? doc.publishedAt : null;
    if (!timeInWindow(at, since, now)) continue;
    const blob = docText(doc);
    const keyword = textHasKeyword(blob, fp.keywords);
    if (keyword === null) continue;
    const tone = matchStatementTone(blob);
    if (!tone) continue;
    const title = [doc.titleKo, doc.titleEn, doc.title].find(
      (t): t is string => typeof t === "string" && t.trim().length > 0,
    );
    const titleKo = [doc.titleKo, doc.title].find(
      (t): t is string => typeof t === "string" && t.trim().length > 0,
    );
    const titleEn = [doc.titleEn, doc.title].find(
      (t): t is string => typeof t === "string" && t.trim().length > 0,
    );
    if (!title || !titleKo || !titleEn) continue;
    const source = statementSource(doc);
    out.push({
      docId: typeof doc.id === "string" ? doc.id : url,
      titleKo: titleKo.trim(),
      titleEn: titleEn.trim(),
      url,
      publishedAt: at as string,
      sourceKo: source.ko,
      sourceEn: source.en,
      tone: tone.tone,
      matchedTerm: tone.term,
      matchedKeyword: keyword,
      partyOnly: doc.partyOnly === true,
    });
  }
  out.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return out.slice(0, MAX_STATEMENTS_PER_FLASHPOINT);
}

/* ── 물리 측 ──────────────────────────────────────────────── */

/** 레이더(6축)에서 물리 관측으로 보는 4축 — 예측시장(market-move)·공식 경보 보도(official-alert)는 뺀다 */
export const PHYSICAL_RADAR_AXIS_IDS: readonly PreConflictAxisId[] = [
  "military-air",
  "gps-jam",
  "exercise-navarea",
  "cyber-grid",
];

export type PhysicalAxisId = PreConflictAxisId | "ukmto" | "internet-outage" | "ais-naval";

export type PhysicalAxisEval = {
  id: PhysicalAxisId;
  state: PreConflictAxisState;
  labelKo: string;
  labelEn: string;
  detailKo: string;
  detailEn: string;
  evidence: readonly PreConflictEvidence[];
};

const EXTRA_AXIS_LABEL: Record<"ukmto" | "internet-outage" | "ais-naval", { ko: string; en: string }> = {
  ukmto: { ko: "UKMTO 해상 사건", en: "UKMTO maritime incidents" },
  "internet-outage": { ko: "인터넷 차단(IODA)", en: "Internet outage (IODA)" },
  "ais-naval": { ko: "AIS 군함", en: "AIS naval vessels" },
};

/**
 * 화약고별 IODA 인터넷 장애 대조 국가 코드.
 * `theaterConvergenceFlash.ts`의 `THEATER_CONVERGENCE_PROFILES.countryCodes`와 같은 값이다
 * (그 파일은 Flash 의존성이 커서 이 순수 모듈은 같은 표를 따로 둔다 — 바꿀 때 두 곳을 같이 본다).
 */
export const FLASHPOINT_IODA_CODES: Readonly<Record<string, readonly string[]>> = {
  "fp-taiwan-strait": ["TW", "CN"],
  "fp-korea-nll": ["KP", "KR"],
  "fp-moldova": ["MD"],
  "fp-balkans": ["RS", "XK", "BA", "ME"],
  "fp-lac": ["IN", "CN"],
  "fp-south-china-sea": ["PH", "CN", "VN", "MY"],
  "fp-arctic": ["NO", "RU", "IS", "GL"],
  "fp-venezuela": ["VE", "GY"],
  "fp-sahel": ["ML", "SD", "ET", "ER", "NE", "BF", "SO"],
  "fp-baltic": ["EE", "LV", "LT", "FI", "SE", "PL", "RU"],
  "fp-cuba-caribbean": ["CU"],
  "fp-red-sea-bab-el-mandeb": ["YE", "SA", "DJ", "ER", "SO", "EG", "SD"],
  "fp-suwalki-kaliningrad": ["LT", "PL", "RU"],
  "fp-greenland-giuk": ["GL", "IS", "GB", "DK", "NO"],
  "fp-panama-canal": ["PA"],
  "fp-east-china-sea": ["CN", "TW", "JP"],
  "fp-kashmir-loc": ["IN", "PK"],
  "fp-south-caucasus": ["AM", "AZ"],
  "fp-belarus-north": ["BY", "UA", "RU"],
  "fp-drc-great-lakes": ["CD", "RW", "BI", "UG"],
  "fp-central-asia-caspian": ["KZ", "UZ", "TM", "KG", "TJ"],
};

function unknownAxis(
  id: PhysicalAxisId,
  label: { ko: string; en: string },
  detailKo: string,
  detailEn: string,
): PhysicalAxisEval {
  return { id, state: "unknown", labelKo: label.ko, labelEn: label.en, detailKo, detailEn, evidence: [] };
}

function evalUkmtoAxis(
  snapshot: StatementVsPhysicsSnapshot,
  fp: PreConflictFlashpoint,
): PhysicalAxisEval {
  const label = EXTRA_AXIS_LABEL.ukmto;
  const ukmto = snapshot.ukmto;
  if (ukmto == null) {
    return unknownAxis("ukmto", label, "UKMTO 해상 사건 자료 미수신", "UKMTO incident feed not received");
  }
  const since = snapshot.now - SVP_UKMTO_WINDOW_HOURS * 3_600_000;
  const hits = ukmto.filter(
    (incident: UkmtoIncidentPoint) =>
      isFiniteNum(incident?.lat) &&
      isFiniteNum(incident?.lng) &&
      pointInFlashpoint(incident.lat, incident.lng, fp) &&
      timeInWindow(incident.utcDateOfIncident || incident.utcDateCreated || null, since, snapshot.now),
  );
  if (hits.length === 0) {
    return {
      id: "ukmto",
      state: "clear",
      labelKo: label.ko,
      labelEn: label.en,
      detailKo: `최근 ${SVP_UKMTO_WINDOW_HOURS}시간 UKMTO 해상 사건 0건 (수신 기준)`,
      detailEn: `0 UKMTO incidents in the last ${SVP_UKMTO_WINDOW_HOURS}h (received)`,
      evidence: [],
    };
  }
  const types = [...new Set(hits.map((h) => h.incidentTypeName).filter(Boolean))].slice(0, 3);
  const typeTextKo = types.length > 0 ? ` · ${types.join(", ")}` : "";
  const evidence: PreConflictEvidence[] = hits.slice(0, 3).map((h) => ({
    labelKo: `UKMTO · ${shortText([h.incidentTypeName, h.place].filter(Boolean).join(" · ") || "해상 사건", 90)}`,
    labelEn: `UKMTO · ${shortText([h.incidentTypeName, h.place].filter(Boolean).join(" · ") || "maritime incident", 90)}`,
    source: "UKMTO",
    at: h.utcDateOfIncident || h.utcDateCreated || null,
    url: null,
  }));
  return {
    id: "ukmto",
    state: "active",
    labelKo: label.ko,
    labelEn: label.en,
    detailKo: `UKMTO 최근 ${SVP_UKMTO_WINDOW_HOURS}시간 ${hits.length}건${typeTextKo}`,
    detailEn: `UKMTO ${hits.length} in the last ${SVP_UKMTO_WINDOW_HOURS}h${typeTextKo}`,
    evidence,
  };
}

function evalInternetOutageAxis(
  snapshot: StatementVsPhysicsSnapshot,
  fp: PreConflictFlashpoint,
): PhysicalAxisEval {
  const label = EXTRA_AXIS_LABEL["internet-outage"];
  const alerts = snapshot.internetOutages;
  if (alerts == null) {
    return unknownAxis(
      "internet-outage",
      label,
      "IODA 인터넷 장애 자료 미수신",
      "IODA internet outage feed not received",
    );
  }
  const codes = FLASHPOINT_IODA_CODES[fp.id] ?? [];
  if (codes.length === 0) {
    return unknownAxis(
      "internet-outage",
      label,
      "이 화약고의 IODA 대조 국가 없음",
      "no IODA counterpart country for this flashpoint",
    );
  }
  const codeSet = new Set(codes);
  const since = snapshot.now - PRECONFLICT_WINDOW_HOURS * 3_600_000;
  const hits = alerts
    .filter(
      (a: InternetOutageAlert) =>
        codeSet.has(a.countryCode) && timeInWindow(a.lastSeenTime || a.startTime, since, snapshot.now),
    )
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "critical" ? -1 : 1));
  if (hits.length === 0) {
    return {
      id: "internet-outage",
      state: "clear",
      labelKo: label.ko,
      labelEn: label.en,
      detailKo: `최근 ${PRECONFLICT_WINDOW_HOURS}시간 IODA 인터넷 장애 경보 0건 (수신 기준)`,
      detailEn: `0 IODA internet outage alerts in the last ${PRECONFLICT_WINDOW_HOURS}h (received)`,
      evidence: [],
    };
  }
  const first = hits[0]!;
  const evidence: PreConflictEvidence[] = hits.slice(0, 3).map((a) => ({
    labelKo: `IODA · ${a.countryName} (${a.severity})`,
    labelEn: `IODA · ${a.countryName} (${a.severity})`,
    source: "Georgia Tech IODA · CAIDA",
    at: a.lastSeenTime || a.startTime || null,
    url: a.url || null,
  }));
  return {
    id: "internet-outage",
    state: "active",
    labelKo: label.ko,
    labelEn: label.en,
    detailKo: `IODA 인터넷 장애 경보 ${hits.length}건 (${first.countryName}, ${first.severity})`,
    detailEn: `IODA internet outage alerts ${hits.length} (${first.countryName}, ${first.severity})`,
    evidence,
  };
}

function evalAisNavalAxis(
  snapshot: StatementVsPhysicsSnapshot,
  fp: PreConflictFlashpoint,
): PhysicalAxisEval | null {
  if (!flashpointHasCoast(fp.id)) return null; // 내륙 화약고는 AIS 대조 대상이 아니다
  const label = EXTRA_AXIS_LABEL["ais-naval"];
  const ais = snapshot.ais;
  const vessels = ais ? ais[fp.id] : undefined;
  if (vessels == null) {
    return unknownAxis("ais-naval", label, "AIS 선박 자료 미수신", "AIS vessel feed not received");
  }
  const inZone = vessels.filter(
    (v: AisVessel) => isFiniteNum(v?.lat) && isFiniteNum(v?.lng) && pointInFlashpoint(v.lat, v.lng, fp),
  );
  const military = inZone.filter((v) => v.category === "military");
  const stale = snapshot.aisStale?.[fp.id] === true;
  if (stale || inZone.length <= 1) {
    return unknownAxis(
      "ais-naval",
      label,
      `지상 AIS 음영(${inZone.length}척) — 군함 수 확인 불가`,
      `terrestrial AIS shadow (${inZone.length} vessels) — naval count unavailable`,
    );
  }
  const evidence: PreConflictEvidence[] = military.slice(0, 3).map((v) => ({
    labelKo: `AIS 군함 · ${v.shipName || v.mmsi || v.id || "선명 없음"}`,
    labelEn: `AIS naval vessel · ${v.shipName || v.mmsi || v.id || "no name"}`,
    source: "AIS (D1)",
    at: v.timestamp ?? null,
    url: null,
  }));
  if (military.length >= AIS_MILITARY_MIN_COUNT) {
    return {
      id: "ais-naval",
      state: "active",
      labelKo: label.ko,
      labelEn: label.en,
      detailKo: `군함 ${military.length}척 구역 안 포착 (AIS 표본, 기준 ${AIS_MILITARY_MIN_COUNT}척)`,
      detailEn: `${military.length} naval vessels in zone (AIS sample, threshold ${AIS_MILITARY_MIN_COUNT})`,
      evidence,
    };
  }
  return {
    id: "ais-naval",
    state: "clear",
    labelKo: label.ko,
    labelEn: label.en,
    detailKo: `군함 ${military.length}척 (AIS 표본, 기준 ${AIS_MILITARY_MIN_COUNT}척 미만)`,
    detailEn: `${military.length} naval vessels (AIS sample, below ${AIS_MILITARY_MIN_COUNT})`,
    evidence: [],
  };
}

function physicalAxesFor(
  snapshot: StatementVsPhysicsSnapshot,
  fp: PreConflictFlashpoint,
  radarRow: PreConflictRadar["rows"][number] | undefined,
): PhysicalAxisEval[] {
  const radarAxes: PhysicalAxisEval[] = PHYSICAL_RADAR_AXIS_IDS.map((id) => {
    const def = preConflictAxisDef(id);
    const found: PreConflictAxisResult | undefined = radarRow?.axes.find((a) => a.id === id);
    if (!found) {
      return unknownAxis(id, { ko: def.labelKo, en: def.labelEn }, "미수신", "not received");
    }
    return {
      id,
      state: found.state,
      labelKo: def.labelKo,
      labelEn: def.labelEn,
      detailKo: found.detailKo,
      detailEn: found.detailEn,
      evidence: found.evidence,
    };
  });
  const extras: PhysicalAxisEval[] = [
    evalUkmtoAxis(snapshot, fp),
    evalInternetOutageAxis(snapshot, fp),
    evalAisNavalAxis(snapshot, fp),
  ].filter((x): x is PhysicalAxisEval => x !== null);
  return [...radarAxes, ...extras];
}

/* ── 평시 30일 대비 배수 ──────────────────────────────────── */

export type BaselineIndicatorId =
  | PhysicalAxisId
  | "chokepoint-transit"
  | "energy-thermal";

export type BaselineIndicator = {
  id: BaselineIndicatorId;
  labelKo: string;
  labelEn: string;
  /** 30일 기준선 배수 — status ok·multiple 있음일 때만 채운다. 없으면 null → 「기준선 미확보」 */
  baseline: SignalBaseline | null;
  /** 어떻게 나눴는지 / 왜 기준선이 없는지 한 줄 */
  noteKo: string;
  noteEn: string;
};

export type PortwatchTransitRow = {
  recentAvg?: number;
  baselineAvg?: number;
  changePct?: number | null;
  latestDate?: string | null;
};

export type PortwatchTransitsPayload = {
  transits?: Record<string, PortwatchTransitRow>;
  latestDate?: string | null;
  latestAgeDays?: number | null;
  error?: string;
};

/** 화약고 ↔ IMF PortWatch 초크포인트 — 30일 평균 기준선이 있는 세 곳만 잇는다 */
export const FLASHPOINT_CHOKEPOINT: Readonly<Record<string, string>> = {
  "fp-taiwan-strait": "choke-taiwan",
  "fp-red-sea-bab-el-mandeb": "choke-bab-el-mandeb",
  "fp-panama-canal": "choke-panama",
};

/**
 * 해협 통항량 30일 기준선 배수 — 최근 7일 일평균 ÷ 30일 일평균(IMF PortWatch).
 * 관측이 `SVP_BASELINE_MAX_AGE_DAYS`일보다 오래됐거나 값이 없으면 기준선 미확보(null).
 */
export function chokepointBaseline(
  payload: PortwatchTransitsPayload | null | undefined,
  chokeId: string,
): { baseline: SignalBaseline | null; noteKo: string; noteEn: string } {
  const missing = (noteKo: string, noteEn: string) => ({ baseline: null, noteKo, noteEn });
  const transit = payload?.transits?.[chokeId];
  if (!payload || !transit) {
    return missing("30일 통항 자료 없음", "no 30-day transit data");
  }
  const age = isFiniteNum(payload.latestAgeDays) ? payload.latestAgeDays : null;
  if (age == null || age > SVP_BASELINE_MAX_AGE_DAYS) {
    return missing(
      `최근 관측 없음 (기준일 ${payload.latestDate ?? "없음"})`,
      `no recent observation (as of ${payload.latestDate ?? "n/a"})`,
    );
  }
  const recent = transit.recentAvg;
  const base = transit.baselineAvg;
  if (!isFiniteNum(recent) || recent < 0 || !isFiniteNum(base) || base <= 0) {
    return missing("30일 평균 0 또는 값 없음", "30-day average zero or missing");
  }
  const b = computeBaselineFromMean({
    current: recent,
    mean: base,
    sampleCount: SVP_BASELINE_WINDOW_DAYS,
    windowDays: SVP_BASELINE_WINDOW_DAYS,
    minSamples: SVP_BASELINE_MIN_SAMPLES,
  });
  if (b.status !== "ok" || b.multiple == null) {
    return missing("30일 표본 부족", "insufficient 30-day sample");
  }
  const asOf = transit.latestDate ?? payload.latestDate ?? "기준일 없음";
  return {
    baseline: b,
    noteKo: `최근 7일 평균 ${recent.toFixed(1)}척 ÷ 30일 평균 ${base.toFixed(1)}척 (${asOf} 기준)`,
    noteEn: `7-day average ${recent.toFixed(1)} ships ÷ 30-day average ${base.toFixed(1)} (as of ${asOf})`,
  };
}

function thermalBaselineIndicator(
  fp: PreConflictFlashpoint,
  anomalies: readonly EnergyAnomaly[] | null | undefined,
): BaselineIndicator | null {
  if (!anomalies) return null;
  const thermal = anomalies.filter(
    (a) => a && a.kind === "thermal" && isFiniteNum(a.lat) && isFiniteNum(a.lng) && pointInFlashpoint(a.lat, a.lng, fp),
  );
  if (thermal.length === 0) return null;
  const top = [...thermal].sort((a, b) => b.magnitudeOrFrp - a.magnitudeOrFrp)[0]!;
  const b = top.baseline ?? null;
  if (b && b.status === "ok" && b.multiple != null && b.windowDays >= SVP_BASELINE_WINDOW_DAYS) {
    return {
      id: "energy-thermal",
      labelKo: "에너지 시설 열점 최대 FRP",
      labelEn: "Energy facility peak thermal FRP",
      baseline: b,
      noteKo: `${top.facilityNameKo} · 현재 ${Math.round(top.magnitudeOrFrp)}MW ÷ 30일 평균 ${b.mean}MW · 표본 ${b.sampleCount}일`,
      noteEn: `${top.facilityName} · now ${Math.round(top.magnitudeOrFrp)}MW ÷ 30-day mean ${b.mean}MW · ${b.sampleCount} samples`,
    };
  }
  const noteKo =
    b && b.status === "collecting"
      ? `${top.facilityNameKo} · 기준선 수집 중 (${b.sampleCount}/${b.minSamples}일)`
      : b && b.status === "insufficient"
        ? `${top.facilityNameKo} · 표본 부족`
        : `${top.facilityNameKo} · 30일 일별 이력 없음`;
  const noteEn =
    b && b.status === "collecting"
      ? `${top.facilityName} · collecting baseline (${b.sampleCount}/${b.minSamples}d)`
      : b && b.status === "insufficient"
        ? `${top.facilityName} · insufficient sample`
        : `${top.facilityName} · no 30-day daily history`;
  return {
    id: "energy-thermal",
    labelKo: "에너지 시설 열점 최대 FRP",
    labelEn: "Energy facility peak thermal FRP",
    baseline: null,
    noteKo,
    noteEn,
  };
}

/** 활성 물리 축 가운데 30일 시계열이 없는 축의 사유 문구 */
function missingBaselineNote(axis: PhysicalAxisId): { ko: string; en: string } {
  if (axis === "gps-jam") {
    return { ko: "30일 일별 이력 없음 (GPSJam 일별 이력 7일 보관)", en: "no 30-day daily history (GPSJam keeps 7 days)" };
  }
  return { ko: "30일 일별 이력 없음", en: "no 30-day daily history" };
}

/** 30일 기준선 배수의 화면 문구 — ok면 `×2.8 · 30일 기준`, 아니면 `기준선 미확보` */
export function baselineIndicatorText(indicator: BaselineIndicator, lang: SvpLang): string {
  const b = indicator.baseline;
  if (b && b.status === "ok" && b.multiple != null) {
    return lang === "en"
      ? `${formatBaselineMultiple(b.multiple)} · ${SVP_BASELINE_WINDOW_DAYS}d baseline`
      : `${formatBaselineMultiple(b.multiple)} · ${SVP_BASELINE_WINDOW_DAYS}일 기준`;
  }
  return lang === "en" ? BASELINE_MISSING_LABEL.en : BASELINE_MISSING_LABEL.ko;
}

/* ── 결과 모양 ─────────────────────────────────────────────── */

export type StatementVsPhysicsRow = {
  flashpointId: string;
  nameKo: string;
  nameEn: string;
  placeKo: string;
  placeEn: string;
  lat: number;
  lng: number;
  status: StatementVsPhysicsStatus;
  unavailableReason: StatementVsPhysicsUnavailableReason | null;
  statements: readonly StatementClaim[];
  /** 활성 물리 축 */
  physicalActive: readonly PhysicalAxisEval[];
  /** 자료를 받았고 신호가 없던 물리 축 수 */
  physicalClearCount: number;
  /** 확인 불가 물리 축 이름 */
  physicalUnknown: readonly { id: PhysicalAxisId; labelKo: string; labelEn: string }[];
  /** 평시 30일 대비 배수 배지 */
  baselines: readonly BaselineIndicator[];
};

export type StatementVsPhysicsCounts = {
  total: number;
  divergence: number;
  noDivergence: number;
  unavailable: number;
  withStatements: number;
  baselineOk: number;
  baselineMissing: number;
};

export type StatementVsPhysicsBoard = {
  generatedAt: number;
  windowHours: number;
  baselineWindowDays: number;
  baselineMinSamples: number;
  statementsReceived: boolean;
  counts: StatementVsPhysicsCounts;
  rows: readonly StatementVsPhysicsRow[];
};

export type StatementVsPhysicsSnapshot = {
  now: number;
  radar: PreConflictRadar;
  /** null = 발표 자료(공식 문서) 미수신. 빈 배열 = 받았고 해당 문서 없음 */
  officialDocs: readonly StatementDoc[] | null;
  portwatch?: PortwatchTransitsPayload | null;
  ukmto?: readonly UkmtoIncidentPoint[] | null;
  internetOutages?: readonly InternetOutageAlert[] | null;
  energyAnomalies?: readonly EnergyAnomaly[] | null;
  ais?: Readonly<Record<string, readonly AisVessel[] | null>> | null;
  aisStale?: Readonly<Record<string, boolean>> | null;
};

function decideStatus(args: {
  docsReceived: boolean;
  statementCount: number;
  activeCount: number;
  unknownCount: number;
}): { status: StatementVsPhysicsStatus; reason: StatementVsPhysicsUnavailableReason | null } {
  if (!args.docsReceived) return { status: "unavailable", reason: "statement-feed-missing" };
  if (args.statementCount === 0) return { status: "unavailable", reason: "no-statement" };
  if (args.activeCount > 0) return { status: "divergence", reason: null };
  if (args.unknownCount > 0) return { status: "unavailable", reason: "physical-feed-missing" };
  return { status: "no-divergence", reason: null };
}

function evaluateFlashpoint(
  snapshot: StatementVsPhysicsSnapshot,
  fp: PreConflictFlashpoint,
  radarRow: PreConflictRadar["rows"][number] | undefined,
): StatementVsPhysicsRow {
  const docsReceived = snapshot.officialDocs != null;
  const statements = docsReceived
    ? matchStatementsForFlashpoint(fp, snapshot.officialDocs ?? [], snapshot.now)
    : [];
  const physicalAxes = physicalAxesFor(snapshot, fp, radarRow);
  const physicalActive = physicalAxes.filter((a) => a.state === "active");
  const physicalUnknown = physicalAxes.filter((a) => a.state === "unknown");
  const physicalClearCount = physicalAxes.filter((a) => a.state === "clear").length;

  const { status, reason } = decideStatus({
    docsReceived,
    statementCount: statements.length,
    activeCount: physicalActive.length,
    unknownCount: physicalUnknown.length,
  });

  const baselines: BaselineIndicator[] = [];
  const chokeId = FLASHPOINT_CHOKEPOINT[fp.id];
  if (chokeId) {
    const choke = chokepointBaseline(snapshot.portwatch, chokeId);
    baselines.push({
      id: "chokepoint-transit",
      labelKo: "해협 통항량",
      labelEn: "Chokepoint transits",
      baseline: choke.baseline,
      noteKo: choke.noteKo,
      noteEn: choke.noteEn,
    });
  }
  const thermal = thermalBaselineIndicator(fp, snapshot.energyAnomalies);
  if (thermal) baselines.push(thermal);
  for (const axis of physicalActive) {
    const note = missingBaselineNote(axis.id);
    baselines.push({
      id: axis.id,
      labelKo: axis.labelKo,
      labelEn: axis.labelEn,
      baseline: null,
      noteKo: note.ko,
      noteEn: note.en,
    });
  }

  return {
    flashpointId: fp.id,
    nameKo: fp.nameKo,
    nameEn: fp.nameEn,
    placeKo: fp.placeKo,
    placeEn: fp.placeEn,
    lat: fp.lat,
    lng: fp.lng,
    status,
    unavailableReason: reason,
    statements,
    physicalActive,
    physicalClearCount,
    physicalUnknown: physicalUnknown.map((a) => ({ id: a.id, labelKo: a.labelKo, labelEn: a.labelEn })),
    baselines,
  };
}

function rowPriority(row: StatementVsPhysicsRow): number {
  if (row.status === "divergence") return 3;
  if (row.status === "no-divergence") return 2;
  if (row.statements.length > 0 || row.physicalActive.length > 0) return 1;
  return 0;
}

/** 괴리 관측 → 괴리 미관측 → 발표/물리 표본 있는 대조 불가 → 나머지. 같으면 활성 물리 축이 많은 순 */
export function sortStatementVsPhysicsRows(
  rows: readonly StatementVsPhysicsRow[],
): StatementVsPhysicsRow[] {
  const order = new Map(PRECONFLICT_FLASHPOINTS.map((f, i) => [f.id, i]));
  return [...rows].sort(
    (a, b) =>
      rowPriority(b) - rowPriority(a) ||
      b.physicalActive.length - a.physicalActive.length ||
      b.statements.length - a.statements.length ||
      (order.get(a.flashpointId) ?? 0) - (order.get(b.flashpointId) ?? 0),
  );
}

export function buildStatementVsPhysics(snapshot: StatementVsPhysicsSnapshot): StatementVsPhysicsBoard {
  const radarById = new Map((snapshot.radar?.rows ?? []).map((r) => [r.id, r]));
  const evaluated = PRECONFLICT_FLASHPOINTS.map((fp) =>
    evaluateFlashpoint(snapshot, fp, radarById.get(fp.id)),
  );
  const rows = sortStatementVsPhysicsRows(evaluated);
  let baselineOk = 0;
  let baselineMissing = 0;
  for (const row of rows) {
    for (const b of row.baselines) {
      if (b.baseline && b.baseline.status === "ok" && b.baseline.multiple != null) baselineOk += 1;
      else baselineMissing += 1;
    }
  }
  return {
    generatedAt: snapshot.now,
    windowHours: STATEMENT_WINDOW_HOURS,
    baselineWindowDays: SVP_BASELINE_WINDOW_DAYS,
    baselineMinSamples: SVP_BASELINE_MIN_SAMPLES,
    statementsReceived: snapshot.officialDocs != null,
    counts: {
      total: rows.length,
      divergence: rows.filter((r) => r.status === "divergence").length,
      noDivergence: rows.filter((r) => r.status === "no-divergence").length,
      unavailable: rows.filter((r) => r.status === "unavailable").length,
      withStatements: rows.filter((r) => r.statements.length > 0).length,
      baselineOk,
      baselineMissing,
    },
    rows,
  };
}

/** 상태 라벨 — `괴리 관측` / `괴리 미관측` / `대조 불가 · 데이터 미수신` */
export function statementVsPhysicsStatusLabel(status: StatementVsPhysicsStatus, lang: SvpLang = "ko"): string {
  return SVP_LABELS.status[status][lang];
}

/** 대조 불가 사유 라벨 */
export function statementVsPhysicsReasonLabel(
  reason: StatementVsPhysicsUnavailableReason | null,
  lang: SvpLang = "ko",
): string | null {
  if (!reason) return null;
  return SVP_LABELS.reason[reason][lang];
}

/** 30일 표본 배열 → 기준선 (표본 부족·0 기준선이면 null → 기준선 미확보) */
export function thirtyDayBaseline(current: number, samples: readonly number[]): SignalBaseline | null {
  const clean = samples.filter((v) => typeof v === "number" && Number.isFinite(v) && v >= 0);
  const b = computeSignalBaseline({
    current,
    samples: clean.slice(-SVP_BASELINE_WINDOW_DAYS),
    windowDays: SVP_BASELINE_WINDOW_DAYS,
    minSamples: SVP_BASELINE_MIN_SAMPLES,
  });
  return b.status === "ok" && b.multiple != null ? b : null;
}
