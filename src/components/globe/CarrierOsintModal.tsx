"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { UsCarrier } from "@/data/usCarriers";
import { usePolledOfficialDocs } from "@/hooks/usePolledOfficialDocs";
import { useCarrierMarkets, useCarrierNews } from "@/hooks/useCarrierRelated";
import {
  buildCarrierRangeOverlay,
  carrierAirWingBaseline,
  carrierAsOf,
  carrierClassLabel,
  carrierClassOsint,
  carrierDisplayName,
  carrierEscort,
  carrierEvidenceUrl,
  carrierHistory,
  carrierKindBadgeLabel,
  carrierLocationBadge,
  carrierLocationLabel,
  carrierOperatorLabel,
  carrierSpecRows,
  carrierStatusLabel,
  carrierTimeline,
  filterByCarrierTokens,
  pickCarrierMarkets,
  safeCarrierSourceUrl,
  type CarrierLang,
} from "@/lib/carrierOsint";
import { toggleCarrierRangeOverlay, useCarrierRangeOverlay } from "@/lib/carrierRangeStore";
import { carrierEvidenceDisplay } from "@/lib/maritime/navalEvidenceValidator";
import {
  closeCarrierDossier,
  getCarrierDossierState,
  subscribeCarrierDossier,
} from "@/lib/carrierDossierStore";

/* 양피지 사건 파일(ParchmentDossier)·심층 보고서와 같은 색 토큰 */
const PAPER = "#F5EFE4";
const PAPER_HEAD = "#F1E8D5";
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const WELL = "#E4DACA";
const QUOTE_BORDER = "#C8B995";
const ALERT_INK = "#8E2A20";

function hostOf(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function shortDate(value: string | null | undefined): string {
  if (!value) return "";
  const t = Date.parse(value);
  if (!Number.isFinite(t)) return value.slice(0, 24);
  return new Date(t).toISOString().slice(0, 10);
}

function SourceLink({
  url,
  label,
  en,
}: {
  url: string | null | undefined;
  label?: string;
  en: boolean;
}) {
  const href = safeCarrierSourceUrl(url);
  if (!href) {
    return <span className="text-micro" style={{ color: FAINT }}>{en ? "No public source link" : "공개 출처 링크 없음"}</span>;
  }
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="break-all text-micro font-semibold underline decoration-1 underline-offset-2"
      style={{ color: INK }}
      data-carrier-dossier-source-link
    >
      {label ?? (en ? "Open source ↗" : "출처 원문 열기 ↗")}
      <span className="ml-1 font-normal" style={{ color: FAINT }}>
        {hostOf(href)}
      </span>
    </a>
  );
}

function SectionHead({ no, title, note }: { no: string; title: string; note?: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 border-b pb-1" style={{ borderColor: RULE }}>
      <span className="font-mono text-micro font-bold tabular-nums" style={{ color: FAINT }}>
        {no}
      </span>
      <h3 className="font-mono text-micro font-semibold uppercase tracking-[0.12em]" style={{ color: INK }}>
        {title}
      </h3>
      {note ? (
        <span className="ml-auto font-mono text-micro leading-snug" style={{ color: FAINT }}>
          {note}
        </span>
      ) : null}
    </div>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="border-b py-2 text-meta" style={{ borderColor: RULE_ROW, color: MUTED }}>
      {children}
    </p>
  );
}

/**
 * 함선 심층 OSINT 카니우 보고서 — 양피지 한 장.
 *
 * LLM 생성 0원: 시드·API 데이터와 공개 출처 표(`data/carrierOsint.ts`)만 옮겨 적는다.
 * 확인되지 않은 항목은 "미확인"·"공개 출처 없음"으로 비워 두고, 없는 것을 있는 듯 쓰지 않는다.
 * 데스크톱에서는 오른쪽 시트로 떠서 왼쪽 지도(작전반경 오버레이)가 그대로 보인다.
 */
