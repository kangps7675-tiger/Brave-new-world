"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ARTICLE_CITATION_KIND_LABEL,
  ARTICLE_CITATION_KIND_ORDER,
  type ArticleCitation,
  type CitationKind,
} from "@/lib/citations/extractArticleCitations";

/**
 * 기사 본문에 인용된 외부 자료 목록 — 1차 원문 · 기관지/싱크탱크 · 인용 보도.
 *
 * 독립 컴포넌트다. 다른 화면(예: 속보 노트·보고서 모달)에 한 줄로 꽂아 쓴다.
 *
 *   <CitedReferencesList articleUrl={item.link} />
 *
 * - **자동 조회 없음**: 마운트·목록 표시 때 fetch 하지 않는다. 기본 상태는 `idle` 이고
 *   「본문 인용 보기」 단추를 눌렀을 때만 기사 한 건을 `/api/article-citations` 로 부른다.
 *   부모가 이미 결과를 갖고 있으면 `status`·`citations` 를 넘겨 제어 모드로 쓴다.
 * - 표시 순서: `[1차 원문]` → `[기관지·싱크탱크]` → `[인용 보도]`. 각 링크는 새 탭 + rel="noopener noreferrer".
 * - 실패는 숨기지 않는다: `blocked`(유료벽·차단), `unavailable`(일시 장애), `empty`(외부 인용 없음)를
 *   각자 문구로 밝히고 「원문에서 확인」 링크를 함께 준다.
 * - 없는 인용을 지어내지 않는다 — 서버 응답에 온 목록만 그린다.
 */

export type CitedReferencesStatus = "idle" | "loading" | "ready" | "blocked" | "unavailable" | "empty";

export const CITED_REFS_IDLE_MESSAGE = "기사 본문에 링크된 공식 문서와 보도, 기관지·싱크탱크 글을 찾아옵니다.";
export const CITED_REFS_LOADING_MESSAGE = "본문에서 인용 자료를 찾는 중…";
export const CITED_REFS_BLOCKED_MESSAGE = "유료벽·차단으로 본문 인용을 못 가져왔어요 — 원문에서 확인";
export const CITED_REFS_UNAVAILABLE_MESSAGE = "본문을 불러오지 못했어요 — 잠시 후 다시 시도하거나 원문에서 확인";
export const CITED_REFS_EMPTY_MESSAGE = "본문에서 외부 인용 링크를 찾지 못했어요";

export type CitedReferencesListProps = {
  /** 기사 원문 주소 — 「원문에서 확인」 링크와 단건 조회에 쓴다 */
  articleUrl: string;
  /** 부모가 이미 갖고 있는 인용 목록(제어 모드). */
  citations?: ArticleCitation[];
  /** 부모가 관리하는 상태(제어 모드). */
  status?: CitedReferencesStatus;
  /** 단추 클릭 시 부모가 조회하도록 넘길 때. 없으면 컴포넌트가 단건만 직접 조회한다 */
  onFetch?: (articleUrl: string) => void | Promise<void>;
  /** 마운트 시 자동 조회 — 기본 false. 목록·프리페치에서 부르지 않는다 */
  autoLoad?: boolean;
  className?: string;
};

type ApiResult = { status?: unknown; citations?: unknown };

function isKind(value: unknown): value is CitationKind {
  return value === "primary" || value === "analysis" || value === "reporting";
}

function toCitations(raw: unknown): ArticleCitation[] {
  if (!Array.isArray(raw)) return [];
  const out: ArticleCitation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.url !== "string" || !/^https?:\/\//i.test(row.url)) continue;
    if (!isKind(row.kind)) continue;
    const host = typeof row.host === "string" ? row.host : "";
    const citation: ArticleCitation = {
      url: row.url,
      host,
      kind: row.kind,
      title: typeof row.title === "string" && row.title ? row.title : host || row.url,
      isPdf: row.isPdf === true,
    };
    if (typeof row.snippet === "string" && row.snippet) citation.snippet = row.snippet;
    out.push(citation);
  }
  return out;
}

/** primary → analysis → reporting 순서로 안정 정렬 */
function orderCitations(citations: readonly ArticleCitation[]): ArticleCitation[] {
  return citations
    .map((citation, index) => ({ citation, index }))
    .sort(
      (a, b) =>
        ARTICLE_CITATION_KIND_ORDER.indexOf(a.citation.kind) - ARTICLE_CITATION_KIND_ORDER.indexOf(b.citation.kind) ||
        a.index - b.index,
    )
    .map(({ citation }) => citation);
}

