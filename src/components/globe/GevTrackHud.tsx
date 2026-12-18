"use client";

import type { GevContactRow, GevHudLines } from "@/lib/gevLiveTrack";
import { GEV_AWARENESS_RADIUS_M } from "@/lib/gevLiveTrack";
import { zc } from "@/lib/uiStack";

type Props = {
  hud: GevHudLines;
  contacts: GevContactRow[];
  followCamera: boolean;
  onToggleFollow: () => void;
  onStop: () => void;
  onSelectContact: (row: GevContactRow) => void;
  lang?: "ko" | "en";
};

/**
 * GEV식 미니 텔레메트리 HUD + 250 km Contacts 로스터.
 * 클릭한 AIS / OpenSky / NEPTUN 대상을 줌인·추적할 때 좌하단에 고정.
 */
export function GevTrackHud({
  hud,
  contacts,
  followCamera,
  onToggleFollow,
  onStop,
  onSelectContact,
  lang = "ko",
}: Props) {
  const radiusKm = Math.round(GEV_AWARENESS_RADIUS_M / 1000);
  const trackBadge =
    hud.kind === "ais"
      ? "AIS TRACK"
      : hud.kind === "neptun"
        ? "NEPTUN TRACK"
        : "AIR TRACK";
  const followLabel = lang === "en"
    ? followCamera
      ? "FOLLOWING"
      : "RELOCK"
    : followCamera
      ? "따라가는 중"
      : "다시 따라가기";
  const stopLabel = lang === "en" ? "Release" : "추적 해제";
  const contactsLabel = lang === "en" ? `CONTACTS · ${radiusKm} km` : `컨택트 · ${radiusKm} km`;
  const hint = lang === "en"
    ? followCamera
      ? "Camera locked on target — drag to look around, Relock to re-attach."
      : "Follow paused. Tap Relock to zoom back onto the target."
    : followCamera
      ? "카메라가 대상을 따라갑니다. 드래그로 시야를 돌리고, 끊기면 「다시 따라가기」."
      : "추적이 멈췄습니다. 「다시 따라가기」로 다시 줌인합니다.";

  return (
    <div
      className={`pointer-events-auto absolute bottom-24 left-3 ${zc("panelScrim")} flex w-[min(100vw-1.5rem,22rem)] flex-col gap-2 font-mono text-micro leading-snug sm:bottom-28 sm:left-4`}
      style={{ color: "rgba(226, 232, 240, 0.95)" }}
    >
      <div
        className="rounded-[3px] border px-3 py-2 shadow-lg"
        style={{
          borderColor: `${hud.accent}55`,
          background: "rgb(var(--cv-bg))",
          boxShadow: followCamera
            ? `0 0 0 1px ${hud.accent}33, 0 0 24px ${hud.accent}22, 0 12px 40px rgba(0,0,0,0.45)`
            : `0 0 0 1px ${hud.accent}22, 0 12px 40px rgba(0,0,0,0.45)`,
        }}
      >
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span
            className="font-mono text-micro font-semibold uppercase tracking-[0.12em]"
            style={{ color: hud.accent }}
          >
            {trackBadge}
            {hud.stale ? " · STALE" : ""}
            {followCamera ? (lang === "en" ? " · LIVE" : " · 실시간") : ""}
          </span>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={onToggleFollow}
              className="rounded-[2px] px-1.5 py-0.5 font-mono text-micro uppercase tracking-wider transition hover:bg-cv-focus/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
              style={{
                color: followCamera ? hud.accent : "rgba(148,163,184,0.9)",
                border: `1px solid ${followCamera ? hud.accent : "rgba(148,163,184,0.35)"}`,
              }}
            >
              {followLabel}
            </button>
            <button
              type="button"
              onClick={onStop}
              className="rounded-[2px] border border-cv-line/70 px-1.5 py-0.5 font-mono text-micro uppercase tracking-wider text-cv-text2 transition hover:border-cv-focus hover:bg-cv-focus/15 hover:text-cv-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
            >
              {stopLabel}
            </button>
          </div>
        </div>
        <p className="whitespace-pre-wrap break-words text-meta font-semibold" style={{ color: hud.accent }}>
          {hud.lines[0]}
        </p>
        <p className="mt-0.5 text-cv-text2">{hud.lines[1]}</p>
        <p className="mt-0.5 text-cv-text3">{hud.lines[2]}</p>
        <p className="mt-2 border-t border-cv-line/70 pt-1.5 text-micro leading-relaxed text-cv-text3">
          {hint}
        </p>
      </div>

      {contacts.length > 0 ? (
        <div className="max-h-44 overflow-y-auto rounded-[3px] border border-cv-line/70 bg-cv-bg px-2 py-1.5">
          <p className="mb-1 px-1 font-mono text-micro font-semibold uppercase tracking-[0.12em] text-cv-text2">
            {contactsLabel} · {contacts.length}
          </p>
          <ul className="space-y-0.5">
            {contacts.slice(0, 12).map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  onClick={() => onSelectContact(row)}
                  className="flex w-full items-baseline justify-between gap-2 rounded-[2px] px-1 py-0.5 text-left transition hover:bg-cv-focus/15 focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-focus"
                >
                  <span className="min-w-0 truncate text-cv-text">
                    <span
                      className="mr-1.5 inline-block w-7 shrink-0 text-micro uppercase tracking-wider"
                      style={{
                        color:
                          row.kind === "ais"
                            ? "#39ffd5"
                            : row.kind === "civil"
                              ? "#39d0ff"
                              : "#ffd166",
                      }}
                    >
                      {row.kind === "ais" ? "AIS" : row.kind === "civil" ? "CIV" : "MIL"}
                    </span>
                    {row.label}
                    <span className="ml-1 text-slate-500">{row.detail}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-slate-500">
                    {row.rangeKm < 10 ? row.rangeKm.toFixed(1) : Math.round(row.rangeKm)}
                    km
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
