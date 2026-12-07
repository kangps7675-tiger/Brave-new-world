/**
 * 메일 스타일의 단일 출처 — 순수 모듈(워커·테스트 공용, 앱 별칭(@/) import 금지).
 *
 * 메일 프로그램은 외부 CSS·스크립트를 막고 <style>도 믿을 수 없어서, 기본 모양은 태그마다 인라인 스타일로 박아야 한다.
 * 그 인라인 스타일을 여기 한 곳(토큰 → 이름 붙은 스타일)에서만 만들고, 렌더러는 `a("card")`처럼 이름으로만 부른다.
 * 같은 이름이 class(cv-card)로도 붙으므로 EMAIL_CSS의 다크 모드·좁은 화면 규칙이 그 이름을 잡는다(안 읽히는 곳은 인라인 기본 모양 그대로).
 *
 * 층 구조(독자가 필요한 깊이까지만 읽도록):
 *   1층 결론  — 맨 위 요약 상자와 책갈피
 *   2층 본문  — 분야별 소식 카드와 한국 시사점
 *   3층 근거  — 출처 카드·근거 현황·면책(작고 흐리게, 눌러서 원문 확인)
 *
 * 색은 화면의 공개 검증 카드와 같은 미색 종이·짙은 잉크(--paper #F5EFE4 / --ink #141310)를 따른다.
 * 제목은 명조(serif), 번호·표·태그는 고정폭(mono) — 관보·사건 파일 같은 인상을 주되, 없는 글꼴은 시스템 글꼴로 떨어진다.
 */

export const C = {
  /** 짙은 잉크 — 본문·제목 */
  ink: "#141310",
  /** 보조 잉크 */
  sub: "#3a362e",
  /** 흐린 잉크 — 날짜·면책 */
  mute: "#665e50",
  /** 미색 종이 위의 실선 */
  line: "#ddd4c3",
  /** 굵은 괘선 — 제목 밑줄 */
  rule: "#2a1c0a",
  /** 종이(본문 바탕) */
  paper: "#f5efe4",
  /** 살짝 밝은 모래색 — 카드·사진 바탕 */
  sand: "#f7f5ee",
  /** 요약 상자 바탕 */
  tint: "#efe7d6",
  /** 메일 바깥 바탕 */
  page: "#ece4d3",
  /** 링크·강조 — 파랑 대신 잉크 */
  brand: "#2a1c0a",
  brandSoft: "#e6ddc8",
  /** 사실·얻을 것 */
  gain: "#1f6b52",
  /** 잃을 것 */
  loss: "#8c3a24",
  /** 판단·주의 */
  warn: "#94620b",
  /** 머리띠(제호) */
  head: "#141310",
  headInk: "#f5efe4",
  headMute: "#b3a992",
} as const;

export const FONT = "-apple-system,Segoe UI,Pretendard,'Apple SD Gothic Neo','Malgun Gothic',sans-serif";
/** 제목용 명조 — 없으면 시스템 명조/고딕으로 떨어진다 */
export const FONT_SERIF = "Georgia,'Nanum Myeongjo','Batang','Apple SD Gothic Neo','Malgun Gothic',serif";
/** 번호·태그·표 라벨용 고정폭 */
export const FONT_MONO = "ui-monospace,SFMono-Regular,Menlo,Consolas,'D2Coding','Courier New',monospace";

const css = (o: Record<string, string | number>) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(";");

