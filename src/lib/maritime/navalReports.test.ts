import { describe, expect, it } from "vitest";
import {
  classifyNavalReport,
  detectReportCountry,
  locateNavalArea,
} from "@/lib/maritime/navalReports";

/**
 * 실제 2026-12-12 RSS 응답에서 가져온 제목 — 지어낸 예시가 아니다.
 * (Google News 질의: "해군" 훈련, 해경 나포·충돌, JMSDF, NATO naval 등)
 */
const REAL = {
  cnCoastGuard: "중국·필리핀, 남중국해서 또 해상 충돌…中해경 물대포 발사",
  cnJapanBoat: "中 해경, 센카쿠서 이틀간 日 어선 퇴거 조치…16시간 대치",
  cnPatrol: "中国海警舰艇编队12月7日在我钓鱼岛及其附属岛屿领海内维权巡航",
  cnLiveFire: "中国海军在南海举行实弹演习",
  cnTheaterDrill: "解放军东部战区在台海周边开展联合演习",
  cnCarrier: "中国海军山东舰航母编队赴西太平洋训练",
  cnShipsTracked: "9 Chinese ships tracked around Taiwan",
  cnCuttersSpar: "Chinese, Philippine Cutters Spar in Luzon Strait Dispute",
  cnExpel: "China Coast Guard Expels Japanese Fishing Boat from Disputed Waters",
  cnProcurement: "中国海军新型驱逐舰下水",
  cnAirshow: "PLA Navy Marine Corps stages combat demonstration at Airshow China",
  jpMixedChars: "軍は台湾海峡で中国海軍の艦艇を監視",
  ruBalticExercise: "На Балтийском флоте прошло плановое учение по противоподводно-диверсионной обороне",
  ruBlackSea: "Фрегат Черноморского флота вышел в море на учения",
  ruPacificVisit: "Отряд Тихоокеанского флота прибыл во Вьетнам",
  ruProcurement: "Россия спустила на воду новый фрегат для ВМФ",
  natoSnmg: "NATO SNMG1 conducts exercise in the Baltic Sea",
  natoSentry: "NATO Baltic Sentry patrols Baltic Sea after cable damage",
  natoBaltops: "BALTOPS 2026 begins in the Baltic Sea",
  natoMemberFirst: "Royal Navy frigate joins NATO Baltic Sentry patrol in the Baltic Sea",
  krCruise: "해군 순항훈련 한산도함, 칠레 발파라이소항 입항",
  krFireDrill: "해군1함대, 동해소방서와 함정 화재 합동 소방훈련",
  krBootcamp: "해군교육사, 해군병 731기 ‘5주간의 기초군사훈련’ 돌입",
  jpMissile: "JMSDF Tests Type 25 SSM Cruise Missile From JS Asuka",
  natoDeploy:
    "The frigate Blas de Lezo returns to Ferrol after two and a half months deployed with NATO",
  norwayFrigate: "Norwegian frigate participates in exercise off the coast of the United States",
  usCarrier: "Carrier USS George Washington Drills Near Japan Following Middle East Deployment",
  ruCommentary: "러시아 해군은 새로운 전쟁 조건에 적응하지 못함 – 터키 전문가",
  brRescue: "브라질 해군, 리우그란두술 앞바다에서 어선 침몰 후 10명 구출",
  clExport: "한화오션, 칠레 해군 현대화 정조준…호위함·잠수함 수출 승부수",
};

