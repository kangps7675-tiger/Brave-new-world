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

describe("Flash 소리 갈래", () => {
  it("폴리마켓 급등은 급등음, 급락은 폭락음", () => {
    expect(flashAlertSoundKind(alertOf({ kind: "surge" }))).toBe("surge");
    expect(flashAlertSoundKind(alertOf({ kind: "drop" }))).toBe("crash");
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
    expect(flashAlertSoundKind(down)).toBe("crash");
  });

  it("지정학 속보와 BGP 경보는 모스음(geo)이다", () => {
    expect(flashAlertSoundKind(alertOf({ title: "Russian missile strike hits Kyiv, 5 killed" }))).toBe("geo");
    expect(flashAlertSoundKind(alertOf({ title: "BGP 경로 급감 · 이란", category: "flash", source: "RIPEstat" }))).toBe("geo");
  });

  it("거시 일정(발표 당일·전날)은 딩동(schedule)이다", () => {
    const imminent = { trigger: "imminent" } as unknown as FlashAlert["macro"];
    expect(flashAlertSoundKind(alertOf({ title: "오늘 FOMC 발표", macro: imminent }))).toBe("schedule");
  });

  it("거시 결과·거시 큰 속보·국책 투자·1차 공시는 입금음(macro)이다", () => {
    const macro = { trigger: "result" } as unknown as FlashAlert["macro"];
    expect(flashAlertSoundKind(alertOf({ title: "FOMC 결과", macro }))).toBe("macro");
    expect(flashAlertSoundKind(alertOf({ title: "Fed cuts rates by 50 basis points" }))).toBe("macro");
    expect(flashAlertSoundKind(alertOf({ category: "capex" }))).toBe("macro");
    expect(flashAlertSoundKind(alertOf({ category: "filing" }))).toBe("macro");
  });

  it("증시 거래 정지·뱅크런처럼 떨어지는 거시 속보는 폭락음이다", () => {
    expect(flashAlertSoundKind(alertOf({ title: "코스피 서킷브레이커 발동, 거래 정지" }))).toBe("crash");
    expect(flashAlertSoundKind(alertOf({ title: "Bank run hits regional lender" }))).toBe("crash");
  });

  it("거시 속보가 아닌 «crash»는 폭락음이 아니다 — 비행기 추락은 지정학이다", () => {
    expect(flashAlertSoundKind(alertOf({ title: "Military helicopter crash kills 4 near border" }))).toBe("geo");
  });
});
