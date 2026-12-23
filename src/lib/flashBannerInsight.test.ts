import { describe, expect, it } from "vitest";
import { buildFlashReasonLine } from "@/lib/flashBannerInsight";
import type { BreakingMarketChip } from "@/lib/breakingMarketLink";

function chip(
  symbol: string,
  changePercent: number,
  theme: BreakingMarketChip["theme"] = "middle-east",
): BreakingMarketChip {
  return {
    symbol,
    theme,
    price: 74.2,
    changePercent,
    tone: changePercent > 0 ? "up" : "down",
    sparkline: [70, 72, 74.2],
    sparklineAt: [],
  };
}

describe("Flash 배너 둘째 줄 — 맥락 인사이트", () => {
  it("호르무즈 + 타격 속보 — 해협·원유/방산 연관 + 발행처", () => {
    const result = buildFlashReasonLine({
      title: "호르무즈 해협 통항 중단",
      source: "Reuters",
      category: "strike",
    });
    expect(result.contextual).toBe(true);
    expect(result.line).toBe("호르무즈 · 원유/방산 연관 · Reuters");
    expect(result.signals).toMatchObject({ chokepoint: "호르무즈", themes: ["oil", "defense"] });
  });

  it("예측시장 24시간 변동이 있으면 Polymarket 24h 수치를 붙인다", () => {
    const result = buildFlashReasonLine({
      title: "이란 호르무즈 조건부 통항 발표",
      source: "Reuters",
      category: "strike",
      market: { change: 0.044 },
    });
    expect(result.line).toBe("호르무즈 · 원유/방산 연관 · Polymarket 24h +4.4%p · Reuters");
    expect(result.signals.polymarketChange).toBe(0.044);
  });

  it("마켓 변동이 없으면 첫 자산 칩의 실제 등락을 붙인다", () => {
    const result = buildFlashReasonLine(
      {
        title: "이란 호르무즈 해협 봉쇄",
        source: "Reuters",
        category: "strike",
      },
      { chips: [chip("BZ=F", 3.2), chip("CL=F", 2.8)] },
    );
    expect(result.line).toBe("호르무즈 · 원유/방산 연관 · 브렌트유 선물 +3.2% · Reuters");
    expect(result.signals.asset).toBe("브렌트유 선물 +3.2%");
  });

  it("대만·반도체·군사 낱말이 걸리면 그 갈래를 보여 준다", () => {
    const result = buildFlashReasonLine({
      title: "대만해협 군사훈련 확대",
      source: "Kyodo",
      category: "exercise",
    });
    expect(result.line).toBe("대만해협 · 반도체/방산 연관 · Kyodo");
  });

  it("우크라이나 낱말은 곡물 갈래로 잇는다", () => {
    const result = buildFlashReasonLine({
      title: "우크라이나 흑해 곡물 수출 중단",
      source: "AFP",
      category: "flash",
    });
    expect(result.line).toBe("곡물 연관 · AFP");
  });

  it("제목에 해협 이름이 없어도 좌표가 가까우면 해협을 붙인다", () => {
    const near = buildFlashReasonLine({
      title: "선박 피격 소식",
      source: "Reuters",
      category: "ship",
      lat: 26.5,
      lng: 56.2,
    });
    expect(near.line).toContain("호르무즈");

    const far = buildFlashReasonLine({
      title: "선박 피격 소식",
      source: "Reuters",
      category: "ship",
      lat: 40.7,
      lng: -74,
    });
    expect(far.line).toBe("선박 속보 · Reuters");
    expect(far.contextual).toBe(false);
  });

  it("걸리는 신호가 없으면 기존 분류 · 발행처로 내려간다 — 지어내지 않는다", () => {
    const result = buildFlashReasonLine({
      title: "정부, 새 정책 발표",
      source: "Reuters",
      category: "charge",
    });
    expect(result.contextual).toBe(false);
    expect(result.line).toBe("기소·처분 · Reuters");
    expect(result.signals).toEqual({
      chokepoint: null,
      themes: [],
      asset: null,
      polymarketChange: null,
    });
  });

  it("변동이 0에 가까우면 Polymarket 줄을 만들지 않는다", () => {
    const result = buildFlashReasonLine({
      title: "정부, 새 정책 발표",
      source: "Reuters",
      market: { change: 0.0001 },
    });
    expect(result.contextual).toBe(false);
    expect(result.line).toBe("Reuters");
  });

  it("공시·FMS 배너는 맥락 줄로 덮지 않고 기존 문구를 유지한다", () => {
    const result = buildFlashReasonLine({
      title: "Lockheed Martin arms sale filing",
      source: "SEC EDGAR",
      category: "filing",
    });
    expect(result.contextual).toBe(false);
    expect(result.line).toBe("긴급공시·무기수출 · SEC EDGAR");
  });

  it("분류·발행처가 둘 다 없어도 해협·자산 신호가 있으면 맥락 줄이 선다", () => {
    const result = buildFlashReasonLine({ title: "호르무즈 해협 통항 중단" });
    expect(result.contextual).toBe(true);
    expect(result.line).toBe("호르무즈 · 원유 연관");
  });

  it("영어 화면에는 한국어가 한 글자도 남지 않는다", () => {
    const result = buildFlashReasonLine(
      {
        title: "Iran sets conditional Hormuz transit terms",
        source: "Reuters",
        category: "strike",
        market: { change: 0.044 },
      },
      { lang: "en", chips: [chip("BZ=F", 3.2)] },
    );
    expect(result.line).toBe("Hormuz · Oil/Defense linked · Polymarket 24h +4.4%p · Reuters");
    expect(result.line).not.toMatch(/[가-힣]/);
  });
});
