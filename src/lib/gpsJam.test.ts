import { describe, expect, it } from "vitest";
import {
  MIN_AIRCRAFT,
  parseGpsJamCsv,
  parseGpsJamCsvRows,
  gpsJamLevel,
} from "@/lib/gpsJam";

describe("parseGpsJamCsv", () => {
  const csv = [
    "hex,count_good_aircraft,count_bad_aircraft",
    "8428347ffffffff,100,20", // 16.7% high
    "8428341ffffffff,50,2", // 3.8% medium
    "8428307ffffffff,200,1", // 0.5% low → excluded
    "8428301ffffffff,2,2", // total 4 < MIN → excluded
  ].join("\n");

  it("keeps high/medium with enough aircraft and drops low/small samples", () => {
    const cells = parseGpsJamCsv(csv);
    expect(cells.map((c) => c.hex)).toEqual([
      "8428347ffffffff",
      "8428341ffffffff",
    ]);
    expect(cells[0]!.level).toBe("high");
    expect(cells[1]!.level).toBe("medium");
    expect(cells.every((c) => c.total >= MIN_AIRCRAFT)).toBe(true);
  });

  it("gpsJamLevel thresholds match GPSJam legend", () => {
    expect(gpsJamLevel(0.01)).toBe("low");
    expect(gpsJamLevel(0.02)).toBe("medium");
    expect(gpsJamLevel(0.1)).toBe("medium");
    expect(gpsJamLevel(0.1001)).toBe("high");
  });
});

describe("parseGpsJamCsvRows", () => {
  const csv = [
    "hex,count_good_aircraft,count_bad_aircraft",
    "8428347ffffffff,100,20",
    "8428307ffffffff,200,1", // low 도 기준선 합산을 위해 남긴다
    "8428301ffffffff,2,2", // total 4 < MIN → 제외
    "broken,line",
  ].join("\n");

  it("keeps every row with enough sample, including low ones", () => {
    const rows = parseGpsJamCsvRows(csv);
    expect(rows.map((r) => r.hex)).toEqual(["8428347ffffffff", "8428307ffffffff"]);
    expect(rows[0]).toEqual({ hex: "8428347ffffffff", good: 100, bad: 20, total: 120 });
    expect(rows[1]).toEqual({ hex: "8428307ffffffff", good: 200, bad: 1, total: 201 });
  });

  it("parseGpsJamCsv 와 같은 표본 기준을 쓴다", () => {
    const rows = parseGpsJamCsvRows(csv, { minAircraft: 1 });
    expect(rows.map((r) => r.hex)).toContain("8428301ffffffff");
    expect(parseGpsJamCsvRows(csv).every((r) => r.total >= MIN_AIRCRAFT)).toBe(true);
  });
});
