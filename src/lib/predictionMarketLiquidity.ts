/**
 * 예측시장(Polymarket·Kalshi) 유동성·얇은 호가 필터.
 *
 * 거래대금과 유동성이 얇은 마켓은 몇 건의 체결만으로 확률이 ±15%p 튄다. 그걸 실시간 급등락
 * Flash나 선행 급변 트리거로 띄우면 트레이더에게는 허수 신호다. 그래서 얇은 마켓은
 *  - 상단 급등락 Flash 알림(`usePolymarketSpikeAlerts`)과
 *  - 화약고 축의 예측시장 급변 트리거(`preConflictConvergence` · `militaryPrepositioning`)
 * 에서 뺀다.
 * 반대로 목록·카드에서는 숨기지 않고 「유동성 얇음」 경고 배지와 24시간 거래대금·유동성(·스프레드)을
 * 붙여, 트레이더가 호가 깊이를 보고 스스로 판단하게 한다.
 *
 * 기준은 사람이 정한 시작값이다. 값이 없는 마켓을 「얇다」고 지어내지 않는다 — 확인 불가로 가른다.
 * 매수·매도·추천 문구는 만들지 않는다.
 */

/** 유동성이 이보다 작으면 얇다(달러). Polymarket gamma의 `liquidityNum`·`liquidity` */
export const THIN_LIQUIDITY_MIN_USD = 1_000;
/** 24시간 거래대금이 이보다 작으면 얇다(달러). Polymarket `volume24hr`, Kalshi `volume_24h_fp` */
export const THIN_VOLUME_24H_MIN_USD = 2_000;

export type PredictionLiquidityInput = {
  volume24h?: number | null;
  liquidity?: number | null;
};

export type PredictionLiquidityState = "ok" | "thin" | "unverified";

export type PredictionLiquidityAssessment = {
  state: PredictionLiquidityState;
  /** 기준 아래로 떨어진 항목 — 화면 접힘·검증용 */
  thinReasons: Array<"volume24h" | "liquidity">;
  /** 상단 급등락 Flash·선행 급변 트리거에 쓸 수 있는가 */
  alertEligible: boolean;
};

function finite(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** 거래대금·유동성 값으로 얇음·확인 불가·충분을 가른다 */
export function assessPredictionLiquidity(
  market: PredictionLiquidityInput | null | undefined,
): PredictionLiquidityAssessment {
  const volume = finite(market?.volume24h);
  const liquidity = finite(market?.liquidity);
  const thinReasons: Array<"volume24h" | "liquidity"> = [];
  if (volume != null && volume < THIN_VOLUME_24H_MIN_USD) thinReasons.push("volume24h");
  if (liquidity != null && liquidity < THIN_LIQUIDITY_MIN_USD) thinReasons.push("liquidity");
  if (thinReasons.length > 0) return { state: "thin", thinReasons, alertEligible: false };
  if (volume == null && liquidity == null) return { state: "unverified", thinReasons: [], alertEligible: false };
  return { state: "ok", thinReasons: [], alertEligible: true };
}

/** 유동성이 기준 아래로 확인됐다 */
export function isThinPredictionMarket(market: PredictionLiquidityInput | null | undefined): boolean {
  return assessPredictionLiquidity(market).state === "thin";
}

/** 거래대금·유동성 값이 둘 다 없어 확인하지 못했다 */
export function isPredictionLiquidityUnverified(market: PredictionLiquidityInput | null | undefined): boolean {
  return assessPredictionLiquidity(market).state === "unverified";
}

/** 상단 급등락 Flash·선행 급변 트리거 후보인가 — 얇거나 확인 불가면 막는다 */
export function allowsPredictionSurge(market: PredictionLiquidityInput | null | undefined): boolean {
  return assessPredictionLiquidity(market).alertEligible;
}

/**
 * 급등 감시에 넣을 가격만 고른다.
 * 캐시·스테일 값, 마켓 메타가 없는 토큰, 유동성이 얇거나 확인 불가한 마켓은 뺀다.
 */
export function surgeWatchPrices(
  prices: ReadonlyMap<string, { price: number; stale?: boolean }>,
  marketByToken: ReadonlyMap<string, PredictionLiquidityInput>,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const [tokenId, entry] of prices) {
    if (!tokenId || entry.stale) continue;
    const market = marketByToken.get(tokenId);
    if (!market) continue;
    if (!allowsPredictionSurge(market)) continue;
    out.set(tokenId, entry.price);
  }
  return out;
}

