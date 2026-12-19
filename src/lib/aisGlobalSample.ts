/**
 * 전역뷰(지구본 전체)에서 AIS 선박·민항기를 위경도 10° 격자로 고르게 뽑는다.
 *
 * 예전에는 응답 배열 앞에서 `slice(0, max)`만 하거나 카메라 중심에서 가까운 순으로
 * 잘랐다. 유럽·동아시아처럼 수신국이 촘촘한 해역이 배열 앞을 차지하면 대양·남반구·
 * 호르무즈는 상한에 밀려 통째로 사라졌다. 여기서는 점유한 격자 칸을 돌아가며 한 대씩
 * 채워, 어느 해역이 얼마나 빽빽하든 모든 칸이 먼저 한 자리를 받는다.
 */
export type GeoSamplePoint = {
  lat: number;
  lng: number;
};

export type VesselPriorityHint = {
  category?: string | null;
  disguised?: boolean | null;
  disguisedKind?: string | null;
};

/** 고른 배 중 군함·위장선에 먼저 떼어 주는 몫 (max 대비) */
export const PRIORITY_CELL_SHARE = 0.2;
const DEFAULT_CELL_DEG = 10;

function isUsablePoint(point: GeoSamplePoint): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= -90 &&
    point.lat <= 90
  );
}

function cellKey(point: GeoSamplePoint, cellDeg: number): string {
  return `${Math.floor(point.lat / cellDeg)}:${Math.floor(point.lng / cellDeg)}`;
}

function parseCellKey(key: string): [number, number] {
  const at = key.indexOf(":");
  return [Number(key.slice(0, at)), Number(key.slice(at + 1))];
}

function compareCellKeys(a: string, b: string): number {
  const [aLat, aLng] = parseCellKey(a);
  const [bLat, bLng] = parseCellKey(b);
  return aLat - bLat || aLng - bLng;
}

function safeCellDeg(cellDeg: number): number {
  return Number.isFinite(cellDeg) && cellDeg > 0 ? cellDeg : DEFAULT_CELL_DEG;
}

/**
 * 격자 칸 라운드로빈. 칸 순서는 좌표로 정렬해 두어 입력 순서가 흔들려도 결과가 덜 바뀐다.
 * 각 라운드의 시작 칸을 돌려, 상한에 딱 걸린 마지막 라운드가 늘 같은 칸에 가지 않게 한다.
 */
function roundRobinByCell<T extends GeoSamplePoint>(
  items: readonly T[],
  max: number,
  cellDeg: number,
  eligible: (item: T) => boolean,
  taken: Set<number>,
  out: T[],
): void {
  if (max <= 0) return;
  const cells = new Map<string, number[]>();
  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]!;
    if (taken.has(i) || !eligible(item) || !isUsablePoint(item)) continue;
    const key = cellKey(item, cellDeg);
    const bucket = cells.get(key);
    if (bucket) bucket.push(i);
    else cells.set(key, [i]);
  }
  if (cells.size === 0) return;

  const queues = [...cells.keys()].sort(compareCellKeys).map((key) => cells.get(key)!);
  const stopAt = out.length + max;
  for (let round = 0; out.length < stopAt; round += 1) {
    let added = false;
    const offset = round % queues.length;
    for (let step = 0; step < queues.length; step += 1) {
      const queue = queues[(offset + step) % queues.length]!;
      const index = queue[round];
      if (index === undefined) continue;
      taken.add(index);
      out.push(items[index]!);
      added = true;
      if (out.length >= stopAt) break;
    }
    if (!added) break;
  }
}

/** 위경도 셀(기본 10°×10°) 균등 라운드로빈 — 민항기처럼 우선순위가 없는 목록용 */
export function pickFairByCell<T extends GeoSamplePoint>(
  items: readonly T[],
  max: number,
  cellDeg = DEFAULT_CELL_DEG,
): T[] {
  if (max <= 0 || items.length === 0) return [];
  if (items.length <= max) return [...items];
  const out: T[] = [];
  const taken = new Set<number>();
  roundRobinByCell(items, max, safeCellDeg(cellDeg), () => true, taken, out);
  return out;
}

/** 군함·위장선·무기고 개조선처럼 눈에 띄어야 하는 배 */
export function isPriorityVessel(vessel: VesselPriorityHint): boolean {
  return (
    vessel.category === "military" ||
    vessel.disguised === true ||
    Boolean(vessel.disguisedKind)
  );
}

/**
 * AIS 전역 표본. 군함·위장선에 먼저 자리를 떼어 주되 그 안에서도 셀 라운드로빈이라
 * 한 해역의 군함이 몰라 보듯 전부 차지하지 않는다. 남은 자리는 전체를 셀 라운드로빈으로 채운다.
 */
export function pickFairVesselsByCell<T extends GeoSamplePoint & VesselPriorityHint>(
  vessels: readonly T[],
  max: number,
  cellDeg = DEFAULT_CELL_DEG,
): T[] {
  if (max <= 0 || vessels.length === 0) return [];
  if (vessels.length <= max) return [...vessels];
  const step = safeCellDeg(cellDeg);
  const out: T[] = [];
  const taken = new Set<number>();
  if (max > 1) {
    const priorityBudget = Math.max(1, Math.floor(max * PRIORITY_CELL_SHARE));
    roundRobinByCell(vessels, priorityBudget, step, isPriorityVessel, taken, out);
  }
  roundRobinByCell(vessels, max - out.length, step, () => true, taken, out);
  return out;
}
