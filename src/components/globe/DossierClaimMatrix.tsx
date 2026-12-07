"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import type { FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import type { DossierSignalSet } from "@/lib/dossierSignals";
import {
  buildClaimFacts,
  buildRuleBasedClaimMatrix,
  claimMatrixFootnote,
  claimMatrixSourceTag,
  CLAIM_ROW_STATUS_LABEL,
  type ClaimMatrix,
  type ClaimMatrixResponse,
  type ClaimRowStatus,
} from "@/lib/dossierClaims";

/**
 * 사건 파일의 쟁점별 검증표 — 카니우 공개 검증 카드 형식.
 *
 * 위에서부터: 검증 대상 주장 → 01~06 쟁점 표(확인한 것 · 출처 유형 · 상태 · 무엇을 보여주나)
 * → 다음 확인 지점 → 근거 결론.
 *
 * 처음 열면 규칙 표를 즉시 보여주고, `/api/dossier-claims`(서버 Claude)가 오면 그 표로 바꾼다.
 * 표 아래 각주 한 줄로만 규칙 표인지 Claude가 나눈 표인지 밝힌다.
 * 응답이 없거나 형식이 틀리면 규칙 표를 그대로 둔다 — 빈 화면을 만들지 않는다.
 * 자료가 없는 칸은 지우지 않고 `no_data` 빈 칸으로 남긴다.
 */

const INK = "#141310";
const MUTED = "#5B4F3D";
const BODY = "#3A3327";
const RULE = "#DDD4C3";
const ROW_BG = "#EFE7D8";

/** 카드(card.html)의 상태 팔레트 — 확인 초록 · 유력 호박 · 자료 없음 회색 */
const STATUS_INK: Record<ClaimRowStatus, { fg: string; dot: string }> = {
  confirmed: { fg: "#1F6B52", dot: "#1F6B52" },
  likely: { fg: "#94620B", dot: "#94620B" },
  no_data: { fg: "#665E50", dot: "#8A8275" },
};

/** 같은 사건·같은 언어를 화면이 다시 열 때 서버를 두 번 부르지 않는다 */
const CLIENT_TTL_MS = 10 * 60_000;
type ClientRow = { at: number; promise: Promise<ClaimMatrixResponse | null> };
const clientCache = new Map<string, ClientRow>();

function loadMatrix(factsKey: string, body: string): Promise<ClaimMatrixResponse | null> {
  const hit = clientCache.get(factsKey);
  if (hit && Date.now() - hit.at < CLIENT_TTL_MS) return hit.promise;
  const promise = fetch("/api/dossier-claims", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    cache: "no-store",
  })
    .then((res) => (res.ok ? (res.json() as Promise<ClaimMatrixResponse>) : null))
    .catch(() => null);
  clientCache.set(factsKey, { at: Date.now(), promise });
  return promise;
}

function ClaimStatus({ status, lang }: { status: ClaimRowStatus; lang: "ko" | "en" }) {
  const s = STATUS_INK[status];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 text-micro font-semibold"
      style={{ color: s.fg }}
      data-claim-status={status}
    >
      <span aria-hidden className="h-1.5 w-1.5" style={{ background: s.dot }} />
      {CLAIM_ROW_STATUS_LABEL[status][lang]}
    </span>
  );
}

export type DossierClaimMatrixProps = {
  en: boolean;
  item: StackItem;
  verdict: FlashVerdictBundle;
  /** 지구본이 이미 받아 둔 주변 신호(FIRMS·NAVAREA·IODA) — 없으면 null */
  signals?: DossierSignalSet | null;
};

