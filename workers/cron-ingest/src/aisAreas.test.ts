import { describe, expect, it } from "vitest";
import {
  AIS_AREAS,
  AISSTREAM_BBOXES,
  bboxAreaDeg2,
  packAreaBatches,
  selectAreaBatchesForRun,
  splitBboxToCap,
} from "./aisAreas";

const sumArea = (boxes: Array<[[number, number], [number, number]]>) =>
  boxes.reduce((total, box) => total + bboxAreaDeg2(box), 0);

describe("AIS_AREAS", () => {
  it("keeps the aisstream-era box set and its tier split", () => {
    expect(AIS_AREAS.length).toBe(67);
    expect(AISSTREAM_BBOXES.length).toBe(67);
    const hot = AIS_AREAS.filter((area) => area.tier === "chokepoint");
    const world = AIS_AREAS.filter((area) => area.tier === "world");
    // 초크포인트·중동·동북아 18개는 매 수집마다 돌린다
    expect(hot.length).toBe(18);
    expect(world.length).toBe(49);
    expect(sumArea(AIS_AREAS.map((area) => area.box))).toBeGreaterThan(29_000);
    expect(sumArea(AIS_AREAS.map((area) => area.box))).toBeLessThan(29_100);
  });

  it("counts area across the dateline as the short way round", () => {
    expect(bboxAreaDeg2([[28, 150], [48, 180]])).toBe(600);
    expect(bboxAreaDeg2([[28, -180], [48, -130]])).toBe(1000);
    // 하와이 상자는 13×15. 180 을 넘는 폭을 360 에서 접지 않으면 13×345 가 된다
    expect(bboxAreaDeg2([[15, -165], [28, -150]])).toBe(195);
  });
});

describe("splitBboxToCap", () => {
  it("splits a box bigger than the cap until every piece fits", () => {
    const box: [[number, number], [number, number]] = [
      [20, 115],
      [42, 145],
    ];
    const pieces = splitBboxToCap(box, 400);
    expect(pieces.length).toBeGreaterThan(1);
    for (const piece of pieces) expect(bboxAreaDeg2(piece)).toBeLessThanOrEqual(400 + 1e-9);
    expect(sumArea(pieces)).toBeCloseTo(bboxAreaDeg2(box), 6);
  });

  it("keeps a box that already fits, and leaves everything alone without a cap", () => {
    const box: [[number, number], [number, number]] = [
      [23, 47],
      [31, 57],
    ];
    expect(splitBboxToCap(box, 400)).toEqual([box]);
    expect(splitBboxToCap(box, Number.POSITIVE_INFINITY)).toEqual([box]);
  });
});

describe("packAreaBatches", () => {
  it("never puts more area in one batch than the token allows", () => {
    const batches = packAreaBatches(AIS_AREAS, 400);
    expect(batches.length).toBeGreaterThanOrEqual(Math.ceil(29_044 / 400));
    for (const batch of batches) {
      expect(batch.areaDeg2).toBeLessThanOrEqual(400 + 1e-9);
      expect(sumArea(batch.boxes)).toBeCloseTo(batch.areaDeg2, 6);
      expect(batch.boxes.length).toBeGreaterThan(0);
    }
    expect(batches.reduce((n, batch) => n + batch.areaDeg2, 0)).toBeCloseTo(29_044.55, 1);
  });

  it("puts chokepoint batches first so geopolitics refreshes every run", () => {
    const batches = packAreaBatches(AIS_AREAS, 400);
    const firstWorld = batches.findIndex((batch) => batch.tier === "world");
    expect(firstWorld).toBeGreaterThan(0);
    expect(batches.slice(0, firstWorld).every((batch) => batch.tier === "chokepoint")).toBe(true);
    expect(batches.slice(firstWorld).every((batch) => batch.tier === "world")).toBe(true);
  });

  it("keeps every box in one batch when the plan has no area cap", () => {
    const batches = packAreaBatches(AIS_AREAS, Number.POSITIVE_INFINITY);
    expect(batches).toHaveLength(2);
    expect(batches[0].tier).toBe("chokepoint");
    expect(batches[0].boxes.length + batches[1].boxes.length).toBe(67);
  });

  it("packs tighter for a paid area (Region 2,500)", () => {
    const personal = packAreaBatches(AIS_AREAS, 400);
    const region = packAreaBatches(AIS_AREAS, 2_500);
    expect(region.length).toBeLessThan(personal.length);
    for (const batch of region) expect(batch.areaDeg2).toBeLessThanOrEqual(2_500 + 1e-9);
  });
});

describe("selectAreaBatchesForRun", () => {
  const batches = packAreaBatches(AIS_AREAS, 400);

  it("takes every chokepoint batch plus a slice of world batches each run", () => {
    const hot = batches.filter((batch) => batch.tier === "chokepoint");
    const run = selectAreaBatchesForRun(batches, { perRun: 8, slot: 0 });
    expect(run.selected).toHaveLength(8);
    expect(run.selected.slice(0, hot.length)).toEqual(hot);
    expect(run.selected.slice(hot.length).every((batch) => batch.tier === "world")).toBe(true);
    expect(run.fullSweep).toBe(false);
    expect(run.runsPerSweep).toBe(Math.ceil((batches.length - hot.length) / (8 - hot.length)));
  });

  it("walks the whole world set as the slot advances", () => {
    const world = batches.filter((batch) => batch.tier === "world");
    const run = selectAreaBatchesForRun(batches, { perRun: 8, slot: 0 });
    const seen = new Set<string>();
    for (let slot = 0; slot < run.runsPerSweep; slot += 1) {
      const selection = selectAreaBatchesForRun(batches, { perRun: 8, slot });
      for (const batch of selection.selected) {
        if (batch.tier === "world") seen.add(JSON.stringify(batch.boxes));
      }
    }
    expect(seen.size).toBe(world.length);
  });

  it("still rotates world batches when chokepoints alone would fill the run", () => {
    // 익명 100 제곱도에서는 초크포인트 배치만 19개라, 자리를 비워 두지 않으면 먼바다가 영영 안 돈다
    const narrow = packAreaBatches(AIS_AREAS, 100);
    const hot = narrow.filter((batch) => batch.tier === "chokepoint");
    expect(hot.length).toBeGreaterThanOrEqual(8);
    const run = selectAreaBatchesForRun(narrow, { perRun: 8, slot: 0 });
    expect(run.selected).toHaveLength(8);
    expect(run.selected.filter((batch) => batch.tier === "world")).toHaveLength(1);
    expect(run.selected.filter((batch) => batch.tier === "chokepoint")).toHaveLength(7);
  });

  it("starts on a different world batch ten minutes later", () => {
    const a = selectAreaBatchesForRun(batches, { perRun: 8, slot: 1 });
    const b = selectAreaBatchesForRun(batches, { perRun: 8, slot: 2 });
    expect(JSON.stringify(a.selected)).not.toBe(JSON.stringify(b.selected));
  });

  it("takes everything in one run when perRun covers the set", () => {
    const run = selectAreaBatchesForRun(batches, { perRun: batches.length, slot: 5 });
    expect(run.selected).toHaveLength(batches.length);
    expect(run.fullSweep).toBe(true);
    expect(run.runsPerSweep).toBe(1);
  });
});
