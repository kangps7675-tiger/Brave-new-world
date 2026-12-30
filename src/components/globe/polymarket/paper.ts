/**
 * Polymarket 보고서 창 — 사건 파일(ParchmentDossier)과 같은 미색 종이·짙은 잉크.
 * 색을 여기 한 곳에 모아 두어 창·팝오버·그래프가 같은 종이를 쓴다.
 *
 * 2026-12-27 필성 「예측시장 버튼 누르면 폴리마켓 창 … IBM 컨셉 맞추고」: 값은 CSS 변수(`--pm-*`)를 먼저 읽고
 * 없으면 종이 색으로 떨어진다. 시장 큰 창의 「폴리마켓·칼시」 칸은 `PM_TERMINAL_VARS`(IBM Carbon g100 먹색)를 걸어
 * 그 안의 목록·띠·그래프가 같은 터미널 색을 쓴다. 보고서 창(`PolymarketFocusModal`, body로 포털)과 다른 화면은
 * 변수가 없으니 그대로 종이다.
 */
export const PM_PAPER = "var(--pm-paper, #F5EFE4)";
export const PM_PAPER_SOFT = "var(--pm-paper-soft, #FBF6EA)";
export const PM_PAPER_DEEP = "var(--pm-paper-deep, #F3E6C8)";
export const PM_INK = "var(--pm-ink, #141310)";
export const PM_BODY = "var(--pm-body, #3A362E)";
export const PM_MUTED = "var(--pm-muted, #5B4F3D)";
export const PM_FAINT = "var(--pm-faint, #665E50)";
export const PM_RULE = "var(--pm-rule, #DDD4C3)";
export const PM_RULE_ROW = "var(--pm-rule-row, #E8E0D1)";
export const PM_ALERT = "var(--pm-alert, #8E2A20)";
export const PM_WARN = "var(--pm-warn, #A9631B)";
export const PM_OK = "var(--pm-ok, #1F6B62)";

/** 종이 위 구분선 — 굵기까지 맞춘다 */
export const PM_HAIRLINE = "1px solid var(--pm-rule, #DDD4C3)";

/**
 * IBM Carbon g100(먹색) 값 — 시장 큰 창 「폴리마켓·칼시」 칸에 style로 건다.
 * gray 100 바탕 · gray 90/80 표면 · gray 10 글자 · green 40 · red 40 · yellow 30.
 */
export const PM_TERMINAL_VARS: Record<string, string> = {
  "--pm-paper": "#161616",
  "--pm-paper-soft": "#262626",
  "--pm-paper-deep": "#393939",
  "--pm-ink": "#f4f4f4",
  "--pm-body": "#c6c6c6",
  "--pm-muted": "#a8a8a8",
  "--pm-faint": "#8d8d8d",
  "--pm-rule": "#393939",
  "--pm-rule-row": "#262626",
  "--pm-alert": "#ff8389",
  "--pm-warn": "#f1c21b",
  "--pm-ok": "#42be65",
};
