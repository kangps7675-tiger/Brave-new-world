/**
 * AIS ship type → 지정학(군) / 지경학(민) 분류.
 * ITU-R M.1371 ship and cargo type; MarineTraffic generic: 2/4/6/7/8.
 */

import { lookupDisguisedVessel } from "@/data/disguisedVessels";

export type AisVesselCategory = "military" | "commercial" | "other";

export type AisClassFilter = "military" | "commercial" | "all" | "disguised";

/**
 * 항모 레이어에 안 잡힌 군함의 함종.
 * 선명·헐넘버 휴리스틱 — AIS type 35만으로는 세분 불가.
 */
export type AisMilitaryKind =
  | "destroyer"
  | "frigate"
  | "corvette"
  | "cruiser"
  | "submarine"
  | "amphibious"
  | "carrier"
  | "patrol"
  | "auxiliary"
  | "law-enforcement"
  | "unknown";

const MILITARY_NAME =
  /\b(USS|HMS|HMAS|HMCS|HNLMS|HDMS|HSWMS|FS\s|FGS|ITS\s|ORP\s|ROKS|INS\s|JS\s|KRI\s|BRP\s|BNS\s|PLAN|PLANS|WARSHIP|NAVAL|DESTROYER|FRIGATE|CORVETTE|SUBMARINE|CARRIER|CVN|DDG|FFG|CG\s*\d)\b/i;

/** AIS Type 35 = Military ops; 55 = Law enforcement (군/치안으로 지정학에 포함) */
export function aisGenericClass(shipType: number | null | undefined): number | null {
  if (shipType == null || !Number.isFinite(shipType)) return null;
  return Math.floor(shipType / 10);
}

/** 35차 점검: MMSI가 200000000처럼 비었거나 국가 번호(MID 201~775)가 아니면 실제 함정 식별로 보지 않는다 */
export function isPlausibleMmsi(mmsi: string | number | null | undefined): boolean {
  const m = String(mmsi ?? "").trim();
  if (!/^\d{9}$/.test(m)) return false;
  if (/^(\d)\1{8}$/.test(m) || /^\d0{8}$/.test(m) || m === "123456789") return false;
  const mid = Number(m.slice(0, 3));
  // 0으로 시작하는 해안국·그룹 번호, 8·9로 시작하는 특수 번호는 개별 선박이 아니다
  return mid >= 201 && mid <= 775;
}

export function classifyAisVessel(input: {
  shipType?: number | null;
  shipName?: string | null;
  mmsi?: string | number | null;
}): AisVesselCategory {
  const type = input.shipType ?? null;
  if (input.mmsi != null && !isPlausibleMmsi(input.mmsi)) return "other";
  if (type === 35 || type === 55) return "military";
  const g = aisGenericClass(type);
  // 35차 점검: 이름만으로 군함이라 하는 건 선종이 비었거나 특수선일 때만 — 「HAGLAND CARRIER」(화물선 70)·「PLAN B」(요트 37)가 군함으로 잡혔다
  const nameCanDecide = g === null || g === 0 || g === 1 || g === 5 || g === 9 || (g === 3 && type !== 36 && type !== 37 && type !== 30);
  if (nameCanDecide && input.shipName && MILITARY_NAME.test(input.shipName)) return "military";

  if (g === null) {
    // type 미수신 + 실선명 → 민간 후보(필터에서 commercial과 함께 취급)
    const name = input.shipName?.replace(/\s+/g, "") ?? "";
    return name.length >= 3 ? "commercial" : "other";
  }

  // 2 Fishing · 4 HSC · 6 Passenger · 7 Cargo · 8 Tanker
  if (g === 2 || g === 4 || g === 6 || g === 7 || g === 8) return "commercial";
  // 3x special craft except 35/55 already handled
  if (g === 3) return "other";
  // 9 Other / 0–1 reserved → other
  return "other";
}

/** D1/worker 저장 category와 API class 필터 매칭 (commercial ⊃ other) */
export function matchesStoredAisCategory(
  stored: string | null | undefined,
  requested: "military" | "commercial" | "other" | "all" | undefined,
): boolean {
  if (!requested || requested === "all") return true;
  if (requested === "commercial") return stored === "commercial" || stored === "other";
  return stored === requested;
}

/**
 * 군함 함종 — 비군함이면 null.
 * 우선순위: 잠수함 → 상륙 → 항모 → 순양 → 구축 → 호위 → 초계 → 순찰 → 보급 → 치안 → unknown
 */
