"use client";

import { useEffect, useMemo, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { PolymarketMarket, PolymarketWhaleTapePayload, PolymarketWhaleTapeRow } from "@/lib/polymarket/types";
import { PolymarketWalletInspector } from "@/components/globe/polymarket/PolymarketWalletInspector";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_PAPER, PM_PAPER_SOFT, PM_RULE, PM_WARN } from "@/components/globe/polymarket/paper";

/**
 * 전체 고래 테이프 — 지정학 마켓 여러 곳의 큰손 체결을 한 줄기로 본다.
 *
 * 마켓 하나를 열지 않아도 «지금 어디에 큰돈이 들어오는지»가 보인다. 줄을 누르면 그 마켓의
 * 보고서 창이 열리고, 지갑을 누르면 그 지갑이 들고 있는 다른 마켓까지 펼쳐진다.
 * 금액 기준은 $5k / $10k / $25k 중에서 고른다. 응답이 없으면 0건이 아니라 «못 받음»으로 적는다.
 *
 * 읽기 전용이다. 주문·서명·지갑 연결은 없다.
 */

const MIN_OPTIONS = [5_000, 10_000, 25_000] as const;

function money(usd: number, en: boolean): string {
  return `$${usd.toLocaleString(en ? "en-US" : "ko-KR", { maximumFractionDigits: 0 })}`;
}

