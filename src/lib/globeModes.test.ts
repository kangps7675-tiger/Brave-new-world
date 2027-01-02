import { beforeEach, describe, expect, it } from "vitest";
import {
  dismissGlobeModeNotice,
  getGlobeModeNotice,
  getServerGlobeModeNotice,
  pushGlobeModeNotice,
  resetGlobeModeNotice,
  subscribeGlobeModeNotice,
} from "@/lib/globeModeNotice";
import {
  GLOBE_MODES,
  GLOBE_MODE_GROUPS,
  GLOBE_MODE_HOTKEY_HINT,
  GLOBE_MODE_IDS,
  applyGlobeMode,
  detectGlobeMode,
  globeModeBasemap,
  globeModeDesc,
  globeModeForHotkey,
  globeModeGroup,
  globeModeHotkeyFromEvent,
  globeModeLabel,
  globeModePatch,
  globeModeTag,
  globeModeToast,
  isModeDropdownEscapeKey,
  isOutsideModeDropdown,
  matchesGlobeMode,
  missingSignalLayers,
  recommendModeForSignal,
} from "@/lib/globeModes";
import { DEFAULT_LAYER_PREFS, type LayerPrefs } from "@/lib/layerPrefs";

function fakeElement(opts: { matches?: boolean; contentEditable?: boolean } = {}): Element {
  const el = {
    isContentEditable: opts.contentEditable === true,
    closest: (selector: string) => (opts.matches && selector.includes("input") ? el : null),
  };
  return el as unknown as Element;
}

