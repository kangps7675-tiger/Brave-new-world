/**
 * 전 세계 항구 색인 — NGA World Port Index(Pub. 150) 3,800개 항구를 화면에서 바로 검색한다.
 *
 * 데이터는 `worldPorts.data.ts`(자동 생성)에 있고, 이 모듈은 **처음 필요할 때** 동적
 * import로 그 청크를 받아 색인을 만든다. 항로 확인 창을 열지 않은 사용자는 240KB를
 * 내려받지 않는다.
 *
 * 손수 고른 164개 항구(`portCatalog.ts`)와 겹치는 WPI 항목은 버린다 — 같은 항구가
 * "부산"과 "Pusan"으로 두 줄 서면 고르기만 어려워진다. 대신 버린 항목의 UN/LOCODE와
 * 별칭은 손수 고른 항구 쪽 검색어로 넘겨, "KRPUS" 같은 코드로도 찾히게 한다.
 */

import { distanceNm } from "@/lib/seaRoutes";
import { PORTS, normalizePortQuery, type Port } from "@/lib/portCatalog";
import { countryNameKo } from "@/lib/ports/countryNamesKo";
import type { WorldPortRow } from "@/lib/ports/worldPorts.data";

export type WorldPort = {
  /** `wpi-<번호>` — WPI 항구 번호가 그대로 들어가 안정적이다 */
  id: string;
  num: number;
  en: string;
  aliases: readonly string[];
  countryEn: string;
  countryKo: string;
  lat: number;
  lng: number;
  /** UN/LOCODE(공백 제거). 없으면 빈 문자열 */
  locode: string;
  /** 항만 규모 0(매우 작음)~3(큼) — 검색 정렬에만 쓴다 */
  size: number;
};

/** 같은 항구로 볼 거리 — 이보다 가까우면 손수 고른 항구가 이미 그 항구를 대표한다 */
const DUP_RADIUS_NM = 6;
/** 이름까지 비슷하면 이 거리까지 같은 항구로 본다 */
const NEAR_RADIUS_NM = 15;

function cellKey(lat: number, lng: number): string {
  return `${Math.floor(lat)}:${Math.floor(lng)}`;
}

/** 위경도 버킷 — 3,800개 × 164개를 다 재지 않고 이웃 1° 칸만 본다 */
function curatedCells(): Map<string, Port[]> {
  const cells = new Map<string, Port[]>();
  for (const p of PORTS) {
    const key = cellKey(p.lat, p.lng);
    const list = cells.get(key);
    if (list) list.push(p);
    else cells.set(key, [p]);
  }
  return cells;
}

function nearbyCurated(cells: Map<string, Port[]>, lat: number, lng: number): Port[] {
  const out: Port[] = [];
  const x = Math.floor(lat);
  const y = Math.floor(lng);
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      const list = cells.get(`${x + dx}:${y + dy}`);
      if (list) out.push(...list);
    }
  }
  return out;
}

/** 이름이 사실상 같은 항구인지 — 한쪽이 다른 쪽을 포함하거나, 첫 낱말이 같으면 */
function namesAlike(a: string, b: string): boolean {
  const x = normalizePortQuery(a);
  const y = normalizePortQuery(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (x.length >= 4 && y.includes(x)) return true;
  if (y.length >= 4 && x.includes(y)) return true;
  const first = (text: string) => text.split(/[\s-]+/)[0] ?? "";
  const fx = normalizePortQuery(first(a));
  const fy = normalizePortQuery(first(b));
  return fx.length >= 4 && fx === fy;
}

export type WorldPortHydration = {
  ports: WorldPort[];
  /** 손수 고른 항구가 삼킨 WPI 항목의 코드·별칭 — 그 항구 검색어에 보탠다 */
  curatedExtras: Map<string, string[]>;
};

/**
 * 원본 튜플을 항구 객체로 바꾸고, 손수 고른 항구와 겹치는 항목을 덜어 낸다.
 * (테스트에서 원본 없이 돌려 볼 수 있게 순수 함수로 둔다)
 */
export function hydrateWorldPorts(rows: readonly WorldPortRow[]): WorldPortHydration {
  const cells = curatedCells();
  const ports: WorldPort[] = [];
  const curatedExtras = new Map<string, string[]>();
  const seenIds = new Set<string>();

  for (const [num, name, aliasText, countryEn, locode, lat, lng, size] of rows) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) continue;
    const id = `wpi-${num}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const aliases = aliasText ? aliasText.split("|").filter(Boolean) : [];

    const duplicateOf = nearbyCurated(cells, lat, lng).find((c) => {
      const d = distanceNm([lat, lng], [c.lat, c.lng]);
      return d <= DUP_RADIUS_NM || (d <= NEAR_RADIUS_NM && namesAlike(name, c.en));
    });
    if (duplicateOf) {
      const extra = curatedExtras.get(duplicateOf.id) ?? [];
      if (locode) extra.push(locode);
      for (const a of aliases) extra.push(a);
      curatedExtras.set(duplicateOf.id, extra);
      continue;
    }

    ports.push({
      id,
      num,
      en: name,
      aliases,
      countryEn,
      countryKo: countryNameKo(countryEn),
      lat,
      lng,
      locode,
      size,
    });
  }
  return { ports, curatedExtras };
}

let cache: WorldPortHydration | null = null;
let loading: Promise<WorldPortHydration> | null = null;

/** 처음 한 번만 데이터 청크를 받아 색인을 만든다. 여러 번 불러도 한 번만 내려받는다. */
export function loadWorldPorts(): Promise<WorldPortHydration> {
  if (cache) return Promise.resolve(cache);
  loading ??= import("@/lib/ports/worldPorts.data").then((mod) => {
    cache = hydrateWorldPorts(mod.WORLD_PORTS);
    return cache;
  });
  return loading;
}

/** 이미 받아 둔 색인 (없으면 null) — 검색은 이걸로 동기로 돈다 */
export function worldPortsIfLoaded(): WorldPortHydration | null {
  return cache;
}

/** 테스트·스크립트용 — 받아 둔 색인을 비운다 */
export function resetWorldPortsCache(): void {
  cache = null;
  loading = null;
}
