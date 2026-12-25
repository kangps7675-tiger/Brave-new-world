"use client";

import { FlashEvidence } from "@/components/globe/FlashEvidence";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useNewsStreamContext } from "@/components/BottomIntelStack";
import {
  SHEET_ACTION,
  SHEET_ACTION_PRIMARY,
  SHEET_BACK,
  sheetChipClass,
} from "@/components/bottomNewsSheetUi";
import type { NewsInsightSelectionItem } from "@/lib/news/newsInsightTypes";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { getUserAnthropicApiKey } from "@/lib/llm/userAnthropicKey";
import {
  labelForCatalogId,
  type NewsInsightMode,
} from "@/data/newsInsightCatalog";
import type {
  NewsInsightExcerpt,
  NewsInsightMapAction,
  NewsInsightPayload,
} from "@/lib/llm/newsInsightPrompt";

export type { NewsInsightSelectionItem } from "@/lib/news/newsInsightTypes";

export type NewsInsightApplyPayload = {
  layerIds: string[];
  bundleId?: string;
  center?: { lat: number; lng: number };
  altitude?: number;
  calloutTitle: string;
};

type NewsInsightPanelProps = {
  item: NewsInsightSelectionItem;
  mode: NewsInsightMode;
  lang: LabelLanguage;
  onClose: () => void;
  onApplyMap: (payload: NewsInsightApplyPayload) => void;
  /**
   * 하단 뉴스창에서 연 인사이트면 그 목록으로 돌아가는 「← 목록」을 단다(2026-12-25 필성 지시:
   * 하단부에서 누른 창은 무조건 목록으로 돌아갈 수 있어야 한다).
   */
  onBackToList?: () => void;
};

type ApiResponse = Partial<NewsInsightPayload> & {
  ok?: boolean;
  error?: string;
  note?: string;
  mode?: string;
  billing?: string;
};

