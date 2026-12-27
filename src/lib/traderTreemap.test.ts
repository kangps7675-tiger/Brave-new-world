import { describe, expect, it } from "vitest";
import {
  buildMarketCapTreemap,
  formatMarketCap,
  squarifyTreemap,
  stabilizeLayoutCaps,
  tileLabelMode,
  validMarketCap,
  type TreemapRect,
} from "@/lib/traderTreemap";

const area = (r: { width: number; height: number }) => r.width * r.height;

function overlaps(a: TreemapRect, b: TreemapRect, eps = 1e-6): boolean {
  return (
    a.x < b.x + b.width - eps &&
    a.x + a.width > b.x + eps &&
    a.y < b.y + b.height - eps &&
    a.y + a.height > b.y + eps
  );
}

describe("squarified treemap — 면적 ∝ 값", () => {
  it("사각형 면적이 값에 정확히 비례하고, 상자를 빈틈·겹침 없이 채운다", () => {
    const items = [
      { key: "A", value: 50 },
      { key: "B", value: 30 },
      { key: "C", value: 15 },
      { key: "D", value: 5 },
    ];
    const W = 800;
    const H = 300;
    const rects = squarifyTreemap(items, W, H);
    expect(rects).toHaveLength(4);
    const total = 100;
    for (const rect of rects) {
      const expected = (items.find((i) => i.key === rect.key)!.value / total) * W * H;
      expect(area(rect)).toBeCloseTo(expected, 6);
      expect(rect.x).toBeGreaterThanOrEqual(-1e-6);
      expect(rect.y).toBeGreaterThanOrEqual(-1e-6);
      expect(rect.x + rect.width).toBeLessThanOrEqual(W + 1e-6);
      expect(rect.y + rect.height).toBeLessThanOrEqual(H + 1e-6);
    }
    expect(rects.reduce((sum, r) => sum + area(r), 0)).toBeCloseTo(W * H, 6);
    for (let i = 0; i < rects.length; i += 1) {
      for (let j = i + 1; j < rects.length; j += 1) {
        expect(overlaps(rects[i]!, rects[j]!)).toBe(false);
      }
    }
  });

  it("가장 큰 값이 첫 사각형(좌상단)에 놓이고 값 내림차순으로 배치된다", () => {
    const rects = squarifyTreemap(
      [
        { key: "small", value: 1 },
        { key: "big", value: 60 },
        { key: "mid", value: 20 },
      ],
      1000,
      400,
    );
    expect(rects[0]!.key).toBe("big");
    expect(rects[0]!.x).toBeCloseTo(0, 6);
    expect(rects[0]!.y).toBeCloseTo(0, 6);
    expect(rects.map((r) => r.key)).toEqual(["big", "mid", "small"]);
    expect(area(rects[0]!)).toBeGreaterThan(area(rects[1]!));
    expect(area(rects[1]!)).toBeGreaterThan(area(rects[2]!));
  });

  it("거대 시총과 초소형주가 섞여도(수천 배 차이) 면적 비례·경계·무겹침이 유지된다", () => {
    const items = [
      { key: "AAPL", value: 5_023_300_000_000 },
      { key: "NVDA", value: 3_403_900_000_000 },
      { key: "SMR", value: 1_200_000_000 },
      { key: "ZIM", value: 4_000_000_000 },
      { key: "KTOS", value: 6_300_000_000 },
    ];
    const W = 830;
    const H = 300;
    const rects = squarifyTreemap(items, W, H);
    const total = items.reduce((s, i) => s + i.value, 0);
    expect(rects).toHaveLength(5);
    for (const rect of rects) {
      expect(Number.isFinite(rect.width)).toBe(true);
      expect(Number.isFinite(rect.height)).toBe(true);
      expect(rect.width).toBeGreaterThanOrEqual(0);
      expect(rect.height).toBeGreaterThanOrEqual(0);
      const expected = (items.find((i) => i.key === rect.key)!.value / total) * W * H;
      expect(area(rect)).toBeCloseTo(expected, 4);
      expect(rect.x).toBeGreaterThanOrEqual(-1e-6);
      expect(rect.y).toBeGreaterThanOrEqual(-1e-6);
      expect(rect.x + rect.width).toBeLessThanOrEqual(W + 1e-5);
      expect(rect.y + rect.height).toBeLessThanOrEqual(H + 1e-5);
    }
    expect(rects.reduce((s, r) => s + area(r), 0)).toBeCloseTo(W * H, 4);
    // 가장 작은 SMR이 가장 큰 AAPL보다 훨씬 작다 — 크기를 손대지 않는다
    expect(area(rects.find((r) => r.key === "SMR")!)).toBeLessThan(
      area(rects.find((r) => r.key === "AAPL")!) / 1000,
    );
  });

  it("0·음수·NaN·Infinity 값은 면적을 받지 않는다 — 0으로 지어내지 않는다", () => {
    const rects = squarifyTreemap(
      [
        { key: "ok", value: 10 },
        { key: "zero", value: 0 },
        { key: "neg", value: -5 },
        { key: "nan", value: Number.NaN },
        { key: "inf", value: Number.POSITIVE_INFINITY },
      ],
      400,
      200,
    );
    expect(rects.map((r) => r.key)).toEqual(["ok"]);
    expect(area(rects[0]!)).toBeCloseTo(400 * 200, 6);
  });

  it("빈 목록·잘못된 상자는 빈 결과다", () => {
    expect(squarifyTreemap([], 100, 100)).toEqual([]);
    expect(squarifyTreemap([{ key: "a", value: 1 }], 0, 100)).toEqual([]);
    expect(squarifyTreemap([{ key: "a", value: 1 }], 100, -10)).toEqual([]);
    expect(squarifyTreemap([{ key: "a", value: 1 }], Number.NaN, 100)).toEqual([]);
    expect(squarifyTreemap([{ key: "a", value: 0 }], 100, 100)).toEqual([]);
  });

  it("값이 모두 같으면 사각형 면적도 모두 같다", () => {
    const rects = squarifyTreemap(
      [1, 2, 3].map((n) => ({ key: `S${n}`, value: 7 })),
      600,
      300,
    );
    expect(rects).toHaveLength(3);
    for (const rect of rects) expect(area(rect)).toBeCloseTo((600 * 300) / 3, 6);
  });

  it("같은 값이면 key 순으로 고정 — 입력 순서가 달라도 배치가 같다", () => {
    const a = squarifyTreemap(
      [
        { key: "B", value: 10 },
        { key: "A", value: 10 },
      ],
      200,
      100,
    );
    const b = squarifyTreemap(
      [
        { key: "A", value: 10 },
        { key: "B", value: 10 },
      ],
      200,
      100,
    );
    expect(a).toEqual(b);
    expect(a[0]!.key).toBe("A");
  });
});

