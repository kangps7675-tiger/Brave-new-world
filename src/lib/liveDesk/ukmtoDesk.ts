/**
 * 시그널 데스크 UKMTO 탭 — 상선 피습·나포·의심활동 공식 경보(`/api/ukmto`).
 *
 * - 지구본(`GlobeDashboard`)이 이미 받아 둔 UKMTO 목록이 있으면 그대로 prop으로 받아 쓴다(중복 폴링 없음).
 * - 없을 때(레이어 꺼짐·폰)만 이 파일의 `loadUkmtoDeskIncidents()`로 가볍게 한 번 조회한다.
 *   `/api/ukmto`가 `s-maxage=45`라 같은 45초 동안은 기억한 응답을 되쓴다.
 * - 행 표시에 필요한 라벨(사건 유형 한글명·해역명)은 기존 `ukmtoHatch` 유틸을 그대로 재사용한다.
 *   (`Gulf of 오만` 같은 반한글 깨짐이 여기서 새로 생기지 않게)
 */

import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import { localizeUkmtoIncidentType, localizeUkmtoPlaceText } from "@/lib/ukmtoHatch";
import { realVesselName } from "@/lib/incidentStack/shipText";

export const UKMTO_DESK_GUIDE = {
  ko: "UKMTO 상선 피습·나포·의심활동 (공식 경보)",
  en: "UKMTO merchant vessel attacks, seizures & suspicious activity",
} as const;

export const UKMTO_DESK_EMPTY = {
  ko: "현재 집계된 UKMTO 선박 피격·경보가 없습니다.",
  en: "No UKMTO vessel attacks or alerts are currently collected.",
} as const;

export const UKMTO_DESK_ERROR = {
  ko: "UKMTO 경보를 불러오지 못했습니다. 잠시 후 다시 확인하세요.",
  en: "Could not load UKMTO alerts. Check again shortly.",
} as const;

/**
 * Flash(새 경보 동의 창·위쪽 속보 배너)는 이 시간 안에 일어난 사건에만 선다(2026-12-25, 필성 지시).
 * 원천이 묵은 사건을 늦게 올리거나 번호를 고쳐 다시 올려도 「새 경보」로 울리지 않게 한다. 시작값이다.
 */
export const UKMTO_FLASH_MAX_AGE_MS = 12 * 60 * 60 * 1000;

/** 시그널 UKMTO 탭에 적재하는 기간·건수. 기간 안 건이 없으면 가장 최근 몇 건만 둔다. 시작값이다. */
export const UKMTO_DESK_WINDOW_MS = 14 * 24 * 60 * 60 * 1000;
export const UKMTO_DESK_MAX_ROWS = 30;
export const UKMTO_DESK_FALLBACK_ROWS = 5;

/** 「전체」 탭 맨 위에 먼저 보여 줄 UKMTO 최신 건수 */
export const UKMTO_ALL_TOP_LIMIT = 3;

/** 신호색 — 공격·피격 #ef4444 / 의심·접근 #f59e0b / 권고·기타 #38bdf8 */
export type UkmtoDeskTone = "attack" | "warn" | "info";

export const UKMTO_DESK_TONE: Record<UkmtoDeskTone, { color: string; border: string; bg: string; ko: string; en: string }> = {
  attack: { color: "#ef4444", border: "rgba(239,68,68,0.6)", bg: "rgba(239,68,68,0.12)", ko: "공격·피격", en: "Attack" },
  warn: { color: "#f59e0b", border: "rgba(245,158,11,0.55)", bg: "rgba(245,158,11,0.12)", ko: "의심·접근", en: "Suspicious" },
  info: { color: "#38bdf8", border: "rgba(56,189,248,0.55)", bg: "rgba(56,189,248,0.10)", ko: "권고·기타", en: "Advisory" },
};

