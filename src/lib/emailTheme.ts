/**
 * 메일 스타일의 단일 출처 — 순수 모듈(워커·테스트 공용, 앱 별칭(@/) import 금지).
 *
 * 메일 프로그램은 외부 CSS·스크립트를 막고 <style>도 믿을 수 없어서, 기본 모양은 태그마다 인라인 스타일로 박아야 한다.
 * 그 인라인 스타일을 여기 한 곳(토큰 → 이름 붙은 스타일)에서만 만들고, 렌더러는 `a("card")`처럼 이름으로만 부른다.
 * 같은 이름이 class(cv-card)로도 붙으므로 EMAIL_CSS의 다크 모드·좁은 화면 규칙이 그 이름을 잡는다.
 *
 * 2026-12-21 — 가독성 중심 다크 레이아웃(모바일 우선·단일 컬럼 600px).
 *   1) 바탕은 어두운 남색 계열(#0b0f17 바깥 · #111827 카드/본문 · #0f172a 상자 · #1e293b 올린 면)로 통일한다.
 *   2) 글자는 고대비 — 제목 #f8fafc, 본문 #cbd5e1, 보조 #94a3b8. 상승은 초록(#34d399), 하락은 빨강(#f87171).
 *   3) 모든 렌더러가 같은 머리말·지표 스트립·분야 머리·기사 항목·일정·CTA를 쓰도록 이름 붙은 스타일을 같이 둔다.
 *   4) Gmail·Apple Mail·Naver Mail 모바일 다크 모드에서도 색이 뒤집히지 않게 EMAIL_CSS가 같은 값을 !important로 못 박는다.
 *
 * 색의 출처는 웹 터미널(`src/app/globals.css`): 바탕 #02040a · 표면 #0f172a · 올린 표면 #1e293b · 테두리 #334155 · 호박 #f59e0b · 시안 #22d3ee.
 */

