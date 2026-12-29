/**
 * Yahoo Finance — 비공식 시세 소스의 상업화 전환 기준 (노란불 4).
 *
 * ── 지금 상태 (2026-12-29) ──────────────────────────────────────────
 *  시세 보드·차트·매크로가 Yahoo Finance 에 의존한다. 상업 티어에서도 **끄지 않는다** —
 *  지금 게이트로 끄면 시장 보드가 통째로 비기 때문이다. 대신 `sourceCatalog.ts` 의
 *  `market-quotes-yahoo` · `market-quotes-sp500` 이 `license-required` 라서
 *  `npm run verify:commercial:paid` 가 빌드를 막고, 유료 출시 전에 교체를 강제한다.
 *
 * ── 호출 지점 ───────────────────────────────────────────────────────
 *  - `src/lib/stockTickersFetch.ts` — yahoo-finance2 quote/chart (`/api/stock-tickers`)
 *  - `src/lib/sp500Quotes.ts` — yahoo-finance2 quote (`/api/sp500-heatmap`)
 *  - `src/lib/stockHistory.ts` — `query1.finance.yahoo.com/v8/finance/chart` (`/api/stock-tickers/history`)
 *  - `src/lib/macroDeskSignals.ts` — ^MOVE · HG=F · GC=F 일봉 (`/api/macro-desk`)
 *  - `src/lib/commodityPolymarketOverlay.ts` — 원자재 일봉 (오버레이)
 *
 * ── 상업화 전환 시 교체 ─────────────────────────────────────────────
 *  1) 매크로·금리·환율·유가: FRED(`FRED_API_KEY` 이미 사용 · 미 정부 퍼블릭 도메인,
 *     `src/lib/fred.ts`) 확대.
 *  2) 주가·지수·선물: Databento·CME(`market-quotes-databento-cme`, license-required) 또는
 *     상업 시세 라이선스 계약. 교체 전에는 유료 출시 불가.
 *  3) 라이선스 없이 Yahoo 를 유료 화면에서 계속 쓰는 것은 이용약관 위반 — 허용하지 않는다.
 *
 * `yahooFinanceNotice.test.ts` 가 이 기준(카탈로그 상태 · 호출 모듈의 경고 주석 ·
 * docs/commercial-licensing.md 절)을 고정한다.
 *
 * @see docs/commercial-licensing.md — "노란불 4종"
 */

export const YAHOO_FINANCE_COMMERCIAL_STANCE = {
  /** 카탈로그에서 license-required 로 남아 있어야 하는 레이어 */
  sourceLayerIds: ["market-quotes-yahoo", "market-quotes-sp500"] as const,
  /** 상업 티어 런타임 차단: 의도적으로 없음 (시장 보드 유지) */
  runtimeGate: "none" as const,
  /** 유료 출시 전에 옮겨갈 원천 */
  replacement: "FRED(FRED_API_KEY) 확대 + Databento·CME 또는 상업 시세 라이선스",
  /** 호출 모듈 머리말에 박아 두는 경고 주석 마커 — 지우지 말 것 */
  sourceMarker: "COMMERCIAL-WARNING(yahoo-finance)",
  sourceFiles: [
    "src/lib/stockTickersFetch.ts",
    "src/lib/sp500Quotes.ts",
    "src/lib/stockHistory.ts",
    "src/lib/macroDeskSignals.ts",
    "src/lib/commodityPolymarketOverlay.ts",
  ] as const,
} as const;