export function classifyMilitaryKind(input: {
  shipType?: number | null;
  shipName?: string | null;
}): AisMilitaryKind | null {
  if (classifyAisVessel(input) !== "military") return null;

  if (input.shipType === 55) return "law-enforcement";

  const name = (input.shipName || "").trim();
  if (!name) return "unknown";

  if (
    /\b(SUBMARINE|SUBMARIN)\b/i.test(name) ||
    /\bSSBN\b|\bSSN\b|\bSSK\b|\bSSGN\b/i.test(name) ||
    /\b(SORYU|TAIGEI|VIRGINIA|COLUMBIA|ASTUTE|BARRACUDA)\b/i.test(name)
  ) {
    return "submarine";
  }

  if (
    /\b(LHD|LHA|LPD|LSD|LST|LPH)\b/i.test(name) ||
    /\b(AMPHIBIOUS|ASSAULT\s*SHIP|LANDING\s*SHIP|DOCK\s*LANDING)\b/i.test(name)
  ) {
    return "amphibious";
  }

  if (
    /\b(AIRCRAFT\s*CARRIER|SUPER\s*CARRIER)\b/i.test(name) ||
    /\bCVN[-\s]?\d+\b|\bCVW\b|\bCV[-\s]?\d+\b/i.test(name) ||
    /\b(NIMITZ|FORD|ABRAHAM\s*LINCOLN|GEORGE\s*WASHINGTON|THEODORE\s*ROOSEVELT|RONALD\s*REAGAN|CARL\s*VINSON|HARRY\s*S\.?\s*TRUMAN|JOHN\s*C\.?\s*STENNIS|GEORGE\s*H\.?\s*W\.?\s*BUSH|GERALD\s*R\.?\s*FORD|QUEEN\s*ELIZABETH|CHARLES\s*DE\s*GAULLE|LIAONING|SHANDONG|FUJIAN)\b/i.test(
      name,
    )
  ) {
    return "carrier";
  }

  if (/\b(CRUISER|CGN)\b/i.test(name) || /\bCG[-\s]?\d+\b/i.test(name)) {
    return "cruiser";
  }

  if (
    /\bDESTROYER\b/i.test(name) ||
    /\bDDG\b/i.test(name) ||
    /\bDDG[-\s]?\d+\b/i.test(name) ||
    /\bDD[-\s]?\d+\b/i.test(name) ||
    /\bDDH[-\s]?\d+\b/i.test(name) ||
    /\b(ARLEIGH\s*BURKE|RALPH\s*JOHNSON|SEJONG|KONGO|ATAGO|MAYA|TYPE\s*052|TYPE\s*055|HOBART|DARING|HORIZON|KING\s*SEJONG|CHUNG MUGONG|YULGOK|DAEJOYEONG)\b/i.test(
      name,
    )
  ) {
    return "destroyer";
  }

  if (
    /\bFRIGATE\b/i.test(name) ||
    /\bFFG\b/i.test(name) ||
    /\bFFG[-\s]?\d+\b/i.test(name) ||
    /\bFF[-\s]?\d+\b/i.test(name) ||
    /\bF[-\s]?\d{2,3}\b/i.test(name) ||
    /\b(TYPE\s*054|TYPE\s*26|TYPE\s*31|FREMM|MEKO|INCHEON|DAEGU|CHUNGNAM)\b/i.test(name)
  ) {
    return "frigate";
  }

  if (/\bCORVETTE\b/i.test(name) || /\b(POHANG|GUMDOKSEORI|VISBY|STEREGUSHCHIY)\b/i.test(name)) {
    return "corvette";
  }

  if (
    /\b(PATROL|OPV|COAST\s*GUARD|CUTTER|PCG)\b/i.test(name) ||
    /\bPC[-\s]?\d+\b/i.test(name) ||
    /\bWHEC\b|\bWMSL\b/i.test(name)
  ) {
    return "patrol";
  }

  if (
    /\b(AUXILIARY|REPLENISHMENT|SUPPLY\s*SHIP|OILER|TANKER\s*SHIP)\b/i.test(name) ||
    /\b(T-AO|T-AKE|AOR|AOE|AKR)\b/i.test(name)
  ) {
    return "auxiliary";
  }

  return "unknown";
}

