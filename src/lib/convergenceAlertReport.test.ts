import { describe, expect, it } from "vitest";
import { PRECONFLICT_FLASHPOINTS } from "@/lib/preConflictConvergence";
import { CONVERGENCE_ALERT_BUCKET_MS } from "@/lib/convergenceScoring";
import {
  CONVERGENCE_ALERT_FUTURE_TOLERANCE_MS,
  CONVERGENCE_ALERT_REPORT_MAX,
  CONVERGENCE_ALERT_STALE_MS,
  flashpointBoxes,
  flashpointKeywords,
  isKnownFlashpointId,
  parseConvergenceAlertReport,
  parseConvergenceAlertReports,
} from "./convergenceAlertReport";

/**
 * 수렴 경보 발화 보고 검증 — 클라이언트가 보낸 좌표를 믿지 않고 화약고 정의로 다시 채운다.
 */

const NOW = Date.parse("2026-12-26T12:00:00Z");
const FP_ID = PRECONFLICT_FLASHPOINTS[0]!.id;
const FP = PRECONFLICT_FLASHPOINTS[0]!;

function report(over: Record<string, unknown> = {}) {
  return {
    flashpointId: FP_ID,
    triggeredAt: NOW - 60_000,
    axisCount: 3,
    axes: ["항공·해상", "예측시장", "공식발표"],
    ...over,
  };
}

