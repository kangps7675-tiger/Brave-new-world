import { describe, expect, it } from "vitest";
import {
  MAX_PER_GROUP,
  canonicalSourceUrl,
  classifyPrimarySource,
  collectPrimarySources,
  countPrimarySources,
  renderPrimarySourceGroups,
  type PrimarySourceInput,
} from "./primarySources";

const src = (o: Partial<PrimarySourceInput> & { url: string }): PrimarySourceInput => ({
  title: "문서",
  ...o,
});

describe("1차 자료 갈래 나누기", () => {
  it("관보 주소는 관보로 본다 — 연방관보·EU 관보·대한민국 관보", () => {
    expect(classifyPrimarySource({ url: "https://www.federalregister.gov/d/2025-16735", title: "Notice" })).toBe("gazette");
    expect(classifyPrimarySource({ url: "https://www.govinfo.gov/content/pkg/FR-2025-09-02/pdf/2025-16735.pdf", title: "Rule" })).toBe("gazette");
    expect(classifyPrimarySource({ url: "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32025R0001", title: "Regulation" })).toBe("gazette");
    expect(classifyPrimarySource({ url: "https://www.gwanbo.go.kr/view.do?id=1", title: "관보 제1호" })).toBe("gazette");
  });

  it("정부 부처 발표문은 발표문, 팩트시트는 팩트시트로 보낸다", () => {
    expect(classifyPrimarySource({ url: "https://www.state.gov/briefings/statement-korea", title: "Statement on the ROK" })).toBe("statement");
    expect(classifyPrimarySource({ url: "https://www.gov.uk/government/news/sanctions", title: "UK sanctions package" })).toBe("statement");
    expect(classifyPrimarySource({ url: "https://www.whitehouse.gov/briefing-room/fact-sheet/", title: "Fact Sheet: New export controls" })).toBe("factsheet");
    expect(classifyPrimarySource({ url: "https://www.mofa.go.jp/files/1001.pdf", kind: "factsheet", title: "外交白書" })).toBe("factsheet");
    expect(classifyPrimarySource({ url: "https://www.mod.go.jp/j/press/wp2026.pdf", title: "防衛白書 2026" })).toBe("factsheet");
  });

  it("연구기관 주소는 하위 도메인이어도 싱크탱크 보고서로 본다", () => {
    expect(classifyPrimarySource({ url: "https://www.csis.org/analysis/china-taiwan", title: "Analysis" })).toBe("research");
    expect(classifyPrimarySource({ url: "https://amti.csis.org/missile-sites/", title: "Missile sites" })).toBe("research");
    expect(classifyPrimarySource({ url: "https://www.iiss.org/publications/military-balance", title: "Military Balance" })).toBe("research");
    expect(classifyPrimarySource({ url: "https://www.rand.org/pubs/research_reports/RRA1.html", title: "Report" })).toBe("research");
    expect(classifyPrimarySource({ url: "https://www.sipri.org/yearbook/2026", title: "SIPRI Yearbook" })).toBe("research");
  });

  it("보도 기사·모르는 주소는 1차 자료로 부르지 않는다", () => {
    expect(classifyPrimarySource({ url: "https://www.reuters.com/world/middle-east/x", title: "Exclusive: ships rerouted" })).toBeNull();
    expect(classifyPrimarySource({ url: "https://news.test/n1", title: "Tanker transit halted" })).toBeNull();
    expect(classifyPrimarySource({ url: "javascript:alert(1)", title: "깨진 주소" })).toBeNull();
    expect(classifyPrimarySource({ url: "not a url", title: "깨진 주소" })).toBeNull();
  });

  it("공식 문서 종류(kind)가 붙으면 .gov가 아닌 주소도 발표문으로 본다", () => {
    expect(classifyPrimarySource({ url: "https://gov.test/d1", kind: "joint-statement", title: "Joint statement" })).toBe("statement");
    expect(classifyPrimarySource({ url: "https://gov.test/d2", kind: "readout", title: "Readout" })).toBe("statement");
  });
});

