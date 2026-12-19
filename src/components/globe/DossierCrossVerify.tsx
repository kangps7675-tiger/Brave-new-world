"use client";

import {
  CROSS_AXIS_LABEL,
  CROSS_AXIS_STATE_LABEL,
  CROSS_VERIFY_FOOTNOTE,
  type CrossAxis,
  type CrossBlock,
  type CrossVerifyResult,
} from "@/lib/dossierCrossVerify";
import { classifyPrimaryRecordUrl } from "@/lib/primaryRecordSource";
import { PrimaryRecordBadge } from "@/components/ui/PrimaryRecordBadge";

/**
 * 양피지 사건 파일의 교차검증 칸.
 *
 * 사건 성격에 맞는 블록만 그린다(발언·공습·해상·계엄·시장 중 2~3개).
 * 주변 맥락 네 축(에너지 시설·군사훈련 구역·전력/BGP·공시·정책)은 확인된 것이 있을 때
 * 마지막 블록으로 붙는다. 축 이름은 CROSS_AXIS_LABEL 한 곳에서 가져온다.
 * 각 항목 옆에는 응답이 실제로 준 원문 주소만 건다. 주소가 없으면 "원문 없음"이라고 적고,
 * 응답에서 옮긴 원시 값(규모·깊이·시각·격자·MMSI 등)은 "기록"을 펼쳐 본다.
 *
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

const BADGE_TONE: Record<"alert" | "steady" | "muted", { fg: string; bg: string; border: string }> = {
  alert: { fg: ALERT_INK, bg: "#F3E3DF", border: "#C08A80" },
  steady: { fg: STEADY_INK, bg: "#E7EFE9", border: "#A9C2B4" },
  muted: { fg: MUTED, bg: "transparent", border: "#C9BFA9" },
};

function stateInk(state: CrossAxis["state"]): string {
  if (state === "hit") return INK;
  if (state === "clear") return FAINT;
  return MUTED;
}

function AxisRow({ axis, en }: { axis: CrossAxis; en: boolean }) {
  const lang = en ? "en" : "ko";
  const label = CROSS_AXIS_LABEL[axis.id][lang];
  const state = CROSS_AXIS_STATE_LABEL[axis.state][lang];
  // 교차검증에 붙은 링크 가운데 정부·군·국제기구·싱크탱크 공식 원문 호스트가 있을 때만 스탬프를 단다
  const primaryUrl =
    axis.links?.map((link) => link.url).find((url) => classifyPrimaryRecordUrl(url)) ??
    (classifyPrimaryRecordUrl(axis.href) ? axis.href : null);
  const primaryMatch = primaryUrl ? classifyPrimaryRecordUrl(primaryUrl) : null;
  return (
    <li className="border-b py-1.5" style={{ borderColor: RULE_ROW }} data-cross-axis={axis.id} data-cross-state={axis.state}>
      <p className="flex items-baseline gap-2">
        <span className="font-mono text-micro uppercase tracking-[0.09em]" style={{ color: FAINT }}>
          {label}
        </span>
        <span
          className="font-mono text-micro font-semibold"
          style={{ color: stateInk(axis.state), opacity: axis.state === "unknown" ? 0.85 : 1 }}
        >
          {state}
        </span>
      </p>
      <p className="mt-0.5 text-micro leading-snug" style={{ color: axis.state === "unknown" ? MUTED : BODY }}>
        {axis.detail[lang]}
      </p>
      {primaryMatch && primaryUrl ? (
        <div className="mt-1">
          <PrimaryRecordBadge
            en={en}
            issuer={primaryMatch.issuer}
            href={primaryUrl}
            tone="parchment"
            size="sm"
            authority={primaryMatch.authority}
          />
        </div>
      ) : null}
      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        {axis.links && axis.links.length > 0 ? (
          axis.links.map((link) => (
            <a
              key={link.url}
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-micro font-semibold underline decoration-1 underline-offset-2"
              style={{ color: INK }}
              data-cross-axis-link
            >
              {link.label} ↗
            </a>
          ))
        ) : axis.href ? (
          <a
            href={axis.href}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-micro font-semibold underline decoration-1 underline-offset-2"
            style={{ color: INK }}
            data-cross-axis-link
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

function AxisList({ axes, en }: { axes: readonly CrossAxis[]; en: boolean }) {
  if (axes.length === 0) return null;
  return (
    <ul className="mt-1.5" data-cross-axes>
      {axes.map((axis) => (
        <AxisRow key={axis.id} axis={axis} en={en} />
      ))}
    </ul>
  );
}

function Gutter({ children }: { children: React.ReactNode }) {
  return (
    <p
      className="shrink-0 whitespace-pre-line font-mono text-micro uppercase leading-[1.5] tracking-[0.11em] sm:w-[5.25rem]"
      style={{ color: FAINT }}
    >
      {children}
    </p>
  );
}

function BlockView({ block, en }: { block: CrossBlock; en: boolean }) {
  const lang = en ? "en" : "ko";
  return (
    <div
      className="mt-3 flex flex-col gap-1 border-b pb-3 sm:flex-row sm:gap-4"
      style={{ borderColor: RULE }}
      data-cross-block={block.id}
      data-cross-tone={block.tone}
    >
      <Gutter>{block.label[lang]}</Gutter>
      <div className="min-w-0 flex-1">
        <p className="text-meta font-semibold leading-snug" style={{ color: INK }}>
          {block.headline[lang]}
        </p>
        <p className="mt-0.5 text-micro leading-relaxed" style={{ color: MUTED }}>
          {block.detail[lang]}
        </p>
        <AxisList axes={block.axes} en={en} />
        {block.videos && block.videos.length > 0 ? (
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-micro" data-cross-videos>
            <span className="uppercase tracking-[0.09em]" style={{ color: FAINT }}>
              {en ? "Video" : "영상"}
            </span>
            {block.videos.map((v) => (
              <a
                key={v.id}
                href={v.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-cross-video={v.id}
                className="font-semibold underline decoration-1 underline-offset-2"
                style={{ color: INK }}
              >
                {v.kind === "youtube" ? "▶ " : ""}
                {v.title[lang]} ↗
              </a>
            ))}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function CrossVerifyBadges({ en, result }: { en: boolean; result: CrossVerifyResult | null }) {
  const badges = result?.badges ?? [];
  if (badges.length === 0) return null;
  const lang = en ? "en" : "ko";
  return (
    <span className="flex flex-wrap items-baseline gap-1" data-dossier-cross-badges>
      {badges.map((badge) => {
        const tone = BADGE_TONE[badge.tone];
        return (
          <span
            key={badge.id}
            className="inline-flex shrink-0 items-center border px-1.5 py-0.5 font-mono text-micro font-semibold leading-none"
            style={{ borderColor: tone.border, color: tone.fg, background: tone.bg }}
            title={badge.title[lang]}
            data-cross-badge={badge.id}
          >
            {badge.label[lang]}
          </span>
        );
      })}
    </span>
  );
}

export function DossierCrossVerify({
  en,
  result,
  loading = false,
}: {
  en: boolean;
  result: CrossVerifyResult | null;
  loading?: boolean;
}) {
  const lang = en ? "en" : "ko";
  const empty = !result || result.blocks.length === 0;
  if (empty) {
    if (!loading) return null;
    return (
      <section aria-label={en ? "Deeper cross-check" : "교차검증 깊이"} data-dossier-crossverify>
        <div className="mt-5 flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
          <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
            {en ? "Deeper cross-check" : "교차검증 깊이"}
          </h3>
          <span className="font-mono text-micro" style={{ color: FAINT }}>
            {en ? "checking sensors" : "센서 확인 중"}
          </span>
        </div>
      </section>
    );
  }

  return (
    <section aria-label={en ? "Deeper cross-check" : "교차검증 깊이"} data-dossier-crossverify className="mt-5">
      <div className="flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: RULE }}>
        <h3 className="font-mono text-micro uppercase tracking-[0.13em]" style={{ color: FAINT }}>
          {en ? "Deeper cross-check" : "교차검증 깊이"}
        </h3>
        <span className="font-mono text-micro uppercase tracking-[0.08em]" style={{ color: FAINT }}>
          {en ? "field and context" : "현장·주변 기록과 나란히"}
        </span>
      </div>

      {result.blocks.map((block) => (
        <BlockView key={block.id} block={block} en={en} />
      ))}

      <p className="mt-2 text-micro leading-relaxed" style={{ color: FAINT, opacity: 0.92 }}>
        {CROSS_VERIFY_FOOTNOTE[lang]}
      </p>
    </section>
  );
}