/** 이름 → 인라인 스타일. 키를 바꾸면 EMAIL_CSS와 렌더러도 같이 바뀐다 */
export const S = {
  // 바깥 틀
  page: css({ background: C.page, padding: "16px 8px" }),
  frame: css({ "font-family": FONT, "max-width": "600px", margin: "auto", color: C.ink, background: C.paper, border: `1px solid ${C.line}`, "border-radius": "4px", overflow: "hidden" }),
  band: css({ background: C.paper, color: C.ink, padding: "13px 18px 10px", "border-bottom": `2px solid ${C.ink}`, "font-family": FONT_MONO, "font-size": "12px", "letter-spacing": ".22em", "text-transform": "uppercase" }),
  bandDate: css({ float: "right", color: C.mute, "letter-spacing": ".08em", "text-transform": "none" }),
  body: css({ padding: "8px 18px 16px", "font-size": "14px", "line-height": "1.6" }),
  // 제목·글
  // 받은편지함 목록에 뜨는 미리보기 한 줄 — 본문 맨 앞에 두되 화면에는 보이지 않게 감춘다
  pre: css({ display: "none", "max-height": "0", "max-width": "0", overflow: "hidden", opacity: 0, "mso-hide": "all", "font-size": "1px", "line-height": "1px", color: C.paper }),
  // 확인 메일처럼 짧은 편지의 큰 제목
  mailTitle: css({ "font-family": FONT_SERIF, "font-size": "24px", "font-weight": 400, "line-height": "1.32", "letter-spacing": "-.01em", margin: "4px 0 10px", color: C.ink }),
  mailLead: css({ margin: "0 0 14px", "font-size": "14px", "line-height": "1.7", color: C.sub }),
  // 누르는 버튼 — 좁은 화면에서도 손가락에 닿는 크기(44px 이상)로, 잉크 바탕에 종이색 글자
  ctaWrap: css({ padding: "18px 0 4px", "text-align": "center" }),
  cta: css({ display: "inline-block", background: C.ink, color: C.headInk, border: `1px solid ${C.ink}`, "border-radius": "6px", padding: "14px 24px", "font-family": FONT, "font-size": "15px", "font-weight": 700, "line-height": "1.3", "letter-spacing": "-.01em", "text-decoration": "none" }),
  ctaSub: css({ margin: "12px 0 4px", "text-align": "center", "font-size": "11.5px", "line-height": "1.6", color: C.mute }),
  // 버튼이 안 눌리는 메일 프로그램을 위한 맨주소 — 복사해 붙일 수 있게 고정폭·줄바꿈
  plainUrl: css({ margin: "0 0 4px", padding: "8px 10px", background: C.sand, border: `1px solid ${C.line}`, "border-radius": "3px", "font-family": FONT_MONO, "font-size": "11px", "line-height": "1.5", color: C.ink, "word-break": "break-all" }),
  h2: css({ "font-family": FONT_SERIF, "font-size": "19px", "font-weight": 400, "line-height": "1.3", "letter-spacing": "-.01em", margin: "24px 0 6px", "border-bottom": `1px solid ${C.rule}`, "padding-bottom": "5px" }),
  h2sub: css({ "font-family": FONT, "font-size": "11.5px", "font-weight": 400, color: C.mute, "letter-spacing": 0 }),
  h3: css({ "font-family": FONT_SERIF, "font-size": "15px", "font-weight": 400, margin: "16px 0 4px" }),
  lead: css({ color: C.sub, "font-size": "13px", "line-height": "1.55" }),
  note: css({ margin: "0 0 10px", "font-size": "11.5px", "line-height": "1.5", color: C.mute, "letter-spacing": ".01em" }),
  quiet: css({ margin: "8px 0", "font-size": "13px", color: C.sub, "border-left": `2px solid ${C.line}`, "padding-left": "9px" }),
  top: css({ margin: "10px 0 0", "text-align": "right", "font-size": "10.5px" }),
  topLink: css({ color: C.mute, "text-decoration": "none", "font-family": FONT_MONO, "letter-spacing": ".04em" }),
  // 1층: 결론
  sumBox: css({ background: C.tint, border: `1px solid ${C.line}`, "border-radius": "4px", padding: "12px 13px" }),
  sumTitle: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".13em", color: C.mute, margin: "0 0 8px" }),
  sumRow: css({ margin: "0 0 7px", "font-size": "13.5px", "line-height": "1.5", color: C.ink }),
  sumLink: css({ color: C.ink, "text-decoration": "none" }),
  chips: css({ margin: "10px 0 0", "line-height": 2 }),
  chip: css({ display: "inline-block", margin: "0 4px 3px 0", padding: "3px 9px", border: `1px solid ${C.line}`, "border-radius": "2px", background: C.paper, color: C.sub, "font-family": FONT_MONO, "font-size": "11px", "letter-spacing": ".03em", "text-decoration": "none", "white-space": "nowrap" }),
  num: css({ display: "inline-block", "min-width": "20px", "text-align": "center", border: `1px solid ${C.ink}`, color: C.ink, "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "margin-right": "7px", padding: "0 4px", "border-radius": "2px", "vertical-align": "1px" }),
  // 2층: 본문 — 시사점
  imp: css({ margin: "10px 0 16px", padding: "12px 13px", background: C.tint, border: `1px solid ${C.line}`, "border-radius": "4px" }),
  impTitle: css({ "font-family": FONT_SERIF, "font-size": "14.5px", "font-weight": 400, margin: "0 0 6px" }),
  impFact: css({ margin: "6px 0", "font-size": "13px", "line-height": "1.55" }),
  // 문장 앞에 붙는 인식론 태그 — 사실 / 판단·확신도 / 가정
  tagFact: css({ display: "inline-block", padding: "1px 5px", border: `1px solid ${C.gain}`, color: C.gain, "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "border-radius": "2px", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  tagJudge: css({ display: "inline-block", padding: "1px 5px", border: `1px solid ${C.warn}`, color: C.warn, "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "border-radius": "2px", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  tagAssum: css({ display: "inline-block", padding: "1px 5px", border: `1px solid ${C.mute}`, color: C.mute, "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "border-radius": "2px", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  gain: css({ margin: "6px 0", padding: "7px 10px", background: C.sand, "border-left": `3px solid ${C.gain}`, "border-radius": "2px" }),
  risk: css({ margin: "6px 0", padding: "7px 10px", background: C.sand, "border-left": `3px solid ${C.loss}`, "border-radius": "2px" }),
  gainLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".09em", color: C.gain, margin: "0 0 2px" }),
  riskLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".09em", color: C.loss, margin: "0 0 2px" }),
  judge: css({ "font-size": "13px", "line-height": "1.55" }),
  watch: css({ margin: "8px 0 0", "font-size": "12.5px", "line-height": "1.55", color: C.sub }),
  watchLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".08em", color: C.ink, "border-bottom": `1px solid ${C.ink}`, "padding-bottom": "1px", "margin-right": "4px" }),
  // 2층: 본문 — 인사이트 카드 문장
  line: css({ margin: "6px 0", "line-height": "1.55" }),
  tag: css({ display: "inline-block", "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".04em", "margin-right": "4px", "white-space": "nowrap", "vertical-align": "1px" }),
  tradeTitle: css({ margin: "10px 0 2px", "font-weight": 600, "font-size": "13px", color: C.ink }),
  tradeGain: css({ margin: "4px 0 0", "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".08em", color: C.gain }),
  tradeRisk: css({ margin: "4px 0 0", "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".08em", color: C.loss }),
  where: css({ color: C.mute, "font-size": "12px" }),
  // 분야 대표 사진
  hero: css({ margin: "8px 0 10px", "border": `1px solid ${C.line}`, overflow: "hidden", background: C.sand }),
  heroImg: css({ display: "block", width: "100%", height: "200px", "object-fit": "cover", border: 0, background: "#e9e2d0" }),
  heroCap: css({ padding: "5px 10px", "font-size": "10.5px", color: C.mute, "line-height": 1.4, "font-family": FONT_MONO }),
  // 링크 미리보기 카드
  card: css({ "border-collapse": "separate", border: `1px solid ${C.line}`, "border-radius": "3px", overflow: "hidden", margin: "8px 0", background: C.paper }),
  cardImgCell: css({ padding: 0, "line-height": 0 }),
  cardImg: css({ display: "block", width: "100%", "object-fit": "cover", "object-position": "top", border: 0, background: "#e9e2d0" }),
  cardBody: css({ padding: "9px 11px" }),
  cardLink: css({ display: "block", "text-decoration": "none", color: C.ink }),
  cardDomain: css({ "font-family": FONT_MONO, "font-size": "10.5px", "letter-spacing": ".03em", color: C.mute }),
  cardTitle: css({ "font-family": FONT_SERIF, "font-size": "15px", "font-weight": 400, "line-height": "1.4", margin: "3px 0 0", color: C.ink }),
  cardDesc: css({ "font-size": "12px", "line-height": "1.5", color: C.sub, margin: "3px 0 0" }),
  cardExcerpt: css({ "font-size": "12px", "line-height": "1.5", color: C.sub, margin: "5px 0 0", "border-left": `2px solid ${C.line}`, "padding-left": "8px" }),
  cardMeta: css({ "font-family": FONT_MONO, "font-size": "10.5px", color: C.mute, margin: "4px 0 0", "letter-spacing": ".02em" }),
  cardCta: css({ "font-family": FONT_MONO, "font-size": "11px", "letter-spacing": ".03em", color: C.brand, "font-weight": 700, margin: "6px 0 0" }),
  badge: css({ display: "inline-block", margin: "0 6px 0 0", padding: "0 5px", "border": `1px solid ${C.line}`, "border-radius": "2px", background: C.tint, color: C.sub, "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, "letter-spacing": ".03em" }),
  grid: css({ "border-collapse": "collapse" }),
  cell: css({ padding: "0 4px" }),
  // 3층: 근거
  ev: css({ margin: "12px 0 0", padding: "9px 10px 4px", background: C.paper, border: `1px solid ${C.line}`, "border-radius": "3px" }),
  evLabel: css({ "font-family": FONT_MONO, "font-size": "10px", "font-weight": 700, color: C.mute, margin: "0 0 4px", "letter-spacing": ".09em" }),
  // 원문 1차 자료 — 갈래 제목과 줄 목록(카드 아님). 위 본문의 문서 카드와 겉모습이 겹치지 않게 줄로만 쓴다
  srcGroup: css({ "font-family": FONT_MONO, "font-size": "10.5px", "font-weight": 700, "letter-spacing": ".1em", color: C.mute, margin: "14px 0 5px", "border-top": `1px solid ${C.line}`, "padding-top": "8px" }),
  srcRow: css({ margin: "0 0 6px", "font-size": "13px", "line-height": "1.45" }),
  srcLink: css({ color: C.ink, "text-decoration": "underline", "text-decoration-color": C.line, "text-underline-offset": "2px" }),
  srcMeta: css({ color: C.mute, "font-size": "11px", "font-family": FONT_MONO, "letter-spacing": ".02em" }),
  docAlt: css({ margin: "2px 0 8px", "font-size": "11px" }),
  docAltLink: css({ color: C.mute, "font-family": FONT_MONO, "font-size": "10.5px", "letter-spacing": ".02em" }),
  foot: css({ color: C.mute, "font-size": "11.5px", "line-height": "1.6", "border-top": `1px solid ${C.line}`, "padding-top": "8px", margin: "16px 0 0" }),
  hr: css({ border: "none", "border-top": `1px solid ${C.line}`, margin: "20px 0" }),
} as const;

export type StyleName = keyof typeof S;

/** 메일 맨 앞에 한 번만 넣는 보조 CSS — 다크 모드와 좁은 화면. 안 읽는 프로그램에서는 인라인 기본 모양이 그대로 쓰인다 */
export const EMAIL_CSS = `<style>
@media (prefers-color-scheme: dark){
.cv-page{background:#16140f!important}
.cv-frame{background:#1e1b15!important;border-color:#3b3529!important;color:#f0e9d9!important}
.cv-sumBox,.cv-imp,.cv-badge{background:#272218!important;border-color:#403a2c!important}
.cv-gain,.cv-risk,.cv-ev,.cv-card{background:#1e1b15!important;border-color:#3b3529!important}
.cv-cardLink,.cv-cardTitle,.cv-sumLink,.cv-h2,.cv-h3,.cv-impTitle,.cv-tradeTitle,.cv-mailTitle{color:#f0e9d9!important}
.cv-cta{background:#f0e9d9!important;border-color:#f0e9d9!important;color:#141310!important}
.cv-pre{color:#16140f!important}
.cv-ctaSub,.cv-mailLead,.cv-plainUrl{color:#b6ad99!important}
.cv-plainUrl{background:#272218!important;border-color:#403a2c!important}
.cv-cardDesc,.cv-cardExcerpt,.cv-cardMeta,.cv-cardDomain,.cv-lead,.cv-evLabel,.cv-where,.cv-note,.cv-quiet{color:#b6ad99!important}
.cv-cardCta,.cv-docAltLink,.cv-topLink,.cv-srcLink{color:#d8c39a!important}
.cv-srcGroup{color:#a9a392!important;border-top-color:#3b3529!important}
.cv-srcMeta{color:#b6ad99!important}
.cv-num{border-color:#f0e9d9!important;color:#f0e9d9!important}
.cv-chip{border-color:#4a4334!important;background:#1e1b15!important;color:#cfc7b3!important}
.cv-tagFact,.cv-gainLabel,.cv-tradeGain{color:#7fd1a0!important}
.cv-tagJudge,.cv-tradeRisk{color:#e0b36a!important}
.cv-tagAssum{color:#b6ad99!important}
.cv-watchLabel{color:#f0e9d9!important;border-bottom-color:#f0e9d9!important}
.cv-riskLabel{color:#f08a76!important}
.cv-foot,.cv-quiet,.cv-h2sub,.cv-heroCap{color:#a9a392!important}
.cv-watch,.cv-impFact,.cv-judge{color:#f0e9d9!important}
.cv-h2,.cv-h3,.cv-foot{border-bottom-color:#f0e9d9!important;border-top-color:#3b3529!important}
.cv-hero{border-color:#3b3529!important}
}
@media only screen and (max-width:480px){
.cv-page{padding:0!important}
.cv-frame{border-radius:0!important;border-left:0!important;border-right:0!important}
.cv-body{padding:8px 12px 16px!important}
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
