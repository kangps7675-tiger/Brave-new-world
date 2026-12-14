"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { shortAddress } from "@/lib/polymarket/wallet";
import type { PolymarketWalletPayload } from "@/lib/polymarket/types";
import { PM_ALERT, PM_BODY, PM_FAINT, PM_INK, PM_MUTED, PM_OK, PM_PAPER_SOFT, PM_RULE, PM_WARN } from "@/components/globe/polymarket/paper";

/** 종이 위 작은 대문자 라벨 — 보고서 부품과 같은 모양이되, 순환 import를 피해 여기서 한 번만 그린다 */
function PaperLabel({ children }: { children: ReactNode }) {
  return (
    <span className="font-mono text-micro uppercase tracking-[0.12em]" style={{ color: PM_FAINT }}>
      {children}
    </span>
  );
}

/**
 * 고래 지갑 인스펙터 — 큰손 체결 행의 지갑을 누르면 그 자리에서 펼쳐진다.
 *
 * 보여 주는 것은 셋뿐이다.
 *   - 지금 들고 있는 포지션 (마켓·Yes/No·수량·평가액)
 *   - 한 마켓에 얼마나 몰려 있는지 (가장 큰 포지션 비중)
 *   - 최근 활동 (체결·분할·상환 …)
 *
 * 값은 Polymarket 공개 Data API가 준 그대로다. 없는 값은 «—»로 두고 0으로 채우지 않는다.
 * 읽기 전용이다 — 여기서 주문을 넣거나 지갑을 연결할 수 없다.
 */

