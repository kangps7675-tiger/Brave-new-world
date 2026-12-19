import { describe, expect, it } from "vitest";
import {
  buildChinaWatch,
  cableZoneAisWatch,
  chinaBriefingLine,
  chinaCyberAdvisoryText,
  chinaDualUseEvasionText,
  chinaGrayZoneText,
  chinaInfluenceOpsText,
  chinaInternalStrainText,
  chinaArcticFishingText,
  chinaTechTheftText,
  chinaWatchContexts,
  ferryRoroAisWatch,
  isChinaExportControlText,
  isChinaReconCallsign,
  lngTerminalAisWatch,
  lopNurShallowQuake,
  reconAircraftNearChina,
  chinaSpaceTrackText,
} from "./chinaOsintWatch";

describe("chinaWatchContexts", () => {
  it("핑탄·푸저우 좌표에서 대만해협 맥락을 잡는다", () => {
    const c = chinaWatchContexts({ lat: 25.55, lng: 119.78 });
    expect(c.length).toBeGreaterThan(0);
    expect(c[0]!.place.id).toBe("cn-pingtan");
    expect(c[0]!.line.ko).toContain("직접 인과는 미확인");
    expect(c[0]!.line.en).toContain("unconfirmed");
  });

  it("로프누르 좌표에서 핵실험장 맥락을 잡는다", () => {
    const c = chinaWatchContexts({ lat: 40.2, lng: 90.6 });
    expect(c.some((x) => x.place.id === "cn-lop-nur")).toBe(true);
    expect(c.find((x) => x.place.id === "cn-lop-nur")!.group).toBe("nuclear-test");
  });

  it("제목만으로도 거점을 잡는다", () => {
    const c = chinaWatchContexts({ text: "Missile test near Yumen silo field" });
    expect(c[0]!.place.id).toBe("cn-yumen-silo");
    expect(c[0]!.via).toBe("text");
  });

  it("무관한 좌표·제목이면 비운다", () => {
    expect(chinaWatchContexts({ lat: 48.5, lng: 2.3, text: "Paris protest" })).toEqual([]);
  });
});

describe("특화 감시", () => {
  it("로프누르 반경 0~5km 얕은 지진만 잡는다", () => {
    const shallow = lopNurShallowQuake(
      [{ id: "q1", mag: 2.8, depthKm: 3.1, at: 1, lat: 40.4, lng: 90.8, place: "Lop Nur", url: null, type: "earthquake" }],
      { lat: 40.4, lng: 90.8 },
    );
    expect(shallow).not.toBeNull();
    expect(shallow!.line.ko).toContain("직접 인과는 미확인");
    const deep = lopNurShallowQuake(
      [{ id: "q2", mag: 4.1, depthKm: 18, at: 1, lat: 40.4, lng: 90.8, place: "Lop Nur", url: null, type: "earthquake" }],
      { lat: 40.4, lng: 90.8 },
    );
    expect(deep).toBeNull();
    // 멀리 떨어진 지진은 무시
    expect(lopNurShallowQuake(
      [{ id: "q3", mag: 3, depthKm: 2, at: 1, lat: 35, lng: 100, place: null, url: null, type: null }],
      { lat: 35, lng: 100 },
    )).toBeNull();
  });

  it("타이중 LNG 터미널 주변 AIS(저속 포함)를 센다", () => {
    const hits = lngTerminalAisWatch(
      [
        { lat: 24.3, lng: 120.5, speedOverGround: 0.4, shipName: "A", mmsi: "1" },
        { lat: 24.4, lng: 120.6, speedOverGround: 12, shipName: "B", mmsi: "2" },
      ],
      { lat: 24.295, lng: 120.491 },
    );
    expect(hits.length).toBe(1);
    expect(hits[0]!.total).toBe(2);
    expect(hits[0]!.slow).toBe(1);
  });

  it("마쭈 케이블 구간 AIS를 잡는다", () => {
    const hits = cableZoneAisWatch(
      [{ lat: 26.16, lng: 119.93, speedOverGround: 0.8, shipName: "X", mmsi: "9" }],
      { text: "Matsu subsea cable cut reported" },
    );
    expect(hits.length).toBe(1);
    expect(hits[0]!.placeId).toBe("tw-matsu-cable");
  });

  it("정찰기 호출부호를 가리고 거점 반경 집결을 센다", () => {
    expect(isChinaReconCallsign("RC135V")).toBe(true);
    expect(isChinaReconCallsign("P8A123")).toBe(true);
    expect(isChinaReconCallsign("KAL123")).toBe(false);
    const hits = reconAircraftNearChina(
      [
        { lat: 25.6, lng: 119.9, callsign: "RC135" },
        { lat: 25.7, lng: 119.9, callsign: "P8A" },
        { lat: 25.8, lng: 119.9, callsign: "KAL1" },
      ],
      { lat: 25.547, lng: 119.777 },
    );
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0]!.count).toBe(2);
  });

  it("푸젠·보하이 여객/Ro-Ro선 집결을 센다", () => {
    const hits = ferryRoroAisWatch([
      { lat: 25.0, lng: 119.0, speedOverGround: 1, shipType: 60, shipName: "F", mmsi: "1" },
      { lat: 38.8, lng: 120.5, speedOverGround: 0.5, shipType: 70, shipName: "B", mmsi: "2" },
    ]);
    expect(hits.map((h) => h.zone).sort()).toEqual(["bohai", "fujian"]);
  });
});

