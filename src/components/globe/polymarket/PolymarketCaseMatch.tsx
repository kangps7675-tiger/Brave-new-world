"use client";

import { useEffect, useState } from "react";
import { usePredictionMarketAllowed } from "./usePredictionMarketAllowed";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { matchKeywordIds, resolveMarketKeywords } from "@/lib/polymarket/keywords";
import type { PolymarketListPayload, PolymarketMarket } from "@/lib/polymarket/types";

/**
 * 양피지(사건 파일) 안에서 이 사건과 맞는 예측 마켓을 찾아 한 줄로 보여 준다.
 *
 * 목록은 도크의 「예측」 칸이 쓰는 것과 같은 응답이라, 이미 받아 둔 사본을 나눠 쓴다
 * (모듈 수준에서 한 번만 부른다). 맞는 마켓이 없으면 아무것도 그리지 않는다.
 * 누르면 도크의 「예측」 칸에서 그 마켓을 골라 준다.
 */

let listPromise: Promise<PolymarketListPayload | null> | null = null;

function loadList(): Promise<PolymarketListPayload | null> {
  if (!listPromise) {
    listPromise = fetch("/api/polymarket?limit=20")
      .then((res) => res.json() as Promise<PolymarketListPayload>)
      .catch(() => null);
  }
  return listPromise;
}

export function pickMarketForText(text: string, markets: PolymarketMarket[]): PolymarketMarket | null {
  const own = new Set(matchKeywordIds(text.toLowerCase()));
  const kw = resolveMarketKeywords([text]);
  if (kw.ids.length === 0) return null;
  let best: { market: PolymarketMarket; score: number } | null = null;
  for (const market of markets) {
    if (kw.theater && market.theater && market.theater !== kw.theater) continue;
    const shared = market.keywordIds.filter((id) => own.has(id));
    if (shared.length < 2) continue;
    const subjectHit = market.keywordIds.some((id) => kw.subjectIds.includes(id));
    if (!subjectHit) continue;
    const score = shared.length * 10 + Math.min(9, Math.round(market.probability * 10));
    if (!best || score > best.score) best = { market, score };
  }
  return best?.market ?? null;
}

export function PolymarketCaseMatch({
  lang,
  text,
  onOpen,
}: {
  lang: LabelLanguage;
  text: string;
  onOpen?: (market: PolymarketMarket) => void;
}) {
  const en = lang === "en";
  const [match, setMatch] = useState<PolymarketMarket | null>(null);
  const allowed = usePredictionMarketAllowed();

  useEffect(() => {
    let alive = true;
    if (!allowed || !text || text.length < 8) return undefined;
    void loadList().then((payload) => {
      if (!alive || !payload?.markets?.length) return;
      setMatch(pickMarketForText(text, payload.markets));
    });
    return () => {
      alive = false;
    };
  }, [text, allowed]);

  if (!allowed || !match) return null;

  return (
    <div className="mt-2 rounded-sm border border-[#6b4a22]/35 bg-[#efe0bf]/70 px-2 py-1.5" data-polymarket-case-match>
      <p className="text-micro font-semibold uppercase tracking-wide text-[#5c4020]/90">
        {en ? "Prediction market" : "예측 시장"}
      </p>
      <p className="mt-0.5 text-micro leading-snug text-[#3d2a12]">{match.question}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <span className="font-mono text-meta font-semibold tabular-nums text-[#3d2a12]">
          {(match.probability * 100).toFixed(1).replace(/\.0$/, "")}%
        </span>
        <span className="font-mono text-micro text-[#5c4020]/80">
          {en ? "24h " : "24시간 "}
          {match.change24h == null
            ? "—"
            : `${match.change24h > 0 ? "+" : ""}${(match.change24h * 100).toFixed(1)}%p`}
        </span>
        {onOpen ? (
          <button
            type="button"
            onClick={() => onOpen(match)}
            className="ml-auto rounded-sm border border-[#6b4a22]/45 px-1.5 py-0.5 text-micro text-[#3d2a12] hover:bg-[#e5d3aa]"
          >
            {en ? "Open chart" : "추이 보기"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