export const C = {
  /** 제목·큰 글자 (#f8fafc) */
  ink: "#f8fafc",
  /** 본문 글자 (#cbd5e1) */
  sub: "#cbd5e1",
  /** 보조 글자 — 날짜·면책·메타 (#94a3b8) */
  mute: "#94a3b8",
  /** 1px 실선 (#334155) */
  line: "#334155",
  /** 굵은 괘선 (#475569) */
  rule: "#475569",
  /** 카드·본문 바탕 (#111827) */
  paper: "#111827",
  /** 상자 바탕 — 본문보다 한 겹 어두운 (#0f172a) */
  sand: "#0f172a",
  /** 올린 면 — 배지·칩·시나리오 (#1e293b) */
  tint: "#1e293b",
  /** 메일 바깥 바탕 (#0b0f17) */
  page: "#0b0f17",
  /** 링크·강조 — 밝은 글자 */
  brand: "#f8fafc",
  brandSoft: "#334155",
  /** 사실·상승 — 어두운 바탕에서 읽히는 초록 (#34d399) */
  gain: "#34d399",
  /** 하락·잃을 것 — 어두운 바탕에서 읽히는 빨강 (#f87171) */
  loss: "#f87171",
  /** 판단·주의 — 밝은 호박 (#fbbf24) */
  warn: "#fbbf24",
  /** 시안 (#22d3ee) */
  cyan: "#22d3ee",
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
  /** 분야 도트 색 — 하늘·청록·보라·초록·분홍 (어두운 바탕에서 구분되는 채도) */
  dotBlue: "#60a5fa",
  dotCyan: "#22d3ee",
  dotViolet: "#a78bfa",
  dotGreen: "#34d399",
  dotRose: "#fb7185",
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
  // 바깥 틀 — 다크 카드
  page: css({ background: C.page, padding: "18px 8px" }),
  frame: css({ "font-family": FONT, "max-width": "600px", margin: "auto", color: C.ink, background: C.paper, border: `1px solid ${C.line}`, "border-radius": "8px", overflow: "hidden" }),
  // 머리띠 — #02040a 터미널 다크바 (고정폭 배지 CROSSCHECKGLOBE // MORNING BRIEF)
  band: css({ background: C.head, color: C.headInk, padding: "11px 18px", "border-bottom": `1px solid ${C.headLine}`, "font-family": FONT_MONO, "font-size": "11px", "letter-spacing": ".12em", "line-height": "1.55", "text-transform": "uppercase" }),
  bandBrand: css({ display: "inline-block", border: `1px solid ${C.headLine}`, padding: "2px 7px", color: C.headInk, "font-weight": 700, "letter-spacing": ".12em" }),
  bandSlash: css({ color: C.accentCyan, margin: "0 7px", "font-weight": 700 }),
  bandTag: css({ color: C.accent, "font-weight": 700, "letter-spacing": ".14em" }),
  bandDate: css({ float: "right", color: C.headMute, "letter-spacing": ".04em", "text-transform": "none", "font-size": "10.5px" }),
  // 본문 칸에도 글꼴을 한 번 더 박는다 — 바깥 틀 스타일을 메일 프로그램이 걷어 가도 본문은 산세리프로 남는다
  body: css({ padding: "16px 18px 22px", "font-family": FONT, "font-size": "15px", "line-height": "1.68", background: C.paper, color: C.sub }),
  // 받은편지함 목록에 뜨는 미리보기 한 줄 — 본문 맨 앞에 두되 화면에는 보이지 않게 감춘다
  pre: css({ display: "none", "max-height": "0", "max-width": "0", overflow: "hidden", opacity: 0, "mso-hide": "all", "font-size": "1px", "line-height": "1px", color: C.paper }),
  // ── 가독성 레이아웃: 머리말·핵심 지표·카운트 ──
  briefHead: css({ padding: "2px 0 14px", "border-bottom": `1px solid ${C.line}` }),
  briefDate: css({ "font-family": FONT_MONO, "font-size": "12px", "letter-spacing": ".06em", color: C.mute, margin: "0 0 8px" }),
  headlineTitle: css({ "font-family": FONT, "font-size": "26px", "font-weight": 800, "line-height": "1.28", "letter-spacing": "-.02em", margin: "0 0 8px", color: C.ink }),
  headlineSub: css({ margin: 0, "font-size": "14.5px", "line-height": "1.65", color: C.sub }),
  metricTable: css({ width: "100%", "border-collapse": "collapse", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "6px", margin: "12px 0 0" }),
  metricCell: css({ width: "25%", padding: "10px 8px", "text-align": "left", "vertical-align": "top" }),
  metricCellSep: css({ width: "25%", padding: "10px 8px", "text-align": "left", "vertical-align": "top", "border-left": `1px solid ${C.line}` }),
  metricLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "letter-spacing": ".06em", color: C.mute, margin: "0 0 4px", "line-height": "1.35", "text-transform": "uppercase" }),
  metricValue: css({ "font-size": "16px", "font-weight": 700, "line-height": "1.3", color: C.ink, margin: 0, "white-space": "nowrap" }),
  metricChange: css({ "font-size": "11.5px", "font-weight": 700, "line-height": "1.4", margin: "3px 0 0" }),
  metricUp: css({ "font-size": "11.5px", "font-weight": 700, "line-height": "1.4", margin: "3px 0 0", color: C.gain }),
  metricDown: css({ "font-size": "11.5px", "font-weight": 700, "line-height": "1.4", margin: "3px 0 0", color: C.loss }),
  metricFlat: css({ "font-size": "11.5px", "font-weight": 600, "line-height": "1.4", margin: "3px 0 0", color: C.mute }),
  countLine: css({ margin: "12px 0 4px", "font-size": "13px", "font-weight": 600, "letter-spacing": ".01em", "line-height": "1.55", color: C.mute }),
  countLineStrong: css({ color: C.ink, "font-weight": 700 }),
  // ── 주요 일정 ──
  schedHead: css({ margin: "22px 0 2px", "font-size": "15px", "font-weight": 700, "letter-spacing": "-.01em", color: C.ink, "line-height": "1.45", "border-bottom": `2px solid ${C.rule}`, "padding-bottom": "8px" }),
  schedItem: css({ padding: "12px 0", "border-bottom": `1px solid ${C.line}` }),
  schedLabel: css({ "font-family": FONT_MONO, "font-size": "11px", "letter-spacing": ".03em", color: C.accentCyan, margin: "0 0 4px" }),
  schedCat: css({ display: "inline-block", margin: "0 6px 0 0", padding: "0 5px", border: `1px solid ${C.line}`, "border-radius": "2px", color: C.sub, "font-size": "10px", "font-weight": 700, "letter-spacing": ".02em" }),
  schedTitle: css({ "font-size": "16px", "font-weight": 700, "line-height": "1.42", color: C.ink, margin: "0 0 4px" }),
  schedDesc: css({ "font-size": "13px", "line-height": "1.6", color: C.sub, margin: "0 0 4px" }),
  schedWatch: css({ "font-size": "13px", "line-height": "1.62", color: C.sub, margin: "4px 0 0" }),
  schedWatchLabel: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".04em", color: C.accent, margin: "0 5px 0 0" }),
  // ── 대표 헤드라인 1건 ──
  headBlock: css({ margin: "16px 0 6px", padding: "14px 16px", background: C.sand, border: `1px solid ${C.line}`, "border-left": `3px solid ${C.accent}`, "border-radius": "6px" }),
  headLabel: css({ "font-family": FONT_MONO, "font-size": "11px", "font-weight": 700, "letter-spacing": ".08em", color: C.accent, margin: "0 0 6px", "text-transform": "uppercase" }),
  headTitle: css({ "font-family": FONT, "font-size": "21px", "font-weight": 800, "line-height": "1.36", "letter-spacing": "-.01em", color: C.ink, margin: "0 0 8px" }),
  headTitleLink: css({ color: C.ink, "text-decoration": "none" }),
  headSummary: css({ "font-size": "14.5px", "line-height": "1.68", color: C.sub, margin: "0 0 8px" }),
  headMeta: css({ "font-size": "12px", "line-height": "1.55", color: C.mute, margin: "0 0 8px" }),
  headLinks: css({ margin: "8px 0 0", "font-size": "13px", "line-height": "1.6" }),
  headLink: css({ color: C.accentCyan, "font-weight": 700, "text-decoration": "none" }),
  headLinkSep: css({ color: C.mute, margin: "0 6px" }),
  // ── 분야 머리 ■ 분야명 N건 ──
  catHead: css({ margin: "26px 0 2px", padding: "0 0 8px", "border-bottom": `2px solid ${C.rule}` }),
  catDot: css({ "font-size": "13px", "font-weight": 700, margin: "0 6px 0 0", "vertical-align": "1px" }),
  catName: css({ "font-size": "16px", "font-weight": 700, "letter-spacing": "-.01em", color: C.ink }),
  catCount: css({ "font-family": FONT_MONO, "font-size": "12px", "font-weight": 700, "letter-spacing": ".02em", color: C.mute, margin: "0 0 0 7px" }),
  // ── 뉴스 항목: 굵은 제목 + 3~4줄 요약 ──
  item: css({ padding: "14px 0", "border-bottom": `1px solid ${C.line}` }),
  itemTitle: css({ "font-size": "16px", "font-weight": 700, "line-height": "1.45", color: C.ink, margin: 0 }),
  itemTitleLink: css({ color: C.ink, "text-decoration": "none" }),
  itemSummary: css({ margin: "6px 0 0", "font-size": "14.5px", "line-height": "1.68", color: C.sub }),
  itemMeta: css({ margin: "6px 0 0", "font-size": "12px", "line-height": "1.55", color: C.mute }),
  itemCta: css({ margin: "6px 0 0", "font-size": "12.5px", "line-height": "1.55" }),
  itemCtaLink: css({ color: C.accentCyan, "font-weight": 700, "text-decoration": "none" }),
  itemAlt: css({ margin: "4px 0 0", "font-size": "12px", "line-height": "1.55" }),
  itemAltLink: css({ color: C.mute, "text-decoration": "underline" }),
  badgeBreak: css({ display: "inline-block", margin: "0 6px 0 0", padding: "1px 5px", background: C.loss, color: C.head, "font-size": "10.5px", "font-weight": 800, "letter-spacing": ".02em", "border-radius": "2px", "vertical-align": "1px", "white-space": "nowrap" }),
  badgeDoc: css({ display: "inline-block", margin: "0 6px 0 0", padding: "1px 5px", border: `1px solid ${C.cyan}`, color: C.cyan, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".02em", "border-radius": "2px", "vertical-align": "1px", "white-space": "nowrap" }),
  // ── 하단 CTA·푸터 ──
  ctaBox: css({ margin: "24px 0 0", padding: "18px 16px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "6px", "text-align": "center" }),
  ctaTitle: css({ margin: "0 0 4px", "font-size": "16px", "font-weight": 700, color: C.ink, "line-height": 1.4 }),
  ctaText: css({ margin: "0 0 4px", "font-size": "13px", "line-height": "1.6", color: C.sub }),
  footLink: css({ color: C.accentCyan, "text-decoration": "underline" }),
  // 제목·글
  // 확인 메일처럼 짧은 편지의 큰 제목 — 고딕 굵게
  mailTitle: css({ "font-family": FONT, "font-size": "25px", "font-weight": 800, "line-height": "1.3", "letter-spacing": "-.02em", margin: "6px 0 10px", color: C.ink }),
  mailLead: css({ margin: "0 0 14px", "font-size": "14.5px", "line-height": "1.7", color: C.sub }),
  // 누르는 버튼 — 좁은 화면에서도 손가락에 닿는 크기(44px 이상)로, 호박 바탕에 어두운 글자
  ctaWrap: css({ padding: "20px 0 4px", "text-align": "center" }),
  cta: css({ display: "inline-block", background: C.accent, color: C.head, border: `1px solid ${C.accent}`, "border-radius": "6px", padding: "14px 26px", "font-family": FONT, "font-size": "15px", "font-weight": 800, "line-height": "1.3", "letter-spacing": "-.01em", "text-decoration": "none" }),
  ctaSub: css({ margin: "12px 0 4px", "text-align": "center", "font-size": "11.5px", "line-height": "1.6", color: C.mute }),
  // 버튼이 안 눌리는 메일 프로그램을 위한 맨주소 — 복사해 붙일 수 있게 고정폭·줄바꿈
  plainUrl: css({ margin: "0 0 4px", padding: "8px 10px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "3px", "font-family": FONT_MONO, "font-size": "11px", "line-height": "1.5", color: C.sub, "word-break": "break-all" }),
  h2: css({ "font-family": FONT, "font-size": "17px", "font-weight": 700, "line-height": "1.35", "letter-spacing": "-.01em", margin: "26px 0 10px", "border-bottom": `1px solid ${C.line}`, "padding-bottom": "8px", color: C.ink }),
  h2sub: css({ "font-family": FONT, "font-size": "11.5px", "font-weight": 400, color: C.mute, "letter-spacing": 0 }),
  h3: css({ "font-size": "15.5px", "font-weight": 600, margin: "18px 0 6px", color: C.ink }),
  lead: css({ color: C.sub, "font-size": "14px", "line-height": "1.65" }),
  note: css({ margin: "0 0 10px", "font-size": "12px", "line-height": "1.6", color: C.mute, "letter-spacing": ".01em" }),
  quiet: css({ margin: "8px 0", "font-size": "13.5px", "line-height": "1.6", color: C.sub, "border-left": `2px solid ${C.line}`, "padding-left": "10px" }),
  top: css({ margin: "10px 0 0", "text-align": "right", "font-size": "10.5px" }),
  topLink: css({ color: C.mute, "text-decoration": "none", "letter-spacing": ".04em" }),
  // 1층: 결론
  sumBox: css({ background: C.sand, border: `1px solid ${C.line}`, "border-radius": "6px", padding: "14px" }),
  sumTitle: css({ "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".13em", color: C.mute, margin: "0 0 8px" }),
  sumRow: css({ margin: "0 0 8px", "font-size": "14px", "line-height": "1.62", color: C.sub }),
  sumLink: css({ color: C.ink, "text-decoration": "none" }),
  chips: css({ margin: "12px 0 0", "line-height": 2 }),
  chip: css({ display: "inline-block", margin: "0 5px 4px 0", padding: "4px 10px", border: `1px solid ${C.line}`, "border-radius": "3px", background: C.tint, color: C.sub, "font-size": "11.5px", "letter-spacing": ".03em", "text-decoration": "none", "white-space": "nowrap" }),
  num: css({ display: "inline-block", "min-width": "20px", "text-align": "center", border: `1px solid ${C.mute}`, color: C.ink, "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "margin-right": "7px", padding: "0 4px", "border-radius": "2px", "vertical-align": "1px" }),
  // 2층: 본문 — 시사점
  imp: css({ margin: "12px 0 18px", padding: "14px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "6px" }),
  impTitle: css({ "font-size": "15px", "font-weight": 700, margin: "0 0 8px", color: C.ink }),
  impFact: css({ margin: "7px 0", "font-size": "14px", "line-height": "1.65", color: C.sub }),
  // 문장 앞에 붙는 인식론 태그 — 사실 / 판단·확신도 / 가정
  tagFact: css({ display: "inline-block", padding: "1px 5px", border: `1px solid ${C.gain}`, color: C.gain, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "border-radius": "2px", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  tagJudge: css({ display: "inline-block", padding: "1px 5px", border: `1px solid ${C.warn}`, color: C.warn, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "border-radius": "2px", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  tagAssum: css({ display: "inline-block", padding: "1px 5px", border: `1px solid ${C.mute}`, color: C.mute, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "border-radius": "2px", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  gain: css({ margin: "7px 0", padding: "8px 11px", background: C.tint, "border-left": `3px solid ${C.gain}`, "border-radius": "3px" }),
  risk: css({ margin: "7px 0", padding: "8px 11px", background: C.tint, "border-left": `3px solid ${C.loss}`, "border-radius": "3px" }),
  gainLabel: css({ "font-size": "10px", "font-weight": 700, "letter-spacing": ".09em", color: C.gain, margin: "0 0 3px" }),
  riskLabel: css({ "font-size": "10px", "font-weight": 700, "letter-spacing": ".09em", color: C.loss, margin: "0 0 3px" }),
  judge: css({ "font-size": "14px", "line-height": "1.65", color: C.sub }),
  watch: css({ margin: "8px 0 0", "font-size": "13.5px", "line-height": "1.62", color: C.sub }),
  watchLabel: css({ "font-size": "10px", "font-weight": 700, "letter-spacing": ".08em", color: C.ink, "border-bottom": `1px solid ${C.ink}`, "padding-bottom": "1px", "margin-right": "4px" }),
  // 2층: 본문 — 인사이트 카드 문장
  line: css({ margin: "8px 0", "line-height": "1.65", "font-size": "14px", color: C.sub }),
  tag: css({ display: "inline-block", "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  tradeTitle: css({ margin: "10px 0 2px", "font-weight": 600, "font-size": "14px", color: C.ink }),
  tradeGain: css({ margin: "4px 0 0", "font-size": "10px", "font-weight": 700, "letter-spacing": ".08em", color: C.gain }),
  tradeRisk: css({ margin: "4px 0 0", "font-size": "10px", "font-weight": 700, "letter-spacing": ".08em", color: C.loss }),
  where: css({ color: C.mute, "font-size": "12px" }),
  // 분야 대표 사진
  hero: css({ margin: "8px 0 10px", border: `1px solid ${C.line}`, overflow: "hidden", background: C.sand }),
  heroImg: css({ display: "block", width: "100%", height: "200px", "object-fit": "cover", border: 0, background: C.tint }),
  heroCap: css({ padding: "5px 10px", "font-size": "10.5px", color: C.mute, "line-height": 1.4 }),
  // 링크 미리보기 카드
  card: css({ "border-collapse": "separate", border: `1px solid ${C.line}`, "border-radius": "6px", overflow: "hidden", margin: "8px 0", background: C.sand }),
  cardImgCell: css({ padding: 0, "line-height": 0 }),
  cardImg: css({ display: "block", width: "100%", "object-fit": "cover", "object-position": "top", border: 0, background: C.tint }),
  cardBody: css({ padding: "10px 12px" }),
  cardLink: css({ display: "block", "text-decoration": "none", color: C.ink }),
  cardDomain: css({ "font-size": "10.5px", "letter-spacing": ".03em", color: C.mute }),
  cardTitle: css({ "font-size": "15px", "font-weight": 600, "line-height": "1.45", margin: "3px 0 0", color: C.ink }),
  cardDesc: css({ "font-size": "13px", "line-height": "1.6", color: C.sub, margin: "3px 0 0" }),
  // 원문에서 그대로 옮긴 짧은 인용문 — 왼쪽 실선으로 본문과 구분한다
  cardExcerpt: css({ "font-size": "13px", "line-height": "1.62", color: C.sub, margin: "5px 0 0", "border-left": `2px solid ${C.line}`, "padding-left": "9px" }),
  cardMeta: css({ "font-size": "10.5px", color: C.mute, margin: "4px 0 0", "letter-spacing": ".02em" }),
  cardCta: css({ "font-size": "11.5px", "letter-spacing": ".02em", color: C.accentCyan, "font-weight": 700, margin: "6px 0 0" }),
  badge: css({ display: "inline-block", margin: "0 6px 0 0", padding: "0 5px", border: `1px solid ${C.line}`, "border-radius": "2px", background: C.tint, color: C.sub, "font-size": "10px", "font-weight": 700, "letter-spacing": ".03em" }),
  grid: css({ "border-collapse": "collapse" }),
  cell: css({ padding: "0 4px" }),
  // 3층: 근거
  ev: css({ margin: "12px 0 0", padding: "10px 11px 4px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "4px" }),
  evLabel: css({ "font-size": "10px", "font-weight": 700, color: C.mute, margin: "0 0 4px", "letter-spacing": ".09em" }),
  // 원문 1차 자료 — 갈래 제목과 줄 목록(카드 아님). 위 본문의 문서 카드와 겉모습이 겹치지 않게 줄로만 쓴다
  srcGroup: css({ "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".1em", color: C.mute, margin: "14px 0 5px", "border-top": `1px solid ${C.line}`, "padding-top": "8px" }),
  srcRow: css({ margin: "0 0 7px", "font-size": "14px", "line-height": "1.55" }),
  srcLink: css({ color: C.ink, "text-decoration": "underline", "text-decoration-color": C.line, "text-underline-offset": "2px" }),
  srcMeta: css({ color: C.mute, "font-size": "12px", "letter-spacing": ".02em" }),
  mapImg: css({ display: "block", width: "100%", "max-width": "100%", height: "auto", border: `1px solid ${C.line}`, margin: "6px 0 2px" }),
  docAlt: css({ margin: "2px 0 8px", "font-size": "11px" }),
  docAltLink: css({ color: C.mute, "font-size": "10.5px", "letter-spacing": ".02em" }),
  foot: css({ color: C.mute, "font-size": "12px", "line-height": "1.68", "border-top": `1px solid ${C.line}`, "padding-top": "10px", margin: "18px 0 0" }),
  hr: css({ border: "none", "border-top": `1px solid ${C.line}`, margin: "22px 0" }),

  // ── 트레이더 인텔리전스 브리핑 ──
  // 머리말 카드 — 호박 왼쪽 실선 + 옅은 상자 바탕
  tHead: css({ margin: "16px 0 6px", padding: "14px 15px", background: C.sand, border: `1px solid ${C.line}`, "border-left": `3px solid ${C.accent}`, "border-radius": "6px" }),
  tKicker: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".14em", color: C.warn, margin: 0, "text-transform": "uppercase" }),
  tKickerCyan: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".14em", color: C.cyan, margin: 0, "text-transform": "uppercase" }),
  tTitle: css({ "font-size": "21px", "font-weight": 800, "line-height": "1.32", "letter-spacing": "-.01em", color: C.ink, margin: "4px 0 4px" }),
  tNote: css({ "font-size": "13px", "line-height": "1.62", color: C.sub, margin: 0 }),
  tSection: css({ margin: "24px 0 8px", padding: "0 0 6px", "border-bottom": `2px solid ${C.rule}` }),
  tSectionTitle: css({ "font-size": "16px", "font-weight": 700, "line-height": "1.42", color: C.ink, margin: "3px 0 0" }),
  // 예측시장 급변 한 줄
  mover: css({ margin: "8px 0", padding: "11px 13px", background: C.sand, border: `1px solid ${C.line}`, "border-left": `3px solid ${C.accentCyan}`, "border-radius": "5px" }),
  moverTop: css({ "font-family": FONT_MONO, "font-size": "11px", "line-height": "1.55", color: C.mute, margin: "0 0 4px" }),
  deltaUp: css({ color: C.gain, "font-weight": 700 }),
  deltaDown: css({ color: C.loss, "font-weight": 700 }),
  moverQ: css({ "font-size": "15px", "font-weight": 600, "line-height": "1.45", color: C.ink, margin: 0 }),
  moverQLink: css({ color: C.ink, "text-decoration": "none" }),
  moverCause: css({ "font-size": "13.5px", "line-height": "1.62", color: C.sub, margin: "5px 0 0" }),
  moverMeta: css({ "font-size": "11.5px", "line-height": "1.55", color: C.mute, margin: "4px 0 0" }),
  // 선행 물리·매크로 신호 한 줄
  anomRow: css({ margin: "7px 0", padding: "10px 13px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "5px" }),
  anomTop: css({ margin: 0, "font-size": "14.5px", "line-height": "1.55", color: C.ink }),
  anomLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".1em", color: C.cyan, "text-transform": "uppercase" }),
  anomValue: css({ "font-weight": 700, color: C.ink, "font-family": FONT_MONO }),
  anomDetail: css({ margin: "4px 0 0", "font-size": "13.5px", "line-height": "1.62", color: C.sub }),
  anomSrc: css({ margin: "4px 0 0", "font-size": "11px", "line-height": "1.55", color: C.mute }),
  // 1차 공식 원문(A4) 한 줄
  dispRow: css({ padding: "11px 0", "border-bottom": `1px solid ${C.line}` }),
  dispAgency: css({ "font-family": FONT_MONO, "font-size": "10.5px", "letter-spacing": ".04em", color: C.mute }),
  dispBadge: css({ display: "inline-block", border: `1px solid ${C.mute}`, color: C.ink, "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, padding: "0 4px", "border-radius": "2px", "margin-right": "5px", "vertical-align": "1px" }),
  dispTitle: css({ "font-size": "15px", "font-weight": 600, "line-height": "1.45", color: C.ink, margin: "4px 0 0" }),
  dispLink: css({ color: C.ink, "text-decoration": "none" }),
  dispMeta: css({ "font-size": "11.5px", "line-height": "1.55", color: C.mute, margin: "4px 0 0" }),
  dispA4: css({ color: C.accentCyan, "font-weight": 700, "text-decoration": "none" }),
  // 브리핑과 다음 칸(전선 속보·한국 시사점)을 가르는 띠
  tDivider: css({ margin: "24px 0 0", "border-top": `2px solid ${C.rule}`, height: "0", "line-height": 0, "font-size": 0 }),

  // ── 개장 전 트레이더 노트 (5초 스캔 터미널 메일) ──
  // 맨 위 5초 요약 표는 터미널 다크(#02040a) 그대로, 그 아래 근거·일정은 상자로 읽는다.
  ttHead: css({ margin: "16px 0 6px", padding: "14px 15px", background: C.head, border: `1px solid ${C.headLine}`, "border-radius": "6px", color: C.headInk }),
  ttKicker: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".14em", color: C.accent, margin: 0, "text-transform": "uppercase" }),
  ttTitle: css({ "font-size": "21px", "font-weight": 800, "line-height": "1.32", "letter-spacing": "-.01em", color: C.headInk, margin: "4px 0 4px" }),
  ttNote: css({ "font-size": "12.5px", "line-height": "1.62", color: C.headMute, margin: 0 }),
  ttSummary: css({ margin: "10px 0", padding: "14px 15px", background: C.head, border: `1px solid ${C.headLine}`, "border-radius": "6px", color: C.headInk }),
  ttSummaryLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".12em", color: C.accent, margin: "0 0 6px", "text-transform": "uppercase" }),
  ttRow: css({ padding: "10px 0 2px", "border-top": `1px solid #1e293b` }),
  ttRowLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".1em", color: C.accentCyan, margin: "0 0 3px", "text-transform": "uppercase" }),
  ttLine: css({ margin: "3px 0", "font-size": "13.5px", "line-height": "1.62", color: C.headInk }),
  ttLink: css({ color: C.headInk, "text-decoration": "none", "border-bottom": `1px solid ${C.headLine}` }),
  ttMuted: css({ color: C.headMute }),
  ttNum: css({ color: C.accentCyan, "font-family": FONT_MONO, "font-weight": 700 }),
  ttUp: css({ color: "#4ade80", "font-weight": 700 }),
  ttDown: css({ color: "#f87171", "font-weight": 700 }),
  ttCross: css({ margin: "10px 0", padding: "12px 14px", background: C.sand, border: `1px solid ${C.line}`, "border-left": `3px solid ${C.accent}`, "border-radius": "5px" }),
  ttCrossLine: css({ margin: 0, "font-size": "14.5px", "font-weight": 600, "line-height": "1.58", color: C.ink }),
  ttCrossNote: css({ margin: "4px 0 0", "font-size": "12px", "line-height": "1.6", color: C.mute }),
  ttCrossLink: css({ color: C.accentCyan, "font-weight": 700, "text-decoration": "none" }),
  ttRowItem: css({ margin: "5px 0", "font-size": "13.5px", "line-height": "1.62", color: C.ink }),
  ttTag: css({ display: "inline-block", margin: "0 6px 0 0", padding: "0 5px", border: `1px solid ${C.line}`, "border-radius": "2px", background: C.tint, color: C.sub, "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em" }),
  ttBox: css({ margin: "10px 0", padding: "12px 14px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "5px" }),
  ttBoxTitle: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".12em", color: C.warn, margin: "0 0 6px", "text-transform": "uppercase" }),
  ttScenario: css({ margin: "6px 0", padding: "9px 11px", background: C.tint, border: `1px solid ${C.line}`, "border-left": `3px solid ${C.loss}`, "border-radius": "3px", "font-size": "13.5px", "line-height": "1.62", color: C.ink }),
} as const;

export type StyleName = keyof typeof S;

/**
 * 메일 맨 앞에 한 번만 넣는 보조 CSS — 다크 모드 고정과 좁은 화면.
 * 어두운 레이아웃이 기본이므로, 다크 모드에서도 같은 어두운 색을 !important로 다시 못 박아
 * Gmail·Apple Mail·Naver Mail의 자동 반전이 색을 뒤집지 않게 한다.
 */
export const EMAIL_CSS = `<style>
:root{color-scheme:dark only;supported-color-schemes:dark only}
@media (prefers-color-scheme: dark){
.cv-page{background:#0b0f17!important}
.cv-frame{background:#111827!important;border-color:#334155!important;color:#f8fafc!important}
.cv-body{background:#111827!important;color:#cbd5e1!important}
.cv-band{background:#02040a!important;color:#f8fafc!important;border-bottom-color:#334155!important}
.cv-sumBox,.cv-imp,.cv-badge,.cv-tHead,.cv-mover,.cv-anomRow,.cv-ev,.cv-card,.cv-ttCross,.cv-ttBox,.cv-ttScenario,.cv-headBlock,.cv-ctaBox,.cv-schedItem,.cv-item{background:#0f172a!important;border-color:#334155!important}
.cv-metricTable{background:#0f172a!important;border-color:#334155!important}
.cv-cardLink,.cv-cardTitle,.cv-sumLink,.cv-h2,.cv-h3,.cv-impTitle,.cv-tradeTitle,.cv-mailTitle,.cv-tTitle,.cv-tSectionTitle,.cv-moverQ,.cv-anomTop,.cv-dispTitle,.cv-headlineTitle,.cv-headTitle,.cv-headTitleLink,.cv-catName,.cv-itemTitle,.cv-itemTitleLink,.cv-schedTitle,.cv-ctaTitle,.cv-itemAltLink,.cv-srcLink{color:#f8fafc!important}
.cv-cta{background:#f59e0b!important;border-color:#f59e0b!important;color:#02040a!important}
.cv-pre{color:#111827!important}
.cv-ctaSub,.cv-mailLead,.cv-plainUrl{color:#cbd5e1!important}
.cv-plainUrl{background:#0f172a!important;border-color:#334155!important}
.cv-cardDesc,.cv-cardExcerpt,.cv-cardMeta,.cv-cardDomain,.cv-lead,.cv-evLabel,.cv-where,.cv-note,.cv-quiet,.cv-moverCause,.cv-anomDetail,.cv-moverMeta,.cv-anomSrc,.cv-dispMeta,.cv-headlineSub,.cv-headSummary,.cv-headMeta,.cv-itemSummary,.cv-itemMeta,.cv-schedDesc,.cv-schedWatch,.cv-ctaText,.cv-countLine{color:#cbd5e1!important}
.cv-cardCta,.cv-docAltLink,.cv-topLink,.cv-dispA4,.cv-itemCtaLink,.cv-headLink,.cv-footLink{color:#22d3ee!important}
.cv-docAltLink,.cv-topLink{color:#94a3b8!important}
.cv-srcGroup{color:#94a3b8!important;border-top-color:#334155!important}
.cv-srcMeta{color:#94a3b8!important}
.cv-num{border-color:#94a3b8!important;color:#f8fafc!important}
.cv-chip{border-color:#334155!important;background:#1e293b!important;color:#cbd5e1!important}
.cv-tagFact,.cv-gainLabel,.cv-tradeGain,.cv-deltaUp,.cv-metricUp{color:#34d399!important}
.cv-tagJudge,.cv-tradeRisk,.cv-deltaDown,.cv-metricDown{color:#fbbf24!important}
.cv-deltaDown,.cv-metricDown{color:#f87171!important}
.cv-tagAssum{color:#94a3b8!important}
.cv-ttHead,.cv-ttSummary{background:#02040a!important;color:#f8fafc!important;border-color:#334155!important}
.cv-ttTitle,.cv-ttLine,.cv-ttLink{color:#f8fafc!important}
.cv-ttNote,.cv-ttMuted{color:#94a3b8!important}
.cv-ttRowLabel{color:#22d3ee!important}
.cv-ttSummaryLabel{color:#f59e0b!important}
.cv-ttCrossLine,.cv-ttRowItem{color:#f8fafc!important}
.cv-ttBoxTitle{color:#fbbf24!important}
.cv-ttCrossLink{color:#22d3ee!important}
.cv-ttCrossNote{color:#cbd5e1!important}
.cv-watchLabel{color:#f8fafc!important;border-bottom-color:#f8fafc!important}
.cv-riskLabel{color:#f87171!important}
.cv-foot,.cv-quiet,.cv-h2sub,.cv-heroCap{color:#94a3b8!important}
.cv-watch,.cv-impFact,.cv-judge,.cv-line,.cv-mailLead{color:#cbd5e1!important}
.cv-h2,.cv-tSection,.cv-h3,.cv-foot,.cv-dispRow,.cv-schedItem,.cv-item,.cv-briefHead,.cv-catHead{border-bottom-color:#334155!important;border-top-color:#334155!important}
.cv-h2,.cv-h3{border-bottom-color:#334155!important}
.cv-hero{border-color:#334155!important}
.cv-briefDate,.cv-schedHead,.cv-schedLabel,.cv-metricLabel,.cv-catCount{color:#94a3b8!important}
.cv-schedHead{color:#f59e0b!important}
.cv-schedLabel{color:#22d3ee!important}
.cv-headLabel{color:#f59e0b!important}
.cv-schedWatchLabel{color:#f59e0b!important}
.cv-badgeBreak{background:#f87171!important;color:#02040a!important}
.cv-badgeDoc{border-color:#22d3ee!important;color:#22d3ee!important}
}
@media only screen and (max-width:480px){
.cv-page{padding:0!important}
.cv-frame{border-radius:0!important;border-left:0!important;border-right:0!important}
.cv-body{padding:14px 14px 18px!important;font-size:15px!important}
.cv-band{padding:10px 14px!important}
.cv-bandDate{float:none!important;display:block!important;margin-top:5px!important}
.cv-headlineTitle{font-size:23px!important}
.cv-headTitle{font-size:19px!important}
.cv-itemTitle{font-size:15.5px!important}
.cv-metricCell,.cv-metricCellSep{padding:9px 5px!important}
.cv-metricValue{font-size:13.5px!important}
.cv-metricLabel{font-size:9.5px!important;letter-spacing:.02em!important}
.cv-metricChange,.cv-metricUp,.cv-metricDown,.cv-metricFlat{font-size:10.5px!important}
.cv-cell{display:block!important;width:100%!important;padding:0!important}
.cv-heroImg{height:150px!important}
.cv-headBlock{padding:12px 13px!important}
.cv-ctaBox{padding:16px 12px!important}
.cv-cta{padding:14px 20px!important}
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
 * 메일의 바깥 틀 — 600px 단일 컴럼 테이블. Gmail·Apple Mail·Naver Mail은 div의 max-width보다
 * 테이블의 width·max-width를 더 안정적으로 지켜서, 바깥 틀만 표로 짜고 안쪽은 같은 스타일을 쓴다.
 */
export function mailShell(inner: string, opts: { dir?: "rtl" } = {}): string {
  const dir = opts.dir === "rtl" ? ' dir="rtl"' : "";
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${a("page")}><tr><td align="center">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" ${a("frame")}${dir}><tr><td>` +
    inner +
    `</td></tr></table></td></tr></table>`
  );
}

/**
 * 맨 위 터미널 머리띠 — `CROSSCHECKGLOBE // MORNING BRIEF` 배지 + 오른쪽 날짜·판 표기.
 * 메일마다 같은 띠를 쓰도록 한 곳에서 만든다. tag는 고정폭 배지(영문 대문자), meta는 오른쪽 글자.
 */
export function mailBand(tag: string, meta = ""): string {
  return (
    `<div ${a("band")}>` +
    `<span ${a("bandBrand")}>CROSSCHECKGLOBE</span>` +
    `<span ${a("bandSlash")}>//</span>` +
    `<span ${a("bandTag")}>${escBand(tag)}</span>` +
    (meta ? `<span ${a("bandDate")}>${escBand(meta)}</span>` : "") +
    `</div>`
  );
}
