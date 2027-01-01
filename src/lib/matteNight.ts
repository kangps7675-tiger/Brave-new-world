import type { BasemapMode } from "@/lib/basemapMode";

/**
 * 매트 옵시디언 지도 위 「은은한 ISS 야경」 — 2027-01-01 필성 지시.
 *
 * `"ISS 야경은 기본 적용. 할까말까 토글로 둘까"` → 추천안(`힘 뺀 버전으로 기본 ON + 토글 유지`) 승인.
 * 기본 매트 옵시디언 바탕(`#05070A` / `#0E131A`) 위에 기존 야간 도시 불빛 레이어를
 * 밝기·투명도 35%로 눌러 깔아, 크림슨·시안 발광선과 싸우지 않으면서 화면 깊이만 살린다.
 *
 * 새 셰이더·고해상도 텍스처는 만들지 않는다 — 기존 `nightLightsGlobalOpacity` /
 * `cityGlowOpacity` / `nightLightsHeatWeight`가 내는 불투명도·가중치에 이 배율만 곱한다.
 * 구름·태양 반사까지 들어간 전체 ISS 실사 지형(`basemapMode === "terrain"`)은 종전 그대로 1배다.
 */
export const MATTE_NIGHT_LIGHTS_SCALE = 0.35;

/** 바탕 지도별 야간 불빛 배율 — 인텔(매트 옵시디언)만 0.35, ISS 실사 지형은 1 */
export function nightLightsMatteScale(mode: BasemapMode): number {
  return mode === "terrain" ? 1 : MATTE_NIGHT_LIGHTS_SCALE;
}
