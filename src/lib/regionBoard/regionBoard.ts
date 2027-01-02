/**
 * 권역 보드 — 좌표 상자 하나를 고르면 그 안에서 켜진 경보를 줄(lane)별로 요약하고,
 * 같은 상자 안의 카드를 시간순 한 줄기로 세운다.
 *
 * - 권역은 나라 이름이 아니라 좌표 상자다(나라·지역 이름 하드코딩 없음).
 * - 새 요청·번역·LLM 호출이 없다. 이미 받아 둔 자료를 상자로 거르기만 한다.
 * - 「이상 없음」은 받았는데 상자 안이 비었을 때만 쓴다. 못 받았으면 「자료 미수신」이다.
 */
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { StackItem } from "@/lib/incidentStack/build";
import type { TzevaAdomPayload } from "@/lib/tzevaAdom";

export type RegionBox = {
  id: string;
  labelKo: string;
  labelEn: string;
  south: number;
  north: number;
  west: number;
  east: number;
};

/**
 * 저장해 둔 권역. 상자 값은 사람이 정한 시작값이다(해협 표본 상자보다 넓게 잡았다). 권역끼리 겹쳐도 된다(대만해협·남중국해·동중국해·한반도).
 * 권역을 더할 때는 한 줄만 더하면 된다.
 */
export const REGION_PRESETS: readonly RegionBox[] = [
  { id: "gulf", labelKo: "걸프·이스라엘", labelEn: "Gulf · Israel", south: 21, north: 36, west: 34, east: 62 },
  { id: "red-sea", labelKo: "홍해", labelEn: "Red Sea", south: 11, north: 30, west: 32, east: 45 },
  { id: "black-sea", labelKo: "흑해", labelEn: "Black Sea", south: 41, north: 47.5, west: 27, east: 42 },
  { id: "taiwan", labelKo: "대만해협", labelEn: "Taiwan Strait", south: 21, north: 27.5, west: 117, east: 123 },
  { id: "south-china-sea", labelKo: "남중국해", labelEn: "South China Sea", south: 3, north: 23, west: 105, east: 121 },
  { id: "east-china-sea", labelKo: "동중국해", labelEn: "East China Sea", south: 24, north: 34, west: 120, east: 132 },
  { id: "korea", labelKo: "한반도", labelEn: "Korean Peninsula", south: 33, north: 43, west: 124, east: 132 },
];

export type RegionLaneId = "sea" | "airspace" | "aircraft" | "ground" | "diplomacy" | "flash";

export const REGION_LANE_ORDER: readonly RegionLaneId[] = [
  "sea",
  "airspace",
  "aircraft",
  "ground",
  "diplomacy",
  "flash",
];

export type RegionLaneState = "alert" | "clear" | "unknown" | "stale";

export type RegionCardRef =
  | { kind: "ukmto"; id: string }
  | { kind: "stack"; id: string }
  | { kind: "none" };

export type RegionCard = {
  id: string;
  lane: RegionLaneId;
  /** epoch ms — 사건 시각(없으면 받은 시각) */
  at: number;
  title: string;
  place: string | null;
  lat: number;
  lng: number;
  sourceLabel: string;
  /** 공식 1차 출처(UKMTO 등)인가 — 화면이 1차 원문 표시를 붙인다 */
  primary: boolean;
  url?: string;
  ref: RegionCardRef;
};

export type RegionLaneInput = {
  /** 이 줄의 자료를 실제로 받았는가(빈 목록이라도 받았으면 true) */
  received: boolean;
  /** 마지막으로 받은 시각 epoch ms. 받았지만 시각을 모르면 null(묵음 판정을 하지 않는다) */
  lastReceivedAt: number | null;
  cards: readonly RegionCard[];
  /** 권역 안 전체 수(카드로 다 싣지 않는 줄용, 예: 군용기) */
  total?: number;
};

export type RegionLaneSummary = {
  lane: RegionLaneId;
  state: RegionLaneState;
  /** 창 안 카드 수(또는 total) */
  count: number;
  lastEventAt: number | null;
  lastReceivedAt: number | null;
};

export type RegionBoard = {
  box: RegionBox;
  lanes: RegionLaneSummary[];
  cards: RegionCard[];
};

/** 사건 줄의 창(24시간) — 시작값 */
export const REGION_EVENT_WINDOW_MS = 24 * 60 * 60 * 1000;
/** 마지막 수신이 이보다 오래되면 「묵음」으로 본다 — 시작값 */
export const REGION_STALE_MS = 30 * 60 * 1000;
/** 카드 한 줄기 상한 */
export const REGION_CARD_MAX = 100;

export function inRegion(p: { lat: number; lng: number }, box: RegionBox): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    p.lat >= box.south &&
    p.lat <= box.north &&
    p.lng >= box.west &&
    p.lng <= box.east
  );
}

export function regionById(id: string): RegionBox {
  return REGION_PRESETS.find((r) => r.id === id) ?? REGION_PRESETS[0];
}

