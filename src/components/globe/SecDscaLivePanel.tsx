"use client";

import { useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { SecFilingItem, SecFilingsFeedPayload } from "@/lib/secFilings";
import { secItemLabel } from "@/lib/secFilings";
import type { DscaFmsItem, DscaFmsFeedPayload, DscaNoticeKind } from "@/lib/dscaFms";
import { formatUsdCompact } from "@/lib/dscaFms";
import { dscaFmsToOfficialRecord, secFilingToOfficialRecord } from "@/lib/filingA4";
import { DefenseCompanyLinks } from "@/components/globe/DefenseCompanyLinks";
import { defenseLinksForDscaItem } from "@/lib/defenseCompanyLinks";
import { openFilingA4 } from "@/lib/filingA4Store";
import {
  DESK_HAIRLINE,
  DESK_LABEL,
  DESK_NUM,
  DeskPanelHeader,
  LiveDot,
} from "@/components/globe/desk/DeskPanel";
import type { DscaFeedState, SecFeedState } from "@/components/globe/hooks/useSecDscaLive";

/**
 * 우측 도크 「긴급공시·무기수출」 — 1차 원문 직통 피드 두 줄기.
 *
 *  · 미 상장사 긴급공시 — SEC EDGAR 8-K(TSM은 6-K) 중대 사건 공시, 방산·반도체·에너지 대형주 8곳
 *  · 미 해외 무기수출 공고 — 연방관보에 실린 미 국방부 DSCA 36(b) 통보 원문
 *
 * 생짜 약어(SEC 8-K · DSCA FMS) 대신 유저가 바로 읽을 이름을 단다. 한 패널 안에서
 * 「전체 | 미 상장사 긴급공시 | 미 해외 무기수출 공고」 필터 칩으로 바꿔 본다(도크 탭은 하나).
 * 줄을 누르면 외부로 튕기지 않고 양피지 A4 원문 창(`OfficialRecordA4Modal`, 전보음)을 먼저
 * 띄운다 — 그 창 안의 「원문 열기 ↗」가 EDGAR·연방관보로 간다.
 * 터미널 말투(등폭 숫자·작은 대문자 라벨·1px 헤어라인)로 맞춘다. 바탕은 불투명 `bg-cv-termBg`다
 * (2026-12-19 도크 면 불투명 규칙 — 뒤 지구본이 비치면 글자가 안 읽힌다).
 * 응답이 없으면 수치를 채우지 않고 미확인으로 비워 둔다.
 */

export type FilingFilter = "all" | "sec" | "dsca";

type Props = {
  lang: LabelLanguage;
  sec: SecFeedState;
  dsca: DscaFeedState;
  /** 처음 골라 둘 필터 — 기본은 전체 */
  initialFilter?: FilingFilter;
};

const FILTER_CHIP_CLASS =
  "rounded-[2px] border px-1.5 py-0.5 font-mono text-micro font-semibold transition motion-reduce:transition-none";

function secItemsOf(sec: SecFeedState): SecFilingItem[] {
  return sec.kind === "ok" ? sec.payload.items : [];
}

function dscaItemsOf(dsca: DscaFeedState): DscaFmsItem[] {
  return dsca.kind === "ok" ? dsca.payload.items : [];
}

function dscaKindBadge(kind: DscaNoticeKind, en: boolean): { label: string; title: string; className: string } {
  if (kind === "proposed") {
    return {
      label: en ? "Sale proposal" : "수출 제안",
      title: en ? "36(b)(1) arms sale proposal" : "36(b)(1) 무기수출 제안",
      className: "border-cv-info/40 bg-cv-info/15 text-cv-info",
    };
  }
  if (kind === "sensitivity") {
    return {
      label: en ? "Sensitivity" : "기술 민감도",
      title: en ? "Sensitivity of technology or capability update" : "기술 민감도·역량 변경 통보",
      className: "border-cv-warn/40 bg-cv-warn/15 text-cv-warn",
    };
  }
  return {
    label: en ? "Notice" : "공고",
    title: en ? "Arms sales notice" : "무기수출 공고",
    className: "border-cv-termLine/60 bg-cv-termLine/30 text-cv-text2",
  };
}

export function SecDscaLivePanel({ lang, sec, dsca, initialFilter = "all" }: Props) {
  const en = lang === "en";
  const [filter, setFilter] = useState<FilingFilter>(initialFilter);
  const secItems = secItemsOf(sec);
  const dscaItems = dscaItemsOf(dsca);
  const secCount = sec.kind === "ok" ? secItems.length : null;
  const dscaCount = dsca.kind === "ok" ? dscaItems.length : null;
  const live = (secCount != null && secCount > 0) || (dscaCount != null && dscaCount > 0);
  const secFailed =
    sec.kind === "ok"
      ? (sec.payload as SecFilingsFeedPayload).sources
          .filter((s) => !s.ok)
          .map((s) => s.ticker)
      : [];
  const dscaDirect =
    dsca.kind === "ok"
      ? (dsca.payload as DscaFmsFeedPayload).sources.find((s) => s.id === "dsca-direct")
      : undefined;
  const dscaDirectBlocked = dscaDirect?.httpStatus === 403;
  const showSec = filter !== "dsca";
  const showDsca = filter !== "sec";

  const filters: ReadonlyArray<{ id: FilingFilter; label: string }> = [
    { id: "all", label: en ? "All" : "전체" },
    { id: "sec", label: en ? "US Corporate Filings" : "미 상장사 긴급공시" },
    { id: "dsca", label: en ? "US Arms Sales Notices" : "미 해외 무기수출 공고" },
  ];

  return (
    <section
      aria-label={en ? "US corporate filings and arms sales notices, live" : "긴급 공시 · 무기수출 공고 실시간"}
      data-sec-dsca-panel
      className="w-full min-w-0"
    >
      <DeskPanelHeader
        label={en ? "Corporate Filings · Arms Sales" : "긴급 공시 · 무기수출 공고"}
        right={
          secCount != null || dscaCount != null
            ? en
              ? `Filings ${secCount ?? "—"} · Arms ${dscaCount ?? "—"}`
              : `공시 ${secCount ?? "—"} · 무기수출 ${dscaCount ?? "—"}`
            : en
              ? "SEC · Federal Register"
              : "SEC · 연방관보"
        }
        live={live}
      />

      {/* 필터 칩 — 한 패널 안에서 전체 / 미 상장사 긴급공시 / 미 해외 무기수출 공고만 골라 본다 */}
      <div
        role="group"
        aria-label={en ? "Filter disclosure feed" : "공시 피드 거르기"}
        className="flex flex-wrap items-center gap-1 border-b border-cv-termLine/40 bg-cv-termBg px-2.5 py-1.5"
        data-sec-dsca-filters
      >
        {filters.map((f) => {
          const on = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={on}
              data-sec-dsca-filter={f.id}
              onClick={() => setFilter(f.id)}
              className={`${FILTER_CHIP_CLASS} ${
                on
                  ? "border-cv-focus/60 bg-cv-focus/15 text-cv-termText"
                  : "border-cv-termLine/60 bg-cv-termPanel text-cv-text2 hover:bg-cv-termPanel hover:text-cv-termText"
              } focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {/* ── 미 상장사 긴급공시 (SEC EDGAR 8-K / 6-K) ─────────── */}
      {showSec ? (
        <div
          className={`${showDsca ? "border-b border-cv-termLine/40" : ""}`}
          data-sec-filings-section
        >
          <div className="flex items-center justify-between gap-2 bg-cv-termPanel px-2.5 py-1">
            <h4 className={`flex min-w-0 items-center gap-1.5 ${DESK_LABEL}`}>
              <LiveDot on={secCount != null && secCount > 0} />
              <span className="truncate">
                {en ? "US corporate filings" : "미 상장사 긴급공시"}
              </span>
            </h4>
            <span className={`${DESK_NUM} shrink-0 text-micro text-cv-text2`}>
              {secCount != null ? `${secCount}${en ? "" : "건"} · SEC EDGAR` : "SEC EDGAR"}
            </span>
          </div>

          {sec.kind === "loading" ? (
            <p className="px-2.5 py-2 text-micro text-cv-termMuted">
              {en ? "Checking US corporate filings…" : "미 상장사 긴급공시를 확인하는 중…"}
            </p>
          ) : sec.kind === "error" ? (
            <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-sec-filings-unverified>
              {en
                ? "Could not confirm US corporate filings right now. Nothing is filled in rather than guessed."
                : "지금은 미 상장사 긴급공시를 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다."}
            </p>
          ) : secItems.length === 0 ? (
            <p className="px-2.5 py-2 text-micro leading-snug text-cv-termMuted" data-sec-filings-empty>
              {en ? "No corporate filings in the response." : "응답에 긴급공시가 없습니다."}
            </p>
          ) : (
            <ul className="divide-y divide-cv-termLine/30" data-sec-filings-list>
              {secItems.map((item) => (
                <SecFilingRow key={`${item.ticker}-${item.id}`} item={item} en={en} />
              ))}
            </ul>
          )}
          {sec.kind === "ok" && secFailed.length > 0 ? (
            <p
              className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro text-cv-termMuted`}
              data-sec-filings-partial
            >
              {en ? "No response: " : "응답 없음: "}
              <span className={DESK_NUM}>{secFailed.join(", ")}</span>
            </p>
          ) : null}
        </div>
      ) : null}

      {/* ── 미 해외 무기수출 공고 (미 국방부 DSCA 대외군사판매) ── */}
      {showDsca ? (
        <div data-dsca-fms-section>
          <div className="flex items-center justify-between gap-2 bg-cv-termPanel px-2.5 py-1">
            <h4 className={`flex min-w-0 items-center gap-1.5 ${DESK_LABEL}`}>
              <LiveDot on={dscaCount != null && dscaCount > 0} />
              <span className="truncate">
                {en ? "US arms sales notices" : "미 해외 무기수출 공고"}
              </span>
            </h4>
            <span className={`${DESK_NUM} shrink-0 text-micro text-cv-text2`}>
              {dscaCount != null ? `${dscaCount}${en ? "" : "건"} · ${en ? "Federal Register" : "연방관보"}` : en ? "Federal Register" : "연방관보"}
            </span>
          </div>

          {dsca.kind === "loading" ? (
            <p className="px-2.5 py-2 text-micro text-cv-termMuted">
              {en ? "Checking US arms sales notices…" : "미 해외 무기수출 공고를 확인하는 중…"}
            </p>
          ) : dsca.kind === "error" ? (
            <p className="px-2.5 py-2 text-micro leading-snug text-cv-text2" data-dsca-fms-unverified>
              {en
                ? "Could not confirm US arms sales notices right now. Nothing is filled in rather than guessed."
                : "지금은 미 해외 무기수출 공고를 확인할 수 없습니다. 추측해서 채우지 않고 비워 둡니다."}
            </p>
          ) : dscaItems.length === 0 ? (
            <p className="px-2.5 py-2 text-micro leading-snug text-cv-termMuted" data-dsca-fms-empty>
              {en ? "No arms sales notices in the response." : "응답에 무기수출 공고가 없습니다."}
            </p>
          ) : (
            <ul className="divide-y divide-cv-termLine/30" data-dsca-fms-list>
              {dscaItems.map((item) => (
                <DscaFmsRow key={item.id} item={item} en={en} />
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {filter === "all" ? (
        <p className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro leading-snug text-cv-termMuted`}>
          {en
            ? "Latest 3 corporate filings per company (8-K; TSM: 6-K) from 8 listed defense, semiconductor and energy names on SEC EDGAR, 10-min cache. Arms sales notices come from the Federal Register publication of the same Defense Security Cooperation Agency (DSCA) 36(b) transmittals."
            : "미 증권거래위원회(SEC) 전자공시(EDGAR)에서 방산·반도체·에너지 상장사 8곳의 최근 긴급공시 3건(8-K, TSM은 6-K)을 10분 캐시로 읽습니다. 무기수출 공고는 미 국방부 안보협력국(DSCA)이 의회에 보내는 대외군사판매(FMS) 통보를 연방관보(Federal Register)에 게재한 원문에서 읽습니다."}
        </p>
      ) : null}
      {showDsca && dscaDirectBlocked ? (
        <p
          className={`border-t ${DESK_HAIRLINE} px-2.5 py-1 text-micro leading-snug text-cv-termMuted`}
          data-dsca-direct-blocked
        >
          {en
            ? "The DSCA direct site (dsca.mil) returns HTTP 403 to this server — it is not read from there, and nothing is filled in."
            : "미 국방부 안보협력국(DSCA) 직접 주소(dsca.mil)는 이 서버에 HTTP 403을 돌려줍니다 — 그쪽에서 읽지 않았고 추측으로 채우지도 않습니다."}
        </p>
      ) : null}
    </section>
  );
}

function SecFilingRow({ item, en }: { item: SecFilingItem; en: boolean }) {
  return (
    <li
      data-sec-filing-id={item.id}
      data-sec-ticker={item.ticker}
      data-sec-form={item.form}
    >
      <button
        type="button"
        onClick={() => openFilingA4(secFilingToOfficialRecord(item))}
        className="group flex w-full items-start gap-2 px-2.5 py-1.5 text-left hover:bg-cv-termLine/30 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        aria-label={
          en
            ? `Open ${item.ticker} corporate filing (${item.form}) filed ${item.filingDate} on the A4 record`
            : `${item.ticker} 긴급공시(${item.form}) ${item.filingDate} 접수 A4 원문 보기`
        }
        data-sec-open-a4
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="flex min-w-0 items-baseline gap-1.5">
              <span
                title={en ? `${item.form} corporate filing form` : `${item.form} 긴급공시 양식`}
                className="shrink-0 rounded-[2px] border border-cv-termLine/60 bg-cv-termLine/35 px-1 font-mono text-micro font-semibold text-cv-termText"
              >
                {item.form}
              </span>
              <span className={`${DESK_NUM} shrink-0 text-meta font-semibold text-cv-termText`}>
                {item.ticker}
              </span>
              <span className="truncate text-micro text-cv-text2">{item.company}</span>
            </span>
            <span className={`${DESK_NUM} shrink-0 text-micro text-cv-text2`}>{item.filingDate}</span>
          </span>

          <span className="mt-0.5 flex flex-wrap items-center gap-1">
            {item.items.length > 0 ? (
              item.items.map((code) => (
                <span
                  key={code}
                  data-sec-item={code}
                  className="rounded-[2px] border border-cv-termLine/50 px-1 font-mono text-micro text-cv-text2"
                >
                  <span className={DESK_NUM}>{code}</span> {secItemLabel(code, en)}
                </span>
              ))
            ) : (
              <span className="text-micro text-cv-termMuted">
                {en ? `${item.form} exhibit filing` : `${item.form} 첨부 공시`}
              </span>
            )}
          </span>

          <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-micro text-cv-termMuted">
            {item.reportDate ? (
              <span>
                {en ? "event " : "사건일 "}
                <span className={DESK_NUM}>{item.reportDate}</span>
              </span>
            ) : null}
            <span className={DESK_NUM}>{item.accessionNumber}</span>
          </span>
        </span>

        <span
          aria-hidden
          className="shrink-0 pt-0.5 font-mono text-micro text-cv-text2 underline-offset-2 group-hover:text-cv-termText"
        >
          {en ? "A4 source ↗" : "A4 원문 ↗"}
        </span>
      </button>
    </li>
  );
}

function DscaFmsRow({ item, en }: { item: DscaFmsItem; en: boolean }) {
  const badge = dscaKindBadge(item.kind, en);
  const country = item.country || item.purchaser || (en ? "Purchaser not stated" : "구매자 미확인");
  const systemLine =
    item.system ||
    (item.title ? item.title : null) ||
    (item.kind === "sensitivity"
      ? en
        ? "Sensitivity of technology report"
        : "기술 민감도 강화 보고"
      : en
        ? "Arms sales notice"
        : "무기수출 공고");
  const value = formatUsdCompact(item.valueUsd);
  const companyLinks = defenseLinksForDscaItem(item);

  return (
    <li data-dsca-document={item.documentNumber} data-dsca-kind={item.kind}>
      <button
        type="button"
        onClick={() => openFilingA4(dscaFmsToOfficialRecord(item))}
        className="group flex w-full items-start gap-2 px-2.5 py-1.5 text-left hover:bg-cv-termLine/30 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
        aria-label={
          en
            ? `Open arms sales notice for ${country} published ${item.publishedDate} on the A4 record`
            : `${country} 무기수출 공고 ${item.publishedDate} A4 원문 보기`
        }
        data-dsca-open-a4
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="flex min-w-0 items-baseline gap-1.5">
              <span
                title={badge.title}
                className={`shrink-0 rounded-[2px] border px-1 font-mono text-micro font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
              <span className="truncate text-meta font-semibold text-cv-termText">{country}</span>
            </span>
            <span
              className={`${DESK_NUM} shrink-0 text-micro font-semibold text-cv-termText`}
              title={item.valueText || undefined}
            >
              {value || "—"}
            </span>
          </span>

          <span className="mt-0.5 block text-micro text-cv-text2">{systemLine}</span>
          {item.summary ? (
            <span className="mt-0.5 block text-micro leading-snug text-cv-termMuted">{item.summary}</span>
          ) : null}

          <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-micro text-cv-termMuted">
            <span>
              {en ? "published " : "게재 "}
              <span className={DESK_NUM}>{item.publishedDate}</span>
            </span>
            {item.congressNotified ? (
              <span>
                {en ? "Congress " : "의회 통보 "}
                <span className={DESK_NUM}>{item.congressNotified}</span>
              </span>
            ) : null}
            {item.transmittalNo ? (
              <span>
                {en ? "Transmittal " : "전달번호 "}
                <span className={DESK_NUM}>{item.transmittalNo}</span>
              </span>
            ) : null}
          </span>
        </span>

        <span
          aria-hidden
          className="shrink-0 pt-0.5 font-mono text-micro text-cv-text2 underline-offset-2 group-hover:text-cv-termText"
        >
          {en ? "A4 source ↗" : "A4 원문 ↗"}
        </span>
      </button>
      {companyLinks.length > 0 ? (
        <div className="px-2.5 pb-1.5 pl-[1.35rem]">
          <DefenseCompanyLinks links={companyLinks} en={en} tone="dark" />
        </div>
      ) : null}
    </li>
  );
}
