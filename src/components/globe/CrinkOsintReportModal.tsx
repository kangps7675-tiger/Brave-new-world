"use client";

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "@/hooks/useDialog";
import { zc } from "@/lib/uiStack";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { safeHttpUrl } from "@/lib/safeHttpUrl";
import {
  closeCrinkOsintReport,
  getCrinkOsintReportState,
  subscribeCrinkOsintReport,
} from "@/lib/crinkOsintReportStore";
import {
  buildCrinkOsintReport,
  CRINK_OSINT_DISCLAIMER_EN,
  CRINK_OSINT_DISCLAIMER_KO,
  CRINK_OSINT_NO_RECORD_EN,
  CRINK_OSINT_NO_RECORD_KO,
  CRINK_OSINT_UNCONFIRMED_EN,
  CRINK_OSINT_UNCONFIRMED_KO,
  resolveCrinkOsintTarget,
  type CrinkOsintReport,
  type CrinkOsintReportTarget,
} from "@/lib/crinkOsintReport";
import { useCrinkOsintData } from "@/components/globe/hooks/useCrinkOsintData";

// 양피지 사건 파일(ParchmentDossier)·싱크탱크 리더·A4 전보와 같은 색
const PAPER = "#F5EFE4";
const PAPER_HEAD = "#F1E8D5";
const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const QUOTE_BORDER = "#C8B995";

/** UTC 한 줄 시각 — 예: "12-21 18:40 UTC". 못 읽으면 빈 문자열 */
function whenLabel(value: string | null | undefined): string {
  if (!value) return "";
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return "";
  return `${new Date(ms).toISOString().slice(5, 16).replace("T", " ")} UTC`;
}

function cellStateText(args: {
  loading: boolean;
  state: "ok" | "unavailable";
  empty: boolean;
  en: boolean;
}): string | null {
  const { loading, state, empty, en } = args;
  if (loading) return en ? "Loading…" : "불러오는 중…";
  if (state === "unavailable") return en ? CRINK_OSINT_UNCONFIRMED_EN : CRINK_OSINT_UNCONFIRMED_KO;
  if (empty) return en ? CRINK_OSINT_NO_RECORD_EN : CRINK_OSINT_NO_RECORD_KO;
  return null;
}

function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <p
      className="font-mono text-micro font-bold uppercase tracking-[0.14em]"
      style={{ color: FAINT }}
    >
      {children}
    </p>
  );
}

function StateLine({ text }: { text: string }) {
  return (
    <p className="mt-2 font-parchment text-meta leading-relaxed" style={{ color: MUTED }}>
      {text}
    </p>
  );
}

function SourceLink({ url, label }: { url: string | null; label: string }) {
  const href = safeHttpUrl(url);
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-mono text-micro font-bold underline decoration-1 underline-offset-2"
      style={{ color: INK }}
    >
      {label} ↗
    </a>
  );
}

