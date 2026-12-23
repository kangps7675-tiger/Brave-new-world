import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CrinkOsintReportSheet } from "@/components/globe/CrinkOsintReportModal";
import {
  buildCrinkOsintReport,
  CRINK_OSINT_DISCLAIMER_KO,
  CRINK_OSINT_NO_RECORD_KO,
  CRINK_OSINT_UNCONFIRMED_KO,
  resolveCrinkOsintTarget,
} from "@/lib/crinkOsintReport";

const NOW = Date.parse("2026-12-22T10:00:00Z");

function render(targetId: string, opts?: { loading?: boolean; nullData?: boolean }) {
  const target = resolveCrinkOsintTarget({ kind: "base", id: targetId })!;
  const report = buildCrinkOsintReport({
    target,
    now: NOW,
    news: opts?.nullData ? null : [],
    docs: opts?.nullData ? null : [],
    ukmto: opts?.nullData ? null : [],
    ais: opts?.nullData ? null : [],
    aircraft: opts?.nullData ? null : [],
    polymarket: opts?.nullData ? null : [],
    kalshi: opts?.nullData ? null : [],
  });
  return renderToStaticMarkup(
    createElement(CrinkOsintReportSheet, {
      lang: "ko",
      target,
      report,
      loading: opts?.loading ?? false,
      openedAt: NOW,
      onClose: () => {},
    }),
  );
}

describe("CRINK 7일 OSINT 보고서 양피지", () => {
  it("제원·좌표·한계 문구·출처 링크를 보여 준다", () => {
    const out = render("cn-yulin");
    expect(out).toContain("data-crink-osint-sheet");
    expect(out).toContain("위린 해군기지");
    expect(out).toContain(CRINK_OSINT_DISCLAIMER_KO);
    expect(out).toContain("공개 좌표 기준");
    expect(out).toContain("https://en.wikipedia.org/wiki/Yulin_Naval_Base");
    expect(out).toContain("01 · 공개 제원");
  });

  it("자료가 없으면 '최근 7일 확인된 공개 기록 없음'으로 비운다", () => {
    const out = render("cn-yulin", { nullData: false });
    expect(out).toContain(CRINK_OSINT_NO_RECORD_KO);
    expect(out).not.toContain(CRINK_OSINT_UNCONFIRMED_KO);
  });

  it("자료를 못 받았으면 '미확인'으로 적는다", () => {
    const out = render("cn-yulin", { nullData: true });
    expect(out).toContain(CRINK_OSINT_UNCONFIRMED_KO);
  });

  it("불러오는 동안은 '불러오는 중'이다", () => {
    const out = render("cn-yulin", { loading: true, nullData: true });
    expect(out).toContain("불러오는 중…");
  });

  it("기지 유형에 맞는 활동 섹션만 보여 준다(AIS vs ADS-B)", () => {
    const naval = render("ru-severomorsk");
    expect(naval).toContain("data-crink-osint-ais");
    expect(naval).not.toContain("data-crink-osint-aircraft");
    expect(naval).not.toContain("data-crink-osint-ukmto");

    const air = render("ru-engels");
    expect(air).toContain("data-crink-osint-aircraft");
    expect(air).not.toContain("data-crink-osint-ais");
  });
});
