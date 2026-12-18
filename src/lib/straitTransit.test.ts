import { describe, expect, it } from "vitest";
import {
  PORTWATCH_CHOKEPOINT_DAILY_QUERY_URL,
  STRAIT_TARGETS,
  STRAIT_TRANSIT_SOURCE,
  STRAIT_TRANSIT_SOURCE_URL,
  buildPortWatchChokepointUrl,
  buildStraitTransitSnapshot,
  classifyStraitTransitStatus,
  mostSevereStrait,
  parsePortWatchChokepointRows,
  pctChange,
  shiftIsoDate,
  sortStraitsBySeverity,
  worstStraitTransitStatus,
  type StraitDailyRow,
} from "./straitTransit";

const LATEST = "2026-12-13";

type DaySpec = { total: number; tanker?: number | null; cargo?: number | null };

/**
 * LATEST 를 0일차로 두고 `days` 일치 행을 만든다.
 * `spec(offset)` 의 offset 은 0 = 최신 관측일, 1 = 하루 전 …
 */
function makeSeries(
  portid: string,
  days: number,
  spec: (offset: number) => DaySpec | null,
): StraitDailyRow[] {
  const rows: StraitDailyRow[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const day = spec(offset);
    if (!day) continue;
    const tanker = day.tanker === undefined ? null : day.tanker;
    const cargo = day.cargo === undefined ? null : day.cargo;
    rows.push({
      portid,
      date: shiftIsoDate(LATEST, -offset),
      total: day.total,
      tanker,
      cargo,
    });
  }
  return rows;
}

/** 최근 7일(0..6)은 recent, 그 밖의 날은 base 로 채운 평탄한 시리즈 */
function flatSeries(
  portid: string,
  opts: {
    recent: number;
    base: number;
    days?: number;
    recentTanker?: number;
    baseTanker?: number;
    yearAgo?: number | null;
  },
): StraitDailyRow[] {
  const days = opts.days ?? 371;
  const recentTanker = opts.recentTanker;
  const baseTanker = opts.baseTanker;
  // undefined = 기준선(base)과 같은 값으로 채운다, null = 1년 전 창을 비운다
  const yearAgo = opts.yearAgo === undefined ? opts.base : opts.yearAgo;
  return makeSeries(portid, days, (offset) => {
    if (offset >= 364 && offset <= 370) {
      if (yearAgo == null) return null;
      return { total: yearAgo };
    }
    if (offset <= 6) {
      const tanker = recentTanker ?? null;
      return {
        total: opts.recent,
        tanker,
        cargo: tanker == null ? null : Math.max(0, opts.recent - tanker),
      };
    }
    const tanker = baseTanker ?? null;
    return {
      total: opts.base,
      tanker,
      cargo: tanker == null ? null : Math.max(0, opts.base - tanker),
    };
  });
}

describe("pctChange · classifyStraitTransitStatus", () => {
  it("변화율은 기준선 0 이하·자료 없음이면 null 이다", () => {
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(0, 80)).toBe(-100);
    expect(pctChange(120, 100)).toBe(20);
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(null, 100)).toBeNull();
    expect(pctChange(10, null)).toBeNull();
  });

  it("임계값 경계: -20% 부터 drop, -40% 부터 severe_drop", () => {
    expect(classifyStraitTransitStatus(-19.9)).toBe("normal");
    expect(classifyStraitTransitStatus(-20)).toBe("drop");
    expect(classifyStraitTransitStatus(-39.9)).toBe("drop");
    expect(classifyStraitTransitStatus(-40)).toBe("severe_drop");
    expect(classifyStraitTransitStatus(-93.1)).toBe("severe_drop");
    expect(classifyStraitTransitStatus(12.2)).toBe("normal");
    expect(classifyStraitTransitStatus(0)).toBe("normal");
    expect(classifyStraitTransitStatus(null)).toBe("unknown");
  });

  it("해협 상태는 total·tanker·cargo 가운데 가장 심한 쪽이다", () => {
    expect(worstStraitTransitStatus(["normal", "drop", "normal"])).toBe("drop");
    expect(worstStraitTransitStatus(["drop", "severe_drop", "unknown"])).toBe("severe_drop");
    expect(worstStraitTransitStatus(["unknown", "normal", "unknown"])).toBe("normal");
    expect(worstStraitTransitStatus(["unknown", "unknown", "unknown"])).toBe("unknown");
  });
});

