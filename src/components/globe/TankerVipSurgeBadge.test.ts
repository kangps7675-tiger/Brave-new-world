import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  TankerVipSurgeBadge,
  TankerVipSurgePanel,
} from "@/components/globe/TankerVipSurgeBadge";
import { detectTankerVipSurges } from "@/lib/tankerVipSurge";

function gulfSurge() {
  return detectTankerVipSurges([
    { hex: "ae0001", type: "KC135", callsign: "GOLD11", lat: 26, lng: 52, altitude: 30000, dbFlags: 1 },
    { hex: "ae0002", type: "K35R", callsign: "SHELL21", lat: 27, lng: 54, altitude: 31000, dbFlags: 1 },
    { hex: "ae0003", type: "KC46", callsign: "TEXAN31", lat: 28, lng: 56, altitude: 28000, dbFlags: 1 },
    { hex: "ae0010", type: "C32", callsign: "SAM2", lat: 34, lng: 31, altitude: 32000, dbFlags: 1 },
    { hex: "ae0011", type: "C40", callsign: "EXEC1", lat: 35, lng: 33, altitude: 33000, dbFlags: 1 },
  ]);
}

describe("TankerVipSurgeBadge", () => {
  it("집결이 없으면 아무것도 그리지 않는다", () => {
    const html = renderToStaticMarkup(
      createElement(TankerVipSurgeBadge, { lang: "ko", surges: [], onFlyTo: () => {} }),
    );
    expect(html).toBe("");
  });

  it("한국어 배지는 급유기·VIP 집결과 권역 수를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(TankerVipSurgeBadge, { lang: "ko", surges: gulfSurge(), onFlyTo: () => {} }),
    );
    expect(html).toContain("data-tanker-vip-surge-badge");
    expect(html).toContain("급유기·VIP 집결");
    expect(html).toContain("공중급유기·VIP 정부기 집결 2개 권역, 5대");
    expect(html).not.toContain("data-tanker-vip-surge-panel");
  });

  it("영어 배지는 Tanker · VIP surge로 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(TankerVipSurgeBadge, { lang: "en", surges: gulfSurge(), onFlyTo: () => {} }),
    );
    expect(html).toContain("Tanker · VIP surge");
    expect(html).toContain("Tanker and VIP government aircraft surge: 2 regions, 5 aircraft");
  });

  it("좁은 화면(compact)은 이름 대신 권역 수만 남긴다", () => {
    const html = renderToStaticMarkup(
      createElement(TankerVipSurgeBadge, {
        lang: "ko",
        surges: gulfSurge(),
        compact: true,
        onFlyTo: () => {},
      }),
    );
    expect(html).toContain("data-tanker-vip-surge-badge");
    expect(html).not.toContain(">급유기·VIP 집결<");
    expect(html).toContain("tabular-nums\">2</span>");
  });
});

describe("TankerVipSurgePanel", () => {
  it("한국어 상세는 권역·대수·임계 사유·기체 목록을 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(TankerVipSurgePanel, { lang: "ko", surges: gulfSurge(), onFlyTo: () => {} }),
    );
    expect(html).toContain("data-tanker-vip-surge-region=\"gulf\"");
    expect(html).toContain("data-tanker-vip-surge-region=\"east-med\"");
    expect(html).toContain("중동·걸프");
    expect(html).toContain("동지중해");
    expect(html).toContain("급유기 3");
    expect(html).toContain("VIP 2");
    expect(html).toContain("급유기 3대+");
    expect(html).toContain("VIP 2대+");
    expect(html).toContain("GOLD11");
    expect(html).toContain("SAM2");
    expect(html).toContain("data-tanker-vip-surge-fly=\"gulf\"");
    expect(html).toContain("data-tanker-vip-aircraft=\"ae0001\"");
    expect(html).toContain("지금 ADS-B에 떠 있는 기체만");
  });

  it("영어 상세는 권역·대수·기체 이름을 영어로 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(TankerVipSurgePanel, { lang: "en", surges: gulfSurge(), onFlyTo: () => {} }),
    );
    expect(html).toContain("Persian Gulf");
    expect(html).toContain("Eastern Mediterranean");
    expect(html).toContain("Tankers 3");
    expect(html).toContain("Tankers 3+");
    expect(html).toContain("VIP 2+");
    expect(html).toContain("Tanker");
    expect(html).toContain("GOLD11");
    expect(html).toContain("Counts only aircraft currently airborne");
  });
});

