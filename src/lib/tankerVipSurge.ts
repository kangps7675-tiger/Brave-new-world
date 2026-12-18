/**
 * 공중급유기·VIP 정부기 이상 집결 신호.
 *
 * 군용기 피드(`/api/adsb-mil`)에 실려 오는 기체 가운데 급유기와 정부 전용기만 골라
 * 전략 권역별로 몇 대가 떠 있는지 센다. 평소보다 한 권역에 몰린 경우만 남기고,
 * 적은 수나 위치를 모르는 기체는 넘긴다 — 자료가 없으면 빈 목록이다.
 *
 * 임계값은 오탈자·오분류에 취약한 단일 기체 신호를 막으려고 넉넉히 잡았다.
 *  - 급유기 3대 이상
 *  - VIP·정부기 2대 이상
 *  - 합산 4대 이상
 */

export type TankerVipKind = "tanker" | "vip";

export type TankerVipSurgeTrigger = "tankers" | "vip" | "combined";

/**
 * 판정에 쓰는 필드만 받는다. `/api/adsb-mil`의 MilitaryAircraft와 그대로 맞물리고,
 * 테스트에서는 필요한 값만 채워 넣을 수 있다.
 */
export type TankerVipSurgeInput = {
  id?: string;
  hex?: string;
  callsign?: string | null;
  registration?: string | null;
  type?: string | null;
  category?: string | null;
  lat?: number | null;
  lng?: number | null;
  altitude?: number | null;
  onGround?: boolean | null;
  dbFlags?: number | null;
  bellingcatMilitary?: boolean;
};

export type TankerVipContact = {
  id: string;
  hex: string;
  callsign: string | null;
  registration: string | null;
  type: string | null;
  kind: TankerVipKind;
  lat: number;
  lng: number;
  altitude: number | null;
};

