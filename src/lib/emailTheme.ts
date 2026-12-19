/**
 * 메일 스타일의 단일 출처 — 순수 모듈(워커·테스트 공용, 앱 별칭(@/) import 금지).
 *
 * 메일 프로그램은 외부 CSS·스크립트를 막고 <style>도 믿을 수 없어서, 기본 모양은 태그마다 인라인 스타일로 박아야 한다.
 * 그 인라인 스타일을 여기 한 곳(토큰 → 이름 붙은 스타일)에서만 만들고, 렌더러는 `a("card")`처럼 이름으로만 부른다.
 * 같은 이름이 class(cv-card)로도 붙으므로 EMAIL_CSS의 다크 모드·좁은 화면 규칙이 그 이름을 잡는다.
 *
 * 2026-12-19 — 이메일 UI 1번 시안: **헤더만 #02040a 터미널 다크바, 본문은 깔끔한 라이트 카드**.
 *   1) 맨 위 머리띠는 웹 터미널과 같은 #02040a 바탕 + 고정폭 배지 `VERDICTGLOBE // MORNING BRIEF`
 *      (호박 #f59e0b · 시안 #22d3ee 포인트, #334155 테두리).
 *   2) 본문은 흰 카드(#ffffff / #f8fafc), 짙은 남색 잉크(#0f172a), 1px 슬레이트 테두리(#e2e8f0).
 *      Gmail·Apple Mail의 다크 모드 반전이 들어와도 본문 글자가 배경에 묻히지 않는 조합이다
 *      (다크 모드 규칙에서도 같은 라이트 값을 !important로 다시 못 박는다).
 *   3) 상세는 단색 계열로만 구분하고, 강조는 호박(#b45309, 흰 바탕에서 읽히는 진한 호박)과
 *      시안(#0e7490)으로만 한다.
 *
 * 색의 출처는 웹 터미널(`src/app/globals.css`): 바탕 #02040a · 표면 #0f172a · 올린 표면 #1e293b ·
 * 테두리 #334155 · 호박 #f59e0b · 시안 #22d3ee.
 */

export const C = {
  /** 짙은 잉크 — 본문·제목 (#0f172a) */
  ink: "#0f172a",
  /** 보조 잉크 (#334155) */
  sub: "#334155",
  /** 흐린 잉크 — 날짜·면책 (#64748b) */
  mute: "#64748b",
  /** 라이트 카드 위의 1px 실선 (#e2e8f0) */
  line: "#e2e8f0",
  /** 굵은 괘선 — 제목 밑줄 (#0f172a) */
  rule: "#0f172a",
  /** 카드(본문 바탕) — 흰색 */
  paper: "#ffffff",
  /** 살짝 밝은 회색 — 카드·표 바탕 (#f8fafc) */
  sand: "#f8fafc",
  /** 요약 상자 바탕 (#f1f5f9) */
  tint: "#f1f5f9",
  /** 메일 바깥 바탕 — 옅은 슬레이트 (#eef2f7) */
  page: "#eef2f7",
  /** 링크·강조 — 짙은 남색 */
  brand: "#0f172a",
  brandSoft: "#e2e8f0",
  /** 사실·상승 */
  gain: "#047857",
  /** 하락·잃을 것 */
  loss: "#b91c1c",
  /** 판단·주의 — 흰 바탕에서 읽히는 진한 호박 */
  warn: "#b45309",
  /** 흰 바탕에서 읽히는 진한 시안 */
  cyan: "#0e7490",
  /** 머리띠 바탕 — 터미널 다크 (#02040a) */
  head: "#02040a",
  /** 머리띠 글자 (#f8fafc) */
  headInk: "#f8fafc",
  /** 머리띠 보조 글자 (#94a3b8) */
  headMute: "#94a3b8",
  /** 머리띠 테두리 — subtle #334155 */
  headLine: "#334155",
  /** 터미널 포인트 — 호박 (#f59e0b) */
  accent: "#f59e0b",
  /** 터미널 포인트 — 시안 (#22d3ee) */
  accentCyan: "#22d3ee",
} as const;

