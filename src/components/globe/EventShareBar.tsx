"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OfficialDocMeta } from "@/data/officialDocs";
import type { RelatedArticle } from "@/lib/officialDocs/match";
import type { FlashVerdict } from "@/lib/news/flashVerdict";
import type { CitationSource } from "@/lib/citationBundle";
import { buildCitationBundle } from "@/lib/citationBundle";
import { buildPermalinkEvent } from "@/lib/eventPermalink/model";
import { eventPermalinkUrl } from "@/lib/eventPermalink/permalink";

export type EventShareBarProps = {
  /** 스택·사건 파일의 id. 링크는 `/e/{id}`로 만든다 */
  eventId: string;
  title: string;
  /** 사건 시각 epoch ms */
  at: number | null;
  verdict: FlashVerdict;
  independentCount?: number;
  sourceNames?: readonly string[];
  place?: string | null;
  /** 그 사건을 처음 올린 곳 (Liveuamap·UKMTO·원 게시물) */
  originLabel?: string | null;
  originUrl?: string | null;
  /** 같은 사건을 다룬 기사 — 인용 묶음의 번호가 된다 */
  articles?: readonly RelatedArticle[];
  /** 붙은 정부 1차 문서 */
  docs?: readonly OfficialDocMeta[];
  /**
   * 이미 골라 둔 출처 목록(공유 페이지). 주면 articles·docs보다 이걸 쓴다 —
   * 화면에 보이는 목록과 복사되는 목록이 같아야 한다.
   */
  sources?: readonly CitationSource[];
  /** 링크를 미리 알고 있으면 넘긴다(서버에서 렌더한 공유 페이지). 없으면 현재 오리진 */
  url?: string | null;
  en?: boolean;
  /** 양피지 위(밝은 종이) / 지구본 위(어두운 패널) — 대비만 바꾼다 */
  tone?: "paper" | "dark";
  /**
   * 사건 파일 머리말의 대표 줄 — 「링크 복사 · X 공유 · 카드 저장」을 한 번에.
   * 링크를 퍼뜨리는 일이 먼저 눈에 띄어야 해서 X 공유와 카드 저장을 여기서 같이 그린다.
   */
  primary?: boolean;
};

const INK = "#141310";
const PAPER = "#F5EFE4";

/**
 * 사건 공유 줄 — 「링크 복사」와 「출처 묶음 복사」 두 버튼.
 *
 * 링크는 `/e/{id}` 하나다(`?event=` 임시 파라미터를 붙이지 않는다 — 그건 화면 상태이고,
 * 받는 사람에게는 사건 자체가 중요하다. 지구본은 `?event=`를 받으면 그 사건의 사건 파일을
 * 바로 열지만(`lib/eventDeeplink`), 주소로 남길 값은 여전히 `/e/{id}`다). 출처 묶음은
 * 기자·OSINT가 그대로 붙일 수 있게
 * 제목·시각·판정·링크·출처를 한 번에 복사한다(`lib/citationBundle`).
 *
 * 복사 실패(권한·구형 브라우저)면 Web Share로 넘어간다. 그마저 없으면 조용히 실패하지 않고
 * 「복사 안 됨」을 보여 준다.
 */