describe("buildPortWatchChokepointUrl", () => {
  it("키 없이 4개 해협·420일 창을 ArcGIS FeatureServer 에 묻는다", () => {
    const url = new URL(buildPortWatchChokepointUrl(Date.parse("2026-12-18T09:00:00Z")));
    expect(url.origin + url.pathname).toBe(PORTWATCH_CHOKEPOINT_DAILY_QUERY_URL);
    const where = url.searchParams.get("where") ?? "";
    for (const target of STRAIT_TARGETS) {
      expect(where).toContain(`'${target.portid}'`);
    }
    expect(where).toContain("date >= '2025-10-24'");
    expect(url.searchParams.get("outFields")).toBe("portid,date,n_total,n_tanker,n_cargo");
    expect(url.searchParams.get("orderByFields")).toBe("date ASC");
    expect(url.searchParams.get("returnGeometry")).toBe("false");
    expect(url.searchParams.get("f")).toBe("json");
    expect(url.toString()).not.toMatch(/token=|key=|apikey=/i);
  });
});

describe("parsePortWatchChokepointRows", () => {
  it("ArcGIS feature 배열을 일일 통과량 행으로 정규화하고 못 읽는 행은 버린다", () => {
    const epoch = Date.parse("2026-12-12T00:00:00Z");
    const rows = parsePortWatchChokepointRows({
      features: [
        {
          attributes: {
            portid: "chokepoint6",
            date: "2026-12-13",
            n_total: 1,
            n_tanker: 0,
            n_cargo: 1,
          },
        },
        {
          attributes: {
            portid: "chokepoint4",
            date: epoch,
            n_total: 24,
            n_tanker: 6,
            n_cargo: null,
          },
        },
        // n_total 이 없으면 버린다
        { attributes: { portid: "chokepoint6", date: "2026-12-12", n_tanker: 3 } },
        // portid 없음
        { attributes: { date: "2026-12-12", n_total: 5 } },
        // 날짜를 못 읽음
        { attributes: { portid: "chokepoint6", date: "not-a-date", n_total: 5 } },
        { attributes: null },
        null,
      ],
    });

    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      portid: "chokepoint6",
      date: "2026-12-13",
      total: 1,
      tanker: 0,
      cargo: 1,
    });
    expect(rows[1]).toEqual({
      portid: "chokepoint4",
      date: "2026-12-12",
      total: 24,
      tanker: 6,
      cargo: null,
    });
  });

  it("features 가 없는 응답이면 빈 배열이다", () => {
    expect(parsePortWatchChokepointRows(null)).toEqual([]);
    expect(parsePortWatchChokepointRows({})).toEqual([]);
    expect(parsePortWatchChokepointRows({ error: { message: "boom" } })).toEqual([]);
  });
});

