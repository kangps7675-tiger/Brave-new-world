import { describe, expect, it } from "vitest";
import { C, EMAIL_CSS, FONT, FONT_MONO, FONT_SERIF, S, a, mailBand } from "./emailTheme";

describe("메일 테마", () => {
  it("보조 CSS가 잡는 class는 모두 인라인 스타일 이름과 짝이 있다", () => {
    const names = new Set(Object.keys(S));
    const used = [...EMAIL_CSS.matchAll(/\.cv-([A-Za-z0-9]+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(5);
    for (const n of used) expect(names.has(n), n).toBe(true);
  });
  it("a()는 class와 인라인 스타일을 같이 붙인다", () => {
    expect(a("card")).toMatch(/^class="cv-card" style="[^"]+"$/);
  });
  it("스타일 값에 따옴표가 섞여 속성이 깨지지 않는다", () => {
    for (const v of Object.values(S)) expect(v).not.toContain('"');
  });
  it("1번 시안 — #02040a 터미널 다크 헤더와 라이트 카드(#ffffff · #0f172a · #e2e8f0) 본문을 쓴다", () => {
    expect(C.head).toBe("#02040a");
    expect(C.accent).toBe("#f59e0b");
    expect(C.accentCyan).toBe("#22d3ee");
    expect(C.headLine).toBe("#334155");
    expect(C.paper).toBe("#ffffff");
    expect(C.sand).toBe("#f8fafc");
    expect(C.ink).toBe("#0f172a");
    expect(C.line).toBe("#e2e8f0");
    const all = Object.values(C).join(" ").toLowerCase();
    // 예전 양피지·파란 브랜드 색은 남기지 않는다
    expect(all).not.toContain("#f5efe4");
    expect(all).not.toContain("#141310");
    expect(all).not.toContain("#1f4e79");
    expect(S.frame).toContain(C.paper);
    expect(S.frame).toContain(C.ink);
    expect(S.frame).toContain(C.line);
    expect(S.band).toContain(C.head);
    expect(S.band).toContain(C.headInk);
    expect(S.band).toContain(C.headLine);
    // 다크 모드 규칙이 있어도 라이트 본문 색을 !important로 다시 못 박는다
    expect(EMAIL_CSS).toContain("@media (prefers-color-scheme: dark)");
    expect(EMAIL_CSS).toContain(".cv-frame{background:#ffffff!important");
    expect(EMAIL_CSS).toContain(".cv-band{background:#02040a!important");
  });
  it("mailBand는 VERDICTGLOBE // <태그> 고정폭 배지를 단다", () => {
    const band = mailBand("MORNING BRIEF", "매일 아침 브리핑 · 12월 19일 (토)");
    expect(band).toContain("cv-band");
    expect(band).toContain(">VERDICTGLOBE<");
    expect(band).toContain(">//<");
    expect(band).toContain(">MORNING BRIEF<");
    expect(band).toContain("매일 아침 브리핑 · 12월 19일 (토)");
    expect(mailBand("WEEKLY INTEL")).toContain(">WEEKLY INTEL<");
    // 태그·날짜에 들어온 문자는 이스케이프한다
    expect(mailBand("<b>", "<x>")).not.toContain("<b>");
    expect(mailBand("<b>", "<x>")).toContain("&lt;b&gt;");
  });
  it("본문 글꼴은 산세리프 스택이다 — 애플·윈도·안드로이드 순서로 떨어진다", () => {
    expect(FONT).toContain("-apple-system");
    expect(FONT).toContain("BlinkMacSystemFont");
    expect(FONT).toContain("'Apple SD Gothic Neo'");
    expect(FONT).toContain("'Malgun Gothic'");
    expect(FONT).toContain("'Noto Sans KR'");
    expect(FONT).toContain("Arial");
    expect(FONT.endsWith("sans-serif")).toBe(true);
    // 본문 칸과 바깥 틀 모두 산세리프를 명시한다(메일 프로그램이 바깥 틀 스타일을 걷어 가도 남게)
    expect(S.frame).toContain(`font-family:${FONT}`);
    expect(S.body).toContain(`font-family:${FONT}`);
  });
  it("큰 제목·섹션 제목은 양피지 명조 대신 고딕 산세리프로 쓴다", () => {
    // 명조 상수는 예전 이름을 참조하는 곳을 위해 남겨 두되, 이제 어떤 스타일도 쓰지 않는다
    expect(FONT_SERIF).toContain("serif");
    for (const name of ["mailTitle", "h2", "cardExcerpt", "tTitle", "tSectionTitle"] as const) {
      expect(S[name], name).not.toContain("Georgia");
      expect(S[name], name).not.toContain(FONT_SERIF);
    }
    expect(S.mailTitle).toContain(FONT);
    expect(S.h2).toContain(FONT);
  });
  it("고정폭은 터미널 머리띠·배지·수치와 복사해 붙이는 맨주소에만 쓴다", () => {
    const monoStyles = (Object.entries(S) as [string, string][]).filter(([, v]) => v.includes(FONT_MONO)).map(([k]) => k);
    for (const name of ["band", "plainUrl", "tKicker", "tKickerCyan", "anomLabel", "anomValue", "dispBadge"] as const) {
      expect(monoStyles, name).toContain(name);
    }
    // 머리띠 안의 배지 조각들은 band에서 글꼴을 물려받는다(용량 절약)
    for (const name of ["bandBrand", "bandSlash", "bandTag", "bandDate"] as const) {
      expect(S[name], name).not.toContain("font-family");
    }
    // 본문 문단·카드 제목·요약은 고정폭을 쓰지 않는다
    for (const name of ["body", "line", "mailLead", "cardTitle", "sumRow", "moverQ", "dispTitle"] as const) {
      expect(S[name], name).not.toContain(FONT_MONO);
    }
  });
  it("라벨·태그는 본문 산세리프를 쓰고 색으로만 구분한다", () => {
    expect(a("tagFact")).toContain("cv-tagFact");
    expect(S.tagFact).toContain(C.gain);
    expect(S.tagJudge).toContain(C.warn);
    expect(S.tagAssum).toContain(C.mute);
    // 본문 글꼴은 body가 박고, 라벨은 그것을 물려받는다(메일 용량을 아끼려 다시 적지 않는다)
    expect(S.tagFact).not.toContain("font-family");
  });
  it("분야 책갈피 칩은 테두리만 있는 밝은 카드 상자다", () => {
    expect(S.chip).toContain(`1px solid ${C.line}`);
    expect(S.chip).toContain(C.paper);
    expect(S.chip).toContain("text-decoration:none");
  });
  it("트레이더 브리핑 스타일 — 상승·하락·강조 색과 터미널 버튼", () => {
    expect(S.deltaUp).toContain(C.gain);
    expect(S.deltaDown).toContain(C.loss);
    expect(S.cta).toContain(C.head);
    expect(S.cta).toContain(C.accent);
    expect(a("cta")).toContain("cv-cta");
    expect(a("mover")).toContain("cv-mover");
    expect(a("anomRow")).toContain("cv-anomRow");
  });
});
