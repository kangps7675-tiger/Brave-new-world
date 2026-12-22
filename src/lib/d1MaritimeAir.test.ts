import { describe, expect, it } from "vitest";
import {
  ADSB_CIV_D1_TTL_MS,
  ADSB_D1_TTL_MS,
  AIS_D1_TTL_MS,
  aisD1RowBudget,
  computeAdsbFeedFreshness,
  computeAisFeedFreshness,
  selectWorldwideAdsbRows,
} from "./d1MaritimeAir";
import { adsbLolHubsPerTick, adsbRotationCycleMs } from "./adsbWorld";

/**
 * D1에는 25분(2~3틱) 분량이 섞여 있고, 틱마다 담긴 지역이 다르다.
 * 정렬 순서대로 max 만 자르면 마지막 틱이 한 지역(예: 보강 수집 3곳)일 때
 * 다른 대륙이 통째로 사라진다 — 운영에서 지구본에 중동만 뜨던 증상.
 */
function aircraft(
  prefix: string,
  count: number,
  lat: number,
  lng: number,
): Array<{ id: string; lat: number; lng: number }> {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i}`,
    lat: lat + (i % 10) * 0.05,
    lng: lng + (i % 10) * 0.05,
  }));
}

describe("selectWorldwideAdsbRows", () => {
  it("마지막 틱이 한 지역만 담아도 다른 대륙 표본이 남는다", () => {
    const gulfOnlyTick = aircraft("gulf", 300, 26, 56);
    const olderTicks = [
      ...aircraft("us", 80, 39, -80),
      ...aircraft("eu", 80, 50, 8),
      ...aircraft("as", 80, 35, 128),
      ...aircraft("sa", 40, -23, -46),
      ...aircraft("oc", 40, -33, 151),
    ];

    const picked = selectWorldwideAdsbRows([...gulfOnlyTick, ...olderTicks], 300);
    const regions = new Set(picked.map((row) => row.id.split("-")[0]));

    expect(picked.length).toBeLessThanOrEqual(300);
    for (const region of ["gulf", "us", "eu", "as", "sa", "oc"]) {
      expect(regions.has(region)).toBe(true);
    }
  });

  it("한 셀에 몰린 기체가 상한을 다 먹지 않는다", () => {
    const dense = aircraft("dense", 500, 26, 56);
    const picked = selectWorldwideAdsbRows(dense, 100);
    expect(picked.length).toBeLessThanOrEqual(100);
    // 한 셀(8도) 상한 24 — 같은 셀에서 그보다 많이 담지 않는다
    expect(picked.length).toBeLessThanOrEqual(24);
  });

  it("빈 입력은 빈 결과", () => {
    expect(selectWorldwideAdsbRows([], 100)).toEqual([]);
  });
});

/**
 * 운영 증상: OpenSky 가 타임아웃하면 D1 에는 adsb.lol 허브 몫만 남는다.
 * 무료 회전은 15거점을 3곳씩 5틱(50분)에 한 바퀴 도는데, 신선도가 25분이면
 * 마지막 두 틱의 허브(동아시아·호주·남미)가 만료돼 지구본에 중동만 떴다.
 */
describe("민항 D1 신선도와 허브 회전", () => {
  it("무료 회전 한 바퀴(50분)이 신선도 안에서 끝난다", () => {
    const perTick = adsbLolHubsPerTick({ hasKey: false });
    const cycleMs = adsbRotationCycleMs(perTick);
    expect(cycleMs).toBe(50 * 60_000);
    // 한 틱이 429·403 으로 비어도 남은 허브가 살아 있도록 여유를 둔다
    expect(ADSB_CIV_D1_TTL_MS).toBeGreaterThanOrEqual(cycleMs + 5 * 60_000);
  });

  it("그래도 한 시간을 넘기지 않는다 — 위치가 너무 낡으면 안 된다", () => {
    expect(ADSB_CIV_D1_TTL_MS).toBeLessThanOrEqual(60 * 60_000);
  });

  it("군용 신선도는 25분 그대로 — /v2/mil 은 매 틱 들어온다", () => {
    expect(ADSB_D1_TTL_MS).toBe(25 * 60_000);
    expect(ADSB_CIV_D1_TTL_MS).toBeGreaterThan(ADSB_D1_TTL_MS);
  });
});

/**
 * 감사 지적: D1 스테일 폴백(AIS 48h·ADS-B 6h)을 receivedAt=요청 시각으로 내려
 * 48시간 전 위치를 "지금 받은 실시간"으로 오해하게 했다.
 */
describe("D1 기준 시각과 스테일 표기", () => {
  const now = Date.parse("2026-12-20T06:00:00Z");

  it("receivedAt은 요청 시각이 아니라 행의 실제 ingestedAt, asOf는 위치 시각이다", () => {
    const meta = computeAisFeedFreshness(
      [
        { ingestedAt: "2026-12-18T06:00:00Z", timestamp: "2026-12-18T02:00:00Z" },
        { ingestedAt: "2026-12-18T09:00:00Z", timestamp: "2026-12-18T08:55:00Z" },
      ],
      now,
    );
    expect(meta.receivedAt).toBe("2026-12-18T09:00:00Z");
    expect(meta.asOf).toBe("2026-12-18T08:55:00Z");
    expect(meta.receivedAt).not.toBe(new Date(now).toISOString());
    expect(meta.stale).toBe(true);
  });

  it("신선 창 안의 AIS는 stale=false", () => {
    const meta = computeAisFeedFreshness(
      [{ ingestedAt: "2026-12-20T05:50:00Z", timestamp: "2026-12-20T05:45:00Z" }],
      now,
    );
    expect(meta.stale).toBe(false);
    expect(now - Date.parse(meta.asOf!)).toBeLessThanOrEqual(AIS_D1_TTL_MS);
  });

  it("ADS-B는 군용 25분·민항 55분 창을 각각 쓴다", () => {
    const row = [{ ingestedAt: "2026-12-20T05:20:00Z", timestamp: "2026-12-20T05:20:00Z" }];
    expect(computeAdsbFeedFreshness(row, "mil", now).stale).toBe(true);
    expect(computeAdsbFeedFreshness(row, "civ", now).stale).toBe(false);
  });

  it("위치 시각이 없으면 ingestedAt을 asOf로 대신하고, 시각이 아예 없으면 stale", () => {
    const meta = computeAisFeedFreshness(
      [{ ingestedAt: "2026-12-20T05:55:00Z", timestamp: null }],
      now,
    );
    expect(meta.asOf).toBe("2026-12-20T05:55:00Z");
    expect(meta.stale).toBe(false);
    expect(computeAisFeedFreshness([], now).stale).toBe(true);
  });
});

/**
 * 2026-12-23 실서버 재현: 전지구 `/api/ais?max=3000`만 19시간 전 싱가포르 23척(stale)을
 * 돌려주고 max=2999 이하는 888척 신선 데이터를 돌려줬다. max=3000에서만 메인 조회가
 * 9000행(3*max 상한), 길목 박스 조회가 600행(0.2*max) 경계에 정확히 닿았다.
 */
describe("AIS D1 조회 예산 — max=3000 경계", () => {
  it("max=3000은 안전 상한으로 클램프돼 9000행·600행 경계에 닿지 않는다", () => {
    const budget = aisD1RowBudget(3000);
    expect(budget.max).toBe(2500);
    expect(budget.rowLimit).toBe(7500);
    expect(budget.perBox).toBe(500);
    expect(budget.rowLimit).not.toBe(9000);
    expect(budget.perBox).not.toBe(600);
  });

  it("max=2999 이하도 같은 상한을 넘지 않는다", () => {
    const near = aisD1RowBudget(2999);
    expect(near.max).toBe(2500);
    expect(near.rowLimit).toBeLessThan(9000);
    expect(near.perBox).toBeLessThan(600);
    expect(aisD1RowBudget(1000)).toEqual({ max: 1000, rowLimit: 3000, perBox: 200 });
  });

  it("작은 max는 기존 하한(메인 2000행·박스 60행)을 지킨다", () => {
    expect(aisD1RowBudget(1)).toEqual({ max: 1, rowLimit: 2000, perBox: 60 });
  });
});