describe("buildStraitTransitSnapshot", () => {
  it("최근 7일 평균이 기준선보다 -50%면 total·tanker·cargo 를 나눠 심각 급감으로 판정한다", () => {
    // total: 최근 50, 예전 100 → -50%. tanker: 최근 10, 예전 40 → -75%. cargo: 최근 40, 예전 60 → -33.3%
    const rows = flatSeries("chokepoint6", {
      recent: 50,
      base: 100,
      recentTanker: 10,
      baseTanker: 40,
    });
    const snap = buildStraitTransitSnapshot(rows, {
      now: Date.parse("2026-12-18T12:00:00Z"),
    });
    const hormuz = snap.straits.find((s) => s.id === "hormuz")!;

    expect(hormuz.portid).toBe("chokepoint6");
    expect(hormuz.latestDate).toBe(LATEST);
    expect(hormuz.lat).toBe(26.58);
    expect(hormuz.lng).toBe(56.25);
    expect(hormuz.source).toBe(STRAIT_TRANSIT_SOURCE);
    expect(hormuz.sourceUrl).toBe(STRAIT_TRANSIT_SOURCE_URL);

    expect(hormuz.total.recentAvg).toBe(50);
    expect(hormuz.total.prev90Avg).toBe(100);
    expect(hormuz.total.yearAgoAvg).toBe(100);
    expect(hormuz.total.baselineAvg).toBe(100);
    expect(hormuz.total.changePct).toBe(-50);
    expect(hormuz.total.status).toBe("severe_drop");
    expect(hormuz.total.latestCount).toBe(50);
    expect(hormuz.total.recentDays).toBe(7);

    expect(hormuz.tanker.recentAvg).toBe(10);
    expect(hormuz.tanker.baselineAvg).toBe(40);
    expect(hormuz.tanker.changePct).toBe(-75);
    expect(hormuz.tanker.status).toBe("severe_drop");
    expect(hormuz.tanker.latestCount).toBe(10);

    expect(hormuz.cargo.recentAvg).toBe(40);
    expect(hormuz.cargo.baselineAvg).toBe(60);
    expect(hormuz.cargo.changePct).toBe(-33.3);
    expect(hormuz.cargo.status).toBe("drop");
    expect(hormuz.cargo.latestCount).toBe(40);

    expect(hormuz.status).toBe("severe_drop");
    expect(hormuz.dropIndex).toBe(75);

    expect(snap.latestDate).toBe(LATEST);
    expect(snap.latestAgeDays).toBe(5);
    expect(snap.windowDays).toBe(7);
    expect(snap.baselineDays).toBe(90);
    expect(snap.thresholds).toEqual({ dropPct: -20, severeDropPct: -40 });
  });

  it("1년 전 같은 주가 직전 90일보다 높으면 그쪽을 평소 기준선으로 쓴다", () => {
    // 직전 90일은 50(최근과 같음 → 0%), 1년 전 같은 주는 100 → 기준선 100 → -50%
    const rows = flatSeries("chokepoint4", { recent: 50, base: 50, yearAgo: 100 });
    const snap = buildStraitTransitSnapshot(rows);
    const strait = snap.straits.find((s) => s.id === "bab-el-mandeb")!;

    expect(strait.total.prev90Avg).toBe(50);
    expect(strait.total.yearAgoAvg).toBe(100);
    expect(strait.total.baselineAvg).toBe(100);
    expect(strait.total.changePct).toBe(-50);
    expect(strait.total.yoyChangePct).toBe(-50);
    expect(strait.total.status).toBe("severe_drop");
  });

  it("1년 전 자료가 없어도 직전 90일 기준선으로 판정한다 (-21% → drop)", () => {
    const rows = flatSeries("chokepoint6", { recent: 79, base: 100, yearAgo: null });
    const snap = buildStraitTransitSnapshot(rows);
    const hormuz = snap.straits.find((s) => s.id === "hormuz")!;
    expect(hormuz.total.prev90Avg).toBe(100);
    expect(hormuz.total.yearAgoAvg).toBeNull();
    expect(hormuz.total.yoyChangePct).toBeNull();
    expect(hormuz.total.baselineAvg).toBe(100);
    expect(hormuz.total.changePct).toBe(-21);
    expect(hormuz.total.status).toBe("drop");
  });

  it("기준선 대비 -19.9%는 정상, -40%는 심각 급감이다", () => {
    const normal = buildStraitTransitSnapshot(
      flatSeries("chokepoint6", { recent: 80.1, base: 100, yearAgo: null }),
    );
    const severe = buildStraitTransitSnapshot(
      flatSeries("chokepoint6", { recent: 60, base: 100, yearAgo: null }),
    );
    expect(normal.straits[0]!.total.changePct).toBe(-19.9);
    expect(normal.straits[0]!.total.status).toBe("normal");
    expect(normal.straits[0]!.status).toBe("normal");
    // 급감 지수는 임계값과 무관하게 기준선 아래로 얼마나 내려갔는지(0~100)다
    expect(normal.straits[0]!.dropIndex).toBe(19.9);

    expect(severe.straits[0]!.total.changePct).toBe(-40);
    expect(severe.straits[0]!.total.status).toBe("severe_drop");
    expect(severe.straits[0]!.dropIndex).toBe(40);

    const above = buildStraitTransitSnapshot(
      flatSeries("chokepoint6", { recent: 120, base: 100, yearAgo: null }),
    );
    expect(above.straits[0]!.total.changePct).toBe(20);
    expect(above.straits[0]!.status).toBe("normal");
    expect(above.straits[0]!.dropIndex).toBe(0);
  });

  it("최근 창 관측이 3일 미만이면 최근 평균을 만들지 않고 unknown 으로 둔다", () => {
    const rows = makeSeries("chokepoint6", 200, (offset) => {
      if (offset <= 1) return { total: 50 };
      if (offset <= 6) return null;
      return { total: 100 };
    });
    const snap = buildStraitTransitSnapshot(rows);
    const hormuz = snap.straits.find((s) => s.id === "hormuz")!;
    expect(hormuz.total.recentDays).toBe(2);
    expect(hormuz.total.recentAvg).toBeNull();
    expect(hormuz.total.changePct).toBeNull();
    expect(hormuz.total.status).toBe("unknown");
    expect(hormuz.status).toBe("unknown");
    expect(hormuz.dropIndex).toBeNull();
  });

  it("자료가 없는 해협은 가짜 수치 없이 unknown · null 로 남는다", () => {
    const rows = flatSeries("chokepoint6", { recent: 50, base: 100 });
    const snap = buildStraitTransitSnapshot(rows);

    expect(snap.straits.map((s) => s.id)).toEqual([
      "hormuz",
      "bab-el-mandeb",
      "suez",
      "malacca",
    ]);
    expect(snap.straits[0]!.status).toBe("severe_drop");
    for (const missing of snap.straits.slice(1)) {
      expect(missing.status).toBe("unknown");
      expect(missing.latestDate).toBeNull();
      expect(missing.dropIndex).toBeNull();
      expect(missing.total).toMatchObject({
        recentAvg: null,
        baselineAvg: null,
        changePct: null,
        status: "unknown",
        recentDays: 0,
      });
      expect(missing.tanker.recentAvg).toBeNull();
      expect(missing.cargo.recentAvg).toBeNull();
    }
  });

  it("기준선이 0이거나 최근 통과가 0이면 각각 unknown · severe_drop(-100%)이다", () => {
    const zeroBaseline = buildStraitTransitSnapshot(
      flatSeries("chokepoint6", { recent: 0, base: 0 }),
    );
    expect(zeroBaseline.straits[0]!.total.changePct).toBeNull();
    expect(zeroBaseline.straits[0]!.total.status).toBe("unknown");

    const stopped = buildStraitTransitSnapshot(
      flatSeries("chokepoint6", { recent: 0, base: 80 }),
    );
    expect(stopped.straits[0]!.total.changePct).toBe(-100);
    expect(stopped.straits[0]!.total.status).toBe("severe_drop");
    expect(stopped.straits[0]!.dropIndex).toBe(100);
  });

  it("대상이 아닌 portid 행은 무시하고, 자료가 아예 없으면 빈 값만 돌려준다", () => {
    const rows = flatSeries("chokepoint99", { recent: 1, base: 100 });
    const snap = buildStraitTransitSnapshot(rows);
    expect(snap.straits).toHaveLength(4);
    expect(snap.straits.every((s) => s.status === "unknown")).toBe(true);
    expect(snap.latestDate).toBeNull();
    expect(snap.latestAgeDays).toBeNull();

    const empty = buildStraitTransitSnapshot([]);
    expect(empty.latestDate).toBeNull();
    expect(empty.straits).toHaveLength(4);
    expect(empty.latestAgeDays).toBeNull();
    expect(empty.source).toBe(STRAIT_TRANSIT_SOURCE);
  });

  it("유조선 자료만 비어 있어도 전체·화물선 판정은 그대로 계산한다", () => {
    const rows = flatSeries("chokepoint6", { recent: 30, base: 100 });
    const snap = buildStraitTransitSnapshot(rows);
    const hormuz = snap.straits[0]!;
    expect(hormuz.total.changePct).toBe(-70);
    expect(hormuz.tanker.status).toBe("unknown");
    expect(hormuz.tanker.recentAvg).toBeNull();
    expect(hormuz.cargo.recentAvg).toBeNull();
    expect(hormuz.status).toBe("severe_drop");
  });
});

