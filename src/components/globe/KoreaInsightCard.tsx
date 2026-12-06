"use client";

import { useMemo } from "react";
import { linkEntry } from "@/data/koreaLinkMap";
import {
  cardEvidence,
  type Confidence,
  type KoreaCard,
  type Sentence,
} from "@/lib/insight/koreaCard";

const TAG_STYLE: Record<Sentence["tag"], string> = {
  사실: "bg-[#2f5d3a]/15 text-[#244a2d]",
  판단: "bg-[#8a5a12]/18 text-[#6b4408]",
  가정: "bg-[#5c4020]/12 text-[#5c4020]",
};

function Refs({ ids }: { ids: string[] }) {
  return (
    <span className="ml-1 align-baseline text-micro text-[#5c4020]/75">
      {ids.map((id) => {
        const e = linkEntry(id);
        const s = e?.sources[0];
        if (!e || !s) return null;
        return (
          <a
            key={id}
            href={s.url}
            target="_blank"
            rel="noopener noreferrer"
            title={`${e.labelKo} · ${e.confidence === "verified" ? "공식 출처" : "보도·민간 자료"} · ${s.name} · 확인 ${s.retrievedAt}`}
            className="mr-1 underline decoration-dotted"
            data-card-ref={id}
          >
            [{e.confidence === "verified" ? "공식" : "보도"}]
          </a>
        );
      })}
    </span>
  );
}

function Line({ s, confidence }: { s: Sentence; confidence?: Confidence }) {
  return (
    <li className="text-meta leading-relaxed" data-card-sentence={s.tag}>
      <span className={`mr-1.5 rounded-sm px-1 text-micro font-semibold ${TAG_STYLE[s.tag]}`}>
        {s.tag}
        {s.tag === "판단" && confidence ? ` · 확신도 ${confidence}` : ""}
      </span>
      {s.text}
      {"refs" in s ? <Refs ids={s.refs} /> : null}
    </li>
  );
}

/**
 * 「한국 시점」 인사이트 카드. 요약이 아니라 그래서 한국에는 무엇이 달라지나를 적는다.
 * 사실·판단·가정을 문장마다 표시하고, 판단에는 확신도를, 사실에는 출처(공식/보도)를 단다.
 * 접힌 채로 시작한다 — 원문이 먼저이고, 이 카드는 원문 위에 얹은 우리의 해석이다.
 */
export function KoreaInsightCard({ card, defaultOpen = false }: { card: KoreaCard; defaultOpen?: boolean }) {
  const ev = useMemo(() => cardEvidence(card, Date.now()), [card]);
  return (
    <details open={defaultOpen || undefined} className="rounded-sm border border-[#2f5d3a]/40 bg-[#f4f1e2] text-[#2a1c0a]" data-korea-card={card.id}>
      <summary className="cursor-pointer select-none px-2.5 py-1.5 text-meta font-semibold text-[#244a2d]">
        한국 시점 · {card.title}
        <span className="ml-1.5 rounded-sm bg-[#8a5a12]/18 px-1 text-micro font-normal text-[#6b4408]">우리의 해석 · 검수 전</span>
      </summary>
      <div className="space-y-2.5 px-2.5 pb-2.5">
        <p className="text-micro leading-relaxed text-[#5c4020]">{card.lead}</p>
        {defaultOpen ? null : (
          <a
            href="/korea"
            target="_blank"
            rel="noopener"
            data-korea-full-link
            className="inline-block text-micro font-semibold text-[#244a2d] underline underline-offset-2"
          >
            한국 시점 브리핑 전체 보기 ↗
          </a>
        )}

        <section data-card-section="exposure">
          <p className="text-micro font-semibold text-[#3d2a12]">1. 한국이 얼마나 걸려 있나</p>
          <ul className="mt-1 grid gap-1.5">{card.exposure.map((s) => <Line key={s.text} s={s} />)}</ul>
        </section>

        <section data-card-section="recent">
          <p className="text-micro font-semibold text-[#3d2a12]">2. 최근 한국 기업에 직접 닿은 일</p>
          <ul className="mt-1 grid gap-1.5">{card.recent.map((s) => <Line key={s.text} s={s} />)}</ul>
        </section>

        <section data-card-section="tradeoffs">
          <p className="text-micro font-semibold text-[#3d2a12]">3. 한국이 얻을 수 있는 것과 잃을 수 있는 것</p>
          <div className="mt-1 grid gap-2">
            {card.tradeoffs.map((t) => (
              <div key={t.title} className="rounded-sm border border-[#6b4a22]/25 bg-[#fffdf6]/70 px-2 py-1.5">
                <p className="text-micro font-semibold text-[#5c4020]">{t.title}</p>
                <ul className="mt-1 grid gap-1.5">
                  <li className="text-micro text-[#2f5d3a]">얻을 수 있는 것</li>
                  <Line s={t.gain} confidence={t.gain.confidence} />
                  <li className="text-micro text-[#8a2a1a]">잃을 수 있는 것</li>
                  <Line s={t.risk} confidence={t.risk.confidence} />
                </ul>
              </div>
            ))}
          </div>
        </section>

        <section data-card-section="assumptions">
          <p className="text-micro font-semibold text-[#3d2a12]">4. 이 카드가 깔고 있는 가정</p>
          <ul className="mt-1 grid gap-1.5">{card.assumptions.map((s) => <Line key={s.text} s={s} />)}</ul>
        </section>

        <section data-card-section="signals">
          <p className="text-micro font-semibold text-[#3d2a12]">5. 앞으로 지켜볼 신호</p>
          <ul className="mt-1 grid gap-1">
            {card.signals.map((g) => (
              <li key={g.text} className="text-meta leading-relaxed">
                {g.text}
                <span className="ml-1 text-micro text-[#5c4020]/75">확인처: {g.where}</span>
              </li>
            ))}
          </ul>
        </section>

        <p className="border-t border-[#6b4a22]/25 pt-1.5 text-micro leading-relaxed text-[#5c4020]/85" data-card-evidence>
          근거 {ev.entries.length}건 — 공식 출처 {ev.verified}건, 보도·민간 자료 {ev.secondary}건
          {ev.oldestRetrievedAt ? `. 가장 오래된 확인일 ${ev.oldestRetrievedAt}` : ""}
          {ev.stale.length > 0 ? `. 확인 주기를 넘긴 근거 ${ev.stale.length}건(${ev.stale.map((e) => e.labelKo).join(", ")})` : ""}
          . 값에 없는 내용은 쓰지 않았고, 확인하지 못한 것은 그렇다고 적었습니다. 정책을 권하는 글이 아닙니다.
        </p>
      </div>
    </details>
  );
}