export function CitedReferencesList({
  articleUrl,
  citations: citationsProp,
  status: statusProp,
  onFetch,
  autoLoad = false,
  className = "",
}: CitedReferencesListProps) {
  const [internalStatus, setInternalStatus] = useState<CitedReferencesStatus>("idle");
  const [internalCitations, setInternalCitations] = useState<ArticleCitation[]>([]);
  const loadingRef = useRef(false);

  const controlled = statusProp !== undefined || citationsProp !== undefined;
  const status: CitedReferencesStatus =
    statusProp ?? (citationsProp !== undefined ? (citationsProp.length > 0 ? "ready" : "empty") : internalStatus);
  const citations = citationsProp ?? internalCitations;
  const canLoad = onFetch !== undefined || !controlled;
  const hasHttpArticleUrl = /^https?:\/\//i.test(articleUrl ?? "");

  const load = useCallback(async (): Promise<void> => {
    if (onFetch) {
      await onFetch(articleUrl);
      return;
    }
    if (controlled) return;
    if (loadingRef.current) return;
    loadingRef.current = true;
    setInternalStatus("loading");
    try {
      const res = await fetch(`/api/article-citations?url=${encodeURIComponent(articleUrl)}`, {
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
      if (!res.ok) {
        setInternalCitations([]);
        setInternalStatus("unavailable");
        return;
      }
      const data = (await res.json()) as ApiResult;
      const list = toCitations(data.citations);
      setInternalCitations(list);
      if (data.status === "blocked") setInternalStatus("blocked");
      else if (data.status === "ok") setInternalStatus(list.length > 0 ? "ready" : "empty");
      else setInternalStatus("unavailable");
    } catch {
      setInternalCitations([]);
      setInternalStatus("unavailable");
    } finally {
      loadingRef.current = false;
    }
  }, [articleUrl, controlled, onFetch]);

  // autoLoad 는 기본 false — 명시적으로 true 를 넘길 때만 마운트 후 한 번 조회한다
  useEffect(() => {
    if (!autoLoad || controlled) return;
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLoad]);

  const ordered = orderCitations(citations);
  const showEmpty = status === "empty" || (status === "ready" && ordered.length === 0);
  const displayStatus: CitedReferencesStatus = showEmpty ? "empty" : status;

  return (
    <section
      aria-label="본문 인용 자료"
      data-cited-ref-status={displayStatus}
      className={`border border-white/10 bg-slate-950/70 p-3 ${className}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-mono text-micro uppercase tracking-[0.12em] text-emerald-300/80">CITED REFERENCES</h3>
        <span className="text-micro text-slate-400">본문 인용 자료</span>
      </div>

      {status === "idle" && (
        <div className="mt-2 space-y-2">
          <p className="text-caption text-slate-300">{CITED_REFS_IDLE_MESSAGE}</p>
          {canLoad && (
            <button
              type="button"
              onClick={() => void load()}
              className="border border-emerald-400/40 bg-emerald-400/10 px-2 py-1 font-mono text-micro text-emerald-200 hover:bg-emerald-400/20"
            >
              본문 인용 보기
            </button>
          )}
        </div>
      )}

      {status === "loading" && (
        <p role="status" className="mt-2 text-caption text-slate-300">
          {CITED_REFS_LOADING_MESSAGE}
        </p>
      )}

      {status === "blocked" && (
        <div className="mt-2 space-y-2">
          <p className="text-caption text-amber-200">{CITED_REFS_BLOCKED_MESSAGE}</p>
          <div className="flex flex-wrap items-center gap-2">
            {hasHttpArticleUrl && (
              <a
                href={articleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-micro text-sky-300 underline decoration-sky-300/40 hover:text-sky-200"
              >
                원문에서 확인 ↗
              </a>
            )}
            {canLoad && (
              <button
                type="button"
                onClick={() => void load()}
                className="border border-white/15 px-2 py-1 font-mono text-micro text-slate-300 hover:bg-white/5"
              >
                다시 시도
              </button>
            )}
          </div>
        </div>
      )}

      {status === "unavailable" && (
        <div className="mt-2 space-y-2">
          <p className="text-caption text-slate-300">{CITED_REFS_UNAVAILABLE_MESSAGE}</p>
          <div className="flex flex-wrap items-center gap-2">
            {hasHttpArticleUrl && (
              <a
                href={articleUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-micro text-sky-300 underline decoration-sky-300/40 hover:text-sky-200"
              >
                원문에서 확인 ↗
              </a>
            )}
            {canLoad && (
              <button
                type="button"
                onClick={() => void load()}
                className="border border-white/15 px-2 py-1 font-mono text-micro text-slate-300 hover:bg-white/5"
              >
                다시 시도
              </button>
            )}
          </div>
        </div>
      )}

      {showEmpty && (
        <div className="mt-2 space-y-2">
          <p className="text-caption text-slate-300">{CITED_REFS_EMPTY_MESSAGE}</p>
          {hasHttpArticleUrl && (
            <a
              href={articleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-micro text-sky-300 underline decoration-sky-300/40 hover:text-sky-200"
            >
              원문에서 확인 ↗
            </a>
          )}
        </div>
      )}

      {status === "ready" && ordered.length > 0 && (
        <ul className="mt-2 space-y-2">
          {ordered.map((citation) => (
            <li key={citation.url} data-citation-kind={citation.kind} className="border-l border-white/10 pl-2">
              <a
                href={citation.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block hover:bg-white/5"
                title={citation.url}
              >
                <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="font-mono text-micro text-emerald-300/90">
                    {ARTICLE_CITATION_KIND_LABEL[citation.kind]}
                  </span>
                  <span className="text-caption text-slate-100">{citation.title}</span>
                  {citation.isPdf && (
                    <span className="border border-rose-400/50 px-1 font-mono text-micro text-rose-300">PDF</span>
                  )}
                </span>
                <span className="block font-mono text-micro text-slate-400">{citation.host}</span>
                {citation.snippet && <span className="block text-micro text-slate-400">{citation.snippet}</span>}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