describe("모드 프리셋 4종 상태 매핑", () => {
  it("1 시장 · 2 예측 · 3 전황 · 4 인프라 네 개이고 키는 왼쪽부터 1 · 2 · 3 · 4 순서다 (2027-01-01 필성 지시)", () => {
    expect(GLOBE_MODE_IDS).toEqual(["trader", "prediction", "tactical", "observe"]);
    expect(GLOBE_MODE_IDS.map((id) => GLOBE_MODES[id].hotkey)).toEqual(["1", "2", "3", "4"]);
    // 왼쪽 금융(1 시장·2 예측) | 오른쪽 지정학·물리(3 전황·4 인프라) — 스위처의 구분선이 이 두 묶음 사이에 선다
    expect(GLOBE_MODE_GROUPS.map((g) => g.id)).toEqual(["finance", "physical"]);
    expect(GLOBE_MODE_GROUPS[0]!.ids).toEqual(["trader", "prediction"]);
    expect(GLOBE_MODE_GROUPS[1]!.ids).toEqual(["tactical", "observe"]);
    expect(GLOBE_MODE_IDS.map((id) => globeModeGroup(id))).toEqual(["finance", "finance", "physical", "physical"]);
    expect(GLOBE_MODE_HOTKEY_HINT).toBe("1 · 2 · 3 · 4");
  });

  it("2 예측 프리셋은 지도 위 분쟁·인프라 레이어를 한 겹도 올리지 않고 야경만 은은하게 남긴다", () => {
    const prediction = globeModePatch("prediction");
    expect(globeModeBasemap("prediction")).toBe("intel");
    // 지도 위를 덮는 레이어 — 전부 내린다
    for (const key of [
      "showAis",
      "showAirTraffic",
      "showMilitaryActivity",
      "showFactionColors",
      "showUkraineControl",
      "showClouds",
      "showMilitaryExercises",
      "showMilitaryWarningZones",
      "showLaunchHazards",
      "showLogisticsRisk",
      "showShippingLanes",
      "showStrategicInfra",
      "showLngTerminals",
      "showSanctionsEntities",
      "showArmsEmbargo",
      "showLogisticsStress",
      "showSubmarineCables",
      "showAlliedBlocs",
      "showConflictEvents",
      "showFirmsFires",
      "showGpsInterference",
      "showUkmtoIncidents",
      "showNeptun",
      "showTzevaAdom",
      "showEuropeDroneIncidents",
      "showWarZones",
      "showNuclearSubWatch",
      "showUsCarriers",
      "showMajorMilitaryOob",
    ] as const) {
      expect(prediction[key], key).toBe(false);
    }
    // 2027-01-01 — 매트 옵시디언 지도 위 ISS 야경은 은은하게 기본 ON(토글은 그대로)
    expect(prediction.showNightSide).toBe(true);
  });

  it("관측창은 인텔 다크 지도에 11개 핵심 범례(신호 3·네트워크 4·에너지 4)+댐·항모·훈련구역·사건 콜아웃을 켜고, 전술창은 전선·선박·군용기·훈련·탄착군을 켠다", () => {
    const observe = globeModePatch("observe");
    // 2026-12-27 필성 지시(「관측창엔 인프라랑 항모위치 훈련구역 사건 콜아웃 제외 안보이는걸로」, 「인텔모드 지도여야함」)
    expect(globeModeBasemap("observe")).toBe("intel");
    expect(GLOBE_MODES.observe.basemap).toBe("intel");
    // 2027-01-01 서브 탭 기본 = 「케이블·에너지」 — 4 인프라에 들어오면 이동체 점광(AIS 선박·항공기·군용기)과
    // 해상 항로를 내리고 네트워크·에너지 인프라(+초크포인트)만 깔끔하게 보여 준다
    expect(observe.showAis).toBe(false);
    expect(observe.showAisMilitary).toBe(false);
    expect(observe.showAisCommercial).toBe(false);
    expect(observe.showShippingLanes).toBe(false);
    expect(observe.showAirTraffic).toBe(false);
    expect(observe.showMilitaryActivity).toBe(false);
    expect(observe.showLogisticsRisk).toBe(true);
    // 정적 OSINT 시청 표시(항모 위치·핵잠·전군 편제)는 이동체 AIS 와 별개로 그대로 남는다
    expect(observe.showNuclearSubWatch).toBe(true);
    expect(observe.showMajorMilitaryOob).toBe(true);
    // 2027-01-01 — 매트 옵시디언 지도 위 ISS 야경(도시 불빛)은 밝기 35%로 은은하게 기본 ON.
    // 범례의 「야경」 토글이 showNightSide를 그대로 끄고 켠다.
    expect(observe.showNightSide).toBe(true);
    // ① 11개 핵심 범례 — 신호(2026-12-27 최종 시안 「지구본에 나오게 해」)
    expect(observe.showFirmsFires).toBe(true);
    expect(observe.showGpsInterference).toBe(true);
    // ② 네트워크 4 · 에너지 4 + 대형 댐
    expect(observe.showSubmarineCables).toBe(true);
    expect(observe.showOilPipelines).toBe(true);
    expect(observe.showGasPipelines).toBe(true);
    expect(observe.showSubseaPipelines).toBe(true);
    expect(observe.showLngTerminals).toBe(true);
    expect(observe.showOilRefineries).toBe(true);
    expect(observe.showDams).toBe(true);
    expect(observe.showAiDataCenters).toBe(true);
    expect(observe.showInternetExchanges).toBe(true);
    // Power Grid — GEM 발전소 8종(전 세계 실데이터)
    expect(observe.showGemCoalPlants).toBe(true);
    expect(observe.showGemOilGasPlants).toBe(true);
    expect(observe.showGemNuclear).toBe(true);
    expect(observe.showGemSolar).toBe(true);
    expect(observe.showGemWind).toBe(true);
    expect(observe.showGemHydro).toBe(true);
    expect(observe.showGemGeothermal).toBe(true);
    expect(observe.showGemBioenergy).toBe(true);
    // 항공모함 위치 · 훈련 구역·통제구역 · 사건 콜아웃
    expect(observe.showUsCarriers).toBe(true);
    expect(observe.showMilitaryExercises).toBe(true);
    expect(observe.showMilitaryWarningZones).toBe(true);
    expect(observe.showConflictEvents).toBe(true);
    // 2027-01-01 — 분리 전 「함께 보기」는 전술 해제 키(전선·진영·전쟁구역 등)를 여전히 내린 채다
    expect(observe.showWarZones).toBe(false);
    expect(observe.showEuropeDroneIncidents).toBe(false);
    expect(observe.showAlliedBlocs).toBe(false);
    expect(observe.showUkraineStrikesOnRussia).toBe(false);
    // 나머지 — 야경·경보·배경은 내린다
    expect(observe.showFactionColors).toBe(false);
    expect(observe.showUkraineControl).toBe(false);
    expect(observe.showClouds).toBe(false);
    expect(observe.showLaunchHazards).toBe(false);
    expect(observe.showNeptun).toBe(false);
    expect(observe.showUkmtoIncidents).toBe(false);
    expect(observe.showNavareaWarnings).toBe(false);
    expect(observe.showTzevaAdom).toBe(false);
    expect(observe.showCityLabels).toBe(false);
    expect(observe.showStrikeFlash).toBe(false);

    const tactical = globeModePatch("tactical");
    expect(tactical.showUkraineControl).toBe(true);
    expect(tactical.showAis).toBe(true);
    // 2026-12-27 「전술 글고 주요 함정들 보이기로」 — AIS 세부 필터를 프리셋에 명시(상한에서 밀려 꺼지지 않게)
    expect(tactical.showAisMilitary).toBe(true);
    expect(tactical.showAisCommercial).toBe(true);
    expect(tactical.showMilitaryActivity).toBe(true);
    expect(tactical.showMilitaryExercises).toBe(true);
    expect(tactical.showLaunchHazards).toBe(true);
    expect(tactical.showMilitaryWarningZones).toBe(true);
    expect(tactical.showUsCarriers).toBe(true);
    expect(tactical.showNuclearSubWatch).toBe(true);
    expect(tactical.showMajorMilitaryOob).toBe(true);
    // 전술창은 관측창에서 켜 둔 인프라 선·점을 내린다 (2026-12-27)
    expect(tactical.showSubmarineCables).toBe(false);
    expect(tactical.showShippingLanes).toBe(false);
    expect(tactical.showLngTerminals).toBe(false);
    // 2026-12-27 필성 지시 「진영이랑 전술 모두 기본적으로 진영이랑 전술 켜지도록 설정」 — 전술창은 진영색·진영 블록을 켜고 구름·민항기는 끈다
    expect(tactical.showFactionColors).toBe(true);
    expect(tactical.showAlliedBlocs).toBe(true);
    expect(tactical.showClouds).toBe(false);
    expect(tactical.showAirTraffic).toBe(false);
    // 2027-01-02 — 「빗금은 기본 꺼지도록」: 전쟁·교전 구역 빨간 빗금은 전황 프리셋에서 기본 OFF
    expect(tactical.showWarZones).toBe(false);
    expect(tactical.showConflictZones).toBe(false);
    // 2027-01-01 — 분쟁창도 매트 옵시디언 지도 위 ISS 야경을 은은하게 기본 ON
    expect(tactical.showNightSide).toBe(true);
    expect(tactical.showEuropeDroneIncidents).toBe(true);
    expect(tactical.showConflictEvents).toBe(true);
    expect(tactical.showFirmsFires).toBe(true);
    expect(tactical.showUkmtoIncidents).toBe(true);
    expect(tactical.showNeptun).toBe(true);
    expect(tactical.showTzevaAdom).toBe(true);
    // 2026-12-27 — 「러우전 실황 예멘-사우디 실황도 같이」: 우크라→러시아 본토 타격 + 전장 칩(기본 ON 13곳) 전부
    expect(tactical.showUkraineStrikesOnRussia).toBe(true);
    expect(tactical.showConflictTheaterUkraine).toBe(true);
    expect(tactical.showConflictTheaterYemen).toBe(true);
    expect(tactical.showConflictTheaterIran).toBe(true);
    expect(tactical.showConflictTheaterBlackSea).toBe(true);
    // 실데이터 없는 UCDP·레거시 미사일은 프리셋이 건드리지 않는다(실험실 유지)
    expect(Object.keys(tactical)).not.toContain("showUcdpEvents");
    expect(Object.keys(tactical)).not.toContain("showNorthKoreaMissileTests");
    expect(Object.keys(tactical)).not.toContain("showConflictTheaterCentralAsia");
    // 관측창·트레이더 프리셋은 바뀌지 않았다 — 전술 해제 키는 관측에서 OFF로 갈린다
    expect(observe.showWarZones).toBe(false);
    expect(observe.showConflictZones).toBe(false);
    expect(observe.showEuropeDroneIncidents).toBe(false);
    expect(observe.showAlliedBlocs).toBe(false);
    expect(observe.showUkraineStrikesOnRussia).toBe(false);

    // 트레이더(상황판)는 무거운 레이어·실시간 움직임을 새로 켜지 않는다 — 모조리 끈다
    const trader = globeModePatch("trader");
    expect(trader.showAis).toBe(false);
    expect(trader.showAirTraffic).toBe(false);
    expect(trader.showMilitaryActivity).toBe(false);
    expect(trader.showFactionColors).toBe(false);
    expect(trader.showUkraineControl).toBe(false);
    expect(trader.showClouds).toBe(false);
    expect(trader.showMilitaryExercises).toBe(false);
    expect(trader.showMilitaryWarningZones).toBe(false);
    expect(trader.showLaunchHazards).toBe(false);
    expect(trader.showLogisticsRisk).toBe(false);
    expect(trader.showShippingLanes).toBe(false);
    expect(trader.showStrategicInfra).toBe(false);
    expect(trader.showLngTerminals).toBe(false);
    expect(trader.showSanctionsEntities).toBe(false);
    expect(trader.showArmsEmbargo).toBe(false);
    expect(trader.showLogisticsStress).toBe(false);
    // 2027-01-01 — 보드가 지구본을 덮는 동안 야경(17MB)을 켜 두지 않는다
    expect(trader.showNightSide).toBe(false);
    // 관측 전용 등급 센서는 건드리지 않는다 — 전술로 돌아왔을 때 그대로 남는다
    expect(Object.keys(trader)).not.toContain("showGpsInterference");
    expect(Object.keys(trader)).not.toContain("showConflictEvents");
    expect(Object.keys(trader)).not.toContain("showFirmsFires");
    expect(Object.keys(trader)).not.toContain("showUkmtoIncidents");
    expect(Object.keys(trader)).not.toContain("showAlliedBlocs");
    // 전술 해제 키는 트레이더 프리셋이 건드리지 않는다
    expect(Object.keys(trader)).not.toContain("showWarZones");
    expect(Object.keys(trader)).not.toContain("showConflictZones");
    expect(Object.keys(trader)).not.toContain("showEuropeDroneIncidents");
    expect(Object.keys(trader)).not.toContain("showUkraineStrikesOnRussia");
    expect(Object.keys(trader)).not.toContain("showConflictTheaterYemen");
    expect(Object.keys(trader)).not.toContain("showConflictTheaterUkraine");
  });

  it("프리셋은 진영 모드 선택(factionMode)과 상관없는 키는 건드리지 않는다", () => {
    for (const id of GLOBE_MODE_IDS) {
      expect(Object.keys(globeModePatch(id))).not.toContain("factionMode");
      expect(Object.keys(globeModePatch(id))).not.toContain("labelLanguage");
    }
    const before = { ...DEFAULT_LAYER_PREFS, factionMode: "swing" as const };
    const after = applyGlobeMode(before, "trader");
    expect(after.factionMode).toBe("swing");
    expect(after.labelLanguage).toBe(before.labelLanguage);
  });

  it("applyGlobeMode는 프리셋 키만 바꾸고 나머지 값은 그대로 둔다", () => {
    // 어느 프리셋도 건드리지 않는 키(지도 레이어가 아닌 회랑 텍스트 토글)는 그대로 남는다
    const before: LayerPrefs = {
      ...DEFAULT_LAYER_PREFS,
      showAxisNetwork: true,
      showStrategicCorridors: true,
      showBriTradeConnectivity: true,
    };
    for (const id of GLOBE_MODE_IDS) {
      const after = applyGlobeMode(before, id);
      expect(after.showStrategicCorridors).toBe(true);
      expect(after.showBriTradeConnectivity).toBe(true);
      for (const [key, value] of Object.entries(globeModePatch(id))) {
        expect(after[key as keyof LayerPrefs]).toBe(value);
      }
      expect(matchesGlobeMode(after, id)).toBe(true);
      expect(detectGlobeMode(after)).toBe(id);
    }
  });

  it("한 프리셋에 맞는 상태는 다른 프리셋에 맞지 않는다", () => {
    for (const id of GLOBE_MODE_IDS) {
      const state = applyGlobeMode(DEFAULT_LAYER_PREFS, id);
      for (const other of GLOBE_MODE_IDS) {
        if (other === id) continue;
        expect(matchesGlobeMode(state, other)).toBe(false);
      }
    }
  });

  it("프리셋이 아닌 상태(직접 맞춘 레이어)는 null", () => {
    expect(detectGlobeMode({ ...DEFAULT_LAYER_PREFS, showClouds: true })).toBeNull();
    const tactical = applyGlobeMode(DEFAULT_LAYER_PREFS, "tactical");
    expect(detectGlobeMode({ ...tactical, showClouds: true })).toBeNull();
  });
});

