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
}: EventShareBarProps) {
  const [done, setDone] = useState<"link" | "bundle" | null>(null);
  const [failed, setFailed] = useState<"link" | "bundle" | null>(null);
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

  const flash = useCallback((kind: "link" | "bundle", ok: boolean) => {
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

  const label = (kind: "link" | "bundle"): string => {
    if (failed === kind) return en ? "Copy failed" : "복사 안 됨";
    if (done === kind) return en ? "Copied" : "복사됨";
    if (kind === "link") return en ? "Copy link" : "링크 복사";
    return en ? "Copy sources" : "출처 묶음 복사";
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5" data-event-share-bar>
      <button
        type="button"
        onClick={() => void copy("link")}
        aria-label={en ? "Copy a link to this event" : "이 사건 링크 복사"}
        className="inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-micro font-semibold"
        style={{ borderColor: border, color: fg }}
      >
        <span aria-hidden className={done === "link" ? "" : "opacity-0"}>
          ✓
        </span>
        {label("link")}
      </button>
      <button
        type="button"
        onClick={() => void copy("bundle")}
        aria-label={en ? "Copy title, time, verdict, link and sources" : "제목·시각·판정·링크·출처를 한 번에 복사"}
        className="inline-flex items-center gap-1 rounded-sm border px-2 py-0.5 text-micro font-semibold"
        style={{ borderColor: border, color: fg }}
      >
        <span aria-hidden className={done === "bundle" ? "" : "opacity-0"}>
          ✓
        </span>
        {label("bundle")}
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {done ? (en ? "Copied" : "복사됨") : failed ? (en ? "Copy failed" : "복사 안 됨") : ""}
      </span>
    </div>
  );
}
