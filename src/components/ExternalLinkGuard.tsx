"use client";

import { useEffect } from "react";
import {
  installExternalLinkGuard,
  installWindowOpenGuard,
} from "@/lib/externalLinkGuard";

/**
 * 외부 피드의 `javascript:`/`data:` 링크로 인한 스크립트 실행을 막는 전역 가드.
 * 개별 마커·컴포넌트의 소스 새니타이징을 대체하지 않는 보완층이다.
 */
export function ExternalLinkGuard() {
  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const offClick = installExternalLinkGuard(document);
    const offOpen = installWindowOpenGuard(window);
    return () => {
      offClick();
      offOpen();
    };
  }, []);
  return null;
}

export default ExternalLinkGuard;