function shortUsd(usd: number): string {
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (usd >= 1000) return `$${(usd / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `$${Math.round(usd)}`;
}

function localTime(iso: string, en: boolean): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return "";
  return new Date(ts).toLocaleString(en ? "en-US" : "ko-KR", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function PolymarketWhaleTape({
  lang,
  markets,
  onOpenMarket,
}: {
  lang: LabelLanguage;
  /** 목록에 있는 마켓 — 조건 id로 이어 보고서 창을 연다 */
  markets: readonly PolymarketMarket[];
  onOpenMarket: (market: PolymarketMarket) => void;
}) {
  const en = lang === "en";
  const [minUsd, setMinUsd] = useState<number>(MIN_OPTIONS[0]);
  const [data, setData] = useState<PolymarketWhaleTapePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [openWallet, setOpenWallet] = useState<{ address: string; alias: string | null } | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    fetch(`/api/polymarket/tape?min=${minUsd}&limit=20`, { cache: "no-store" })
      .then((res) => res.json() as Promise<PolymarketWhaleTapePayload>)
      .then((payload) => {
        if (!alive) return;
        setData(payload && typeof payload === "object" ? payload : null);
      })
      .catch(() => {
        if (alive) setData(null);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [minUsd]);

  const byCondition = useMemo(() => {
    const map = new Map<string, PolymarketMarket>();
    for (const market of markets) {
      if (market.conditionId) map.set(market.conditionId.toLowerCase(), market);
    }
    return map;
  }, [markets]);

  const rows: PolymarketWhaleTapeRow[] = data?.ok ? data.rows : [];

  return (
    <div className="border-b px-2 py-1.5" style={{ borderColor: PM_RULE, background: PM_PAPER_SOFT }} data-pm-whale-tape>
      <div className="flex flex-wrap items-center gap-1">
        <span className="font-mono text-micro uppercase tracking-[0.1em]" style={{ color: PM_FAINT }}>
          {en ? "Global whale tape" : "전체 고래 테이프"}
        </span>
        <span className="mx-1 h-3 w-[1px]" style={{ background: PM_RULE }} aria-hidden />
        {MIN_OPTIONS.map((option) => {
          const on = option === minUsd;
          return (
            <button
              key={option}
              type="button"
              onClick={() => setMinUsd(option)}
              aria-pressed={on}
              className="border px-1.5 py-0.5 font-mono text-micro"
              style={on ? { borderColor: PM_INK, background: PM_INK, color: PM_PAPER } : { borderColor: PM_RULE, color: PM_MUTED }}
            >
              {shortUsd(option)}+
            </button>
          );
        })}
        <span className="ml-auto font-mono text-micro" style={{ color: PM_FAINT }}>
          {loading
            ? en
              ? "reading…"
              : "읽는 중…"
            : data?.ok
              ? en
                ? `${rows.length} trades · ${data.scanned} markets`
                : `${rows.length}건 · 마켓 ${data.scanned}곳`
              : ""}
        </span>
      </div>

      {loading ? (
        <p className="mt-1 text-micro" style={{ color: PM_MUTED }}>
          {en ? "Collecting large trades across geopolitics markets…" : "지정학 마켓의 큰손 체결을 모으는 중…"}
        </p>
      ) : !data || !data.ok ? (
        <p className="mt-1 text-micro" style={{ color: PM_MUTED }}>
          {en
            ? "The whale tape could not be loaded. This is not the same as «no large trades»."
            : "고래 테이프를 받지 못했습니다. 「큰 체결 없음」과는 다릅니다."}
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-1 text-micro" style={{ color: PM_MUTED }}>
          {en
            ? `No trade of ${money(minUsd, en)} or more across ${data.scanned} markets right now.`
            : `지금 ${data.scanned}개 마켓에 ${money(minUsd, en)} 이상 체결이 없습니다.`}
        </p>
      ) : (
        <ul className="mt-1 divide-y" style={{ borderColor: PM_RULE }}>
          {rows.map((row, index) => {
            const market = byCondition.get(row.conditionId.toLowerCase()) ?? null;
            const label = row.outcome.toLowerCase() === "yes" ? "Yes" : row.outcome.toLowerCase() === "no" ? "No" : row.outcome;
            const sideKo = row.side === "buy" ? (en ? "BUY" : "매수") : en ? "SELL" : "매도";
            return (
              <li key={`${row.conditionId}-${row.wallet}-${row.at}-${index}`} className="py-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-mono text-micro" style={{ color: PM_MUTED }}>
                    {localTime(row.at, en)}
                  </span>
                  <span className="font-mono text-micro font-bold" style={{ color: label === "Yes" ? PM_OK : PM_ALERT }}>
                    {label} {sideKo}
                  </span>
                  <span className="font-mono text-micro font-bold" style={{ color: PM_INK }}>
                    {money(row.usd, en)}
                  </span>
                  <span className="font-mono text-micro" style={{ color: PM_FAINT }}>
                    @ ${row.price.toFixed(3)}
                  </span>
                  {row.freshWallet === true ? (
                    <span
                      className="border px-1 font-mono text-micro font-bold"
                      style={{ borderColor: PM_WARN, color: PM_WARN, background: "rgba(169,99,27,0.12)" }}
                      title={
                        row.walletPriorTrades != null
                          ? en
                            ? `Few trades before this one in the last 3 years (${row.walletPriorTrades} prior trade${row.walletPriorTrades === 1 ? "" : "s"})`
                            : `최근 3년 거래가 이 체결 전 ${row.walletPriorTrades}건뿐인 지갑`
                          : en
                            ? "At most 5 prior trades in the last 3 years"
                            : "최근 3년 거래가 5건 이하인 지갑"
                      }
                      data-pm-fresh-whale
                    >
                      {en ? "Fresh Whale" : "신규 큰손"}
                      {row.walletPriorTrades != null ? (en ? ` · ${row.walletPriorTrades} prior` : ` · 이전 ${row.walletPriorTrades}건`) : null}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() =>
                      setOpenWallet((current) =>
                        current?.address.toLowerCase() === row.wallet.toLowerCase()
                          ? null
                          : { address: row.wallet, alias: row.alias },
                      )
                    }
                    aria-expanded={openWallet?.address.toLowerCase() === row.wallet.toLowerCase()}
                    className="ml-auto font-mono text-micro underline decoration-dotted underline-offset-2 hover:decoration-solid"
                    style={{ color: PM_BODY }}
                    title={en ? "Read this wallet's positions" : "이 지갑의 포지션 보기"}
                  >
                    {row.alias ?? `${row.wallet.slice(0, 6)}…${row.wallet.slice(-4)}`}
                  </button>
                </div>
                <div className="mt-0.5 flex items-baseline gap-1">
                  {market ? (
                    <button
                      type="button"
                      onClick={() => onOpenMarket(market)}
                      className="min-w-0 flex-1 truncate text-left text-micro underline-offset-2 hover:underline"
                      style={{ color: PM_INK }}
                      title={row.question}
                    >
                      {row.question}
                    </button>
                  ) : (
                    <a
                      href={row.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-w-0 flex-1 truncate text-micro underline-offset-2 hover:underline"
                      style={{ color: PM_BODY }}
                      title={row.question}
                    >
                      {row.question} ↗
                    </a>
                  )}
                  <span className="shrink-0 font-mono text-micro" style={{ color: PM_FAINT }}>
                    {en ? `${row.shares.toLocaleString("en-US", { maximumFractionDigits: 0 })} sh` : `${row.shares.toLocaleString("ko-KR", { maximumFractionDigits: 0 })}주`}
                  </span>
                </div>
                {openWallet?.address.toLowerCase() === row.wallet.toLowerCase() ? (
                  <PolymarketWalletInspector
                    lang={lang}
                    address={openWallet.address}
                    alias={openWallet.alias}
                    onClose={() => setOpenWallet(null)}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      {data?.ok && data.notes.length > 0 ? (
        <ul className="mt-1 text-micro" style={{ color: PM_FAINT }}>
          {data.notes.map((note) => (
            <li key={note}>· {note}</li>
          ))}
        </ul>
      ) : null}
      <p className="mt-1 font-mono text-micro leading-snug" style={{ color: PM_FAINT }}>
        {en
          ? "Large trades are read from Polymarket's public data API. A row opens that market's report; a wallet opens its positions. «Fresh Whale» marks a wallet with at most 5 prior trades in the last 3 years; unchecked wallets show no badge."
          : "큰손 체결은 Polymarket 공개 데이터 API에서 읽습니다. 줄을 누르면 그 마켓 보고서가, 지갑을 누르면 포지션이 열립니다. 「신규 큰손」은 최근 3년 거래가 이 체결 전 5건 이하인 지갑이고, 확인하지 못한 지갑에는 배지를 붙이지 않습니다."}
      </p>
    </div>
  );
}