function money(usd: number | null, en: boolean): string {
  if (usd == null) return "—";
  if (Math.abs(usd) >= 1_000_000) return `$${(usd / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (Math.abs(usd) >= 1000) return `$${(usd / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return `$${usd.toLocaleString(en ? "en-US" : "ko-KR", { maximumFractionDigits: 0 })}`;
}

function sharesLabel(shares: number | null, en: boolean): string {
  if (shares == null) return "—";
  return `${shares.toLocaleString(en ? "en-US" : "ko-KR", { maximumFractionDigits: 2 })}${en ? " sh" : "주"}`;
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

export function PolymarketWalletInspector({
  lang,
  address,
  alias,
  onClose,
}: {
  lang: LabelLanguage;
  /** 0x… 지갑 주소 */
  address: string;
  /** 체결 행에 적혀 있던 별칭 — API가 별칭을 못 주면 이 값을 쓴다 */
  alias?: string | null;
  onClose?: () => void;
}) {
  const en = lang === "en";
  const [data, setData] = useState<PolymarketWalletPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setData(null);
    fetch(`/api/polymarket/wallet?address=${encodeURIComponent(address)}`, { cache: "no-store" })
      .then((res) => res.json() as Promise<PolymarketWalletPayload>)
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
  }, [address]);

  const shownAlias = data?.alias ?? alias ?? null;
  const positions = data?.ok ? data.positions : [];
  const activity = data?.ok ? data.activity : [];
  const topShare = data?.totals.topShare ?? null;

  return (
    <section
      className="mt-1.5 border px-2.5 py-2"
      style={{ borderColor: PM_INK, background: PM_PAPER_SOFT }}
      aria-label={en ? "Whale wallet inspector" : "고래 지갑 인스펙터"}
      data-pm-wallet-inspector={address}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-1">
        <div className="flex flex-wrap items-baseline gap-1.5">
          <PaperLabel>{en ? "Wallet inspector" : "지갑 인스펙터"}</PaperLabel>
          <span className="font-mono text-caption font-bold" style={{ color: PM_INK }}>
            {shownAlias ?? shortAddress(address)}
          </span>
          <span className="font-mono text-micro" style={{ color: PM_FAINT }} title={address}>
            {shortAddress(address)}
          </span>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="border px-1.5 py-0.5 font-mono text-micro"
            style={{ borderColor: PM_RULE, color: PM_MUTED }}
            aria-label={en ? "Close wallet inspector" : "지갑 인스펙터 닫기"}
          >
            ✕
          </button>
        ) : null}
      </div>

      {loading ? (
        <p className="mt-1 text-caption" style={{ color: PM_MUTED }}>
          {en ? "Reading this wallet…" : "지갑을 읽는 중…"}
        </p>
      ) : !data || !data.ok ? (
        <p className="mt-1 text-caption" style={{ color: PM_MUTED }}>
          {data && !data.ok
            ? en
              ? "Polymarket did not return this wallet's positions."
              : "Polymarket에서 이 지갑의 포지션을 받지 못했습니다."
            : en
              ? "This wallet could not be read."
              : "지갑을 읽지 못했습니다."}
        </p>
      ) : (
        <>
          <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono text-micro" style={{ color: PM_MUTED }}>
            <span>
              {en ? "open value " : "평가액 "}
              <span style={{ color: PM_INK }}>{money(data.totals.openValueUsd, en)}</span>
            </span>
            <span>
              {en ? "positions " : "포지션 "}
              <span style={{ color: PM_INK }}>{data.positions.length}</span>
            </span>
            <span>
              {en ? "largest " : "최대 비중 "}
              <span style={{ color: topShare != null && topShare >= 0.6 ? PM_WARN : PM_INK }}>
                {topShare == null ? "—" : `${Math.round(topShare * 100)}%`}
              </span>
            </span>
          </div>

          {topShare != null ? (
            <div className="mt-1" aria-hidden>
              <div className="h-1.5 w-full border" style={{ borderColor: PM_RULE }}>
                <div className="h-full" style={{ width: `${Math.min(100, Math.round(topShare * 100))}%`, background: PM_WARN }} />
              </div>
              <p className="mt-0.5 font-mono text-micro" style={{ color: PM_FAINT }}>
                {en
                  ? "Share of open value held in the single largest position."
                  : "열린 평가액 가운데 가장 큰 포지션 하나가 차지하는 비중입니다."}
              </p>
            </div>
          ) : null}

          <div className="mt-1.5">
            <PaperLabel>{en ? "Open positions" : "보유 포지션"}</PaperLabel>
            {positions.length === 0 ? (
              <p className="mt-0.5 text-caption" style={{ color: PM_MUTED }}>
                {en ? "No open position on record." : "열린 포지션이 기록에 없습니다."}
              </p>
            ) : (
              <ul className="mt-0.5 divide-y" style={{ borderColor: PM_RULE }}>
                {positions.map((position) => (
                  <li key={`${position.conditionId ?? position.market}-${position.outcome}`} className="py-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate text-caption" style={{ color: PM_BODY }} title={position.market}>
                        {position.url ? (
                          <a href={position.url} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
                            {position.market}
                          </a>
                        ) : (
                          position.market
                        )}
                      </span>
                      <span
                        className="shrink-0 font-mono text-micro font-bold"
                        style={{ color: position.outcome.toLowerCase() === "no" ? PM_ALERT : PM_OK }}
                      >
                        {position.outcome}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 font-mono text-micro" style={{ color: PM_FAINT }}>
                      <span>{money(position.valueUsd, en)}</span>
                      <span>{sharesLabel(position.shares, en)}</span>
                      <span>@ {position.price == null ? "—" : `$${position.price.toFixed(3)}`}</span>
                      {position.unrealizedPnl != null ? (
                        <span style={{ color: position.unrealizedPnl >= 0 ? PM_OK : PM_ALERT }}>
                          {position.unrealizedPnl >= 0 ? "+" : ""}
                          {money(position.unrealizedPnl, en)}
                        </span>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-1.5">
            <PaperLabel>{en ? "Recent activity" : "최근 활동"}</PaperLabel>
            {activity.length === 0 ? (
              <p className="mt-0.5 text-caption" style={{ color: PM_MUTED }}>
                {en ? "No recent activity on record." : "최근 활동이 기록에 없습니다."}
              </p>
            ) : (
              <ul className="mt-0.5 divide-y" style={{ borderColor: PM_RULE }}>
                {activity.map((row, index) => (
                  <li
                    key={`${row.at}-${row.conditionId ?? index}-${row.usd ?? index}`}
                    className="flex flex-wrap items-baseline gap-x-2 py-0.5 font-mono text-micro"
                  >
                    <span style={{ color: PM_MUTED }}>{localTime(row.at, en)}</span>
                    <span style={{ color: row.side === "buy" ? PM_OK : row.side === "sell" ? PM_ALERT : PM_MUTED }}>
                      {row.kind === "TRADE"
                        ? `${row.outcome ?? ""} ${row.side === "buy" ? (en ? "BUY" : "매수") : row.side === "sell" ? (en ? "SELL" : "매도") : ""}`.trim()
                        : row.kind}
                    </span>
                    <span style={{ color: PM_INK }}>{money(row.usd, en)}</span>
                    <span className="min-w-0 flex-1 truncate" style={{ color: PM_FAINT }} title={row.market}>
                      {row.market}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {data.notes.length > 0 ? (
            <ul className="mt-1 text-micro" style={{ color: PM_FAINT }}>
              {data.notes.map((note) => (
                <li key={note}>· {note}</li>
              ))}
            </ul>
          ) : null}
        </>
      )}

      <p className="mt-1 font-mono text-micro leading-snug" style={{ color: PM_FAINT }}>
        {en
          ? "Read from Polymarket's public data API. Positions and activity only — nothing here can place an order."
          : "Polymarket 공개 데이터 API에서 읽었습니다. 포지션·활동만 보여 주며 여기서 주문을 넣을 수 없습니다."}{" "}
        <a
          href={`https://polymarket.com/profile/${address}`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline-offset-2 hover:underline"
          style={{ color: PM_BODY }}
        >
          {en ? "Profile ↗" : "프로필 ↗"}
        </a>
      </p>
    </section>
  );
}