describe("1차 자료 모으기", () => {
  const items: PrimarySourceInput[] = [
    src({ url: "https://www.federalregister.gov/d/2025-16735/", title: "관보 문서", publisher: "BIS", date: "2026-12-01", section: "중국" }),
    src({ url: "https://www.federalregister.gov/d/2025-16735?utm_source=mail", title: "관보 문서", publisher: "BIS", date: "2026-12-01", section: "중국" }),
    src({ url: "https://www.state.gov/a", title: "성명", publisher: "국무부", date: "2026-12-04", section: "외교·공식 문서" }),
    src({ url: "https://www.whitehouse.gov/fact-sheet", title: "팩트시트", publisher: "백악관", date: "2026-12-03" }),
    src({ url: "https://www.csis.org/x", title: "보고서", publisher: "CSIS", date: "2026-12-02" }),
    src({ url: "https://www.reuters.com/x", title: "기사" }),
  ];

  it("갈래 순서가 정해져 있고, 빈 갈래는 담지 않는다", () => {
    const groups = collectPrimarySources(items);
    expect(groups.map((g) => g.id)).toEqual(["gazette", "statement", "factsheet", "research"]);
    expect(groups.map((g) => g.label)).toEqual(["정부 관보", "각국 정부 공식 발표문", "팩트시트 · 백서", "싱크탱크 보고서"]);
    expect(countPrimarySources(groups)).toBe(4);
  });

  it("같은 원문은 한 번만 — 끝 슬래시·추적 파라미터가 달라도 같은 주소로 본다", () => {
    const groups = collectPrimarySources(items);
    const gazette = groups.find((g) => g.id === "gazette")!;
    expect(gazette.items).toHaveLength(1);
    expect(canonicalSourceUrl("https://www.federalregister.gov/d/2025-16735/?utm_source=mail#x")).toBe(
      "https://www.federalregister.gov/d/2025-16735",
    );
  });

  it("날짜 최신 먼저, 같으면 제목순으로 늘 같은 순서가 나온다", () => {
    const many: PrimarySourceInput[] = [
      src({ url: "https://www.state.gov/old", title: "Old", date: "2026-11-01" }),
      src({ url: "https://www.state.gov/new", title: "New", date: "2026-12-05" }),
      src({ url: "https://www.state.gov/nodate", title: "No date" }),
      src({ url: "https://www.state.gov/b", title: "B", date: "2026-12-05" }),
    ];
    const first = collectPrimarySources(many);
    const second = collectPrimarySources([...many].reverse());
    expect(first).toEqual(second);
    expect(first[0].items.map((i) => i.title)).toEqual(["B", "New", "Old", "No date"]);
  });

  it("갈래마다 상한을 넘지 않는다", () => {
    const many = Array.from({ length: MAX_PER_GROUP + 4 }, (_, i) =>
      src({ url: `https://www.state.gov/p${i}`, title: `문서 ${i}`, date: "2026-12-01" }),
    );
    const groups = collectPrimarySources(many);
    expect(groups[0].items).toHaveLength(MAX_PER_GROUP);
  });

  it("제목이 비면 발행처나 도메인으로 이름을 대신한다", () => {
    const groups = collectPrimarySources([src({ url: "https://www.state.gov/x", title: "  ", publisher: "미 국무부" })]);
    expect(groups[0].items[0].title).toBe("미 국무부");
  });
});

describe("원문 1차 자료 그리기", () => {
  it("갈래 제목과 항목 줄을 텍스트·HTML 양쪽에 만들고, 없는 갈래는 그리지 않는다", () => {
    const groups = collectPrimarySources([
      src({ url: "https://www.state.gov/a", title: "성명서", publisher: "미 국무부", date: "2026-12-04", section: "중동" }),
      src({ url: "https://www.csis.org/x", title: "보고서", publisher: "CSIS" }),
    ]);
    const out = renderPrimarySourceGroups(groups)!;
    expect(out.text).toContain("[각국 정부 공식 발표문] 1건");
    expect(out.text).toContain("- 성명서 — 미 국무부 · 2026-12-04 · 중동");
    expect(out.text).toContain("  https://www.state.gov/a");
    expect(out.text).toContain("[싱크탱크 보고서] 1건");
    expect(out.text).not.toContain("[정부 관보]");
    expect(out.text).not.toContain("[팩트시트 · 백서]");
    expect(out.html).toContain("cv-srcGroup");
    expect(out.html).toContain('href="https://www.csis.org/x"');
    expect(out.html).toContain("cv-srcMeta");
  });

  it("주소·제목의 HTML 글자를 이스케이프한다", () => {
    const groups = collectPrimarySources([
      src({ url: "https://www.state.gov/a?x=1&y=2", title: "<script>alert(1)</script> & 성명" }),
    ]);
    const out = renderPrimarySourceGroups(groups)!;
    expect(out.html).not.toContain("<script>");
    expect(out.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &amp; 성명");
    expect(out.html).toContain("&amp;");
  });

  it("그릴 것이 없으면 null", () => {
    expect(renderPrimarySourceGroups([])).toBeNull();
    expect(renderPrimarySourceGroups(collectPrimarySources([src({ url: "https://www.reuters.com/x" })]))).toBeNull();
  });
});
