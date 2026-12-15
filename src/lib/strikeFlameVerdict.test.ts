import { describe, expect, it } from "vitest";
import type { NewsStreamItem } from "@/lib/news/types";
import type { StrikeFlame } from "./strikeFlames";
import { FLAME_OPACITY_BY_VERDICT, strikeFlameVerdict } from "./strikeFlameVerdict";

const AT = "2026-12-15T10:00:00Z";

function flame(over: Partial<StrikeFlame> = {}): StrikeFlame {
  return {
    id: "l1",
    lat: 26.25,
    lng: 50.6,
    title: "Iranian drone strike hits refinery in Bahrain, fire reported",
    body: "",
    kind: "drone",
    region: "gulf",
    publishedAt: AT,
    origin: "liveuamap",
    source: "Liveuamap",
    ...over,
  };
}

function news(over: Partial<NewsStreamItem>): NewsStreamItem {
  return {
    id: "n1",
    title: "Iranian drone strike hits refinery in Bahrain, fire reported",
    link: "https://example.com/n1",
    pubDate: "2026-12-15T10:30:00Z",
    source: "Reuters",
    publisher: "Reuters",
    trustTier: 1,
    ...over,
  } as NewsStreamItem;
}

describe("strikeFlameVerdict", () => {
  it("같은 사건 기사가 없으면 자료 없음", () => {
    expect(strikeFlameVerdict(flame(), [])).toBe("nodata");
  });

  it("1등급 매체 하나면 유력", () => {
    expect(strikeFlameVerdict(flame(), [news({})])).toBe("likely");
  });

  it("독립 매체 둘 이상에 1등급이 있으면 확인", () => {
    const pool = [
      news({}),
      news({
        id: "n2",
        link: "https://example.com/n2",
        source: "BBC",
        publisher: "BBC News",
        trustTier: 1,
        title: "Iran drone strike on Bahrain refinery sparks fire",
      }),
    ];
    expect(strikeFlameVerdict(flame(), pool)).toBe("confirmed");
  });

  it("불꽃 자신의 원문 주소는 근거로 세지 않는다", () => {
    expect(strikeFlameVerdict(flame({ url: "https://example.com/n1" }), [news({})])).toBe("nodata");
  });

  it("날짜를 읽을 수 없으면 자료 없음", () => {
    expect(strikeFlameVerdict(flame({ publishedAt: "bad" }), [news({})])).toBe("nodata");
  });

  it("후보 기사가 600개 불꽃 × 800건이어도 1초 안에 끝난다", () => {
    const pool = Array.from({ length: 800 }, (_, i) =>
      news({ id: `p${i}`, link: `https://example.com/p${i}`, title: `Talks on trade number ${i} continue in Geneva` }),
    );
    const flames = Array.from({ length: 600 }, (_, i) => flame({ id: `f${i}` }));
    const t0 = performance.now();
    for (const f of flames) strikeFlameVerdict(f, pool);
    expect(performance.now() - t0).toBeLessThan(1000);
  });

  it("투명도는 확인 단계가 옅을수록 낮다", () => {
    const o = FLAME_OPACITY_BY_VERDICT;
    expect(o.confirmed).toBeGreaterThan(o.likely);
    expect(o.likely).toBeGreaterThan(o.solo);
    expect(o.solo).toBeGreaterThan(o.nodata);
    expect(o.nodata).toBeGreaterThan(0);
  });
});
