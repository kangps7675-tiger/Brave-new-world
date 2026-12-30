import { describe, expect, it } from "vitest";
import {
  assessAisReceiverHealth,
  classifyAisVesselForDark,
  clusterPositions,
  detectAisGoingDark,
  haversineKm,
  type AisSnapshotVessel,
} from "@/lib/aisGoingDark";

function vessel(mmsi: string, lat: number, lng: number, extra: Partial<AisSnapshotVessel> = {}): AisSnapshotVessel {
  return { mmsi, lat, lng, ...extra };
}

/** mmsi 1..n 을 (25.0, 55.0) 근처에 놓는다 — 좌표는 0.01°씩 줄지어 */
function fleet(n: number, opts: { removeFrom?: number; types?: boolean } = {}): AisSnapshotVessel[] {
  const out: AisSnapshotVessel[] = [];
  for (let i = 1; i <= n; i += 1) {
    if (opts.removeFrom != null && i >= opts.removeFrom) continue;
    const type = opts.types ? (i === 1 ? 80 : i === 2 ? 70 : i === 3 ? 35 : i === 4 ? null : 52) : 52;
    out.push(
      vessel(String(i), 25 + (i % 10) * 0.01, 55 + Math.floor(i / 10) * 0.01, {
        shipType: type,
        category: i === 4 ? "military" : "commercial",
      }),
    );
  }
  return out;
}

describe("AIS 선종 분류", () => {
  it("유조선(8x)·화물선(7x)·군함(35/55)·여객(6x)·어선(30)을 나눈다", () => {
    expect(classifyAisVesselForDark({ shipType: 80 })).toBe("tanker");
    expect(classifyAisVesselForDark({ shipType: 89 })).toBe("tanker");
    expect(classifyAisVesselForDark({ shipType: 71 })).toBe("cargo");
    expect(classifyAisVesselForDark({ shipType: 35 })).toBe("military");
    expect(classifyAisVesselForDark({ shipType: 55 })).toBe("military");
    expect(classifyAisVesselForDark({ shipType: 60 })).toBe("passenger");
    expect(classifyAisVesselForDark({ shipType: 30 })).toBe("fishing");
    expect(classifyAisVesselForDark({ shipType: 52 })).toBe("other");
  });

  it("선종이 없으면 D1 분류(military)로, 그것도 없으면 other로 둔다", () => {
    expect(classifyAisVesselForDark({ shipType: null, category: "military" })).toBe("military");
    expect(classifyAisVesselForDark({ shipType: null, category: "commercial" })).toBe("other");
    expect(classifyAisVesselForDark({})).toBe("other");
  });
});

describe("좌표 클러스터", () => {
  it("위도·경도 거리를 km로 잰다", () => {
    const d = haversineKm({ lat: 0, lng: 0 }, { lat: 0, lng: 1 });
    expect(d).toBeGreaterThan(111);
    expect(d).toBeLessThan(111.5);
    expect(haversineKm({ lat: 35, lng: 127 }, { lat: 35, lng: 127 })).toBe(0);
  });

  it("여러 점의 중심과 반경을 돌려준다", () => {
    const cluster = clusterPositions([
      { lat: 25.0, lng: 55.0 },
      { lat: 25.0, lng: 55.0 },
      { lat: 25.2, lng: 55.0 },
    ]);
    expect(cluster).not.toBeNull();
    expect(cluster!.count).toBe(3);
    expect(cluster!.lat).toBeCloseTo(25.0667, 3);
    expect(cluster!.lng).toBeCloseTo(55.0, 3);
    expect(cluster!.radiusKm).toBeGreaterThan(11);
    expect(cluster!.radiusKm).toBeLessThan(16);
  });

  it("날짜변경선을 넘는 점들도 이어 붙인다", () => {
    const cluster = clusterPositions([
      { lat: 0, lng: 179.9 },
      { lat: 0, lng: -179.9 },
    ]);
    expect(cluster!.lng).toBeCloseTo(180, 1);
    expect(cluster!.radiusKm).toBeLessThan(20);
  });

  it("점이 없으면 null", () => {
    expect(clusterPositions([])).toBeNull();
  });
});

