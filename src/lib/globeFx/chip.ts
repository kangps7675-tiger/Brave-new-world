/**
 * 시세 칩이 사건 점에서 튀어나옴 — 실제 좌표가 있는 FlashAlert에 실제 시세·확률 값이 붙어 있을 때만
 * 그 지도 좌표 위에 작은 칩을 띄운다.
 *
 * 받은 값만 쓴다: `marketSurge`(심볼·전일 대비 등락률) 또는 `market`(질문의 Yes 확률·24시간 변동).
 * 좌표가 없거나 값이 없으면 칩을 만들지 않는다 — 없는 시세를 지어내지 않는다.
 */

import type { FlashAlert } from "@/lib/flashAlert";
import { isValidFxPoint } from "./bus";

export type FxPriceChipTone = "up" | "down" | "neutral";

export type FxPriceChip = {
  id: string;
  text: string;
  tone: FxPriceChipTone;
  lat: number;
  lng: number;
};

type AlertLike = Pick<FlashAlert, "id" | "lat" | "lng"> & {
  market?: Pick<NonNullable<FlashAlert["market"]>, "probability" | "change"> | null;
  marketSurge?: Pick<NonNullable<FlashAlert["marketSurge"]>, "symbol" | "changePercent"> | null;
};

function signedPct(value: number): string {
  const abs = Math.abs(value);
  const text = abs >= 100 ? abs.toFixed(0) : abs >= 10 ? abs.toFixed(1) : abs.toFixed(2);
  return `${value > 0 ? "+" : value < 0 ? "-" : ""}${text.replace(/\.0+$|(\.\d*?)0+$/g, "$1")}%`;
}

export function fxChipFromAlert(alert: AlertLike | null | undefined): FxPriceChip | null {
  if (!alert || typeof alert.id !== "string" || alert.id.length === 0) return null;
  if (!isValidFxPoint(alert.lat, alert.lng)) return null;
  const lat = alert.lat as number;
  const lng = alert.lng as number;

  const surge = alert.marketSurge;
  if (surge && typeof surge.symbol === "string" && surge.symbol.trim() && typeof surge.changePercent === "number" && Number.isFinite(surge.changePercent)) {
    return {
      id: alert.id,
      text: `${surge.symbol.trim()} ${signedPct(surge.changePercent)}`,
      tone: surge.changePercent > 0 ? "up" : surge.changePercent < 0 ? "down" : "neutral",
      lat,
      lng,
    };
  }

  const market = alert.market;
  if (market && typeof market.probability === "number" && Number.isFinite(market.probability) && market.probability >= 0 && market.probability <= 1) {
    const pct = Math.round(market.probability * 100);
    const changePp = typeof market.change === "number" && Number.isFinite(market.change) ? market.change * 100 : null;
    const changeText = changePp != null && Math.abs(changePp) >= 0.05
      ? ` (${changePp > 0 ? "+" : "-"}${Math.abs(changePp).toFixed(1).replace(/\.0$/, "")}%p)`
      : "";
    return {
      id: alert.id,
      text: `Yes ${pct}%${changeText}`,
      tone: changePp == null ? "neutral" : changePp > 0 ? "up" : changePp < 0 ? "down" : "neutral",
      lat,
      lng,
    };
  }

  return null;
}

export const FX_CHIP_STYLE: Record<FxPriceChipTone, { border: string; color: string }> = {
  up: { border: "rgba(52, 211, 153, 0.85)", color: "#6ee7b7" },
  down: { border: "rgba(248, 113, 113, 0.85)", color: "#fca5a5" },
  neutral: { border: "rgba(148, 163, 184, 0.85)", color: "#cbd5e1" },
};