const ATTACK_TYPES = new Set([
  "Attack",
  "Hijack",
  "Boarding",
  "Attempted Boarding",
  "Fired Upon",
  "Kidnap",
  "Piracy",
  "Robbery",
  "Theft",
  "Sea Robbery",
]);
const WARN_TYPES = new Set(["Suspicious Activity", "Approach"]);

export function ukmtoDeskTone(typeName: string | null | undefined): UkmtoDeskTone {
  const t = (typeName ?? "").trim().replace(/\s+/g, " ");
  if (!t) return "info";
  if (ATTACK_TYPES.has(t)) return "attack";
  if (WARN_TYPES.has(t)) return "warn";
  if (/attack|hijack|boarding|fired|kidnap|piracy|robbery|theft/i.test(t)) return "attack";
  if (/suspicious|approach/i.test(t)) return "warn";
  return "info";
}

const VESSEL_TYPE_KO: Record<string, string> = {
  tanker: "유조선",
  cargo: "화물선",
  "container ship": "컨테이너선",
  container: "컨테이너선",
  "bulk carrier": "벌크선",
  bulk: "벌크선",
  merchant: "상선",
  "lng tanker": "LNG 운반선",
  fishing: "어선",
  yacht: "요트",
  tug: "예인선",
};

export function localizeUkmtoVesselType(typeName: string | null | undefined, lang: "ko" | "en"): string | null {
  const raw = typeName?.trim();
  if (!raw) return null;
  if (lang === "en") return raw;
  return VESSEL_TYPE_KO[raw.toLowerCase()] ?? raw;
}

/**
 * UKMTO가 적은 UTC 시각을 epoch ms로.
 * - `2026-12-19` 같은 날짜만 있으면 UTC 자정으로 본다.
 * - 시간이 있는데 시간대 표기가 없으면 원천 표기(UTC)대로 `Z`를 붙인다 — 기기 시간대(KST)로 9시간 밀리지 않게.
 */
export function parseUkmtoUtcMs(raw: string | null | undefined): number | null {
  const s = raw?.trim();
  if (!s) return null;
  let iso = s;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) iso = `${s}T00:00:00Z`;
  else if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(s) && !/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(s)) {
    iso = `${s.replace(" ", "T")}Z`;
  }
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

/** 발생 시각(UTC) — 없으면 발표·최초 포착 시각으로 대신한다 */
export function ukmtoDeskAtMs(incident: UkmtoIncidentPoint): number | null {
  return (
    parseUkmtoUtcMs(incident.utcDateOfIncident) ??
    parseUkmtoUtcMs(incident.utcDateCreated) ??
    parseUkmtoUtcMs(incident.firstSeenAt)
  );
}