describe("키보드 1 / 2 / 3 / 4 단축키", () => {
  it("1 · 2 · 3 · 4를 각각 시장 · 예측 · 전황 · 인프라로 옮긴다", () => {
    expect(globeModeForHotkey({ key: "1", code: "Digit1" })).toBe("trader");
    expect(globeModeForHotkey({ key: "2", code: "Digit2" })).toBe("prediction");
    expect(globeModeForHotkey({ key: "3", code: "Digit3" })).toBe("tactical");
    expect(globeModeForHotkey({ key: "4", code: "Digit4" })).toBe("observe");
    expect(globeModeForHotkey({ code: "Numpad1" })).toBe("trader");
    expect(globeModeForHotkey({ code: "Numpad2" })).toBe("prediction");
    expect(globeModeForHotkey({ code: "Numpad3" })).toBe("tactical");
    expect(globeModeForHotkey({ code: "Numpad4" })).toBe("observe");
    // 한글 자판 등으로 key가 달라도 물리 키(code)로 같은 모드
    expect(globeModeForHotkey({ key: "ㅁ", code: "Digit2" })).toBe("prediction");
    expect(globeModeForHotkey({ key: "ㅇ", code: "Digit4" })).toBe("observe");
  });

  it("다른 키·수정키 조합·반복 입력·조합 중 입력·이미 처리된 키는 받지 않는다", () => {
    expect(globeModeForHotkey({ key: "5", code: "Digit5" })).toBeNull();
    expect(globeModeForHotkey({ key: "q", code: "KeyQ" })).toBeNull();
    expect(globeModeForHotkey({ key: "1", code: "Digit1", ctrlKey: true })).toBeNull();
    expect(globeModeForHotkey({ key: "1", code: "Digit1", metaKey: true })).toBeNull();
    expect(globeModeForHotkey({ key: "2", code: "Digit2", altKey: true })).toBeNull();
    expect(globeModeForHotkey({ key: "2", code: "Digit2", repeat: true })).toBeNull();
    expect(globeModeForHotkey({ key: "3", code: "Digit3", isComposing: true })).toBeNull();
    expect(globeModeForHotkey({ key: "3", code: "Digit3", defaultPrevented: true })).toBeNull();
  });

  it("입력창·텍스트 영역·contentEditable에 포커스가 있으면 무시한다", () => {
    const plain = fakeElement();
    const input = fakeElement({ matches: true });
    const editable = fakeElement({ contentEditable: true });
    expect(globeModeHotkeyFromEvent({ key: "2", code: "Digit2" }, plain, plain)).toBe("prediction");
    expect(globeModeHotkeyFromEvent({ key: "2", code: "Digit2" }, input, plain)).toBeNull();
    expect(globeModeHotkeyFromEvent({ key: "2", code: "Digit2" }, plain, input)).toBeNull();
    expect(globeModeHotkeyFromEvent({ key: "1", code: "Digit1" }, editable, editable)).toBeNull();
  });
});

