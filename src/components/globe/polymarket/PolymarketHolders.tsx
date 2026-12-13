"use client";

import { DESK_HAIRLINE, DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PolymarketHoldersPayload } from "@/lib/polymarket/types";

/**
 * 실제 포지션을 들고 쓴 코멘트 — Polymarket Gamma comments(holders_only).
 * 글은 그대로 인용한다. 요약도 평가도 붙이지 않는다.
 * 누가 얼마를 어느 쪽에 걸었는지만 옆에 적어, 읽는 사람이 무게를 가늠하게 한다.
 * 매매 권유가 아니다.
 */

function sharesLabel(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 10_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return n.toLocaleString("ko-KR");
}

function timeLabel(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toISOString().slice(5, 16).replace("-", "/").replace("T", " ");
}

export function PolymarketHolders({
  lang,
  data,
  loading,
}: {
  lang: LabelLanguage;
  data: PolymarketHoldersPayload | null;
  loading: boolean;
}) {
  const en = lang === "en";
  return (
    <div className={`rounded-[2px] border ${DESK_HAIRLINE} bg-amber-500/[0.03]`} data-polymarket-holders>
      <div className="flex items-center justify-between border-b border-amber-600/15 px-1.5 py-0.5">
        <span className={`truncate ${DESK_LABEL}`}>{en ? "Position holders" : "실제 포지션 보유자 시각"}</span>
        <span className="shrink-0 font-mono text-micro text-amber-200/45">
          {data ? (en ? `${data.holderCount} holders` : `${data.holderCount}명`) : ""}
        </span>
      </div>

      {loading ? (
        <p className="px-1.5 py-1 text-micro text-amber-200/50">{en ? "Loading holder comments…" : "보유자 코멘트를 불러오는 중…"}</p>
      ) : !data || data.notes.length === 0 ? (
        <p className="px-1.5 py-1 text-micro leading-snug text-amber-200/50">
          {data?.messages[0] ?? (en ? "No holder comment to quote." : "인용할 보유자 코멘트가 없습니다.")}
        </p>
      ) : (
        <ul className="divide-y divide-amber-600/12">
          {data.notes.map((note) => (
            <li key={note.id} className="px-1.5 py-1">
              <p className="text-micro leading-snug text-amber-100/85">“{note.body}”</p>
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 font-mono text-micro text-amber-200/45">
                <span className="max-w-[8rem] truncate text-amber-200/65">{note.author}</span>
                {note.position ? (
                  <span
                    className={
                      note.position.side === "yes" ? "text-emerald-200/85" : "text-rose-200/85"
                    }
                  >
                    {note.position.side === "yes" ? (en ? "Yes" : "Yes") : "No"} {sharesLabel(note.position.shares)}
                    {en ? " sh" : "주"}
                    {note.position.usd != null ? ` · ≈$${sharesLabel(note.position.usd)}` : ""}
                  </span>
                ) : null}
                <span>{timeLabel(note.at)}</span>
                {note.reactions > 0 ? <span>♥ {note.reactions}</span> : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between border-t border-amber-600/15 px-1.5 py-0.5">
        <span className="text-micro text-amber-200/40">{en ? "Quoted as written. Not a call to trade." : "글은 원문 그대로 인용했습니다. 매매 권유가 아닙니다."}</span>
        {data && data.notes[0] ? (
          <a
            href={data.notes[0].url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 font-mono text-micro text-amber-200/60 underline-offset-2 hover:text-amber-50 hover:underline"
          >
            {en ? "event ↗" : "사건 페이지 ↗"}
          </a>
        ) : null}
      </div>
      {data && data.totalShares > 0 ? (
        <p className={`${DESK_NUM} px-1.5 pb-1 text-micro text-amber-200/35`}>
          {en
            ? `${sharesLabel(data.totalShares)} shares held by the quoted comments on this question`
            : `인용한 코멘트가 이 질문에 든 주식 ${sharesLabel(data.totalShares)}주`}
        </p>
      ) : null}
    </div>
  );
}
