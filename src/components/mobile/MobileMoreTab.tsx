"use client";

import Link from "next/link";
import { useState } from "react";
import { localizedDoc } from "@/lib/officialDocs/translate";
import { KIND_KO } from "@/lib/officialDocs/classify";
import type { DocKind } from "@/data/officialDocs";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import {
  MOBILE_LEADERSHIP_LINK,
  MOBILE_MORE_LINKS,
  mobileMoreLinkLabel,
  mobileMoreLinkNote,
} from "@/lib/mobileApp/tabs";
import { MobileEmailSignup } from "@/components/mobile/MobileEmailSignup";
import { MobileGlossaryBar } from "@/components/mobile/MobileGlossaryBar";
import { MobileGlossarySheet } from "@/components/mobile/MobileGlossarySheet";

const INK = "#141310";
const BODY = "#3A3327";
const MUTED = "#5B4F3D";
const RULE = "#DDD4C3";

/** 문서 종류 이름 — 영어 화면에서만 쓴다 */
const KIND_EN: Record<string, string> = {
  "joint-statement": "Joint statement",
  treaty: "Treaty",
  factsheet: "Fact sheet",
  readout: "Readout",
  statement: "Statement",
};

function day(publishedAt: string | null): string {
  if (!publishedAt) return "";
  const d = new Date(publishedAt);
  if (!Number.isFinite(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export type MobileMoreSub = "markets" | "war" | `doc:${string}`;

export type MobileMoreTabProps = {
  en: boolean;
  /** 새로 올라온 공식 문서·성명 */
  docs: readonly PolledDoc[];
  onOpenSub: (sub: MobileMoreSub) => void;
  /** 언어 전환 — 지금 언어의 반대로 */
  onLanguageToggle: () => void;
  /** 전선 상황판(헌법·가닥·시나리오)을 열 수 있는지 */
  hasWarFlows: boolean;
  /** 중·러·이·북 감시 창을 여는 문(폰에서도 같은 전체 창을 띄운다) */
  onOpenCrinkWatch?: () => void;
};

function RowButton({
  title,
  note,
  onClick,
  href,
  right,
}: {
  title: string;
  note?: string;
  onClick?: () => void;
  href?: string;
  right?: string;
}) {
  const inner = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block text-caption font-semibold" style={{ color: INK }}>
          {title}
        </span>
        {note ? (
          <span className="mt-0.5 block text-micro leading-snug" style={{ color: MUTED }}>
            {note}
          </span>
        ) : null}
      </span>
      {right ? (
        <span className="shrink-0 text-micro tabular-nums" style={{ color: MUTED }}>
          {right}
        </span>
      ) : null}
      <span aria-hidden className="shrink-0 text-caption" style={{ color: MUTED }}>
        →
      </span>
    </>
  );
  const cls = "flex w-full items-center gap-2 px-3 py-2.5 text-left";
  if (href) {
    return (
      <Link href={href} className={cls} style={{ color: INK }}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

/**
 * 더보기 칸 — 폰에서도 데스크톱의 나머지 화면으로 갈 수 있는 입구.
 * 새 공식 문서·성명을 먼저 놓고, 증시·물류와 전선 상황판은 앱 안에서 열며,
 * 나머지 네 화면(해협·타격·미사일·기사 확인)은 그 페이지로 보낸다.
 * 랜딩(`/landing`)으로 나가는「나가기」는 2026-12-10에 걷어냈다 — 폰의 첫 화면이 곧 앱이라
 * 나갈 곳이 없고, 나가기를 누르면 돌아올 길도 마땅찮았다.
 */
export function MobileMoreTab({
  en,
  docs,
  onOpenSub,
  onLanguageToggle,
  hasWarFlows,
  onOpenCrinkWatch,
}: MobileMoreTabProps) {
  const [docQuery, setDocQuery] = useState("");
  const [glossaryOpen, setGlossaryOpen] = useState(false);

  const shown = docs.filter((d) => {
    const q = docQuery.trim();
    if (!q) return true;
    return d.title.toLowerCase().includes(q.toLowerCase());
  });

  return (
    <div className="h-full overflow-y-auto pb-5" data-mobile-more-tab>
      <MobileEmailSignup en={en} />

      <section className="border-b" style={{ borderColor: RULE }} data-mobile-glossary-section>
        <MobileGlossaryBar en={en} onOpenAll={() => setGlossaryOpen(true)} />
      </section>

      <MobileGlossarySheet open={glossaryOpen} onClose={() => setGlossaryOpen(false)} en={en} />

      <section className="border-b" style={{ borderColor: RULE }}>
        <div className="flex items-baseline gap-2 px-3 pb-1 pt-2.5">
          <h2 className="text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
            {en ? "New official documents" : "새 공식 문서·성명"}
          </h2>
          <span className="text-micro tabular-nums" style={{ color: MUTED }}>
            {docs.length}
          </span>
        </div>

        {docs.length > 6 ? (
          <div className="px-3 pb-1.5">
            <input
              value={docQuery}
              onChange={(e) => setDocQuery(e.target.value)}
              placeholder={en ? "Search documents" : "문서 찾기"}
              aria-label={en ? "Search documents" : "문서 찾기"}
              className="w-full rounded-sm border px-2 py-1 text-meta"
              style={{ borderColor: RULE, background: "#FBF6EA", color: INK }}
            />
          </div>
        ) : null}

        {shown.length === 0 ? (
          <p className="px-3 pb-3 text-micro leading-relaxed" style={{ color: MUTED }}>
            {en
              ? "No official statement or document arrived in the last two days."
              : "최근 이틀 안에 새로 올라온 공식 문서나 성명이 없습니다."}
          </p>
        ) : (
          <ul>
            {shown.map((d) => {
              const t = localizedDoc(d, en);
              const issuer = en ? issuerNameEn(d.issuerId) : issuerNameKo(d.issuerId);
              const kind = en ? (KIND_EN[d.kind] ?? d.kind) : (KIND_KO[d.kind as DocKind] ?? d.kind);
              return (
                <li key={d.id} className="border-t" style={{ borderColor: RULE }}>
                  <button
                    type="button"
                    onClick={() => onOpenSub(`doc:${d.id}`)}
                    className="block w-full px-3 py-2.5 text-left"
                    data-mobile-more-doc={d.id}
                  >
                    <span className="block text-caption font-semibold leading-snug" style={{ color: INK }}>
                      <span className="line-clamp-2">{t.title}</span>
                    </span>
                    <span className="mt-0.5 block font-parchment text-micro leading-relaxed" style={{ color: BODY }}>
                      <span className="line-clamp-2">{t.summary || (en ? "Summary not ready" : "요약 준비 중")}</span>
                    </span>
                    <span className="mt-1 flex items-center gap-1.5 text-micro" style={{ color: MUTED }}>
                      <span className="min-w-0 truncate">{issuer}</span>
                      <span aria-hidden>·</span>
                      <span className="shrink-0">{kind}</span>
                      <span aria-hidden>·</span>
                      <span className="shrink-0 tabular-nums">{day(d.publishedAt)}</span>
                      <span className="ml-auto shrink-0 font-semibold" style={{ color: INK }}>
                        {en ? "Read →" : "원문 보기 →"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mt-2">
        <h2 className="px-3 pb-1 text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
          {en ? "Inside the app" : "앱 안에서"}
        </h2>
        <ul className="divide-y border-y" style={{ borderColor: RULE }}>
          {onOpenCrinkWatch ? (
            <li data-mobile-crink-watch>
              <RowButton
                title={en ? "Situation Room" : "상황실"}
                note={en ? "China, Russia, Iran, North Korea (CRINK) · diplomacy · nuclear · sabotage" : "중국·러시아·이란·북한(CRINK) · 외교 협상 · 핵 · 사보타주"}
                onClick={onOpenCrinkWatch}
              />
            </li>
          ) : null}
          <li>
            <RowButton
              title={en ? "Markets and logistics" : "증시·물류"}
              note={en ? "Prediction markets, M2, liquidity, Treasury auctions, macro desk" : "예측시장·M2 유동성·국채 입찰·매크로 데스크"}
              onClick={() => onOpenSub("markets")}
            />
          </li>
          {hasWarFlows ? (
            <li>
              <RowButton
                title={en ? "Front board" : "전선 상황판"}
                note={en ? "Constitutions, threads and scenarios" : "헌법·가닥·시나리오"}
                onClick={() => onOpenSub("war")}
              />
            </li>
          ) : null}
        </ul>
      </section>

      <section className="mt-2">
        <h2 className="px-3 pb-1 text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
          {en ? "Other screens" : "다른 화면"}
        </h2>
        <ul className="divide-y border-y" style={{ borderColor: RULE }}>
          <li data-mobile-leadership>
            <RowButton
              title={mobileMoreLinkLabel(MOBILE_LEADERSHIP_LINK, en)}
              note={mobileMoreLinkNote(MOBILE_LEADERSHIP_LINK, en)}
              href={MOBILE_LEADERSHIP_LINK.href}
            />
          </li>
          {MOBILE_MORE_LINKS.map((link) => (
            <li key={link.id}>
              <RowButton
                title={mobileMoreLinkLabel(link, en)}
                note={mobileMoreLinkNote(link, en)}
                href={link.href}
              />
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-2">
        <h2 className="px-3 pb-1 text-micro font-bold uppercase tracking-wider" style={{ color: MUTED }}>
          {en ? "Settings" : "설정"}
        </h2>
        <ul className="divide-y border-y" style={{ borderColor: RULE }}>
          <li>
            <RowButton
              title={en ? "Language" : "화면 언어"}
              note={en ? "Read the screens in Korean" : "영어로 보기"}
              onClick={onLanguageToggle}
              right={en ? "한국어" : "English"}
            />
          </li>
        </ul>
      </section>

      <p className="px-3 pt-3 text-micro leading-relaxed" style={{ color: MUTED }}>
        {en
          ? "Case badges count independent outlets. They do not rule on whether the event is true."
          : "사건 배지는 그 사건을 보도한 독립 매체의 수입니다. 사실인지 아닌지를 가린 판정은 아닙니다."}
      </p>
    </div>
  );
}

export default MobileMoreTab;