describe("sortStraitsBySeverity · mostSevereStrait", () => {
  it("상태가 심할수록, 같으면 급감 지수가 클수록 앞선다", () => {
    const snap = buildStraitTransitSnapshot([
      ...flatSeries("chokepoint6", { recent: 50, base: 100, yearAgo: null }), // severe_drop
      ...flatSeries("chokepoint4", { recent: 79, base: 100, yearAgo: null }), // drop -21%
      ...flatSeries("chokepoint5", { recent: 120, base: 100, yearAgo: null }), // normal +20%
    ]);
    expect(sortStraitsBySeverity(snap.straits).map((s) => s.id)).toEqual([
      "hormuz",
      "bab-el-mandeb",
      "malacca",
      "suez",
    ]);
    expect(mostSevereStrait(snap.straits)?.id).toBe("hormuz");
    expect(mostSevereStrait([])).toBeNull();

    const sameRank = buildStraitTransitSnapshot([
      ...flatSeries("chokepoint4", { recent: 75, base: 100, yearAgo: null }), // drop -25%
      ...flatSeries("chokepoint5", { recent: 65, base: 100, yearAgo: null }), // drop -35%
    ]);
    expect(sortStraitsBySeverity(sameRank.straits).slice(0, 2).map((s) => s.id)).toEqual([
      "malacca",
      "bab-el-mandeb",
    ]);
    expect(mostSevereStrait(sameRank.straits)?.id).toBe("malacca");
  });
});