describe("수렴 경보 보고 검증", () => {
  it("알려진 화약고 보고는 중심·범위를 서버 정의로 채우고 6시간 버킷 id 를 만든다", () => {
    const triggeredAt = NOW - 60_000;
    const result = parseConvergenceAlertReports({ alerts: [report({ triggeredAt })] }, NOW);
    expect(result.rejected).toEqual([]);
    expect(result.records).toHaveLength(1);
    const rec = result.records[0]!;
    expect(rec.id).toBe(`${FP_ID}:${Math.floor(triggeredAt / CONVERGENCE_ALERT_BUCKET_MS)}`);
    expect(rec.centerLat).toBe(FP.lat);
    expect(rec.centerLng).toBe(FP.lng);
    expect(rec.bounds).toEqual(FP.boxes[0]);
    expect(rec.axes).toEqual(["항공·해상", "예측시장", "공식발표"]);
    expect(rec.tier).toBe("elevated");
  });

  it("클라이언트가 보낸 center·bounds 는 무시한다", () => {
    const result = parseConvergenceAlertReports(
      report({ center: { lat: 0, lng: 0 }, bounds: { minLat: 0, maxLat: 1, minLng: 0, maxLng: 1 } }),
      NOW,
    );
    expect(result.records[0]!.centerLat).toBe(FP.lat);
    expect(result.records[0]!.bounds).toEqual(FP.boxes[0]);
  });

  it("축 4개 이상이면 tier critical, 명시한 유효 tier 는 그대로", () => {
    expect(parseConvergenceAlertReports(report({ axisCount: 4 }), NOW).records[0]!.tier).toBe("critical");
    expect(parseConvergenceAlertReports(report({ axisCount: 5, tier: "elevated" }), NOW).records[0]!.tier).toBe(
      "elevated",
    );
  });

  it("축 라벨은 태그·제어문자를 걷어 내고 40자로 자른다", () => {
    const result = parseConvergenceAlertReports(
      report({ axes: ["<b>항공</b>", "  공식\t발표  ", "가".repeat(80), 42, null] }),
      NOW,
    );
    const axes = result.records[0]!.axes;
    expect(axes[0]).toBe("항공");
    expect(axes[1]).toBe("공식 발표");
    expect(axes[2]!.length).toBe(40);
    expect(axes).toHaveLength(3);
  });

  it("알 수 없는 화약고·축 3개 미만·축 12개 초과를 거부한다", () => {
    expect(parseConvergenceAlertReport(report({ flashpointId: "fp-nowhere" }), 0, NOW)).toEqual({
      reason: "unknown_flashpoint",
    });
    expect(parseConvergenceAlertReport(report({ axisCount: 2 }), 0, NOW)).toEqual({
      reason: "axis_count_below_threshold",
    });
    expect(parseConvergenceAlertReport(report({ axisCount: 13 }), 0, NOW)).toEqual({
      reason: "axis_count_too_high",
    });
    expect(isKnownFlashpointId(FP_ID)).toBe(true);
    expect(isKnownFlashpointId("fp-nowhere")).toBe(false);
  });

  it("axisCount 가 없으면 축 라벨 개수로 센다", () => {
    const result = parseConvergenceAlertReport(report({ axisCount: undefined }), 0, NOW);
    expect("record" in result && result.record.axisCount).toBe(3);
  });

  it("미래 5분 초과·과거 24시간 초과 보고는 버린다", () => {
    expect(parseConvergenceAlertReport(report({ triggeredAt: NOW + CONVERGENCE_ALERT_FUTURE_TOLERANCE_MS + 1 }), 0, NOW)).toEqual({
      reason: "triggered_in_future",
    });
    expect(parseConvergenceAlertReport(report({ triggeredAt: NOW + CONVERGENCE_ALERT_FUTURE_TOLERANCE_MS - 1 }), 0, NOW)).toMatchObject({
      record: { triggeredAt: expect.any(Number) },
    });
    expect(parseConvergenceAlertReport(report({ triggeredAt: NOW - CONVERGENCE_ALERT_STALE_MS - 1 }), 0, NOW)).toEqual({
      reason: "triggered_too_old",
    });
    expect(parseConvergenceAlertReport(report({ triggeredAt: "언젠가" }), 0, NOW)).toEqual({
      reason: "invalid_triggered_at",
    });
  });

  it("같은 6시간 버킷의 중복은 요청 안에서 한 번만 남긴다", () => {
    const base = NOW - 3_600_000;
    const result = parseConvergenceAlertReports(
      { alerts: [report({ triggeredAt: base }), report({ triggeredAt: base + 60_000 })] },
      NOW,
    );
    expect(result.records).toHaveLength(1);
    expect(result.rejected[0]).toEqual({ index: 1, reason: "duplicate_in_request" });
  });

  it("단일 객체 본문도 받고, 배열 상한 20건을 넘기면 거부한다", () => {
    const single = parseConvergenceAlertReports(report(), NOW);
    expect(single.records).toHaveLength(1);

    const many = Array.from({ length: CONVERGENCE_ALERT_REPORT_MAX + 1 }, (_, i) =>
      report({ flashpointId: PRECONFLICT_FLASHPOINTS[i % PRECONFLICT_FLASHPOINTS.length]!.id, triggeredAt: NOW - i * 1000 }),
    );
    const result = parseConvergenceAlertReports({ alerts: many }, NOW);
    expect(result.records.length).toBeLessThanOrEqual(CONVERGENCE_ALERT_REPORT_MAX);
    expect(result.rejected.some((r) => r.reason === "too_many")).toBe(true);
  });

  it("본문이 객체·배열이 아니면 invalid_body", () => {
    expect(parseConvergenceAlertReports("hello", NOW)).toEqual({
      records: [],
      rejected: [{ index: 0, reason: "invalid_body" }],
    });
    expect(parseConvergenceAlertReports(null, NOW).rejected[0]!.reason).toBe("invalid_body");
  });
});

describe("화약고 권역·키워드 조회 (채점이 기록의 첫 상자 대신 정의를 다시 읽는다)", () => {
  it("모든 화약고가 상자를 하나 이상, 키워드를 하나 이상 가진다", () => {
    for (const fp of PRECONFLICT_FLASHPOINTS) {
      expect(flashpointBoxes(fp.id).length).toBeGreaterThan(0);
      expect(flashpointKeywords(fp.id).length).toBeGreaterThan(0);
    }
  });

  it("상자가 여럿인 화약고는 전부 돌려주고, 모르는 id는 빈 목록이다", () => {
    expect(flashpointBoxes("fp-sahel").length).toBe(2);
    expect(flashpointBoxes("fp-greenland-giuk").length).toBe(2);
    expect(flashpointBoxes("fp-nope")).toEqual([]);
    expect(flashpointKeywords("fp-nope")).toEqual([]);
  });

  it("돌려준 상자를 고쳐도 화약고 정의가 바뀌지 않는다", () => {
    const boxes = flashpointBoxes("fp-taiwan-strait");
    boxes[0]!.minLat = -90;
    expect(flashpointBoxes("fp-taiwan-strait")[0]!.minLat).toBe(21.5);
  });
});
