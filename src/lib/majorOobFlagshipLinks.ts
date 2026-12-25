/**
 * 전군 편제 함대 본부 ↔ 저장소가 이미 추적하는 공개 함정 자산 연결.
 *
 * 원칙(2026-12-25 지시 · 극단적 팩트주의)
 *  - 함대의 "실시간 위치" 점을 새로 만들지 않는다. 함대 본부 모항 좌표는 고정이고,
 *    연결은 이미 저장소에 있는 공개 데이터(`usCarriers.ts` · `foreignCarriers.ts`)의
 *    **모항·배치 문구**와 맞을 때만 만든다.
 *  - 규칙에 없는 지휘부, 자산의 위치 문구가 바뀐 경우에는 연결하지 않는다(빈 배열).
 *  - `nuclearSubs.ts`는 72시간 안에 공식 확인된 기항·통과만 담는 기록이라
 *    함대 편제와의 상시 연결 근거가 없다 — 여기서 잇지 않는다.
 *  - 인도 항모(카르와르)는 저장소 자료에 어느 해군사령부 소속인지 적혀 있지 않아
 *    서부해군사령부와 잇지 않는다.
 *
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import type { UsCarrier } from "@/data/usCarriers";
import type { ForeignCarrier } from "@/data/foreignCarriers";
import { majorOobNodeById } from "@/data/majorMilitaryOob";

export type MajorOobFlagshipAsset = {
  /** 저장소 자산 id (예: cvn-73, cn-cv-16) */
  id: string;
  name: string;
  nameKo?: string;
  hull: string;
  lat: number;
  lng: number;
  status: UsCarrier["status"];
  /** 저장소에 적힌 위치·모항 문구 그대로 */
  location: string;
  /** 외국 자산의 영문 위치 문구 (foreignCarriers.locationEn) */
  locationEn?: string;
  /** 이 위치를 준 공개 보도 시각 (있으면) */
  asOf?: string;
  evidenceUrl?: string;
  origin: "us" | "foreign";
  /** 외국 자산의 ISO 국가 코드 (foreignCarriers) */
  country?: string;
};

export type MajorOobFlagshipLink = {
  nodeId: string;
  asset: MajorOobFlagshipAsset;
  /** 왜 이 자산이 이 지휘부에 붙는지 — 저장소 문구 근거 */
  basisKo: string;
  basisEn: string;
};

type LinkRule = {
  nodeId: string;
  scope: "us" | "foreign";
  /** 자산의 `location` 문구에 이 토큰 중 하나가 있어야 연결한다(대소문자 무시) */
  tokens: readonly string[];
  basisKo: string;
  basisEn: string;
};

/**
 * 규칙은 모두 저장소 자료(`usCarriers.ts` · `foreignCarriers.ts`)의 문구를 근거로 한다.
 * 토큰은 자산 location 문구에 실제로 적힌 말만 쓴다.
 */
