/**
 * 외국 항모·러시아 키로프급 기함 위치 D1 오버라이드 검증기 (순수 함수 · LLM 0원).
 *
 * D1 오버라이드 한 행이 `foreignCarriers.ts` 시드를 덮어쓸 자격이 있는지 본다.
 * 기준은 기존 `navalEvidenceValidator`의 3요소(출처 URL · asOf · 좌표)와
 * `navalSourceTiers`의 출처 등급을 그대로 재사용한다.
 *  - evidence_url: https URL이어야 한다(http·누락 거부)
 *  - as_of: 달력에 있는 날짜, 미래 금지, 시드 기준일보다 오래된 값 거부
 *  - 좌표: 위도 -90..90 · 경도 -180..180 · 유한한 수 · (0,0) 금지
 *  - 출처 등급: tier1_official · tier2_verified_media · tier3_osint_sat만.
 *    unverified(미검증) 호스트면 거부한다.
 *  - ship_id: `FOREIGN_CARRIERS_SEED`에 있는 함정만.
 *  - status: deployed · home · maintenance만.
 *
 * 하나라도 어기면 `ok:false`와 이유 코드를 돌려주고, 병합기는 이 행을 무시한다(시드 유지).
 */
import { FOREIGN_CARRIERS_SEED } from "@/data/foreignCarriers";
import type { UsCarrierStatus } from "@/data/usCarriers";
import type { NavalSourceTier } from "@/data/navalSourceTiers";
import { validateNavalEvidence } from "@/lib/maritime/navalEvidenceValidator";

export const NAVAL_POSITION_STATUSES: readonly UsCarrierStatus[] = [
  "deployed",
  "home",
  "maintenance",
];

/** 오버라이드로 시드를 덮어쓸 수 있는 출처 등급 — 미검증(unverified)은 제외한다. */
export const NAVAL_OVERRIDE_TIERS: readonly NavalSourceTier[] = [
  "tier1_official",
  "tier2_verified_media",
  "tier3_osint_sat",
];

export type NavalPositionTier = (typeof NAVAL_OVERRIDE_TIERS)[number];

export const NAVAL_OVERRIDE_TEXT_MAX = 200;
export const NAVAL_OVERRIDE_NOTE_MAX = 1000;
export const NAVAL_OVERRIDE_UPDATED_BY_MAX = 40;

export type NavalPositionRejectReason =
  | "unknown_ship"
  | "invalid_status"
  | "evidence_url_not_https"
  | "unverified_source"
  | "source_tier_mismatch"
  | "invalid_as_of"
  | "invalid_coordinates"
  | "missing_location"
  | "missing_status_label"
  | "invalid_text"
  | "older_than_seed"
  | "older_than_existing"
  | "storage_error";

/** 검증을 통과해 D1에 저장할 수 있는 정규화 값 */
export type NavalPositionOverrideDraft = {
  shipId: string;
  status: UsCarrierStatus;
  lat: number;
  lng: number;
  locationKo: string;
  locationEn: string;
  statusLabelKo: string;
  statusLabelEn: string;
  noteKo: string;
  asOf: string;
  evidenceUrl: string;
  sourceTier: NavalPositionTier;
  updatedBy: string;
};

export type NavalPositionValidationResult =
  | { ok: true; value: NavalPositionOverrideDraft }
  | { ok: false; shipId: string; reasons: NavalPositionRejectReason[] };

type RawRecord = Record<string, unknown>;

const CONTROL_RE = /[\u0000-\u001f\u007f]/;
const DATE_PREFIX_RE = /^(\d{4}-\d{2}-\d{2})/;

/** `as_of`에서 날짜 부분(YYYY-MM-DD)만 꺼낸다. 형식이 아니면 null */
export function navalAsOfDateKey(asOf: string | null | undefined): string | null {
  if (typeof asOf !== "string") return null;
  const m = DATE_PREFIX_RE.exec(asOf.trim());
  return m ? m[1]! : null;
}

function asRecord(input: unknown): RawRecord | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  return input as RawRecord;
}

/** camelCase·snake_case 어느 쪽 표기도 받는다(표 컬럼 이름 그대로 보내도 된다) */
function pickString(rec: RawRecord, keys: readonly string[]): string {
  for (const key of keys) {
    const value = rec[key];
    if (typeof value === "string") return value.trim();
  }
  return "";
}

function pickNumber(rec: RawRecord, keys: readonly string[]): number {
  for (const key of keys) {
    const value = rec[key];
    if (typeof value === "number") return value;
  }
  return Number.NaN;
}

