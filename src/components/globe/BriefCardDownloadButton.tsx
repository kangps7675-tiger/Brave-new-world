"use client";

import { useState, useSyncExternalStore } from "react";
import {
  getBetaFunnelServerSnapshot,
  getBetaFunnelSnapshot,
  subscribeBetaFunnel,
} from "@/lib/betaFunnel";
import {
  buildBriefCardPayload,
  downloadBriefCardPng,
  type BriefCardInput,
} from "@/lib/briefCardCanvas";
import type { LabelLanguage } from "@/lib/layerPrefs";

/**
 * 1클릭 16:9 기밀해제 브리프 카드 PNG 버튼.
 *
 *  - 누르면 `buildBriefCardPayload` 로 카드 값을 조립하고, 브라우저 Canvas(1280×720)로 그려
 *    `ccg-brief-YYYYMMDD-HHMM.png` 로 내려받는다. 서버 요청·유료 API·외부 이미지 호출 0건.
 *  - 워터마크 경계 — FREE 는 하단 `CROSSCHECKGLOBE.COM` 워터마크가 박히고, 이 기기의 베타 Pro
 *    미리보기를 연 상태(`vg_pro_preview_unlocked`)면 워터마크 없이 저장한다. `includeWatermark`
 *    로 강제할 수 있다(테스트·시안용).
 *  - 저장에 실패하면 지어낸 성공 문구 대신 실제 원인을 그대로 보여 준다.
 */
export function BriefCardDownloadButton({
  input,
  lang = "ko",
  includeWatermark,
  tone = "terminal",
  className = "",
}: {
  input: Omit<BriefCardInput, "includeWatermark">;
  lang?: LabelLanguage;
  /** 강제 지정 — 없으면 이 기기의 베타 Pro 미리보기 상태로 정한다 */
  includeWatermark?: boolean;
  tone?: "terminal" | "parchment";
  className?: string;
}) {
  const en = lang === "en";
  const snapshot = useSyncExternalStore(
    subscribeBetaFunnel,
    getBetaFunnelSnapshot,
    getBetaFunnelServerSnapshot,
  );
  const watermark = includeWatermark ?? !snapshot.previewUnlocked;
  const [status, setStatus] = useState<"idle" | "working" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  const onClick = async () => {
    if (status === "working") return;
    setStatus("working");
    setMessage(null);
    const payload = buildBriefCardPayload({ ...input, lang, includeWatermark: watermark });
    const result = await downloadBriefCardPng(payload);
    if (result.ok) {
      setStatus("done");
      setMessage(en ? `Saved ${result.filename}` : `${result.filename} 저장 완료`);
    } else {
      setStatus("error");
      setMessage(result.error);
    }
  };

  const buttonClass =
    tone === "parchment"
      ? "rounded-[2px] border border-[#D6CCB8] bg-[#E9E0CF] px-2.5 py-1.5 font-mono text-micro font-semibold text-[#3A362E] transition hover:border-[#141310] hover:text-[#141310] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#141310]"
      : "rounded-[2px] border border-cv-amber/60 bg-cv-amber/10 px-2 py-1 font-mono text-micro font-semibold text-cv-amberText transition hover:border-cv-amber hover:bg-cv-amber/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber";

  const noteClass =
    tone === "parchment"
      ? "font-mono text-micro text-[#665E50]"
      : "font-mono text-micro text-cv-termMuted";

  const messageClass =
    status === "error"
      ? tone === "parchment"
        ? "font-mono text-micro font-semibold text-[#B42318]"
        : "font-mono text-micro font-semibold text-red-400"
      : noteClass;

  const buttonLabel =
    status === "working"
      ? en
        ? "Rendering 16:9 PNG…"
        : "16:9 PNG 만드는 중…"
      : en
        ? "16:9 brief PNG ↓"
        : "16:9 브리프 PNG ↓";

  const titleText = watermark
    ? en
      ? "Download a 16:9 brief card PNG with watermark (free)"
      : "16:9 브리프 카드 PNG 내려받기 — 무료는 워터마크 포함"
    : en
      ? "Download a 16:9 brief card PNG without watermark (Pro preview)"
      : "16:9 브리프 카드 PNG 내려받기 — Pro 미리보기는 워터마크 없음";

  return (
    <span
      className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}
      data-brief-card-download
      data-brief-card-watermark={watermark ? "on" : "off"}
      data-brief-card-status={status}
    >
      <button
        type="button"
        onClick={() => void onClick()}
        disabled={status === "working"}
        title={titleText}
        className={buttonClass}
        data-brief-card-download-button
      >
        {buttonLabel}
      </button>
      <span className={noteClass} data-brief-card-watermark-note>
        {watermark ? (en ? "with watermark" : "워터마크 포함") : en ? "no watermark" : "워터마크 없음"}
      </span>
      {message ? (
        <span
          role={status === "error" ? "alert" : "status"}
          className={messageClass}
          data-brief-card-message={status}
        >
          {message}
        </span>
      ) : null}
    </span>
  );
}

export default BriefCardDownloadButton;