export function CarrierOsintSheet({
  lang,
  carrier,
  onClose,
}: {
  lang: CarrierLang;
  carrier: UsCarrier;
  onClose: () => void;
}) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });
  const docs = usePolledOfficialDocs();
  const marketsState = useCarrierMarkets(true);
  const newsState = useCarrierNews(lang === "en" ? "en" : "ko", true);
  const activeOverlay = useCarrierRangeOverlay();

  const name = carrierDisplayName(carrier, lang);
  const operator = carrierOperatorLabel(carrier, lang);
  const classLabel = carrierClassLabel(carrier, lang);
  const statusLabel = carrierStatusLabel(carrier, lang);
  const locationLabel = carrierLocationLabel(carrier, lang);
  const locationBadge = carrierLocationBadge(carrier, lang);
  const asOf = carrierAsOf(carrier);
  const evidenceUrl = carrierEvidenceUrl(carrier);
  const evidence = carrierEvidenceDisplay(carrier, lang === "en" ? "en" : "ko");
  const specRows = useMemo(() => carrierSpecRows(carrier, lang), [carrier, lang]);
  const timeline = useMemo(() => carrierTimeline(carrier), [carrier]);
  const history = useMemo(() => carrierHistory(carrier), [carrier]);
  const airWing = useMemo(() => carrierAirWingBaseline(carrier, lang), [carrier, lang]);
  const escort = useMemo(() => carrierEscort(carrier, lang), [carrier, lang]);
  const rangeOverlay = useMemo(() => buildCarrierRangeOverlay(carrier), [carrier]);
  const rangeOn = Boolean(rangeOverlay && activeOverlay?.carrierId === rangeOverlay.carrierId);

  const marketMatches = useMemo(
    () => pickCarrierMarkets(carrier, marketsState.items, 3),
    [carrier, marketsState.items],
  );
  const docMatches = useMemo(
    () =>
      filterByCarrierTokens(
        docs,
        (d) =>
          `${d.title} ${d.titleKo ?? ""} ${d.titleEn ?? ""} ${d.summary ?? ""} ${d.summaryKo ?? ""} ${d.summaryEn ?? ""} ${d.tags ?? ""} ${d.agency ?? ""}`,
        carrier,
        5,
      ),
    [carrier, docs],
  );
  const newsMatches = useMemo(
    () =>
      filterByCarrierTokens(
        newsState.items,
        (n) => `${n.title} ${n.titleKo ?? ""} ${n.summary ?? ""} ${n.bodyKo ?? ""} ${n.source ?? ""}`,
        carrier,
        5,
      ),
    [carrier, newsState.items],
  );
  const relatedLoading = marketsState.loading || newsState.loading;
  const relatedEmpty =
    !relatedLoading && marketMatches.length === 0 && docMatches.length === 0 && newsMatches.length === 0;

  return (
    <div
      className={`fixed inset-0 flex justify-end bg-black/60 sm:bg-black/25 ${zc("gate")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-carrier-osint-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={en ? `Ship OSINT dossier: ${name}` : `함선 심층 OSINT 보고서: ${name}`}
        tabIndex={-1}
        data-carrier-osint-modal={carrier.id}
        className="flex h-full w-full max-w-[min(100vw,48rem)] flex-col overflow-hidden border-l shadow-2xl outline-none"
        style={{
          background: PAPER,
          backgroundColor: PAPER,
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(20,19,16,0.022) 0px, rgba(20,19,16,0.022) 1px, transparent 1px, transparent 4px)",
          color: INK,
          borderColor: QUOTE_BORDER,
        }}
      >
        {/* 머리말 */}
        <header className="shrink-0 border-b px-4 py-3 sm:px-6" style={{ borderColor: RULE, background: PAPER_HEAD }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-micro font-bold uppercase tracking-[0.16em]" style={{ color: MUTED }}>
                SHIP OSINT DOSSIER // {en ? "PUBLIC SOURCES ONLY · NO LLM" : "카니우 보고서 · 공개 출처만 · LLM 0원"}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span
                  className="inline-block border px-1.5 py-0.5 font-mono text-micro font-bold leading-tight"
                  style={{ borderColor: INK, color: INK }}
                >
                  {operator}
                </span>
                <span
                  className="inline-block border px-1.5 py-0.5 font-mono text-micro font-bold leading-tight"
                  style={{ borderColor: RULE, color: MUTED }}
                >
                  {carrier.hull} · {carrierKindBadgeLabel(carrier, lang)}
                </span>
                <span
                  data-carrier-dossier-evidence-tier
                  className="inline-block border px-1.5 py-0.5 font-mono text-micro font-bold leading-tight"
                  style={{ borderColor: INK, color: INK }}
                >
                  {evidence.tierLabel}
                </span>
              </div>
              <h2
                className="mt-1.5 font-parchment text-xl font-semibold leading-snug sm:text-2xl"
                style={{ color: INK }}
                data-carrier-dossier-title
              >
                {name}
              </h2>
              <p className="mt-1 text-micro leading-snug" style={{ color: MUTED }}>
                {classLabel}
              </p>
              {carrierClassOsint(carrier)?.classNote ? (
                <p
                  className="mt-0.5 text-micro leading-snug"
                  style={{ color: FAINT }}
                  data-carrier-class-note
                >
                  {carrierClassOsint(carrier)!.classNote![lang]}
                </p>
              ) : null}
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-micro" style={{ color: FAINT }}>
                <span>{en ? "As of" : "기준 시각"}: <span style={{ color: INK }}>{asOf ?? (en ? "Unconfirmed" : "미확인")}</span></span>
                <span aria-hidden>·</span>
                <span data-carrier-dossier-location-badge>{locationBadge}</span>
                {evidence.staleLabel ? (
                  <>
                    <span aria-hidden>·</span>
                    <span data-carrier-dossier-evidence-stale className="font-bold" style={{ color: ALERT_INK }}>
                      {evidence.staleLabel}
                    </span>
                  </>
                ) : null}
                {evidence.missingLabel ? (
                  <>
                    <span aria-hidden>·</span>
                    <span data-carrier-dossier-evidence-missing>{evidence.missingLabel}</span>
                  </>
                ) : null}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {evidenceUrl ? (
                <a
                  href={evidenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 border px-2 py-1 font-mono text-micro font-bold uppercase leading-tight tracking-[0.06em]"
                  style={{ borderColor: INK, color: INK, background: PAPER }}
                  data-carrier-dossier-header-source
                >
                  {en ? "OPEN SOURCE ↗" : "출처 원문 ↗"}
                </a>
              ) : null}
              <button
                type="button"
                onClick={onClose}
                aria-label={en ? "Close ship OSINT dossier" : "함선 심층 OSINT 보고서 닫기"}
                className="flex h-7 w-7 items-center justify-center border font-mono text-caption leading-none"
                style={{ borderColor: INK, color: INK }}
                data-carrier-dossier-close
              >
                ×
              </button>
            </div>
          </div>

          {/* 작전반경 / 사거리 오버레이 토글 */}
          <div className="mt-2.5 border-t pt-2.5" style={{ borderColor: RULE }}>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-carrier-range-toggle
                aria-pressed={rangeOn}
                disabled={!rangeOverlay}
                onClick={() => {
                  if (rangeOverlay) toggleCarrierRangeOverlay(rangeOverlay);
                }}
                className="inline-flex items-center gap-1.5 border-2 px-2.5 py-1 font-mono text-micro font-bold uppercase leading-tight tracking-[0.06em] disabled:cursor-not-allowed disabled:opacity-40"
                style={{
                  borderColor: INK,
                  color: rangeOn ? PAPER : INK,
                  background: rangeOn ? INK : PAPER,
                }}
              >
                <span aria-hidden>{rangeOn ? "◉" : "○"}</span>
                {rangeOverlay
                  ? rangeOn
                    ? en
                      ? "Hide operating radius / range"
                      : "작전반경 / 사거리 보기 끄기"
                    : en
                      ? "Show operating radius / range"
                      : "작전반경 / 사거리 보기"
                  : en
                    ? "Operating radius — no public specification"
                    : "작전반경 / 사거리 — 공개 제원 없음"}
              </button>
              {rangeOverlay ? (
                <span className="font-mono text-micro font-semibold tabular-nums" style={{ color: INK }}>
                  {rangeOverlay.display}
                </span>
              ) : null}
            </div>
            {rangeOverlay ? (
              <p className="mt-1 text-micro leading-snug" style={{ color: MUTED }} data-carrier-range-disclaimer>
                <span className="font-semibold" style={{ color: ALERT_INK }}>
                  {en
                    ? "Estimate from public specifications — not a real-time threat assessment"
                    : "공개 제원 기반 추정 반경 · 실시간 위협 여부 아님"}
                </span>
                {" · "}
                {en ? rangeOverlay.basisEn : rangeOverlay.basisKo}
              </p>
            ) : (
              <p className="mt-1 text-micro leading-snug" style={{ color: FAINT }}>
                {en
                  ? "No published radius/range for this ship — the overlay is left off."
                  : "이 함선의 공개 제원(반경·사거리)이 확인되지 않아 오버레이를 켜지 않습니다."}
              </p>
            )}
          </div>
        </header>

        {/* 본문 */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6" data-carrier-dossier-scroll>
          {/* 01 제원 · 상태 */}
          <section data-carrier-dossier-section="spec">
            <SectionHead no="01" title={en ? "Specifications · status · last check" : "제원 · 상태 · 최근 확인 기준"} />
            <div className="mt-2 border px-3 py-2.5" style={{ borderColor: QUOTE_BORDER, background: WELL }}>
              <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: MUTED }}>
                {en ? "Status" : "상태"}
              </p>
              <p className="mt-1 text-meta font-semibold leading-snug" style={{ color: INK }}>
                {statusLabel}
              </p>
              <p className="mt-1 text-meta leading-snug" style={{ color: BODY }}>
                {locationLabel}
              </p>
              <p className="mt-1 font-mono text-micro leading-snug" style={{ color: FAINT }}>
                {locationBadge}
              </p>
              {carrier.notes?.trim() ? (
                <p className="mt-1.5 text-micro leading-relaxed" style={{ color: BODY }}>
                  {carrier.notes}
                </p>
              ) : null}
              <p className="mt-1.5 text-micro">
                <SourceLink url={evidenceUrl} label={en ? "Primary source ↗" : "출처 원문 ↗"} en={en} />
              </p>
            </div>

            <dl className="mt-2 grid grid-cols-1 gap-x-6 border-t sm:grid-cols-2">
              {specRows.map((row) => (
                <div key={row.key} className="flex gap-2 border-b py-1.5" style={{ borderColor: RULE_ROW }}>
                  <dt className="w-24 shrink-0 font-mono text-micro leading-snug" style={{ color: FAINT }}>
                    {row.label}
                  </dt>
                  <dd
                    className="min-w-0 flex-1 text-meta leading-snug"
                    style={{ color: row.value === (en ? "Unconfirmed" : "미확인") ? FAINT : INK }}
                    data-carrier-spec-row={row.key}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-1.5 text-micro">
              {en ? "Specifications — " : "제원 출처 — "}
              {carrierClassSourceLink(carrier, en) ?? <span style={{ color: FAINT }}>{en ? "No public source link" : "공개 출처 링크 없음"}</span>}
            </p>
          </section>

          {/* 02 동행 호위전단 · 탑재 함재기 편제 */}
          <section className="mt-5" data-carrier-dossier-section="formation">
            <SectionHead
              no="02"
              title={en ? "Escort group · embarked air wing" : "동행 호위전단 · 탑재 함재기 편제"}
              note={en ? "Published baseline · live escort unconfirmed" : "공식 기준 편제 · 실시간 동행 미확인"}
            />
            <p
              className="mt-1.5 inline-block border px-1.5 py-0.5 font-mono text-micro font-bold leading-tight"
              style={{ borderColor: ALERT_INK, color: ALERT_INK, background: "#F3E3DF" }}
              data-carrier-formation-badge
            >
              {en ? "Published baseline · live escort unconfirmed" : "공식 기준 편제 · 실시간 동행 미확인"}
            </p>

            <div className="mt-2">
              <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: MUTED }}>
                {en ? "Embarked air wing" : "탑재 함재기 편제"}
              </p>
              {airWing ? (
                <>
                  <p className="mt-1 text-meta leading-relaxed" style={{ color: INK }}>
                    <span className="font-semibold">{en ? "Seed: " : "시드: "}</span>
                    {airWing.seed}
                  </p>
                  <p className="mt-0.5 text-meta leading-relaxed" style={{ color: BODY }}>
                    {airWing.baseline}
                  </p>
                  <p className="mt-0.5 text-micro">
                    <SourceLink url={airWing.url} label={airWing.source} en={en} />
                  </p>
                </>
              ) : (
                <EmptyLine>{en ? "Unconfirmed — no published air wing table matched." : "미확인 — 공개 기준 편제가 확인되지 않았습니다."}</EmptyLine>
              )}
            </div>

            <div className="mt-2.5">
              <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: MUTED }}>
                {en ? "Escort group (baseline)" : "동행 호위전단 (기준 편제)"}
              </p>
              {escort ? (
                <>
                  <p className="mt-1 text-meta leading-relaxed" style={{ color: INK }}>
                    {escort.text}
                  </p>
                  <p className="mt-0.5 text-micro">
                    <SourceLink url={escort.url} label={escort.source ?? undefined} en={en} />
                  </p>
                </>
              ) : (
                <EmptyLine>
                  {en
                    ? "No official published escort formation — live escort unconfirmed."
                    : "공개 공식 호위 편제 없음 — 실시간 동행 미확인."}
                </EmptyLine>
              )}
            </div>
          </section>

          {/* 03 배치 · 수리 주기 타임라인 */}
          <section className="mt-5" data-carrier-dossier-section="timeline">
            <SectionHead
              no="03"
              title={en ? "Deployment · refit timeline" : "배치 · 수리 주기 타임라인"}
              note={en ? "Public reporting · asOf" : "공개 보도 · asOf 기준"}
            />
            {timeline.length === 0 ? (
              <EmptyLine>{en ? "No confirmed timeline recorded" : "확인된 타임라인 미기재"}</EmptyLine>
            ) : (
              <ul className="mt-1">
                {timeline.map((entry, i) => (
                  <li key={`${entry.date ?? "nd"}-${i}`} className="flex gap-2 border-b py-2" style={{ borderColor: RULE_ROW }}>
                    <span className="w-[8.5rem] shrink-0 font-mono text-micro tabular-nums leading-relaxed" style={{ color: FAINT }}>
                      {entry.date ?? (en ? "undated" : "날짜 미상")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-meta leading-relaxed" style={{ color: INK }}>
                        {entry.text[lang]}
                      </p>
                      {entry.sourceUrl ? (
                        <p className="mt-0.5">
                          <SourceLink url={entry.sourceUrl} label={en ? "Source ↗" : "출처 ↗"} en={en} />
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 04 과거 위기 투입 이력 */}
          <section className="mt-5" data-carrier-dossier-section="history">
            <SectionHead
              no="04"
              title={en ? "Past crisis deployments" : "과거 위기 투입 이력"}
              note={en ? "Verified public records only" : "검증된 공개 이력만"}
            />
            {history.length === 0 ? (
              <EmptyLine>{en ? "No confirmed record recorded" : "확인된 이력 미기재"}</EmptyLine>
            ) : (
              <ul className="mt-1">
                {history.map((entry, i) => (
                  <li key={`${entry.date}-${i}`} className="flex gap-2 border-b py-2" style={{ borderColor: RULE_ROW }}>
                    <span className="w-[8.5rem] shrink-0 font-mono text-micro tabular-nums leading-relaxed" style={{ color: FAINT }}>
                      {entry.date}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-meta leading-relaxed" style={{ color: INK }}>
                        {entry.text[lang]}
                      </p>
                      {entry.sourceUrl ? (
                        <p className="mt-0.5">
                          <SourceLink url={entry.sourceUrl} label={en ? "Source ↗" : "출처 ↗"} en={en} />
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 05 연관 예측시장 · 공식 문서 / 뉴스 */}
          <section className="mt-5" data-carrier-dossier-section="related">
            <SectionHead
              no="05"
              title={en ? "Related prediction markets · official documents / news" : "연관 예측시장 · 공식 문서 / 뉴스"}
              note={en ? "Keyword match" : "키워드 매칭"}
            />
            {relatedLoading ? (
              <p className="border-b py-2 text-micro" style={{ color: FAINT }} data-carrier-related-loading>
                {en ? "Loading related items…" : "연관 항목을 불러오는 중…"}
              </p>
            ) : relatedEmpty ? (
              <EmptyLine>
                <span data-carrier-related-empty>{en ? "No related items" : "연관 항목 없음"}</span>
              </EmptyLine>
            ) : null}

            {marketMatches.length > 0 ? (
              <div className="mt-2" data-carrier-related-markets>
                <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: MUTED }}>
                  {en ? "Prediction markets (Polymarket)" : "예측시장 (Polymarket)"}
                </p>
                <ul>
                  {marketMatches.map((m) => (
                    <li key={m.id} className="border-b py-1.5" style={{ borderColor: RULE_ROW }}>
                      <a
                        href={m.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-meta font-semibold leading-snug underline decoration-1 underline-offset-2"
                        style={{ color: INK }}
                      >
                        {m.question}
                      </a>
                      <p className="mt-0.5 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
                        <span style={{ color: INK }}>{(m.probability * 100).toFixed(1)}%</span>
                        {m.change24h != null
                          ? ` · 24h ${m.change24h >= 0 ? "+" : ""}${(m.change24h * 100).toFixed(1)}%p`
                          : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {docMatches.length > 0 ? (
              <div className="mt-2" data-carrier-related-docs>
                <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: MUTED }}>
                  {en ? "Official documents" : "공식 문서"}
                </p>
                <ul>
                  {docMatches.map((d) => (
                    <li key={d.id} className="border-b py-1.5" style={{ borderColor: RULE_ROW }}>
                      <p className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                        {[d.agency || d.issuerId, shortDate(d.publishedAt)].filter(Boolean).join(" · ")}
                      </p>
                      <a
                        href={d.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-meta font-semibold leading-snug underline decoration-1 underline-offset-2"
                        style={{ color: INK }}
                      >
                        {en ? d.title : d.titleKo || d.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {newsMatches.length > 0 ? (
              <div className="mt-2" data-carrier-related-news>
                <p className="font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: MUTED }}>
                  {en ? "News (RSS stream)" : "뉴스 (RSS 스트림)"}
                </p>
                <ul>
                  {newsMatches.map((n) => (
                    <li key={n.id} className="border-b py-1.5" style={{ borderColor: RULE_ROW }}>
                      <p className="font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                        {[n.source, shortDate(n.pubDate)].filter(Boolean).join(" · ")}
                      </p>
                      <a
                        href={n.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-meta font-semibold leading-snug underline decoration-1 underline-offset-2"
                        style={{ color: INK }}
                      >
                        {en ? n.title : n.titleKo || n.title}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <p className="mt-4 border-t pt-2 text-micro leading-relaxed" style={{ borderColor: RULE, color: FAINT }}>
            {en
              ? "Public open sources only. No LLM-generated text, no buy/sell recommendation. An empty field means it was not confirmed — it is not filled in."
              : "공개 출처만 사용했습니다. LLM 생성 문장 없음 · 매수·매도 의견 아님. 비어 있는 항목은 확인되지 않았다는 뜻이며 지어내지 않습니다."}
          </p>
        </div>
      </div>
    </div>
  );
}

function carrierClassSourceLink(carrier: UsCarrier, en: boolean) {
  const cls = carrierClassOsint(carrier);
  if (!cls) return null;
  return <SourceLink url={cls.specSource.url} label={cls.specSource.label} en={en} />;
}

/**
 * 전역 함선 OSINT 보고서 호스트 — 지구본 화면 맨 위에 한 번 마운트한다.
 * 저장소 상태가 바뀌면 포털로 양피지 시트를 띄운다.
 */
export function CarrierOsintModal({ lang }: { lang: LabelLanguage }) {
  const state = useSyncExternalStore(subscribeCarrierDossier, getCarrierDossierState, () => null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || typeof document === "undefined" || !state) return null;
  return createPortal(
    <CarrierOsintSheet
      key={`${state.carrier.id}:${state.at}`}
      lang={lang === "en" ? "en" : "ko"}
      carrier={state.carrier}
      onClose={closeCarrierDossier}
    />,
    document.body,
  );
}