/* ── 표시 ─────────────────────────────────────────────────── */

/** 달러를 짧게 — $1.2k · $15k · $1.1M · $800 */
export function formatLiquidityUsd(usd: number | null | undefined): string {
  if (typeof usd !== "number" || !Number.isFinite(usd) || usd < 0) return "—";
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (usd >= 10_000) return `$${(usd / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  if (usd >= 1000) return `$${(usd / 1000).toFixed(2).replace(/\.?0+$/, "")}k`;
  return `$${Math.round(usd)}`;
}

/** Kalshi 예스 호가 스프레드(센트) — bid·ask가 둘 다 있을 때만. 없으면 null */
export function kalshiSpreadCents(market: { yesBid?: number | null; yesAsk?: number | null }): number | null {
  const bid = market.yesBid;
  const ask = market.yesAsk;
  if (typeof bid !== "number" || typeof ask !== "number") return null;
  if (!Number.isFinite(bid) || !Number.isFinite(ask)) return null;
  if (bid < 0 || ask > 1 || ask < bid) return null;
  return Math.round((ask - bid) * 100);
}

export type PredictionLiquidityNotice = {
  state: PredictionLiquidityState;
  /** 얇을 때만 배지 글자 —「유동성 얇음」 / 「Thin liquidity」 */
  badge: string | null;
  /** 24시간 거래대금·유동성·스프레드 한 줄. 아무 값도 없으면 null */
  detail: string | null;
  /** 마우스를 올리면 보이는 기준 설명 */
  title: string;
};

/**
 * 목록 한 줄·카드에 붙일 경고 문구.
 *  - thin: 「유동성 얇음」 배지 + `24h $1.2k · 유동성 $800`(스프레드가 있으면 함께)
 *  - unverified: 배지 없이 `거래대금·유동성 미확인`
 *  - ok: 배지 없음. 거래대금·유동성은 상세 카드가 보여 준다
 */
export function predictionLiquidityNotice(
  market: PredictionLiquidityInput,
  lang: "ko" | "en",
  options?: { spreadCents?: number | null },
): PredictionLiquidityNotice {
  const en = lang === "en";
  const assessment = assessPredictionLiquidity(market);
  const volume = finite(market.volume24h);
  const liquidity = finite(market.liquidity);
  const spread = typeof options?.spreadCents === "number" && Number.isFinite(options.spreadCents) ? options.spreadCents : null;
  const title = en
    ? `Thin market: 24h volume under $${THIN_VOLUME_24H_MIN_USD.toLocaleString("en-US")} or liquidity under $${THIN_LIQUIDITY_MIN_USD.toLocaleString("en-US")} is excluded from surge alerts.`
    : `유동성 얇음: 24시간 거래대금 $${THIN_VOLUME_24H_MIN_USD.toLocaleString("en-US")} 미만 또는 유동성 $${THIN_LIQUIDITY_MIN_USD.toLocaleString("en-US")} 미만인 마켓은 급변 알림에서 뺍니다.`;
  const parts: string[] = [`24h ${formatLiquidityUsd(volume)}`];
  parts.push(en ? `liq ${formatLiquidityUsd(liquidity)}` : `유동성 ${formatLiquidityUsd(liquidity)}`);
  if (spread != null) parts.push(en ? `spread ${spread}¢` : `스프레드 ${spread}¢`);
  const detail = parts.join(" · ");

  if (assessment.state === "thin") {
    return {
      state: "thin",
      badge: en ? "Thin liquidity" : "유동성 얇음",
      detail,
      title,
    };
  }
  if (assessment.state === "unverified") {
    return {
      state: "unverified",
      badge: null,
      detail: en ? "Volume and liquidity unconfirmed" : "거래대금·유동성 미확인",
      title: en
        ? "No volume or liquidity value was received, so this market is not used for surge alerts."
        : "거래대금·유동성 값을 받지 못해 이 마켓은 급변 알림에 쓰지 않습니다.",
    };
  }
  return { state: "ok", badge: null, detail, title };
}
