"use client";

import type { LabelLanguage } from "@/lib/layerPrefs";
import { t } from "@/lib/uiStrings";
import { LineIcon } from "@/components/ui/LineIcon";

type LiteModeChipProps = {
  lang: LabelLanguage;
  /** 지금 라이트 모드(저사양)가 켜져 있는가 */
  on: boolean;
  /** 기존 GlobeDashboard `handleUltraLiteToggle` 그대로 — 켜고 끄기는 상위가 맡는다 */
  onToggle: (next: boolean) => void;
  /**
   * chip: 상단 바 오른쪽의 슬림 상시 칩(데스크톱·넓은 화면)
   * menu: 상단 ☰ 메뉴 안 — 좁은 화면(compact)에서 툴바가 비좁을 때 여기로 들어온다
   */
  variant?: "chip" | "menu";
  /** 메뉴 항목을 고른 뒤 메뉴를 접는다 */
  onAfterToggle?: () => void;
};

export function liteModeChipLabel(on: boolean, lang: LabelLanguage): string {
  return on ? t("liteChipLabelOn", lang) : t("liteChipLabel", lang);
}

/**
 * 라이트 모드(저사양, `ultraLite`) 원클릭 토글.
 * - 상단 바: `[ 라이트 ]` / `[ 라이트 ON ]` (EN `Lite` / `Lite ON`)
 * - 툴팁·aria-label: 버벅이면 켜세요 — 무거운 레이어·효과 자동 OFF
 * 클릭하면 상위 `onToggle(!on)` 을 그대로 부른다 — 저장은 GlobeDashboard의 기존 핸들러가 한다.
 */
export function LiteModeChip({
  lang,
  on,
  onToggle,
  variant = "chip",
  onAfterToggle,
}: LiteModeChipProps) {
  const aria = t("liteChipAria", lang);

  if (variant === "menu") {
    return (
      <button
        type="button"
        id="lite-mode-menu-toggle"
        data-lite-mode-menu-toggle
        aria-pressed={on}
        aria-label={aria}
        title={aria}
        onClick={() => {
          onToggle(!on);
          onAfterToggle?.();
        }}
        className={`flex w-full items-center gap-2 rounded-[2px] px-2.5 py-1.5 text-left text-meta transition hover:bg-cv-amber/10 hover:text-cv-amberText focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
          on ? "text-cv-amberText" : "text-cv-text2"
        }`}
      >
        <LineIcon name="bolt" size={14} />
        <span className="min-w-0 flex-1">{t("domainUltraLiteLabel", lang)}</span>
        <span
          className={`shrink-0 font-mono text-micro font-semibold uppercase tracking-[0.08em] ${
            on ? "text-cv-amberText" : "text-cv-text3"
          }`}
        >
          {on ? "ON" : "OFF"}
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      id="lite-mode-chip"
      data-lite-mode-chip
      aria-pressed={on}
      aria-label={aria}
      title={aria}
      onClick={() => onToggle(!on)}
      className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] border px-1.5 py-1 font-mono text-micro font-semibold uppercase tracking-[0.08em] transition focus-visible:outline focus-visible:outline-1 focus-visible:outline-cv-amber ${
        on
          ? "border-cv-amber/60 bg-cv-amber/15 text-cv-amberText hover:border-cv-amber hover:bg-cv-amber/20"
          : "border-cv-line/70 bg-cv-bg text-cv-text2 hover:border-cv-lineStrong hover:text-cv-text"
      }`}
    >
      <LineIcon name="bolt" size={12} />
      <span>{liteModeChipLabel(on, lang)}</span>
    </button>
  );
}
