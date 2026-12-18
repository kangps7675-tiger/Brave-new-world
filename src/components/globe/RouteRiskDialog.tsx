"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { RouteCheckBlock } from "@/components/globe/RouteCheckBlock";
import { zc } from "@/lib/uiStack";
import { LineIcon } from "@/components/ui/LineIcon";

type Props = {
  lang: LabelLanguage;
  onClose: () => void;
  /** 지도를 항로로 옮기고 창을 닫는다 — 지구본 화면에서 열었을 때만 준다 */
  onShowRoute?: (lat: number, lng: number) => void;
};

/**
 * 항로 위험도 창 — 상단 「항로 위험도」 버튼으로 연다.
 *
 * 해양 탭 안의 `RouteCheckBlock`을 그대로 담는다. 출발·도착 항구는 전 세계 항구에서
 * 고를 수 있고, 계산 결과(구간별 위험·대안 항로·보험료)도 같다. 다만 하단 위험도
 * 스트립은 화면 아래를 덮는 패널이라 이 창에서는 열지 않는다(창 밖으로 튀어나온다).
 */
export function RouteRiskDialog({ lang, onClose, onShowRoute }: Props) {
  const en = lang === "en";
  const dialogRef = useRef<HTMLDivElement>(null);

  // Esc로 닫기 + 열 때 포커스 옮기기 (뒤 화면 조작은 막는다)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    dialogRef.current?.focus();
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className={`fixed inset-0 ${zc("immersive")} flex items-start justify-center overflow-y-auto bg-black/60 p-2 sm:p-6`}
      data-ui-dismiss
      data-map-overlay
      data-route-risk-dialog
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        aria-label={en ? "Route risk" : "항로 위험도"}
        className="relative my-auto w-full max-w-3xl rounded-[3px] border border-cv-line/70 bg-cv-bg text-cv-text shadow-2xl outline-none"
      >
        <header className="flex items-center justify-between gap-2 border-b border-cv-line/70 px-3 py-2">
          <div className="min-w-0">
            <p className="text-caption font-semibold text-cv-text"><span className="inline-flex items-center gap-1"><LineIcon name="anchor" size={14} />{en ? "Route risk" : "항로 위험도"}</span></p>
            <p className="text-micro text-cv-text3">
              {en
                ? "Pick any two ports in the world. Distance, chokepoints and recent incidents."
                : "전 세계 아무 항구나 두 곳을 고르면 거리·길목·최근 사건을 함께 봅니다."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? "Close" : "닫기"}
            className="shrink-0 rounded-[2px] px-2 py-1 text-caption text-cv-text2 hover:bg-cv-focus/15 hover:text-cv-text"
          >
            ✕
          </button>
        </header>
        <div className="max-h-[min(80vh,calc(100dvh-6rem))] overflow-y-auto px-3 pb-4 pt-2">
          <RouteCheckBlock
            lang={lang}
            showBottomStrip={false}
            onShowRoute={
              onShowRoute
                ? (lat, lng) => {
                    onShowRoute(lat, lng);
                    onClose();
                  }
                : undefined
            }
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
