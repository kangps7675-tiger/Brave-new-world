"use client";

import { useEffect, useState } from "react";
import type { Chokepoint } from "@/data/chokepoints";
import { useLandingLanguage } from "@/lib/landingLanguage";
import { pickChokepointMarkets, pickChokepointNews } from "@/lib/chokepointLive";
import { aisShadowTargetForSlug } from "@/lib/aisShadowCrossObservation";
import { AisShadowCrossObservationCard } from "@/components/globe/AisShadowCrossObservationCard";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolymarketMarket } from "@/lib/polymarket/types";
import { ChokepointLoadingSkeleton } from "./ChokepointLoadingSkeleton";

/**
 * 길목 하나에 모이는 «지금» — 이 길목 이름이 들어간 최신 속보와 예측 시장.
 * 확인 상태(확인·유력)는 여기서 붙이지 않는다. 이름이 제목에 있다는 것까지만 말한다.
 */

type Load<T> = { state: "loading" } | { state: "ready"; data: T } | { state: "failed" };

function ago(iso: string, en: boolean): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  const m = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.floor(m / 60);
  if (h < 24) return en ? `${h}h ago` : `${h}시간 전`;
  const d = Math.floor(h / 24);
  return en ? `${d}d ago` : `${d}일 전`;
}

export default function ChokepointLive({ cp }: { cp: Pick<Chokepoint, "name" | "aliases" | "slug"> }) {
  const en = useLandingLanguage() === "en";
  const [news, setNews] = useState<Load<NewsStreamItem[]>>({ state: "loading" });
  const [markets, setMarkets] = useState<Load<PolymarketMarket[]>>({ state: "loading" });

  useEffect(() => {
    let alive = true;
    fetch("/api/news-stream")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("news"))))
      .then((d) => alive && setNews({ state: "ready", data: pickChokepointNews(d, cp) }))
      .catch(() => alive && setNews({ state: "failed" }));
    fetch("/api/polymarket?limit=20")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("pm"))))
      .then((d: { markets?: PolymarketMarket[] }) => alive && setMarkets({ state: "ready", data: pickChokepointMarkets(d.markets, cp) }))
      .catch(() => alive && setMarkets({ state: "failed" }));
    return () => {
      alive = false;
    };
  }, [cp]);

  const shadowTarget = aisShadowTargetForSlug(cp.slug);

  return (
    <section
      className="mt-12"
      data-chokepoint-live
      aria-busy={news.state === "loading" || markets.state === "loading"}
    >
      <h2 className="text-xl font-semibold text-white">{en ? "Right now" : "지금 이 길목"}</h2>
      {shadowTarget ? (
        <div className="mt-4" data-chokepoint-ais-shadow>
          <AisShadowCrossObservationCard chokeId={shadowTarget.id} lang={en ? "en" : "ko"} />
        </div>
      ) : null}
      <p className="mt-1 text-sm text-white/45">
        {en
          ? `Items whose title or question names ${cp.name.en} or an alias. Not a verdict on any of them.`
          : "제목이나 질문에 이 길목 이름이 들어간 것만 모읍니다. 사실 판정은 아닙니다."}
      </p>

      <h3 className="mt-5 text-sm font-medium text-white/80">{en ? "Latest news" : "최신 속보"}</h3>
      {news.state === "loading" ? (
        <ChokepointLoadingSkeleton lines={3} />
      ) : news.state === "failed" ? (
        <p className="mt-2 text-sm text-white/50">{en ? "Could not load the news stream." : "속보를 받지 못했습니다."}</p>
      ) : news.data.length === 0 ? (
        <p className="mt-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/50">
          {en ? "No item in the current stream names this strait." : "지금 스트림에는 이 길목 이름이 든 속보가 없습니다."}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-white/10 rounded-lg border border-white/10">
          {news.data.map((item) => (
            <li key={item.id} className="px-4 py-3 text-sm">
              <a href={item.link} target="_blank" rel="noopener noreferrer" className="text-white underline-offset-4 hover:underline">
                {en ? item.title : item.titleKo ?? item.title}
              </a>
              <div className="mt-1 text-caption text-white/40">
                {item.publisher ?? item.source} · {ago(item.pubDate, en)}
              </div>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-6 text-sm font-medium text-white/80">{en ? "Prediction markets" : "예측 시장"}</h3>
      {markets.state === "loading" ? (
        <ChokepointLoadingSkeleton lines={3} />
      ) : markets.state === "failed" ? (
        <p className="mt-2 text-sm text-white/50">{en ? "Could not load markets." : "예측 시장을 받지 못했습니다."}</p>
      ) : markets.data.length === 0 ? (
        <p className="mt-2 rounded-lg border border-white/10 bg-white/[0.03] px-4 py-3 text-sm text-white/50">
          {en ? "No open market in the current list names this strait." : "지금 목록에는 이 길목 이름이 든 시장이 없습니다."}
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-white/10 rounded-lg border border-white/10">
          {markets.data.map((m) => (
            <li key={m.id} className="flex items-baseline justify-between gap-4 px-4 py-3 text-sm">
              <a href={m.url} target="_blank" rel="noopener noreferrer" className="min-w-0 text-white underline-offset-4 hover:underline">
                {m.question}
              </a>
              <span className="shrink-0 tabular-nums text-white">{Math.round(m.probability * 100)}%</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