describe("detectAisGoingDark — 핵심 구분", () => {
  it("직전과 현재가 같으면 normal, darkRatio 0", () => {
    const prev = fleet(10);
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: prev },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: fleet(10) },
    );
    expect(result.status).toBe("normal");
    expect(result.reason).toBeNull();
    expect(result.dtMinutes).toBe(30);
    expect(result.previousCount).toBe(10);
    expect(result.currentCount).toBe(10);
    expect(result.darkCount).toBe(0);
    expect(result.darkRatio).toBe(0);
    expect(result.cluster).toBeNull();
    expect(result.darkMmsiList).toEqual([]);
  });

  it("방금까지 잡히던 배 6/10이 동시에 사라지면 anomaly — 분류·클러스터·MMSI 목록을 싣는다", () => {
    const prev = fleet(10, { types: true });
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: prev },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: prev.filter((v) => ["7", "8", "9", "10"].includes(v.mmsi)) },
    );
    expect(result.status).toBe("anomaly");
    expect(result.darkCount).toBe(6);
    expect(result.darkRatio).toBe(0.6);
    expect(result.breakdown).toEqual({
      military: 2,
      tanker: 1,
      cargo: 1,
      passenger: 0,
      fishing: 0,
      other: 2,
    });
    // 군함 → 유조선 → 화물선 → 기타 순으로 정렬, 각 분류 안에서는 MMSI 오름차순
    expect(result.darkMmsiList.map((v) => v.mmsi)).toEqual(["3", "4", "1", "2", "5", "6"]);
    expect(result.darkMmsiList[0]!.vesselClass).toBe("military");
    expect(result.cluster).not.toBeNull();
    expect(result.cluster!.count).toBe(6);
    expect(result.cluster!.lat).toBeGreaterThan(24.9);
    expect(result.cluster!.lat).toBeLessThan(25.2);
    expect(result.cluster!.radiusKm).toBeLessThan(10);
    expect(result.movedOutCount).toBe(0);
  });

  it("사라진 비율이 25% 이상이고 5척 이상이면 watch", () => {
    const prev = fleet(20);
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: prev },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: fleet(20, { removeFrom: 15 }) },
    );
    expect(result.status).toBe("watch");
    expect(result.darkCount).toBe(6);
    expect(result.darkRatio).toBe(0.3);
  });

  it("비율이 높아도 사라진 척수가 5척 미만이면 신호로 올리지 않는다", () => {
    const prev = fleet(8);
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: prev },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: fleet(8, { removeFrom: 5 }) },
    );
    // 4/8 = 50%지만 minDarkCount(5) 미만
    expect(result.status).toBe("normal");
    expect(result.darkCount).toBe(4);
  });

  it("\"원래 배가 없던 해역\"(직전 8척 미만)은 coverage_gap — 0척이어도 차단으로 오보하지 않는다", () => {
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: fleet(7) },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: [] },
    );
    expect(result.status).toBe("coverage_gap");
    expect(result.reason).toBe("below_min_vessels");
    expect(result.darkCount).toBe(0);
    expect(result.darkMmsiList).toEqual([]);
  });

  it("직전 스냅숏이 0척이면 coverage_gap(no_previous_vessels)", () => {
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: [] },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: [] },
    );
    expect(result.status).toBe("coverage_gap");
    expect(result.reason).toBe("no_previous_vessels");
  });

  it("수신 상태가 false면 배가 아무리 많이 사라져도 coverage_gap(receiver_down)", () => {
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", receiverHealthy: false, vessels: fleet(10) },
      { capturedAt: "2026-12-26T10:30:00.000Z", receiverHealthy: false, vessels: [] },
    );
    expect(result.status).toBe("coverage_gap");
    expect(result.reason).toBe("receiver_down");
  });

  it("현재가 0척인데 수신 정상을 명시하지 않았으면 coverage_gap — 0은 판정 보류", () => {
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: fleet(10) },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: [] },
    );
    expect(result.status).toBe("coverage_gap");
    expect(result.reason).toBe("current_empty_receiver_unconfirmed");
  });

  it("수신이 정상(true)이라고 명시됐고 현재가 0척이면 anomaly(darkRatio 1)", () => {
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: fleet(10) },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: [] },
      { receiverHealthy: true },
    );
    expect(result.status).toBe("anomaly");
    expect(result.darkRatio).toBe(1);
    expect(result.darkCount).toBe(10);
  });

  it("현재 척수가 직전의 25% 미만으로 무너지면 수신 장애로 본다(coverage_gap)", () => {
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: fleet(20) },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: fleet(20, { removeFrom: 4 }) },
    );
    // 3/20 = 15% < 25%
    expect(result.status).toBe("coverage_gap");
    expect(result.reason).toBe("receiver_collapse");
  });

  it("간격이 없거나 범위 밖이면 insufficient_history", () => {
    const prev = { vessels: fleet(10) };
    const cur = { vessels: fleet(10, { removeFrom: 5 }) };
    expect(detectAisGoingDark(prev, cur).status).toBe("insufficient_history");
    expect(detectAisGoingDark(prev, cur).reason).toBe("missing_interval");
    expect(detectAisGoingDark(prev, cur, { dtMinutes: 1 }).reason).toBe("interval_out_of_range");
    expect(detectAisGoingDark(prev, cur, { dtMinutes: 500 }).reason).toBe("interval_out_of_range");
    expect(detectAisGoingDark(prev, cur, { dtMinutes: 30 }).status).toBe("anomaly");
  });

  it("다른 해역에서 지금도 보이는 배는 이동으로 세고 사라짐에서 뺀다", () => {
    const prev = fleet(10);
    const current = prev.filter((v) => ["6", "7", "8", "9", "10"].includes(v.mmsi)); // 1..5 없음
    const globalVisible = new Set(["1", "2"]); // 1·2는 다른 해역에서 보임
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: prev },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: current },
      { globallyVisibleMmsi: globalVisible },
    );
    expect(result.movedOutCount).toBe(2);
    expect(result.darkCount).toBe(3);
    expect(result.darkMmsiList.map((v) => v.mmsi)).toEqual(["4", "3", "5"]); // 4는 category=military라 앞에 온다
    expect(result.status).toBe("normal");
  });

  it("새로 들어온 배와 잘못된 행을 세고, 중복 MMSI는 첫 행만 쓴다", () => {
    const prev = [
      ...fleet(10),
      vessel("1", 26, 56), // 중복 MMSI
      vessel("", 25, 55), // MMSI 없음
      vessel("bad-lat", 999, 55),
    ];
    const current = [...fleet(10), vessel("new-1", 25.5, 55.5), vessel("new-2", 25.6, 55.6)];
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: prev },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: current },
    );
    expect(result.previousCount).toBe(10);
    expect(result.invalidRows).toBe(2);
    expect(result.newCount).toBe(2);
    expect(result.status).toBe("normal");
  });

  it("목록 상한을 넘으면 truncated로 표시하고 분류 집계는 전체를 센다", () => {
    const prev = fleet(10, { types: true });
    const result = detectAisGoingDark(
      { capturedAt: "2026-12-26T10:00:00.000Z", vessels: prev },
      { capturedAt: "2026-12-26T10:30:00.000Z", vessels: prev.filter((v) => ["6", "7", "8", "9"].includes(v.mmsi)) },
      { maxDarkList: 2 },
    );
    expect(result.darkCount).toBe(6);
    expect(result.darkMmsiList).toHaveLength(2);
    expect(result.darkMmsiListTruncated).toBe(true);
    expect(result.breakdown.military).toBe(2);
    expect(result.breakdown.tanker).toBe(1);
    expect(result.breakdown.cargo).toBe(1);
    expect(result.breakdown.other).toBe(2);
  });
});

