import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { VolFuturesContrastView } from "./VolFuturesContrastPanel";
import {
  buildPhysicalSignalPresence,
  buildVolFuturesContrast,
  emptyPhysicalSignalPresence,
  type PhysicalSignalPayloads,
  type VolFuturesContrast,
} from "@/lib/marketVolFuturesContrast";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { StockTickerItem } from "@/lib/stockTickers";

const NOW = Date.parse("2026-12-20T09:49:00Z"); // 일요일 04:49 ET — 주말 휴장

function ticker(
  symbol: string,
  changePercent: number | null,
  over: Partial<StockTickerItem> = {},
): StockTickerItem {
  return {
    symbol,
    label: symbol,
    price: 100,
    changePercent,
    changeBasis: "prev-day",
    asOf: "2026-12-18",
    sparkline: [],
    ...over,
  };
}

const LEAD_TICKERS: StockTickerItem[] = [
  ticker("^OVX", 6.4),
  ticker("CL=F", 0.3),
  ticker("BZ=F", -0.1),
  ticker("^GVZ", 1.2),
  ticker("GC=F", 0.2),
  ticker("^VIX", -1.4),
  ticker("ES=F", 0.4),
  ticker("NQ=F", 0.5),
];

const PAYLOADS: PhysicalSignalPayloads = {
  firms: { fires: [{}, {}] },
  ukmto: { incidents: [] },
  navarea: { features: [], dataAsOf: null },
  powerGrid: null,
  bgp: null,
};

function model(tickers: StockTickerItem[] = LEAD_TICKERS, payloads: PhysicalSignalPayloads = PAYLOADS): VolFuturesContrast {
  return buildVolFuturesContrast(tickers, {
    now: NOW,
    physical: buildPhysicalSignalPresence(payloads, NOW),
  });
}

function render(
  m: VolFuturesContrast,
  lang: LabelLanguage = "ko",
  loading = false,
  flush = false,
): string {
  return renderToStaticMarkup(createElement(VolFuturesContrastView, { model: m, lang, loading, flush }));
}

