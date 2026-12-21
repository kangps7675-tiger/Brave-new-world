"use client";

import { PARTY_ONLY_CODE, PARTY_ONLY_LABEL, partyStatementOf, type PartyStatementDocInput } from "@/lib/officialDocs/partyStatements";

const TONE = {
  parchment: "border-[#b91c1c]/45 bg-[#fee2e2]/80 text-[#7f1d1d]",
  dark: "border-[#dc2626]/60 bg-[#dc2626]/15 text-[#fecaca]",
  muted: "border-[#dc2626]/35 bg-transparent text-[#b91c1c]",
} as const;

/**
 * 「당사자/교전국 성명 · 독립 교차확인 대기」(`partyOnly` / `unverified_claim`) 라벨.
 * 교전국·당사자 군·무장세력(러시아·중국·이란/IRGC·후티·북한·이스라엘/헤즈볼라/하마스·우크라이나·쿠바·베네수엘라)의
 * 발표에만 붙는다. 독립 Tier 1 교차확인·물리 센서 근거 없이 확인(confirmed)으로 읽히지 않게 하는 표식이다.
 */
export function PartyStatementBadge({
  doc,
  en,
  tone = "parchment",
  withSource = false,
}: {
  doc?: PartyStatementDocInput | null;
  en: boolean;
  tone?: keyof typeof TONE;
  /** 어느 쪽(진영) 발표인지 함께 적는다 */
  withSource?: boolean;
}) {
  if (doc !== undefined) {
    const info = doc ? partyStatementOf(doc) : null;
    if (!info) return null;
    return (
      <span
        className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-micro font-semibold leading-snug ${TONE[tone]}`}
        data-party-only="1"
        data-verdict={PARTY_ONLY_CODE}
        data-party-side={info.side}
        title={en ? info.sourceEn : info.sourceKo}
      >
        <span aria-hidden>●</span>
        {en ? PARTY_ONLY_LABEL.en : PARTY_ONLY_LABEL.ko}
        {withSource ? <span className="font-normal">{en ? ` · ${info.sideEn}` : ` · ${info.sideKo}`}</span> : null}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 text-micro font-semibold leading-snug ${TONE[tone]}`}
      data-party-only="1"
      data-verdict={PARTY_ONLY_CODE}
    >
      <span aria-hidden>●</span>
      {en ? PARTY_ONLY_LABEL.en : PARTY_ONLY_LABEL.ko}
    </span>
  );
}
