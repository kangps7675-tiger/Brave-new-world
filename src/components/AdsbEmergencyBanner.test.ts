import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { AdsbEmergencyBanner } from "@/components/AdsbEmergencyBanner";
import type { AdsbEmergencyOffer } from "@/components/globe/hooks/useAdsbEmergencyAlert";
import type { TrackedAircraft } from "@/lib/adsbClient";

function offer(squawk: string, activeCount = 1): AdsbEmergencyOffer {
  const aircraft = {
    id: "a1b2c3",
    hex: "a1b2c3",
    callsign: "KAL123",
    registration: null,
    lat: 33.5,
    lng: 126.5,
  } as unknown as TrackedAircraft;
  return { key: `${squawk}-1`, aircraft, squawk, activeCount };
}

describe("항공기 비상 신호 배너", () => {
  it("평범한 말로 먼저 말하고 코드는 뜻과 함께 붙인다", () => {
    const html = renderToString(
      createElement(AdsbEmergencyBanner, { offer: offer("7700", 2), lang: "ko" }),
    );
    expect(html).toContain("항공기 비상 신호 감지");
    expect(html).toContain("7700 일반 비상");
    expect(html).toContain("사유는 코드에 없음");
    expect(html).toContain("현재 전 세계 하늘에서 비상 신호를 보낸 항공기 2대");
    expect(html).toContain("KAL123");
    // 예전 문구는 그대로 남지 않는다
    expect(html).not.toContain("비상 스쿼크");
  });

  it("코드마다 다른 뜻을 적는다", () => {
    const ko = (squawk: string) =>
      renderToString(createElement(AdsbEmergencyBanner, { offer: offer(squawk), lang: "ko" }));
    expect(ko("7600")).toContain("7600 무선 통신 두절");
    expect(ko("7500")).toContain("7500 공중 납치");
  });

  it("관측대 버튼은 항적이 안 보이는 화면에서만 붙는다", () => {
    const here = renderToString(
      createElement(AdsbEmergencyBanner, { offer: offer("7700"), lang: "ko" }),
    );
    expect(here).not.toContain("관측대에서 보기");

    const elsewhere = renderToString(
      createElement(AdsbEmergencyBanner, {
        offer: offer("7700"),
        lang: "ko",
        onGoToObserve: () => {},
        onDismiss: () => {},
      }),
    );
    expect(elsewhere).toContain("관측대에서 보기");
    expect(elsewhere).toContain("관측대에서만");
    expect(elsewhere).toContain("닫기");
  });

  it("영문 화면은 영문으로 적는다", () => {
    const html = renderToString(
      createElement(AdsbEmergencyBanner, { offer: offer("7600", 4), lang: "en" }),
    );
    expect(html).toContain("Aircraft emergency signal");
    expect(html).toContain("7600 Radio failure");
    expect(html).toContain("4 aircraft currently broadcasting an emergency code worldwide");
    expect(html).not.toContain("Emergency squawk");
  });
});