describe("옵션 변동성 ↔ 선물 괴리 · 물리 신호 대조 카드", () => {
  it("한국어 화면 — 세 축의 상태와 기준일·주말 휴장·물리 신호 관측을 적는다", () => {
    const html = render(model(), "ko");
    expect(html).toContain("data-volfut-contrast-panel");
    expect(html).toContain('data-volfut-verdict="co-observed"');
    expect(html).toContain("옵션 변동성 ↔ 선물 괴리 · 물리 신호 대조");
    // 주말·지연 시세를 정직하게 표시
    expect(html).toContain("data-volfut-session");
    expect(html).toContain("미국 정규장 주말 휴장 · 12/18 기준");
    // 축 세 개와 상태
    for (const id of ["oil", "gold", "index"]) {
      expect(html).toContain(`data-volfut-axis="${id}"`);
    }
    expect(html).toContain('data-volfut-axis="oil" data-volfut-state="vol-leads"');
    expect(html).toContain("옵션 변동성 선행 · 선물 보합");
    expect(html).toContain("둘 다 보합");
    // 수치와 괴리(퍼센트포인트)
    expect(html).toContain("+6.4%");
    expect(html).toContain("WTI 원유 +0.3%");
    expect(html).toContain("브렌트유 선물 -0.1%");
    expect(html).toContain("변동성 − 선물 평균 +6.3%p");
    // 한 줄 대조 문장
    expect(html).toContain("data-volfut-headline");
    expect(html).toContain("옵션 변동성 선행 · 선물 보합(원유)");
    expect(html).toContain("물리 신호 1/3항목 관측(2건)");
    // 물리 신호 세 묶음 — 관측·관측 없음·미확인
    expect(html).toContain('data-volfut-physical-group="fires" data-volfut-physical-state="observed"');
    expect(html).toContain('data-volfut-physical-group="maritime" data-volfut-physical-state="clear"');
    expect(html).toContain('data-volfut-physical-group="powerBgp" data-volfut-physical-state="unavailable"');
    expect(html).toContain("위성 열점");
    expect(html).toContain("2건");
    expect(html).toContain("해상 경보");
    expect(html).toContain("전력·BGP 이상");
    expect(html).toContain("미확인 1");
    // 임계치·면책·출처
    expect(html).toContain("변동성 지수 +5% 이상을 급등");
    expect(html).toContain("야후 파이낸스 무료 시세(지연 가능)");
    expect(html).toContain("매수·매도 추천이나 방향 전망이 아닙니다");
    expect(html).toContain("RIPE NCC RIPEstat(비상업)");
    expect(html).toContain("단발성 공포 스파이크");
  });

  it("영어 화면에는 한국어가 한 글자도 없고, 같은 사실을 영문으로 적는다", () => {
    const html = render(model(), "en");
    expect(html).not.toMatch(/[가-힣]/);
    expect(html).toContain("Options volatility ↔ futures · physical contrast");
    expect(html).toContain("US cash session closed · weekend · as of 12/18");
    expect(html).toContain("Options volatility leads · futures flat");
    expect(html).toContain("Options volatility leads · futures flat (Crude oil)");
    expect(html).toContain("physical signals observed in 1/3 groups (2)");
    expect(html).toContain("Market move + physical signal observed");
    expect(html).toContain("Satellite heat spots");
    expect(html).toContain("Power / BGP anomalies");
    expect(html).toContain("Yahoo Finance free quotes (may be delayed)");
    expect(html).toContain("not a buy/sell recommendation or forecast");
  });

  it("시세가 없으면 0으로 꾸미지 않고 미확인·자료 없음으로 그린다", () => {
    const emptyModel = buildVolFuturesContrast([], { now: NOW, physical: emptyPhysicalSignalPresence() });
    const html = render(emptyModel, "ko");
    expect(html).toContain('data-volfut-verdict="unconfirmed"');
    expect(html).toContain("판정 자료 부족");
    expect(html).toContain("자료 없음 · 미확인");
    expect(html).toContain("변동성 지수 시세 없음");
    expect(html).toContain('data-volfut-unknown="vol-missing"');
    expect(html).toContain("0/3항목 관측 · 미확인 3");
    expect(html).toContain("data-volfut-vol");
    expect(html).not.toContain("+0.0%");
  });

  it("묵은 값(stale)은 등락률 대신 묵음으로 적는다", () => {
    const staleModel = buildVolFuturesContrast(
      [
        ticker("^OVX", null, { stale: true, asOf: "2026-12-08" }),
        ticker("CL=F", 0.3),
        ticker("BZ=F", -0.1),
      ],
      { now: NOW, physical: buildPhysicalSignalPresence(PAYLOADS, NOW) },
    );
    const html = render(staleModel, "ko");
    expect(html).toContain("변동성 지수 값이 묵음");
    expect(html).toContain('data-volfut-state="unknown"');
    expect(html).toContain("(묵음)");
  });

  it("처음 받는 중에는 시세 확인 중… 미확인으로 적는다", () => {
    const html = render(model(), "ko", true);
    expect(html).toContain("시세 확인 중… 미확인");
    expect(html).not.toContain("12/18 기준");
  });

  it("보드 안 띠(flush)로 그리면 둥근 테두리 없이 아래 선만 둔다", () => {
    const html = render(model(), "ko", false, true);
    expect(html).toContain("border-b border-cv-termLine bg-cv-termBg px-2.5 py-2");
    expect(html).not.toContain("overflow-hidden rounded-[2px] border border-cv-termLine");
  });

  it("한 줄 문장에는 매수·매도·추천·전망 단어가 없다", () => {
    const html = render(model(), "ko");
    const start = html.indexOf("data-volfut-headline");
    const headline = html.slice(start, html.indexOf("</p>", start));
    expect(headline).not.toMatch(/매수|매도|추천|전망|예측|오를|내릴/);
  });

  it("장 상태 배지 — 주말이어도 선물이 거래 중이면 휴장으로 뭉개지 않고 15m 지연으로 적는다", () => {
    // 장 상태 배지는 실제 시계(Date.now)로 마지막 체결 경과를 재므로 기준 시각을 고정한다.
    // (고정하지 않으면 이 테스트는 quoteTime 00:40Z로부터 3시간 뒤에 저절로 깨지는 시한폭탄이었다)
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-21T00:50:00.000Z"));
    try {
    const trading = [
      ticker("^OVX", 6.4, { marketState: "CLOSED", exchangeDataDelayedBy: 15, quoteTime: "2026-12-18T21:00:00.000Z" }),
      ticker("CL=F", 0.3, { marketState: "REGULAR", exchangeDataDelayedBy: 15, quoteTime: "2026-12-21T00:40:00.000Z" }),
      ticker("BZ=F", -0.1, { marketState: "REGULAR", exchangeDataDelayedBy: 15, quoteTime: "2026-12-21T00:40:00.000Z" }),
      ticker("^GVZ", 1.2, { marketState: "CLOSED", exchangeDataDelayedBy: 15, quoteTime: "2026-12-18T21:00:00.000Z" }),
      ticker("GC=F", 0.2, { marketState: "REGULAR", exchangeDataDelayedBy: 15, quoteTime: "2026-12-21T00:40:00.000Z" }),
      ticker("^VIX", -1.4, { marketState: "CLOSED", exchangeDataDelayedBy: 15, quoteTime: "2026-12-18T21:00:00.000Z" }),
      ticker("ES=F", 0.4, { marketState: "REGULAR", exchangeDataDelayedBy: 15, quoteTime: "2026-12-21T00:40:00.000Z" }),
      ticker("NQ=F", 0.5, { marketState: "REGULAR", exchangeDataDelayedBy: 15, quoteTime: "2026-12-21T00:40:00.000Z" }),
    ];
    const html = render(model(trading), "ko");
    // 변동성 지수는 휴장, 선물은 거래 중(15m 지연)으로 갈린다
    expect(html).toContain('data-quote-status="closed"');
    expect(html).toContain('data-quote-status="delayed"');
    expect(html).toContain("15m 지연");
    expect(html).toContain("휴장 · 12/19 06:00");
    } finally {
      vi.useRealTimers();
    }
  });

  it("장 상태 메타가 없는 시세에는 배지를 그리지 않는다", () => {
    const html = render(model(), "ko");
    expect(html).not.toContain("data-quote-status");
  });
});