/**
 * 본문용 산세리프 — Apple 기기는 시스템 글꼴과 Apple SD Gothic Neo, Windows는 맑은 고딕,
 * 안드로이드·리눅스는 Noto Sans KR로 떨어진다(웹폰트는 메일 프로그램이 막는다).
 */
export const FONT = "-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',Arial,sans-serif";
/**
 * 명조 — 예전 양피지 판에서 큰 제목·인용문에 썼다. 지금 판은 고딕·고정폭만 쓰지만,
 * 다른 모듈이 이름을 참조할 수 있어 상수는 남겨 둔다.
 */
export const FONT_SERIF = "Georgia,'AppleMyungjo','Batang','Noto Serif KR',serif";
/** 터미널 머리띠·배지·수치·복사용 맨주소의 고정폭 */
export const FONT_MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'D2Coding','Courier New',monospace";

const css = (o: Record<string, string | number>) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(";");

/** 이름 → 인라인 스타일. 키를 바꾸면 EMAIL_CSS와 렌더러도 같이 바뀐다 */
export const S = {
  // 바깥 틀 — 라이트 카드
  page: css({ background: C.page, padding: "16px 8px" }),
  frame: css({ "font-family": FONT, "max-width": "600px", margin: "auto", color: C.ink, background: C.paper, border: `1px solid ${C.line}`, "border-radius": "6px", overflow: "hidden" }),
  // 머리띠 — #02040a 터미널 다크바 (고정폭 배지 VERDICTGLOBE // MORNING BRIEF)
  band: css({ background: C.head, color: C.headInk, padding: "12px 18px", "border-bottom": `1px solid ${C.headLine}`, "font-family": FONT_MONO, "font-size": "11px", "letter-spacing": ".12em", "line-height": "1.55", "text-transform": "uppercase" }),
  bandBrand: css({ display: "inline-block", border: `1px solid ${C.headLine}`, padding: "2px 7px", color: C.headInk, "font-weight": 700, "letter-spacing": ".12em" }),
  bandSlash: css({ color: C.accentCyan, margin: "0 7px", "font-weight": 700 }),
  bandTag: css({ color: C.accent, "font-weight": 700, "letter-spacing": ".14em" }),
  bandDate: css({ float: "right", color: C.headMute, "letter-spacing": ".04em", "text-transform": "none", "font-size": "10.5px" }),
  // 본문 칸에도 글꼴을 한 번 더 박는다 — 바깥 틀 스타일을 메일 프로그램이 걷어 가도 본문은 산세리프로 남는다
  body: css({ padding: "14px 20px 18px", "font-family": FONT, "font-size": "14px", "line-height": "1.6", background: C.paper, color: C.ink }),
  // 제목·글
  // 받은편지함 목록에 뜨는 미리보기 한 줄 — 본문 맨 앞에 두되 화면에는 보이지 않게 감춘다
  pre: css({ display: "none", "max-height": "0", "max-width": "0", overflow: "hidden", opacity: 0, "mso-hide": "all", "font-size": "1px", "line-height": "1px", color: C.paper }),
  // 확인 메일처럼 짧은 편지의 큰 제목 — 고딕 굵게
  mailTitle: css({ "font-family": FONT, "font-size": "23px", "font-weight": 700, "line-height": "1.32", "letter-spacing": "-.01em", margin: "6px 0 10px", color: C.ink }),
  mailLead: css({ margin: "0 0 14px", "font-size": "14px", "line-height": "1.7", color: C.sub }),
  // 누르는 버튼 — 좁은 화면에서도 손가락에 닿는 크기(44px 이상)로, 터미널 다크 바탕에 호박 테두리
  ctaWrap: css({ padding: "18px 0 4px", "text-align": "center" }),
  cta: css({ display: "inline-block", background: C.head, color: C.headInk, border: `1px solid ${C.accent}`, "border-radius": "4px", padding: "14px 24px", "font-family": FONT, "font-size": "15px", "font-weight": 700, "line-height": "1.3", "letter-spacing": "-.01em", "text-decoration": "none" }),
  ctaSub: css({ margin: "12px 0 4px", "text-align": "center", "font-size": "11.5px", "line-height": "1.6", color: C.mute }),
  // 버튼이 안 눌리는 메일 프로그램을 위한 맨주소 — 복사해 붙일 수 있게 고정폭·줄바꿈
  plainUrl: css({ margin: "0 0 4px", padding: "8px 10px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "3px", "font-family": FONT_MONO, "font-size": "11px", "line-height": "1.5", color: C.ink, "word-break": "break-all" }),
  h2: css({ "font-family": FONT, "font-size": "17px", "font-weight": 700, "line-height": "1.35", "letter-spacing": "-.01em", margin: "24px 0 8px", "border-bottom": `1px solid ${C.line}`, "padding-bottom": "6px", color: C.ink }),
  h2sub: css({ "font-family": FONT, "font-size": "11.5px", "font-weight": 400, color: C.mute, "letter-spacing": 0 }),
  h3: css({ "font-size": "15px", "font-weight": 600, margin: "16px 0 4px" }),
  lead: css({ color: C.sub, "font-size": "13px", "line-height": "1.55" }),
  note: css({ margin: "0 0 10px", "font-size": "11.5px", "line-height": "1.5", color: C.mute, "letter-spacing": ".01em" }),
  quiet: css({ margin: "8px 0", "font-size": "13px", color: C.sub, "border-left": `2px solid ${C.line}`, "padding-left": "9px" }),
  top: css({ margin: "10px 0 0", "text-align": "right", "font-size": "10.5px" }),
  topLink: css({ color: C.mute, "text-decoration": "none", "letter-spacing": ".04em" }),
  // 1층: 결론
  sumBox: css({ background: C.sand, border: `1px solid ${C.line}`, "border-radius": "4px", padding: "12px 13px" }),
  sumTitle: css({ "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".13em", color: C.mute, margin: "0 0 8px" }),
  sumRow: css({ margin: "0 0 7px", "font-size": "13.5px", "line-height": "1.5", color: C.ink }),
  sumLink: css({ color: C.ink, "text-decoration": "none" }),
  chips: css({ margin: "10px 0 0", "line-height": 2 }),
  chip: css({ display: "inline-block", margin: "0 4px 3px 0", padding: "3px 9px", border: `1px solid ${C.line}`, "border-radius": "2px", background: C.paper, color: C.sub, "font-size": "11px", "letter-spacing": ".03em", "text-decoration": "none", "white-space": "nowrap" }),
  num: css({ display: "inline-block", "min-width": "20px", "text-align": "center", border: `1px solid ${C.ink}`, color: C.ink, "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "margin-right": "7px", padding: "0 4px", "border-radius": "2px", "vertical-align": "1px" }),
  // 2층: 본문 — 시사점
  imp: css({ margin: "10px 0 16px", padding: "12px 13px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "4px" }),
  impTitle: css({ "font-size": "14.5px", "font-weight": 600, margin: "0 0 6px" }),
  impFact: css({ margin: "6px 0", "font-size": "13px", "line-height": "1.55" }),
  // 문장 앞에 붙는 인식론 태그 — 사실 / 판단·확신도 / 가정
  tagFact: css({ display: "inline-block", padding: "1px 5px", border: `1px solid ${C.gain}`, color: C.gain, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "border-radius": "2px", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  tagJudge: css({ display: "inline-block", padding: "1px 5px", border: `1px solid ${C.warn}`, color: C.warn, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "border-radius": "2px", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  tagAssum: css({ display: "inline-block", padding: "1px 5px", border: `1px solid ${C.mute}`, color: C.mute, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "border-radius": "2px", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  gain: css({ margin: "6px 0", padding: "7px 10px", background: C.sand, "border-left": `3px solid ${C.gain}`, "border-radius": "2px" }),
  risk: css({ margin: "6px 0", padding: "7px 10px", background: C.sand, "border-left": `3px solid ${C.loss}`, "border-radius": "2px" }),
  gainLabel: css({ "font-size": "10px", "font-weight": 700, "letter-spacing": ".09em", color: C.gain, margin: "0 0 2px" }),
  riskLabel: css({ "font-size": "10px", "font-weight": 700, "letter-spacing": ".09em", color: C.loss, margin: "0 0 2px" }),
  judge: css({ "font-size": "13px", "line-height": "1.55" }),
  watch: css({ margin: "8px 0 0", "font-size": "12.5px", "line-height": "1.55", color: C.sub }),
  watchLabel: css({ "font-size": "10px", "font-weight": 700, "letter-spacing": ".08em", color: C.ink, "border-bottom": `1px solid ${C.ink}`, "padding-bottom": "1px", "margin-right": "4px" }),
  // 2층: 본문 — 인사이트 카드 문장
  line: css({ margin: "6px 0", "line-height": "1.55" }),
  tag: css({ display: "inline-block", "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  tradeTitle: css({ margin: "10px 0 2px", "font-weight": 600, "font-size": "13px", color: C.ink }),
  tradeGain: css({ margin: "4px 0 0", "font-size": "10px", "font-weight": 700, "letter-spacing": ".08em", color: C.gain }),
  tradeRisk: css({ margin: "4px 0 0", "font-size": "10px", "font-weight": 700, "letter-spacing": ".08em", color: C.loss }),
  where: css({ color: C.mute, "font-size": "12px" }),
  // 분야 대표 사진
  hero: css({ margin: "8px 0 10px", border: `1px solid ${C.line}`, overflow: "hidden", background: C.sand }),
  heroImg: css({ display: "block", width: "100%", height: "200px", "object-fit": "cover", border: 0, background: "#e2e8f0" }),
  heroCap: css({ padding: "5px 10px", "font-size": "10.5px", color: C.mute, "line-height": 1.4 }),
  // 링크 미리보기 카드
  card: css({ "border-collapse": "separate", border: `1px solid ${C.line}`, "border-radius": "4px", overflow: "hidden", margin: "8px 0", background: C.paper }),
  cardImgCell: css({ padding: 0, "line-height": 0 }),
  cardImg: css({ display: "block", width: "100%", "object-fit": "cover", "object-position": "top", border: 0, background: "#e2e8f0" }),
  cardBody: css({ padding: "9px 11px" }),
  cardLink: css({ display: "block", "text-decoration": "none", color: C.ink }),
  cardDomain: css({ "font-size": "10.5px", "letter-spacing": ".03em", color: C.mute }),
  cardTitle: css({ "font-size": "14.5px", "font-weight": 600, "line-height": "1.4", margin: "3px 0 0", color: C.ink }),
  cardDesc: css({ "font-size": "12px", "line-height": "1.5", color: C.sub, margin: "3px 0 0" }),
  // 원문에서 그대로 옮긴 짧은 인용문 — 왼쪽 실선으로 본문과 구분한다
  cardExcerpt: css({ "font-size": "12.5px", "line-height": "1.6", color: C.sub, margin: "5px 0 0", "border-left": `2px solid ${C.line}`, "padding-left": "8px" }),
  cardMeta: css({ "font-size": "10.5px", color: C.mute, margin: "4px 0 0", "letter-spacing": ".02em" }),
  cardCta: css({ "font-size": "11px", "letter-spacing": ".03em", color: C.brand, "font-weight": 700, margin: "6px 0 0" }),
  badge: css({ display: "inline-block", margin: "0 6px 0 0", padding: "0 5px", border: `1px solid ${C.line}`, "border-radius": "2px", background: C.tint, color: C.sub, "font-size": "10px", "font-weight": 700, "letter-spacing": ".03em" }),
  grid: css({ "border-collapse": "collapse" }),
  cell: css({ padding: "0 4px" }),
  // 3층: 근거
  ev: css({ margin: "12px 0 0", padding: "9px 10px 4px", background: C.paper, border: `1px solid ${C.line}`, "border-radius": "3px" }),
  evLabel: css({ "font-size": "10px", "font-weight": 700, color: C.mute, margin: "0 0 4px", "letter-spacing": ".09em" }),
  // 원문 1차 자료 — 갈래 제목과 줄 목록(카드 아님). 위 본문의 문서 카드와 겉모습이 겹치지 않게 줄로만 쓴다
  srcGroup: css({ "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".1em", color: C.mute, margin: "14px 0 5px", "border-top": `1px solid ${C.line}`, "padding-top": "8px" }),
  srcRow: css({ margin: "0 0 6px", "font-size": "13px", "line-height": "1.45" }),
  srcLink: css({ color: C.ink, "text-decoration": "underline", "text-decoration-color": C.line, "text-underline-offset": "2px" }),
  srcMeta: css({ color: C.mute, "font-size": "11px", "letter-spacing": ".02em" }),
  mapImg: css({ display: "block", width: "100%", "max-width": "100%", height: "auto", border: `1px solid ${C.line}`, margin: "6px 0 2px" }),
  docAlt: css({ margin: "2px 0 8px", "font-size": "11px" }),
  docAltLink: css({ color: C.mute, "font-size": "10.5px", "letter-spacing": ".02em" }),
  foot: css({ color: C.mute, "font-size": "11.5px", "line-height": "1.6", "border-top": `1px solid ${C.line}`, "padding-top": "8px", margin: "16px 0 0" }),
  hr: css({ border: "none", "border-top": `1px solid ${C.line}`, margin: "20px 0" }),

  // ── 트레이더 인텔리전스 브리핑 (2026-12-19) ──
  // 머리말 카드 — 호박 왼쪽 실선 + 옅은 회색 바탕
  tHead: css({ margin: "14px 0 6px", padding: "12px 14px", background: C.sand, border: `1px solid ${C.line}`, "border-left": `3px solid ${C.accent}`, "border-radius": "4px" }),
  tKicker: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".14em", color: C.warn, margin: 0, "text-transform": "uppercase" }),
  tKickerCyan: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".14em", color: C.cyan, margin: 0, "text-transform": "uppercase" }),
  tTitle: css({ "font-size": "19px", "font-weight": 700, "line-height": "1.3", "letter-spacing": "-.01em", color: C.ink, margin: "4px 0 3px" }),
  tNote: css({ "font-size": "12px", "line-height": "1.55", color: C.mute, margin: 0 }),
  tSection: css({ margin: "20px 0 6px", padding: "0 0 4px", "border-bottom": `1px solid ${C.line}` }),
  tSectionTitle: css({ "font-size": "15px", "font-weight": 700, "line-height": "1.4", color: C.ink, margin: "2px 0 0" }),
  // 예측시장 급변 한 줄
  mover: css({ margin: "7px 0", padding: "10px 12px", background: C.paper, border: `1px solid ${C.line}`, "border-left": `3px solid ${C.head}`, "border-radius": "4px" }),
  moverTop: css({ "font-family": FONT_MONO, "font-size": "11px", "line-height": "1.5", color: C.mute, margin: "0 0 4px" }),
  deltaUp: css({ color: C.gain, "font-weight": 700 }),
  deltaDown: css({ color: C.loss, "font-weight": 700 }),
  moverQ: css({ "font-size": "14px", "font-weight": 600, "line-height": "1.4", color: C.ink, margin: 0 }),
  moverQLink: css({ color: C.ink, "text-decoration": "none" }),
  moverCause: css({ "font-size": "12px", "line-height": "1.5", color: C.sub, margin: "4px 0 0" }),
  moverMeta: css({ "font-size": "11px", "line-height": "1.5", color: C.mute, margin: "3px 0 0" }),
  // 선행 물리·매크로 신호 한 줄
  anomRow: css({ margin: "6px 0", padding: "9px 12px", background: C.paper, border: `1px solid ${C.line}`, "border-radius": "4px" }),
  anomTop: css({ margin: 0, "font-size": "13.5px", "line-height": "1.5", color: C.ink }),
  anomLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".1em", color: C.cyan, "text-transform": "uppercase" }),
  anomValue: css({ "font-weight": 700, color: C.ink, "font-family": FONT_MONO }),
  anomDetail: css({ margin: "3px 0 0", "font-size": "12px", "line-height": "1.5", color: C.sub }),
  anomSrc: css({ margin: "3px 0 0", "font-size": "10.5px", "line-height": "1.5", color: C.mute }),
  // 1차 공식 원문(A4) 한 줄
  dispRow: css({ padding: "9px 0", "border-bottom": `1px solid ${C.line}` }),
  dispAgency: css({ "font-family": FONT_MONO, "font-size": "10.5px", "letter-spacing": ".04em", color: C.mute }),
  dispBadge: css({ display: "inline-block", border: `1px solid ${C.head}`, color: C.head, "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, padding: "0 4px", "border-radius": "2px", "margin-right": "5px", "vertical-align": "1px" }),
  dispTitle: css({ "font-size": "14px", "font-weight": 600, "line-height": "1.4", color: C.ink, margin: "4px 0 0" }),
  dispLink: css({ color: C.ink, "text-decoration": "none" }),
  dispMeta: css({ "font-size": "11px", "line-height": "1.5", color: C.mute, margin: "3px 0 0" }),
  dispA4: css({ color: C.warn, "font-weight": 700, "text-decoration": "none" }),
  // 브리핑과 다음 칸(전선 속보·한국 시사점)을 가르는 띠
  tDivider: css({ margin: "22px 0 0", "border-top": `2px solid ${C.ink}`, height: "0", "line-height": 0, "font-size": 0 }),

  // ── 개장 전 트레이더 노트 (5초 스캔 터미널 메일, 2026-12-20) ──
  // 맨 위 5초 요약 표는 터미널 다크(#02040a) 그대로, 그 아래 근거·일정은 라이트 카드로 읽는다.
  ttHead: css({ margin: "14px 0 6px", padding: "12px 14px", background: C.head, border: `1px solid ${C.headLine}`, "border-radius": "4px", color: C.headInk }),
  ttKicker: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".14em", color: C.accent, margin: 0, "text-transform": "uppercase" }),
  ttTitle: css({ "font-size": "19px", "font-weight": 700, "line-height": "1.3", "letter-spacing": "-.01em", color: C.headInk, margin: "4px 0 3px" }),
  ttNote: css({ "font-size": "11.5px", "line-height": "1.55", color: C.headMute, margin: 0 }),
  ttSummary: css({ margin: "8px 0", padding: "12px 14px", background: C.head, border: `1px solid ${C.headLine}`, "border-radius": "4px", color: C.headInk }),
  ttSummaryLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".12em", color: C.accent, margin: "0 0 6px", "text-transform": "uppercase" }),
  ttRow: css({ padding: "8px 0 2px", "border-top": `1px solid #1e293b` }),
  ttRowLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".1em", color: C.accentCyan, margin: "0 0 3px", "text-transform": "uppercase" }),
  ttLine: css({ margin: "2px 0", "font-size": "12.5px", "line-height": "1.55", color: C.headInk }),
  ttLink: css({ color: C.headInk, "text-decoration": "none", "border-bottom": `1px solid ${C.headLine}` }),
  ttMuted: css({ color: C.headMute }),
  ttNum: css({ color: C.accentCyan, "font-family": FONT_MONO, "font-weight": 700 }),
  ttUp: css({ color: "#4ade80", "font-weight": 700 }),
  ttDown: css({ color: "#f87171", "font-weight": 700 }),
  ttCross: css({ margin: "8px 0", padding: "10px 12px", background: C.sand, border: `1px solid ${C.line}`, "border-left": `3px solid ${C.accent}`, "border-radius": "4px" }),
  ttCrossLine: css({ margin: 0, "font-size": "13.5px", "font-weight": 600, "line-height": "1.5", color: C.ink }),
  ttCrossNote: css({ margin: "3px 0 0", "font-size": "11px", "line-height": "1.5", color: C.mute }),
  ttCrossLink: css({ color: C.warn, "font-weight": 700, "text-decoration": "none" }),
  ttRowItem: css({ margin: "4px 0", "font-size": "12.5px", "line-height": "1.5", color: C.ink }),
  ttTag: css({ display: "inline-block", margin: "0 5px 0 0", padding: "0 5px", border: `1px solid ${C.line}`, "border-radius": "2px", background: C.tint, color: C.sub, "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em" }),
  ttBox: css({ margin: "8px 0", padding: "10px 12px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "4px" }),
  ttBoxTitle: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".12em", color: C.warn, margin: "0 0 6px", "text-transform": "uppercase" }),
  ttScenario: css({ margin: "6px 0", padding: "8px 10px", background: C.paper, border: `1px solid ${C.line}`, "border-left": `3px solid ${C.loss}`, "border-radius": "2px", "font-size": "12.5px", "line-height": "1.55", color: C.ink }),
} as const;

export type StyleName = keyof typeof S;

/**
 * 메일 맨 앞에 한 번만 넣는 보조 CSS — 다크 모드와 좁은 화면.
 * 다크 모드에서도 **라이트 카드와 터미널 헤더의 색을 그대로 못 박는다** — 반전으로 글자가 묻히지 않게.
 */
export const EMAIL_CSS = `<style>
:root{color-scheme:light only;supported-color-schemes:light only}
@media (prefers-color-scheme: dark){
.cv-page{background:#eef2f7!important}
.cv-frame{background:#ffffff!important;border-color:#e2e8f0!important;color:#0f172a!important}
.cv-body{background:#ffffff!important;color:#0f172a!important}
.cv-band{background:#02040a!important;color:#f8fafc!important;border-bottom-color:#334155!important}
.cv-sumBox,.cv-imp,.cv-badge,.cv-tHead{background:#f8fafc!important;border-color:#e2e8f0!important}
.cv-gain,.cv-risk,.cv-ev,.cv-card,.cv-mover,.cv-anomRow{background:#ffffff!important;border-color:#e2e8f0!important}
.cv-cardLink,.cv-cardTitle,.cv-sumLink,.cv-h2,.cv-h3,.cv-impTitle,.cv-tradeTitle,.cv-mailTitle,.cv-tTitle,.cv-tSectionTitle,.cv-moverQ,.cv-anomTop,.cv-dispTitle{color:#0f172a!important}
.cv-cta{background:#02040a!important;border-color:#f59e0b!important;color:#f8fafc!important}
.cv-pre{color:#ffffff!important}
.cv-ctaSub,.cv-mailLead,.cv-plainUrl{color:#334155!important}
.cv-plainUrl{background:#f8fafc!important;border-color:#e2e8f0!important}
.cv-cardDesc,.cv-cardExcerpt,.cv-cardMeta,.cv-cardDomain,.cv-lead,.cv-evLabel,.cv-where,.cv-note,.cv-quiet,.cv-moverCause,.cv-anomDetail,.cv-moverMeta,.cv-anomSrc,.cv-dispMeta{color:#334155!important}
.cv-cardCta,.cv-docAltLink,.cv-topLink,.cv-srcLink,.cv-dispA4{color:#0f172a!important}
.cv-dispA4{color:#b45309!important}
.cv-srcGroup{color:#64748b!important;border-top-color:#e2e8f0!important}
.cv-srcMeta{color:#64748b!important}
.cv-num{border-color:#0f172a!important;color:#0f172a!important}
.cv-chip{border-color:#e2e8f0!important;background:#ffffff!important;color:#334155!important}
.cv-tagFact,.cv-gainLabel,.cv-tradeGain,.cv-deltaUp{color:#047857!important}
.cv-tagJudge,.cv-tradeRisk,.cv-deltaDown{color:#b45309!important}
.cv-deltaDown{color:#b91c1c!important}
.cv-tagAssum{color:#64748b!important}
.cv-ttHead,.cv-ttSummary{background:#02040a!important;color:#f8fafc!important;border-color:#334155!important}
.cv-ttTitle,.cv-ttLine,.cv-ttLink{color:#f8fafc!important}
.cv-ttNote,.cv-ttMuted{color:#94a3b8!important}
.cv-ttRowLabel{color:#22d3ee!important}
.cv-ttSummaryLabel{color:#f59e0b!important}
.cv-ttCross,.cv-ttBox,.cv-ttScenario{background:#f8fafc!important;border-color:#e2e8f0!important}
.cv-ttCrossLine,.cv-ttRowItem{color:#0f172a!important}
.cv-ttBoxTitle{color:#b45309!important}
.cv-ttCrossLink{color:#b45309!important}
.cv-ttCrossNote{color:#334155!important}
.cv-watchLabel{color:#0f172a!important;border-bottom-color:#0f172a!important}
.cv-riskLabel{color:#b91c1c!important}
.cv-foot,.cv-quiet,.cv-h2sub,.cv-heroCap{color:#64748b!important}
.cv-watch,.cv-impFact,.cv-judge{color:#0f172a!important}
.cv-h2,.cv-tSection,.cv-h3,.cv-foot,.cv-dispRow{border-bottom-color:#e2e8f0!important;border-top-color:#e2e8f0!important}
.cv-h2,.cv-h3{border-bottom-color:#e2e8f0!important}
.cv-hero{border-color:#e2e8f0!important}
}
@media only screen and (max-width:480px){
.cv-page{padding:0!important}
.cv-frame{border-radius:0!important;border-left:0!important;border-right:0!important}
.cv-body{padding:12px 14px 16px!important}
.cv-bandDate{float:none!important;display:block!important;margin-top:5px!important}
.cv-cell{display:block!important;width:100%!important;padding:0!important}
.cv-heroImg{height:150px!important}
}
</style>`;

/** EMAIL_CSS가 실제로 잡는 이름만 class를 붙인다(용량 절약 — Gmail은 약 102KB에서 메일을 자른다) */
const CLASSED = new Set([...EMAIL_CSS.matchAll(/\.cv-([A-Za-z0-9]+)/g)].map((m) => m[1]));

/** Gmail이 메일 본문을 자르는 약 102KB보다 조금 아래 — 이 선을 넘으면 뒤에서부터 근거를 덜어 낸다 */
export const MAIL_BYTES_MAX = 96_000;

/** 메일 본문의 UTF-8 바이트 수(글자 수가 아니다 — 한글은 한 글자가 3바이트다) */
export const mailBytes = (html: string): number => new TextEncoder().encode(html).length;

/** 인라인 스타일을 붙이고, 보조 CSS가 잡는 이름이면 class도 같이 붙인다: a("card") → class="cv-card" style="…" */
export const a = (name: StyleName): string => (CLASSED.has(name) ? `class="cv-${name}" style="${S[name]}"` : `style="${S[name]}"`);

const escBand = (s: string): string =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * 맨 위 터미널 머리띠 — `VERDICTGLOBE // MORNING BRIEF` 배지 + 오른쪽 날짜·판 표기.
 * 메일마다 같은 띠를 쓰도록 한 곳에서 만든다. tag는 고정폭 배지(영문 대문자), meta는 오른쪽 글자.
 */
export function mailBand(tag: string, meta = ""): string {
  return (
    `<div ${a("band")}>` +
    `<span ${a("bandBrand")}>VERDICTGLOBE</span>` +
    `<span ${a("bandSlash")}>//</span>` +
    `<span ${a("bandTag")}>${escBand(tag)}</span>` +
    (meta ? `<span ${a("bandDate")}>${escBand(meta)}</span>` : "") +
    `</div>`
  );
}
