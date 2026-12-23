"use client";

import type { DodContractAward, DodContractsFeedPayload, SamGovFeedState } from "@/lib/dodContracts";
import { DOD_CONTRACTS_GUARD_NOTE } from "@/lib/dodContracts";
import { useDodContracts, type DodContractsLoadStatus } from "@/hooks/useDodContracts";

/**
 * 국방부 탭 맨 위의 「최근 DoD 조달 계약」 — `/api/dod-contracts`가 USAspending.gov 공식 API에서
 * 읽은 최신 대형 계약(또는 war.gov 계약 항목)을 날짜·소단위·수주사·금액·원문 링크로 보여 준다.
 * 원문 링크는 `usaspending.gov/award/...` — 항목마다 `[원문 ↗]`로 연다.
 * 없는 값을 채우지 않으며, 계약 공시를 주가 등락의 원인으로 단정하지 않는다(guardNote).
 * SAM.gov 입찰 공고는 API 키가 없으면 「API 키 미설정으로 비활성」이라고만 적는다.
 */

export const DOD_CONTRACTS_PANEL_LIMIT = 6;

const TERM_LINE = "#334155";
const TERM_AMBER = "#f59e0b";
const TERM_MUTED = "#64748b";
const TERM_TEXT = "#f1f5f9";
const TERM_BODY = "#cbd5e1";
const TERM_WELL = "#0f172a";

/** 「09-23」 — 원문 계약 기준일의 월-일 */
export function dodContractDateLabel(award: DodContractAward): string {
  return (award.awardDate || award.publishedAt || "").slice(5, 10);
}

/**
 * 패널에 세울 항목 — USAspending 조달 계약을 먼저 보이고, 하나도 없으면 war.gov 계약 항목을 보인다.
 * 최신 기준일 순, 같은 날은 금액 큰 순.
 */
export function dodContractsPanelRows(
  items: readonly DodContractAward[],
  limit: number = DOD_CONTRACTS_PANEL_LIMIT,
): { rows: DodContractAward[]; source: "usaspending" | "war.gov" } {
  const usa = items.filter((award) => award.sourceKind === "usaspending");
  const source = usa.length > 0 ? "usaspending" : "war.gov";
  const pool = usa.length > 0 ? usa : [...items];
  const rows = [...pool]
    .sort(
      (a, b) =>
        (b.awardDate || "").localeCompare(a.awardDate || "") ||
        (b.amountUsd ?? -1) - (a.amountUsd ?? -1),
    )
    .slice(0, limit);
  return { rows, source };
}

export function samGovStatusText(samGov: SamGovFeedState, en: boolean): string {
  if (!samGov.available) {
    return en
      ? "SAM.gov solicitations — inactive (API key not set)"
      : "SAM.gov 입찰공고 — API 키 미설정으로 비활성";
  }
  if (!samGov.ok) return en ? "SAM.gov solicitations — unconfirmed" : "SAM.gov 입찰공고 — 미확인";
  return en ? `SAM.gov solicitations ${samGov.count}` : `SAM.gov 입찰공고 ${samGov.count}건`;
}

export function DodContractsPanelView({
  payload,
  status,
  en,
}: {
  payload: DodContractsFeedPayload | null;
  status: DodContractsLoadStatus;
  en: boolean;
}) {
  if (status !== "ok" || !payload) return null;
  const { rows, source } = dodContractsPanelRows(payload.items);
  if (rows.length === 0) return null;
  return (
    <section
      data-dod-contracts-panel
      data-dod-contracts-source={source}
      className="border-b px-3 py-2"
      style={{ borderColor: TERM_LINE }}
    >
      <p
        className="flex items-baseline gap-1.5 font-mono text-micro font-semibold leading-snug"
        style={{ color: TERM_AMBER }}
      >
        <span className="min-w-0 flex-1">
          {en ? "U.S. DoD contracts · USAspending.gov" : "미 국방부 조달 계약 · USAspending.gov"}
        </span>
        <span className="shrink-0 tabular-nums" style={{ color: TERM_MUTED }}>
          {rows.length}
        </span>
      </p>
      <ul className="mt-1 space-y-1">
        {rows.map((award) => (
          <li
            key={award.id}
            data-dod-contract-item={award.sourceKind ?? "war.gov"}
            data-dod-contract-url={award.articleUrl}
            className="rounded-[2px] border px-2 py-1"
            style={{ borderColor: TERM_LINE, background: TERM_WELL }}
          >
            <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 font-mono text-micro leading-snug">
              <span className="shrink-0 tabular-nums" style={{ color: TERM_MUTED }}>
                {dodContractDateLabel(award)}
              </span>
              <span className="min-w-0 flex-1" style={{ color: TERM_TEXT }}>
                {[award.component, award.contractor].filter(Boolean).join(" · ")}
              </span>
              {award.amountText ? (
                <span className="shrink-0 tabular-nums font-semibold" style={{ color: TERM_TEXT }}>
                  {award.amountText}
                </span>
              ) : null}
              <a
                href={award.articleUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-dod-contract-original
                className="shrink-0 underline-offset-2 hover:underline"
                style={{ color: TERM_AMBER }}
              >
                {en ? "Original ↗" : "원문 ↗"}
              </a>
            </div>
            {award.text ? (
              <p className="mt-0.5 line-clamp-2 text-micro leading-snug" style={{ color: TERM_BODY }}>
                {award.text}
              </p>
            ) : null}
            {(award.tickers?.length ?? 0) > 0 ? (
              <p className="mt-0.5 font-mono text-micro leading-none" style={{ color: TERM_MUTED }}>
                {(award.tickers ?? []).join(" · ")}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <p
        data-dod-contracts-guard
        className="mt-1 font-mono text-micro leading-snug"
        style={{ color: TERM_MUTED }}
      >
        {en ? DOD_CONTRACTS_GUARD_NOTE.en : DOD_CONTRACTS_GUARD_NOTE.ko}
      </p>
      <p
        data-samgov-status
        data-samgov-available={payload.samGov.available ? "1" : "0"}
        className="mt-0.5 font-mono text-micro leading-snug"
        style={{ color: TERM_MUTED }}
      >
        {samGovStatusText(payload.samGov, en)}
      </p>
    </section>
  );
}

export function DodContractsPanel({ en, enabled = true }: { en: boolean; enabled?: boolean }) {
  const { payload, status } = useDodContracts(enabled);
  return <DodContractsPanelView payload={payload} status={status} en={en} />;
}

export default DodContractsPanel;