function formatAge(pubDate: string, lang: LabelLanguage): string {
  const ts = Date.parse(pubDate);
  if (!Number.isFinite(ts)) return "";
  const minutes = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  const en = lang === "en";
  if (minutes < 1) return en ? "just now" : "방금";
  if (minutes < 60) return en ? `${minutes}m ago` : `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return en ? `${hours}h ago` : `${hours}시간 전`;
  return en ? `${Math.floor(hours / 24)}d ago` : `${Math.floor(hours / 24)}일 전`;
}

function ExcerptView({
  excerpt,
  lang,
  activeKey,
  onHighlightClick,
}: {
  excerpt: NewsInsightExcerpt;
  lang: LabelLanguage;
  activeKey: string | null;
  onHighlightClick: (key: string, layerIds: string[], bundleId?: string) => void;
}) {
  const nodes: ReactNode[] = [];
  const sorted = [...excerpt.highlights].sort((a, b) => a.start - b.start);
  let cursor = 0;
  sorted.forEach((h, i) => {
    if (h.start > cursor) {
      nodes.push(
        <span key={`t-${cursor}`}>{excerpt.text.slice(cursor, h.start)}</span>,
      );
    }
    const key = `${h.start}-${h.end}-${i}`;
    const active = activeKey === key;
    nodes.push(
      <button
        key={key}
        type="button"
        onClick={() => onHighlightClick(key, h.layerIds, h.bundleId)}
        className={`rounded px-0.5 transition ${
          active
            ? "bg-amber-300/35 text-white ring-1 ring-amber-300/60"
            : "bg-amber-300/15 text-amber-50 underline decoration-amber-300/50 underline-offset-2 hover:bg-amber-300/25"
        }`}
        title={
          lang === "en"
            ? "Show related map layers"
            : "관련 지도 레이어 보기"
        }
      >
        {excerpt.text.slice(h.start, h.end)}
      </button>,
    );
    cursor = h.end;
  });
  if (cursor < excerpt.text.length) {
    nodes.push(<span key={`t-end`}>{excerpt.text.slice(cursor)}</span>);
  }
  return (
    <p className="whitespace-pre-wrap text-sm leading-6 text-white/80">{nodes}</p>
  );
}

function chipLabel(
  layerIds: string[],
  bundleId: string | undefined,
  lang: LabelLanguage,
): string[] {
  const L = lang === "en" ? "en" : "ko";
  if (bundleId) return [labelForCatalogId(bundleId, L)];
  return layerIds.map((id) => labelForCatalogId(id, L));
}

export function NewsInsightPanel({
  item,
  mode,
  lang,
  onClose,
  onApplyMap,
  onBackToList,
}: NewsInsightPanelProps) {
  const en = lang === "en";
  const article = item.article;
  const { localizedTitle, localizedSummary, payload: streamPayload } = useNewsStreamContext();
  // 근거 창이 같은 사건의 다른 기사를 찾는 후보(속보 데스크와 같은 구성)
  const evidencePool = useMemo(
    () =>
      [
        ...(streamPayload?.hero ? [streamPayload.hero] : []),
        ...(streamPayload?.flashHeroes ?? []),
        ...(streamPayload?.verified ?? []),
        ...(streamPayload?.stateMedia ?? []),
      ],
    [streamPayload],
  );
  // 한글 모드: 스트림 로컬라이즈(서버+클라이언트)를 우선 — raw EN displayTitle 고착 방지
  const title = en
    ? (item.displayTitle ?? article.title)
    : localizedTitle(article);
  const summary = en
    ? (item.displaySummary ?? article.summary)
    : (localizedSummary(article) ?? item.displaySummary ?? article.summary);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<NewsInsightPayload | null>(null);
  const [activeHighlight, setActiveHighlight] = useState<string | null>(null);
  const [selectedAction, setSelectedAction] = useState<NewsInsightMapAction | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    const ac = new AbortController();
    setLoading(true);
    setError(null);
    setPayload(null);
    setActiveHighlight(null);
    setSelectedAction(null);

    const userKey = getUserAnthropicApiKey();
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    if (userKey) headers["x-anthropic-api-key"] = userKey;

    void (async () => {
      try {
        const res = await fetch("/api/claude/news-insight", {
          method: "POST",
          cache: "no-store",
          headers,
          signal: ac.signal,
          body: JSON.stringify({
            url: article.link,
            title,
            source: article.source,
            publishedAt: article.pubDate,
            bodyOrSnippet: summary ?? article.summary ?? null,
            mode,
            lang: en ? "en" : "ko",
          }),
        });
        const data = (await res.json()) as ApiResponse;
        if (cancelled) return;
        const next: NewsInsightPayload = {
          excerpts: Array.isArray(data.excerpts) ? data.excerpts : [],
          insight: typeof data.insight === "string" ? data.insight : "",
          mapActions: Array.isArray(data.mapActions) ? data.mapActions : [],
        };
        if (!next.excerpts.length && (summary || title)) {
          next.excerpts = [
            {
              text: (summary || title).slice(0, 220),
              highlights: [],
            },
          ];
        }
        setPayload(next);
        if (next.mapActions[0]) setSelectedAction(next.mapActions[0]);
        if (!res.ok && data.error) setError(data.error);
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        setError(
          en ? "Could not load insight." : "인사이트를 불러오지 못했습니다.",
        );
        setPayload({
          excerpts: [
            {
              text: (summary || title).slice(0, 220),
              highlights: [],
            },
          ],
          insight: en
            ? "Insight unavailable. The excerpt and source link remain available."
            : "인사이트를 가져오지 못했습니다. 발췌와 원문 링크는 확인할 수 있습니다.",
          mapActions: [],
        });
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      ac.abort();
    };
  }, [article.link, article.source, article.pubDate, article.summary, title, summary, mode, en]);

  const previewChips = useMemo(() => {
    if (!selectedAction) return [] as string[];
    return chipLabel(selectedAction.layerIds, selectedAction.bundleId, lang);
  }, [selectedAction, lang]);

  const otherActions = payload?.mapActions ?? [];

  const handleShowOnMap = () => {
    if (!selectedAction) return;
    onApplyMap({
      layerIds: selectedAction.layerIds,
      bundleId: selectedAction.bundleId,
      center: selectedAction.center,
      altitude: selectedAction.altitude,
      calloutTitle: title.slice(0, 80),
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 text-white/80" data-news-insight-panel>
      <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3">
        <div className="min-w-0">
          {onBackToList ? (
            <button
              type="button"
              onClick={onBackToList}
              className={`mb-2 ${SHEET_BACK}`}
              data-news-insight-back
              aria-label={en ? "Back to the news list" : "뉴스 목록으로 돌아가기"}
            >
              {en ? "← List" : "← 목록"}
            </button>
          ) : null}
          <p className="text-micro font-medium text-amber-200/80">
            {en ? "News insight" : "뉴스 인사이트"}
          </p>
          <h2 className="mt-1 font-news-headline text-base font-semibold leading-snug text-white">
            {title}
          </h2>
          <p className="mt-1 text-meta text-white/55">
            {article.source}
            {article.pubDate ? ` · ${formatAge(article.pubDate, lang)}` : ""}
          </p>
          <a
            href={article.link}
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-2 ${SHEET_ACTION}`}
          >
            {en ? "Open original ↗" : "원문 보기 ↗"}
          </a>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-md border border-white/15 px-2.5 py-1 text-meta text-white/70 transition hover:border-white/30 hover:text-white focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-300/60"
          aria-label={en ? "Close" : "닫기"}
        >
          {en ? "Close" : "닫기"}
        </button>
      </div>

      <section className="space-y-2">
        <h3 className="text-micro font-semibold text-white/40">
          {en ? "Excerpt" : "발췌"}
        </h3>
        {loading && !payload ? (
          <div className="space-y-2" aria-busy>
            <div className="h-4 animate-pulse rounded bg-white/10" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-white/5" />
          </div>
        ) : (
          (payload?.excerpts ?? []).map((ex, i) => (
            <ExcerptView
              key={`ex-${i}`}
              excerpt={ex}
              lang={lang}
              activeKey={activeHighlight}
              onHighlightClick={(key, layerIds, bundleId) => {
                setActiveHighlight(key);
                setSelectedAction({ layerIds, bundleId });
              }}
            />
          ))
        )}
      </section>

      <section className="space-y-2 border-y border-white/10 py-3">
        <h3 className="text-micro font-semibold text-white/40">
          {en ? "Insight" : "인사이트"}
        </h3>
        {loading ? (
          <div className="space-y-2" aria-busy>
            <div className="h-3 animate-pulse rounded bg-white/10" />
            <div className="h-3 w-[92%] animate-pulse rounded bg-white/5" />
            <div className="h-3 w-[80%] animate-pulse rounded bg-white/5" />
          </div>
        ) : (
          <p className="whitespace-pre-wrap text-sm leading-6 text-white/85">
            {payload?.insight ||
              (en
                ? "No insight yet."
                : "인사이트가 아직 없습니다.")}
          </p>
        )}
        {error ? (
          <p className="text-meta text-rose-200">{error}</p>
        ) : null}
      </section>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!selectedAction}
            onClick={handleShowOnMap}
            className={`${SHEET_ACTION_PRIMARY} px-3 py-1 text-caption disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {en ? "Show on map" : "지도에서 보기"}
          </button>
          {previewChips.map((c) => (
            <span
              key={c}
              className="rounded-full border border-white/15 px-2 py-0.5 text-micro text-white/70"
            >
              {c}
            </span>
          ))}
        </div>
        {otherActions.length > 1 ? (
          <div className="flex flex-wrap gap-1.5 pt-1">
            <span className="w-full text-micro text-white/40">
              {en ? "Other highlights" : "같은 기사 다른 하이라이트"}
            </span>
            {otherActions.map((a, i) => {
              const labels = chipLabel(a.layerIds, a.bundleId, lang);
              const selected =
                selectedAction === a ||
                (selectedAction?.bundleId &&
                  selectedAction.bundleId === a.bundleId);
              return (
                <button
                  key={`act-${i}`}
                  type="button"
                  onClick={() => setSelectedAction(a)}
                  className={sheetChipClass(Boolean(selected))}
                >
                  {labels[0] ?? `Map ${i + 1}`}
                </button>
              );
            })}
          </div>
        ) : null}
      </section>

      {mode === "conflict" ? (
        // 정세 기사: 기사에서 출발해 사진·싱크탱크·공식 원문까지 내려가는 근거 창(속보 데스크와 같은 구성).
        // 속보 데스크는 양피지 위라 근거 창이 양피지 색을 쓴다. 여기서는 먹색 창 안이라 news-evidence-dark로 어둡게 읽는다.
        <div className="news-evidence-dark border-t border-white/10 pt-3" data-news-evidence>
          <FlashEvidence
            key={article.id}
            en={en}
            text={`${article.title}. ${title}. ${article.summary ?? ""}`}
            at={Number.isFinite(Date.parse(article.pubDate)) ? Date.parse(article.pubDate) : Date.now()}
            ownUrl={article.link}
            newsPool={evidencePool}
          />
        </div>
      ) : null}
    </div>
  );
}
