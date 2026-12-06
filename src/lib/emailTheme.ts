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
 */

export const C = {
  ink: "#111111",
  sub: "#555555",
  mute: "#888888",
  line: "#d9d2bd",
  rule: "#2a1c0a",
  paper: "#ffffff",
  sand: "#f7f5ee",
  tint: "#f1eddc",
  page: "#f4f1e8",
  brand: "#1f4e79",
  brandSoft: "#e4ecf4",
  gain: "#1f5b3a",
  loss: "#9a2f1d",
  warn: "#8a5a12",
  head: "#2a1c0a",
  headInk: "#efe0bc",
  headMute: "#bba77a",
} as const;

export const FONT = "-apple-system,Segoe UI,Pretendard,'Apple SD Gothic Neo','Malgun Gothic',sans-serif";

const css = (o: Record<string, string | number>) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(";");

/** 이름 → 인라인 스타일. 키를 바꾸면 EMAIL_CSS와 렌더러도 같이 바뀐다 */
export const S = {
  // 바깥 틀
  page: css({ background: C.page, padding: "16px 8px" }),
  frame: css({ "font-family": FONT, "max-width": "600px", margin: "auto", color: C.ink, background: C.paper, border: `1px solid ${C.line}`, "border-radius": "6px", overflow: "hidden" }),
  band: css({ background: C.head, color: C.headInk, padding: "12px 18px", "font-size": "13px", "letter-spacing": ".04em" }),
  bandDate: css({ float: "right", color: C.headMute }),
  body: css({ padding: "6px 18px 14px", "font-size": "14px", "line-height": "1.55" }),
  // 제목·글
  h2: css({ "font-size": "16px", margin: "22px 0 4px", "border-bottom": `2px solid ${C.rule}`, "padding-bottom": "3px" }),
  h2sub: css({ "font-size": "12px", "font-weight": 400, color: C.mute }),
  h3: css({ "font-size": "14px", margin: "16px 0 4px" }),
  lead: css({ color: C.sub, "font-size": "13px", "line-height": "1.5" }),
  note: css({ margin: "0 0 6px", "font-size": "12px", color: C.warn }),
  quiet: css({ margin: "6px 0", "font-size": "13px", color: C.mute }),
  top: css({ margin: "6px 0 0", "text-align": "right", "font-size": "11px" }),
  topLink: css({ color: C.mute, "text-decoration": "none" }),
  // 1층: 결론
  sumBox: css({ background: C.tint, "border-radius": "8px", padding: "10px 12px" }),
  sumTitle: css({ "font-size": "13px", "font-weight": 700, margin: "0 0 6px" }),
  sumRow: css({ margin: "0 0 6px", "font-size": "13px", "line-height": "1.5" }),
  sumLink: css({ color: C.ink, "text-decoration": "none" }),
  chips: css({ margin: "10px 0 0", "line-height": "2.1" }),
  chip: css({ display: "inline-block", margin: "0 4px 0 0", padding: "4px 10px", "border-radius": "12px", background: C.brand, color: "#ffffff", "font-size": "12px", "font-weight": 600, "text-decoration": "none", "white-space": "nowrap" }),
  num: css({ display: "inline-block", "min-width": "18px", "text-align": "center", "border-radius": "9px", background: C.head, color: C.headInk, "font-size": "12px", "font-weight": 700, "margin-right": "6px", padding: "0 4px" }),
  // 2층: 본문 — 시사점
  imp: css({ margin: "8px 0 14px", padding: "10px 12px", background: C.tint, "border-radius": "8px" }),
  impTitle: css({ "font-size": "14px", "font-weight": 700, margin: "0 0 4px" }),
  impFact: css({ margin: "5px 0", "font-size": "13px", "line-height": "1.5" }),
  tagFact: css({ "font-size": "11px", "font-weight": 700, color: C.gain }),
  tagJudge: css({ "font-size": "11px", "font-weight": 700, color: C.warn }),
  gain: css({ margin: "6px 0", padding: "6px 10px", background: C.paper, "border-left": `3px solid ${C.gain}`, "border-radius": "4px" }),
  risk: css({ margin: "6px 0", padding: "6px 10px", background: C.paper, "border-left": `3px solid ${C.loss}`, "border-radius": "4px" }),
  gainLabel: css({ "font-size": "11px", "font-weight": 700, color: C.gain }),
  riskLabel: css({ "font-size": "11px", "font-weight": 700, color: C.loss }),
  judge: css({ "font-size": "13px", "line-height": "1.5" }),
  watch: css({ margin: "6px 0 0", "font-size": "12px", color: "#444444" }),
  // 2층: 본문 — 인사이트 카드 문장
  line: css({ margin: "6px 0", "line-height": "1.5" }),
  tag: css({ "font-size": "12px", "font-weight": 600 }),
  tradeTitle: css({ margin: "10px 0 2px", "font-weight": 600, "font-size": "13px" }),
  tradeGain: css({ margin: "2px 0", "font-size": "12px", color: C.gain }),
  tradeRisk: css({ margin: "2px 0", "font-size": "12px", color: C.loss }),
  where: css({ color: C.sub, "font-size": "12px" }),
  // 분야 대표 사진
  hero: css({ margin: "8px 0 10px", "border-radius": "8px", overflow: "hidden", background: C.sand }),
  heroImg: css({ display: "block", width: "100%", height: "200px", "object-fit": "cover", border: 0, background: "#e9e4d2" }),
  heroCap: css({ padding: "5px 10px", "font-size": "11px", color: "#777777", "line-height": 1.4 }),
  // 링크 미리보기 카드
  card: css({ "border-collapse": "separate", border: `1px solid ${C.line}`, "border-radius": "8px", overflow: "hidden", margin: "8px 0", background: C.sand }),
  cardImgCell: css({ padding: 0, "line-height": 0 }),
  cardImg: css({ display: "block", width: "100%", "object-fit": "cover", "object-position": "top", border: 0, background: "#e9e4d2" }),
  cardBody: css({ padding: "8px 10px" }),
  cardLink: css({ display: "block", "text-decoration": "none", color: C.ink }),
  cardDomain: css({ "font-size": "11px", "letter-spacing": ".03em", color: "#777777", "text-transform": "uppercase" }),
  cardTitle: css({ "font-size": "14px", "font-weight": 700, "line-height": 1.4, margin: "2px 0 0", color: C.ink }),
  cardDesc: css({ "font-size": "12px", "line-height": 1.45, color: C.sub, margin: "2px 0 0" }),
  cardMeta: css({ "font-size": "12px", color: "#666666", margin: "3px 0 0" }),
  cardCta: css({ "font-size": "12px", color: C.brand, "font-weight": 600, margin: "4px 0 0" }),
  badge: css({ display: "inline-block", margin: "0 6px 0 0", padding: "0 6px", "border-radius": "3px", background: C.brandSoft, color: C.brand, "font-size": "11px", "font-weight": 700, "text-transform": "none", "letter-spacing": 0 }),
  grid: css({ "border-collapse": "collapse" }),
  cell: css({ padding: "0 4px" }),
  // 3층: 근거
  ev: css({ margin: "10px 0 0", padding: "6px 8px 2px", background: C.paper, border: `1px dashed ${C.line}`, "border-radius": "8px" }),
  evLabel: css({ "font-size": "11px", "font-weight": 700, color: C.sub, margin: "2px 0 0", "letter-spacing": ".03em" }),
  foot: css({ color: C.mute, "font-size": "12px", "line-height": 1.5, "border-top": "1px solid #dddddd", "padding-top": "6px" }),
  hr: css({ border: "none", "border-top": "1px solid #dddddd", margin: "20px 0" }),
} as const;

