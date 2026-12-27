"use client";

import { useEffect, useState, type ReactNode, type RefObject } from "react";
import {
  DOSSIER_SIDE,
  cancelPendingDossierSideRelease,
  scheduleDossierSideRelease,
  useDossierSide,
} from "@/lib/dossierSideMotion";
import { zc } from "@/lib/uiStack";

/**
 * 「옆으로 열기」 사건 파일 틀 — 화면 오른쪽에서 밀려 들어오고, 왼쪽은 지도가 그대로 보인다.
 * 하단 속보창에서 좌표 있는 기사를 열 때만 쓴다(lib/dossierSideMotion).
 *
 * 렌더를 아끼는 순서:
 *  1. 처음에는 제목·출처만 있는 껍데기(`shell`)를 그리고, 창은 transform 하나로 들어온다.
 *     contain으로 창 안 레이아웃이 바깥(지도·대시보드)으로 번지지 않게 막는다.
 *  2. 창이 다 들어오고(animationend) 지도가 착지하면(저장소 landed) 다음 빈틈에 본문(`children`)을 한 번 그린다.
 *     비행 프레임과 사건 파일 본문의 첫 렌더가 겹치지 않게 하려는 것이다.
 *  3. 다 들어오면 애니메이션 클래스를 떼서 합성 층을 내려놓는다.
 * 착지·밀림 신호를 못 받아도 DOSSIER_SIDE.readyCapMs 안에 본문을 그린다.
 *
 * 창이 사라지면 지도 여백을 거둔다(저장소가 대시보드의 손을 부른다).
 */
export function DossierSideFrame({
  rootRef,
  widthPx,
  en,
  shell,
  children,
}: {
  rootRef: RefObject<HTMLDivElement>;
  widthPx: number;
  en: boolean;
  /** 본문을 그리기 전 잠깐 보이는 가벼운 머리 — 제목·출처·닫기 */
  shell: ReactNode;
  children: ReactNode;
}) {
  const side = useDossierSide();
  const [slideDone, setSlideDone] = useState(false);
  const [capped, setCapped] = useState(false);
  const [bodyReady, setBodyReady] = useState(false);

  // 창이 붙어 있는 동안은 지도 여백을 쥐고, 떨어지면 거둔다
  useEffect(() => {
    cancelPendingDossierSideRelease();
    return () => scheduleDossierSideRelease();
  }, []);

  // 신호를 못 받아도 본문은 그린다
  useEffect(() => {
    const id = window.setTimeout(() => setCapped(true), DOSSIER_SIDE.readyCapMs);
    return () => window.clearTimeout(id);
  }, []);

  const landed = side.landed || !side.active;
  const readyNow = (slideDone && landed) || capped;

  // 착지한 프레임(펄스·록온 틱)이 먼저 그려지게 한 박자 쉬고 본문을 붙인다
  useEffect(() => {
    if (!readyNow || bodyReady) return;
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(() => setBodyReady(true), { timeout: 180 });
      return () => w.cancelIdleCallback?.(id);
    }
    const id = window.setTimeout(() => setBodyReady(true), 32);
    return () => window.clearTimeout(id);
  }, [readyNow, bodyReady]);

  const width = widthPx + DOSSIER_SIDE.gutterPx * 2;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      className={`pointer-events-auto fixed inset-y-0 right-0 flex items-stretch pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] outline-none ${zc("alert")}`}
      style={{ width, maxWidth: "100vw", padding: DOSSIER_SIDE.gutterPx }}
      role="dialog"
      aria-modal="false"
      aria-label={en ? "Event briefing" : "사건 브리핑"}
      data-desk-briefing
      data-dossier-side
      data-dossier-body={bodyReady ? "ready" : "shell"}
    >
      <div
        className={`${slideDone ? "" : "dossier-side-in"} flex h-full min-h-0 w-full flex-col overflow-hidden border border-cv-paperLine bg-cv-paper shadow-[-18px_0_48px_rgba(0,0,0,0.45)] [contain:layout_paint_style]`}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) setSlideDone(true);
        }}
      >
        {bodyReady ? children : shell}
      </div>
    </div>
  );
}

/** 본문 전에 보이는 머리 — 무거운 계산 없이 이미 있는 글자만 쓴다 */
export function DossierSideShell({
  en,
  title,
  meta,
  onClose,
}: {
  en: boolean;
  title: string;
  meta: string | null;
  onClose: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col px-4 pt-3 sm:px-8 sm:pt-4" data-dossier-shell>
      <div className="flex items-start justify-between gap-3 border-b border-cv-paperLine pb-2.5">
        <div className="min-w-0">
          <p className="font-mono text-micro uppercase tracking-[0.12em] text-cv-ink2">
            {en ? "Case file" : "사건 파일"}
          </p>
          <h2 className="mt-1 text-[25px] font-bold leading-tight text-cv-ink sm:text-[30px]">{title}</h2>
          {meta ? <p className="mt-1.5 font-mono text-micro text-cv-ink2">{meta}</p> : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center text-[18px] leading-none text-cv-ink2 transition-colors hover:text-cv-ink"
          aria-label={en ? "Close case file" : "사건 파일 닫기"}
        >
          ×
        </button>
      </div>
      {/* 본문 자리 — 움직이지 않는 줄. 반짝이는 자리표시는 매 프레임 다시 칠해서 쓰지 않는다 */}
      <div className="mt-5 space-y-3" aria-hidden>
        <div className="h-3 w-11/12 bg-cv-paperLine/70" />
        <div className="h-3 w-10/12 bg-cv-paperLine/60" />
        <div className="h-3 w-8/12 bg-cv-paperLine/50" />
      </div>
    </div>
  );
}
