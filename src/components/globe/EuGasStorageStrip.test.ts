import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  EuGasStorageView,
  formatFillPct,
  formatGwhPerDay,
  formatSignedPctPt,
  type EuGasFeedState,
} from "@/components/globe/EuGasStorageStrip";
import type { EuGasCountry, EuGasSnapshot, EuGasStoragePayload } from "@/lib/euGasStorage";

/** React SSR은 이웃한 텍스트 노드 사이에 <!-- --> 를 넣는다 — 문구를 찾을 땐 걷어 낸다 */
function text(html: string): string {
  return html.replace(/<!-- -->/g, "");
}

const EU_SNAPSHOT: EuGasSnapshot = {
  ok: true,
  gasDay: "2026-12-17",
  fillPct: 56.16,
  fillChangePctPt: -0.33,
  previousGasDay: "2026-12-16",
  previousFillPct: 56.49,
  gasInStorageTwh: 635.8937,
  workingGasVolumeTwh: 1132.3616,
  injectionGwhD: 572.08,
  withdrawalGwhD: 4891.3,
  netWithdrawalGwhD: 4319.2,
  status: "E",
  updatedAt: "2026-12-18 17:50:58",
};

function country(
  code: EuGasCountry["code"],
  nameKo: string,
  nameEn: string,
  over: Partial<EuGasCountry> = {},
): EuGasCountry {
  return {
    code,
    nameKo,
    nameEn,
    ...EU_SNAPSHOT,
    fillPct: 44.62,
    fillChangePctPt: -0.19,
    netWithdrawalGwhD: 475.4,
    ...over,
  };
}

const PAYLOAD: EuGasStoragePayload = {
  ok: true,
  available: true,
  fetchedAt: "2026-12-19T03:30:00.000Z",
  gasDay: "2026-12-17",
  eu: EU_SNAPSHOT,
  countries: [
    country("DE", "독일", "Germany"),
    country("IT", "이탈리아", "Italy", { fillPct: 73.5, fillChangePctPt: -0.53, netWithdrawalGwhD: 1063.2, status: "C" }),
    country("FR", "프랑스", "France", { fillPct: 52.92, fillChangePctPt: -0.41, netWithdrawalGwhD: 1045.2, status: "C" }),
    country("NL", "네덜란드", "Netherlands", { fillPct: 47.93, fillChangePctPt: -0.37, netWithdrawalGwhD: 546.8 }),
  ],
  notes: [],
};

function render(state: EuGasFeedState, lang: "ko" | "en" = "ko"): string {
  return text(renderToStaticMarkup(createElement(EuGasStorageView, { lang, state })));
}

describe("숫자 표기", () => {
  it("충전율·%p 변화·GWh/d를 약속한 꼴로 적는다", () => {
    expect(formatFillPct(56.16)).toBe("56.16%");
    expect(formatSignedPctPt(-0.33)).toBe("−0.33%p");
    expect(formatSignedPctPt(0.12)).toBe("+0.12%p");
    expect(formatSignedPctPt(0)).toBe("0.00%p");
    expect(formatGwhPerDay(4319.2)).toBe("4,319 GWh/d");
    expect(formatGwhPerDay(572.08)).toBe("572 GWh/d");
  });
});

