import { describe, expect, it } from "vitest";
import { classifyNavalReport, detectReportCountry } from "@/lib/maritime/navalReports";

/**
 * 실제 2026-12-12 RSS 응답에서 가져온 제목 — 지어낸 예시가 아니다.
 * (Google News 질의: "해군" 훈련, 해경 나포·충돌, JMSDF, NATO naval 등)
 */
const REAL = {
  cnCoastGuard: "중국·필리핀, 남중국해서 또 해상 충돌…中해경 물대포 발사",
  cnJapanBoat: "中 해경, 센카쿠서 이틀간 日 어선 퇴거 조치…16시간 대치",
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