/** 플로리다 방면으로 같은 방향(85~95°)으로 모여드는 급유기 6대 — 전역 클러스터 */
function floridaGlobalSurge() {
  const surges = detectTankerVipSurges([
    { hex: "ae5000", type: "KC135", callsign: "DECOR73", lat: 30.5, lng: -88.0, track: 88, altitude: 30000, dbFlags: 1 },
    { hex: "ae5001", type: "KC46", registration: "59-1476", lat: 33.0, lng: -85.0, track: 91, altitude: 30000, dbFlags: 1 },
    { hex: "ae5002", type: "KC135", lat: 29.0, lng: -82.5, track: 85, altitude: 30000, dbFlags: 1 },
    { hex: "ae5003", type: "KC46", lat: 31.0, lng: -80.0, track: 94, altitude: 30000, dbFlags: 1 },
    { hex: "ae5004", type: "KC135", lat: 32.0, lng: -86.0, track: 90, altitude: 30000, dbFlags: 1 },
    { hex: "ae5005", type: "KC46", lat: 28.8, lng: -84.5, track: 92, altitude: 30000, dbFlags: 1 },
  ]);
  const withTrack = surges[0]?.aircraft.find((ac) => ac.hex === "ae5000");
  if (withTrack) {
    withTrack.trail = [
      { lat: 29.6, lng: -89.5, at: "2026-12-25T10:00:00Z" },
      { lat: 30.5, lng: -88.0, at: "2026-12-25T11:00:00Z" },
    ];
  }
  return surges;
}

describe("전역 클러스터 UI", () => {
  it("배지는 전역 클러스터가 있으면 곳 수로 세고 global 표시를 단다", () => {
    const surges = floridaGlobalSurge();
    expect(surges).toHaveLength(1);
    expect(surges[0]!.detectionMode).toBe("global_cluster");
    const html = renderToStaticMarkup(
      createElement(TankerVipSurgeBadge, { lang: "ko", surges, onFlyTo: () => {} }),
    );
    expect(html).toContain('data-tanker-vip-surge-has-global="1"');
    expect(html).toContain("공중급유기·VIP 정부기 집결 1곳, 6대");
  });

  it("한국어 상세는 전역 클러스터 표시·관측 반경·방향 수렴·기종·라벨·궤적 상태를 보여 준다", () => {
    const html = renderToStaticMarkup(
      createElement(TankerVipSurgePanel, { lang: "ko", surges: floridaGlobalSurge(), onFlyTo: () => {} }),
    );
    expect(html).toContain('data-tanker-vip-surge-mode="global_cluster"');
    expect(html).toContain("data-tanker-vip-global-chip");
    expect(html).toContain("전역 클러스터");
    expect(html).toContain("미국 남동부·플로리다");
    expect(html).toContain("data-tanker-vip-observed");
    expect(html).toContain("관측 반경");
    expect(html).toContain("방향 ");
    expect(html).toContain("6/6대 수렴");
    expect(html).toContain("급유기 6대+");
    expect(html).toContain("급유기 6");
    expect(html).toContain("KC-135");
    expect(html).toContain("KC-46");
    expect(html).toContain("DECOR73");
    expect(html).toContain("reg: 59-1476");
    expect(html).toContain("궤적 2점");
    expect(html).toContain("관측 누적 중");
    expect(html).toContain("data-tanker-vip-trail=\"ae5000\"");
    expect(html).toContain("반경 700 km 안에 급유기 6대 이상");
    expect(html).toContain("북위");
  });

  it("영어 상세는 Global cluster·Tankers 6+로 적는다", () => {
    const html = renderToStaticMarkup(
      createElement(TankerVipSurgePanel, { lang: "en", surges: floridaGlobalSurge(), onFlyTo: () => {} }),
    );
    expect(html).toContain("Global cluster");
    expect(html).toContain("Tankers 6+");
    expect(html).toContain("radius ");
    expect(html).toContain("same direction");
    expect(html).toContain("recording track");
    expect(html).toContain("track 2 pts");
    expect(html).toContain("US Southeast / Florida");
  });
});
