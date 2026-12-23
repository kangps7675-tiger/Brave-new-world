import { describe, expect, it } from "vitest";
import {
  buildYieldSpreadSignal,
  parseFredCsv,
  percentToBps,
  spreadStatusText,
} from "@/lib/macro/fredCsv";

/**
 * FRED CSV 읽기 — 키 없이 받는 `fredgraph.csv`의 실제 모양을 기준으로.
 *
 * 2026-12-16에 내려받은 응답은 `observation_date,T10Y2Y` 머리글에 `2026-12-15,0.17` 꼴의
 * 줄이었고, 결측은 빈 칸이 아니라 `.`였다. 옛 응답의 `DATE` 머리글과 404 HTML도 같이 본다.
 */

describe("FRED CSV 파싱", () => {
  it("observation_date 머리글과 소수 값을 그대로 읽는다", () => {
    const parsed = parseFredCsv("observation_date,T10Y2Y\n2026-12-14,0.14\n2026-12-15,0.17\n", "T10Y2Y");
    expect(parsed.observations).toEqual([
      { date: "2026-12-14", value: 0.14 },
      { date: "2026-12-15", value: 0.17 },
    ]);
    expect(parsed.valueColumn).toBe("T10Y2Y");
    expect(parsed.skipped).toBe(0);
  });

  it("옛 DATE 머리글도 받는다", () => {
    const parsed = parseFredCsv("DATE,DGS10\n2026-12-11,4.12\n2026-12-14,4.15\n", "DGS10");
    expect(parsed.observations).toHaveLength(2);
    expect(parsed.valueColumn).toBe("DGS10");
  });

  it("결측 `.`과 빈 칸은 건너뛰고 숫자만 남긴다", () => {
    const csv = [
      "observation_date,T10Y2Y",
      "2026-12-09,0.14",
      "2026-12-10,.",
      "2026-12-11,",
      "2026-12-12,n/a",
      "2026-12-13,0.15",
    ].join("\n");
    const parsed = parseFredCsv(csv, "T10Y2Y");
    expect(parsed.observations).toEqual([
      { date: "2026-12-09", value: 0.14 },
      { date: "2026-12-13", value: 0.15 },
    ]);
    expect(parsed.skipped).toBe(3);
  });

  it("줄이 거꾸로 와도 날짜로 정렬하고, 같은 날짜는 마지막 값을 쓴다", () => {
    const csv = "observation_date,T10Y2Y\n2026-12-15,0.17\n2026-12-12,0.12\n2026-12-15,0.18\n";
    const parsed = parseFredCsv(csv, "T10Y2Y");
    expect(parsed.observations).toEqual([
      { date: "2026-12-12", value: 0.12 },
      { date: "2026-12-15", value: 0.18 },
    ]);
  });

  it("BOM·CRLF·빈 줄이 섞여도 읽는다", () => {
    const csv = "\uFEFFobservation_date,T10Y2Y\r\n2026-12-14,0.14\r\n\r\n2026-12-15,0.17\r\n";
    const parsed = parseFredCsv(csv, "T10Y2Y");
    expect(parsed.observations.map((o) => o.date)).toEqual(["2026-12-14", "2026-12-15"]);
  });

  it("series 열이 없으면 값으로 읽지 않는다", () => {
    expect(() => parseFredCsv("observation_date,T10Y3M\n2026-12-15,0.5\n", "T10Y2Y")).toThrow();
  });

  it("HTML(없는 series의 404 본문)은 CSV가 아니다", () => {
    expect(() => parseFredCsv("<!DOCTYPE html><html><body>Not Found</body></html>", "T10Y2Y")).toThrow();
  });

  it("빈 본문은 실패다", () => {
    expect(() => parseFredCsv("   \n", "T10Y2Y")).toThrow();
  });
});

describe("10Y-2Y 신호 만들기", () => {
  const observations = [
    { date: "2024-09-04", value: -0.03 },
    { date: "2024-09-05", value: -0.02 },
    { date: "2026-12-11", value: 0.14 },
    { date: "2026-12-14", value: 0.14 },
    { date: "2026-12-15", value: 0.17 },
  ];

  it("최신값·직전값·bp·상태를 낸다", () => {
    const signal = buildYieldSpreadSignal(observations, { seriesId: "T10Y2Y" });
    expect(signal.valuePercent).toBe(0.17);
    expect(signal.valueBps).toBe(17);
    expect(signal.date).toBe("2026-12-15");
    expect(signal.previousPercent).toBe(0.14);
    expect(signal.previousDate).toBe("2026-12-14");
    expect(signal.changeBps).toBe(3);
    expect(signal.status).toBe("normal");
    expect(signal.lastInversionDate).toBe("2024-09-05");
  });

  it("0 아래로 내려가면 역전이다", () => {
    const signal = buildYieldSpreadSignal(
      [
        { date: "2026-12-14", value: 0.02 },
        { date: "2026-12-15", value: -0.05 },
      ],
      { seriesId: "T10Y2Y" },
    );
    expect(signal.status).toBe("inverted");
    expect(signal.valueBps).toBe(-5);
    expect(signal.lastInversionDate).toBe("2026-12-15");
  });

  it("역전이 한 번도 없으면 마지막 역전일은 null", () => {
    const signal = buildYieldSpreadSignal(
      [
        { date: "2026-12-14", value: 0.1 },
        { date: "2026-12-15", value: 0.12 },
      ],
      { seriesId: "T10Y2Y" },
    );
    expect(signal.lastInversionDate).toBeNull();
  });

  it("스파크라인 이력은 최근 것만 오래된 순으로 남긴다", () => {
    const many = Array.from({ length: 30 }, (_, index) => ({
      date: `2026-01-${String(index + 1).padStart(2, "0")}`,
      value: 0.01 * index,
    }));
    const signal = buildYieldSpreadSignal(many, { seriesId: "T10Y2Y", historyLength: 5 });
    expect(signal.history).toHaveLength(5);
    expect(signal.history[0]!.date).toBe("2026-01-26");
    expect(signal.history[4]!.date).toBe("2026-01-30");
    // 마지막 역전일은 이력이 아니라 전체를 본다
  });

  it("관측이 없으면 값을 만들지 않는다", () => {
    expect(() => buildYieldSpreadSignal([], { seriesId: "T10Y2Y" })).toThrow();
  });

  it("%p → bp는 정수로 떨어진다", () => {
    expect(percentToBps(0.17)).toBe(17);
    expect(percentToBps(-0.02)).toBe(-2);
    expect(percentToBps(0)).toBe(0);
  });

  it("상태 문구는 역전과 정상을 구분한다", () => {
    expect(spreadStatusText({ status: "inverted" }, "ko")).toBe("역전");
    expect(spreadStatusText({ status: "normal" }, "ko")).toBe("정상");
    expect(spreadStatusText({ status: "normal" }, "en")).toBe("Normal");
  });
});
