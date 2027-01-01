import type { GlobeLodTier } from "@/lib/globeLod";

/**
 * 인프라 HTML 마커의 이름 라벨 저줌 겹침 정리 (2027-01-01 지시).
 *
 * LNG 터미널 등 인프라 라벨은 MapLibre symbol 레이어가 아니라 HTML 마커(`createInfraStaticBadge`)라
 * MapLibre 의 text-allow-overlap 같은 충돌 회피를 타지 않는다. 그래서 페르시아만에서
 * `QatarEnergy LNG (N)` · `QatarEnergy LNG (S)` 가 같은 픽셀에 겹치고, 유럽에서도
 * `Wilhelmshaven FSRU` · `Wilhelmshaven TES FSRU`, `Ravenna RSRU` · `Ravenna LNG Terminal` 처럼
 * 이웃 라벨이 한 덩어리로 뭉쳤다.
 *
 * 여기서는 **지도를 그리지 않고** 지리 좌표만으로 라벨 자리 다툼을 정한다:
 *  - 라벨을 다는 대상은 `tier <= 1` (기존 `createInfraStaticBadge` 규칙과 같다).
 *  - 우선순위(종류 → tier → 짧은 이름 → id)대로 한 자리씩 앉히고, 먼저 앉은 라벨과
 *    LOD 단계별 최소 간격(도) 안에 들면 그 라벨은 숨긴다.
 *  - LOD 가 가까워질수록 최소 간격이 좁아져, 확대하면 이웃 라벨이 다시 하나씩 나타난다.
 *    (전지구 뷰에서 9px 글자 라벨이 겹치지 않을 만큼의 대략적 각거리 — 정밀 픽셀 계산이 아니다.)
 *
 * 반환값은 **라벨을 숨길 id 집합**뿐이다 — 마커·아이콘은 그대로 둔다.
 */

export type InfraLabelPoint = {
  id: string;
  kind: string;
  name: string;
  lat: number;
  lng: number;
  tier?: number;
};

/** 라벨 자리를 지킬 우선순위 — 작을수록 먼저 앉는다. 병목이 맨 앞, LNG 는 그 다음 */
const KIND_LABEL_PRIORITY: Record<string, number> = {
  chokepoint: 0,
  "critical-node": 1,
  "logistics-hub": 2,
  "lng-terminal": 3,
  "nuclear-site": 4,
  port: 5,
  resource: 6,
  airport: 7,
  "economic-center": 8,
};

/** LOD 단계별 두 라벨 중심이 이만큼(도)은 떨어져 있어야 겹치지 않는다 */
export const MIN_INFRA_LABEL_SEPARATION_DEG: Record<GlobeLodTier, number> = {
  global: 4.5,
  continent: 2.2,
  regional: 1.0,
  near: 0.35,
  village: 0.08,
};

/** 기존 라벨 표시 규칙 — 이 종류들이 라벨 후보다(데이터센터는 이름 없음) */
export function isInfraLabelCandidate(p: Pick<InfraLabelPoint, "kind" | "tier">): boolean {
  if (p.kind === "ai-data-center") return false;
  return p.kind === "chokepoint" || p.kind === "critical-node" || (p.tier ?? 3) <= 1;
}

function labelRank(p: InfraLabelPoint): number {
  return KIND_LABEL_PRIORITY[p.kind] ?? 6;
}

/** 경도 방향 거리는 위도에 따라 줄어든다 — 화면에서의 거리감에 맞춘 각거리(도) */
function angularDistanceDeg(a: InfraLabelPoint, b: InfraLabelPoint): number {
  const midLat = ((a.lat + b.lat) / 2) * (Math.PI / 180);
  const dLng = Math.abs(a.lng - b.lng) * Math.cos(midLat);
  return Math.hypot(a.lat - b.lat, dLng);
}

export function declutterInfraLabelIds(
  points: readonly InfraLabelPoint[],
  tier: GlobeLodTier,
): Set<string> {
  const hidden = new Set<string>();
  const candidates = points.filter(isInfraLabelCandidate);
  if (candidates.length < 2) return hidden;
  const minSep = MIN_INFRA_LABEL_SEPARATION_DEG[tier] ?? 0;

  const ranked = candidates.slice().sort((a, b) => {
    const byKind = labelRank(a) - labelRank(b);
    if (byKind !== 0) return byKind;
    const byTier = (a.tier ?? 3) - (b.tier ?? 3);
    if (byTier !== 0) return byTier;
    const byName = a.name.length - b.name.length;
    if (byName !== 0) return byName;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

  // 격자 해시 — 경도는 위도에 따라 줄어드는 화면 거리(cos 위도)로 접어 넣어 고위도에서도 이웃 칸만 보면 된다
  const cell = Math.max(minSep, 0.01);
  const grid = new Map<string, InfraLabelPoint[]>();
  const scaledLng = (p: Pick<InfraLabelPoint, "lat" | "lng">) =>
    p.lng * Math.cos((p.lat * Math.PI) / 180);
  const cellKey = (lat: number, lngScaled: number) =>
    `${Math.floor(lat / cell)}:${Math.floor(lngScaled / cell)}`;

  for (const p of ranked) {
    const baseLat = Math.floor(p.lat / cell);
    const baseLng = Math.floor(scaledLng(p) / cell);
    let blocked = false;
    for (let dy = -1; dy <= 1 && !blocked; dy += 1) {
      for (let dx = -1; dx <= 1 && !blocked; dx += 1) {
        const bucket = grid.get(`${baseLat + dy}:${baseLng + dx}`);
        if (!bucket) continue;
        for (const other of bucket) {
          if (angularDistanceDeg(p, other) < minSep) {
            blocked = true;
            break;
          }
        }
      }
    }
    if (blocked) {
      hidden.add(p.id);
      continue;
    }
    const key = cellKey(p.lat, scaledLng(p));
    const bucket = grid.get(key);
    if (bucket) bucket.push(p);
    else grid.set(key, [p]);
  }
  return hidden;
}
