import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EnergyAnomalyPanel } from "@/components/globe/EnergyAnomalyPanel";
import type { EnergyAnomaly, MajorQuake } from "@/lib/energyAnomaly";

const read = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

const ANOMALY: EnergyAnomaly = {
  id: "anomaly-1",
  kind: "seismic",
  facilityId: "sa-ras-tanura",
  facilityName: "Ras Tanura refinery",
  facilityNameKo: "라스타누라 정유",
  facilityType: "refinery",
  countryCode: "SA",
  severity: "critical",
  magnitudeOrFrp: 5.8,
  distanceKm: 18.2,
  lat: 26.64,
  lng: 50.16,
  eventLat: 26.8,
  eventLng: 50.2,
  occurredAt: "2026-12-18T10:12:00Z",
  sourceUrl: "https://earthquake.usgs.gov/earthquakes/eventpage/us-test-1",
};

const QUAKE: MajorQuake = {
  id: "us-test-2",
  magnitude: 6.4,
  place: "120 km SE of Test City",
  lat: 10.2,
  lng: 140.3,
  depthKm: 35.5,
  occurredAt: "2026-12-18T09:00:00Z",
  sourceUrl: "https://earthquake.usgs.gov/earthquakes/eventpage/us-test-2",
  tsunami: true,
};

const OK_STATE = {
  kind: "ok" as const,
  anomalies: [ANOMALY],
  majorQuakes: [QUAKE],
  earthquakesCount: 1,
  thermalAvailable: true,
  shallowAvailable: true,
  receivedAt: null,
  source: null,
};

describe("에너지 시설 이상 카드 — 상세 창이 연결되면 비행 뒤에 열린다고 안내한다", () => {
  it("줄을 누르면 시설로 날아간 뒤 상세가 열린다", () => {
    const html = renderToStaticMarkup(
      createElement(EnergyAnomalyPanel, {
        lang: "ko",
        state: OK_STATE,
        onGoToLocation: () => undefined,
        onOpenAnomaly: () => undefined,
        onOpenMajorQuake: () => undefined,
      }),
    ).replace(/<!-- -->/g, "");
    expect(html).toContain("data-energy-anomaly-id=\"anomaly-1\"");
    expect(html).toContain("data-major-quake-id=\"us-test-2\"");
    expect(html).toContain("줄을 누르면 그 시설로 날아간 뒤 상세가 열립니다");
    expect(html).toContain("이 시설로 날아간 뒤 상세를 엽니다");
  });

  it("상세 창 핸들러가 없으면 예전처럼 이동만 한다고 안내한다", () => {
    const html = renderToStaticMarkup(
      createElement(EnergyAnomalyPanel, {
        lang: "ko",
        state: OK_STATE,
        onGoToLocation: () => undefined,
      }),
    ).replace(/<!-- -->/g, "");
    expect(html).toContain("줄을 누르면 그 시설로 이동합니다");
    expect(html).toContain("이 시설로 시점을 옮깁니다");
  });
});

