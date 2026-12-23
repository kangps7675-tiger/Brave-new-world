/**
 * 우측 도크 탭 구성 — 칸들을 세 칸으로 묶는다.
 *
 *   전선·육상 : 전선 속보 + 육상 군사활동
 *   해양      : 선박 사건 + 전쟁위험 보험료 + 해역 + 5대양
 *   동향      : 충돌 추세
 *
 * Polymarket은 도크에서 빠져 상단 nav 칩으로 옮겼다(2026-12-13).
 * 도크 대신 «늘 보이는 확률»이 nav에 있고, 전체 목록·보고서 창은 그 칸에서 열린다.
 *
 * 안쪽 화면(알약)이 바뀔 때 지구본 레이어를 켜고 끄는 상태도 여기서 정한다.
 * 예전에는 도크 탭 id 하나로 setNavalPanelOpen/setLandPanelOpen을 정했는데,
 * 탭이 합쳐지면서 «어느 탭의 어느 화면인가»를 같이 봐야 한다.
 */

export type DockTabId = "front" | "maritime" | "trend";
export type FrontViewId = "front" | "ground";
export type MaritimeViewId = "ships" | "insurance" | "sea" | "oceans";

export const DOCK_TAB_IDS: readonly DockTabId[] = ["front", "maritime", "trend"];

export function isFrontViewId(id: string | null | undefined): id is FrontViewId {
  return id === "front" || id === "ground";
}

export function isMaritimeViewId(id: string | null | undefined): id is MaritimeViewId {
  return id === "ships" || id === "insurance" || id === "sea" || id === "oceans";
}

/** 탭을 열었을 때 처음 보여 줄 화면 */
export function defaultViewFor(tab: DockTabId): FrontViewId | MaritimeViewId | null {
  if (tab === "front") return "front";
  if (tab === "maritime") return "ships";
  return null;
}

/** 지금 화면이 지구본 레이어(군사 활동 표시)를 켜야 하는지 */
export function dockLayerFlags(
  tab: string | null | undefined,
  frontView: FrontViewId,
  maritimeView: MaritimeViewId,
): { navalPanelOpen: boolean; landPanelOpen: boolean } {
  return {
    navalPanelOpen: tab === "maritime" && maritimeView === "oceans",
    landPanelOpen: tab === "front" && frontView === "ground",
  };
}
