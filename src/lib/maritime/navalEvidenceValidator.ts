/**
 * 함정 위치 근거 3요소 검증기 — 순수 함수 · LLM 0원.
 *
 * 주요국 항모·기함 위치 항목은 아래 세 가지가 모두 있어야 "검증됨"이다.
 *   ① 유효한 https?:// 출처 URL
 *   ② 파싱 가능한 `asOf` 날짜 — 미래 날짜는 차단한다
 *   ③ 유효한 좌표 — 위도 -90..90, 경도 -180..180, `0,0`(Null Island) 제외
 *
 * 하나라도 빠지면 `evidenceValid: false`와 함께 빠진 항목 이름(`missingFields`)을
 * 그대로 돌려준다. 숨기지 않는다.
 *
 * 신선도는 `ageDays > 30`이면 `isStale: true` — 화면은 "n일 전 확인 · 최신 변동 가능"을
 * 띄운다. 기준 시각(`now`)은 인자로 받으므로 테스트가 시간에 흔들리지 않는다.
 */
import {
  classifyNavalSource,
  navalSourceTierLabel,
  type NavalSourceTier,
} from "@/data/navalSourceTiers";

/** 빠진 3요소 이름 — 화면·API가 그대로 들고 다닌다 */
export type NavalEvidenceField = "sourceUrl" | "asOf" | "coordinates";

export type NavalEvidenceInput = {
  evidenceUrl?: string | null;
  asOf?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** ISO 국가 코드(US·CN·RU·GB·FR·IN·JP) — 1차 출처 화이트리스트를 고른다 */
  country?: string | null;
};

export type NavalEvidenceResult = {
  evidenceValid: boolean;
  missingFields: NavalEvidenceField[];
  sourceTier: NavalSourceTier;
  sourceLabelKo: string;
  sourceLabelEn: string;
  /** 기준 시각이 지난 날수. asOf가 없거나 파싱 불가·미래면 null */
  ageDays: number | null;
  /** ageDays > 30 */
  isStale: boolean;
};

export const NAVAL_EVIDENCE_STALE_DAYS = 30;
/**
 * 미 항모는 주간 트래커(USNI)로 확인하므로 열흘 넘게 새 근거가 없으면 위치를 믿지 않는다.
 * 외국 함정은 공개 보도가 드물어 30일을 그대로 쓴다.
 */
export const US_CARRIER_EVIDENCE_STALE_DAYS = 10;

const MS_PER_DAY = 86_400_000;
/** 사용자 시간대(Asia/Seoul, UTC+9) — 날짜만 적힌 asOf의 "오늘" 판정에 쓴다 */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

const AS_OF_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

type ParsedAsOf = {
  ms: number;
  /** 날짜만 적힌 값인지 (YYYY-MM-DD) */
  dateOnly: boolean;
  /** 날짜만 적힌 경우 그 날짜(UTC 자정 기준 YYYY-MM-DD) */
  day: string | null;
};

function parseAsOf(value: string | null | undefined): ParsedAsOf | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  const m = AS_OF_RE.exec(raw);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  // 2026-02-31 같은 달력에 없는 날짜 차단 (Date.UTC가 다음 달로 넘겨 버리는 것을 확인)
  const calendar = new Date(Date.UTC(year, month - 1, day));
  if (
    calendar.getUTCFullYear() !== year ||
    calendar.getUTCMonth() !== month - 1 ||
    calendar.getUTCDate() !== day
  ) {
    return null;
  }
  const dayStr = `${m[1]}-${m[2]}-${m[3]}`;
  if (m[4] === undefined) {
    return { ms: calendar.getTime(), dateOnly: true, day: dayStr };
  }
  const hh = Number(m[4]);
  const mm = Number(m[5]);
  const ss = m[6] === undefined ? 0 : Number(m[6]);
  if (hh > 23 || mm > 59 || ss > 59) return null;
  const tz = m[7];
  const time = `${m[4]}:${m[5]}:${String(ss).padStart(2, "0")}${tz ?? "Z"}`;
  const ms = Date.parse(`${dayStr}T${time}`);
  if (!Number.isFinite(ms)) return null;
  return { ms, dateOnly: false, day: dayStr };
}

