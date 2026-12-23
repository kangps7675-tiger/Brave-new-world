/**
 * FIRMS 표시·수집 전장 박스.
 * Cron ingest(`workers/cron-ingest/src/firms.ts`)와 동일 권역 — 산불 등 전역 열점은 제외.
 */

export type FirmsTheaterBbox = {
  id: string;
  west: number;
  south: number;
  east: number;
  north: number;
};

/** 전장·분쟁 해역만 — 아마존·호주 산불 등은 여기에 안 들어옴 */
export const FIRMS_THEATER_BBOXES: readonly FirmsTheaterBbox[] = [
  { id: "ukraine", west: 22, south: 44, east: 41, north: 53 },
  { id: "middle-east", west: 24.5, south: 22, east: 50, north: 38 },
  { id: "taiwan", west: 116, south: 20, east: 125, north: 27 },
  { id: "korea", west: 123, south: 33, east: 132, north: 43 },
  { id: "red-sea", west: 32, south: 10, east: 48, north: 28 },
  /** 흑해·크림 남쪽 확장 */
  { id: "black-sea", west: 28, south: 41, east: 42, north: 47 },
  /** 남중국해·필리핀 해상 마찰 */
  { id: "south-china-sea", west: 105, south: 5, east: 122, north: 23 },
] as const;

/**
 * 전장 상자 안이지만 전장과 상관없는 내륙 — 상자를 좁히면 수집기의 기준선(signal_baseline_daily)이
 * 끊기므로 상자는 두고 이 자리만 뺀다.
 *  - 에티오피아 고원(북위 10~14.8°, 동경 32~41.5°): red-sea 상자 남서쪽 귀퉁이. 농경지 화재가 「홍해」 묶음에
 *    섞였다(2026-12-20 점검: 북위 10° 동경 35~37° 열점). 홍해 연안(에리트레아 마사와·아사브)은 동경 39°·41.5° 동쪽이라 남는다.
 */
export const FIRMS_THEATER_EXCLUSIONS: readonly FirmsTheaterBbox[] = [
  { id: "ethiopian-highlands", west: 32, south: 10, east: 39, north: 14.8 },
  { id: "ethiopia-tigray-afar-inland", west: 39, south: 10, east: 41.5, north: 13.5 },
  // 2026-12-23 4차 점검: 남중국해 상자 서쪽 귀퉁이에 캄보디아·베트남 내륙 농경 화재가 잡혔다.
  // 해상 마찰과 무관하다. 베트남 해안선(동경 108.5~109.4°)과 하이난은 남긴다.
  { id: "indochina-inland", west: 105, south: 10.5, east: 107.5, north: 23 },
  { id: "vietnam-central-highlands", west: 107.5, south: 11, east: 108.5, north: 16 },
  // 같은 점검: 리야드 등 아라비아 내륙의 산업 열원(가스 소각 등)이 「홍해」·「중동」 묶음에 섞였다.
  // 예멘 국경(북위 19° 남쪽)과 걸프 연안(동경 48.5° 동쪽, 담맘·아브카이크)은 남긴다.
  { id: "arabia-interior", west: 43.5, south: 19, east: 48.5, north: 27.5 },
] as const;

/** 전장 상자 안의 제외 구역인가 */
export function isFirmsTheaterExcluded(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return FIRMS_THEATER_EXCLUSIONS.some(
    (box) => lat >= box.south && lat <= box.north && lng >= box.west && lng <= box.east,
  );
}

export function isPointInFirmsTheater(
  lat: number,
  lng: number,
  theaters: readonly FirmsTheaterBbox[] = FIRMS_THEATER_BBOXES,
): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (isFirmsTheaterExcluded(lat, lng)) return false;
  for (const box of theaters) {
    if (lat >= box.south && lat <= box.north && lng >= box.west && lng <= box.east) {
      return true;
    }
  }
  return false;
}

/** FIRMS 포인트 배열에서 전장 밖 제거 */
export function filterFirmsToTheaters<T extends { lat: number; lng: number }>(
  fires: T[],
  theaters: readonly FirmsTheaterBbox[] = FIRMS_THEATER_BBOXES,
): T[] {
  return fires.filter((fire) => isPointInFirmsTheater(fire.lat, fire.lng, theaters));
}

/**
 * 전장 상자가 겹치는 곳(중동∩홍해, 우크라이나∩흑해)에서는 수집기가 같은 열점을 상자마다 한 줄씩 쌓는다.
 * 기준선(signal_baseline_daily)이 상자별 개수를 세므로 쌓는 쪽은 그대로 두고, 내보낼 때 좌표·관측 시각으로 하나만 남긴다.
 */
export function firmsFireDedupeKey(fire: { lat: number; lng: number; acqDate?: string | null; acqTime?: string | null }): string {
  return `${fire.lat.toFixed(3)}|${fire.lng.toFixed(3)}|${fire.acqDate ?? ""}|${fire.acqTime ?? ""}`;
}

/**
 * 전장마다 새 관측부터 줄 세운 묶음에서 한 개씩 돌아가며 뽑아 max까지 채운다.
 * 900개를 관측 시각순으로 한꺼번에 자르면 불이 많은 전장(우크라이나·중동)이 상한을 다 먹고
 * 대만·한반도 열점이 잘렸다(2026-12-23 4차 점검). 돌아가며 뽑으면 적은 전장은 다 들어가고
 * 남는 몫은 많은 전장이 나눠 쓴다. 제외 구역과 상자 겹침 중복은 뽑을 때 건너뛴다.
 */
export function allocateFirmsByTheater<T extends { lat: number; lng: number; acqDate?: string | null; acqTime?: string | null }>(
  groups: readonly (readonly T[])[],
  max: number,
): { kept: T[]; truncated: boolean } {
  const seen = new Set<string>();
  const cursors = groups.map(() => 0);
  const kept: T[] = [];
  let progressed = true;
  while (kept.length < max && progressed) {
    progressed = false;
    for (let g = 0; g < groups.length && kept.length < max; g += 1) {
      const rows = groups[g]!;
      while (cursors[g]! < rows.length) {
        const row = rows[cursors[g]!]!;
        cursors[g]! += 1;
        if (isFirmsTheaterExcluded(row.lat, row.lng)) continue;
        const key = firmsFireDedupeKey(row);
        if (seen.has(key)) continue;
        seen.add(key);
        kept.push(row);
        progressed = true;
        break;
      }
    }
  }
  const truncated = groups.some((rows, g) => cursors[g]! < rows.length);
  return { kept, truncated };
}