const MILITARY_KIND_LABEL: Record<AisMilitaryKind, { ko: string; en: string }> = {
  destroyer: { ko: "구축함", en: "Destroyer" },
  frigate: { ko: "호위함", en: "Frigate" },
  corvette: { ko: "초계함", en: "Corvette" },
  cruiser: { ko: "순양함", en: "Cruiser" },
  submarine: { ko: "잠수함", en: "Submarine" },
  amphibious: { ko: "상륙함", en: "Amphibious" },
  carrier: { ko: "항공모함", en: "Aircraft carrier" },
  patrol: { ko: "고속정·순찰", en: "Patrol" },
  auxiliary: { ko: "군수지원함", en: "Auxiliary" },
  "law-enforcement": { ko: "해경·치안", en: "Law enforcement" },
  unknown: { ko: "군함(미분류)", en: "Warship (unspecified)" },
};

/** 구축·호위·초계·순양 — 동일 3D(俯視) 표지 */
export const AIS_SURFACE_COMBATANT_KINDS = [
  "destroyer",
  "frigate",
  "corvette",
  "cruiser",
] as const satisfies ReadonlyArray<AisMilitaryKind>;

export type AisSurfaceCombatantKind = (typeof AIS_SURFACE_COMBATANT_KINDS)[number];

export function isAisSurfaceCombatant(
  kind: AisMilitaryKind | null | undefined,
): kind is AisSurfaceCombatantKind {
  return (
    kind === "destroyer" ||
    kind === "frigate" ||
    kind === "corvette" ||
    kind === "cruiser"
  );
}

/**
 * 호위함과 동일한 이지스/스텔스 수상함 실루엣을 쓰는 종류.
 * 잠수함·항모만 제외 — 구축·초계·순양·상륙·순찰·지원·미분류 군함 포함.
 */
export function usesSurfaceCombatantDeckIcon(
  kind: AisMilitaryKind | null | undefined,
): boolean {
  if (!kind) return false;
  if (kind === "submarine" || kind === "carrier") return false;
  return true;
}

/** 옆모습 E/W 표지 — 항모·잠수함은 탑다운 헐 + 침로 회전이라 제외 */
export function isAisAspectHullMarker(kind: AisMilitaryKind | null | undefined): boolean {
  return usesSurfaceCombatantDeckIcon(kind);
}

/**
 * 지구본 AIS 마커에서 숨길 잠수함인가.
 *
 * 미·중·러 3대 핵잠은 공개 확인 72h 레이어(NuclearSubLayer)가 국가별 팔레트로 그린다.
 * AIS로 들어오는 일반 잠수함(국적 미상·중립 팔레트 옆모습 v2)은 국적·핵추진 여부를
 * 확인할 수 없으므로 지구본 symbol 마커로 그리지 않는다.
 */
export function hidesAisSubmarineOnGlobe(vessel: {
  category?: AisVesselCategory | null;
  militaryKind?: AisMilitaryKind | null;
  disguised?: boolean | null;
}): boolean {
  return !vessel.disguised && vessel.category === "military" && vessel.militaryKind === "submarine";
}

export function militaryKindLabel(
  kind: AisMilitaryKind | null | undefined,
  lang: "ko" | "en" = "ko",
): string | null {
  if (!kind) return null;
  return lang === "en" ? MILITARY_KIND_LABEL[kind].en : MILITARY_KIND_LABEL[kind].ko;
}

/** UI 표시용 — 군함이면 함종, 아니면 AIS shipType 라벨 */
export function aisDisplayTypeLabel(
  vessel: {
    category: AisVesselCategory;
    shipTypeLabel?: string | null;
    militaryKind?: AisMilitaryKind | null;
  },
  lang: "ko" | "en" = "ko",
): string | null {
  if (vessel.category === "military") {
    return (
      militaryKindLabel(vessel.militaryKind ?? "unknown", lang) || vessel.shipTypeLabel || null
    );
  }
  return vessel.shipTypeLabel ?? null;
}

export function aisShipTypeLabel(shipType: number | null | undefined): string | null {
  if (shipType == null || !Number.isFinite(shipType)) return null;
  const labels: Record<number, string> = {
    30: "Fishing",
    35: "Military",
    36: "Sailing",
    37: "Pleasure",
    40: "HSC",
    50: "Pilot",
    51: "SAR",
    52: "Tug",
    53: "Port tender",
    55: "Law enforcement",
    60: "Passenger",
    70: "Cargo",
    80: "Tanker",
    90: "Other",
  };
  if (labels[shipType]) return labels[shipType];
  const g = Math.floor(shipType / 10);
  const generic: Record<number, string> = {
    2: "Fishing",
    3: "Special",
    4: "HSC",
    5: "Special",
    6: "Passenger",
    7: "Cargo",
    8: "Tanker",
    9: "Other",
  };
  return generic[g] ?? `Type ${shipType}`;
}

