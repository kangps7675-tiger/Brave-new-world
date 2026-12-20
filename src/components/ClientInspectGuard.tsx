"use client";

import { useEffect } from "react";
import { isBlockedInspectShortcut, isEditableContextTarget } from "@/lib/clientInspectGuard";

/**
 * 프로덕션에서만 도는 가벼운 개발자도구·우클릭·소스보기 단축키 가드.
 *
 * 브라우저 메뉴나 확장 프로그램으로 개발자도구를 여는 것까지 막지는 못한다.
 * 여기서는 F12·단축키·우클릭 메뉴를 바로 열지 못하게 하는 선에서 멈춘다.
 * 개발 모드에서는 꺼 둔다 — 개발 중 콘솔·소스 확인이 막히면 작업이 안 된다.
 * 입력창 안 우클릭은 허용해 복사·붙여넣기 메뉴를 그대로 쓴다.
 */
export function ClientInspectGuard() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;

    const onContextMenu = (event: MouseEvent) => {
      if (isEditableContextTarget(event.target)) return;
      event.preventDefault();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (!isBlockedInspectShortcut(event)) return;
      event.preventDefault();
      event.stopPropagation();
    };

    document.addEventListener("contextmenu", onContextMenu, { capture: true });
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => {
      document.removeEventListener("contextmenu", onContextMenu, { capture: true });
      window.removeEventListener("keydown", onKeyDown, { capture: true });
    };
  }, []);

  return null;
}
