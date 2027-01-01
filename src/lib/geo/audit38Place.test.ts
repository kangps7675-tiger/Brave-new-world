import { describe, expect, it } from "vitest";
import { resolveWorldPlace } from "@/lib/geo/worldPlaceMatch";

describe("38차 점검: 빗댄 도시 언급은 위치가 아니다", () => {
  it("「Detroit-sized city」는 디트로이트가 아니다", () => {
    const hit = resolveWorldPlace([
      "Russia pounds a Detroit-sized city in southern Ukraine",
      "Authorities in Zaporizhzhia said several people were injured",
    ]);
    expect(hit?.label ?? "").not.toMatch(/Detroit|디트로이트/);
  });
  it("「Helsinki Final Act」는 헬싱키가 아니다", () => {
    const hit = resolveWorldPlace(["Armenia cites the Helsinki Final Act in border dispute with Azerbaijan"]);
    expect(JSON.stringify(hit ?? {})).not.toMatch(/Helsinki|헬싱키/);
  });
});

import { classifyDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";

describe("38차 점검: 역사·회고 기사는 속보가 아니다", () => {
  it("쿠바 미사일 위기 회고 기사는 기록 기사로 뺀다", () => {
    expect(
      classifyDomesticNonSecurityNoise(
        "How the Cuban Missile Crisis nearly ended in nuclear war, 64 years ago Military Times looks back at the 13 days in October 1962.",
      ),
    ).toBe("history");
  });
  it("지금 일을 빗댄 기사는 남긴다", () => {
    expect(
      classifyDomesticNonSecurityNoise(
        "Russia warns of Cuban Missile Crisis-style standoff over new US missiles in Germany Moscow said it would respond to the deployment.",
      ),
    ).not.toBe("history");
  });
});

describe("38차 점검: 회고 거름이 지금 소식을 먹지 않는다", () => {
  it("「냉전 이후 최대」 훈련 기사는 남긴다", () => {
    expect(
      classifyDomesticNonSecurityNoise("NATO launches its largest drill since the Cold War, making history in the Baltic"),
    ).not.toBe("history");
    expect(classifyDomesticNonSecurityNoise("Largest naval deployment since 1945 heads to the Red Sea")).not.toBe("history");
  });
});