export type TankerVipSurgeRegionDef = {
  id: string;
  name: { ko: string; en: string };
  center: { lat: number; lng: number };
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

export type TankerVipSurge = {
  regionId: string;
  regionName: { ko: string; en: string };
  center: { lat: number; lng: number };
  tankerCount: number;
  vipCount: number;
  totalCount: number;
  triggers: TankerVipSurgeTrigger[];
  aircraft: TankerVipContact[];
};

export const TANKER_VIP_SURGE_THRESHOLDS = {
  tankers: 3,
  vip: 2,
  combined: 4,
} as const;

/**
 * 전략 권역 — 지도에서 거리 이름으로 부르는 넓은 상자다.
 *
 * 미국 본토처럼 급유기가 늘 떠 있는 곳은 넣지 않았다. 여기 있는 권역에서만 집결을 본다.
 * 위도 상한은 열린 구간([min, max))이라 서로 맞닿은 권역의 경계가 겹치지 않는다.
 * 순서가 곧 우선순위다.
 */
export const TANKER_VIP_SURGE_REGIONS: readonly TankerVipSurgeRegionDef[] = [
  {
    id: "gulf",
    name: { ko: "중동·걸프", en: "Persian Gulf" },
    center: { lat: 26.5, lng: 54 },
    minLat: 22,
    maxLat: 32,
    minLng: 46,
    maxLng: 62,
  },
  {
    id: "red-sea",
    name: { ko: "홍해·아덴만", en: "Red Sea / Gulf of Aden" },
    center: { lat: 16.5, lng: 41.5 },
    minLat: 11,
    maxLat: 30,
    minLng: 32,
    maxLng: 44,
  },
  {
    id: "east-med",
    name: { ko: "동지중해", en: "Eastern Mediterranean" },
    center: { lat: 34, lng: 30.5 },
    minLat: 30,
    maxLat: 38,
    minLng: 20,
    maxLng: 38,
  },
  {
    id: "black-sea",
    name: { ko: "동유럽·흑해", en: "Eastern Europe / Black Sea" },
    center: { lat: 47, lng: 33 },
    minLat: 40,
    maxLat: 54,
    minLng: 14,
    maxLng: 46,
  },
  {
    id: "korea",
    name: { ko: "한반도", en: "Korean Peninsula" },
    center: { lat: 37.5, lng: 127.5 },
    minLat: 32,
    maxLat: 44,
    minLng: 121,
    maxLng: 134,
  },
  {
    id: "okinawa",
    name: { ko: "오키나와·대만해협", en: "Okinawa / Taiwan Strait" },
    center: { lat: 25.5, lng: 124.5 },
    minLat: 18,
    maxLat: 32,
    minLng: 116,
    maxLng: 136,
  },
  {
    id: "guam",
    name: { ko: "괌·마리아나", en: "Guam / Marianas" },
    center: { lat: 13.5, lng: 144.8 },
    minLat: 10,
    maxLat: 18,
    minLng: 140,
    maxLng: 150,
  },
];

function normType(value: string | null | undefined): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function normCallsign(value: string | null | undefined): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** 급유기 기종 — KC-135/KC-46/KC-10/KC-767/KC-130/KC-30/KC-330, K35R, IL-78, MRTT */
const TANKER_TYPE =
  /^(KC\d|K35|KE3|IL78|MIL78|A330MRT|MRTT)/;

/**
 * A330 MRTT는 ADS-B에서 A332·A333로 찍히는 일이 잦다. 기존 분류기(milAircraftKind)도
 * A330 계열을 급유기로 본다. 다만 정부 전용 A330(VIP 콜사인)은 아래 VIP 규칙을 먼저 본다.
 */
const A330_FAMILY_TYPE = /^A33[0-9]/;

/**
 * 급유기 전용 콜사인으로 널리 쓰이는 이름과 동맹 MRTT 콜사인.
 * RRR(영국 공군)·ASY(호주 공군)·NATO 같은 운용사 콜사인은 수송기도 함께 쓰므로
 * 여기 넣지 않는다. 그 둘은 A330 계열 기종일 때만 급유기로 본다.
 */
const TANKER_CALLSIGN = /^(LAGR|NCHO|GOLD|BLUE|SHELL|TEXAN|QID|HOBO|TARTAN|MMF)\d{0,4}$/;

/** 콜사인만으로 급유기를 골라낼 때 전투기·헬기·폭격기·조기경보기를 잘못 덮지 않게 막는다. */
const COMBAT_OR_ROTOR_TYPE =
  /^(F1[0-9]|F2[0-9]|F3[0-9]|F4|F5|F14|F15|F16|F18|F22|F35|FA18|A10|A4|A6|A7|SU[0-9]|MIG|J[0-9]|AH|UH|CH|MH|HH|SH|H60|H64|H47|B1|B2|B52|E3|E2|E7|RQ|MQ|U2)/;

/** 지도자·정부 전용기 콜사인 — 미 공군 VIP(SAM·EXEC·AF1/2)와 일부 정부 항공대 */
const VIP_CALLSIGN =
  /^(SAM\d{0,4}|EXEC\d{0,4}|AF[12]|ZABEEL\d{0,3}|QAF\d{0,4}|JATAYU\d{0,3})$/;

/** 정부 전용기 기종 — VC-25(에어포스원), C-32, C-40, C-37, E-4B */
const VIP_TYPE = /^(VC25|C32|C40|C37|E4[AB]?)/;

/** 민간 비즈니스기로도 많이 쓰는 기체 — 군·정부 등록(dbFlags)일 때만 VIP로 센다. */
const GOV_BIZJET_TYPE = /^(GLF5|G550)/;

function normReg(value: string | null | undefined): string {
  return (value || "").trim().toUpperCase();
}

function hasMilitaryFlag(ac: TankerVipSurgeInput): boolean {
  if (ac.bellingcatMilitary === true) return true;
  if (ac.dbFlags == null) return false;
  const flags = Number(ac.dbFlags);
  return Number.isFinite(flags) && (flags & 1) === 1;
}

function isMilitaryRegistered(ac: TankerVipSurgeInput): boolean {
  if (hasMilitaryFlag(ac)) return true;
  // 미군 꼬리 번호 형식(예: 09-0540)
  return /^\d{2}-\d{4}$/.test(normReg(ac.registration));
}

/**
 * 기체 한 대가 급유기인지 VIP·정부기인지 가린다.
 * 어느 쪽도 아니면 null.
 */
export function classifyTankerVip(
  aircraft: Pick<
    TankerVipSurgeInput,
    "type" | "callsign" | "registration" | "dbFlags" | "bellingcatMilitary"
  >,
): TankerVipKind | null {
  const type = normType(aircraft.type);
  const call = normCallsign(aircraft.callsign);

  // 1) 확실한 급유기 기종
  if (TANKER_TYPE.test(type)) return "tanker";

  // 2) 정부·VIP 콜사인과 전용기 기종
  if (VIP_CALLSIGN.test(call)) return "vip";
  if (VIP_TYPE.test(type)) return "vip";
  if (GOV_BIZJET_TYPE.test(type) && isMilitaryRegistered(aircraft)) return "vip";

  // 3) A330 계열 — 정부 전용기 콜사인을 먼저 걸렀으므로 남은 것은 MRTT로 본다
  if (A330_FAMILY_TYPE.test(type)) return "tanker";

  // 4) 기종이 비었거나 급유기·수송기인데 콜사인이 급유기 이름이면 급유기로 센다
  if (TANKER_CALLSIGN.test(call) && !COMBAT_OR_ROTOR_TYPE.test(type)) return "tanker";

  return null;
}

export function regionForPoint(lat: number, lng: number): TankerVipSurgeRegionDef | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  for (const region of TANKER_VIP_SURGE_REGIONS) {
    if (
      lat >= region.minLat &&
      lat < region.maxLat &&
      lng >= region.minLng &&
      lng < region.maxLng
    ) {
      return region;
    }
  }
  return null;
}

function isValidCoordinate(ac: TankerVipSurgeInput): boolean {
  const lat = ac.lat;
  const lng = ac.lng;
  if (typeof lat !== "number" || typeof lng !== "number") return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  // 좌표 없이 0,0으로 채워진 행은 위치를 모르는 것으로 본다
  if (lat === 0 && lng === 0) return false;
  return true;
}

