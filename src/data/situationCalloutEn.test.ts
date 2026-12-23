import { describe, expect, it } from "vitest";
import { TAIWAN_SITUATION_CALLOUTS, KOREA_SITUATION_CALLOUTS } from "@/data/asiaSituationSeed";
import { CHINA_MISSILE_FACILITY_CALLOUTS } from "@/data/chinaMissileBeltSeed";
import { ECONOMY_OVERVIEW_CALLOUTS } from "@/data/economyOverviewFormations";
import { IRAN_MISSILE_FACILITY_CALLOUTS } from "@/data/iranMissileBeltSeed";
import { KOREA_MISSILE_FACILITY_CALLOUTS } from "@/data/koreaMissileBeltSeed";
import { MIDDLE_EAST_SITUATION_CALLOUTS } from "@/data/middleEastSituationSeed";
import { RUSSIA_MISSILE_FACILITY_CALLOUTS } from "@/data/russiaMissileBeltSeed";
import { SITUATION_CALLOUT_EN } from "@/data/situationCalloutEn";
import { MARITIME_OVERVIEW_CALLOUTS, STRATEGIC_OVERVIEW_CALLOUTS } from "@/data/strategicFormations";
import { UKRAINE_SITUATION_CALLOUTS_SHARED } from "@/data/ukraineSituationSeed";

const HANGUL = /[가-힣]/;

describe("상황 콜아웃 영어 문구", () => {
  const all = [
    ...TAIWAN_SITUATION_CALLOUTS,
    ...KOREA_SITUATION_CALLOUTS,
    ...CHINA_MISSILE_FACILITY_CALLOUTS,
    ...ECONOMY_OVERVIEW_CALLOUTS,
    ...IRAN_MISSILE_FACILITY_CALLOUTS,
    ...KOREA_MISSILE_FACILITY_CALLOUTS,
    ...MIDDLE_EAST_SITUATION_CALLOUTS,
    ...RUSSIA_MISSILE_FACILITY_CALLOUTS,
    ...STRATEGIC_OVERVIEW_CALLOUTS,
    ...MARITIME_OVERVIEW_CALLOUTS,
    ...UKRAINE_SITUATION_CALLOUTS_SHARED,
  ];

  it("모든 콜아웃에 영어 짝이 있고 한글이 섞이지 않는다", () => {
    const missing = all.filter((c) => !SITUATION_CALLOUT_EN[c.id]).map((c) => c.id);
    expect(missing).toEqual([]);
    for (const c of all) {
      const en = SITUATION_CALLOUT_EN[c.id];
      if (!en) continue;
      expect(HANGUL.test(en.title), c.id).toBe(false);
      expect(HANGUL.test(en.body), c.id).toBe(false);
    }
  });
});