/** 최신 사건 순(`utcDateOfIncident` desc). 발생 시각이 없는 건은 뒤로 보낸다. */
export function sortUkmtoForDesk(incidents: readonly UkmtoIncidentPoint[]): UkmtoIncidentPoint[] {
  const msOf = (i: UkmtoIncidentPoint) => parseUkmtoUtcMs(i.utcDateOfIncident) ?? -Infinity;
  return incidents
    .filter((i): i is UkmtoIncidentPoint => Boolean(i) && typeof i.id === "string")
    .slice()
    .sort((a, b) => {
      const am = msOf(a);
      const bm = msOf(b);
      if (am !== bm) {
        if (am === -Infinity) return 1;
        if (bm === -Infinity) return -1;
        return bm - am;
      }
      const at = ukmtoDeskAtMs(a) ?? -Infinity;
      const bt = ukmtoDeskAtMs(b) ?? -Infinity;
      if (at !== bt) {
        if (at === -Infinity) return 1;
        if (bt === -Infinity) return -1;
        return bt - at;
      }
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
}

/** 사건이 maxAgeMs 안에 일어났는가. 발생 시각을 모르면 false(최신이라고 단정하지 않는다) */
export function isUkmtoFresh(
  incident: UkmtoIncidentPoint,
  nowMs: number = Date.now(),
  maxAgeMs: number = UKMTO_FLASH_MAX_AGE_MS,
): boolean {
  const at = parseUkmtoUtcMs(incident.utcDateOfIncident) ?? ukmtoDeskAtMs(incident);
  if (at == null) return false;
  const age = nowMs - at;
  return age <= maxAgeMs;
}

/**
 * 시그널 UKMTO 탭에 올릴 사건 — 최신순, 최근 14일 안만 최대 30건.
 * 기간 안에 하나도 없으면 가장 최근 5건만 둔다(빈 탭 대신, 날짜는 행에 그대로 나온다).
 */
export function selectLatestUkmtoForDesk(
  incidents: readonly UkmtoIncidentPoint[],
  nowMs: number = Date.now(),
): UkmtoIncidentPoint[] {
  const sorted = sortUkmtoForDesk(incidents);
  const recent = sorted.filter((i) => isUkmtoFresh(i, nowMs, UKMTO_DESK_WINDOW_MS));
  if (recent.length > 0) return recent.slice(0, UKMTO_DESK_MAX_ROWS);
  return sorted.slice(0, UKMTO_DESK_FALLBACK_ROWS);
}

/**
 * UKMTO 원문(detail)에서 확인되는 사실만 짧은 한국어 항목으로 뽑는다.
 *
 * 번역 API를 부르지 않는다 — 유료 번역 과금 뒤 자동 대량 번역은 막았고, 여기서는 원문에 실제로 적힌
 * UKMTO 상용 문구만 규칙으로 알아본다. 문장이 없으면 항목을 만들지 않는다(지어내지 않는다).
 * 결과는 「승무원 전원 안전 · 정체불명 발사체에 피격 · 화재 진화됨 · 환경 영향 보고 없음」 같은 한 줄이다.
 * 항목 순서: 인명·승무원(10) → 사건 핵심(20) → 화재(30) → 손상·상태(40) → 환경(50).
 */
export const UKMTO_KO_DIGEST_MAX = 4;

const KO_COUNT_WORD: Record<string, string> = { two: "2", three: "3", four: "4", five: "5", six: "6" };

function projectileCountKo(token: string | undefined): string {
  if (!token) return "";
  const t = token.trim().toLowerCase();
  const n = KO_COUNT_WORD[t] ?? (/^\d+$/.test(t) ? t : null);
  return n ? ` ${n}발` : "";
}

export function buildUkmtoKoDigest(detail: string | null | undefined): string | null {
  const text = (detail ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const facts: Array<{ order: number; text: string }> = [];
  const add = (order: number, label: string) => {
    if (!facts.some((f) => f.text === label)) facts.push({ order, text: label });
  };

  /* ── 인명·승무원 ─────────────────────────────────────────── */
  const injured = text.match(/\b(\d+)\s+(?:crew(?:\s+members?)?\s+)?(?:are\s+|were\s+)?injured\b/i);
  if (injured) add(10, `승무원 ${injured[1]}명 부상`);
  const missing = text.match(/\b(\d+)\s+crew(?:\s+members?)?\s+(?:are\s+still\s+|reported\s+as\s+|are\s+)?missing\b/i);
  if (missing) add(11, `승무원 ${missing[1]}명 실종`);
  if (/multiple casualties/i.test(text)) add(12, "다수 사상자 발생");
  const noCasualties =
    /\bthere (?:are|have been) no (?:reported )?casualties\b/i.test(text) ||
    /\bno (?:reported )?casualties\b/i.test(text) ||
    /\bno reports? of injur(?:y|ies)\b/i.test(text);
  if (noCasualties) add(13, "인명 피해 보고 없음");
  if (/\bstatus of the crew is unconfirmed\b/i.test(text)) add(14, "승무원 상태 미확인");
  const crewSafe =
    /\b(?:all )?crew (?:are|is) safe\b/i.test(text) ||
    /\bcrew have been reported (?:as )?safe\b/i.test(text) ||
    /\bcrew (?:have been )?reported (?:as )?safe\b/i.test(text) ||
    /\b(?:all )?crew (?:are )?accounted for\b/i.test(text) ||
    /\ball crew accounted for\b/i.test(text);
  if (crewSafe) add(15, /\ball crew\b/i.test(text) ? "승무원 전원 안전" : "승무원 안전 확인");
  if (/\b(?:master and crew|crew) have regained control\b/i.test(text)) add(16, "선원 통제권 회복");
  if (/\bno longer any unauthori[sz]ed persons onboard\b/i.test(text)) add(17, "무단 승선자 없음");

  /* ── 사건 핵심 ───────────────────────────────────────────── */
  const struckByProjectile = text.match(
    /\bstruck\b[^.]{0,60}?\bby (two|three|four|five|\d+)?\s*(?:an?\s+)?(?:unknown|unidentified)\s+(?:projectile|object)s?/i,
  );
  if (struckByProjectile) add(20, `정체불명 발사체${projectileCountKo(struckByProjectile[1])}에 피격`);
  if (/\bdebris from (?:unknown|unidentified) projectiles?/i.test(text)) add(21, "정체불명 발사체 파편 낙하");
  if (/\b(?:tanker|vessel)\s+(?:was|has)\s+not\s+(?:been\s+)?struck\b/i.test(text)) add(22, "선박은 피격되지 않음");
  if (/\b(?:impact|struck)\b[^.]{0,60}\btug\b|\btug attached to the vessel\b/i.test(text)) add(23, "예인선이 충격 받음");
  if (/\b(?:hitting|hit|struck)[^.]{0,20}\bmines?\b|\bmines?\b[^.]{0,20}\b(?:hit|struck)\b/i.test(text)) add(24, "기뢰 피해");

  /* ── 화재 ───────────────────────────────────────────────── */
  const fireExtinguished = /\bfire\b[^.]{0,60}\b(?:has been|has since been|was|is|that has been|which has been)\s+extinguished\b/i.test(text);
  const engineRoomFire = /\bfire\b[^.]{0,40}\bengine room\b|\bengine room\b[^.]{0,20}\bfire\b/i.test(text);
  if (fireExtinguished) add(30, "화재 진화됨");
  if (engineRoomFire) add(31, "기관실 화재");
  if (/\b(?:remains|is|was)\s+(?:still\s+)?on fire\b/i.test(text)) add(32, "화재 지속");
  if (!fireExtinguished && !engineRoomFire && !/\b(?:remains|is|was)\s+(?:still\s+)?on fire\b/i.test(text) && /\bfire\b/i.test(text)) {
    add(33, "화재 발생");
  }

  /* ── 손상·상태 ───────────────────────────────────────────── */
  const engineRoomDamage = /\bdamage\s+to the engine room\b/i.test(text);
  const bridgeDamage = /\bdamage\b[^.]{0,50}\bbridge\b/i.test(text);
  if (engineRoomDamage) add(40, "기관실 손상");
  if (bridgeDamage) add(41, "함교 손상");
  if (!engineRoomDamage && !bridgeDamage) {
    if (/\bno significant damage\b/i.test(text)) add(42, "큰 손상 없음");
    else if (/\bminor damage\b/i.test(text)) add(42, "경미한 손상");
    else if (/\bconsiderable damage\b/i.test(text)) add(42, "큰 손상");
  }
  if (/\bdamage assessment is ongoing\b/i.test(text)) add(43, "피해 규모 확인 중");
  const combinedUnknown = /\bdamage assessment\b[^.]{0,80}\benvironmental\b[^.]{0,80}\bunknown\b|\benvironmental\b[^.]{0,80}\bdamage assessment\b[^.]{0,80}\bunknown\b/i.test(text);
  if (combinedUnknown) add(44, "피해 규모·환경 영향 미확인");
  if (/\bnot sunk\b/i.test(text)) add(45, "침몰하지 않음");
  if (/\bremains operational\b/i.test(text)) add(46, "운항 가능");
  if (/\bremained under its own power\b/i.test(text)) add(47, "자력 항해 계속");
  if (/\bstatus of the vessel is unconfirmed\b/i.test(text)) add(48, "선박 상태 미확인");

  /* ── 환경 ───────────────────────────────────────────────── */
  const noEnv = /\bno (?:report of |reports of |reported )?(?:casualties or )?environmental (?:impact|damage)/i.test(text);
  if (noEnv) add(50, "환경 영향 보고 없음");
  if (!combinedUnknown && /\benvironmental (?:impact|damage) (?:is|are) unknown\b/i.test(text)) {
    add(51, "환경 영향 미확인");
  }

  if (facts.length === 0) return null;
  return facts
    .sort((a, b) => a.order - b.order)
    .slice(0, UKMTO_KO_DIGEST_MAX)
    .map((f) => f.text)
    .join(" · ");
}

export type UkmtoDeskRow = {
  id: string;
  incident: UkmtoIncidentPoint;
  /** 발생 시각(UTC) epoch ms — 없으면 null */
  at: number | null;
  tone: UkmtoDeskTone;
  typeLabel: string;
  placeLabel: string;
  title: string;
  vesselLabel: string | null;
  incidentNo: string | null;
  detail: string | null;
  /** 한국어 1줄 요약 — UKMTO 원문 문장에서 확인되는 사실만 모은 것. 만들 수 없으면 null */
  summaryKo: string | null;
  /** 지도에 찍을 수 있는 좌표 — `pinHidden`이면 null */
  coords: { lat: number; lng: number } | null;
  /** 원천이 육지에 잘못 찍어 해상 좌표를 복원한 건 */
  coordRepaired: boolean;
};

export function buildUkmtoDeskRow(incident: UkmtoIncidentPoint, lang: "ko" | "en"): UkmtoDeskRow {
  const placeRaw = incident.place?.trim() || incident.region?.trim() || "";
  const placeLabel = localizeUkmtoPlaceText(placeRaw, lang) || (lang === "en" ? "Reported location" : "보고 위치");
  const typeLabel = localizeUkmtoIncidentType(incident.incidentTypeName, lang);
  const title = lang === "en" ? `${typeLabel} · ${placeLabel}` : `${placeLabel} ${typeLabel}`;

  const vesselType = localizeUkmtoVesselType(incident.vesselType, lang);
  const vesselName = realVesselName(incident.vesselName);
  const vesselLabel = [vesselType, vesselName].filter((v): v is string => Boolean(v)).join(" · ") || null;

  const n = incident.incidentNumber;
  const incidentNo = typeof n === "number" && Number.isFinite(n) ? String(n) : null;
  const detail = incident.detail?.trim() || null;
  const summaryKo = buildUkmtoKoDigest(detail);

  const finiteCoords = Number.isFinite(incident.lat) && Number.isFinite(incident.lng);
  const coords = !incident.pinHidden && finiteCoords ? { lat: incident.lat, lng: incident.lng } : null;

  return {
    id: incident.id,
    incident,
    at: ukmtoDeskAtMs(incident),
    tone: ukmtoDeskTone(incident.incidentTypeName),
    typeLabel,
    placeLabel,
    title,
    vesselLabel,
    incidentNo,
    detail,
    summaryKo,
    coords,
    coordRepaired: incident.coordRepaired === true,
  };
}

/** UKMTO 탭에 그릴 행 전체 — 최신순 + 한/영 라벨 */
export function buildUkmtoDeskRows(incidents: readonly UkmtoIncidentPoint[], lang: "ko" | "en"): UkmtoDeskRow[] {
  return sortUkmtoForDesk(incidents).map((incident) => buildUkmtoDeskRow(incident, lang));
}

export type UkmtoDeskOpenHandlers = {
  /** UKMTO 행 클릭 — 비행·줌인 뒤 UKMTO 공식 공문 A4. 좌표 판단(비행·즉시 이동·비행 없음)은 이 핸들러가 맡는다 */
  onOpenUkmtoAlertA4?: (incident: UkmtoIncidentPoint) => void;
  onOpenUkmtoBrief?: (incident: UkmtoIncidentPoint) => void;
  onFlyToCoords?: (lat: number, lng: number) => void;
};

/**
 * UKMTO 행 클릭.
 *  - 공문 A4 핸들러가 있으면 좌표 유무와 상관없이 A4 를 연다 — 좌표가 없거나 `pinHidden`이면
 *    비행 없이 공문만, 유효한 좌표면 해역으로 비행·줌인한 뒤 공문을 연다(판단은 openUkmtoAlertA4).
 *  - A4 핸들러가 없을 때는 예전 그대로 — `pinHidden`이거나 좌표가 없으면 아무것도 하지 않는다.
 *  - 기존 해상 경보 브리프가 있으면 그쪽이 지구본 비행까지 맡는다 — onFlyToCoords를 또 부르지 않는다(비행 중복 방지).
 *  - 브리프가 없으면 좌표로만 날아간다.
 */
export function openUkmtoDeskRow(row: UkmtoDeskRow, handlers: UkmtoDeskOpenHandlers): boolean {
  if (handlers.onOpenUkmtoAlertA4) {
    handlers.onOpenUkmtoAlertA4(row.incident);
    return true;
  }
  if (!row.coords) return false;
  if (handlers.onOpenUkmtoBrief) {
    handlers.onOpenUkmtoBrief(row.incident);
    return true;
  }
  if (handlers.onFlyToCoords) {
    handlers.onFlyToCoords(row.coords.lat, row.coords.lng);
    return true;
  }
  return false;
}

/**
 * 시그널 데스크 속보 항목 id `ukmto:<id>` → UKMTO 원본 사건.
 * 매칭되는 원본이 없으면 null — 부르는 쪽은 기존 양피지 사건 파일(ParchmentDossier)로 연다.
 */
export function findUkmtoIncidentForDeskItemId(
  id: string,
  incidents: readonly UkmtoIncidentPoint[] | null | undefined,
): UkmtoIncidentPoint | null {
  if (!id.startsWith("ukmto:") || !incidents || incidents.length === 0) return null;
  const rawId = id.slice("ukmto:".length);
  if (!rawId) return null;
  return incidents.find((i) => i && String(i.id) === rawId) ?? null;
}

/* ── 가벼운 단발 조회(폴백) ─────────────────────────────────────────────
 * 지구본이 이미 받아 둔 목록이 있으면 쓰지 않는다. 레이어가 꺼져 있거나 폰일 때만 탭을 열 때 한 번.
 * 응답(또는 실패)을 45초 기억하고, 진행 중 요청은 하나로 합친다. */

const UKMTO_DESK_URL = "/api/ukmto?limit=60";
const UKMTO_DESK_TTL_MS = 45_000;

let deskCache: { at: number; value: UkmtoIncidentPoint[] | null } | null = null;
let deskInflight: Promise<UkmtoIncidentPoint[] | null> | null = null;

export function loadUkmtoDeskIncidents(): Promise<UkmtoIncidentPoint[] | null> {
  if (typeof fetch !== "function") return Promise.resolve(null);
  if (deskCache && Date.now() - deskCache.at < UKMTO_DESK_TTL_MS) return Promise.resolve(deskCache.value);
  if (deskInflight) return deskInflight;
  deskInflight = fetch(UKMTO_DESK_URL, { cache: "default" })
    .then(async (res) => {
      if (!res.ok) return null;
      const payload = (await res.json()) as { incidents?: unknown };
      return Array.isArray(payload?.incidents) ? (payload.incidents as UkmtoIncidentPoint[]) : null;
    })
    .catch(() => null)
    .then((value) => {
      deskCache = { at: Date.now(), value };
      return value;
    })
    .finally(() => {
      deskInflight = null;
    });
  return deskInflight;
}

/** 테스트 전용 — 기억한 응답을 비운다 */
export function __resetUkmtoDeskCacheForTests(): void {
  deskCache = null;
  deskInflight = null;
}
