"use client";

import { useEffect, useState } from "react";

/**
 * WebGL 컨텍스트 유실 오버레이 (P0-2).
 *
 * 브라우저가 GPU 컨텍스트를 회수하면 지도는 검은 사각형이 된다.
 * 대부분은 `webglcontextrestored`로 수 초 내 자동 복구되므로, 먼저 조용히
 * 기다리다가 **3초가 지나도 안 돌아오면** 그때 재시도 버튼을 준다.
 *
 * 첫 3초에 버튼부터 들이밀면 자동 복구될 상황에서도 사용자가 새로고침을
 * 눌러버린다 — 복구보다 느린 해결책이다.
 */

const RETRY_AFTER_MS = 3_000;

/**
 * `gpuBlocked`(2026-12-30): 되살아나지도 않고 새 WebGL2도 안 열리는 경우. GPU가 멈춘 직후
 * Chrome이 이 사이트의 3D 그래픽을 막았을 수 있다. 지도는 몇 초마다 다시 재 보고 열리면 스스로
 * 새로 연다. 버튼은 바로 보여 주고, 계속 안 되면 브라우저를 다시 여는 길을 알려 준다.
 */
export function WebglContextLostOverlay({
  onRetry,
  gpuBlocked = false,
}: {
  onRetry: () => void;
  gpuBlocked?: boolean;
}) {
  const [showRetry, setShowRetry] = useState(false);
  const [lang, setLang] = useState<"ko" | "en">("ko");

  useEffect(() => {
    if (typeof navigator !== "undefined") {
      setLang(/^ko/i.test(navigator.language || "") ? "ko" : "en");
    }
    const id = window.setTimeout(() => setShowRetry(true), RETRY_AFTER_MS);
    return () => window.clearTimeout(id);
  }, []);

  const base =
    lang === "ko"
      ? {
          title: "지도를 다시 불러오는 중",
          body: "그래픽 컨텍스트가 초기화되었습니다. 잠시만 기다려 주세요.",
          slow: "복구가 지연되고 있습니다.",
          retry: "다시 불러오기",
        }
      : {
          title: "Reloading the map",
          body: "The graphics context was reset. Hang tight for a moment.",
          slow: "Recovery is taking longer than expected.",
          retry: "Reload",
        };
  const blocked =
    lang === "ko"
      ? {
          title: "그래픽이 멈췄습니다",
          body: "브라우저가 이 사이트의 3D 그래픽을 잠시 막았을 수 있습니다. 풀리면 지도를 자동으로 다시 엽니다. 계속 안 되면 브라우저 창을 모두 닫고 다시 열어 주세요.",
        }
      : {
          title: "Graphics stopped",
          body: "The browser may have paused 3D graphics for this site. The map reopens on its own once it's back. If it stays stuck, close every browser window and reopen.",
        };
  const copy = gpuBlocked ? { ...base, title: blocked.title, body: blocked.body, slow: blocked.body } : base;
  const retryVisible = showRetry || gpuBlocked;

  return (
    <div
      role="status"
      aria-live="polite"
      className="absolute inset-0 z-[600] flex flex-col items-center justify-center gap-3 bg-[#04070f] px-6 text-center"
    >
      <div
        aria-hidden
        className="h-8 w-8 animate-spin rounded-full border-2 border-sky-400/25 border-t-sky-300"
      />
      <p className="text-sm font-semibold text-slate-100">{copy.title}</p>
      <p className="max-w-xs text-xs leading-relaxed text-slate-400">
        {retryVisible ? copy.slow : copy.body}
      </p>
      {retryVisible ? (
        <button
          type="button"
          onClick={onRetry}
          className="tap-target mt-1 min-h-[44px] rounded-full border border-sky-300/50 bg-sky-500/20 px-5 py-2 text-sm font-semibold text-sky-50 transition hover:border-sky-200/70 hover:bg-sky-500/30"
        >
          {copy.retry}
        </button>
      ) : null}
    </div>
  );
}
