import { describe, expect, it } from "vitest";
import {
  AIS_AREAS,
  AIS_CORE_AREAS,
  AISSTREAM_BBOXES,
  bboxAreaDeg2,
  packAreaBatches,
  selectAreaBatchesForRun,
  splitBboxToCap,
} from "./aisAreas";

const sumArea = (boxes: Array<[[number, number], [number, number]]>) =>
  boxes.reduce((total, box) => total + bboxAreaDeg2(box), 0);

describe("AIS_AREAS", () => {
  it("keeps the aisstream-era box set, plus three core straits", () => {
    expect(AIS_AREAS.length).toBe(70);
    expect(AISSTREAM_BBOXES.length).toBe(70);
    const core = AIS_AREAS.filter((area) => area.tier === "core");
    const hot = AIS_AREAS.filter((area) => area.tier === "chokepoint");
    const world = AIS_AREAS.filter((area) => area.tier === "world");
    // 호르무즈·바브엘만데브·대만해협은 매 수집마다 맨 먼저 돈다
    expect(core).toEqual(AIS_CORE_AREAS);
    expect(core.length).toBe(3);
    expect(hot.length).toBe(18);
    expect(world.length).toBe(49);
    expect(sumArea(AIS_AREAS.map((area) => area.box))).toBeGreaterThan(29_100);
    expect(sumArea(AIS_AREAS.map((area) => area.box))).toBeLessThan(29_110);
  });

  it("core straits fit one anonymous request (100 square degrees)", () => {
    expect(sumArea(AIS_CORE_AREAS.map((area) => area.box))).toBeLessThanOrEqual(100);
    // 바브엘만데브(12.6°N 43.3°E)가 상자 안에 있다 — 예전 아덴만 상자는 44°E부터라 빠졌다
    const bab = AIS_CORE_AREAS[1]!.box;
    expect(12.6 >= bab[0][0] && 12.6 <= bab[1][0] && 43.3 >= bab[0][1] && 43.3 <= bab[1][1]).toBe(true);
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
    expect(batches.reduce((n, batch) => n + batch.areaDeg2, 0)).toBeCloseTo(29_106.55, 1);
  });

  it("puts core, then chokepoint, then world batches", () => {
    const batches = packAreaBatches(AIS_AREAS, 400);
    expect(batches[0].tier).toBe("core");
    const firstHot = batches.findIndex((batch) => batch.tier === "chokepoint");
    const firstWorld = batches.findIndex((batch) => batch.tier === "world");
    expect(firstHot).toBeGreaterThan(0);
    expect(firstWorld).toBeGreaterThan(firstHot);
    expect(batches.slice(0, firstHot).every((batch) => batch.tier === "core")).toBe(true);
    expect(batches.slice(firstHot, firstWorld).every((batch) => batch.tier === "chokepoint")).toBe(true);
    expect(batches.slice(firstWorld).every((batch) => batch.tier === "world")).toBe(true);
  });

  it("keeps every box in one batch when the plan has no area cap", () => {
    const batches = packAreaBatches(AIS_AREAS, Number.POSITIVE_INFINITY);
    expect(batches).toHaveLength(3);
    expect(batches.map((batch) => batch.tier)).toEqual(["core", "chokepoint", "world"]);
    expect(batches.reduce((n, batch) => n + batch.boxes.length, 0)).toBe(70);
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

  it("takes core, every chokepoint batch, then a slice of world batches each run", () => {
    const core = batches.filter((batch) => batch.tier === "core");
    const hot = batches.filter((batch) => batch.tier === "chokepoint");
    const run = selectAreaBatchesForRun(batches, { perRun: 8, slot: 0 });
    expect(run.selected).toHaveLength(8);
    expect(run.selected.slice(0, core.length)).toEqual(core);
    expect(run.selected.slice(core.length, core.length + hot.length)).toEqual(hot);
    const fixed = core.length + hot.length;
    expect(run.selected.slice(fixed).every((batch) => batch.tier === "world")).toBe(true);
    expect(run.fullSweep).toBe(false);
    expect(run.runsPerSweep).toBe(Math.ceil((batches.length - fixed) / (8 - fixed)));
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
    expect(run.selected.filter((batch) => batch.tier === "core")).toHaveLength(1);
    expect(run.selected.filter((batch) => batch.tier === "world")).toHaveLength(1);
    expect(run.selected.filter((batch) => batch.tier === "chokepoint")).toHaveLength(6);
  });

  it("rotates chokepoint batches so none is skipped forever on the anonymous tier", () => {
    // 2026-12-20 점검: 앞 7개만 불러 페르시아만·호르무즈·아덴만 배치가 한 번도 불리지 않았다
    const narrow = packAreaBatches(AIS_AREAS, 100);
    const hot = narrow.filter((batch) => batch.tier === "chokepoint");
    const seen = new Set<string>();
    for (let slot = 0; slot < hot.length; slot += 1) {
      const run = selectAreaBatchesForRun(narrow, { perRun: 8, slot });
      expect(run.selected[0].tier).toBe("core");
      for (const batch of run.selected) {
        if (batch.tier === "chokepoint") seen.add(JSON.stringify(batch.boxes));
      }
    }
    expect(seen.size).toBe(hot.length);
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