function parseMs(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/** UKMTO 사건 → 해상 카드. 지도 핀이 숨겨졌거나 시각이 없는 사건은 싣지 않는다 */
export function ukmtoCards(incidents: readonly UkmtoIncidentPoint[]): RegionCard[] {
  const out: RegionCard[] = [];
  for (const inc of incidents) {
    if (inc.pinHidden) continue;
    const at = parseMs(inc.utcDateOfIncident) ?? parseMs(inc.utcDateCreated);
    if (at == null) continue;
    const no = inc.incidentNumber != null ? `#${inc.incidentNumber} ` : "";
    out.push({
      id: `ukmto:${inc.id}`,
      lane: "sea",
      at,
      title: `${no}${inc.incidentTypeName}${inc.vesselName ? ` · ${inc.vesselName}` : ""}`,
      place: inc.place ?? inc.region,
      lat: inc.lat,
      lng: inc.lng,
      sourceLabel: "UKMTO",
      primary: true,
      ref: { kind: "ukmto", id: inc.id },
    });
  }
  return out;
}

/** 우측 수신함 카드 → 속보 카드. UKMTO·NGA는 다른 줄이 맡는다 */
export function flashCards(items: readonly StackItem[]): RegionCard[] {
  const out: RegionCard[] = [];
  for (const it of items) {
    if (it.source === "ukmto" || it.source === "nga") continue;
    if (!Number.isFinite(it.lat) || !Number.isFinite(it.lng)) continue;
    out.push({
      id: `stack:${it.id}`,
      lane: "flash",
      at: it.at,
      title: it.title,
      place: it.place || null,
      lat: it.lat,
      lng: it.lng,
      sourceLabel: it.sourceLabel ?? it.source,
      primary: false,
      url: it.url,
      ref: { kind: "stack", id: it.id },
    });
  }
  return out;
}

/** 이스라엘 공습경보 → 지상 경보 카드. 좌표를 못 찾은 경보는 싣지 않는다(가짜 좌표 없음) */
export function groundAlertCards(payload: TzevaAdomPayload): RegionCard[] {
  const out: RegionCard[] = [];
  for (const a of [...payload.active, ...payload.history]) {
    if (a.lat == null || a.lng == null) continue;
    const at = parseMs(a.alertDate);
    if (at == null) continue;
    out.push({
      id: `tzeva:${a.id}`,
      lane: "ground",
      at,
      title: a.title || a.region,
      place: a.region,
      lat: a.lat,
      lng: a.lng,
      sourceLabel: "Tzeva Adom",
      primary: false,
      ref: { kind: "none" },
    });
  }
  return out;
}

type AircraftLike = {
  id: string;
  callsign: string | null;
  registration: string | null;
  type: string | null;
  lat: number;
  lng: number;
  role?: string;
};

/**
 * 군용기 → 카드. 전부를 카드로 싣지 않고 정찰·급유·전투 역할만 최대 12대 싣는다.
 * 권역 안 전체 수는 total로 따로 센다. 위치는 받은 순간의 스냅샷이라 at은 받은 시각이다.
 */
export function aircraftCards(
  list: readonly AircraftLike[],
  box: RegionBox,
  receivedAt: number,
): { cards: RegionCard[]; total: number } {
  const inside = list.filter((a) => inRegion(a, box));
  const notable = inside
    .filter((a) => a.role === "recon" || a.role === "tanker" || a.role === "combat")
    .slice(0, 12);
  return {
    total: inside.length,
    cards: notable.map((a) => ({
      id: `adsb:${a.id}`,
      lane: "aircraft" as const,
      at: receivedAt,
      title: `${a.callsign?.trim() || a.registration || a.id}${a.type ? ` · ${a.type}` : ""}`,
      place: null,
      lat: a.lat,
      lng: a.lng,
      sourceLabel: "ADS-B",
      primary: false,
      ref: { kind: "none" as const },
    })),
  };
}

const EMPTY_INPUT: RegionLaneInput = { received: false, lastReceivedAt: null, cards: [] };

export function buildRegionBoard(args: {
  box: RegionBox;
  now: number;
  inputs: Partial<Record<RegionLaneId, RegionLaneInput>>;
  windowMs?: number;
  staleMs?: number;
}): RegionBoard {
  const { box, now } = args;
  const windowMs = args.windowMs ?? REGION_EVENT_WINDOW_MS;
  const staleMs = args.staleMs ?? REGION_STALE_MS;

  const lanes: RegionLaneSummary[] = [];
  const merged: RegionCard[] = [];

  for (const lane of REGION_LANE_ORDER) {
    const input = args.inputs[lane] ?? EMPTY_INPUT;
    // 군용기는 위치 스냅샷이라 창을 두지 않는다
    const windowed = input.cards.filter(
      (c) => inRegion(c, box) && (lane === "aircraft" || (c.at <= now && now - c.at <= windowMs)),
    );
    const count = input.total ?? windowed.length;
    const lastEventAt = windowed.length ? Math.max(...windowed.map((c) => c.at)) : null;

    let state: RegionLaneState;
    if (!input.received) state = "unknown";
    else if (input.lastReceivedAt != null && now - input.lastReceivedAt > staleMs) state = "stale";
    else state = count > 0 ? "alert" : "clear";

    lanes.push({ lane, state, count, lastEventAt, lastReceivedAt: input.lastReceivedAt });
    merged.push(...windowed);
  }

  merged.sort((a, b) => b.at - a.at);
  return { box, lanes, cards: merged.slice(0, REGION_CARD_MAX) };
}
