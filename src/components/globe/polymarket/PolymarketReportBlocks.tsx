"use client";

import { useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { LeadTimeline } from "@/lib/polymarket/leadTimeline";
import type { PolymarketGap, PolymarketWhalesPayload } from "@/lib/polymarket/types";
import { useTypedValue } from "@/components/globe/polymarket/useTypedValue";
import { PolymarketWalletInspector } from "@/components/globe/polymarket/PolymarketWalletInspector";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_PAPER_SOFT, PM_RULE, PM_WARN } from "@/components/globe/polymarket/paper";
import { LineIcon } from "@/components/ui/LineIcon";

/** 종이 위 작은 대문자 라벨 */
export function PaperLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="font-mono text-micro uppercase tracking-[0.12em]" style={{ color: PM_FAINT }}>
      {children}
    </span>
  );
}

function money(usd: number, en: boolean): string {
  return `$${usd.toLocaleString(en ? "en-US" : "ko-KR", { maximumFractionDigits: 0 })}`;
}

function localTime(iso: string, en: boolean): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  // 화면은 보는 사람의 시간대 — 원본은 UTC ISO로 남아 있다
  return new Date(ts).toLocaleString(en ? "en-US" : "ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/**
 * 괴리 배지 — 시장과 현장이 어긋났을 때만 결론 옆에 붙는다.
 * 판정 보류(unknown)는 배지가 아니라 흐린 한 줄로 남긴다.
 */
export function PolymarketGapBadge({ gap, lang }: { gap: PolymarketGap; lang: LabelLanguage }) {
  const en = lang === "en";
  const { text } = useTypedValue(gap.summary, { msPerChar: 12, maxMs: 900 });
  if (!gap.detected && gap.kind === "none") return null;
  const detected = gap.detected;
  return (
    <div
      className="flex flex-col gap-1 border px-2.5 py-2"
      style={{
        borderColor: detected ? PM_ALERT : PM_RULE,
        background: detected ? "rgba(142,42,32,0.06)" : "transparent",
      }}
      data-polymarket-gap={gap.kind}
    >
      <span className="flex flex-wrap items-center gap-1.5 font-mono text-micro font-bold uppercase tracking-[0.1em]" style={{ color: detected ? PM_ALERT : PM_FAINT }}>
        {detected ? <span aria-hidden>⚠</span> : null}
        {gap.headline || (en ? "Divergence: not enough to judge" : "괴리 판정 보류")}
      </span>
      <p className="text-caption leading-snug" style={{ color: detected ? PM_INK : PM_MUTED }}>
        {text}
      </p>
      {detected && gap.basis.length > 0 ? (
        <p className="font-mono text-micro leading-snug" style={{ color: PM_FAINT }}>
          {gap.basis.join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

/**
 * 선행 타임라인 — 실제 시각이 있는 줄만 그린다.
 * 선행 신호가 없으면 «선행 신호 없음» 한 줄을 남기고 빈 줄을 만들지 않는다.
 */
export function PolymarketLeadTimeline({ timeline, lang }: { timeline: LeadTimeline; lang: LabelLanguage }) {
  const en = lang === "en";
  if (timeline.rows.length === 0) return null;
  const leadRow = timeline.rows.find((row) => row.kind === "signal");
  const moveRow = timeline.rows.find((row) => row.kind === "move");
  const confirmRow = timeline.rows.find((row) => row.kind === "confirm");
  const stamp = (row: typeof leadRow) =>
    row ? (row.precision === "date" ? localTime(row.at, en).slice(0, 5) : localTime(row.at, en)) : "";

  const Row = ({
    tag,
    time,
    title,
    detail,
    color,
  }: {
    tag: string;
    time: string;
    title: string;
    detail?: string;
    color: string;
  }) => (
    <div className="flex items-start gap-2">
      <span className="mt-[3px] shrink-0 font-mono text-micro font-bold uppercase tracking-[0.08em]" style={{ color }}>
        {tag}
      </span>
      <span className="shrink-0 font-mono text-micro tabular-nums" style={{ color: PM_MUTED }}>
        {time}
      </span>
      <span className="min-w-0">
        <span className="block text-caption leading-snug" style={{ color: PM_INK }}>
          {title}
        </span>
        {detail ? (
          <span className="mt-0.5 block font-mono text-micro leading-snug" style={{ color: PM_FAINT }}>
            {detail}
          </span>
        ) : null}
      </span>
    </div>
  );

  return (
    <div className="border px-2.5 py-2" style={{ borderColor: PM_RULE, background: PM_PAPER_SOFT }} data-polymarket-timeline>
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <PaperLabel>{en ? "Lead time · real timestamps" : "선행 타임라인 · 실제 시각"}</PaperLabel>
        <span className="font-mono text-micro" style={{ color: timeline.hasLead ? PM_OK : PM_FAINT }}>
          {timeline.hasLead
            ? en
              ? `${timeline.leadMinutes} min ahead of the move`
              : `급변 ${timeline.leadMinutes}분 전에 선행 신호`
            : en
              ? "No timestamped signal ahead"
              : "선행 신호 없음"}
        </span>
      </div>
      <div className="mt-1.5 flex flex-col gap-1">
        {leadRow ? <Row tag={en ? "signal" : "선행"} time={stamp(leadRow)} title={leadRow.detail} color={PM_WARN} /> : null}
        {moveRow ? <Row tag={en ? "move" : "급변"} time={stamp(moveRow)} title={moveRow.label} detail={moveRow.detail} color={PM_INK} /> : null}
        {confirmRow ? <Row tag={en ? "after" : "확인"} time={stamp(confirmRow)} title={confirmRow.detail} color={PM_MUTED} /> : null}
      </div>
      <p className="mt-1 font-mono text-micro leading-snug" style={{ color: PM_FAINT }}>
        {en
          ? "Times are as reported (news to the minute, documents to the day). Fire and front-line data are counted per day and have no minute, so they are left out."
          : "시각은 원본 그대로입니다(뉴스는 분까지, 문서는 발행일까지). 화재·전선 자료는 일 단위 집계라 분 단위 시각이 없어 넣지 않았습니다."}
      </p>
    </div>
  );
}

/** 최근 큰손 체결 — 방향은 side·outcome 그대로. 금액은 주식 수 × 체결가. */
export function PolymarketWhales({
  lang,
  data,
  loading,
  posts = [],
}: {
  lang: LabelLanguage;
  data: PolymarketWhalesPayload | null;
  loading: boolean;
  /** 고래 알람 텔레그램 채널에서 이 마켓에 맞는 글 (실제 게시 시각) */
  posts?: Array<{ channel: string; text: string; at: string; url: string | null }>;
}) {
  const en = lang === "en";
  const [openWallet, setOpenWallet] = useState<{ address: string; alias: string | null } | null>(null);
  return (
    <div className="border px-2.5 py-2" style={{ borderColor: PM_RULE }} data-polymarket-whales>
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <PaperLabel>{en ? "Whale trades" : "최근 큰손 체결"}</PaperLabel>
        <span className="font-mono text-micro" style={{ color: PM_FAINT }}>
          {data?.ok
            ? en
              ? `≥ ${money(data.minUsd, en)} each`
              : `건당 ${money(data.minUsd, en)} 이상`
            : ""}
        </span>
      </div>

      {loading ? (
        <p className="mt-1 text-caption" style={{ color: PM_MUTED }}>
          {en ? "Loading large trades…" : "큰손 체결을 불러오는 중…"}
        </p>
      ) : !data ? (
        <p className="mt-1 text-caption" style={{ color: PM_MUTED }}>
          {en ? "Large trades could not be loaded." : "큰손 체결을 받지 못했습니다."}
        </p>
      ) : !data.ok ? (
        <p className="mt-1 text-caption" style={{ color: PM_MUTED }}>
          {en ? "Large trades could not be loaded." : "큰손 체결을 받지 못했습니다."}
        </p>
      ) : data.trades.length === 0 ? (
        <p className="mt-1 text-caption" style={{ color: PM_MUTED }}>
          {en ? `No trade of ${money(data.minUsd, en)} or more on record.` : `${money(data.minUsd, en)} 이상 체결이 기록에 없습니다.`}
        </p>
      ) : (
        <>
          <ul className="mt-1 divide-y" style={{ borderColor: PM_RULE }}>
            {data.trades.map((trade) => {
              const label = trade.outcome.toLowerCase() === "yes" ? "Yes" : trade.outcome.toLowerCase() === "no" ? "No" : trade.outcome;
              const sideKo = trade.side === "buy" ? (en ? "BUY" : "매수") : en ? "SELL" : "매도";
              return (
                <li key={`${trade.wallet}-${trade.at}-${trade.usd}`} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-1">
                  <span className="font-mono text-micro tabular-nums" style={{ color: PM_MUTED }}>
                    {localTime(trade.at, en)}
                  </span>
                  <span className="font-mono text-caption font-bold" style={{ color: label === "Yes" ? PM_OK : PM_ALERT }}>
                    {label} {sideKo}
                  </span>
                  <span className="font-mono text-caption font-bold tabular-nums" style={{ color: PM_INK }}>
                    {money(trade.usd, en)}
                  </span>
                  <span className="font-mono text-micro tabular-nums" style={{ color: PM_FAINT }}>
                    {en ? `${trade.shares.toLocaleString("en-US", { maximumFractionDigits: 2 })} sh @ $${trade.price.toFixed(3)}` : `${trade.shares.toLocaleString("ko-KR", { maximumFractionDigits: 2 })}주 @ $${trade.price.toFixed(3)}`}
                  </span>
                  <span className="ml-auto flex items-center gap-1 font-mono text-micro" style={{ color: PM_MUTED }}>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenWallet((current) =>
                          current?.address.toLowerCase() === trade.wallet.toLowerCase()
                            ? null
                            : { address: trade.wallet, alias: trade.alias },
                        )
                      }
                      aria-expanded={openWallet?.address.toLowerCase() === trade.wallet.toLowerCase()}
                      className="underline decoration-dotted underline-offset-2 hover:decoration-solid"
                      style={{ color: PM_BODY }}
                      title={en ? "Read this wallet's positions" : "이 지갑의 포지션 보기"}
                    >
                      {trade.alias ?? `${trade.wallet.slice(0, 6)}…${trade.wallet.slice(-4)}`}
                    </button>
                    {trade.freshWallet === true ? (
                      <span
                        className="border px-1 font-mono text-micro font-bold"
                        style={{ borderColor: PM_WARN, color: PM_WARN, background: "rgba(169,99,27,0.12)" }}
                        title={
                          trade.walletPriorTrades != null
                            ? en
                              ? `Few trades before this one in the last 3 years (${trade.walletPriorTrades} prior trade${trade.walletPriorTrades === 1 ? "" : "s"})`
                              : `최근 3년 거래가 이 체결 전 ${trade.walletPriorTrades}건뿐인 지갑`
                            : en
                              ? "At most 5 prior trades in the last 3 years"
                              : "최근 3년 거래가 5건 이하인 지갑"
                        }
                        data-pm-fresh-whale
                      >
                        {en ? "Fresh Whale" : "신규 큰손"}
                        {trade.walletPriorTrades != null ? (en ? ` · ${trade.walletPriorTrades} prior` : ` · 이전 ${trade.walletPriorTrades}건`) : null}
                      </span>
                    ) : null}
                    {trade.walletFlag && !(trade.freshWallet === true && trade.walletFlag === "new") ? (
                      <span
                        className="border px-1"
                        style={{ borderColor: PM_WARN, color: PM_WARN }}
                        title={
                          trade.walletFlag === "new"
                            ? en
                              ? "Fewer than 6 activity events in the last 3 years"
                              : "최근 3년 활동 5건 이하"
                            : en
                              ? "Only one open position, in this market"
                              : "열린 포지션이 이 마켓 하나뿐"
                        }
                      >
                        <LineIcon name="search" size={12} /> {trade.walletFlag === "new" ? (en ? "new wallet" : "신규 지갑") : en ? "concentrated" : "집중 지갑"}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-1 font-mono text-micro leading-snug" style={{ color: PM_FAINT }}>
            {en
              ? `${data.trades.length} trades · ${money(data.totalUsd, en)} total · Yes ${money(data.yesUsd, en)} / No ${money(data.noUsd, en)}. Amount = shares × price. Pick a wallet to see its positions.`
              : `${data.trades.length}건 · 합계 ${money(data.totalUsd, en)} · Yes ${money(data.yesUsd, en)} / No ${money(data.noUsd, en)}. 금액은 주식 수 × 체결가입니다. 지갑을 누르면 포지션이 열립니다.`}
          </p>
        </>
      )}
      {posts.length > 0 ? (
        <ul className="mt-1.5 flex flex-col gap-1 border-t pt-1.5" style={{ borderColor: PM_RULE }}>
          {posts.map((post) => (
            <li key={`${post.channel}-${post.at}`}>
              <p className="text-caption leading-snug" style={{ color: PM_BODY }}>
                {post.url ? (
                  <a href={post.url} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                    {post.text.replace(/\s+/g, " ").slice(0, 180)}
                  </a>
                ) : (
                  post.text.replace(/\s+/g, " ").slice(0, 180)
                )}
              </p>
              <p className="font-mono text-micro" style={{ color: PM_FAINT }}>
                {localTime(post.at, en)} · {post.channel}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-1 font-mono text-micro" style={{ color: PM_FAINT }}>
        {en ? "Read from Polymarket's public data API. Buy No is not the same order as Sell Yes." : "Polymarket 공개 데이터 API에서 읽었습니다. No 매수와 Yes 매도는 다른 주문이라 그대로 적습니다."}
      </p>
      {openWallet ? (
        <PolymarketWalletInspector
          lang={lang}
          address={openWallet.address}
          alias={openWallet.alias}
          onClose={() => setOpenWallet(null)}
        />
      ) : null}
    </div>
  );
}

/** 보유자 코멘트 앞부분 — 본문에 1~2건만 보이고 전체는 접힌 곳에 남긴다 */
export function PolymarketHoldersTop({
  lang,
  notes,
  holderCount,
}: {
  lang: LabelLanguage;
  notes: Array<{ id: string; body: string; author: string; at: string; url: string; position: { side: string; shares: number } | null }>;
  holderCount: number;
}) {
  const en = lang === "en";
  if (notes.length === 0) return null;
  return (
    <div className="border px-2.5 py-2" style={{ borderColor: PM_RULE }} data-polymarket-holders-top>
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <PaperLabel>{en ? "What position holders say" : "포지션 보유자의 말"}</PaperLabel>
        <span className="font-mono text-micro" style={{ color: PM_FAINT }}>
          {en ? `${holderCount} holders` : `${holderCount}명`}
        </span>
      </div>
      <ul className="mt-1 flex flex-col gap-1.5">
        {notes.map((note) => (
          <li key={note.id}>
            <p className="text-caption leading-snug" style={{ color: PM_BODY }}>
              “{note.body.length > 190 ? `${note.body.slice(0, 189)}…` : note.body}”
            </p>
            <p className="mt-0.5 font-mono text-micro" style={{ color: PM_FAINT }}>
              {note.author}
              {note.position
                ? ` · ${note.position.side === "yes" ? "Yes" : note.position.side === "no" ? "No" : "—"} ${note.position.shares.toLocaleString(en ? "en-US" : "ko-KR", { maximumFractionDigits: 0 })}${en ? " sh" : "주"}`
                : ""}
              {` · ${localTime(note.at, en)}`}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
