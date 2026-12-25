import { describe, expect, it } from "vitest";
import {
  FIRST_SCREEN_BREAKING_OFF,
  FIRST_SCREEN_BREAKING_ON,
  FIRST_SCREEN_FOUR_THEATERS,
} from "@/lib/firstScreenLayers";
import { buildDomainOverviewPrefs } from "@/lib/entryOverview";
import { LAB_LAYER_KEYS } from "@/lib/layerLab";
import {
  DEFAULT_PACKAGE_SELECTION,
  BREAKING_VIEWER_PACKAGE,
  MARITIME_VIEWER_PACKAGE,
  mergeViewPackages,
  viewerModeFromPackages,
} from "@/lib/viewPackages";
import { feedsForPackages } from "@/lib/news/feedCatalog";
import { VALID_NEWS_PACKAGES } from "@/lib/news/newsStreamService";

/** 랜딩 「질문 넷」「화면 읽는 법」이 약속한 레이어 */
const PROMISED = [
  "showConflictEvents", // 깜빡이는 점 — 방금 들어온 속보
  "showUkraineControl", // 붉은 면 + 불꽃(같은 스위치)
  "showFirmsFires", // 불꽃 — 타격 위성 감지
  "showUkraineStrikesOnRussia", // 우→러 타격 보도
  "showUkmtoIncidents", // 해운 연재 — 피습 경보
  "showNavareaWarnings", // 해운 연재 — 항행경보
] as const;

/**
 * 첫 화면에서 내린 배경·참조 레이어 (#502) — 지우지 않고 기본 OFF.
 * 레이어 서랍에서 그대로 켤 수 있다.
 */
const DEMOTED_BACKGROUND = [
  "showUsCarriers", // 항모 전단
  "showMilitaryActivity", // 군용기
  "showMilitaryBases",
  "showRokMilitaryBases",
  "showJapanMilitaryBases",
  "showTaiwanMilitaryBases",
  "showPhilippinesMilitaryBases",
  "showAustraliaMilitaryBases",
  "showEasternNatoMilitaryBases",
  "showMissileSilos", // PLARF 사일로
  "showStrategicMissileBases", // RVSN 전략자세
  "showStrategicNuclearSites", // 군사 전략 핵시설
  "showNuclearStockpiles", // 핵탄두 보유량
  "showSanctionsEvasionCorridors",
  "showSesChip",
  "showIslandChains",
  "showReefWatch",
] as const;

describe("속보 중심 첫 화면 (랜딩 약속)", () => {
  it("신규 방문 기본 패키지는 속보 중심", () => {
    expect(DEFAULT_PACKAGE_SELECTION).toEqual([BREAKING_VIEWER_PACKAGE]);
    expect(viewerModeFromPackages([BREAKING_VIEWER_PACKAGE])).toBe("conflict");
  });

  it("패키지를 적용하면 약속한 레이어가 다 켜지고, 지정학 잡음은 꺼진다", () => {
    const { layers, ui } = mergeViewPackages([BREAKING_VIEWER_PACKAGE]);
    for (const k of PROMISED) expect(layers[k], k).toBe(true);
    for (const k of FIRST_SCREEN_BREAKING_OFF) expect(layers[k], k).toBe(false);
    expect(ui.defaultIntelTab).toBe("news");
  });

  it("첫 화면에 배경·참조 레이어(기지·전략자세·항모·핵탄두)를 올리지 않는다 (#502)", () => {
    const { layers } = mergeViewPackages([BREAKING_VIEWER_PACKAGE]);
    for (const k of DEMOTED_BACKGROUND) expect(layers[k], k).toBe(false);
  });

  it("진영 면(축 허브·동맹 블록)은 첫 화면에서 켜진다", () => {
    const { layers } = mergeViewPackages([BREAKING_VIEWER_PACKAGE]);
    expect(layers.showAxisNetwork).toBe(true);
    expect(layers.showAlliedBlocs).toBe(true);
  });

  it("다른 패키지와 겹치면 그 패키지가 켠 레이어는 끄지 않는다", () => {
    const { layers } = mergeViewPackages([BREAKING_VIEWER_PACKAGE, "frontline-live"]);
    expect(layers.showAlliedBlocs).toBe(true);
  });

  it("첫 방문 히어로(언어 선택 직후)도 같은 레이어", () => {
    const hero = buildDomainOverviewPrefs("conflict", { breaking: true });
    for (const k of PROMISED) expect(hero[k], k).toBe(true);
    // 「전선·분쟁」을 고른 사람은 예전 지정학 히어로 그대로
    const conflict = buildDomainOverviewPrefs("conflict");
    expect(conflict.showConflictEvents).toBe(false);
    expect(conflict.showAlliedBlocs).toBe(true);
  });

  it("약속한 레이어는 실험실(숨김) 목록에 없다", () => {
    const lab = new Set<string>(LAB_LAYER_KEYS);
    for (const k of Object.keys(FIRST_SCREEN_BREAKING_ON)) expect(lab.has(k), k).toBe(false);
  });

  it("해운 연재 패키지는 해협·유가·보험 기사가 있는 경제 피드까지 받는다", () => {
    const urls = feedsForPackages([MARITIME_VIEWER_PACKAGE]).map((f) => f.name);
    expect(urls.some((n) => /Chokepoint/i.test(n))).toBe(true);
    expect(VALID_NEWS_PACKAGES.has(MARITIME_VIEWER_PACKAGE)).toBe(true);
    expect(VALID_NEWS_PACKAGES.has(BREAKING_VIEWER_PACKAGE)).toBe(true);
  });
});