describe("classifyNavalReport / detectReportCountry — real headlines", () => {
  it("reads a coast guard clash as a standoff with China named first", () => {
    const verdict = classifyNavalReport(REAL.cnCoastGuard);
    expect(verdict).toMatchObject({ naval: true, kind: "maritime-standoff" });
    expect(detectReportCountry(REAL.cnCoastGuard)).toBe("CN");
  });

  it("reads a port call during a training cruise as ROK navy movement", () => {
    const verdict = classifyNavalReport(REAL.krCruise);
    expect(verdict.naval).toBe(true);
    expect(detectReportCountry(REAL.krCruise)).toBe("KR");
  });

  it("reads a Japanese missile test from a JMSDF ship", () => {
    expect(classifyNavalReport(REAL.jpMissile)).toMatchObject({
      naval: true,
      kind: "missile-test",
    });
    expect(detectReportCountry(REAL.jpMissile)).toBe("JP");
  });

  it("reads a NATO deployment even when the ship is Spanish", () => {
    const verdict = classifyNavalReport(REAL.natoDeploy);
    expect(verdict).toMatchObject({ naval: true, kind: "fleet-movement" });
    expect(detectReportCountry(REAL.natoDeploy)).toBe("NATO");
  });

  it("reads a carrier drill near Japan as US", () => {
    expect(classifyNavalReport(REAL.usCarrier)).toMatchObject({ naval: true });
    expect(detectReportCountry(REAL.usCarrier)).toBe("US");
  });

  it("puts a Norwegian frigate under Norway, not the United States or NATO", () => {
    expect(detectReportCountry(REAL.norwayFrigate)).toBe("NO");
  });

  it("drops procurement, boot camp, rescue and commentary", () => {
    expect(classifyNavalReport(REAL.clExport).naval).toBe(false);
    expect(classifyNavalReport(REAL.krBootcamp).naval).toBe(false);
    expect(classifyNavalReport(REAL.brRescue).naval).toBe(false);
    expect(classifyNavalReport(REAL.ruCommentary).naval).toBe(false);
  });

  it("drops a shipboard fire drill with the fire service", () => {
    expect(classifyNavalReport(REAL.krFireDrill).naval).toBe(false);
  });

  it("does not invent a country when no navy is named", () => {
    expect(detectReportCountry("Naval exercise held in the Baltic Sea this week")).toBeNull();
  });

  it("reads individual navies instead of dropping them into OTHER", () => {
    expect(
      detectReportCountry("Royal Navy frigate shadows Russian warship in the English Channel"),
    ).toBe("GB");
    expect(detectReportCountry("Iran's IRGC navy seizes a tanker in the Strait of Hormuz")).toBe(
      "IR",
    );
    expect(
      detectReportCountry("Taiwan Coast Guard uses water cannon against Chinese fishing boats"),
    ).toBe("TW");
    expect(
      detectReportCountry("Philippine Coast Guard condemns water cannon attack in South China Sea"),
    ).toBe("PH");
    expect(detectReportCountry("Australian navy frigate deploys to the South China Sea")).toBe("AU");
  });

  it("reads navy names written in their own language", () => {
    expect(detectReportCountry("Marinha do Brasil realiza exercício naval na costa do Rio")).toBe(
      "BR",
    );
    expect(detectReportCountry("海上自衛隊の護衛艦が東シナ海で訓練")).toBe("JP");
    expect(detectReportCountry("TNI AL gelar latihan tempur di Laut Natuna")).toBe("ID");
    expect(detectReportCountry("Marine nationale : la frégate déployée en Méditerranée")).toBe(
      "FR",
    );
    expect(detectReportCountry("Armada Española despliega una fragata en el Mediterráneo")).toBe(
      "ES",
    );
  });

  it("classifies native-language headlines as naval activity", () => {
    expect(classifyNavalReport("海上自衛隊の護衛艦が東シナ海で訓練")).toMatchObject({
      naval: true,
      kind: "naval-exercise",
    });
    expect(classifyNavalReport("TNI AL gelar latihan tempur di Laut Natuna").naval).toBe(true);
  });
});