/** 기준 시각을 Asia/Seoul 날짜 문자열(YYYY-MM-DD)로 — 날짜만 적힌 미래 판정용 */
function kstDateString(nowMs: number): string {
  return new Date(nowMs + KST_OFFSET_MS).toISOString().slice(0, 10);
}

function resolveNow(now: Date | number = Date.now()): number {
  return now instanceof Date ? now.getTime() : now;
}

/**
 * 3요소 검증 — URL · asOf · 좌표.
 * `now`를 넘기면 그 시각 기준으로 미래 날짜·노후 일수를 계산한다(기본: 현재).
 */
export function validateNavalEvidence(
  input: NavalEvidenceInput,
  now: Date | number = Date.now(),
  opts?: { staleDays?: number },
): NavalEvidenceResult {
  const nowMs = resolveNow(now);
  const missingFields: NavalEvidenceField[] = [];

  // ① 출처 URL — http(s)이고 호스트가 있어야 한다
  const source = classifyNavalSource(input.evidenceUrl, input.country);
  if (!source.host) missingFields.push("sourceUrl");

  // ② asOf — 파싱 가능하고 미래가 아니어야 한다
  const parsed = parseAsOf(input.asOf);
  let ageDays: number | null = null;
  let asOfValid = false;
  if (parsed) {
    const future = parsed.dateOnly
      ? (parsed.day as string) > kstDateString(nowMs)
      : parsed.ms > nowMs;
    if (!future) {
      asOfValid = true;
      ageDays = Math.floor((nowMs - parsed.ms) / MS_PER_DAY);
      if (ageDays < 0) ageDays = 0;
    }
  }
  if (!asOfValid) missingFields.push("asOf");

  // ③ 좌표 — 범위 안, 유한, 0,0 제외
  const lat = input.lat;
  const lng = input.lng;
  const latOk = typeof lat === "number" && Number.isFinite(lat) && lat >= -90 && lat <= 90;
  const lngOk = typeof lng === "number" && Number.isFinite(lng) && lng >= -180 && lng <= 180;
  const isNullIsland = lat === 0 && lng === 0;
  if (!latOk || !lngOk || isNullIsland) missingFields.push("coordinates");

  const staleDays = opts?.staleDays ?? NAVAL_EVIDENCE_STALE_DAYS;
  const isStale = ageDays != null && ageDays > staleDays;

  return {
    evidenceValid: missingFields.length === 0,
    missingFields,
    sourceTier: source.tier,
    sourceLabelKo: navalSourceTierLabel(source.tier, "ko"),
    sourceLabelEn: navalSourceTierLabel(source.tier, "en"),
    ageDays,
    isStale,
  };
}

/** 외국 함정(foreign 메타)·미 항모 공통 모양 — 두 함수 모두 이 형태를 만족한다 */
export type CarrierEvidenceSubject = {
  lat: number;
  lng: number;
  asOf?: string | null;
  evidenceUrl?: string | null;
  status?: string | null;
  /** 주간 트래커가 나왔는데 이 함이 없었던 날(미 항모만) */
  trackerAbsentAsOf?: string | null;
  foreign?: {
    asOf?: string | null;
    evidenceUrl?: string | null;
    country?: string | null;
  } | null;
};