describe("assessAisReceiverHealth", () => {
  it("표본이 적으면 건강을 지어내지 않고 null(판단 보류)", () => {
    const health = assessAisReceiverHealth(10, 10);
    expect(health.healthy).toBeNull();
    expect(health.reason).toBe("low_volume");
  });

  it("현재가 직전의 25% 미만이면 수신 장애로 본다", () => {
    const health = assessAisReceiverHealth(3000, 500);
    expect(health.healthy).toBe(false);
    expect(health.reason).toBe("receiver_collapse");
  });

  it("평소 수준을 유지하면 healthy true", () => {
    const health = assessAisReceiverHealth(3000, 2900);
    expect(health).toEqual({ healthy: true, reason: null, previousTotal: 3000, currentTotal: 2900 });
  });
});

describe("28차 점검: 코펜하겐 연휴 저녁 관광선 오경보", () => {
  function tour(n: number, start: number, type: number): AisSnapshotVessel[] {
    return Array.from({ length: n }, (_, k) =>
      vessel(String(start + k), 55.6 + (k % 10) * 0.005, 12.5 + Math.floor(k / 10) * 0.005, { shipType: type }),
    );
  }
  it("사라진 만큼 새 배가 잡히면 표본 교체로 보고 신호로 올리지 않는다", () => {
    const prev = [...tour(30, 1, 37), ...tour(10, 100, 70)];
    const curr = [...tour(10, 100, 70), ...tour(28, 500, 37)];
    const r = detectAisGoingDark({ vessels: prev, receiverHealthy: true }, { vessels: curr, receiverHealthy: true }, { dtMinutes: 30 });
    expect(r.darkCount).toBe(30);
    expect(r.status).toBe("normal");
    expect(r.suppressed).toBe("sample_turnover");
  });
  it("요트·관광선만 사라지면 신호로 올리지 않는다", () => {
    const prev = [...tour(20, 1, 60), ...tour(10, 100, 70)];
    const curr = [...tour(10, 100, 70)];
    const r = detectAisGoingDark({ vessels: prev, receiverHealthy: true }, { vessels: curr, receiverHealthy: true }, { dtMinutes: 30 });
    expect(r.status).toBe("normal");
    expect(r.suppressed).toBe("leisure_only");
  });
  it("유조선·화물선이 함께 사라지면 그대로 올린다", () => {
    const prev = [...tour(10, 1, 80), ...tour(6, 100, 70)];
    const curr = [...tour(6, 100, 70)];
    const r = detectAisGoingDark({ vessels: prev, receiverHealthy: true }, { vessels: curr, receiverHealthy: true }, { dtMinutes: 30 });
    expect(r.status).toBe("anomaly");
    expect(r.suppressed).toBeNull();
  });
});

