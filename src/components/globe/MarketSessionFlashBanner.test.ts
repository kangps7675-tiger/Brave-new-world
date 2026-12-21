import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BreakingFlashBanner } from "@/components/globe/FlashAlertOverlay";
import type { FlashAlert } from "@/lib/flashAlert";
import {
  buildMarketSessionFlashInput,
  detectDueMarketSessionEvents,
  type MarketSessionAlertEvent,
} from "@/lib/marketSessionAlert";
import {
  FLASH_PULSE_MS,
  FLASH_PULSES,
  FLASH_EDGE_STRONG,
  FLASH_EDGE_SOFT,
  FLASH_SCAN_COLOR,
  flashTone,
} from "@/lib/flashAlert";

function sessionEvent(iso: string, market: MarketSessionAlertEvent["market"], event: MarketSessionAlertEvent["event"]) {
  const found = detectDueMarketSessionEvents(Date.parse(iso)).find(
    (e) => e.market === market && e.event === event,
  );
  if (!found) throw new Error(`fixture event missing: ${market} ${event}`);
  return found;
}

function sessionAlert(iso: string, market: MarketSessionAlertEvent["market"], event: MarketSessionAlertEvent["event"]): FlashAlert {
  const event_ = sessionEvent(iso, market, event);
  const input = buildMarketSessionFlashInput(event_);
  return {
    id: `market_session:${event_.eventAt}`,
    kind: "market_session",
    title: input.title,
    text: input.text ?? null,
    source: input.source ?? null,
    category: null,
    market: null,
    macro: null,
    marketSurge: null,
    marketSession: input.marketSession ?? null,
    lat: null,
    lng: null,
    at: event_.eventAt,
  };
}

function renderBanner(lang: "ko" | "en", value: FlashAlert) {
  return renderToStaticMarkup(
    createElement(BreakingFlashBanner, {
      lang,
      alert: value,
      onOpen: () => undefined,
      onDismiss: () => undefined,
    }),
  );
}

describe("데스크톱 황금색 Flash — 장 시작·장 마감 배너", () => {
  it("한국어 장 시작 배너 — 금색 배지·테두리·글로우와 현지 시각", () => {
    const html = renderBanner("ko", sessionAlert("2026-12-21T14:30:00Z", "us", "market-open"));
    expect(html).toContain('data-flash-badge-tone="gold"');
    expect(html).toContain('data-flash-market-session="us:market-open"');
    expect(html).toContain("장 시작");
    expect(html).toContain("미국 증시 장 시작 · 09:30 ET");
    expect(html).toContain("뉴욕증권거래소(NYSE)·나스닥(NASDAQ) 정규장 개장");
    expect(html).toContain("border-yellow-400/55");
    expect(html).toContain("border-l-[#eab308]");
    expect(html).toContain("shadow-[0_0_28px_rgba(234,179,8,0.28)");
    expect(html).toContain("border-yellow-400/70");
    expect(html).not.toContain("국책 투자");
    // 누를 곳이 없는 안내 배너 — 사건 파일 열기 단추가 없다
    expect(html).not.toContain("data-breaking-flash-open");
    expect(html).toContain('role="alert"');
  });

  it("영어 장 마감 배너에는 한국어가 남지 않는다", () => {
    const html = renderBanner("en", sessionAlert("2026-12-21T21:00:00Z", "us", "market-close"));
    expect(html).toContain("MARKET CLOSE");
    expect(html).toContain("US market close · 16:00 ET");
    expect(html).toContain("NYSE · NASDAQ regular session closes");
    expect(html).toContain('data-flash-badge-tone="gold"');
    expect(html).toContain("Close breaking banner");
    expect(html).not.toMatch(/[가-힣]/);
  });

  it("한국 증시 마감도 황금 배지로 선다", () => {
    const html = renderBanner("ko", sessionAlert("2026-12-21T06:30:00Z", "kr", "market-close"));
    expect(html).toContain("한국 증시 장 마감 · 15:30 KST");
    expect(html).toContain("한국거래소(KRX) 유가증권·코스닥 정규장 마감");
    expect(html).toContain('data-flash-market-session="kr:market-close"');
  });

  it("시장 세션 종류는 3번 황금 펄스와 gold 톤, 거시 세기(1)를 쓴다", () => {
    const alert = sessionAlert("2026-12-21T14:30:00Z", "us", "market-open");
    expect(flashTone(alert)).toBe("gold");
    expect(FLASH_PULSES.market_session).toBe(3);
    expect(FLASH_PULSE_MS.market_session).toBe(400);
    expect(FLASH_EDGE_STRONG.gold).toBe("#EAB308");
    expect(FLASH_EDGE_SOFT.gold).toBe("#FACC15");
    expect(FLASH_SCAN_COLOR.gold).toContain("234, 179, 8");
  });
});