export function DossierClaimMatrix({ en, item, verdict, signals = null }: DossierClaimMatrixProps) {
  const lang: "ko" | "en" = en ? "en" : "ko";

  const rule = useMemo(
    () =>
      buildRuleBasedClaimMatrix({
        item,
        verdict: verdict.info,
        articles: verdict.articles,
        officialDocs: verdict.docs,
        dossierSignals: signals,
        en,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      item.id,
      item.at,
      item.title,
      item.place,
      item.detail,
      item.liveua?.body,
      item.liveua?.bodyKo,
      verdict.info,
      verdict.articles,
      verdict.docs,
      signals,
      en,
    ],
  );

  const facts = useMemo(
    () =>
      buildClaimFacts({
        item,
        verdict: verdict.info,
        articles: verdict.articles,
        officialDocs: verdict.docs,
        dossierSignals: signals,
        en,
        claim: rule.targetClaim.claim,
        context: rule.targetClaim.context,
        axes: rule.rows,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rule, item.id, item.at, item.title, item.place, verdict.articles, verdict.docs, signals, en],
  );

  const factsKey = `${facts.lang}|${facts.eventId}`;
  // 요청 본문은 ref로 둔다 — 같은 사건·같은 언어면 다시 부르지 않는다(캐시가 같은 응답을 준다)
  const factsRef = useRef(facts);
  factsRef.current = facts;
  const [matrix, setMatrix] = useState<ClaimMatrix | null>(null);
  const [state, setState] = useState<"loading" | "claude" | "rule">("loading");

  useEffect(() => {
    let alive = true;
    loadMatrix(factsKey, JSON.stringify(factsRef.current)).then((payload) => {
      if (!alive) return;
      if (payload?.matrix) {
        setMatrix(payload.matrix);
        setState(payload.source === "claude" || payload.source === "cache" ? "claude" : "rule");
      } else {
        setState("rule");
      }
    });
    return () => {
      alive = false;
    };
  }, [factsKey]);

  const shown = matrix ?? rule;
  const source = state === "loading" ? "loading" : state === "claude" ? "claude" : "rule-fallback";
  const tag = claimMatrixSourceTag(source, lang);
  const footnote = claimMatrixFootnote(source, lang);

  return (
    <section
      aria-label={en ? "Issue-by-issue cross-check" : "쟁점별 교차검증"}
      data-dossier-claim-matrix
      data-claim-matrix-source={state}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
          {en ? "Issue-by-issue cross-check" : "쟁점별 교차검증"}
        </h3>
        <span
          className="font-mono text-micro leading-snug"
          style={{ color: MUTED, opacity: 0.62 }}
          data-claim-matrix-source-label
        >
          {tag}
        </span>
      </div>

      {/* 검증 대상 주장 */}
      <div className="mt-1 border-y py-2" style={{ borderColor: RULE }} data-claim-target>
        <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
          {en ? "Claim under check" : "검증 대상 주장"}
        </p>
        <p className="mt-1 font-parchment text-caption leading-relaxed" style={{ color: INK }}>
          {shown.targetClaim.claim}
        </p>
        {shown.targetClaim.context ? (
          <p className="mt-1 text-micro leading-relaxed" style={{ color: MUTED }}>
            {shown.targetClaim.context}
          </p>
        ) : null}
      </div>

      {/* 01~06 쟁점 표 */}
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
          {en ? "What we checked" : "확인한 것"}
        </p>
        <span className="text-micro tabular-nums" style={{ color: MUTED }}>
          {en ? `${shown.rows.length} row(s)` : `${shown.rows.length}칸`}
        </span>
      </div>
      <div
        className="mt-1 hidden gap-x-3 border-y px-1 py-1 text-micro font-semibold sm:grid sm:grid-cols-[minmax(0,1.05fr)_minmax(0,0.75fr)_auto_minmax(0,1.35fr)]"
        style={{ borderColor: RULE, color: MUTED }}
      >
        <span>{en ? "Checked" : "확인한 것"}</span>
        <span>{en ? "Source type" : "출처 유형"}</span>
        <span>{en ? "Status" : "상태"}</span>
        <span>{en ? "What it shows" : "무엇을 보여주나"}</span>
      </div>
      <ul>
        {shown.rows.map((row) => (
          <li
            key={row.n}
            className="border-b px-1 py-2"
            style={{ borderColor: RULE }}
            data-claim-row={row.n}
            data-claim-row-status={row.status}
          >
            <div className="grid gap-x-3 gap-y-1 sm:grid-cols-[minmax(0,1.05fr)_minmax(0,0.75fr)_auto_minmax(0,1.35fr)]">
              <div className="min-w-0">
                <span className="mr-1 font-mono text-micro tabular-nums" style={{ color: MUTED }}>
                  {row.n}
                </span>
                <span className="text-meta font-semibold leading-snug" style={{ color: INK }}>
                  {row.claim}
                </span>
              </div>
              <div className="text-micro leading-snug" style={{ color: MUTED }}>
                {row.sourceType}
              </div>
              <div>
                <ClaimStatus status={row.status} lang={lang} />
              </div>
              <div className="text-micro leading-relaxed" style={{ color: BODY }} data-claim-summary>
                {row.summary}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {/* 다음 확인 지점 */}
      <div className="mt-2 rounded-sm border px-2 py-1.5" style={{ borderColor: RULE, background: ROW_BG }} data-claim-next>
        <p className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: MUTED }}>
          {en ? "Next checks" : "다음 확인 지점"}
        </p>
        <ul className="mt-1 grid gap-1 sm:grid-cols-3">
          {shown.nextChecks.map((check) => (
            <li key={`${check.label}:${check.target}`} className="text-micro leading-snug">
              <span className="font-semibold" style={{ color: INK }}>
                {check.label}
              </span>
              <span className="mt-0.5 block" style={{ color: MUTED }}>
                {check.target}
              </span>
              <span className="block font-mono" style={{ color: MUTED, opacity: 0.85 }}>
                {check.statusText}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* 근거 결론 */}
      <div className="mt-2 border-t-2 pt-1.5" style={{ borderColor: INK }} data-claim-conclusion>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-micro">
          <span className="font-mono font-semibold tabular-nums" style={{ color: STATUS_INK.confirmed.fg }}>
            {CLAIM_ROW_STATUS_LABEL.confirmed[lang]} {shown.conclusion.confirmedCount}
          </span>
          <span style={{ color: MUTED }}>·</span>
          <span className="font-mono font-semibold tabular-nums" style={{ color: STATUS_INK.likely.fg }}>
            {CLAIM_ROW_STATUS_LABEL.likely[lang]} {shown.conclusion.likelyCount}
          </span>
          <span style={{ color: MUTED }}>·</span>
          <span className="font-mono font-semibold tabular-nums" style={{ color: STATUS_INK.no_data.fg }}>
            {CLAIM_ROW_STATUS_LABEL.no_data[lang]} {shown.conclusion.noDataCount}
          </span>
        </div>
        <p className="mt-1 text-micro leading-relaxed" style={{ color: BODY }}>
          {shown.conclusion.summary}
        </p>
      </div>

      {/* 각주 — 규칙 표인지 Claude가 나눈 표인지, 한 줄만. */}
      <p className="mt-1 text-micro leading-snug" style={{ color: MUTED, opacity: 0.72 }} data-claim-matrix-footnote>
        {footnote}
      </p>
    </section>
  );
}
