import { describe, expect, it } from "vitest";
import { C, EMAIL_CSS, FONT, FONT_MONO, FONT_SERIF, S, a } from "./emailTheme";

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
  it("미색 종이·짙은 잉크를 쓰고, 파란 브랜드 색은 남기지 않는다", () => {
    expect(C.paper).toBe("#f5efe4");
    expect(C.ink).toBe("#141310");
    expect(C.rule).toBe("#2a1c0a");
    expect(C.sand).toBe("#f7f5ee");
    const all = Object.values(C).join(" ").toLowerCase();
    expect(all).not.toContain("#1f4e79");
    expect(S.frame).toContain(C.paper);
    expect(S.frame).toContain(C.ink);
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
  it("명조 스택은 한글 명조로 이어지고 고딕 대체 글꼴을 섞지 않는다", () => {
    expect(FONT_SERIF).toContain("Georgia");
    expect(FONT_SERIF).toContain("'AppleMyungjo'");
    expect(FONT_SERIF).toContain("'Batang'");
    expect(FONT_SERIF).toContain("'Noto Serif KR'");
    expect(FONT_SERIF.endsWith("serif")).toBe(true);
    expect(FONT_SERIF).not.toContain("sans-serif");
    expect(FONT_SERIF).not.toContain("Gothic");
  });
  it("명조는 마스트헤드·섹션 큰 제목·짧은 인용문에만 쓴다", () => {
    expect(S.mailTitle).toContain(FONT_SERIF);
    expect(S.h2).toContain(FONT_SERIF);
    expect(S.cardExcerpt).toContain(FONT_SERIF);
    // 작은 제목과 라벨·표·메타는 본문 산세리프를 따른다
    for (const name of ["h3", "impTitle", "cardTitle", "num", "sumTitle", "cardMeta", "srcGroup", "foot"] as const) {
      expect(S[name], name).not.toContain(FONT_SERIF);
      expect(S[name], name).not.toContain("Georgia");
    }
  });
  it("고정폭은 복사해 붙이는 맨주소에만 남긴다", () => {
    const monoStyles = (Object.entries(S) as [string, string][]).filter(([, v]) => v.includes(FONT_MONO)).map(([k]) => k);
    expect(monoStyles).toEqual(["plainUrl"]);
  });
  it("라벨·태그는 본문 산세리프를 쓰고 색으로만 구분한다", () => {
    expect(a("tagFact")).toContain("cv-tagFact");
    expect(S.tagFact).toContain(C.gain);
    expect(S.tagJudge).toContain(C.warn);
    expect(S.tagAssum).toContain(C.mute);
    // 본문 글꼴은 body가 박고, 라벨은 그것을 물려받는다(메일 용량을 아끼려 다시 적지 않는다)
    expect(S.tagFact).not.toContain("font-family");
  });
  it("분야 책갈피 칩은 테두리만 있는 종이색 상자다", () => {
    expect(S.chip).toContain(`1px solid ${C.line}`);
    expect(S.chip).toContain(C.paper);
    expect(S.chip).toContain("text-decoration:none");
  });
});
