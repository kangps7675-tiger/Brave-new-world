/**
 * 폰 지도 위 전선 칩 — 오늘 신경 쓸 다섯 곳을 한 번에 눌러 옮겨 간다.
 *
 * 좌표는 해역·전선의 가운데를 대략 잡은 값이다. 정확한 경계가 아니라
 * "이 근처를 보여 달라"는 뜻이므로 지도는 이 점을 가운데 두고 해역 하나가 들어오는 줌으로 연다.
 */

export type FrontChipId = "hormuz" | "redSea" | "blackSea" | "korea" | "ukraine";

export type FrontChip = {
  id: FrontChipId;
  labelKo: string;
  labelEn: string;
  lat: number;
  lng: number;
  /** 해역 하나가 화면에 들어오는 줌 */
  zoom: number;
};

export const FRONT_CHIPS: readonly FrontChip[] = [
  { id: "hormuz", labelKo: "호르무즈", labelEn: "Hormuz", lat: 26.6, lng: 56.3, zoom: 5.2 },
  { id: "redSea", labelKo: "홍해", labelEn: "Red Sea", lat: 16.4, lng: 41.2, zoom: 4.6 },
  { id: "blackSea", labelKo: "흑해", labelEn: "Black Sea", lat: 43.4, lng: 34.3, zoom: 4.8 },
  { id: "korea", labelKo: "한반도", labelEn: "Korea", lat: 38.0, lng: 127.3, zoom: 5.4 },
  { id: "ukraine", labelKo: "우크라이나", labelEn: "Ukraine", lat: 48.6, lng: 37.2, zoom: 4.9 },
] as const;

/** 칩 하나를 이름으로 찾는다. 모르는 값이면 null */
export function frontChip(id: string): FrontChip | null {
  return FRONT_CHIPS.find((chip) => chip.id === id) ?? null;
}

/** 칩에 적히는 이름 */
export function frontChipLabel(id: FrontChipId, en = false): string {
  const chip = frontChip(id);
  if (!chip) return "";
  return en ? chip.labelEn : chip.labelKo;
}

function distanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * 지금 보는 점이 어느 칩 근처인지. 칩 사이에 끼어 있으면 null을 돌려
 * 아무 칩도 켜지 않게 한다. 반경은 해역 하나를 넉넉히 덮는 900km.
 */
export function frontChipNear(lat: number, lng: number, radiusKm = 900): FrontChipId | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: { id: FrontChipId; km: number } | null = null;
  for (const chip of FRONT_CHIPS) {
    const km = distanceKm(lat, lng, chip.lat, chip.lng);
    if (km <= radiusKm && (!best || km < best.km)) best = { id: chip.id, km };
  }
  return best?.id ?? null;
}