describe("드롭다운 열림/닫힘 판정", () => {
  it("Esc 키만 닫는다", () => {
    expect(isModeDropdownEscapeKey({ key: "Escape" })).toBe(true);
    expect(isModeDropdownEscapeKey({ key: "Enter" })).toBe(false);
    expect(isModeDropdownEscapeKey({ key: "1" })).toBe(false);
  });

  it("바깥을 누르면 닫고, 안쪽(버튼·팝오버·토스트)을 누르면 닫지 않는다", () => {
    const root = { contains: (node: unknown) => node === "inside" || node === root };
    expect(isOutsideModeDropdown("inside", root)).toBe(false);
    expect(isOutsideModeDropdown(root, root)).toBe(false);
    expect(isOutsideModeDropdown("outside", root)).toBe(true);
    // 루트가 아직 없거나 대상이 없으면 닫지 않는다
    expect(isOutsideModeDropdown("outside", null)).toBe(false);
    expect(isOutsideModeDropdown(null, root)).toBe(false);
  });
});

describe("KO / EN 라벨", () => {
  it("모든 모드에 한국어·영어 이름 · 꼬리표 · 설명 · 토스트가 있다", () => {
    for (const id of GLOBE_MODE_IDS) {
      for (const lang of ["ko", "en"] as const) {
        expect(globeModeLabel(id, lang).length).toBeGreaterThan(0);
        expect(globeModeTag(id, lang).length).toBeGreaterThan(0);
        expect(globeModeDesc(id, lang).length).toBeGreaterThan(0);
        expect(globeModeToast(id, lang).length).toBeGreaterThan(0);
      }
      expect(globeModeLabel(id, "ko")).not.toBe(globeModeLabel(id, "en"));
      expect(globeModeDesc(id, "ko")).not.toBe(globeModeDesc(id, "en"));
    }
    expect(globeModeLabel("observe", "ko")).toBe("인프라");
    expect(globeModeLabel("tactical", "ko")).toBe("전황");
    expect(globeModeLabel("trader", "ko")).toBe("시장");
    expect(globeModeLabel("prediction", "ko")).toBe("예측");
    expect(globeModeLabel("observe", "en")).toBe("Infra");
    expect(globeModeLabel("tactical", "en")).toBe("Conflict");
    expect(globeModeLabel("trader", "en")).toBe("Markets");
    expect(globeModeLabel("prediction", "en")).toBe("Prediction");
    expect(globeModeToast("tactical", "ko")).toContain("전황");
    expect(globeModeToast("tactical", "ko")).toContain("UKMTO");
  });

  it("영어 라벨과 토스트에는 한글이 없다", () => {
    for (const id of GLOBE_MODE_IDS) {
      const en = [
        globeModeLabel(id, "en"),
        globeModeTag(id, "en"),
        globeModeDesc(id, "en"),
        globeModeToast(id, "en"),
      ].join(" ");
      expect(en).not.toMatch(/[가-힣]/);
    }
  });
});