describe("Chinese-language naval reports", () => {
  it("reads a coast guard patrol around the Diaoyu islands", () => {
    expect(classifyNavalReport(REAL.cnPatrol)).toMatchObject({
      naval: true,
      kind: "fleet-movement",
    });
    expect(detectReportCountry(REAL.cnPatrol)).toBe("CN");
    expect(locateNavalArea([REAL.cnPatrol])?.label).toBe("East China Sea");
  });

  it("reads a live-fire drill in the South China Sea", () => {
    expect(classifyNavalReport(REAL.cnLiveFire)).toMatchObject({
      naval: true,
      kind: "live-firing",
    });
    expect(detectReportCountry(REAL.cnLiveFire)).toBe("CN");
    expect(locateNavalArea([REAL.cnLiveFire])?.label).toBe("South China Sea");
  });

  it("reads a theater command exercise around Taiwan and puts it in the strait", () => {
    expect(classifyNavalReport(REAL.cnTheaterDrill)).toMatchObject({
      naval: true,
      kind: "naval-exercise",
    });
    expect(detectReportCountry(REAL.cnTheaterDrill)).toBe("CN");
    expect(locateNavalArea([REAL.cnTheaterDrill])?.label).toBe("Taiwan Strait");
  });

  it("reads a carrier group training cruise as Western Pacific", () => {
    expect(classifyNavalReport(REAL.cnCarrier)).toMatchObject({
      naval: true,
      kind: "carrier-deployment",
    });
    expect(locateNavalArea([REAL.cnCarrier])).toMatchObject({ lat: 20, lng: 140 });
  });

  it("reads Taiwan's daily count of Chinese ships as China", () => {
    expect(classifyNavalReport(REAL.cnShipsTracked).naval).toBe(true);
    expect(detectReportCountry(REAL.cnShipsTracked)).toBe("CN");
  });

  it("reads cutter sparring, an expulsion and a fishing-boat eviction as standoffs", () => {
    expect(classifyNavalReport(REAL.cnCuttersSpar)).toMatchObject({
      naval: true,
      kind: "maritime-standoff",
    });
    expect(detectReportCountry(REAL.cnCuttersSpar)).toBe("CN");
    expect(classifyNavalReport(REAL.cnJapanBoat)).toMatchObject({
      naval: true,
      kind: "maritime-standoff",
    });
    expect(detectReportCountry(REAL.cnJapanBoat)).toBe("CN");
    expect(classifyNavalReport(REAL.cnExpel)).toMatchObject({
      naval: true,
      kind: "maritime-standoff",
    });
  });

  it("drops a launch ceremony and an airshow display", () => {
    expect(classifyNavalReport(REAL.cnProcurement).naval).toBe(false);
    expect(classifyNavalReport(REAL.cnAirshow).naval).toBe(false);
  });

  it("reads a Japanese-language report on the Chinese navy", () => {
    expect(classifyNavalReport(REAL.jpMixedChars).naval).toBe(true);
    expect(detectReportCountry(REAL.jpMixedChars)).toBe("CN");
  });
});

describe("Russian-language naval reports", () => {
  it("reads a Baltic Fleet exercise and places it in the Baltic Sea", () => {
    expect(classifyNavalReport(REAL.ruBalticExercise)).toMatchObject({
      naval: true,
      kind: "naval-exercise",
    });
    expect(detectReportCountry(REAL.ruBalticExercise)).toBe("RU");
    expect(locateNavalArea([REAL.ruBalticExercise])?.label).toBe("Baltic Sea");
  });

  it("reads a Black Sea Fleet frigate sailing out for drills", () => {
    expect(classifyNavalReport(REAL.ruBlackSea)).toMatchObject({
      naval: true,
      kind: "naval-exercise",
    });
    expect(detectReportCountry(REAL.ruBlackSea)).toBe("RU");
    expect(locateNavalArea([REAL.ruBlackSea])?.label).toBe("Black Sea");
  });

  it("reads a Pacific Fleet detachment arriving in Vietnam", () => {
    expect(classifyNavalReport(REAL.ruPacificVisit)).toMatchObject({
      naval: true,
      kind: "fleet-movement",
    });
    expect(detectReportCountry(REAL.ruPacificVisit)).toBe("RU");
  });

  it("drops a new frigate entering service", () => {
    expect(classifyNavalReport(REAL.ruProcurement).naval).toBe(false);
  });
});

describe("NATO-led maritime activity", () => {
  it("reads a standing NATO group exercise and a Baltic Sentry patrol as NATO", () => {
    expect(classifyNavalReport(REAL.natoSnmg)).toMatchObject({
      naval: true,
      kind: "naval-exercise",
    });
    expect(detectReportCountry(REAL.natoSnmg)).toBe("NATO");
    expect(classifyNavalReport(REAL.natoSentry).naval).toBe(true);
    expect(detectReportCountry(REAL.natoSentry)).toBe("NATO");
    expect(detectReportCountry(REAL.natoBaltops)).toBe("NATO");
  });

  it("keeps a member navy that took part under its own flag", () => {
    expect(classifyNavalReport(REAL.natoMemberFirst).naval).toBe(true);
    expect(detectReportCountry(REAL.natoMemberFirst)).toBe("GB");
  });
});