describe("시가총액 두 층 트리맵 (섹터 → 종목)", () => {
  const sectors = [
    {
      id: "big-tech",
      tiles: [
        { symbol: "AAPL", marketCap: 5_000_000_000_000 },
        { symbol: "MSFT", marketCap: 3_000_000_000_000 },
        { symbol: "BIDU", marketCap: 20_000_000_000 },
      ],
    },
    {
      id: "semis",
      tiles: [
        { symbol: "NVDA", marketCap: 3_000_000_000_000 },
        { symbol: "SMR", marketCap: 1_000_000_000 },
      ],
    },
    {
      id: "materials",
      tiles: [
        { symbol: "FCX", marketCap: null },
        { symbol: "ALB", marketCap: 0 },
        { symbol: "MP", marketCap: -3 },
      ],
    },
  ];

  it("섹터 사각형 면적 ∝ 섹터 시총 합, 종목 사각형 면적 ∝ 종목 시총(섹터 안)", () => {
    const W = 900;
    const H = 360;
    const layout = buildMarketCapTreemap(sectors, W, H);
    expect(layout.totalMarketCap).toBe(11_021_000_000_000);
    expect(layout.knownCount).toBe(5);
    expect(layout.sectors.map((s) => s.id).sort()).toEqual(["big-tech", "semis"]);
    expect(layout.sectors.reduce((sum, s) => sum + area(s), 0)).toBeCloseTo(W * H, 4);

    for (const sector of layout.sectors) {
      expect(area(sector)).toBeCloseTo(sector.share * W * H, 4);
      const innerArea = sector.tiles.reduce((sum, t) => sum + area(t), 0);
      // 섹터 안 타일이 섹터 사각형을 빈틈없이 채운다(헤더 없음)
      expect(innerArea).toBeCloseTo(area(sector), 4);
      for (const tile of sector.tiles) {
        expect(area(tile)).toBeCloseTo((tile.marketCap / sector.marketCap) * area(sector), 4);
        expect(tile.x).toBeGreaterThanOrEqual(sector.x - 1e-5);
        expect(tile.y).toBeGreaterThanOrEqual(sector.y - 1e-5);
        expect(tile.x + tile.width).toBeLessThanOrEqual(sector.x + sector.width + 1e-5);
        expect(tile.y + tile.height).toBeLessThanOrEqual(sector.y + sector.height + 1e-5);
      }
    }
    // 큰 섹터(big-tech 8.02T)가 semis(3.001T)보다 넓다
    const big = layout.sectors.find((s) => s.id === "big-tech")!;
    const semis = layout.sectors.find((s) => s.id === "semis")!;
    expect(area(big)).toBeGreaterThan(area(semis));
    expect(big.share + semis.share).toBeCloseTo(1, 6);
  });

  it("시총이 없거나 0·음수인 종목은 unknown으로 모으고 면적을 주지 않는다", () => {
    const layout = buildMarketCapTreemap(sectors, 900, 360);
    expect(layout.unknown.map((u) => u.symbol)).toEqual(["FCX", "ALB", "MP"]);
    expect(layout.unknown.every((u) => u.sectorId === "materials")).toBe(true);
    expect(layout.unknownCount).toBe(3);
    // 시총이 하나도 없는 섹터는 트리맵에 사각형이 없다
    expect(layout.sectors.find((s) => s.id === "materials")).toBeUndefined();
    const allTiles = layout.sectors.flatMap((s) => s.tiles.map((t) => t.symbol));
    expect(allTiles).not.toContain("FCX");
    expect(allTiles).not.toContain("ALB");
    expect(allTiles).not.toContain("MP");
  });

  it("섹터 헤더를 예약하면 타일은 헤더 아래에 놓이고 섹터 안 비례는 그대로다", () => {
    const layout = buildMarketCapTreemap(sectors, 900, 360, { sectorHeaderPx: 16 });
    const big = layout.sectors.find((s) => s.id === "big-tech")!;
    expect(big.header).not.toBeNull();
    expect(big.header!.height).toBe(16);
    expect(big.header!.width).toBeCloseTo(big.width, 6);
    for (const tile of big.tiles) {
      expect(tile.y).toBeGreaterThanOrEqual(big.y + 16 - 1e-5);
      expect(tile.y + tile.height).toBeLessThanOrEqual(big.y + big.height + 1e-5);
    }
    const innerArea = big.tiles.reduce((sum, t) => sum + area(t), 0);
    expect(innerArea).toBeCloseTo(big.width * (big.height - 16), 4);
    for (const tile of big.tiles) {
      expect(area(tile)).toBeCloseTo((tile.marketCap / big.marketCap) * innerArea, 4);
    }
    // 자리가 좁은 섹터는 헤더를 예약하지 않고 전체를 타일로 쓴다
    const tight = buildMarketCapTreemap(sectors, 220, 120, { sectorHeaderPx: 16 });
    const smallSector = tight.sectors.find((s) => s.id === "semis")!;
    expect(smallSector.header).toBeNull();
    expect(smallSector.tiles.reduce((sum, t) => sum + area(t), 0)).toBeCloseTo(area(smallSector), 4);
  });

  it("빈 목록·모두 시총 미확인이면 사각형 없이 전부 unknown이다", () => {
    const empty = buildMarketCapTreemap([], 900, 360);
    expect(empty.sectors).toEqual([]);
    expect(empty.totalMarketCap).toBe(0);
    expect(empty.knownCount).toBe(0);
    expect(empty.unknown).toEqual([]);

    const none = buildMarketCapTreemap(
      [{ id: "x", tiles: [{ symbol: "A", marketCap: null as number | null }, { symbol: "B", marketCap: null }] }],
      900,
      360,
    );
    expect(none.sectors).toEqual([]);
    expect(none.unknown.map((u) => u.symbol)).toEqual(["A", "B"]);
    expect(none.unknownCount).toBe(2);

    // 상자가 0이어도 터지지 않는다
    const zeroBox = buildMarketCapTreemap(sectors, 0, 0);
    expect(zeroBox.sectors).toEqual([]);
    expect(zeroBox.unknownCount).toBe(3);
  });

  it("중복 심볼은 한 번만 센다", () => {
    const layout = buildMarketCapTreemap(
      [
        {
          id: "dup",
          tiles: [
            { symbol: "AAPL", marketCap: 100 },
            { symbol: "AAPL", marketCap: 999 },
          ],
        },
      ],
      100,
      100,
    );
    expect(layout.knownCount).toBe(1);
    expect(layout.totalMarketCap).toBe(100);
    expect(layout.sectors[0]!.tiles).toHaveLength(1);
  });
});

