import { describe, expect, it } from "vitest";
import { buildCitationBundle, citationDate, citationStamp, citationVerdictLabel } from "./citationBundle";

const AT = Date.parse("2026-12-07T04:12:00Z");

const base = {
  title: "러시아, 키이우 발전소에 미사일 공격",
  at: AT,
  verdict: "confirmed" as const,
  independentCount: 2,
  place: "ukraine",
  url: "https://conflict-view.example/e/liveua-ukraine-1",
  sources: [
    {
      publisher: "Reuters",
      title: "러시아 미사일이 키이우 발전소를 때렸다",
      url: "https://www.reuters.com/world/a",
      at: Date.parse("2026-12-07T03:58:00Z"),
    },
    {
      publisher: "AP",
      title: "키이우에서 폭발음",
      url: "https://apnews.com/b",
      at: null,
    },
  ],
};

describe("citationBundle", () => {
  it("제목·시각·판정·링크·출처를 한 덩어리로 만든다", () => {
    const text = buildCitationBundle(base);
    expect(text).toContain("## 확인 · 러시아, 키이우 발전소에 미사일 공격");
    expect(text).toContain("- 시각: 2026-12-07 04:12 UTC");
    expect(text).toContain("- 판정: 확인 (독립 매체 2곳)");
    expect(text).toContain("- 지역: ukraine");
    expect(text).toContain("- 링크: https://conflict-view.example/e/liveua-ukraine-1");
    expect(text).toContain("### 출처");
    expect(text).toContain("1. Reuters — 러시아 미사일이 키이우 발전소를 때렸다 (2026-12-07 03:58 UTC)");
    expect(text).toContain("   https://www.reuters.com/world/a");
    expect(text).toContain("2. AP — 키이우에서 폭발음");
    expect(text).toContain("몇 곳 보도했는지를 센 것이며");
  });

  it("플레인 텍스트는 마크다운 표기를 남기지 않는다", () => {
    const text = buildCitationBundle(base, { format: "text" });
    expect(text.startsWith("확인 · 러시아")).toBe(true);
    expect(text).not.toContain("## ");
    expect(text).not.toContain("- 시각:");
    expect(text).toContain("시각: 2026-12-07 04:12 UTC");
    expect(text).toContain("1. Reuters");
  });

  it("영어 묶음은 영어 판정 이름과 안내문을 쓴다", () => {
    const text = buildCitationBundle(base, { lang: "en" });
    expect(text).toContain("## Confirmed · 러시아");
    expect(text).toContain("- Check status: Confirmed (2 independent outlets)");
    expect(text).toContain("- Link: https://conflict-view.example/e/liveua-ukraine-1");
    expect(text).toContain("### Sources");
    expect(text).toContain("It does not rule on whether it is true.");
  });

  it("독립 매체가 없으면(자료 없음) 숫자를 붙이지 않는다", () => {
    const text = buildCitationBundle({
      ...base,
      verdict: "nodata",
      independentCount: 0,
      sources: [],
    });
    expect(text).toContain("## 자료 없음 · 러시아");
    expect(text).toContain("- 판정: 자료 없음");
    expect(text).not.toContain("출처\n");
    expect(text).not.toContain("독립 매체 0곳");
  });

  it("시각·지역·주소가 없으면 빈 줄을 만들지 않고 건너뛴다", () => {
    const text = buildCitationBundle({
      title: "제목만 있는 사건",
      at: null,
      verdict: "likely",
      independentCount: 1,
      url: "",
      sources: [{ publisher: "", title: "이름 없는 출처", url: "", at: null }],
    });
    expect(text).toContain("## 유력 · 제목만 있는 사건");
    expect(text).not.toContain("시각:");
    expect(text).not.toContain("링크:");
    expect(text).toContain("1. 출처 — 이름 없는 출처");
    expect(text.split("\n").every((line) => line !== undefined)).toBe(true);
  });

  it("같은 입력이면 언제나 같은 글 — 순서·시각이 흔들리지 않는다", () => {
    expect(buildCitationBundle(base)).toBe(buildCitationBundle(base));
  });

  it("주소가 http(s)가 아닌 출처도 이름은 남기고 주소만 뺀다", () => {
    const text = buildCitationBundle({
      ...base,
      sources: [{ publisher: "미 국무부", title: "성명", url: "ftp://example.gov/x", at: null }],
    });
    expect(text).toContain("1. 미 국무부 — 성명");
    expect(text).not.toContain("ftp://");
  });

  it("판정 이름은 세 칸 그대로다", () => {
    expect(citationVerdictLabel("confirmed")).toBe("확인");
    expect(citationVerdictLabel("likely")).toBe("유력");
    expect(citationVerdictLabel("nodata")).toBe("자료 없음");
    expect(citationVerdictLabel("confirmed", "en")).toBe("Confirmed");
  });

  it("시각 표기는 작업 표시줄 시간대와 무관하게 UTC다", () => {
    expect(citationStamp(AT)).toBe("2026-12-07 04:12 UTC");
    expect(citationDate(AT)).toBe("2026-12-07");
    expect(citationStamp(null)).toBeNull();
  });
});