export function EventShareBar({
  eventId,
  title,
  at,
  verdict,
  independentCount = 0,
  sourceNames = [],
  place = null,
  originLabel = null,
  originUrl = null,
  articles = [],
  docs = [],
  sources = [],
  url = null,
  en = false,
  tone = "paper",
  primary = false,
}: EventShareBarProps) {
  const [done, setDone] = useState<"link" | "bundle" | "card" | null>(null);
  const [failed, setFailed] = useState<"link" | "bundle" | "card" | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const permalink = useMemo(() => {
    if (url && /^https?:\/\//i.test(url)) return url;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return eventPermalinkUrl(eventId, origin);
  }, [eventId, url]);

  const bundle = useMemo(() => {
    const base = {
      title,
      at,
      verdict,
      independentCount,
      place,
      url: permalink,
    };
    const citation =
      sources.length > 0
        ? { ...base, sources }
        : buildPermalinkEvent({
            id: eventId,
            ...base,
            sourceNames,
            originLabel,
            originUrl,
            articles,
            docs,
          }).citation;
    return buildCitationBundle(citation, { lang: en ? "en" : "ko", format: "markdown" });
  }, [
    articles,
    at,
    docs,
    en,
    eventId,
    independentCount,
    originLabel,
    originUrl,
    permalink,
    place,
    sourceNames,
    sources,
    title,
    verdict,
  ]);

  /** 이 사건 한 장 요약 카드(PNG) — `/api/og/event`가 `/e/{id}`의 og:image와 같은 카드를 그린다 */
  const cardUrl = useMemo(() => {
    const q = new URLSearchParams();
    q.set("t", title);
    q.set("v", verdict);
    if (at != null && Number.isFinite(at)) q.set("at", String(at));
    if (place) q.set("p", place);
    q.set("n", String(Math.max(independentCount, sourceNames.length)));
    q.set("lang", en ? "en" : "ko");
    return `/api/og/event?${q.toString()}`;
  }, [at, en, independentCount, place, sourceNames.length, title, verdict]);

  /** X(트위터) 공유 — 제목과 사건 링크를 미리 채운 작성 창을 새 탭으로 연다 */
  const shareX = useMemo(() => {
    const q = new URLSearchParams();
    q.set("text", title);
    q.set("url", permalink);
    return `https://x.com/intent/tweet?${q.toString()}`;
  }, [permalink, title]);

  const flash = useCallback((kind: "link" | "bundle" | "card", ok: boolean) => {
    if (ok) {
      setDone(kind);
      setFailed(null);
    } else {
      setFailed(kind);
      setDone(null);
    }
    if (timerRef.current != null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setDone(null);
      setFailed(null);
    }, 2200);
  }, []);

  /** 카드 저장 — 같은 그림을 파일로 내려받는다. 받아 오지 못하면 조용히 실패 표시만 */
  const downloadCard = useCallback(async () => {
    const name = `crosscheckglobe-${eventId.replace(/[^a-zA-Z0-9._-]+/g, "-").slice(0, 80) || "event"}.png`;
    try {
      const res = await fetch(cardUrl, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
      flash("card", true);
    } catch {
      flash("card", false);
    }
  }, [cardUrl, eventId, flash]);

  const copy = useCallback(
    async (kind: "link" | "bundle") => {
      const text = kind === "link" ? permalink : bundle;
      try {
        await navigator.clipboard.writeText(text);
        flash(kind, true);
        return;
      } catch {
        /* 권한 거부·비보안 컨텍스트 → 공유 시트 */
      }
      try {
        if (navigator.share) {
          await navigator.share(kind === "link" ? { title, url: permalink } : { title, text });
          flash(kind, true);
          return;
        }
      } catch {
        /* 사용자가 취소했을 수도 있다 — 실패로 단정하지 않는다 */
      }
      flash(kind, false);
    },
    [bundle, flash, permalink, title],
  );

  const paper = tone === "paper";
  const border = paper ? INK : "rgba(245,239,228,0.5)";
  const fg = paper ? INK : PAPER;

  const label = (kind: "link" | "bundle" | "card"): string => {
    if (failed === kind) return en ? "Copy failed" : "복사 안 됨";
    if (done === kind) return en ? "Copied" : "복사됨";
    if (kind === "link") return en ? "Copy link" : "링크 복사";
    if (kind === "card") return en ? "Save card" : "카드 저장";
    return en ? "Copy sources" : "출처 묶음 복사";
  };
  /** 머리말 대표 줄은 손가락이 가도록 한 단계 크게 — 그 아래(각주 줄)는 지금 결을 유지한다 */
  const btn = primary
    ? "inline-flex items-center gap-1 rounded-sm border px-2.5 py-1 text-micro font-bold [@media(pointer:coarse)]:min-h-11"
    : "inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-micro font-semibold [@media(pointer:coarse)]:min-h-11";

  return (
    <div
      className="flex flex-wrap items-center gap-1.5"
      data-event-share-bar
      data-event-share-primary={primary ? "1" : undefined}
    >
      <button
        type="button"
        onClick={() => void copy("link")}
        aria-label={en ? "Copy a link to this event" : "이 사건 링크 복사"}
        className={btn}
        style={{ borderColor: border, color: fg }}
      >
        <span aria-hidden className={done === "link" ? "" : "opacity-0"}>
          ✓
        </span>
        {label("link")}
      </button>
      {primary ? (
        <a
          href={shareX}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={en ? "Share this event on X" : "이 사건을 X에 공유"}
          className={btn}
          style={{ borderColor: border, color: fg }}
          data-share-x
        >
          <span className="font-mono font-bold" aria-hidden>
            X
          </span>
          {en ? "Share" : "X 공유"}
        </a>
      ) : null}
      {primary ? (
        <button
          type="button"
          onClick={() => void downloadCard()}
          aria-label={en ? "Save this event as a card image" : "이 사건 카드 이미지 저장"}
          className={btn}
          style={{ borderColor: border, color: fg }}
          data-save-card
        >
          <span aria-hidden className={done === "card" ? "" : "opacity-0"}>
            ✓
          </span>
          {failed === "card" ? (en ? "Save failed" : "저장 실패") : done === "card" ? (en ? "Saved" : "저장됨") : label("card")}
        </button>
      ) : null}
      {primary ? null : (
        <button
          type="button"
          onClick={() => void copy("bundle")}
          aria-label={en ? "Copy title, time, verdict, link and sources" : "제목·시각·판정·링크·출처를 한 번에 복사"}
          className={btn}
          style={{ borderColor: border, color: fg }}
        >
          <span aria-hidden className={done === "bundle" ? "" : "opacity-0"}>
            ✓
          </span>
          {label("bundle")}
        </button>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {done === "card"
          ? en
            ? "Card saved"
            : "카드 저장됨"
          : failed === "card"
            ? en
              ? "Card save failed"
              : "카드 저장 실패"
            : done
              ? en
                ? "Copied"
                : "복사됨"
              : failed
                ? en
                  ? "Copy failed"
                  : "복사 안 됨"
                : ""}
      </span>
    </div>
  );
}