/** 함정 객체 하나에서 3요소를 꺼내 검증한다 (외국 함정은 foreign 메타 우선) */
export function validateCarrierEvidence(
  carrier: CarrierEvidenceSubject,
  now: Date | number = Date.now(),
): NavalEvidenceResult {
  const foreign = carrier.foreign;
  return validateNavalEvidence(
    {
      evidenceUrl: carrier.evidenceUrl ?? foreign?.evidenceUrl ?? null,
      asOf: carrier.asOf ?? foreign?.asOf ?? null,
      lat: carrier.lat,
      lng: carrier.lng,
      country: foreign?.country ?? "US",
    },
    now,
    { staleDays: foreign ? NAVAL_EVIDENCE_STALE_DAYS : US_CARRIER_EVIDENCE_STALE_DAYS },
  );
}

/** 노후 경고 문구 — 30일 초과일 때만 값이 있고 아니면 null */
export function navalEvidenceStaleLabel(
  ageDays: number | null,
  isStale: boolean,
  lang: "ko" | "en",
): string | null {
  if (!isStale || ageDays == null) return null;
  return lang === "en"
    ? `${ageDays}d since last check · may have changed`
    : `${ageDays}일 전 확인 · 최신 변동 가능`;
}

/**
 * 배치 중으로 적힌 함이 최신 USNI 트래커(배치 중인 함만 싣는다)에 없을 때의 경고.
 * 배치가 끝났을 수 있어 마지막으로 확인한 좌표를 현재 위치로 읽으면 안 된다.
 */
export function carrierTrackerAbsentLabel(
  carrier: Pick<CarrierEvidenceSubject, "status" | "trackerAbsentAsOf" | "foreign">,
  lang: "ko" | "en",
): string | null {
  if (carrier.foreign || carrier.status !== "deployed" || !carrier.trackerAbsentAsOf) return null;
  const day = carrier.trackerAbsentAsOf.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  return lang === "en"
    ? `Not on the ${day} USNI tracker · deployment may have ended · position unconfirmed`
    : `${day} USNI 트래커에 없음 · 배치가 끝났을 수 있음 · 위치 미확인`;
}

/** 빠진 3요소 이름 한 줄 — 화면에 "무엇이 없어 미검증인지"만 적는다 */
export function navalEvidenceMissingLabel(
  missingFields: readonly NavalEvidenceField[],
  lang: "ko" | "en",
): string | null {
  if (missingFields.length === 0) return null;
  const ko: Record<NavalEvidenceField, string> = {
    sourceUrl: "출처 URL",
    asOf: "기준일",
    coordinates: "좌표",
  };
  const en: Record<NavalEvidenceField, string> = {
    sourceUrl: "source URL",
    asOf: "as-of date",
    coordinates: "coordinates",
  };
  const names = missingFields.map((field) => (lang === "en" ? en[field] : ko[field]));
  return lang === "en"
    ? `Evidence incomplete: ${names.join(" · ")}`
    : `근거 미충족: ${names.join(" · ")}`;
}

export type CarrierEvidenceDisplay = NavalEvidenceResult & {
  /** "1차 공식" / "검증 매체" / "위성 OSINT" / "미검증" */
  tierLabel: string;
  /** "n일 전 확인 · 최신 변동 가능" — 노후가 아니면 null */
  staleLabel: string | null;
  /** 미검증일 때 빠진 항목 한 줄 — 검증됐으면 null */
  missingLabel: string | null;
};

/** 화면 컴포넌트(호버 카드·분석 패널·OSINT 모달)가 함께 쓰는 표시 묶음 */
export function carrierEvidenceDisplay(
  carrier: CarrierEvidenceSubject,
  lang: "ko" | "en",
  now: Date | number = Date.now(),
): CarrierEvidenceDisplay {
  const result = validateCarrierEvidence(carrier, now);
  const absent = carrierTrackerAbsentLabel(carrier, lang);
  return {
    ...result,
    isStale: result.isStale || absent != null,
    tierLabel: lang === "en" ? result.sourceLabelEn : result.sourceLabelKo,
    staleLabel: absent ?? navalEvidenceStaleLabel(result.ageDays, result.isStale, lang),
    missingLabel: result.evidenceValid
      ? null
      : navalEvidenceMissingLabel(result.missingFields, lang),
  };
}
