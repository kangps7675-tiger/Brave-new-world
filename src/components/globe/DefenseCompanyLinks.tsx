"use client";

import { useState } from "react";
import { SecFinancialsDialog } from "@/components/globe/markets/SecFinancialsPanel";
import {
  defenseCompanyBasisLabel,
  defenseCompanyBasisShort,
  defenseCompanyLinksHeading,
  type DefenseCompanyLink,
} from "@/lib/defenseCompanyLinks";

/**
 * 공식 문서 옆에 붙는 「연관 상장 방산사」 칩.
 * 공식 원문(국방부 계약·DSCA 통보·`/api/official-docs` 문서)에 적힌 티커·회사명·체계명과
 * 겹치는 상장사만 보여 주고, 누르면 그 종목의 SEC 재무·공시 창을 연다.
 * 무기 체계명 키워드로 이은 항목은 「체계명 연관 · 수주 확인 아님」이라고 함께 밝힌다.
 */
export function DefenseCompanyLinks({
  links,
  en,
  tone = "paper",
  showHeading = false,
}: {
  links: readonly DefenseCompanyLink[];
  en: boolean;
  tone?: "paper" | "dark";
  showHeading?: boolean;
}) {
  const [openTicker, setOpenTicker] = useState<string | null>(null);
  if (links.length === 0) return null;

  const paper = tone === "paper";
  const chipClass = paper
    ? "inline-flex items-center gap-1 rounded-sm border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
    : "inline-flex items-center gap-1 rounded-[2px] border px-1 py-0.5 font-mono text-micro font-semibold leading-none";
  const chipStyle = paper
    ? { borderColor: "rgba(107,74,34,0.45)", color: "#3d2a12", background: "rgba(239,224,188,0.6)" }
    : { borderColor: "rgba(245,158,11,0.45)", color: "#f59e0b", background: "#0f172a" };
  const hasSystemLink = links.some((link) => link.basis === "weapon-system");

  return (
    <div
      data-defense-company-links
      data-defense-company-links-count={links.length}
      className={paper ? "mt-1 flex flex-wrap items-center gap-1" : "mt-1 flex flex-wrap items-center gap-1"}
    >
      {showHeading ? (
        <span
          className="font-mono text-micro uppercase tracking-[0.08em]"
          style={{ color: paper ? "#665E50" : "#64748b" }}
        >
          {defenseCompanyLinksHeading(en)}
        </span>
      ) : null}
      {links.map((link) => (
        <button
          key={link.ticker}
          type="button"
          onClick={() => setOpenTicker(link.ticker)}
          data-defense-company-link={link.ticker}
          data-defense-link-basis={link.basis}
          title={`${defenseCompanyBasisLabel(link.basis, en)}${link.matchedTerms.length ? ` · ${link.matchedTerms.join(", ")}` : ""}`}
          className={`${chipClass} hover:opacity-90 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus`}
          style={chipStyle}
        >
          <span>{link.ticker}</span>
          <span className="font-normal" style={{ color: paper ? "#5B4F3D" : "#94a3b8" }}>
            {en ? link.nameEn : link.nameKo}
          </span>
        </button>
      ))}
      {hasSystemLink ? (
        <span
          data-defense-company-system-note
          className="font-mono text-micro leading-none"
          style={{ color: paper ? "#665E50" : "#64748b" }}
        >
          {defenseCompanyBasisShort("weapon-system", en)}
        </span>
      ) : null}
      {openTicker ? (
        <SecFinancialsDialog
          ticker={openTicker}
          lang={en ? "en" : "ko"}
          onClose={() => setOpenTicker(null)}
        />
      ) : null}
    </div>
  );
}
