"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import type { FlashVerdictBundle } from "@/lib/news/flashVerdictFor";
import type { DossierSignalSet } from "@/lib/dossierSignals";
import {
  buildClaimFacts,
  buildRuleBasedClaimMatrix,
  applyPartyGateToClaimMatrix,
  claimMatrixFootnote,
  claimMatrixSourceTag,
  CLAIM_ROW_STATUS_LABEL,
  type ClaimConclusion,
  type ClaimMatrix,
  type ClaimMatrixResponse,
  type ClaimNextCheck,
  type ClaimRowStatus,
} from "@/lib/dossierClaims";

/**
 * 사건 파일의 쟁점별 검증표 — 카니우 공개 검증 카드 형식.
 *
 * 위에서부터: 검증 대상 주장 → 01~06 쟁점 표(확인한 것 · 출처 유형 · 상태 · 무엇을 보여주나)
 * → 다음 확인 지점 → 근거 결론.
 *
 * 카드처럼 **얇은 가로선과 여백**만 쓴다 — 둥근 상자·이중 테두리로 칸을 가두지 않는다.
 * 표의 행과 행 사이는 `#E8E0D1`, 표의 머리·꼬리는 `#DDD4C3` 한 줄이다.
 *
 * 처음 열면 규칙 표를 즉시 보여주고, `/api/dossier-claims`(서버 Claude)가 오면 그 표로 바꾼다.
 * 표 아래 각주 한 줄로만 규칙 표인지 Claude가 나눈 표인지 밝힌다.
 * 응답이 없거나 형식이 틀리면 규칙 표를 그대로 둔다 — 빈 화면을 만들지 않는다.
 * 자료가 없는 칸은 지우지 않고 `no_data` 빈 칸으로 남긴다.
 */

const INK = "#141310";
const BODY = "#3A362E";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";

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

/** 카드의 왼쪽 여백 칸 — 작은 모노 라벨이 본문 옆에 선다 */
function GutterLabel({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="shrink-0 whitespace-pre-line font-mono text-micro uppercase leading-[1.5] tracking-[0.11em] sm:w-[5.25rem]"
      style={{ color: FAINT }}
    >
      {children}
    </p>
  );
}

function ClaimStatus({ status, lang }: { status: ClaimRowStatus; lang: "ko" | "en" }) {
  const s = STATUS_INK[status];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 font-mono text-micro font-semibold leading-snug"
      style={{ color: s.fg }}
      data-claim-status={status}
    >
      <span aria-hidden className="h-[7px] w-[7px] shrink-0" style={{ background: s.dot }} />
      {CLAIM_ROW_STATUS_LABEL[status][lang]}
    </span>
  );
}

export type ClaimMatrixState = {
  shown: ClaimMatrix;
  state: "loading" | "claude" | "rule";
  lang: "ko" | "en";
  tag: string;
  footnote: string;
};

export type UseClaimMatrixArgs = {
  en: boolean;
  item: StackItem;
  verdict: FlashVerdictBundle;
  /** 지구본이 이미 받아 둔 주변 신호(FIRMS·NAVAREA·IODA) — 없으면 null */
  signals?: DossierSignalSet | null;
  /**
   * 표를 열지 않을 때 false. 단신 카드는 6칸 표를 그리지 않으므로 서버(Claude)를 부르지 않는다.
   * 훅은 그대로 돌리고, 요청만 건너뛴다(규칙 표가 그대로 남는다).
   */
  enabled?: boolean;
};

/**
 * 쟁점 표의 값 — 규칙 표를 먼저 만들고, 서버(Claude) 응답이 오면 바꾼다.
 * 표를 그리는 화면이 나뉘어도 같은 요청을 두 번 하지 않도록 훅 하나로 모았다.
 */
export function useClaimMatrix({ en, item, verdict, signals = null, enabled = true }: UseClaimMatrixArgs): ClaimMatrixState {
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
  const [state, setState] = useState<"loading" | "claude" | "rule">(enabled ? "loading" : "rule");

  useEffect(() => {
    if (!enabled) {
      setMatrix(null);
      setState("rule");
      return;
    }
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
  }, [factsKey, enabled]);

  // 당사자 칸을 비워 보낸 응답은 규칙 폴백의 당사자를 그대로 쓴다 — 그 칸만 사라지는 것을 막는다
  // 교전국·당사자 성명만 있는 사건은 확인(confirmed)으로 올리지 않는다(같은 문을 모델 응답에도 건다)
  const shown = matrix
    ? applyPartyGateToClaimMatrix(
        { ...matrix, actors: matrix.actors.length > 0 ? matrix.actors : rule.actors },
        verdict.docs,
        lang,
      )
    : rule;
  const source = state === "loading" ? "loading" : state === "claude" ? "claude" : "rule-fallback";
  return {
    shown,
    state,
    lang,
    tag: claimMatrixSourceTag(source, lang),
    footnote: claimMatrixFootnote(source, lang),
  };
}