function isAirborne(ac: TankerVipSurgeInput): boolean {
  if (ac.onGround === true) return false;
  if (typeof ac.altitude === "number" && Number.isFinite(ac.altitude) && ac.altitude <= 0) {
    return false;
  }
  return true;
}

function contactLabel(a: TankerVipContact, b: TankerVipContact): number {
  const an = a.callsign || a.registration || a.hex;
  const bn = b.callsign || b.registration || b.hex;
  return an.localeCompare(bn);
}

function toContact(ac: TankerVipSurgeInput, kind: TankerVipKind): TankerVipContact {
  const hex = (ac.hex || ac.id || "").toLowerCase();
  return {
    id: ac.id || hex,
    hex,
    callsign: ac.callsign?.trim() || null,
    registration: ac.registration?.trim() || null,
    type: ac.type?.trim() || null,
    kind,
    lat: ac.lat as number,
    lng: ac.lng as number,
    altitude: typeof ac.altitude === "number" && Number.isFinite(ac.altitude) ? ac.altitude : null,
  };
}

/**
 * 현재 목록에서 권역별 집결만 뽑는다.
 * 위치가 없거나 지상에 있거나 급유기·VIP가 아닌 기체는 세지 않는다.
 * 임계값에 못 미치는 권역과 자료가 빈 경우는 빈 배열이다.
 */
export function detectTankerVipSurges(
  aircraft: readonly TankerVipSurgeInput[] | null | undefined,
): TankerVipSurge[] {
  if (!Array.isArray(aircraft) || aircraft.length === 0) return [];

  type Bucket = {
    region: TankerVipSurgeRegionDef;
    tankers: TankerVipContact[];
    vips: TankerVipContact[];
  };
  const buckets = new Map<string, Bucket>();
  const seen = new Set<string>();

  for (const ac of aircraft) {
    if (!ac) continue;
    if (!isValidCoordinate(ac) || !isAirborne(ac)) continue;
    const kind = classifyTankerVip(ac);
    if (!kind) continue;
    const region = regionForPoint(ac.lat as number, ac.lng as number);
    if (!region) continue;

    const key = (ac.hex || ac.id || "").toLowerCase();
    if (key) {
      if (seen.has(key)) continue;
      seen.add(key);
    }

    const contact = toContact(ac, kind);
    let bucket = buckets.get(region.id);
    if (!bucket) {
      bucket = { region, tankers: [], vips: [] };
      buckets.set(region.id, bucket);
    }
    if (kind === "tanker") bucket.tankers.push(contact);
    else bucket.vips.push(contact);
  }

  const regionOrder = new Map(TANKER_VIP_SURGE_REGIONS.map((r, i) => [r.id, i]));
  const out: TankerVipSurge[] = [];

  for (const bucket of buckets.values()) {
    const tankerCount = bucket.tankers.length;
    const vipCount = bucket.vips.length;
    const totalCount = tankerCount + vipCount;
    const triggers: TankerVipSurgeTrigger[] = [];
    if (tankerCount >= TANKER_VIP_SURGE_THRESHOLDS.tankers) triggers.push("tankers");
    if (vipCount >= TANKER_VIP_SURGE_THRESHOLDS.vip) triggers.push("vip");
    if (totalCount >= TANKER_VIP_SURGE_THRESHOLDS.combined) triggers.push("combined");
    if (triggers.length === 0) continue;

    out.push({
      regionId: bucket.region.id,
      regionName: bucket.region.name,
      center: bucket.region.center,
      tankerCount,
      vipCount,
      totalCount,
      triggers,
      aircraft: [...bucket.tankers.sort(contactLabel), ...bucket.vips.sort(contactLabel)],
    });
  }

  out.sort(
    (a, b) =>
      b.totalCount - a.totalCount ||
      b.tankerCount - a.tankerCount ||
      b.vipCount - a.vipCount ||
      (regionOrder.get(a.regionId) ?? 99) - (regionOrder.get(b.regionId) ?? 99),
  );
  return out;
}

/** 목록이 내용상 같은지 — 폴링마다 같은 신호로 다시 그리지 않게 비교한다. */
export function sameTankerVipSurgeList(
  a: readonly TankerVipSurge[],
  b: readonly TankerVipSurge[],
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]!;
    const y = b[i]!;
    if (
      x.regionId !== y.regionId ||
      x.tankerCount !== y.tankerCount ||
      x.vipCount !== y.vipCount ||
      x.triggers.length !== y.triggers.length ||
      x.aircraft.length !== y.aircraft.length
    ) {
      return false;
    }
    for (let t = 0; t < x.triggers.length; t += 1) {
      if (x.triggers[t] !== y.triggers[t]) return false;
    }
    for (let j = 0; j < x.aircraft.length; j += 1) {
      const p = x.aircraft[j]!;
      const q = y.aircraft[j]!;
      if (
        p.hex !== q.hex ||
        p.kind !== q.kind ||
        p.callsign !== q.callsign ||
        p.type !== q.type
      ) {
        return false;
      }
    }
  }
  return true;
}