export type StyleName = keyof typeof S;

/** 메일 맨 앞에 한 번만 넣는 보조 CSS — 다크 모드와 좁은 화면. 안 읽는 프로그램에서는 인라인 기본 모양이 그대로 쓰인다 */
export const EMAIL_CSS = `<style>
@media (prefers-color-scheme: dark){
.cv-page{background:#1a1712!important}
.cv-frame{background:#23201a!important;border-color:#3a352a!important;color:#ece7d8!important}
.cv-sumBox,.cv-imp{background:#2e2a20!important}
.cv-gain,.cv-risk,.cv-ev{background:#23201a!important}
.cv-card{background:#2a261d!important;border-color:#3a352a!important}
.cv-cardLink,.cv-cardTitle,.cv-sumLink{color:#ece7d8!important}
.cv-cardDesc,.cv-cardMeta,.cv-cardDomain,.cv-lead,.cv-evLabel,.cv-where{color:#b9b3a1!important}
.cv-cardCta{color:#8fb8e0!important}
.cv-num{background:#ece7d8!important;color:#23201a!important}
.cv-tagFact,.cv-gainLabel,.cv-tradeGain{color:#7fd1a0!important}
.cv-tagJudge,.cv-note{color:#e0b36a!important}
.cv-riskLabel,.cv-tradeRisk{color:#f08a76!important}
.cv-foot,.cv-quiet,.cv-topLink,.cv-h2sub{color:#a9a392!important}
.cv-watch,.cv-impFact,.cv-judge{color:#ece7d8!important}
.cv-badge{background:#2f3f52!important;color:#bcd6f0!important}
.cv-h2{border-bottom-color:#ece7d8!important}
}
@media only screen and (max-width:480px){
.cv-page{padding:0!important}
.cv-frame{border-radius:0!important;border-left:0!important;border-right:0!important}
.cv-body{padding:6px 12px 14px!important}
.cv-cell{display:block!important;width:100%!important;padding:0!important}
.cv-heroImg{height:150px!important}
}
</style>`;

/** EMAIL_CSS가 실제로 잡는 이름만 class를 붙인다(용량 절약 — Gmail은 약 102KB에서 메일을 자른다) */
const CLASSED = new Set([...EMAIL_CSS.matchAll(/\.cv-([A-Za-z0-9]+)/g)].map((m) => m[1]));

/** 인라인 스타일을 붙이고, 보조 CSS가 잡는 이름이면 class도 같이 붙인다: a("card") → class="cv-card" style="…" */
export const a = (name: StyleName): string => (CLASSED.has(name) ? `class="cv-${name}" style="${S[name]}"` : `style="${S[name]}"`);