export const MAJOR_OOB_FLAGSHIP_RULES: readonly LinkRule[] = [
  {
    nodeId: "us-7fleet",
    scope: "us",
    tokens: ["Yokosuka"],
    basisKo: "미 항모 위치 문구에 요코스카(제7함대 전진 배치 모항)가 적힌 자산",
    basisEn: "US carriers whose location text names Yokosuka, the forward-deployed Seventh Fleet home port",
  },
  {
    nodeId: "us-3fleet",
    scope: "us",
    tokens: ["Eastern Pacific", "near California"],
    basisKo: "미 항모 위치 문구에 동태평양·캘리포니아 인근(제3함대 해역)이 적힌 자산",
    basisEn: "US carriers whose location text names the Eastern Pacific or waters near California (Third Fleet)",
  },
  {
    nodeId: "us-fleetforces",
    scope: "us",
    tokens: ["Norfolk"],
    basisKo: "미 항모 위치 문구에 노퍽(함대사령부·제2함대 본부 모항)이 적힌 자산",
    basisEn: "US carriers whose location text names Norfolk, home port of Fleet Forces Command and Second Fleet",
  },
  {
    nodeId: "us-5fleet",
    scope: "us",
    tokens: ["CENTCOM"],
    basisKo: "미 항모 배치 위치가 CENTCOM 해역(제5함대·NAVCENT 작전 구역)으로 적힌 자산",
    basisEn: "US carriers whose deployment location is listed in the CENTCOM area (Fifth Fleet / NAVCENT)",
  },
  {
    nodeId: "us-pacfleet",
    scope: "us",
    tokens: ["Yokosuka", "Eastern Pacific", "near California", "Pearl Harbor"],
    basisKo: "태평양함대 예하 제3·제7함대 모항·배치로 적힌 미 항모",
    basisEn: "US carriers listed at Third or Seventh Fleet home ports or deployments under Pacific Fleet",
  },
  {
    nodeId: "cn-north-fleet",
    scope: "foreign",
    tokens: ["칭다오", "Qingdao"],
    basisKo: "중국 항모 위치 문구에 칭다오 위츠 해군기지(북해함대 모항)가 적힌 자산",
    basisEn: "PLA Navy carriers whose location text names Yuchi Naval Base, Qingdao (North Sea Fleet home port)",
  },
  {
    nodeId: "cn-south-fleet",
    scope: "foreign",
    tokens: ["싼야", "Sanya", "위린", "Yulin"],
    basisKo: "중국 항모 위치 문구에 싼야 위린 해군기지(남해함대 모항)가 적힌 자산",
    basisEn: "PLA Navy carriers whose location text names Yulin Naval Base, Sanya (South Sea Fleet home port)",
  },
  {
    nodeId: "ru-north-fleet",
    scope: "foreign",
    tokens: ["세베로모르스크"],
    basisKo: "러시아 기함 위치 문구에 세베로모르스크(북방함대 모항)가 적힌 자산",
    basisEn: "Russian flagship entries whose location text names Severomorsk (Northern Fleet home port)",
  },
  {
    nodeId: "uk-navy",
    scope: "foreign",
    tokens: ["포츠머스", "Portsmouth"],
    basisKo: "영국 항모 위치 문구에 포츠머스 해군기지(해군사령부 모항)가 적힌 자산",
    basisEn: "Royal Navy carriers whose location text names HMNB Portsmouth (Navy Command home port)",
  },
  {
    nodeId: "fr-fan",
    scope: "foreign",
    tokens: ["톨롱", "Toulon"],
    basisKo: "프랑스 항모 위치 문구에 툴롱 해군기지(해군작전전력 모항)가 적힌 자산",
    basisEn: "French carrier whose location text names Toulon Naval Base (Force d'action navale home port)",
  },
  {
    nodeId: "jp-sdf",
    scope: "foreign",
    tokens: ["요코스카", "구레"],
    basisKo: "일본 호위함 위치 문구에 요코스카·구레(자위함대 수상함전대 모항)가 적힌 자산",
    basisEn: "JMSDF carriers whose location text names Yokosuka or Kure (Self-Defense Fleet surface groups)",
  },
];

const RULE_BY_NODE = new Map(MAJOR_OOB_FLAGSHIP_RULES.map((rule) => [rule.nodeId, rule]));

export function flagshipAssetFromUs(c: UsCarrier): MajorOobFlagshipAsset {
  return {
    id: c.id,
    name: c.name,
    hull: c.hull,
    lat: c.lat,
    lng: c.lng,
    status: c.status,
    location: c.location,
    asOf: c.asOf,
    evidenceUrl: c.evidenceUrl,
    origin: "us",
  };
}

export function flagshipAssetFromForeign(c: ForeignCarrier): MajorOobFlagshipAsset {
  return {
    id: c.id,
    name: c.foreign.nameEn ?? c.name,
    nameKo: c.foreign.nameKo,
    hull: c.hull,
    lat: c.lat,
    lng: c.lng,
    status: c.status,
    location: c.location,
    locationEn: c.foreign.locationEn,
    asOf: c.asOf,
    evidenceUrl: c.evidenceUrl,
    origin: "foreign",
    country: c.foreign.country,
  };
}