/**
 * 오버라이드 한 건을 검증한다.
 * `now`를 넘기면 그 시각 기준으로 미래 날짜를 거부한다(테스트 고정용).
 */
export function validateNavalPositionOverride(
  input: unknown,
  now: Date | number = Date.now(),
): NavalPositionValidationResult {
  const rec = asRecord(input);
  if (!rec) return { ok: false, shipId: "", reasons: ["unknown_ship"] };

  const shipId = pickString(rec, ["shipId", "ship_id"]);
  const seed = FOREIGN_CARRIERS_SEED.find((carrier) => carrier.id === shipId);
  if (!seed) return { ok: false, shipId, reasons: ["unknown_ship"] };

  const reasons: NavalPositionRejectReason[] = [];
  const add = (reason: NavalPositionRejectReason) => {
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  const statusRaw = pickString(rec, ["status"]);
  const status = NAVAL_POSITION_STATUSES.find((s) => s === statusRaw);

  const evidenceUrl = pickString(rec, ["evidenceUrl", "evidence_url"]);
  let isHttps = false;
  try {
    const parsed = new URL(evidenceUrl);
    isHttps = parsed.protocol === "https:" && parsed.hostname.length > 0;
  } catch {
    isHttps = false;
  }
  if (!isHttps) add("evidence_url_not_https");

  const lat = pickNumber(rec, ["lat"]);
  const lng = pickNumber(rec, ["lng"]);
  const asOf = pickString(rec, ["asOf", "as_of"]);

  // 기존 3요소 검증기 재사용 — URL · asOf · 좌표(범위 · (0,0) 제외) · 출처 등급
  const evidence = validateNavalEvidence(
    {
      evidenceUrl: isHttps ? evidenceUrl : null,
      asOf,
      lat,
      lng,
      country: seed.foreign.country,
    },
    now,
  );
  if (evidence.missingFields.includes("sourceUrl")) add("evidence_url_not_https");
  if (evidence.missingFields.includes("asOf")) add("invalid_as_of");
  if (evidence.missingFields.includes("coordinates")) add("invalid_coordinates");
  if (evidence.sourceTier === "unverified") add("unverified_source");

  const providedTier = pickString(rec, ["sourceTier", "source_tier"]).toLowerCase();
  if (providedTier) {
    const known = (NAVAL_OVERRIDE_TIERS as readonly string[]).includes(providedTier);
    if (!known || providedTier !== evidence.sourceTier) add("source_tier_mismatch");
  }

  const locationKo = pickString(rec, ["locationKo", "location_ko"]);
  const locationEn = pickString(rec, ["locationEn", "location_en"]);
  const statusLabelKo = pickString(rec, ["statusLabelKo", "status_label_ko"]);
  const statusLabelEn = pickString(rec, ["statusLabelEn", "status_label_en"]);
  const noteKo = pickString(rec, ["noteKo", "note_ko"]);

  if (!locationKo || !locationEn) add("missing_location");
  if (!statusLabelKo || !statusLabelEn) add("missing_status_label");

  for (const [value, limit] of [
    [locationKo, NAVAL_OVERRIDE_TEXT_MAX],
    [locationEn, NAVAL_OVERRIDE_TEXT_MAX],
    [statusLabelKo, NAVAL_OVERRIDE_TEXT_MAX],
    [statusLabelEn, NAVAL_OVERRIDE_TEXT_MAX],
    [noteKo, NAVAL_OVERRIDE_NOTE_MAX],
  ] as const) {
    if (value.length > limit || CONTROL_RE.test(value)) add("invalid_text");
  }

  // 시드보다 오래된 확인일은 시드를 되돌리므로 거부한다 (날짜 부분 비교)
  if (!reasons.includes("invalid_as_of")) {
    const seedDate = navalAsOfDateKey(seed.foreign.asOf);
    const asOfDate = navalAsOfDateKey(asOf);
    if (seedDate && asOfDate && asOfDate < seedDate) add("older_than_seed");
  }

  if (reasons.length > 0 || !status) {
    if (!status) add("invalid_status");
    return { ok: false, shipId, reasons };
  }

  const updatedBy = pickString(rec, ["updatedBy", "updated_by"])
    .replace(CONTROL_RE, "")
    .slice(0, NAVAL_OVERRIDE_UPDATED_BY_MAX);

  return {
    ok: true,
    value: {
      shipId,
      status,
      lat,
      lng,
      locationKo,
      locationEn,
      statusLabelKo,
      statusLabelEn,
      noteKo,
      asOf,
      evidenceUrl,
      sourceTier: evidence.sourceTier as NavalPositionTier,
      updatedBy,
    },
  };
}