describe("시가총액 표기 · 검증", () => {
  it("달러 → $T/$B/$M, 값이 없으면 —", () => {
    expect(formatMarketCap(5_023_300_000_000)).toBe("$5.02T");
    expect(formatMarketCap(502_300_000_000)).toBe("$502.3B");
    expect(formatMarketCap(6_900_000_000)).toBe("$6.9B");
    expect(formatMarketCap(842_000_000)).toBe("$842.0M");
    expect(formatMarketCap(500)).toBe("$500");
    expect(formatMarketCap(null)).toBe("—");
    expect(formatMarketCap(undefined)).toBe("—");
    expect(formatMarketCap(0)).toBe("—");
    expect(formatMarketCap(-1)).toBe("—");
    expect(formatMarketCap(Number.NaN)).toBe("—");
  });

  it("validMarketCap — 유한한 양수만 인정한다", () => {
    expect(validMarketCap(1)).toBe(1);
    expect(validMarketCap(0)).toBeNull();
    expect(validMarketCap(-5)).toBeNull();
    expect(validMarketCap(Number.NaN)).toBeNull();
    expect(validMarketCap(Number.POSITIVE_INFINITY)).toBeNull();
    expect(validMarketCap("100")).toBeNull();
    expect(validMarketCap(null)).toBeNull();
    expect(validMarketCap(undefined)).toBeNull();
  });
});