function tokenHit(location: string, tokens: readonly string[]): boolean {
  const text = location.toLowerCase();
  return tokens.some((t) => text.includes(t.toLowerCase()));
}

/**
 * 지휘부 노드 하나에 붙는 추적 자산 목록.
 * 규칙이 없거나 자산이 비어 있으면 빈 배열 — 지어내지 않는다.
 */
export function resolveFlagshipLinksForNode(
  nodeId: string,
  assets: { usCarriers: readonly UsCarrier[]; foreignCarriers: readonly ForeignCarrier[] },
): MajorOobFlagshipLink[] {
  const rule = RULE_BY_NODE.get(nodeId);
  if (!rule) return [];
  if (!majorOobNodeById(nodeId)) return [];
  const pool: MajorOobFlagshipAsset[] =
    rule.scope === "us"
      ? assets.usCarriers.map(flagshipAssetFromUs)
      : assets.foreignCarriers.map(flagshipAssetFromForeign);
  const out: MajorOobFlagshipLink[] = [];
  const seen = new Set<string>();
  for (const asset of pool) {
    if (seen.has(`${asset.origin}:${asset.id}`)) continue;
    if (!Number.isFinite(asset.lat) || !Number.isFinite(asset.lng)) continue;
    if (!tokenHit(asset.location, rule.tokens)) continue;
    seen.add(`${asset.origin}:${asset.id}`);
    out.push({ nodeId, asset, basisKo: rule.basisKo, basisEn: rule.basisEn });
  }
  return out;
}

/**
 * 사이트(같은 본부에 모인 지휘부 묶음) 전체의 추적 자산 목록.
 * 한 자산이 여러 노드에 걸리면 가장 먼저 나온 연결 하나만 남긴다.
 */
export function resolveFlagshipLinksForSite(
  nodeIds: readonly string[],
  assets: { usCarriers: readonly UsCarrier[]; foreignCarriers: readonly ForeignCarrier[] },
): MajorOobFlagshipLink[] {
  const out: MajorOobFlagshipLink[] = [];
  const seen = new Set<string>();
  for (const nodeId of nodeIds) {
    for (const link of resolveFlagshipLinksForNode(nodeId, assets)) {
      const key = `${link.asset.origin}:${link.asset.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(link);
    }
  }
  return out;
}

/** 클릭 시 flyTo 목적지 — 연결된 추적 자산이 있으면 그 공개 위치, 없으면 함대 본부 좌표 */
export type OobFlyTarget = {
  lat: number;
  lng: number;
  /** "flagship" | "hq" */
  kind: "flagship" | "hq";
  assetId?: string;
  labelKo: string;
  labelEn: string;
};

export function resolveOobFlyTarget(args: {
  nodeId: string;
  hq: { lat: number; lng: number; hqKo: string; hqEn: string };
  assets: { usCarriers: readonly UsCarrier[]; foreignCarriers: readonly ForeignCarrier[] };
  /** 특정 자산을 고르면 그 자산으로 이동 */
  assetId?: string;
}): OobFlyTarget {
  const links = resolveFlagshipLinksForNode(args.nodeId, args.assets);
  const picked = args.assetId ? links.find((l) => l.asset.id === args.assetId) : links[0];
  if (picked) {
    return {
      lat: picked.asset.lat,
      lng: picked.asset.lng,
      kind: "flagship",
      assetId: picked.asset.id,
      labelKo: picked.asset.nameKo ?? picked.asset.name,
      labelEn: picked.asset.name,
    };
  }
  return {
    lat: args.hq.lat,
    lng: args.hq.lng,
    kind: "hq",
    labelKo: args.hq.hqKo,
    labelEn: args.hq.hqEn,
  };
}
