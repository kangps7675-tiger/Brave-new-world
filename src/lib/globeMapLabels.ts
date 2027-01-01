/**
 * 지구본 위 짧은 이름표(온맵 라벨) — 어떤 선·시설에 이름표를 달고, 얼마나 먼저 띄울지.
 *
 * 2027-01-01 지시(「범례말고 지구본에서 바로 뭔지 보일 수 있게」)로, 주요 선(해저케이블·
 * 파이프라인·항로·전략 회랑)과 시설 점(LNG·정유·데이터센터·IXP·해협)에 짧은 이름표를 단다.
 * 라벨 레이어(`MapGlobeView`)는 `text-allow-overlap: false` + `symbol-sort-key`로 겹치지 않는
 * 것만 고르고, 이 표의 `rank`가 낮을수록(중요할수록) 먼저 뜬다.
 *
 * 순수 함수만 둔다(React·DOM 없음).
 */

/** 선 이름표 — kind별 우선순위(작을수록 먼저) */
export const PATH_LABEL_RANK: Readonly<Record<string, number>> = {
  "strategic-corridor": 10,
  "submarine-cable": 18,
  "bri-trade": 24,
  "us-dfc-supply": 24,
  "oil-pipeline": 26,
  "gas-pipeline": 26,
  "subsea-pipeline": 26,
  "shipping-lane": 34,
  "maritime-route": 40,
};

/** 점 이름표 — kind별 우선순위(작을수록 먼저) */
export const POINT_LABEL_RANK: Readonly<Record<string, number>> = {
  chokepoint: 6,
  "logistics-hub": 8,
  "lng-terminal": 14,
  "oil-refinery": 16,
  "ai-data-center": 20,
  "internet-exchange": 22,
  "nuclear-site": 24,
  "gem-nuclear": 24,
  dam: 30,
};

export const MAP_LABEL_MAX_CHARS = 34;

/** 이름을 한 줄 이름표로 — 공백 정리, 너무 길면 말줄임 */
export function shortMapLabel(name: string | null | undefined, max: number = MAP_LABEL_MAX_CHARS): string {
  const text = String(name ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1).trimEnd()}…`;
}

export type GlobeMapLabel = { label: string; rank: number };

/** 선(path) 이름표 — 이름표 대상 kind가 아니거나 이름이 비면 null */
export function pathMapLabel(kind: string | null | undefined, name: string | null | undefined): GlobeMapLabel | null {
  const rank = kind ? PATH_LABEL_RANK[kind] : undefined;
  if (rank == null) return null;
  const label = shortMapLabel(name);
  if (!label) return null;
  return { label, rank };
}

/** 점(point) 이름표 — 이름표 대상 시설이 아니거나 이름이 비면 null */
export function pointMapLabel(kind: string | null | undefined, name: string | null | undefined): GlobeMapLabel | null {
  const rank = kind ? POINT_LABEL_RANK[kind] : undefined;
  if (rank == null) return null;
  const label = shortMapLabel(name);
  if (!label) return null;
  return { label, rank };
}