describe("핵심 선행 신호 → 모드·레이어 권장", () => {
  it("GPS 재밍 신호는 인프라 모드와 GPS 재밍 레이어를 권한다", () => {
    const rec = recommendModeForSignal({
      kind: "physical",
      text: "물리 이상치 ×3.6 · 원인 미확인 · 물리 신호 급증 — 페르시아만 GPS 재밍",
    });
    expect(rec?.mode).toBe("observe");
    expect(rec?.reason).toBe("gps-jam");
    expect(rec?.enable).toContain("showGpsInterference");
  });

  it("해협 · 에너지 신호는 인프라 모드와 해협 · 에너지 레이어를 권한다", () => {
    const chokepoint = recommendModeForSignal({ kind: "chokepoint", text: "호르무즈 통항 −23.5%" });
    expect(chokepoint?.mode).toBe("observe");
    expect(chokepoint?.enable).toEqual(["showLogisticsRisk", "showShippingLanes"]);

    const energy = recommendModeForSignal({ kind: "energy", text: "우크라이나 정유소 가동 중단" });
    expect(energy?.mode).toBe("observe");
    expect(energy?.enable).toEqual(["showStrategicInfra", "showLngTerminals"]);

    // 트레이더 트리거 「선사 우회·운항 중단」도 해협 규칙에 걸린다
    const trigger = recommendModeForSignal({ kind: "trigger", text: "활성 트레이더 트리거 2건 · 선사 우회·운항 중단" });
    expect(trigger?.reason).toBe("chokepoint");
    expect(trigger?.mode).toBe("observe");
  });

  it("전선 · 훈련 · 탄착 · 선박 · 군용기 낱말은 전술 모드의 해당 레이어를 권한다", () => {
    expect(recommendModeForSignal({ kind: "frontline", text: "우크라이나 전선 속보" })?.enable).toContain("showUkraineControl");
    expect(recommendModeForSignal({ kind: "physical", text: "발트해 해군 훈련 급증" })?.enable).toContain("showMilitaryExercises");
    expect(recommendModeForSignal({ kind: "physical", text: "미사일 발사체 탄착 위험구역" })?.enable).toContain("showLaunchHazards");
    expect(recommendModeForSignal({ kind: "physical", text: "유조선 AIS 항적 급감" })?.enable).toContain("showAis");
    expect(recommendModeForSignal({ kind: "physical", text: "군용기 출격 급증" })?.enable).toContain("showMilitaryActivity");
  });

  it("예측시장 신호는 예측 모드를, 거시 신호는 시장 모드를 권하고 켤 레이어는 없다", () => {
    const prediction = recommendModeForSignal({ kind: "prediction", text: "Polymarket +8% · 이란 제재 확률" });
    expect(prediction?.mode).toBe("prediction");
    expect(prediction?.enable).toEqual([]);
    expect(recommendModeForSignal({ kind: "treasury", text: "미 국채 입찰 수요" })?.mode).toBe("trader");
  });

  it("맞는 규칙이 없거나 공식 원문(dispatch) 신호면 null", () => {
    expect(recommendModeForSignal({ kind: "physical", text: "알 수 없는 급증" })).toBeNull();
    expect(recommendModeForSignal({ kind: "dispatch", text: "우크라이나 전선 관련 공식 문서" })).toBeNull();
    expect(recommendModeForSignal(null)).toBeNull();
  });

  it("missingSignalLayers는 이미 켜진 레이어를 빼고 꺼진 것만 고른다", () => {
    const rec = recommendModeForSignal({ kind: "chokepoint", text: "호르무즈 통항" })!;
    expect(missingSignalLayers({ ...DEFAULT_LAYER_PREFS, showLogisticsRisk: false, showShippingLanes: false }, rec)).toEqual([
      "showLogisticsRisk",
      "showShippingLanes",
    ]);
    expect(missingSignalLayers({ ...DEFAULT_LAYER_PREFS, showLogisticsRisk: true, showShippingLanes: false }, rec)).toEqual([
      "showShippingLanes",
    ]);
    expect(missingSignalLayers({ ...DEFAULT_LAYER_PREFS, showLogisticsRisk: true, showShippingLanes: true }, rec)).toEqual([]);
  });
});