describe("타일 글자 단계 — 11px 밑으로 줄이지 않고 숨긴다", () => {
  it("큰 사각형은 full, 작아질수록 compact → symbol → none", () => {
    expect(tileLabelMode(200, 120)).toBe("full");
    expect(tileLabelMode(92, 52)).toBe("full");
    expect(tileLabelMode(91, 52)).toBe("compact");
    expect(tileLabelMode(62, 30)).toBe("compact");
    expect(tileLabelMode(61, 30)).toBe("symbol");
    expect(tileLabelMode(40, 16)).toBe("symbol");
    expect(tileLabelMode(39, 16)).toBe("none");
    expect(tileLabelMode(40, 15)).toBe("none");
    expect(tileLabelMode(0, 0)).toBe("none");
    expect(tileLabelMode(Number.NaN, 100)).toBe("none");
  });
});

describe("배치용 시총 고정 — 폴링에 사각형이 흔들리지 않게", () => {
  it("3% 안의 갱신은 이전 값 유지, 3% 넘는 변동·새 종목은 새 값", () => {
    const prev = new Map<string, number>([
      ["AAPL", 5_000_000_000_000],
      ["MSFT", 3_400_000_000_000],
    ]);
    const next = new Map<string, number>([
      ["AAPL", 5_050_000_000_000], // +1% → 유지
      ["MSFT", 3_600_000_000_000], // +5.9% → 갱신
      ["NVDA", 3_400_000_000_000], // 새 종목 → 채택
    ]);
    const stable = stabilizeLayoutCaps(prev, next);
    expect(stable.get("AAPL")).toBe(5_000_000_000_000);
    expect(stable.get("MSFT")).toBe(3_600_000_000_000);
    expect(stable.get("NVDA")).toBe(3_400_000_000_000);
  });

  it("바뀐 것이 없으면 이전 Map을 그대로 돌려준다(리렌더 없음)", () => {
    const prev = new Map<string, number>([["AAPL", 5_000_000_000_000]]);
    const same = stabilizeLayoutCaps(prev, new Map([["AAPL", 5_020_000_000_000]]));
    expect(same).toBe(prev);
    expect(stabilizeLayoutCaps(prev, new Map([["AAPL", 5_000_000_000_000]]))).toBe(prev);
  });

  it("시총을 잃은 종목(null·0·음수)은 빠진다 — 「시총 미확인」으로 내린다", () => {
    const prev = new Map<string, number>([
      ["AAPL", 5_000_000_000_000],
      ["MSFT", 3_400_000_000_000],
    ]);
    const stable = stabilizeLayoutCaps(
      prev,
      new Map<string, number | null>([
        ["AAPL", 5_000_000_000_000],
        ["MSFT", null],
      ]),
    );
    expect(stable.has("MSFT")).toBe(false);
    expect(stable.get("AAPL")).toBe(5_000_000_000_000);
  });

  it("처음 받은 시총은 그대로 자리를 잡는다", () => {
    const empty = new Map<string, number>();
    const first = stabilizeLayoutCaps(empty, new Map([["AAPL", 5_000_000_000_000]]));
    expect(first.get("AAPL")).toBe(5_000_000_000_000);
    expect(first).not.toBe(empty);
  });
});
