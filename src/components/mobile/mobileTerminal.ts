/**
 * 폰 앱 껍데기 — IBM Carbon g100 + Bloomberg 터미널 한 벌.
 *
 * 값은 데스크톱 `globals.css`의 `--cv-term-*` 토큰과 같은 색이다.
 * 바탕 #02040a · 표면 #0f172a · 올린 표면 #1e293b · 1px 선 #334155 ·
 * 본문 #f1f5f9 / #cbd5e1 / #94a3b8 · 시각 #64748b · 호박 #f59e0b ·
 * 상승 #34d399 · 하락 #ef4444 · 정보 #38bdf8.
 *
 * 기하는 IBM Carbon 그대로다: 2px 모서리, 1px 헤어라인, 등폭(tabular) 숫자.
 * 종이색(#f5efe4)은 사건 파일·공식 원문·심층 보고서 안에만 남긴다.
 */
export const MT = {
  bg: "#02040a",
  panel: "#0f172a",
  raised: "#1e293b",
  line: "#334155",
  lineSoft: "rgba(51,65,85,0.62)",
  // 2026-12-21 실측 감사: 흐린 보조 텍스트(#64748b)가 #02040a 위에서 대비가 낮아 한 단계 올렸다
  text: "#f1f5f9",
  text2: "#d3dce8",
  text3: "#b1bfd0",
  muted: "#8ea1b6",
  amber: "#f59e0b",
  up: "#34d399",
  down: "#ef4444",
  info: "#38bdf8",
  amberWash: "rgba(245,158,11,0.12)",
  upWash: "rgba(52,211,153,0.12)",
  downWash: "rgba(239,68,68,0.12)",
  infoWash: "rgba(56,189,248,0.10)",
} as const;

/** 섹션 머리 — 데스크톱 DESK_LABEL과 같은 호박색 대문자 모노 */
export const MT_SECTION =
  "font-mono text-micro font-bold uppercase tracking-[0.14em] text-cv-amberText";

/** 시세·등락률·시각·건수 — 등폭 숫자 */
export const MT_NUM = "font-mono tabular-nums";

/** 카드 표면 — 1px 헤어라인 · 2px 모서리 */
export const MT_CARD = "rounded-[2px] border border-cv-termLine bg-cv-termPanel";

/** 목록 행·버튼의 눌림 피드백 — 모션 줄이기 대응은 호출부에서 motion-reduce:transition-none으로 건다 */
export const MT_PRESS = "active:bg-cv-termLine/40";

/** 접힌 구획의 화살표 색 */
export const MT_CHEVRON = "text-cv-termMuted";

/** 바탕 결 — paper는 사건 파일·원문 안에서만, terminal은 앱 껍데기 전부 */
export type MobileTone = "paper" | "terminal";