export function CrinkOsintReportSheet({
  lang,
  target,
  report,
  loading,
  openedAt,
  onClose,
}: {
  lang: LabelLanguage;
  target: CrinkOsintReportTarget | null;
  report: CrinkOsintReport | null;
  loading: boolean;
  openedAt: number;
  onClose: () => void;
}) {
  const en = lang === "en";
  const dialogRef = useDialog<HTMLDivElement>({ open: true, onClose });
  const disclaimer = en ? CRINK_OSINT_DISCLAIMER_EN : CRINK_OSINT_DISCLAIMER_KO;

  if (!target || !report) {
    return (
      <div
        className={`fixed inset-0 flex items-center justify-center bg-black/70 p-3 ${zc("toast")}`}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={en ? "7-day OSINT report" : "7일 OSINT 보고서"}
          tabIndex={-1}
          className="w-full max-w-[30rem] border p-4 outline-none"
          style={{ background: PAPER, borderColor: QUOTE_BORDER, color: INK }}
        >
          <p className="font-mono text-micro font-bold uppercase tracking-[0.14em]" style={{ color: MUTED }}>
            CROSSCHECKGLOBE · CRINK OSINT
          </p>
          <p className="mt-2 font-parchment text-meta" style={{ color: BODY }}>
            {en ? "This target is not in the public seed." : "이 대상은 공개 시드에 없습니다."}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 border px-2 py-1 font-mono text-micro font-bold"
            style={{ borderColor: INK, color: INK }}
          >
            {en ? "CLOSE" : "닫기"}
          </button>
        </div>
      </div>
    );
  }

  const title = en ? target.nameEn : target.nameKo;
  const kicker =
    target.kind === "base"
      ? en
        ? "CRINK public core base"
        : "CRINK 공개 핵심 기지"
      : en
        ? "Maritime chokepoint"
        : "해상 초크포인트";

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-black/70 p-3 ${zc("toast")}`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-crink-osint-backdrop
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={en ? `7-day OSINT report: ${title}` : `7일 OSINT 보고서: ${title}`}
        tabIndex={-1}
        data-crink-osint-sheet
        className="flex max-h-[88vh] w-full max-w-[48rem] flex-col overflow-hidden border shadow-2xl outline-none"
        style={{
          background: PAPER,
          backgroundColor: PAPER,
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(20,19,16,0.022) 0px, rgba(20,19,16,0.022) 1px, transparent 1px, transparent 4px)",
          color: INK,
          borderColor: QUOTE_BORDER,
        }}
      >
        {/* 머리 — 마스트헤드·분류·제목·좌표 한계 문구 */}
        <div className="shrink-0 border-b px-4 py-3 sm:px-6" style={{ borderColor: RULE, background: PAPER_HEAD }}>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="font-mono text-micro font-bold uppercase tracking-[0.16em]" style={{ color: MUTED }}>
                CROSSCHECKGLOBE · CRINK OSINT // 7D
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  className="inline-block max-w-full truncate border px-1.5 py-0.5 font-mono text-micro font-bold leading-tight"
                  style={{ borderColor: INK, color: INK }}
                >
                  {en ? target.typeLabelEn : target.typeLabelKo}
                </span>
                <span className="font-mono text-micro tabular-nums leading-tight" style={{ color: MUTED }}>
                  {kicker}
                </span>
              </div>
              <h2
                className="mt-1.5 font-parchment text-base font-semibold leading-snug sm:text-lg"
                style={{ color: INK }}
                data-crink-osint-title
              >
                {title}
              </h2>
              <p className="mt-1 font-mono text-micro leading-snug" style={{ color: FAINT }}>
                {target.lat.toFixed(4)}, {target.lng.toFixed(4)} · {target.asOf} · {disclaimer}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={en ? "Close 7-day OSINT report" : "7일 OSINT 보고서 닫기"}
              className="flex h-7 w-7 shrink-0 items-center justify-center border font-mono text-caption leading-none"
              style={{ borderColor: INK, color: INK }}
              data-crink-osint-close
            >
              ×
            </button>
          </div>
        </div>

        {/* 본문 */}
        <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6" data-crink-osint-scroll>
          {/* 01 제원 */}
          <section data-crink-osint-specs>
            <SectionHeading>{en ? "01 · Public record" : "01 · 공개 제원"}</SectionHeading>
            <p className="mt-2 font-parchment text-meta leading-[1.8]" style={{ color: BODY }}>
              {en ? target.noteEn : target.noteKo}
            </p>
            <dl className="mt-3">
              {target.specs.map((spec) => (
                <div
                  key={spec.labelEn}
                  className="flex flex-col gap-0.5 border-t py-1.5 sm:flex-row sm:gap-3"
                  style={{ borderColor: RULE_ROW }}
                >
                  <dt className="w-36 shrink-0 font-mono text-micro font-bold" style={{ color: MUTED }}>
                    {en ? spec.labelEn : spec.labelKo}
                  </dt>
                  <dd className="font-parchment text-meta leading-relaxed" style={{ color: BODY }}>
                    {en ? spec.valueEn : spec.valueKo}
                  </dd>
                </div>
              ))}
              <div className="flex flex-col gap-0.5 border-t py-1.5 sm:flex-row sm:gap-3" style={{ borderColor: RULE_ROW }}>
                <dt className="w-36 shrink-0 font-mono text-micro font-bold" style={{ color: MUTED }}>
                  {en ? "Source" : "출처"}
                </dt>
                <dd className="min-w-0 font-parchment text-meta leading-relaxed" style={{ color: BODY }}>
                  <span className="break-words">{target.source}</span>
                  {target.sourceUrl ? (
                    <span className="ml-2 inline-block">
                      <SourceLink url={target.sourceUrl} label={en ? "Open" : "열기"} />
                    </span>
                  ) : null}
                  <span className="mt-0.5 block font-mono text-micro" style={{ color: FAINT }}>
                    {target.coordSource}
                  </span>
                </dd>
              </div>
            </dl>
          </section>

          {/* 02 최근 7일 보도·속보 */}
          <section className="mt-5" data-crink-osint-news>
            <SectionHeading>{en ? "02 · Reporting (7 days)" : "02 · 최근 7일 보도·속보"}</SectionHeading>
            {(() => {
              const stateText = cellStateText({
                loading,
                state: report.news.state,
                empty: report.news.rows.length === 0,
                en,
              });
              if (stateText) return <StateLine text={stateText} />;
              return (
                <ul className="mt-2">
                  {report.news.rows.map((row) => (
                    <li key={row.id} className="border-t py-1.5" style={{ borderColor: RULE_ROW }}>
                      <p className="font-parchment text-meta leading-snug" style={{ color: INK }}>
                        {safeHttpUrl(row.url) ? (
                          <a href={safeHttpUrl(row.url)!} target="_blank" rel="noopener noreferrer" className="underline decoration-1 underline-offset-2">
                            {row.title}
                          </a>
                        ) : (
                          row.title
                        )}
                      </p>
                      <p className="mt-0.5 font-mono text-micro" style={{ color: FAINT }}>
                        {[row.source, whenLabel(row.at)].filter(Boolean).join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </section>

          {/* 03 공식 문서 */}
          <section className="mt-5" data-crink-osint-docs>
            <SectionHeading>{en ? "03 · Official documents (7 days)" : "03 · 공식 문서 (7일)"}</SectionHeading>
            {(() => {
              const stateText = cellStateText({
                loading,
                state: report.docs.state,
                empty: report.docs.rows.length === 0,
                en,
              });
              if (stateText) return <StateLine text={stateText} />;
              return (
                <ul className="mt-2">
                  {report.docs.rows.map((row) => (
                    <li key={row.id} className="border-t py-1.5" style={{ borderColor: RULE_ROW }}>
                      <p className="font-parchment text-meta leading-snug" style={{ color: INK }}>
                        {safeHttpUrl(row.url) ? (
                          <a href={safeHttpUrl(row.url)!} target="_blank" rel="noopener noreferrer" className="underline decoration-1 underline-offset-2">
                            {row.title}
                          </a>
                        ) : (
                          row.title
                        )}
                      </p>
                      <p className="mt-0.5 font-mono text-micro" style={{ color: FAINT }}>
                        {[row.agency, whenLabel(row.at)].filter(Boolean).join(" · ")}
                      </p>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </section>

          {/* 04 UKMTO (해협만) */}
          {target.ukmtoApplicable ? (
            <section className="mt-5" data-crink-osint-ukmto>
              <SectionHeading>{en ? "04 · UKMTO warnings (7 days)" : "04 · UKMTO 해상 경보 (7일)"}</SectionHeading>
              {(() => {
                const stateText = cellStateText({
                  loading,
                  state: report.ukmto.state,
                  empty: report.ukmto.rows.length === 0,
                  en,
                });
                if (stateText) return <StateLine text={stateText} />;
                return (
                  <ul className="mt-2">
                    {report.ukmto.rows.map((row) => (
                      <li key={row.id} className="border-t py-1.5" style={{ borderColor: RULE_ROW }}>
                        <p className="font-parchment text-meta leading-snug" style={{ color: INK }}>
                          {row.label}
                          <span className="ml-1 font-mono text-micro" style={{ color: FAINT }}>
                            · {row.distanceKm} km
                          </span>
                        </p>
                        <p className="mt-0.5 font-mono text-micro" style={{ color: FAINT }}>
                          {[row.place, whenLabel(row.at)].filter(Boolean).join(" · ")}
                        </p>
                      </li>
                    ))}
                  </ul>
                );
              })()}
            </section>
          ) : null}

          {/* 05 해상 활동 (AIS 현재 스냅샷) — 해군 기지·해협 */}
          {target.watchAis ? (
            <section className="mt-5" data-crink-osint-ais>
              <SectionHeading>
                {en ? "05 · AIS snapshot (live, not 7-day)" : "05 · AIS 현재 스냅샷 (7일 누적 아님)"}
              </SectionHeading>
              {loading ? (
                <StateLine text={en ? "Loading…" : "불러오는 중…"} />
              ) : report.ais.state === "unavailable" ? (
                <StateLine text={en ? CRINK_OSINT_UNCONFIRMED_EN : CRINK_OSINT_UNCONFIRMED_KO} />
              ) : report.ais.total === 0 ? (
                <StateLine text={en ? CRINK_OSINT_NO_RECORD_EN : CRINK_OSINT_NO_RECORD_KO} />
              ) : (
                <>
                  <p className="mt-2 font-parchment text-meta leading-relaxed" style={{ color: BODY }}>
                    {en
                      ? `${report.ais.total} vessels within ${target.radiusKm} km · ${report.ais.military} military`
                      : `반경 ${target.radiusKm} km 내 ${report.ais.total}척 · 군함 ${report.ais.military}척`}
                  </p>
                  {report.ais.rows.length > 0 ? (
                    <ul className="mt-1">
                      {report.ais.rows.map((row) => (
                        <li
                          key={row.id}
                          className="flex items-baseline justify-between gap-3 border-t py-1 font-mono text-micro"
                          style={{ borderColor: RULE_ROW, color: BODY }}
                        >
                          <span className="min-w-0 truncate">
                            {row.name} <span style={{ color: FAINT }}>· {row.label}</span>
                          </span>
                          <span className="shrink-0 tabular-nums" style={{ color: FAINT }}>
                            {row.distanceKm} km
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </>
              )}
            </section>
          ) : null}

          {/* 06 항공 활동 (ADS-B 군용기 현재 스냅샷) — 공군 기지 */}
          {target.watchAir ? (
            <section className="mt-5" data-crink-osint-aircraft>
              <SectionHeading>
                {en ? "06 · Military ADS-B snapshot (live, not 7-day)" : "06 · 군용기 ADS-B 현재 스냅샷 (7일 누적 아님)"}
              </SectionHeading>
              {loading ? (
                <StateLine text={en ? "Loading…" : "불러오는 중…"} />
              ) : report.aircraft.state === "unavailable" ? (
                <StateLine text={en ? CRINK_OSINT_UNCONFIRMED_EN : CRINK_OSINT_UNCONFIRMED_KO} />
              ) : report.aircraft.total === 0 ? (
                <StateLine text={en ? CRINK_OSINT_NO_RECORD_EN : CRINK_OSINT_NO_RECORD_KO} />
              ) : (
                <>
                  <p className="mt-2 font-parchment text-meta leading-relaxed" style={{ color: BODY }}>
                    {en
                      ? `${report.aircraft.total} military aircraft within ${target.radiusKm} km`
                      : `반경 ${target.radiusKm} km 내 군용기 ${report.aircraft.total}대`}
                  </p>
                  <ul className="mt-1">
                    {report.aircraft.rows.map((row) => (
                      <li
                        key={row.id}
                        className="flex items-baseline justify-between gap-3 border-t py-1 font-mono text-micro"
                        style={{ borderColor: RULE_ROW, color: BODY }}
                      >
                        <span className="min-w-0 truncate">
                          {row.callsign} <span style={{ color: FAINT }}>· {row.type}{row.role ? ` · ${row.role}` : ""}</span>
                        </span>
                        <span className="shrink-0 tabular-nums" style={{ color: FAINT }}>
                          {row.distanceKm} km
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          ) : null}

          {/* 07 연관 예측시장 */}
          <section className="mt-5" data-crink-osint-markets>
            <SectionHeading>{en ? "07 · Related prediction markets" : "07 · 연관 예측시장"}</SectionHeading>
            {(() => {
              const stateText = cellStateText({
                loading,
                state: report.markets.state,
                empty: report.markets.rows.length === 0,
                en,
              });
              if (stateText) return <StateLine text={stateText} />;
              return (
                <ul className="mt-2">
                  {report.markets.rows.map((row) => (
                    <li key={`${row.source}:${row.id}`} className="border-t py-1.5" style={{ borderColor: RULE_ROW }}>
                      <p className="font-parchment text-meta leading-snug" style={{ color: INK }}>
                        {safeHttpUrl(row.url) ? (
                          <a href={safeHttpUrl(row.url)!} target="_blank" rel="noopener noreferrer" className="underline decoration-1 underline-offset-2">
                            {row.question}
                          </a>
                        ) : (
                          row.question
                        )}
                      </p>
                      <p className="mt-0.5 font-mono text-micro tabular-nums" style={{ color: FAINT }}>
                        {row.source === "polymarket" ? "Polymarket" : "Kalshi"}
                        {row.probabilityPct != null ? ` · YES ${row.probabilityPct}%` : " · 확률 없음"}
                        {row.change24hPct != null
                          ? ` · 24h ${row.change24hPct > 0 ? "+" : ""}${row.change24hPct}%p`
                          : ""}
                      </p>
                    </li>
                  ))}
                </ul>
              );
            })()}
          </section>
        </div>

        <div
          className="shrink-0 border-t px-4 py-2 font-mono text-micro leading-snug sm:px-6"
          style={{ borderColor: RULE, color: FAINT }}
          data-crink-osint-footer
        >
          {disclaimer}
          {" · "}
          {en
            ? `Window ${whenLabel(report.windowStart)} – ${whenLabel(report.windowEnd)} · collected public items only, no AI summary`
            : `집계 창 ${whenLabel(report.windowStart)} ~ ${whenLabel(report.windowEnd)} (UTC) · 수집한 공개 항목 원문만 표시(AI 요약 없음)`}
          {" · "}
          {en ? "Opened " : "연 시각 "}
          {whenLabel(new Date(openedAt).toISOString())}
        </div>
      </div>
    </div>
  );
}

/**
 * 전역 보고서 호스트 — 지구본 화면에 한 번 마운트한다.
 * 기지 3D 블록·해협 마커가 저장소 상태를 바꾸면 그때 공개 자료를 읽어 양피지 창을 띄운다.
 */
export function CrinkOsintReportModal({ lang }: { lang: LabelLanguage }) {
  const state = useSyncExternalStore(
    subscribeCrinkOsintReport,
    getCrinkOsintReportState,
    getCrinkOsintReportState,
  );
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const target = useMemo(() => (state ? resolveCrinkOsintTarget(state.target) : null), [state]);

  const { data, loading } = useCrinkOsintData({
    enabled: Boolean(target && state),
    lang: lang === "en" ? "en" : "ko",
    lat: target?.lat ?? 0,
    lng: target?.lng ?? 0,
    watchAis: Boolean(target?.watchAis),
    watchAir: Boolean(target?.watchAir),
    ukmtoApplicable: Boolean(target?.ukmtoApplicable),
    radiusKm: target?.radiusKm ?? 150,
  });

  const report = useMemo(() => {
    if (!target || !state) return null;
    return buildCrinkOsintReport({
      target,
      now: state.at,
      news: data.news,
      docs: data.docs,
      ukmto: data.ukmto,
      ais: data.ais,
      aircraft: data.aircraft,
      polymarket: data.polymarket,
      kalshi: data.kalshi,
    });
  }, [target, state, data]);

  if (!mounted || typeof document === "undefined" || !state || !target || !report) return null;

  return createPortal(
    <CrinkOsintReportSheet
      key={`${state.target.kind}:${state.target.id}:${state.at}`}
      lang={lang}
      target={target}
      report={report}
      loading={loading}
      openedAt={state.at}
      onClose={closeCrinkOsintReport}
    />,
    document.body,
  );
}
