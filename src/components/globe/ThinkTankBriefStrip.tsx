"use client";

import { useMemo, type ReactNode } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import type { NewsStreamItem } from "@/lib/news/types";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { issuerNameEn, issuerNameKo } from "@/lib/countryName";
import {
  INTEL_BRIEF_STRIP_LABEL,
  intelBriefKindLabel,
  intelOrgLongName,
  intelOrgName,
  pickLatestIntelBriefs,
} from "@/lib/intel/thinkTankSignal";
import {
  buildEvidencePool,
  evidenceFromPool,
  evidenceSummaryLabel,
  type BriefEvidence,
} from "@/lib/intel/intelBriefEvidence";
import { openThinkTankReader } from "@/lib/thinkTankReaderStore";

/** 터미널 수신함(흑요석) 팔레트 — 섹션 머리는 호박색, 본문은 은백색, 시각은 슬레이트 */
const INK = "#f1f5f9";
const AMBER = "#f59e0b";
const MUTED = "#64748b";
const FAINT = "#64748b";
const RULE = "#334155";
const BRIEF_INK = "#38bdf8";

function ageLabel(at: number, en: boolean): string {
  if (!Number.isFinite(at)) return "";
  const m = Math.max(0, Math.round((Date.now() - at) / 60_000));
  if (m < 1) return en ? "just now" : "방금";
  if (m < 60) return en ? `${m}m ago` : `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 48) return en ? `${h}h ago` : `${h}시간 전`;
  return en ? `${Math.round(h / 24)}d ago` : `${Math.round(h / 24)}일 전`;
}

function publishedAt(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

/** 근거 묶음의 작은 제목 */
function EvidenceHeading({ children }: { children: ReactNode }) {
  return (
    <p className="mt-1 font-mono text-micro uppercase tracking-[0.1em]" style={{ color: FAINT }}>
      {children}
    </p>
  );
}

/**
 * 속보 목록 맨 위의 「싱크탱크·정보 브리핑」 줄.
 *
 * 연구소 보고서와 의회 정보위 청문은 기사처럼 빠르게 쏟아지지 않아 목록 아래로 밀린다. 그런데 주한미군
 * 태세·중국 군 개혁·북러 이동처럼 국내 매체가 며칠 늦게 따라오는 사안을 먼저 짚는 곳이 여기다.
 *
 * 기관과 주소가 확인된 건만 올린다. 줄에는 제목·기관·시각·원문 링크를 그대로 두고, 그 아래에 같은 사안을
 * 다룬 보도·공식 문서·현장 신호를 붙인다. 겹치는 단서가 없으면 「연관 근거 0건」이라고 적는다 —
 * 근거를 지어내지 않는다.
 */
export function ThinkTankBriefStrip({
  items,
  docs = [],
  signals = [],
  en,
  onOpenSignal,
}: {
  items: readonly NewsStreamItem[];
  docs?: readonly PolledDoc[];
  signals?: readonly StackItem[];
  en: boolean;
  onOpenSignal?: (id: string) => void;
}) {
  const picks = useMemo(() => pickLatestIntelBriefs(items, { limit: 4 }), [items]);
  const pool = useMemo(() => buildEvidencePool({ news: items, docs, signals }), [items, docs, signals]);
  const rows = useMemo(
    () =>
      picks.map((pick) => ({
        ...pick,
        evidence: evidenceFromPool(pool, {
          text: [pick.item.title, pick.item.titleKo, pick.item.summary, pick.item.bodyKo]
            .filter(Boolean)
            .join(" "),
          at: Date.parse(pick.item.pubDate),
          url: pick.item.link,
        }),
      })),
    [picks, pool],
  );

  if (rows.length === 0) return null;

  return (
    <section
      className="border-b px-3 py-2"
      style={{ borderColor: RULE, background: "#02040a" }}
      aria-label={en ? INTEL_BRIEF_STRIP_LABEL.en : INTEL_BRIEF_STRIP_LABEL.ko}
      data-intel-brief-strip
    >
      <p
        className="flex items-baseline gap-1.5 font-mono text-micro uppercase tracking-[0.14em]"
        style={{ color: MUTED }}
      >
        <span aria-hidden className="h-[6px] w-[6px] shrink-0" style={{ background: AMBER }} />
        <span style={{ color: AMBER }}>{en ? INTEL_BRIEF_STRIP_LABEL.en : INTEL_BRIEF_STRIP_LABEL.ko}</span>
        <span className="tabular-nums">{rows.length}</span>
      </p>
      <ul className="mt-1.5 space-y-2">
        {rows.map(({ item, signal, evidence }) => {
          const title = (en ? item.title : item.titleKo?.trim() || item.title) ?? "";
          const kind = intelBriefKindLabel(signal.org.kind, en ? "en" : "ko");
          const age = ageLabel(Date.parse(item.pubDate), en);
          return (
            <li key={item.id} data-intel-brief-row={signal.org.id}>
              <div className="flex items-start gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    openThinkTankReader({
                      title: (en ? item.title : item.titleKo?.trim() || item.title) ?? "",
                      url: item.link,
                      org: intelOrgLongName(signal.org, en ? "en" : "ko"),
                      publishedAt: item.pubDate,
                      summary: en ? item.summary : item.bodyKo?.trim() || item.summary,
                    })
                  }
                  className="group flex min-w-0 flex-1 items-start gap-1.5 text-left"
                  title={
                    en
                      ? `${intelOrgLongName(signal.org, "en")} · read in the parchment reader`
                      : `${intelOrgLongName(signal.org, "ko")} · 양피지 리더로 읽기`
                  }
                  data-intel-brief-open
                >
                  <span
                    className="mt-[1px] shrink-0 border px-1 font-mono text-micro font-bold leading-[1.45]"
                    style={{ borderColor: BRIEF_INK, color: BRIEF_INK }}
                  >
                    {intelOrgName(signal.org, en ? "en" : "ko")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span
                      className="line-clamp-2 block font-sans text-caption font-semibold leading-[1.4] group-hover:underline"
                      style={{ color: INK }}
                    >
                      {title}
                    </span>
                    <span className="mt-0.5 block font-mono text-micro leading-none" style={{ color: FAINT }}>
                      {kind}
                      {age ? ` · ${age}` : ""}
                    </span>
                  </span>
                </button>
                <a
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 pt-[1px] font-mono text-micro leading-none underline-offset-2 transition-colors hover:text-cv-amberText hover:underline"
                  style={{ color: MUTED }}
                  title={
                    en
                      ? `${intelOrgLongName(signal.org, "en")} · opens in a new tab`
                      : `${intelOrgLongName(signal.org, "ko")} · 새 탭에서 열기`
                  }
                  aria-label={
                    en
                      ? `${intelOrgLongName(signal.org, "en")} · opens in a new tab`
                      : `${intelOrgLongName(signal.org, "ko")} · 새 탭에서 열기`
                  }
                  data-intel-brief-source
                >
                  {en ? "Original ↗" : "원문 ↗"}
                </a>
              </div>
              <BriefEvidenceBlock evidence={evidence} en={en} onOpenSignal={onOpenSignal} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * 브리핑 하나에 붙은 근거 — 접어 두고 누르면 펼친다.
 * 0건이면 펼칠 것도 없으므로 같은 자리에 「연관 근거 0건」만 적는다.
 */
function BriefEvidenceBlock({
  evidence,
  en,
  onOpenSignal,
}: {
  evidence: BriefEvidence;
  en: boolean;
  onOpenSignal?: (id: string) => void;
}) {
  const summary = evidenceSummaryLabel(evidence, en ? "en" : "ko");
  const empty = evidence.articles.length + evidence.docs.length + evidence.signals.length === 0;
  if (empty) {
    return (
      <p className="mt-1 pl-1 font-mono text-micro leading-none" style={{ color: FAINT }} data-intel-brief-evidence="0">
        {summary}
      </p>
    );
  }
  return (
    <details className="mt-1" data-intel-brief-evidence>
      <summary
        className="flex cursor-pointer list-none items-center gap-1 font-mono text-micro leading-none"
        style={{ color: BRIEF_INK }}
      >
        <span aria-hidden>▸</span>
        <span className="border px-1" style={{ borderColor: "rgba(56,189,248,0.4)", background: "rgba(56,189,248,0.10)" }}>
          {summary}
        </span>
      </summary>
      <div className="mt-1 space-y-1 border-l pl-2" style={{ borderColor: RULE }}>
        {evidence.articles.length > 0 ? (
          <>
            <EvidenceHeading>{en ? "Related reports" : "연관 보도"}</EvidenceHeading>
            <ul className="space-y-1">
              {evidence.articles.map((a) => (
                <li key={a.url}>
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block hover:underline"
                    title={en ? "Open the original in a new tab" : "원문을 새 탭으로 열기"}
                  >
                    <span className="line-clamp-1 block font-sans text-micro leading-snug" style={{ color: INK }}>
                      {(en ? a.title : a.titleKo || a.title) ?? a.title}
                    </span>
                    <span className="block font-mono text-micro leading-none" style={{ color: FAINT }}>
                      {a.source} · {ageLabel(a.at, en)}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {evidence.docs.length > 0 ? (
          <>
            <EvidenceHeading>{en ? "Official documents" : "공식 문서"}</EvidenceHeading>
            <ul className="space-y-1">
              {evidence.docs.map((d) => (
                <li key={d.id}>
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block hover:underline"
                    title={en ? "Open the original in a new tab" : "원문을 새 탭으로 열기"}
                  >
                    <span className="line-clamp-1 block font-sans text-micro leading-snug" style={{ color: INK }}>
                      {(en ? d.title : d.titleKo || d.title) ?? d.title}
                    </span>
                    <span className="block font-mono text-micro leading-none" style={{ color: FAINT }}>
                      {en ? issuerNameEn(d.issuerId) : issuerNameKo(d.issuerId)}
                      {d.publishedAt ? ` · ${d.publishedAt.slice(0, 10)}` : ""}
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        {evidence.signals.length > 0 ? (
          <>
            <EvidenceHeading>{en ? "Field signals" : "현장 신호"}</EvidenceHeading>
            <ul className="space-y-1">
              {evidence.signals.map((s) => {
                const body = (
                  <>
                    <span className="line-clamp-1 block font-sans text-micro leading-snug" style={{ color: INK }}>
                      {s.title}
                    </span>
                    <span className="block font-mono text-micro leading-none" style={{ color: FAINT }}>
                      {s.place ? `${s.place} · ` : ""}
                      {publishedAt(s.at)} · {ageLabel(s.at, en)}
                    </span>
                  </>
                );
                return (
                  <li key={s.id}>
                    {onOpenSignal ? (
                      <button
                        type="button"
                        onClick={() => onOpenSignal(s.id)}
                        className="block w-full text-left hover:underline"
                        title={en ? "Open this event in the desk" : "이 사건을 데스크에서 열기"}
                      >
                        {body}
                      </button>
                    ) : (
                      body
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : null}
      </div>
    </details>
  );
}