/** 지정학: 군함만. 지경학: 민간. disguised: AIS_Tracker 위장·다크플리트. */
export function matchesAisClassFilter(
  category: AisVesselCategory,
  filter: AisClassFilter,
  disguised?: boolean,
): boolean {
  if (filter === "all") return true;
  if (filter === "disguised") return Boolean(disguised);
  if (filter === "military") return category === "military";
  // commercial: 군용 절대 제외. other만 민간 후보로 포함.
  return category === "commercial" || category === "other";
}

/**
 * 민간 AIS — 마린트래픽식 선종 색 관례(화물 초록·여객 파랑·예인/특수 청록·고속 노랑·레저 자홍·미상 회색).
 * 유조선은 마린트래픽이 빨강이지만 군함(빨강)과 겹쳐 주황으로 둔다. 군함은 실루엣으로도 구분된다.
 */
export function aisCommercialPointColor(shipType: number | null | undefined): string {
  if (shipType == null || !Number.isFinite(shipType)) return "rgba(156, 163, 175, 0.92)"; // 미상 — 회색
  if (shipType === 35 || shipType === 55) return "rgba(248, 113, 113, 0.92)"; // mil/LE fallback
  if (shipType === 36 || shipType === 37) return "rgba(232, 121, 249, 0.92)"; // Pleasure — 자홍
  const g = Math.floor(shipType / 10);
  switch (g) {
    case 8:
      return "rgba(234, 88, 12, 0.94)"; // Tanker — 주황
    case 7:
      return "rgba(74, 222, 128, 0.94)"; // Cargo — 초록
    case 6:
      return "rgba(59, 130, 246, 0.94)"; // Passenger — 파랑
    case 2:
      return "rgba(253, 186, 116, 0.94)"; // Fishing — 연주황
    case 4:
      return "rgba(250, 204, 21, 0.94)"; // HSC — 노랑
    case 3:
      return "rgba(34, 211, 238, 0.94)"; // Tug·Special — 청록
    default:
      return "rgba(156, 163, 175, 0.92)"; // 기타 — 회색
  }
}

/** AIS 군함 HTML 실루엣 공용 — 붉은 채움 */
export const AIS_SURFACE_COMBATANT_FILL = "#ef4444";
/** @deprecated 동일 상수 — 군함 공용 채움 */
export const AIS_WARSHIP_FILL = AIS_SURFACE_COMBATANT_FILL;

/** 줌아웃 MapLibre/Cesium 점용 — 군함 빨강 */
export const AIS_SURFACE_COMBATANT_POINT = "#f87171";
export const AIS_WARSHIP_POINT = AIS_SURFACE_COMBATANT_POINT;

/** 군함 실루엣/포인트 틴트 — 함종 무관, 빨강 통일 */
export function aisMilitaryKindColor(): string {
  return AIS_WARSHIP_FILL;
}

/** MapLibre circle / Cesium — 군함 빨강 */
export function aisMilitaryMapPointColor(): string {
  return AIS_WARSHIP_POINT;
}

export function parseAisClassFilter(raw: string | null): AisClassFilter {
  if (raw === "military" || raw === "commercial" || raw === "all" || raw === "disguised") {
    return raw;
  }
  return "all";
}

/** category / militaryKind / labels 한 번에 (+ AIS_Tracker 위장 매칭) */
export function enrichAisClassification(input: {
  shipType?: number | null;
  shipName?: string | null;
  mmsi?: string | null;
}): {
  category: AisVesselCategory;
  shipTypeLabel: string | null;
  militaryKind: AisMilitaryKind | null;
  disguised: boolean;
  disguisedKind: "arsenal-ship" | "dark-fleet" | null;
} {
  const shipType = input.shipType ?? null;
  const category = classifyAisVessel(input);
  const hit = lookupDisguisedVessel({ mmsi: input.mmsi, shipName: input.shipName });
  return {
    category,
    shipTypeLabel: aisShipTypeLabel(shipType),
    militaryKind: category === "military" ? classifyMilitaryKind(input) : null,
    disguised: hit != null,
    disguisedKind: hit?.kind ?? null,
  };
}
