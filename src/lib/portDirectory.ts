/**
 * 항구 찾기 — 손수 고른 164개 항구와 WPI 전 세계 3,800개 항구를 한 목록에서 검색한다.
 *
 * 손수 고른 항구는 한국어 이름·별칭·항로 길목(gateway)을 갖고 있어 우선한다.
 * WPI 항구는 영문 이름·국가·UN/LOCODE로 찾는다(한국어 국가명은 함께 보여 준다).
 * 색인은 처음 검색할 때 한 번 만들고, 그 뒤로는 동기로 훑는다 — 입력 한 글자마다
 * 3,800개를 훑어도 수 ms다.
 */

import {
  PORTS,
  countryQueryAlias,
  normalizePortQuery,
  portHaystacks,
  scorePortHaystacks,
  type Port,
  type PortHaystack,
} from "@/lib/portCatalog";
import { isOnSeaNetwork } from "@/lib/seaRoutes";
import { loadWorldPorts, worldPortsIfLoaded, type WorldPort } from "@/lib/ports/worldPorts";

/** 검색 결과 한 줄 — 손수 고른 항구와 WPI 항구를 같은 모양으로 넘긴다 */
export type PortChoice = {
  id: string;
  /** 화면에 보이는 이름 (WPI 항구는 영문 이름 그대로) */
  ko: string;
  en: string;
  countryKo: string;
  countryEn: string;
  lat: number;
  lng: number;
  /** 항로망에 붙일 길목. WPI 항구는 비워 두고 계산할 때 가장 가까운 노드로 잇는다 */
  gateway?: string | null;
  alias?: readonly string[];
  major?: boolean;
  source: "curated" | "world";
  /** UN/LOCODE (있으면) */
  locode?: string;
  /** 항만 규모 0~3 */
  size?: number;
  /** 항로를 이을 수 있는 항구인지 */
  routeable: boolean;
};

type Entry = { choice: PortChoice; hays: PortHaystack[]; bias: number };

let directory: Entry[] | null = null;
let loading: Promise<void> | null = null;

/** 손수 고른 항구 — 대표 항구에 가산점을 줘서 WPI 항구와 같은 점수면 앞선다 */
const CURATED_BIAS = 8;
/** WPI 항만 규모 가산점 — 큰 항구가 작은 항구보다 위 */
const SIZE_BIAS = 2;

function curatedEntries(extras: Map<string, string[]>): Entry[] {
  return PORTS.map((p: Port) => {
    const alias = [...(p.alias ?? []), ...(extras.get(p.id) ?? [])];
    const choice: PortChoice = {
      id: p.id,
      ko: p.ko,
      en: p.en,
      countryKo: p.countryKo,
      countryEn: p.countryEn,
      lat: p.lat,
      lng: p.lng,
      gateway: p.gateway,
      alias,
      major: p.major,
      source: "curated",
      routeable: true,
    };
    const hays = portHaystacks(p);
    for (const a of extras.get(p.id) ?? []) {
      const text = normalizePortQuery(a);
      if (text) hays.push({ text, weight: -3 });
    }
    return { choice, hays, bias: CURATED_BIAS + (p.major ? 6 : 0) };
  });
}

function worldEntry(w: WorldPort): Entry {
  const hays: PortHaystack[] = [
    { text: normalizePortQuery(w.en), weight: 0 },
    { text: normalizePortQuery(w.countryEn), weight: -20 },
    { text: normalizePortQuery(w.countryKo), weight: -20 },
  ];
  for (const a of w.aliases) {
    const text = normalizePortQuery(a);
    if (text) hays.push({ text, weight: -5 });
  }
  if (w.locode) hays.push({ text: normalizePortQuery(w.locode), weight: 0 });
  const choice: PortChoice = {
    id: w.id,
    ko: w.en,
    en: w.en,
    countryKo: w.countryKo,
    countryEn: w.countryEn,
    lat: w.lat,
    lng: w.lng,
    gateway: null,
    alias: w.aliases,
    source: "world",
    locode: w.locode,
    size: w.size,
    routeable: isOnSeaNetwork(w.lat, w.lng),
  };
  return { choice, hays, bias: w.size * SIZE_BIAS };
}

/** 전 세계 항구 데이터를 받아 색인을 만든다 (여러 번 불러도 한 번만) */
export function ensurePortDirectory(): Promise<void> {
  if (directory) return Promise.resolve();
  loading ??= loadWorldPorts().then(({ ports, curatedExtras }) => {
    const curated = curatedEntries(curatedExtras);
    const world = ports.map(worldEntry);
    directory = [...curated, ...world];
  });
  return loading;
}

export function portDirectoryReady(): boolean {
  return directory !== null;
}

/** 검색어에 맞는 항구를 점수순으로. 데이터가 아직 없으면 손수 고른 항구만 돌려준다. */
export function searchPortDirectory(query: string, limit = 8): PortChoice[] {
  const dir = directory;
  if (!dir) {
    return PORTS.filter((p) => p.major)
      .slice(0, limit)
      .map((p) => ({
        id: p.id,
        ko: p.ko,
        en: p.en,
        countryKo: p.countryKo,
        countryEn: p.countryEn,
        lat: p.lat,
        lng: p.lng,
        gateway: p.gateway,
        alias: p.alias,
        major: p.major,
        source: "curated" as const,
        routeable: true,
      }));
  }
  const q = normalizePortQuery(query);
  if (!q) {
    return dir
      .filter((e) => e.choice.source === "curated" && e.choice.major)
      .slice(0, limit)
      .map((e) => e.choice);
  }
  const needles = [q];
  const country = countryQueryAlias(q);
  if (country) needles.push(country);

  const scored: Array<{ entry: Entry; score: number }> = [];
  for (const entry of dir) {
    const score = scorePortHaystacks(entry.hays, needles);
    if (score <= 0) continue;
    scored.push({ entry, score: score + entry.bias });
  }
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      (b.entry.choice.size ?? 0) - (a.entry.choice.size ?? 0) ||
      a.entry.choice.en.length - b.entry.choice.en.length ||
      a.entry.choice.en.localeCompare(b.entry.choice.en),
  );
  return scored.slice(0, limit).map((s) => s.entry.choice);
}

/** id로 찾기 — 저장해 둔 항구를 다시 열 때 (색인이 없으면 null) */
export function portChoiceById(id: string): PortChoice | undefined {
  const dir = directory ?? worldPortsIfLoaded()?.ports.map(worldEntry);
  return dir?.find((e) => e.choice.id === id)?.choice;
}

/** 테스트용 — 색인을 비운다 */
export function resetPortDirectory(): void {
  directory = null;
  loading = null;
}
