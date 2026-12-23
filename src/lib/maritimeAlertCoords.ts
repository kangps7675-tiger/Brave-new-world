/**
 * 해양 경보 좌표 보정 — 원천이 좌표를 잘못 적어 육지에 찍히는 핀을 바다로 되돌린다.
 *
 * 2026-12-19 실서버 `/api/ukmto` #248:
 *   place "Northern Arabian Gulf", region "IO"
 *   detail "96NM east of Ras Al Khafji, Saudi Arabia" (실제 ~28.4°N 50.3°E 페르시아만 북부)
 *   그런데 원천 API가 경도를 `50°20'E` 대신 `05°02'20"E`로 적어 `lng 5.0389`를 보냈다 —
 *   알제리 사하라 한가운데에 핀이 찍혔다.
 *
 * 원칙
 *  - 무작정 거르지 않는다. 좌표가 육지(또는 지역 범위 밖)면 `detail`의
 *    "<N>NM <방향> of <지명>"과 `place`로 실제 해상 좌표를 **복원**해 제자리에 찍는다.
 *  - 복원한 좌표는 해수면인지 다시 확인한다(육지 격자).
 *  - 정말 복원이 안 될 때만 지도 핀을 숨긴다(`pinHidden`) — 목록·원문은 그대로 둔다.
 *
 * 육지 격자는 `landMask1deg`(1° 격자, Natural Earth)를 그대로 읽는다.
 */

import { isLandLngLat } from "@/lib/landMask1deg";

/**
 * 육지 판정 — `landMask1deg`(1° 격자, Natural Earth)를 그대로 쓴다.
 * (바다 반사 레이어가 쓰는 0.5° oceanMaskData는 다른 PR이 소유한 아직 main에 없는 파일이라
 *  여기서는 main에 있는 같은 계열 육지 격자를 쓴다.)
 */
export function isMaritimeLandPoint(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return isLandLngLat(lng, lat);
}

/**
 * "명백히 내륙 깊숙한 곳"인가 — 이 점과 주변 8칸이 모두 육지일 때만 참.
 * 연안·항구 바로 앞 좌표는 주변에 바다가 있어 걸리지 않는다(정상 핀을 건드리지 않는다).
 */
export function isDeepInlandPoint(lat: number, lng: number, marginDeg: number = 0.75): boolean {
  if (!isMaritimeLandPoint(lat, lng)) return false;
  const offsets: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  for (const [dx, dy] of offsets) {
    const la = Math.max(-89.5, Math.min(89.5, lat + dy * marginDeg));
    const ln = ((((lng + dx * marginDeg) + 180) % 360) + 360) % 360 - 180;
    if (!isMaritimeLandPoint(la, ln)) return false;
  }
  return true;
}

export type MaritimeAlertCoordInput = {
  lat?: number | null;
  lng?: number | null;
  region?: string | null;
  place?: string | null;
  detail?: string | null;
};

export type MaritimeAlertCoordRepair = {
  lat: number;
  lng: number;
  /** 복원에 쓴 이름(지명 또는 해역) */
  source: string;
};

/** 지명 → 기준 좌표(도). 해안 도시는 (바다가 바라보는) 해안 좌표를 쓴다 */
const PLACE_GAZETTEER: Record<string, [number, number]> = {
  "ras al khafji": [28.43, 48.53],
  "al khafji": [28.43, 48.53],
  khafji: [28.43, 48.53],
  "al khafji port": [28.43, 48.6],
  kuwait: [29.37, 47.98],
  "umm qasr": [29.95, 48.15],
  // 알파우 반도 끝(샤트알아랍 하구). 259번 «32NM southeast of Al Faw»가 사전에 없어 해역 한가운데로 갔다(2026-12-23 5차 점검)
  "al faw": [29.97, 48.47],
  fao: [29.97, 48.47],
  "ras tanura": [26.64, 50.16],
  jubail: [27.0, 49.66],
  "ras al khaimah": [25.79, 55.94],
  khasab: [26.2, 56.25],
  limah: [25.94, 56.42],
  dibba: [25.62, 56.28],
  jizan: [16.89, 42.55],
  jazan: [16.89, 42.55],
  "bandar abbas": [27.18, 56.28],
  "kharg island": [29.23, 50.32],
  bushehr: [28.97, 50.84],
  fujairah: [25.13, 56.34],
  "khor fakkan": [25.33, 56.36],
  dubai: [25.27, 55.3],
  "abu dhabi": [24.47, 54.37],
  muscat: [23.6, 58.54],
  seeb: [23.67, 58.25],
  sohar: [24.35, 56.74],
  salalah: [17.0, 54.09],
  duqm: [19.65, 57.7],
  jask: [25.64, 57.77],
  chabahar: [25.28, 60.62],
  gwadar: [25.12, 62.32],
  karachi: [24.86, 67.0],
  mumbai: [18.94, 72.84],
  kochi: [9.93, 76.27],
  male: [4.17, 73.5],
  colombo: [6.93, 79.84],
  aden: [12.79, 45.02],
  hodeidah: [14.8, 42.95],
  mokha: [13.32, 43.25],
  mukalla: [14.54, 49.13],
  djibouti: [11.59, 43.15],
  berbera: [10.44, 45.01],
  bossaso: [11.28, 49.18],
  mogadishu: [2.04, 45.34],
  kismayo: [-0.36, 42.55],
  mombasa: [-4.05, 39.67],
  "dar es salaam": [-6.82, 39.28],
  zanzibar: [-6.17, 39.19],
  "port louis": [-20.16, 57.5],
  durban: [-29.87, 31.02],
  "richards bay": [-28.75, 32.06],
  "cape town": [-33.92, 18.42],
  // 해역 이름 — NM·방향 없이 place만 있을 때 그 해역 한가운데로
  "northern arabian gulf": [28.6, 50.3],
  "arabian gulf": [27.5, 50.8],
  "persian gulf": [26.5, 52.0],
  "gulf of oman": [24.5, 58.5],
  "gulf of aden": [12.5, 47.5],
  "southern red sea": [14.5, 42.0],
  "red sea": [19.0, 38.5],
  "bab el mandeb": [12.58, 43.33],
  "bab el-mandeb": [12.58, 43.33],
  "bab al mandab": [12.58, 43.33],
  "strait of hormuz": [26.6, 56.4],
  "arabian sea": [16.0, 63.0],
  "indian ocean": [-10, 65],
  "gulf of guinea": [1.0, 3.0],
  "mozambique channel": [-18.0, 41.0],
};

