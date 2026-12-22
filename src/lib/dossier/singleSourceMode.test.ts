import { describe, expect, it } from "vitest";
import { assessSingleSourceMode, outletKey, SINGLE_SOURCE_BADGE } from "./singleSourceMode";

describe("assessSingleSourceMode — 단독 1건 속보는 슬림 단신 뷰로 축소", () => {
  it("이 사건 매체 하나뿐이고 공식 문서가 없으면 단독 1건이다", () => {
    const out = assessSingleSourceMode({
      ownOutlet: "Iran International",
      articles: [{ source: "Iran International", url: "https://www.iranintl.com/en/1" }],
      officialDocs: [],
      polledDocs: [],
    });
    expect(out.isSingleSourceFlash).toBe(true);
    expect(out.pressCount).toBe(1);
    expect(out.officialCount).toBe(0);
    expect(out.totalCount).toBe(1);
  });

  it("같은 매체가 두 번 보도해도 한 곳으로 센다", () => {
    const out = assessSingleSourceMode({
      ownOutlet: "Iran International",
      articles: [
        { source: "Iran International", url: "https://www.iranintl.com/en/1" },
        { source: "iran international", url: "https://www.iranintl.com/en/2" },
      ],
    });
    expect(out.pressCount).toBe(1);
    expect(out.isSingleSourceFlash).toBe(true);
  });

  it("보도 매체가 2곳이면 풀 카니우 보고서로 승격한다", () => {
    const out = assessSingleSourceMode({
      ownOutlet: "Iran International",
      articles: [
        { source: "Iran International", url: "https://www.iranintl.com/en/1" },
        { source: "Reuters", url: "https://www.reuters.com/world/1" },
      ],
    });
    expect(out.isSingleSourceFlash).toBe(false);
    expect(out.pressCount).toBe(2);
    expect(out.totalCount).toBe(2);
  });

  it("공식 문서가 1건 붙으면 단독 1건이 아니게 된다", () => {
    const out = assessSingleSourceMode({
      ownOutlet: "Iran International",
      articles: [{ source: "Iran International", url: "https://www.iranintl.com/en/1" }],
      officialDocs: [{ id: "d1", sourceUrl: "https://www.state.gov/statement" }],
    });
    expect(out.isSingleSourceFlash).toBe(false);
    expect(out.officialCount).toBe(1);
    expect(out.totalCount).toBe(2);
  });

  it("자동 수집 공식 문서(polledMatches)도 공식 원문으로 센다", () => {
    const out = assessSingleSourceMode({
      ownOutlet: "Iran International",
      articles: [],
      polledDocs: [{ doc: { id: "p1", url: "https://www.un.org/press/1" } }],
    });
    expect(out.isSingleSourceFlash).toBe(false);
    expect(out.officialCount).toBe(1);
    expect(out.totalCount).toBe(2);
  });

  it("같은 공식 문서가 verdict.docs와 polledMatches에 겹쳐도 1건이다", () => {
    const out = assessSingleSourceMode({
      ownOutlet: "Iran International",
      officialDocs: [{ id: "d1", sourceUrl: "https://www.un.org/press/1" }],
      polledDocs: [{ doc: { id: "p1", url: "https://www.un.org/press/1/" } }],
    });
    expect(out.officialCount).toBe(1);
    expect(out.totalCount).toBe(2); // own 1 + official 1
  });

  it("매체 없이 아무 근거도 못 붙이면 축소 대상이다", () => {
    const out = assessSingleSourceMode({ ownOutlet: "", articles: [], officialDocs: [] });
    expect(out.totalCount).toBe(0);
    expect(out.isSingleSourceFlash).toBe(true);
  });

  it("배지 문구는 한/영 모두 약속한 한 줄 그대로다", () => {
    expect(SINGLE_SOURCE_BADGE.ko).toBe("단독 보도(1건) — 추가 교차 근거·공식 발표 대기 중");
    expect(SINGLE_SOURCE_BADGE.en).toBe("Single report (1) — awaiting corroboration or official notice");
    expect(assessSingleSourceMode({}).badge).toEqual(SINGLE_SOURCE_BADGE);
  });
});

describe("outletKey — 같은 매체 이름을 한 키로 묶는다", () => {
  it("관사·일반어·대소문자 차이를 걷어낸다", () => {
    expect(outletKey("The Guardian")).toBe(outletKey("guardian"));
    expect(outletKey("Iran International")).toBe(outletKey("  iran   international "));
  });

  it("주소로 들어온 매체 이름은 호스트만 남긴다", () => {
    expect(outletKey("https://www.houseofsaud.com/feed")).toBe("houseofsaud.com");
  });
});
