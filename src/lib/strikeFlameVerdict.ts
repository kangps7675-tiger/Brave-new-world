/**
 * 공습 불꽃 한 점의 확인 상태. 속보 데스크·양피지·지도 콜아웃이 쓰는 판정과 같은 함수
 * (`computeFlashVerdict`, 같은 사건을 다룬 독립 매체 수)를 쓰고, 판정 기준은 바꾸지 않는다.
 * 불꽃은 사건 파일과 id가 다르므로 제목·본문으로 같은 사건 기사를 찾는다.
 */
import { flashMatchText } from "@/lib/news/matchText";
import { computeFlashVerdict, type FlashVerdict } from "@/lib/news/flashVerdict";
import type { NewsStreamItem } from "@/lib/news/types";
import { articlesForFlash } from "@/lib/officialDocs/match";
import type { StrikeFlame } from "@/lib/strikeFlames";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";

/** UKMTO 공격 경보가 같은 사건으로 보이는 거리(km)와 시간 — 불꽃끼리 합칠 때와 같은 기준 */
const UKMTO_MATCH_KM = 30;
const UKMTO_MATCH_MS = 12 * 3_600_000;
const KM_PER_DEG = 111;

/**
 * UKMTO(영국 해군 해상무역작전본부)가 같은 시간·장소에 `Attack` 경보를 낸 불꽃인가.
 * UKMTO는 언론이 아니라 공식 기관이라 매체 수로는 세지 않고, 있으면 최소 「유력」으로 올린다.
 */
export function hasUkmtoAttackNear(flame: StrikeFlame, ukmto: readonly UkmtoIncidentPoint[]): boolean {
  const at = Date.parse(flame.publishedAt);
  if (!Number.isFinite(at)) return false;
  for (const u of ukmto) {
    if (u.incidentTypeName !== "Attack") continue;
    const when = Date.parse(u.utcDateOfIncident ?? u.utcDateCreated ?? "");
    if (!Number.isFinite(when) || Math.abs(when - at) > UKMTO_MATCH_MS) continue;
    const dLat = (u.lat - flame.lat) * KM_PER_DEG;
    const dLng = (u.lng - flame.lng) * KM_PER_DEG * Math.cos((flame.lat * Math.PI) / 180);
    if (Math.hypot(dLat, dLng) <= UKMTO_MATCH_KM) return true;
  }
  return false;
}

export function strikeFlameVerdict(
  flame: StrikeFlame,
  newsPool: readonly NewsStreamItem[],
  ukmto: readonly UkmtoIncidentPoint[] = [],
): FlashVerdict {
  const at = Date.parse(flame.publishedAt);
  if (!Number.isFinite(at)) return "nodata";
  const text = flashMatchText({ title: flame.title, detail: flame.body });
  const articles = articlesForFlash(text, at, newsPool, flame.url);
  const { verdict } = computeFlashVerdict(
    articles.map((row) => ({
      publisher: row.source,
      source: row.source,
      trustTier: row.tier,
      title: row.title,
      summary: row.summary,
      link: row.url,
      outletVetted: row.outletVetted,
    })),
  );
  // 확인은 그대로 두고, 유력보다 낮은 칸(단독·자료 없음)만 UKMTO 경보가 있으면 유력으로 올린다
  if ((verdict === "solo" || verdict === "nodata") && hasUkmtoAttackNear(flame, ukmto)) return "likely";
  return verdict;
}

/** 지도에서 불꽃을 그리는 투명도 — 확인이 가장 또렷하고 자료 없음이 가장 옅다. 대부분이 자료 없음이어도 지도가 흐려 보이지 않도록 하한을 0.55로 둔다 */
export const FLAME_OPACITY_BY_VERDICT: Record<FlashVerdict, number> = {
  confirmed: 1,
  likely: 0.88,
  solo: 0.72,
  nodata: 0.55,
};