/** 아래 문장은 규칙을 시험하려고 직접 쓴 예문이다. 실제 보도 제목이 아니다. */
describe("대만군·해순서 보도", () => {
  it("reads Taiwan's own navy and coast guard in English and Chinese", () => {
    expect(detectReportCountry("Taiwan navy frigate conducts live-fire drill off Penghu")).toBe("TW");
    expect(detectReportCountry("ROCS Ming Chuan sails through the Taiwan Strait")).toBe("TW");
    expect(detectReportCountry("海巡署艦艇在東沙海域驅離中國海警船")).toBe("TW");
    expect(detectReportCountry("中華民國海軍敦睦艦隊啟航")).toBe("TW");
    expect(detectReportCountry("대만 해순서, 둥사군도 인근에서 중국 해경선 퇴거 조치")).toBe("TW");
  });

  it("keeps PLA activity around Taiwan with China", () => {
    expect(detectReportCountry("Taiwan reports PLA Navy warships near the median line")).toBe("CN");
  });

  it("counts a Taiwan coast guard headline as naval activity", () => {
    expect(classifyNavalReport("海巡署艦艇在東沙海域驅離中國海警船").naval).toBe(true);
  });
});

describe("대만 번체 보도", () => {
  const taiwan = (t: string) => ({ verdict: classifyNavalReport(t), country: detectReportCountry(t) });

  it("대만 매체가 쓰는 낱말(巡防艦·潛艦·操演·編隊·護航·巡邏)을 활동으로 읽는다", () => {
    for (const t of [
      "國軍巡防艦監控共艦 通過台灣海峽",
      "海鯤號潛艦展開海上測試",
      "海軍操演 敦睦艦隊離港",
      "海巡署編隊巡邏東沙 護航漁船",
      "台灣海軍艦艇 巡弋 台灣海峽",
    ]) {
      expect(classifyNavalReport(t).naval, t).toBe(true);
    }
  });

  it("주체가 대만 쪽인 번체 제목은 TW 로 읽는다", () => {
    expect(taiwan("海軍敦睦艦隊啟航 前往友邦訪問").country).toBe("TW");
    expect(taiwan("國軍巡防艦監控共艦 通過台灣海峽").country).toBe("TW");
    expect(taiwan("海軍成功級艦艇赴外海操演").country).toBe("TW");
    // 「海軍」만 적혀도 같은 제목에 대만 지명·국군이 있으면 대만 해군이다
    expect(taiwan("海軍艦艇在台灣海峽實彈射擊演訓").country).toBe("TW");
  });

  it("다른 나라 해군은 대만으로 읽지 않는다", () => {
    expect(taiwan("解放軍海軍艦艇通過台灣海峽").country).toBe("CN");
    expect(taiwan("美國海軍驅逐艦通過台灣海峽").country).not.toBe("TW");
    expect(taiwan("日本海上自衛隊與美國海軍在台灣海峽演習").country).not.toBe("TW");
  });

  it("도입·건조 기사는 번체여도 활동이 아니다", () => {
    expect(classifyNavalReport("海軍採購新型巡防艦 編列預算").naval).toBe(false);
  });
});

/** 2026-12-29 — fleet·carrier·cutter 단독 주체와 «what … signals» 분석 제외 보강 */
describe("단독 주체·분석 제목 오탐 차단", () => {
  it("«shadow fleet»·일반 carrier·bare cutter는 해군 주체가 아니다", () => {
    expect(classifyNavalReport("Russian shadow fleet tankers operate in the Baltic Sea").naval).toBe(false);
    expect(classifyNavalReport("Shipping carrier operates new route from Busan").naval).toBe(false);
    expect(classifyNavalReport("Cutters operate in the northern waters").naval).toBe(false);
    expect(classifyNavalReport("Fleet deploys across the harbour").naval).toBe(false);
  });

  it("수식어가 붙은 carrier·fleet는 그대로 해군 활동이다", () => {
    expect(classifyNavalReport("Carrier strike group deploys to the Western Pacific")).toMatchObject({
      naval: true,
    });
    expect(classifyNavalReport("Aircraft carrier USS Gerald R. Ford arrives in Naples")).toMatchObject({
      naval: true,
    });
    expect(classifyNavalReport("US carrier USS Nimitz arrives in Busan").naval).toBe(true);
    expect(classifyNavalReport("Russian Pacific Fleet frigate conducts live-fire drill").naval).toBe(true);
    expect(classifyNavalReport("Philippine cutters patrol disputed waters").naval).toBe(true);
  });

  it("«what … signals/shows» 분석 제목은 활동이 아니다", () => {
    expect(classifyNavalReport("What China's naval drills signal for Taiwan").naval).toBe(false);
    expect(classifyNavalReport("What China's new destroyer shows about its navy").naval).toBe(false);
    expect(classifyNavalReport("China's navy drills analyze Taiwan contingency").naval).toBe(false);
    expect(classifyNavalReport("중국 해군 훈련이 대만에 주는 어떤 의미").naval).toBe(false);
  });
});
