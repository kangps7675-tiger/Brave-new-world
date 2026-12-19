"use client";

import type { RussiaOsintAxis, RussiaOsintBlock } from "@/lib/russiaOsint";
import { RUSSIA_OSINT_DISCLAIMER } from "@/lib/russiaOsint";

/**
 * 양피지 사건 파일의 「러시아 심층 OSINT」 칸.
 *
 * 거점·그림자 유조선단 AIS·발트 사보타주·GPS 스푸핑 권역·노바야젬랴 천층 진동·위성 열점·
 * 나토 정찰기·사이버(GRU/SVR)·아프리카 군단·전시 경제·북극 NSR·코스모스/ASAT를 한 블록에 놓는다.
 * 상자·둥근 테두리를 쓰지 않는다. 얇은 가로선과 모노 라벨만 쓴다.
 * 확인하지 못한 축은 "미확인"으로 남기고 0으로 채우지 않는다.
 */

const INK = "#141310";
const BODY = "#3A362E";
const MUTED = "#5B4F3D";
const FAINT = "#665E50";
const RULE = "#DDD4C3";
const RULE_ROW = "#E8E0D1";
const ALERT_INK = "#8E2A20";
const STEADY_INK = "#1F6B52";

const TONE: Record<RussiaOsintBlock["tone"], { fg: string; bg: string; border: string }> = {
  alert: { fg: ALERT_INK, bg: "#F3E3DF", border: "#C08A80" },
  steady: { fg: STEADY_INK, bg: "#E7EFE9", border: "#A9C2B4" },
  muted: { fg: MUTED, bg: "transparent", border: "#C9BFA9" },
};

function stateInk(state: RussiaOsintAxis["state"]): string {
  if (state === "hit") return INK;
  if (state === "clear") return FAINT;
  return MUTED;
}

function stateLabel(state: RussiaOsintAxis["state"], en: boolean): string {
  if (state === "hit") return en ? "seen" : "확인";
  if (state === "clear") return en ? "none" : "없음";
  return en ? "not checked" : "미확인";
}

function AxisRow({ axis, en }: { axis: RussiaOsintAxis; en: boolean }) {
  const lang = en ? "en" : "ko";
  return (
    <li
      className="border-b py-1.5"
      style={{ borderColor: RULE_ROW }}
      data-russia-axis={axis.id}
      data-russia-state={axis.state}
    >
      <p className="flex items-baseline gap-2">
        <span className="font-mono text-micro uppercase tracking-[0.09em]" style={{ color: FAINT }}>
          {axis.label[lang]}
        </span>
        <span
          className="font-mono text-micro font-semibold"
          style={{ color: stateInk(axis.state), opacity: axis.state === "unknown" ? 0.85 : 1 }}
        >
          {stateLabel(axis.state, en)}
        </span>
      </p>
      <p className="mt-0.5 text-micro leading-snug" style={{ color: axis.state === "unknown" ? MUTED : BODY }}>
        {axis.detail[lang]}
      </p>
      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        {axis.href ? (
          <a
            href={axis.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-micro font-semibold underline decoration-1 underline-offset-2"
            style={{ color: INK }}
          >
            {en ? "Source ↗" : "원문 보기 ↗"}
          </a>
        ) : (
          <span className="font-mono text-micro" style={{ color: FAINT }}>
            {en ? "no source link" : "원문 없음"}
          </span>
        )}
        {axis.raw ? (
          <details className="min-w-0 flex-1">
            <summary className="cursor-pointer font-mono text-micro" style={{ color: MUTED }}>
              {en ? "raw record" : "기록"}
            </summary>
            <p className="mt-0.5 break-words font-mono text-micro leading-relaxed" style={{ color: BODY }}>
              {axis.raw}
            </p>
          </details>
        ) : null}
      </div>
    </li>
  );
}

export function RussiaOsintSection({ en, block }: { en: boolean; block: RussiaOsintBlock | null }) {
  if (!block || block.axes.length === 0) return null;
  const lang = en ? "en" : "ko";
  const tone = TONE[block.tone];
  return (
    <section aria-label={en ? "Russia deep OSINT" : "러시아 심층 OSINT"} data-russia-osint className="mt-5">
      <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {en ? "Russia deep OSINT" : "러시아 심층 OSINT"}
        </h3>
        <span
          className="inline-flex shrink-0 items-center border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
          style={{ borderColor: tone.border, color: tone.fg, background: tone.bg }}
        >
          {en ? `${block.confirmed} confirmed` : `${block.confirmed}축 확인`}
        </span>
      </div>
      <div className="mt-3 flex flex-col gap-1 sm:flex-row sm:gap-4" data-russia-tone={block.tone}>
        <p
          className="shrink-0 whitespace-pre-line font-mono text-micro uppercase leading-[1.5] tracking-[0.11em] sm:w-[5.25rem]"
          style={{ color: FAINT }}
        >
          {block.label[lang]}
        </p>
        <div className="min-w-0 flex-1">
          <p className="text-meta font-semibold leading-snug" style={{ color: INK }}>
            {block.headline[lang]}
          </p>
          <p className="mt-0.5 text-micro leading-relaxed" style={{ color: MUTED }}>
            {block.detail[lang]}
          </p>
          <ul className="mt-1.5" data-russia-axes>
            {block.axes.map((axis) => (
              <AxisRow key={axis.id} axis={axis} en={en} />
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-2 text-micro leading-relaxed" style={{ color: FAINT, opacity: 0.92 }}>
        {RUSSIA_OSINT_DISCLAIMER[lang]}
      </p>
    </section>
  );
}