describe("신규 방문 레이어 (loadLayerPrefs 첫 방문 경로)", () => {
  it("firstVisitLayerPrefs 는 속보 레이어를 켜고 속보를 가리는 잡음을 끈다", async () => {
    const { firstVisitLayerPrefs, DEFAULT_LAYER_PREFS } = await import("@/lib/layerPrefs");
    const v = firstVisitLayerPrefs(DEFAULT_LAYER_PREFS);
    for (const k of PROMISED) expect(v[k], k).toBe(true);
    for (const k of FIRST_SCREEN_BREAKING_OFF) expect(v[k], k).toBe(false);
    // 기본값 객체 자체는 그대로 (재방문자 저장값 병합 기준)
    expect(DEFAULT_LAYER_PREFS.showAis).toBe(true);
  });

  it("첫 방문 기본 레이어에는 배경·참조 레이어가 하나도 없다 (#502)", async () => {
    const { firstVisitLayerPrefs, DEFAULT_LAYER_PREFS } = await import("@/lib/layerPrefs");
    const v = firstVisitLayerPrefs(DEFAULT_LAYER_PREFS);
    for (const k of DEMOTED_BACKGROUND) expect(v[k], k).toBe(false);
    // 켜져 있는 것은 사건·해운·영토·진영 면(축 허브·동맹 블록)뿐 — 지도 백과 레이어 수 제한
    // 해와 달·밤 경계는 데이터 레이어가 아니라 지구본 자체의 빛이라 세지 않는다
    // 진영색은 면을 한꺼번에 켜고 끄는 마스터 스위치라 레이어로 세지 않는다
    // 2026-12-19 — 각국 해상·육상 군사훈련 구역(showMilitaryExercises)을 기본 표시로 올려 한 칸 늘었다
    // 2026-12-25 — 비군사 전략 인프라 별(showStrategicInfra)은 13곳짜리 출처 있는 짧은 목록이라 세지 않는다
    // 2026-12-25 — 미사일·발사체 탄착군(showLaunchHazards)도 기본 ON 으로 올려 한 칸 늘었다
    //   (공식 항행경고·NOTAM 에 발사·낙하 경고가 있을 때만 그려지고, 없으면 아무것도 안 그린다)
    const ambient = new Set([
      "showCelestial",
      "showNightSide",
      "showFactionColors",
      "showStrategicInfra",
    ]);
    const on = Object.entries(v).filter(
      ([key, value]) => key !== "labelLanguage" && !ambient.has(key) && value === true,
    );
    expect(v.showMilitaryExercises).toBe(true);
    expect(v.showLaunchHazards).toBe(true);
    expect(on.length).toBeLessThanOrEqual(28);
  });

  it("재방문자 병합 기준(DEFAULT_LAYER_PREFS)은 건드리지 않는다", async () => {
    const { DEFAULT_LAYER_PREFS } = await import("@/lib/layerPrefs");
    // 저장값은 DEFAULT 위에 덮어쓰므로, 재방문자가 항모·기지를 켜 두었다면 그 선택은 살아 있다
    expect(DEFAULT_LAYER_PREFS.showUsCarriers).toBe(true);
    expect(DEFAULT_LAYER_PREFS.showMilitaryBases).toBe(true);
    // 새로 추가된 배경 레이어는 저장값이 없으므로 기본 OFF 로 채워진다
    expect(DEFAULT_LAYER_PREFS.showNuclearStockpiles).toBe(false);
  });
});

describe("첫 화면의 네 전장 (우크라이나·중동·대만·한반도)", () => {
  const OUTSIDE = [
    "showConflictTheaterSouthChinaSea",
    "showConflictTheaterKuril",
    "showConflictTheaterBaltic",
    "showConflictTheaterJapan",
    "showConflictTheaterCaucasus",
    "showConflictTheaterCentralAsia",
  ] as const;

  it("패키지를 적용하면 네 전장 핀만 켜지고 나머지 전장 핀은 꺼진다", () => {
    const { layers } = mergeViewPackages([BREAKING_VIEWER_PACKAGE]);
    for (const k of FIRST_SCREEN_FOUR_THEATERS) expect(layers[k], k).toBe(true);
    for (const k of OUTSIDE) expect(layers[k], k).toBe(false);
  });

  it("첫 방문 레이어와 히어로도 같다", async () => {
    const { firstVisitLayerPrefs, DEFAULT_LAYER_PREFS } = await import("@/lib/layerPrefs");
    const v = firstVisitLayerPrefs(DEFAULT_LAYER_PREFS);
    for (const k of FIRST_SCREEN_FOUR_THEATERS) expect(v[k], k).toBe(true);
    for (const k of OUTSIDE) expect(v[k], k).toBe(false);
    const hero = buildDomainOverviewPrefs("conflict", { breaking: true });
    for (const k of OUTSIDE) expect(hero[k], k).toBe(false);
  });

  it("재방문자 병합 기준(DEFAULT_LAYER_PREFS)은 건드리지 않는다", async () => {
    const { DEFAULT_LAYER_PREFS } = await import("@/lib/layerPrefs");
    expect(DEFAULT_LAYER_PREFS.showConflictTheaterKuril).toBe(true);
    expect(DEFAULT_LAYER_PREFS.showConflictTheaterSouthChinaSea).toBe(true);
  });
});