function normalizeName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[“”"'`]/g, "")
    .replace(/\b(the|near|off|in|at)\b/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function lookupPlace(text: string | null | undefined): { key: string; coord: [number, number] } | null {
  if (!text) return null;
  const norm = normalizeName(text);
  if (!norm) return null;
  if (PLACE_GAZETTEER[norm]) return { key: norm, coord: PLACE_GAZETTEER[norm] };
  // "ras al khafji saudi arabia" 처럼 뒤에 나라가 붙은 경우 — 가장 긴 지명부터 본다
  let best: { key: string; coord: [number, number] } | null = null;
  for (const [key, coord] of Object.entries(PLACE_GAZETTEER)) {
    if (norm.includes(key) && (!best || key.length > best.key.length)) best = { key, coord };
  }
  return best;
}

const NM_OF_RE =
  /(\d+(?:\.\d+)?)\s*NM\s+(north[\s-]?east|north[\s-]?west|south[\s-]?east|south[\s-]?west|north|south|east|west|NE|NW|SE|SW|N|S|E|W)\s+of\s+([^,;.]{2,60})/i;

const DIR_SHORT: Record<string, string> = {
  n: "north",
  s: "south",
  e: "east",
  w: "west",
  ne: "northeast",
  nw: "northwest",
  se: "southeast",
  sw: "southwest",
};

function dirVector(dir: string): { n: number; e: number } {
  const raw = dir.toLowerCase().replace(/[\s-]/g, "");
  const d = DIR_SHORT[raw] ?? raw;
  const north = d.includes("north");
  const south = d.includes("south");
  const east = d.includes("east");
  const west = d.includes("west");
  const n = north ? 1 : south ? -1 : 0;
  const e = east ? 1 : west ? -1 : 0;
  if (n !== 0 && e !== 0) return { n: n * Math.SQRT1_2, e: e * Math.SQRT1_2 };
  return { n, e };
}

/** 기준 좌표에서 NM·방향만큼 옮긴 점 (구면 근사: 1° 위도 = 60NM) */
export function offsetNm(
  lat: number,
  lng: number,
  nm: number,
  direction: string,
): { lat: number; lng: number } {
  const { n, e } = dirVector(direction);
  const dLat = (nm * n) / 60;
  const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
  const dLng = (nm * e) / (60 * cosLat);
  const nextLat = Math.max(-89.5, Math.min(89.5, lat + dLat));
  const nextLng = ((((lng + dLng) + 180) % 360) + 360) % 360 - 180;
  return { lat: Math.round(nextLat * 100) / 100, lng: Math.round(nextLng * 100) / 100 };
}

/** 지역 코드별 대략 경계 — 이 밖의 경도는 오타(예: 인도양인데 경도 5°)로 본다 */
const REGION_LNG_RANGE: Record<string, [number, number]> = {
  IO: [25, 130],
  ME: [30, 80],
  RED: [30, 50],
};

function outOfRegion(lat: number, lng: number, region: string | null | undefined): boolean {
  const code = (region ?? "").trim().toUpperCase();
  const range = REGION_LNG_RANGE[code];
  if (!range) return false;
  return lng < range[0] || lng > range[1] || lat < -60 || lat > 45;
}

/** 원천 좌표와 상세 문구 좌표가 이 거리보다 벌어지면 문구를 믿는다(시작값, 지명 기준점이 거칠어서 넉넉하게 잡았다) */
const DETAIL_MISMATCH_KM = 150;

function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** 상세 문구의 «N NM 방향 of 지명»만으로 계산한 해상 좌표. 지명이 사전에 없거나 육지면 null */
function expectedFromDetail(input: MaritimeAlertCoordInput): { lat: number; lng: number } | null {
  const m = (input.detail ?? "").match(NM_OF_RE);
  if (!m) return null;
  const nm = Number(m[1]);
  const target = lookupPlace(m[3]);
  if (!target || !Number.isFinite(nm) || nm <= 0 || nm > 200) return null;
  const p = offsetNm(target.coord[0], target.coord[1], nm, m[2]);
  return isDeepInlandPoint(p.lat, p.lng) ? null : p;
}

/** 이 경보 좌표가 보정이 필요한가 — 내륙 깊숙한 육지거나 지역 범위 밖 */
export function needsMaritimeCoordRepair(input: MaritimeAlertCoordInput): boolean {
  const lat = input.lat;
  const lng = input.lng;
  if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    return false;
  }
  // 1° 격자는 해안 바로 앞 바다를 육지 칸으로 읽는다(소하르 앞바다, 지잔 앞바다). 그런 맞는 좌표를
  // 바다 중심점으로 옮기지 않도록, 주변 8칸까지 모두 육지인 «내륙 깊숙한 곳»일 때만 육지로 본다.
  return isDeepInlandPoint(lat, lng) || outOfRegion(lat, lng, input.region);
}

/**
 * 좌표가 잘못 들어온 해양 경보를 detail·place로 복원한다. 복원 실패면 null.
 *  - detail의 "<N>NM <방향> of <지명>"을 먼저 읽는다(가장 정확하다).
 *  - 안 되면 place(해역 이름)의 한가운데.
 *  - 복원한 점은 바다여야 한다(아니면 버린다).
 */
export function repairMaritimeAlertCoords(input: MaritimeAlertCoordInput): MaritimeAlertCoordRepair | null {
  const detail = input.detail ?? "";
  const m = detail.match(NM_OF_RE);
  if (m) {
    const nm = Number(m[1]);
    const dir = m[2];
    const target = lookupPlace(m[3]) ?? lookupPlace(detail) ?? null;
    if (target && Number.isFinite(nm) && nm > 0 && nm <= 2000) {
      const p = offsetNm(target.coord[0], target.coord[1], nm, dir);
      // 문구로 계산한 점은 해안 바로 앞일 때가 많다. 1° 격자는 그런 바다를 육지 칸으로 읽으므로(알파우 남동, 쿠웨이트만)
      // 주변까지 모두 육지인 내륙 깊숙한 곳일 때만 버린다.
      if (!isDeepInlandPoint(p.lat, p.lng)) {
        return { lat: p.lat, lng: p.lng, source: `${m[1]}NM ${dir} of ${target.key}` };
      }
    }
  }
  const byPlace = lookupPlace(input.place);
  if (byPlace && !isMaritimeLandPoint(byPlace.coord[0], byPlace.coord[1])) {
    return { lat: byPlace.coord[0], lng: byPlace.coord[1], source: byPlace.key };
  }
  return null;
}

export type MaritimeAlertCoordFields = {
  lat: number;
  lng: number;
  region?: string | null;
  place?: string | null;
  detail?: string | null;
};

export type MaritimeAlertCoordOutcome<T> = T & {
  /** 원천 좌표를 detail·place로 고쳐 지도에 제자리로 찍은 경우 */
  coordRepaired?: boolean;
  /** 원천이 준 좌표(보정 전) — 카드에 작게 표기 */
  rawLat?: number;
  rawLng?: number;
  /** 고칠 수 없어 지도 핀을 숨긴다(목록·원문은 그대로) */
  pinHidden?: boolean;
};

/**
 * 지도에 찍을 해양 경보 하나를 보정한다.
 *  - 정상 좌표: 그대로 돌려준다.
 *  - 잘못된 좌표: 복원좌표 + coordRepaired/rawLat/rawLng.
 *  - 복원 불가: pinHidden = true(지도 핀만 숨김).
 */
export function repairMaritimeAlert<T extends MaritimeAlertCoordFields>(
  incident: T,
): MaritimeAlertCoordOutcome<T> {
  if (!needsMaritimeCoordRepair(incident)) {
    // 원천 좌표가 바다 위라도 상세 문구의 «N NM 방향 of 지명»과 크게 어긋나면 문구 쪽이 맞다.
    // (2026-12-23 점검: 261번 «코르파칸 남동 7NM»이 파키스탄 앞바다 25.27, 65.48에 찍혔다)
    const expected = expectedFromDetail(incident);
    if (expected && distanceKm(incident.lat, incident.lng, expected.lat, expected.lng) > DETAIL_MISMATCH_KM) {
      return {
        ...incident,
        lat: expected.lat,
        lng: expected.lng,
        coordRepaired: true,
        rawLat: incident.lat,
        rawLng: incident.lng,
      };
    }
    return { ...incident };
  }
  const fixed = repairMaritimeAlertCoords(incident);
  if (fixed) {
    return {
      ...incident,
      lat: fixed.lat,
      lng: fixed.lng,
      coordRepaired: true,
      rawLat: incident.lat,
      rawLng: incident.lng,
    };
  }
  return { ...incident, pinHidden: true };
}
