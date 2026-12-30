import { headlineFromGdeltSourceUrl } from "@/lib/gdeltNewsAlert";
import {
  classifyLandText,
  landNewsText,
  type LandClassifyResult,
} from "@/lib/land/landMilitaryActivity";
import { isLandLngLat } from "@/lib/landMask1deg";

/**
 * `/api/land-activity` 자료원별 가드 — 순수 함수만 둔다.
 *
 * GDELT는 질의 꼬리표(land-war·ukraine·middle-east·taiwan·korea)에 걸렸다는 이유만으로
 * 육상 활동 카드가 됐다. 질의 자체가 넓은 낱말 검색이라 «우크라이나 해바라기 수확» 같은
 * 비군사 기사도 들어왔다. 이제 같은 주소의 뉴스 스트림 기사에서 제목·요약을 찾아
 * `land && kind !== "other"`일 때만, 없으면 주소 슬러그 제목으로 같은 검증을 거쳐 남긴다.
 */

/** GDELT 질의 꼬리표 중 육상 교전·군사만 — 해상 꼬리표(maritime·pacific·atlantic…)는 뺀다 */
export const LAND_GDELT_TAGS: ReadonlySet<string> = new Set([
  "land-war",
  "ukraine",
  "middle-east",
  "taiwan",
  "korea",
]);

export type GdeltLandRow = {
  queryTag?: string | null;
  lat: number;
  lng: number;
  name?: string | null;
  url?: string | null;
};

export type GdeltNewsMatch = {
  title: string;
  titleKo?: string | null;
  summary?: string | null;
  category?: string | null;
};

export type GdeltLandClassification = {
  title: string;
  titleKo: string | null;
  summary: string | null;
  category: string | null;
  verdict: LandClassifyResult;
};

/** 주소 비교 키 — 호스트·경로·쿼리를 소문자로 맞추고 끝 슬래시·조각을 지운다 */
export function normalizeLandLinkKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${parsed.protocol}//${parsed.host}${path}${parsed.search}`.toLowerCase();
  } catch {
    return trimmed.replace(/\/+$/, "").toLowerCase();
  }
}

/**
 * GDELT 행 하나가 육상 활동 카드로 나갈 자격이 있는지.
 * 자격이 있으면 카드에 싣는 제목·요약·분류와 함께 돌려주고, 아니면 null.
 */
export function classifyGdeltPointForLand(
  row: GdeltLandRow,
  matched?: GdeltNewsMatch | null,
): GdeltLandClassification | null {
  const tag = (row.queryTag ?? "").toLowerCase();
  if (!LAND_GDELT_TAGS.has(tag)) return null;
  if (!Number.isFinite(row.lat) || !Number.isFinite(row.lng)) return null;
  // 바다 좌표(해협·항로 기사)는 육상이 아니다
  if (!isLandLngLat(row.lng, row.lat)) return null;

  const title = (matched?.title ?? "").trim() || headlineFromGdeltSourceUrl(row.url) || "";
  if (!title) return null;
  const titleKo = matched?.titleKo?.trim() || null;
  const summary = matched?.summary?.trim() || null;
  const category = matched?.category ?? null;

  const text = landNewsText({ title, titleKo, summary });
  const verdict = classifyLandText(text, {
    title,
    titleKo,
    link: row.url ?? null,
    category,
  });
  // 약한 낱말만 걸려 kind가 other이거나, 육상 군사활동이 아니면 버린다
  if (!verdict.land || verdict.kind === "other") return null;
  return { title, titleKo, summary, category, verdict };
}

/**
 * 훈련 행이 육상 레이어에 들어갈 자격이 있는지.
 * 해상 판정 훈련은 좌표가 육지로 찍혀 있어도 넣지 않는다 — `verdict.land` 필수.
 */
export function exerciseRowQualifiesForLand(
  verdict: { land: boolean },
  coord: { lat: number; lng: number } | null,
): boolean {
  if (!verdict.land) return false;
  if (coord && !isLandLngLat(coord.lng, coord.lat)) return false;
  return true;
}
