import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import {
  classifyCorporateEvent,
  gradeCorporateFlash,
  matchSp500Companies,
  selectCorporateFlash,
} from "@/lib/corporateFlash";

const NOW = Date.UTC(2026, 11, 27, 12, 0);

function news(partial: Partial<NewsStreamItem> & { id: string; title: string }): NewsStreamItem {
  return {
    link: `https://example.com/${partial.id}`,
    source: "Reuters",
    publisher: "Reuters",
    pubDate: new Date(NOW - 60 * 60_000).toISOString(),
    theater: "global",
    trustTier: 1,
    outletVetted: true,
    ...partial,
  };
}

describe("기업 속보 — 회사 매칭", () => {
  it("이름·별칭·티커 표기를 잡고, 흔한 낱말과 겹치는 이름은 꼬리 없이는 잡지 않는다", () => {
    expect(matchSp500Companies("Nvidia shares jump after Microsoft deal")).toEqual(["NVDA", "MSFT"]);
    expect(matchSp500Companies("Google faces EU antitrust fine")).toEqual(["GOOGL"]);
    expect(matchSp500Companies("Chipmaker gains (NASDAQ: AMD) on outlook")).toContain("AMD");
    expect(matchSp500Companies("US tightens student Visa rules")).toEqual([]);
    expect(matchSp500Companies("Investors miss target as Block party ends")).toEqual([]);
    expect(matchSp500Companies("Target Corp cuts forecast")).toEqual(["TGT"]);
    // 「Intel」은 Intelligence 안에서 잡지 않는다
    expect(matchSp500Companies("Intelligence officials warn")).toEqual([]);
    expect(matchSp500Companies("엔비디아, 실적 발표 앞두고 상승")).toEqual(["NVDA"]);
  });

  it("긴 이름이 먼저 — GE Vernova는 GE Aerospace와 헷갈리지 않는다", () => {
    expect(matchSp500Companies("GE Vernova wins grid order")).toEqual(["GEV"]);
  });
});

describe("기업 속보 — 사건 갈래", () => {
  it("시장 전체 사건(3) · 실적·규제·인수(2) · 사업(1)", () => {
    expect(classifyCorporateEvent("US expands export controls on Nvidia chips")?.severity).toBe(3);
    expect(classifyCorporateEvent("Boeing recalls 737 jets")?.kind).toBe("distress");
    expect(classifyCorporateEvent("Apple beats quarterly revenue estimates")?.kind).toBe("earnings");
    expect(classifyCorporateEvent("Microsoft to acquire security firm for $20 billion")?.kind).toBe("deal");
    expect(classifyCorporateEvent("FTC sues Amazon")?.kind).toBe("legal");
    expect(classifyCorporateEvent("Tesla opens new plant")?.severity).toBe(1);
    expect(classifyCorporateEvent("Weather is nice")).toBeNull();
  });
});

describe("기업 속보 — 묶음·판정", () => {
  it("같은 회사·같은 사건 기사를 묶어 사이트 공용 판정을 단다(1등급 두 곳 = 확인)", () => {
    const items = [
      news({ id: "a", title: "Nvidia hit by new US export controls on AI chips to China" }),
      news({ id: "b", title: "US export controls on Nvidia AI chips to China widen", publisher: "Bloomberg", source: "Bloomberg" }),
      news({ id: "c", title: "Costco opens new warehouse", publisher: "Local Blog", source: "Local Blog", trustTier: 2, outletVetted: true }),
    ];
    const out = selectCorporateFlash(items, { now: NOW, lang: "en" });
    const nvda = out.find((e) => e.symbols[0] === "NVDA")!;
    expect(nvda.kind).toBe("policy");
    expect(nvda.severity).toBe(3);
    expect(nvda.verdict).toBe("confirmed");
    expect(nvda.clusterSize).toBe(2);
    const cost = out.find((e) => e.symbols[0] === "COST")!;
    expect(cost.verdict).toBe("solo");
    // 갈래 높은 것이 먼저
    expect(out[0]!.symbols[0]).toBe("NVDA");
  });

  it("투자 권유 제목·회사 없는 기사·48시간 지난 기사는 뺀다", () => {
    const out = selectCorporateFlash(
      [
        news({ id: "x", title: "Is Apple a buy before earnings?" }),
        news({ id: "y", title: "Oil prices rise on supply worries" }),
        news({ id: "z", title: "Microsoft results top estimates", pubDate: new Date(NOW - 72 * 3_600_000).toISOString() }),
      ],
      { now: NOW },
    );
    expect(out).toEqual([]);
  });

  it("한국어 판은 번역 제목을 쓰고 원문 제목을 같이 둔다", () => {
    const out = selectCorporateFlash([news({ id: "k", title: "Apple beats revenue estimates", titleKo: "애플, 매출 예상 웃돌아" })], {
      now: NOW,
      lang: "ko",
    });
    expect(out[0]!.title).toBe("애플, 매출 예상 웃돌아");
    expect(out[0]!.titleOriginal).toBe("Apple beats revenue estimates");
  });
});

describe("기업 속보 — 시장 영향 등급", () => {
  const weight = (map: Record<string, number>) => (s: string) => map[s] ?? null;
  it("A: 대형주의 파급 사건 또는 지수 상위 종목의 주요 사건, B: 대형주·주요 사건, C: 그 밖", () => {
    expect(gradeCorporateFlash({ symbols: ["NVDA"], severity: 3, verdict: "likely" }, weight({ NVDA: 0.07 })).grade).toBe("A");
    expect(gradeCorporateFlash({ symbols: ["AAPL"], severity: 2, verdict: "confirmed" }, weight({ AAPL: 0.06 })).grade).toBe("A");
    expect(gradeCorporateFlash({ symbols: ["XYZ"], severity: 2, verdict: "solo" }, weight({ XYZ: 0.001 })).grade).toBe("B");
    expect(gradeCorporateFlash({ symbols: ["CAT"], severity: 1, verdict: "solo" }, weight({ CAT: 0.008 })).grade).toBe("B");
    expect(gradeCorporateFlash({ symbols: ["XYZ"], severity: 1, verdict: "solo" }, weight({ XYZ: 0.001 })).grade).toBe("C");
    // 자료 없음 판정은 한 단계 내린다
    expect(gradeCorporateFlash({ symbols: ["NVDA"], severity: 3, verdict: "nodata" }, weight({ NVDA: 0.07 })).grade).toBe("B");
    // 시총을 모르면 비중 0으로 본다
    expect(gradeCorporateFlash({ symbols: ["NVDA"], severity: 1, verdict: "solo" }, weight({})).weight).toBeNull();
  });
});

describe("기업 속보 — 별칭", () => {
  it("짧은 이름에 꼬리가 붙은 회사도 흔한 이름으로 잡는다", () => {
    expect(matchSp500Companies("Meta unveils new AI glasses")).toEqual(["META"]);
    expect(matchSp500Companies("Palantir wins Army contract")).toEqual(["PLTR"]);
    expect(matchSp500Companies("Ford recalls 300,000 trucks")).toEqual(["F"]);
    expect(matchSp500Companies("Alphabet to spend more on AI")).toEqual(["GOOGL"]);
    expect(matchSp500Companies("Otis Worldwide raises outlook")).toEqual(["OTIS"]);
  });
});
