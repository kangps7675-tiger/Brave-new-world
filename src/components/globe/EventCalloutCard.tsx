"use client";

import type { EventCallout } from "@/lib/eventCallout";
import {
  FLASH_VERDICT_INK,
  flashVerdictHint,
  flashVerdictLabel,
  type FlashVerdict,
} from "@/lib/news/flashVerdict";

type Props = {
  callout: EventCallout;
  onClose: () => void;
  /** 콜아웃 본문을 누르면 그 사건의 양피지 사건 파일을 연다 */
  onOpen?: () => void;
  /** 마우스가 콜아웃 위에 올라와 있는지 — 마커 호버 미리보기가 누르러 가는 동안 닫히지 않게 한다 */
  onHoverChange?: (hovering: boolean) => void;
  en?: boolean;
};

/** 판정 이름·색은 flashVerdict 한 곳에서 가져온다 — 사건 파일의 칩과 같은 색이어야 한다 */
function statusOf(verdict: FlashVerdict, en: boolean): { label: string; bg: string; fg: string; hint: string } {
  const ink = FLASH_VERDICT_INK[verdict];
  return {
    label: flashVerdictLabel(verdict, en ? "en" : "ko"),
    bg: ink.bg,
    fg: ink.fg,
    hint: flashVerdictHint(verdict, en ? "en" : "ko"),
  };
}

function utcHHMM(at: number | undefined): string {
  if (at == null || !Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(11, 16)} UTC`;
}

/**
 * 지도 위 속보 콜아웃 — 지구본에서 점을 누르면 그 좌표에 붙는 첫 단계.
 *
 * 한 줄 제목·확인 상태·시각만 보여 주고, 누르면 양피지 사건 파일(2단계)이 열린다.
 * 종이(양피지)로 만들어 옆의 사건 파일과 같은 물건으로 읽히게 한다.
 */
export function EventCalloutCard({ callout, onClose, onOpen, onHoverChange, en = false }: Props) {
  const status = callout.status ? statusOf(callout.status, en) : null;
  const when = utcHHMM(callout.at);
  return (
    <div
      className="pointer-events-auto relative flex w-[min(19rem,84vw)] flex-col items-center font-sans"
      role="dialog"
      aria-label={callout.title}
      data-event-callout
      onPointerEnter={() => onHoverChange?.(true)}
      onPointerLeave={() => onHoverChange?.(false)}
      // 키보드로 콜아웃 안 버튼에 초점이 가 있는 동안에도 닫히지 않게 한다
      onFocusCapture={() => onHoverChange?.(true)}
      onBlurCapture={() => onHoverChange?.(false)}
    >
      <div
        className="relative w-full rounded-sm text-left"
        style={{
          background: "#F5EFE4",
          color: "#141310",
          border: "1px solid #C9BCA4",
          boxShadow: "0 1px 0 rgba(255,255,255,0.7) inset, 0 6px 16px rgba(0,0,0,0.45), 0 18px 32px rgba(0,0,0,0.35)",
        }}
      >
        <span aria-hidden className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r" style={{ background: status?.bg ?? "#8A7A5C" }} />
        <button
          type="button"
          onClick={onOpen}
          disabled={!onOpen}
          className="block w-full px-3 py-2 pr-8 text-left disabled:cursor-default"
          aria-label={en ? "Open the evidence dossier" : "1차 근거 검증표 열기"}
        >
          <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <span className="font-mono text-micro uppercase tracking-[0.14em]" style={{ color: "#5B4F3D" }}>
              {callout.source}
            </span>
            {when ? (
              <span className="font-mono text-micro tabular-nums" style={{ color: "#5B4F3D" }}>
                · {when}
              </span>
            ) : null}
            {status ? (
              <span className="rounded-sm px-1.5 py-0.5 text-micro font-semibold" style={{ background: status.bg, color: status.fg }} data-callout-status={callout.status} title={status.hint}>
                {status.label}
              </span>
            ) : null}
            <span className="ml-auto font-mono text-micro tabular-nums" style={{ color: "#5B4F3D" }}>
              {callout.meta}
            </span>
          </span>
          <span className="mt-1 block text-caption font-semibold leading-snug" style={{ color: "#141310" }}>
            {callout.title}
          </span>
          {callout.body ? (
            <span className="mt-1 line-clamp-2 block text-micro leading-relaxed" style={{ color: "#3A3327" }}>
              {callout.body}
            </span>
          ) : null}
          {onOpen ? (
            <span className="mt-1.5 flex items-center justify-between gap-2 border-t pt-1.5" style={{ borderColor: "#DDD4C3" }}>
              <span className="text-micro font-semibold" style={{ color: "#141310" }}>
                {en ? "Open dossier →" : "1차 근거 검증표 열기 →"}
              </span>
              <span className="font-mono text-micro" style={{ color: "#5B4F3D" }} aria-hidden>
                ⤢
              </span>
            </span>
          ) : null}
        </button>
        <button
          type="button"
          aria-label={en ? "Close" : "닫기"}
          onClick={onClose}
          className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-[2px] text-sm leading-none"
          style={{ color: "#3A3327", background: "rgba(20,19,16,0.06)" }}
        >
          ×
        </button>
      </div>
      {/* 꼬리 — 사건 좌표 방향 */}
      <div
        aria-hidden
        className="h-0 w-0"
        style={{
          borderLeft: "8px solid transparent",
          borderRight: "8px solid transparent",
          borderTop: "12px solid #C9BCA4",
          filter: "drop-shadow(0 4px 3px rgba(0,0,0,0.45))",
        }}
      />
      <div
        aria-hidden
        className="mt-0.5 h-2.5 w-2.5 rounded-full border-2"
        style={{ borderColor: "#F5EFE4", background: status?.bg ?? "#8A7A5C" }}
      />
    </div>
  );
}
