import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { CentralBankFeedBody } from "@/components/globe/macro/CentralBankFeedStrip";
import type { CentralBankFeedPayload, CentralBankItem } from "@/lib/centralBankFeed";

/**
 * 중앙은행 직통 발표 줄 — 기관 배지·중요도·시각·원문 링크·핵심어·본부 이동 단추, 빈 상태.
 */

function item(overrides: Partial<CentralBankItem> = {}): CentralBankItem {
  return {
    id: "cb-fed-00000001",
    bank: "FED",
    bankName: "Federal Reserve",
    title: "Federal Reserve issues FOMC statement",
    summary: "",
    publishedAt: "2026-12-09T19:00:00.000Z",
    tier: "high",
    keywords: ["rate-decision", "fomc", "monetary-policy"],
    sourceUrl: "https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm",
    lat: 38.8921,
    lng: -77.044,
    ...overrides,
  };
}

const payload: CentralBankFeedPayload = {
  ok: true,
  fetchedAt: "2026-12-18T10:40:00.000Z",
  items: [
    item(),
    item({
      id: "cb-ecb-00000002",
      bank: "ECB",
      bankName: "European Central Bank",
      title: "ECB wage tracker at 2.7% in 2027",
      publishedAt: "2026-12-18T09:00:00.000Z",
      tier: "normal",
      keywords: ["inflation"],
      sourceUrl: "https://www.ecb.europa.eu//press/pr/date/2026/html/ecb.pr261218~93a5f27344.en.html",
      lat: 50.1094,
      lng: 8.7036,
    }),
    item({
      id: "cb-boj-00000003",
      bank: "BOJ",
      bankName: "Bank of Japan",
      title: "Change in the Guideline for Money Market Operations",
      publishedAt: "2026-12-18T03:40:00.000Z",
      tier: "high",
      keywords: ["rate-decision", "monetary-policy"],
      sourceUrl: "http://www.boj.or.jp/en/mopo/mpmdeci/mpr_2026/k261218a.pdf",
      lat: 35.6856,
      lng: 139.7514,
    }),
  ],
  sources: [
    { bank: "FED", ok: true, count: 1 },
    { bank: "ECB", ok: true, count: 1 },
    { bank: "BOJ", ok: true, count: 1 },
  ],
};

function render(
  target: CentralBankFeedPayload,
  lang: "ko" | "en" = "ko",
  onGoToLocation?: (lat: number, lng: number) => void,
): string {
  return renderToStaticMarkup(
    createElement(CentralBankFeedBody, { lang, payload: target, onGoToLocation }),
  );
}

describe("중앙은행 직통 발표 줄", () => {
  it("기관 배지·중요도·시각·원문 링크·핵심어를 한 줄에 적는다", () => {
    const html = render(payload, "ko", vi.fn());
    expect(html).toContain("중앙은행 직통");
    expect(html).toContain("data-cb-bank=\"FED\"");
    expect(html).toContain("data-cb-bank=\"ECB\"");
    expect(html).toContain("data-cb-bank=\"BOJ\"");
    expect(html).toContain("data-cb-high");
    expect(html).toContain(">중요</span>");
    expect(html).toContain("12.09 19:00 UTC");
    expect(html).toContain("12.18 09:00 UTC");
    expect(html).toContain("href=\"https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm\"");
    expect(html).toContain("rel=\"noopener noreferrer\"");
    expect(html).toContain("금리 결정");
    expect(html).toContain("통화정책");
    expect(html).toContain("물가");
  });

  it("high가 아닌 항목에는 중요 딱지를 붙이지 않는다", () => {
    const html = render(payload);
    const ecbRow = html.split("data-cb-bank=\"ECB\"")[1]!.split("</li>")[0]!;
    expect(ecbRow).not.toContain("data-cb-high");
    expect(ecbRow).toContain("data-cb-keyword=\"inflation\"");
  });

  it("본부 이동 단추는 콜백이 있을 때만 기관마다 붙는다", () => {
    const withFly = render(payload, "ko", vi.fn());
    expect(withFly).toContain("data-cb-fly=\"FED\"");
    expect(withFly).toContain("data-cb-fly=\"ECB\"");
    expect(withFly).toContain("data-cb-fly=\"BOJ\"");
    expect(withFly).toContain("본부 위치");
    expect(withFly).toContain("워싱턴 DC 본부로 지구본 옮기기");

    const withoutFly = render(payload);
    expect(withoutFly).not.toContain("data-cb-fly");
    expect(withoutFly).not.toContain("본부 위치");
  });

  it("영어 화면에는 영어 이름과 딱지를 쓴다", () => {
    const html = render(payload, "en", vi.fn());
    expect(html).toContain("Central bank direct");
    expect(html).toContain(">KEY</span>");
    expect(html).toContain("Rate decision");
    expect(html).toContain("HQ map");
    expect(html).toContain("All 3");
    expect(html).not.toContain("중요</span>");
    expect(html).not.toContain("본부 위치");
  });

  it("일부 기관을 못 받으면 그 기관 이름을 적는다", () => {
    const html = render({
      ...payload,
      items: payload.items.filter((entry) => entry.bank !== "ECB"),
      sources: [
        { bank: "FED", ok: true, count: 1 },
        { bank: "ECB", ok: false, count: 0, error: "ECB feeds unavailable" },
        { bank: "BOJ", ok: true, count: 1 },
      ],
    });
    expect(html).toContain("ECB 못 받음");
    expect(html).toContain("data-cb-partial");
  });

  it("받은 발표가 없으면 지어내지 않고 빈칸이라고 적는다", () => {
    const html = render({
      ok: false,
      fetchedAt: "2026-12-18T10:40:00.000Z",
      items: [],
      sources: [
        { bank: "FED", ok: false, count: 0, error: "x" },
        { bank: "ECB", ok: false, count: 0, error: "x" },
        { bank: "BOJ", ok: false, count: 0, error: "x" },
      ],
    });
    expect(html).toContain("공식 발표를 받지 못했습니다. 빈칸으로 둡니다.");
    expect(html).toContain("data-cb-empty");
    expect(html).not.toContain("data-cb-item");
    expect(html).not.toContain("<li");
  });

  it("처음에는 6건만 보이고 «전체 보기» 단추를 단다", () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      item({ id: `cb-fed-1000000${index}`, title: `Release ${index + 1}` }),
    );
    const html = render({ ...payload, items: many, sources: [{ bank: "FED", ok: true, count: 8 }] });
    expect((html.match(/data-cb-item=/g) ?? []).length).toBe(6);
    expect(html).toContain("data-cb-more");
    expect(html).toContain("전체 8건 보기");
  });
});