describe("29차 점검: 사라짐과 새로 잡힘이 비슷한 주시", () => {
  it("화물선 13척이 빠지고 10척이 새로 잡히면 표본 교체", () => {
    const mk = (n: number, start: number) =>
      Array.from({ length: n }, (_, k) => vessel(String(start + k), 55.6 + (k % 10) * 0.005, 12.5 + Math.floor(k / 10) * 0.005, { shipType: 70 }));
    const prev = [...mk(13, 1), ...mk(20, 100)];
    const curr = [...mk(20, 100), ...mk(10, 500)];
    const r = detectAisGoingDark({ vessels: prev, receiverHealthy: true }, { vessels: curr, receiverHealthy: true }, { dtMinutes: 30 });
    expect(r.darkCount).toBe(13);
    expect(r.status).toBe("normal");
    expect(r.suppressed).toBe("sample_turnover");
  });
});

describe("30차 점검: 직전 배가 하나도 안 남고 새 배로 통째 바뀐 칸", () => {
  it("다카르 앞 30척 전부 사라지고 17척 새로 잡히면 표본 교체", () => {
    const mk = (n: number, start: number) =>
      Array.from({ length: n }, (_, k) => vessel(String(start + k), 14.6 + (k % 10) * 0.005, -17.5 + Math.floor(k / 10) * 0.005, { shipType: 70 }));
    const r = detectAisGoingDark(
      { vessels: mk(30, 1), receiverHealthy: true },
      { vessels: mk(17, 500), receiverHealthy: true },
      { dtMinutes: 30 },
    );
    expect(r.darkCount).toBe(30);
    expect(r.status).toBe("normal");
    expect(r.suppressed).toBe("sample_turnover");
  });
});