describe("EuGasStorageView (에너지·지진 칸 전력 도매가 아래 가스 저장고)", () => {
  it("EU 전체 충전율·하루 변화·순인출·저장량과 주요국 값을 그린다", () => {
    const html = render({ kind: "ok", payload: PAYLOAD });
    expect(html).toContain("data-eu-gas-summary");
    expect(html).toContain("EU 가스 저장고 · 유럽 가스인프라협회(GIE)");
    expect(html).toContain("56.16%");
    expect(html).toContain("▼ −0.33%p");
    expect(html).toContain("순인출 4,319 GWh/d");
    expect(html).toContain('data-eu-gas-net="withdraw"');
    expect(html).toContain("저장 635.9 TWh / 용량 1,132.4 TWh");
    expect(html).toContain("주입 572 GWh/d · 인출 4,891 GWh/d");
    expect(html).toContain("2026-12-17 (추정)");
    expect(html).toContain('data-eu-gas-eu');

    for (const code of ["DE", "IT", "FR", "NL"]) {
      expect(html).toContain(`data-eu-gas-country="${code}"`);
    }
    const deRow = html.split('data-eu-gas-country="DE"')[1]!.split("</li>")[0]!;
    expect(deRow).toContain("44.62%");
    expect(deRow).toContain("▼ −0.19%p");
    expect(deRow).toContain("순인출 475 GWh/d");

    expect(html).toContain("유럽 가스인프라협회(GIE)");
    expect(html).toContain('href="https://agsi.gie.eu/"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain("유럽 가스인프라협회(GIE) 가스 저장고 통계(AGSI+)");
  });

  it("충전이 늘고 순주입이면 ▲와 주입으로 적는다", () => {
    const html = render({
      kind: "ok",
      payload: {
        ...PAYLOAD,
        eu: { ...EU_SNAPSHOT, fillPct: 56.28, fillChangePctPt: 0.12, netWithdrawalGwhD: -572.08, status: "C" },
      },
    });
    expect(html).toContain("▲ +0.12%p");
    expect(html).toContain('data-eu-gas-net="inject"');
    expect(html).toContain("순주입 572 GWh/d");
    expect(html).toContain("2026-12-17 (확정)");
  });

  it("영어 화면에는 영어 이름과 문구를 쓴다", () => {
    const html = render({ kind: "ok", payload: PAYLOAD }, "en");
    expect(html).toContain("EU gas storage · Gas Infrastructure Europe (GIE)");
    expect(html).toContain("Net withdrawal 4,319 GWh/d");
    expect(html).toContain("d/d");
    expect(html).toContain("Germany");
    expect(html).toContain("in storage 635.9 TWh / capacity 1,132.4 TWh");
    expect(html).not.toContain("EU 가스 저장고");
    expect(html).not.toContain("순인출");
  });

  it("확인 중과 실패 상태에서는 값을 지어내지 않는다", () => {
    const loading = render({ kind: "loading" });
    expect(loading).toContain("유럽 가스인프라협회(GIE) 저장고 충전율을 확인하는 중");
    expect(loading).not.toContain("data-eu-gas-eu");

    const error = render({ kind: "error" });
    expect(error).toContain("data-eu-gas-unverified");
    expect(error).toContain("추측해서 채우지 않고 비워 둡니다");
    expect(error).not.toContain("data-eu-gas-fill");
    expect(error).not.toContain("data-eu-gas-country");
  });

  it("키 없이 거부되면 needsKey 안내를 띄우고 값을 비워 둔다", () => {
    const html = render({
      kind: "needs-key",
      payload: {
        ...PAYLOAD,
        ok: false,
        available: false,
        needsKey: "GIE_API_KEY",
        eu: { ...EU_SNAPSHOT, ok: false, fillPct: null },
      },
    });
    expect(html).toContain("data-eu-gas-needs-key");
    expect(html).toContain("GIE_API_KEY");
    expect(html).not.toContain("data-eu-gas-fill");
    expect(html).not.toContain("56.16%");
  });

  it("못 받은 나라는 자료 없음으로 두고 나머지 나라는 그대로 그린다", () => {
    const html = render({
      kind: "ok",
      payload: {
        ...PAYLOAD,
        countries: [
          country("DE", "독일", "Germany", { ok: false, fillPct: null, fillChangePctPt: null, netWithdrawalGwhD: null }),
          ...PAYLOAD.countries.slice(1),
        ],
      },
    });
    const deRow = html.split('data-eu-gas-country="DE"')[1]!.split("</li>")[0]!;
    expect(deRow).toContain("data-eu-gas-missing");
    expect(deRow).toContain("자료 없음");
    expect(deRow).not.toContain("44.62%");
    expect(html).toContain("73.50%");
  });

  it("직전 가스데이가 없으면 하루 변화를 비워 둔다", () => {
    const html = render({
      kind: "ok",
      payload: {
        ...PAYLOAD,
        eu: { ...EU_SNAPSHOT, fillChangePctPt: null, previousGasDay: null, previousFillPct: null },
      },
    });
    expect(html).toContain("직전 가스데이 없음");
    expect(html).not.toContain("▼ −0.33%p");
  });
});