describe("지도 카드 클릭 → 날아간 뒤 정지 → 창 (연결 확인)", () => {
  it("GlobeDashboard가 패널·마커에 같은 상세 창과 시퀀스를 넘긴다", () => {
    const src = (read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardMapOverlays.tsx"));
    const dock = read("src/components/globe/hooks/useRightDockEntries.tsx");
    // 패널 카드 → 상세 창(내용은 lib/mapCardDetail이 만든다)
    expect(dock).toContain("openMapCardDetail(buildEnergyAnomalyDetail(anomaly, labelLanguage))");
    expect(dock).toContain("openMapCardDetail(buildMajorQuakeDetail(quake, labelLanguage))");
    expect(dock).toContain("openMapCardDetail(buildNavalActivityDetail(item, labelLanguage))");
    expect(dock).toContain("openMapCardDetail(buildInternetOutageDetail(outage, labelLanguage))");
    expect(dock).toContain("openMapCardDetail(buildBgpRoutingDetail(country, labelLanguage))");
    expect(src).toContain("<MapCardDetailParchment");
    // 지도 마커 → 같은 창
    expect(src).toContain("openEnergyAnomalyDetail,");
    expect(src).toContain("openNavalActivityDetail,");
    // 해상 경보(UKMTO·NAVAREA·군사훈련 통제구역) 브리프도 같은 시퀀스
    expect(src).toMatch(/useMaritimeAlertBriefs\(\{[\s\S]*?flyThenOpen,/);
  });

  it("UKMTO·NAVAREA·군사훈련 통제구역 브리프는 모두 flyThenOpen 경로를 탄다", () => {
    const src = read("src/components/globe/hooks/useMaritimeAlertBriefs.ts");
    // 영문 4곳(UKMTO·NAVAREA·군사훈련 통제구역·미사일 낙하 위험구역) + UKMTO 알림 「예」 공문 A4 — 모두 시퀀스로 연다
    expect(src.match(/if \(flyThenOpen\) \{/g) ?? []).toHaveLength(5);
    // 미사일·발사체 낙하 위험구역 브리프도 비행 뒤 여는 시퀀스
    const launchBlock = src.slice(src.indexOf("const openLaunchHazardBrief"));
    expect(launchBlock).toContain("flyThenOpen({");
    expect(launchBlock).toContain("open: () => setNavareaBriefing(brief)");
    // UKMTO 빗금 클릭 경로가 시퀀스에 경보 좌표를 넘긴다
    const i = src.indexOf("const openUkmtoBrief");
    const block = src.slice(i, src.indexOf("const openUkmtoAlertA4", i));
    expect(block).toContain("flyThenOpen({");
    expect(block).toContain("coords: { lat: incident.lat, lng: incident.lng }");
    expect(block).toContain("open: show");
    // UKMTO 피격 알림 「예」 → 비행·줌인 뒤 공문 A4
    const alertBlock = src.slice(src.indexOf("const openUkmtoAlertA4"), src.indexOf("const openNavareaBrief"));
    expect(alertBlock).toContain("flyThenOpen({");
    expect(alertBlock).toContain("zoomIn: plan.zoomIn");
    expect(alertBlock).toContain("open: show");
  });

  it("에너지 시설·5대양 마커와 훈련 마커도 창보다 비행이 먼저다", () => {
    const src = read("src/components/globe/markers/createDashboardHtmlOverlayElement.ts");
    expect(src).toContain("deps.openEnergyAnomalyDetail(item)");
    expect(src).toContain("deps.openNavalActivityDetail(item)");

    const i = src.indexOf("military-exercise-html");
    const block = src.slice(i, src.indexOf("financial-hub-html", i));
    expect(block).toContain("deps.flyThenOpen({");
    expect(block.indexOf("deps.flyThenOpen({")).toBeLessThan(block.indexOf("deps.setExerciseBriefing(brief)"));
  });

  it("5대양 패널 카드는 누르면 상세 창을 열고, 없으면 예전처럼 펼친다", () => {
    const src = read("src/components/globe/NavalActivityPanel.tsx");
    expect(src).toContain("onOpenItem?: (item: NavalActivityItem) => void");
    expect(src).toContain("else onOpenItem(item);");
    expect(src).toContain("setOpenId(open ? null : item.id);");
  });

  it("에너지 시설 패널 카드는 onOpenAnomaly·onOpenMajorQuake를 먼저 본다", () => {
    const src = read("src/components/globe/EnergyAnomalyPanel.tsx");
    expect(src).toContain("onOpenAnomaly(anomaly)");
    expect(src).toContain("onOpenMajorQuake(q)");
  });

  it("인터넷 차단·BGP 카드도 상세 창 핸들러를 먼저 본다", () => {
    const outage = read("src/components/globe/InternetOutagePanel.tsx");
    expect(outage).toContain("onOpenOutage(o)");
    expect(outage).toContain("onOpenCountry={onOpenCountry}");
    const bgp = read("src/components/globe/BgpRoutingSection.tsx");
    expect(bgp).toContain("onOpenCountry(country)");
  });

  it("속보수신함 핵심 인물 카드는 비행을 두 번 걸지 않는다", () => {
    // 2026-12-26: 핵심 인물 줄은 하단 시그널 서랍(자료·보고서 → 인물)으로 옮겼다
    const src = read("src/components/globe/desk/SignalDrawerSections.tsx");
    const i = src.indexOf("onOpenEvent={(voice: KeyVoice) =>");
    const block = src.slice(i, src.indexOf(")", src.indexOf("onSelect(voice.itemId)", i)) + 1);
    expect(block).toContain("onSelect(voice.itemId)");
    // 바로 아래 주석에 이름이 남는 것 말고, 실제 호출이 없어야 한다
    expect(block.replace(/\/\/.*$/gm, "")).not.toContain("onFlyToCoords");
  });

  it("선박 사건(UKMTO 포함) 카드는 착지 뒤에 펼침과 양피지가 함께 열린다", () => {
    const src = read("src/components/globe/hooks/useRightDockEntries.tsx");
    const i = src.indexOf("const picked =\n                                id != null");
    expect(i).toBeGreaterThan(-1);
    const block = src.slice(i, i + 1400);
    expect(block).toContain("flyThenOpen({");
    expect(block).toContain("setStackSelectedId(picked.id);");
    expect(block).toContain("setStackParchmentId(picked.id);");
    // 펼침은 open 콜백 안 — 비행 전에 먼저 열지 않는다
    expect(block.indexOf("setStackSelectedId(picked.id);")).toBeGreaterThan(block.indexOf("flyThenOpen({"));
  });

  it("위쪽 속보 배너의 사건 파일도 비행이 끝난 뒤 열린다 (fly: false 제거)", () => {
    const src = (read("src/components/GlobeDashboard.tsx") + read("src/components/globe/DashboardMapOverlays.tsx"));
    const i = src.indexOf("const openAlertDossier = useCallback(");
    const block = src.slice(i, i + 500);
    expect(block).not.toContain("fly: false");
  });
});