/**
 * 검증 대상 주장 — 머리말 구분선 바로 아래에 놓이는 한 줄.
 * 카드처럼 왼쪽 라벨 칸 + 큰 세리프 주장 + 아래 맥락 한 단락.
 */
export function ClaimTargetBand({
  en,
  claim,
  context,
}: {
  en: boolean;
  claim: string;
  context?: string;
}) {
  return (
    <div
      className="flex flex-col gap-2 border-b py-3.5 sm:flex-row sm:gap-6"
      style={{ borderColor: RULE }}
      data-claim-target
    >
      <GutterLabel>{en ? "Claim under\ncheck" : "검증 대상\n주장"}</GutterLabel>
      <div className="min-w-0 flex-1">
        <p className="font-parchment text-[19px] leading-[1.35] sm:text-[23px]" style={{ color: INK }}>
          {claim}
        </p>
        {context ? (
          <p className="mt-2 max-w-[54rem] text-meta leading-relaxed" style={{ color: FAINT }}>
            {context}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * 01~06 쟁점 표 — 얇은 가로선으로만 나눈 네 열.
 * 출처 유형은 카드처럼 작은 테두리 칩 하나, 상태는 색 점 하나로 끝낸다.
 */
export function ClaimMatrixTable({
  en,
  matrix,
  lang,
  source = "rule",
}: {
  en: boolean;
  matrix: ClaimMatrix;
  lang: "ko" | "en";
  /** 표를 어디서 얻었는가 — data 속성으로만 남긴다 */
  source?: "loading" | "claude" | "rule";
}) {
  const cols = "sm:grid-cols-[1.25rem_minmax(0,1.1fr)_minmax(0,0.72fr)_auto_minmax(0,1.3fr)] sm:gap-x-3.5";
  return (
    <section
      aria-label={en ? "Issue-by-issue cross-check" : "쟁점별 교차검증"}
      data-dossier-claim-matrix
      data-claim-matrix-source={source}
    >
      <div className="mt-4 flex items-baseline justify-between gap-2">
        <h3 className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: FAINT }}>
          {en ? "Issue-by-issue cross-check" : "쟁점별 교차검증"}
        </h3>
        <span className="font-mono text-micro tabular-nums leading-snug" style={{ color: FAINT, opacity: 0.7 }}>
          {en ? `${matrix.rows.length} row(s)` : `${matrix.rows.length}칸`}
        </span>
      </div>

      <div
        className={`mt-1.5 hidden border-b pb-1.5 font-mono text-micro uppercase tracking-[0.13em] sm:grid ${cols}`}
        style={{ borderColor: RULE, color: FAINT }}
      >
        <span aria-hidden />
        <span>{en ? "Checked" : "확인한 것"}</span>
        <span>{en ? "Source type" : "출처 유형"}</span>
        <span>{en ? "Status" : "상태"}</span>
        <span>{en ? "What it shows" : "무엇을 보여주나"}</span>
      </div>

      <ul>
        {matrix.rows.map((row) => (
          <li
            key={row.n}
            className={`grid grid-cols-1 gap-y-1.5 border-b py-3.5 sm:grid ${cols}`}
            style={{ borderColor: RULE_ROW }}
            data-claim-row={row.n}
            data-claim-row-status={row.status}
          >
            <span className="hidden font-mono text-micro tabular-nums leading-[1.5] sm:block sm:pt-[3px]" style={{ color: FAINT }}>
              {row.n}
            </span>
            <div className="min-w-0">
              <p className="text-caption font-semibold leading-[1.3] tracking-[-0.01em]" style={{ color: INK }}>
                <span className="mr-1.5 font-mono text-micro font-normal tabular-nums sm:hidden" style={{ color: FAINT }}>
                  {row.n}
                </span>
                {row.claim}
              </p>
            </div>
            <div>
              <span
                className="inline-block font-mono text-micro leading-[1.3] tracking-[0.04em]"
                style={{ border: `1px solid ${RULE}`, borderRadius: 2, padding: "2px 6px", color: BODY }}
              >
                {row.sourceType}
              </span>
            </div>
            <div className="sm:pt-[2px]">
              <ClaimStatus status={row.status} lang={lang} />
            </div>
            <div className="text-meta leading-[1.58]" style={{ color: BODY }} data-claim-summary>
              {row.summary}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * 다음 확인 지점 — 표 아래, 얇은 두 줄 사이의 한 밴드.
 * 왼쪽 라벨 칸 + 세 열. 상자를 두지 않는다.
 */
export function ClaimNextChecks({ en, nextChecks }: { en: boolean; nextChecks: readonly ClaimNextCheck[] }) {
  return (
    <div
      className="flex flex-col gap-2 border-b py-2.5 sm:flex-row sm:items-baseline sm:gap-6"
      style={{ borderColor: RULE }}
      data-claim-next
    >
      <GutterLabel>{en ? "Next checks" : "다음 확인\n지점"}</GutterLabel>
      <ul className="grid min-w-0 flex-1 gap-x-6 gap-y-1.5 sm:grid-cols-3">
        {nextChecks.map((check) => (
          <li key={`${check.label}:${check.target}`} className="text-meta leading-[1.4]" style={{ color: BODY }}>
            {check.label}
            <span className="mt-1 block font-mono text-micro leading-[1.4]" style={{ color: FAINT }}>
              {check.target} · {check.statusText}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * 근거 결론 — 굵은 잉크 한 줄로 표를 닫고, 색을 입힌 개수와 결론 문장을 놓는다.
 */
export function ClaimConclusionBlock({
  en,
  conclusion,
  lang,
}: {
  en: boolean;
  conclusion: ClaimConclusion;
  lang: "ko" | "en";
}) {
  return (
    <div className="flex flex-col gap-2 pt-3 sm:flex-row sm:gap-6" style={{ borderTop: `1.5px solid ${INK}` }} data-claim-conclusion>
      <GutterLabel>{en ? "Conclusion" : "근거\n결론"}</GutterLabel>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 font-mono text-caption">
          <span className="font-semibold tabular-nums" style={{ color: STATUS_INK.confirmed.fg }}>
            {CLAIM_ROW_STATUS_LABEL.confirmed[lang]} {conclusion.confirmedCount}
          </span>
          <span style={{ color: RULE }}>·</span>
          <span className="font-semibold tabular-nums" style={{ color: STATUS_INK.likely.fg }}>
            {CLAIM_ROW_STATUS_LABEL.likely[lang]} {conclusion.likelyCount}
          </span>
          <span style={{ color: RULE }}>·</span>
          <span className="font-semibold tabular-nums" style={{ color: STATUS_INK.no_data.fg }}>
            {CLAIM_ROW_STATUS_LABEL.no_data[lang]} {conclusion.noDataCount}
          </span>
        </div>
        <p className="mt-2 max-w-[54rem] font-parchment text-caption leading-[1.6]" style={{ color: BODY }}>
          {conclusion.summary}
        </p>
      </div>
    </div>
  );
}

export type DossierClaimMatrixProps = {
  en: boolean;
  item: StackItem;
  verdict: FlashVerdictBundle;
  /** 지구본이 이미 받아 둔 주변 신호(FIRMS·NAVAREA·IODA) — 없으면 null */
  signals?: DossierSignalSet | null;
};

/** 네 조각을 카드 순서대로 이어 붙인 기본형 — 표를 한 컴포넌트로 쓸 때. */
export function DossierClaimMatrix({ en, item, verdict, signals = null }: DossierClaimMatrixProps) {
  const { shown, state, lang, footnote } = useClaimMatrix({ en, item, verdict, signals });
  return (
    <div data-claim-matrix-source={state}>
      <ClaimTargetBand en={en} claim={shown.targetClaim.claim} context={shown.targetClaim.context} />
      <ClaimMatrixTable en={en} matrix={shown} lang={lang} source={state} />
      <div className="mt-3">
        <ClaimNextChecks en={en} nextChecks={shown.nextChecks} />
        <ClaimConclusionBlock en={en} conclusion={shown.conclusion} lang={lang} />
      </div>
      <p className="mt-2 text-micro leading-snug" style={{ color: FAINT, opacity: 0.75 }} data-claim-matrix-footnote>
        {footnote}
      </p>
    </div>
  );
}
