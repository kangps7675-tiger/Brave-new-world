/**
 * 하단 뉴스창(IntelNewsSheet)과 그 창에서 여는 뉴스 인사이트 창이 같이 쓰는 스타일.
 *
 * 방향(2026-12-25, 필성 지시 「하단부 UI 통일」):
 *  - 바탕은 거의 검정 한 장(`--sheet-bg`), 칸 구분은 흰색 8~12% 헤어라인.
 *  - 글자 위계는 흰색 투명도 네 단계(100 / 80 / 55 / 40)로만 나눈다. 탭마다 색을 바꾸지 않는다.
 *  - 강조색은 앰버 한 가지다. 고른 탭 밑줄, 주요 단추(인사이트) 테두리, 키보드 포커스에만 쓴다.
 *  - 확인·속보·당사자 매체처럼 뜻이 있는 색 표시는 남기되, 바탕을 칠하지 않고 글자와 얇은 테두리로만 둔다.
 */

/** 탭(속보·기업·시장·거시·인물·영상…) — 고른 탭은 앰버 밑줄 */
export function sheetTabClass(active: boolean): string {
  return `shrink-0 border-b-2 px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60 ${
    active ? "border-amber-300 text-white" : "border-transparent text-white/55 hover:text-white/85"
  }`;
}

/** 탭 옆 건수 */
export const SHEET_TAB_COUNT = "ml-1.5 text-micro font-medium tabular-nums text-white/40";

/** 탭 줄·필터 줄의 바깥 상자 */
export const SHEET_BAR = "flex shrink-0 gap-1 overflow-x-auto border-b border-white/10 px-3";

/** 필터 칩(전장·장르·시장 갈래) */
export function sheetChipClass(active: boolean, hasItems = true): string {
  if (active) {
    return "shrink-0 rounded-full border border-amber-300/60 bg-amber-300/10 px-3 py-1 text-xs font-medium text-amber-50 transition focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60";
  }
  if (!hasItems) {
    return "shrink-0 rounded-full border border-white/5 px-3 py-1 text-xs font-medium text-white/30 transition";
  }
  return "shrink-0 rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-white/70 transition hover:border-white/25 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60";
}

/** 기사 줄 밑의 보조 단추(지도·사건 파일·원문·근거 문서) */
export const SHEET_ACTION =
  "inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-0.5 text-micro font-medium text-white/80 transition hover:border-white/30 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60";

/** 기사 줄 밑의 주요 단추(인사이트) — 앰버는 여기 한 곳 */
export const SHEET_ACTION_PRIMARY =
  "inline-flex items-center gap-1 rounded-md border border-amber-300/50 bg-amber-300/10 px-2 py-0.5 text-micro font-semibold text-amber-50 transition hover:bg-amber-300/20 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60";

/** 「← 목록」 — 하단 뉴스창에서 연 창에서 그 목록으로 돌아가는 단추 */
export const SHEET_BACK =
  "inline-flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-meta font-medium text-white/85 transition hover:border-white/30 hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60";

/**
 * 기사 갈래 표시(확인·보완·속보·시장 갈래) — 바탕을 칠하지 않는다.
 * tone은 뜻을 지닌 색만 받는다.
 */
export function sheetTagClass(tone: "verified" | "secondary" | "breaking" | "neutral"): string {
  const ink =
    tone === "verified"
      ? "border-emerald-300/35 text-emerald-200"
      : tone === "breaking"
        ? "border-rose-300/40 text-rose-200"
        : tone === "secondary"
          ? "border-white/20 text-white/75"
          : "border-amber-300/35 text-amber-100";
  return `justify-self-start rounded-[2px] border px-1.5 py-0.5 text-micro font-semibold leading-none ${ink}`;
}