describe("1줄 토스트 문구 저장소", () => {
  beforeEach(() => {
    resetGlobeModeNotice();
  });

  it("문구를 밀어 넣으면 번호가 오르고, 구독자에게 알린다", () => {
    let calls = 0;
    const off = subscribeGlobeModeNotice(() => {
      calls += 1;
    });
    expect(getGlobeModeNotice()).toBeNull();
    const first = pushGlobeModeNotice({ ko: "전술 모드", en: "Tactical mode" });
    expect(first.id).toBeGreaterThan(0);
    expect(getGlobeModeNotice()).toEqual(first);
    const second = pushGlobeModeNotice({ ko: "트레이더 상황판", en: "Trader situation board" });
    expect(second.id).toBeGreaterThan(first.id);
    expect(calls).toBe(2);
    off();
  });

  it("id가 같은 문구만 지운다 — 늦게 끝난 타이머가 새 문구를 지우지 않는다", () => {
    const first = pushGlobeModeNotice({ ko: "a", en: "a" });
    const second = pushGlobeModeNotice({ ko: "b", en: "b" });
    dismissGlobeModeNotice(first.id);
    expect(getGlobeModeNotice()?.id).toBe(second.id);
    dismissGlobeModeNotice(second.id);
    expect(getGlobeModeNotice()).toBeNull();
    // id 없이 지우면 지금 문구가 지워진다
    pushGlobeModeNotice({ ko: "c", en: "c" });
    dismissGlobeModeNotice();
    expect(getGlobeModeNotice()).toBeNull();
  });

  it("서버 스냅숏은 항상 null이다", () => {
    expect(getServerGlobeModeNotice()).toBeNull();
  });
});