describe("추가 텍스트 축", () => {
  it("사이버 침투(V olt Typhoon·Salt Typhoon·APT40)는 권고 문맥일 때만", () => {
    expect(chinaCyberAdvisoryText("CISA advisory on Volt Typhoon targeting telecom")!.actors).toContain("VOLT TYPHOON");
    expect(chinaCyberAdvisoryText("Salt Typhoon hacked power utilities, FBI says")).not.toBeNull();
    expect(chinaCyberAdvisoryText("Volt Typhoon named in report")).toBeNull();
  });

  it("해경·해상민병·Ro-Ro 집결 문구", () => {
    const g = chinaGrayZoneText("China Coast Guard and maritime militia vessels near Second Thomas Shoal, civilian ferry drill");
    expect(g).not.toBeNull();
    expect(g!.tags).toEqual(expect.arrayContaining(["ccg", "pafmm", "roro"]));
    expect(chinaGrayZoneText("China Coast Guard patrols")).toBeNull();
  });

  it("내부 균열: LGFV·부동산·노동시위·Dissent Monitor", () => {
    const s = chinaInternalStrainText("China's LGFV hidden debt and property crisis deepen");
    expect(s!.tags).toEqual(expect.arrayContaining(["lgfv", "property"]));
    expect(chinaInternalStrainText("Freedom House China Dissent Monitor records new protests")!.tags).toContain("dissent-monitor");
    expect(chinaInternalStrainText("Labor strike in France")).toBeNull();
  });

  it("우주·ASAT·위안왕 추적선", () => {
    expect(chinaSpaceTrackText("Yuan Wang tracking ship deploys to South Pacific")!.tags).toContain("yuanwang");
    expect(chinaSpaceTrackText("China conducts direct-ascent ASAT test")!.tags).toContain("asat");
  });

  it("반도체 기술 탈취·수출통제 우회", () => {
    const t = chinaTechTheftText("DOJ indicts engineers for smuggling NVIDIA GPUs to China, trade secret theft");
    expect(t).not.toBeNull();
    expect(t!.tags).toEqual(expect.arrayContaining(["enforcement", "chips", "export-control"]));
    expect(chinaTechTheftText("BIS adds SMIC-linked firms to Entity List")).not.toBeNull();
    expect(chinaTechTheftText("NVIDIA launches new GPU")).toBeNull();
  });

  it("이중용도 우회(CNC·니트로셀룰로스·유령회사·위안 결제)", () => {
    const d = chinaDualUseEvasionText("OFAC sanctions Shenzhen and Hong Kong shell companies exporting CNC machine tools and nitrocellulose to Russia");
    expect(d).not.toBeNull();
    expect(d!.tags).toEqual(expect.arrayContaining(["dual-use-item", "channel", "sanctions"]));
  });

  it("인지전·UFWD·정찰풍선", () => {
    expect(chinaInfluenceOpsText("DOJ charges Chinese national over overseas secret police station, UFWD links")!.tags).toEqual(
      expect.arrayContaining(["ufwd", "influence"]),
    );
    expect(chinaInfluenceOpsText("High-altitude balloon over the US was Chinese surveillance")!.tags).toContain("balloon");
  });

  it("북극 쇄빙선·원양어선단", () => {
    expect(chinaArcticFishingText("China's Xuelong icebreaker heads for the Arctic route")!.tags).toContain("icebreaker");
    expect(chinaArcticFishingText("China's distant-water fleet squid fleet turns off AIS near Galapagos")!.tags).toContain("dwf");
  });

  it("수출통제 키워드", () => {
    expect(isChinaExportControlText("MOFCOM curbs rare earth export")).toBe(true);
    expect(isChinaExportControlText("weather forecast")).toBe(false);
  });
});

describe("buildChinaWatch", () => {
  it("거점이 없으면 null", () => {
    expect(
      buildChinaWatch({ lat: 48.5, lng: 2.3, text: "Paris protest", lang: "ko" }),
    ).toBeNull();
  });

  it("핑탄 주변 사건에 중국 맥락 블록과 축을 만든다", () => {
    const block = buildChinaWatch({
      lat: 25.55,
      lng: 119.78,
      at: 1,
      text: "Live-fire drill notice off Pingtan",
      lang: "ko",
      signals: { heat: { count: 2, nearestKm: 3.1, radiusKm: 30, maxFrp: 12 } },
      aircraft: [{ lat: 25.7, lng: 119.9, callsign: "RC135" }],
    });
    expect(block).not.toBeNull();
    expect(block!.id).toBe("china");
    expect(block!.detail.ko).toContain("직접 인과는 미확인");
    expect(block!.detail.ko).toContain("핑탄");
    expect(block!.axes.some((a) => a.id === "firms" && a.state === "hit")).toBe(true);
    expect(block!.axes.some((a) => a.id === "adsb" && a.state === "hit")).toBe(true);
  });

  it("로프누르 얕은 지진을 usgs 축으로 붙인다", () => {
    const block = buildChinaWatch({
      lat: 40.4,
      lng: 90.8,
      text: "Seismic event detected",
      lang: "en",
      quakes: [{ id: "q", mag: 3.0, depthKm: 2.5, at: 9, lat: 40.4, lng: 90.8 }],
    });
    expect(block!.axes.find((a) => a.id === "usgs")!.state).toBe("hit");
    expect(block!.detail.en).toContain("unconfirmed");
  });

  it("텍스트 축만으로도 블록을 만든다", () => {
    const block = buildChinaWatch({
      text: "CISA advisory: Salt Typhoon intrusion in telecom networks",
      lang: "ko",
    });
    expect(block).not.toBeNull();
    expect(block!.detail.ko).toContain("사이버");
  });

  it("브리핑 한 줄", () => {
    expect(chinaBriefingLine({ lat: 26.07, lng: 119.3, lang: "ko" })).toContain("푸저우");
    expect(chinaBriefingLine({ lat: 48.5, lng: 2.3, lang: "ko" })).toBeNull();
  });
});
