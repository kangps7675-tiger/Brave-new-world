import { describe, expect, it } from "vitest";
import type { FlashAlert } from "./flashAlert";
import { flashAlertSoundKind } from "./flashAlertSound";

function alertOf(over: Partial<FlashAlert>): FlashAlert {
  return {
    id: "x",
    kind: "breaking",
    title: "t",
    source: null,
    category: null,
    market: null,
    macro: null,
    marketSurge: null,
    url: null,
    officialRecord: null,
    lat: null,
    lng: null,
    at: 1,
    ...over,
  };
}

describe("Flash 소리 종류", () => {
  it("폴리마켓 급등·급락은 급변 알림음으로 간다", () => {
    expect(flashAlertSoundKind(alertOf({ kind: "surge" }))).toBe("surge");
    expect(flashAlertSoundKind(alertOf({ kind: "drop" }))).toBe("drop");
  });

  it("실물 시장 급변은 등락 부호로 방향을 정한다", () => {
    const up = alertOf({
      kind: "market_surge",
      marketSurge: { symbol: "CL=F", changePercent: 3.1, price: 80, probability: null, question: null },
    });
    const down = alertOf({
      kind: "market_surge",
      marketSurge: { symbol: "CL=F", changePercent: -2.4, price: 70, probability: null, question: null },
    });
    expect(flashAlertSoundKind(up)).toBe("surge");
    expect(flashAlertSoundKind(down)).toBe("drop");
  });

  it("속보·매크로·전력/BGP·공시·국책 투자는 모두 속보음(breaking)이다", () => {
    expect(flashAlertSoundKind(alertOf({ kind: "breaking" }))).toBe("breaking");
    expect(flashAlertSoundKind(alertOf({ kind: "breaking", category: "filing" }))).toBe("breaking");
    expect(flashAlertSoundKind(alertOf({ kind: "breaking", category: "capex" }))).toBe("breaking");
  });
});
