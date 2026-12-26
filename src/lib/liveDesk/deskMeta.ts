/**
 * 우측 「속보」 창과 하단 「시그널」 서랍이 함께 쓰는 분류·이름표.
 *
 * 2026-12-26 배치: 우측 창은 속보 카드 목록만 남기고(분류 탭 다섯),
 * 시그널 보드·UKMTO·국방부·군사동향은 하단 서랍 「시그널」로 내렸다.
 * 두 곳이 같은 분류를 쓰도록 판별 규칙과 이름표를 여기 한 곳에 둔다.
 */
import { isMajorConfirmedStrike } from "@/lib/liveuamap/majorStrike";
import { classifyRegionalPosture } from "@/lib/liveuamap/regionalPosture";
import type { StackItem } from "@/lib/incidentStack/build";
import { PRIMARY_AXIS_FILTERS, type PrimaryAxisFilter } from "@/lib/liveDesk/peacetimeOsintBrief";

export type DeskCategory = "flash" | "ship" | "strike" | "posture" | "front" | "exercise" | "charge" | "closure";

export function deskCategory(item: StackItem, isShip: boolean): DeskCategory {
  if (isShip) return "ship";
  if (item.source === "rss" || item.source === "newfeeds") return "flash";
  const ev = item.liveua;
  if (ev && isMajorConfirmedStrike(ev)) return "strike";
  const posture = classifyRegionalPosture(
    ev ?? { title: item.title, body: item.detail ?? "", titleKo: "", bodyKo: "", tags: [], lat: item.lat, lng: item.lng },
  );
  if (posture?.kind === "exercise" || posture?.kind === "charge" || posture?.kind === "closure") return posture.kind;
  if (posture) return "posture";
  return "front";
}

export const DESK_CATEGORY_ORDER: readonly DeskCategory[] = ["strike", "flash", "ship", "charge", "exercise", "closure", "posture", "front"];

/** 시그널 서랍 카테고리 — 4축 + UKMTO(상선 피습·나포·의심활동 공식 경보) + 국방부(공식 발표 적재칸) + 군사동향(군사 이동·전개·훈련) */
export type DeskSignalCategory = PrimaryAxisFilter | "ukmto" | "defense" | "mil";

/** 시그널 서랍 카테고리 탭 순서 — 전체 · UKMTO · 국방부 · 군사동향 · 거시·국채 · 에너지·해운 · 통상·제재 · 안보·전보 */
export const DESK_SIGNAL_CATEGORY_TABS: readonly DeskSignalCategory[] = [
  PRIMARY_AXIS_FILTERS[0] ?? "all",
  "ukmto",
  "defense",
  "mil",
  ...PRIMARY_AXIS_FILTERS.slice(1),
];

/** 시그널 서랍 카테고리 탭 이름 — 웹·모바일 공용, 한/영 */
export const DESK_SIGNAL_CATEGORY_LABEL: Record<DeskSignalCategory, { ko: string; en: string }> = {
  all: { ko: "전체", en: "All" },
  macro: { ko: "거시·국채", en: "Macro · Rates" },
  energy: { ko: "에너지·해운", en: "Energy · Shipping" },
  trade: { ko: "통상·제재", en: "Trade · Sanctions" },
  security: { ko: "안보·전보", en: "Security · Dispatches" },
  ukmto: { ko: "UKMTO", en: "UKMTO" },
  defense: { ko: "국방부", en: "Defense" },
  mil: { ko: "군사동향", en: "Mil. Moves" },
};

/** 우측 속보 창의 카테고리 칩 — 속보(WIRE) 갈래만. UKMTO·국방부·군사동향 칩은 하단 시그널 서랍으로 갔다 */
export const FLASH_LIST_CATEGORY_TABS: readonly DeskSignalCategory[] = DESK_SIGNAL_CATEGORY_TABS.filter(
  (id) => id !== "ukmto" && id !== "defense" && id !== "mil",
);

/**
 * 맨 위 한 묶음 — 지금 올라와 있는 예측 시장과 붙은 속보.
 * 분류(`DeskCategory`)와 나란히 두되, 카드 안의 분류 표기는 그대로 둔다
 * (붙은 속보가 속보인지 타격인지는 카드가 계속 말한다).
 */
export const PINNED_MARKET_GROUP = "market-linked" as const;
export type DeskGroupId = DeskCategory | typeof PINNED_MARKET_GROUP;
/** 위로 올릴 최대 건수 — 더 많으면 나머지는 제 분류 자리에 그대로 둔다 */
export const PINNED_MARKET_LIMIT = 6;

/** 분류 이름과 색 — 수신함에서는 이름표가 아니라 작은 색 점과 글자만 쓴다. */
export const CAT_LABEL: Record<DeskGroupId, { ko: string; en: string; ink: string }> = {
  [PINNED_MARKET_GROUP]: { ko: "예측시장 연동", en: "Market-linked", ink: "#f59e0b" },
  flash: { ko: "속보", en: "Flash", ink: "#ef4444" },
  ship: { ko: "선박", en: "Ship", ink: "#38bdf8" },
  strike: { ko: "타격", en: "Strike", ink: "#f59e0b" },
  charge: { ko: "기소", en: "Charge", ink: "#f59e0b" },
  exercise: { ko: "훈련", en: "Exercise", ink: "#34d399" },
  closure: { ko: "폐쇄·항의", en: "Closure", ink: "#f59e0b" },
  posture: { ko: "정세", en: "Posture", ink: "#38bdf8" },
  front: { ko: "전선", en: "Front", ink: "#94a3b8" },
};
