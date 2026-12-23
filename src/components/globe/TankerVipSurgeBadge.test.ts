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
