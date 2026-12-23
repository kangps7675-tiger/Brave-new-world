"use client";

import { useCallback, useEffect, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { LeadershipDirectory } from "./LeadershipDirectory";

/**
 * 조직도·인물동향을 지구본 **위에 창으로** 연다.
 *
 * 2026-12-19 사용자 지시: "인물조직도에서 지구본으로 나가면 로딩이 또 걸림. 바로 뜨는 게 좋을 것 같은데".
 * 예전에는 왼쪽 독 「조직도」가 `/leadership`으로 페이지를 옮겼다 — 지구본(WebGL)이 언마운트되고,
 * 돌아올 때 지도·데이터를 처음부터 다시 받아 로딩 화면이 또 걸렸다.
 *
 * 이제는 GlobeDashboard가 이 창을 body에 포털로 띄운다. 지구본은 그대로 뒤에 살아 있고,
 * 「지구본으로」를 누르면 페이지만 닫히므로 돌아오는 즉시 지구본이 보인다.
 *
 * 안쪽의 「지구본으로 돌아가기」·「지구본」 링크는 페이지 이동 대신 창을 닫는다.
 * 나머지 링크(한국 시사점·나가기·원문)는 그대로 동작한다.
 */
export function LeadershipOverlay({
  onClose,
  initialLeaderId = null,
}: {
  onClose: () => void;
  /** 중·러·이·북 감시에서 인물을 눌러 열 때 그 인물 카드를 바로 펼친다 */
  initialLeaderId?: string | null;
}) {
  const onClickCapture = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      const target = event.target as Element | null;
      const anchor = target?.closest?.("a");
      if (!anchor) return;
      const toGlobe =
        anchor.hasAttribute("data-back-to-globe") ||
        anchor.getAttribute("data-nav-exit") === "globe";
      if (!toGlobe) return;
      event.preventDefault();
      event.stopPropagation();
      onClose();
    },
    [onClose],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      data-leadership-overlay
      role="dialog"
      aria-modal="true"
      aria-label="주요국 조직도 및 인물동향"
      className="fixed inset-0 z-[700] overflow-y-auto overscroll-contain"
      onClickCapture={onClickCapture}
    >
      <LeadershipDirectory initialLeaderId={initialLeaderId} />
    </div>,
    document.body,
  );
}
