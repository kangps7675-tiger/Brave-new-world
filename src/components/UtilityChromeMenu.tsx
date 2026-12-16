"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { captureMapAsImage, shareOrDownloadImageBlob } from "@/lib/captureShareImage";
import { PARCHMENT_PRO_TIP_COPY } from "@/components/ParchmentProTipChip";
import { trackEvent } from "@/lib/trackClient";
import { buildSceneUrl } from "@/lib/sceneLink";
import type { LayerPrefs } from "@/lib/layerPrefs";
import type { ViewerMode } from "@/lib/viewPackages";
import { useBasemapTone } from "@/hooks/useBasemapTone";
import { LineIcon } from "@/components/ui/LineIcon";

const DISCORD_INVITE =
  typeof process !== "undefined"
    ? (process.env.NEXT_PUBLIC_DISCORD_INVITE ?? "").trim()
    : "";

type UtilityChromeMenuProps = {
  lang: LabelLanguage;
  showProTip?: boolean;
  /** 현재 프레임 스냅샷 (MapGlobeMethods.captureFrame) — preserveDrawingBuffer 미사용 */
  captureFrame: () => Promise<HTMLCanvasElement | null>;
  /** 관측(Cesium) 짧은 클립 녹화 — 없으면 메뉴 항목 숨김 */
  recordClip?: () => Promise<void>;
  recordClipBusy?: boolean;
  /** 카메라·모드·레이어 스냅샷 — 진짜 장면 딥링크(?scene=…)용 */
  getScene?: () => {
    mode: ViewerMode;
    lat: number;
    lng: number;
    altitude: number;
    prefs: LayerPrefs;
    asOf?: string | null;
  } | null;
  onTour: () => void;
  onHelp: () => void;
  /** 지구본 조작키 안내 */
  onOpenControlsGuide?: () => void;
  onOpenSources?: () => void;
  onOpenPurposeJob?: () => void;
  onOpenParchment?: () => void;
  /** 상단 「항로 위험도」 — 전 세계 항구로 항로 위험도 창을 연다 */
  onOpenRouteRisk?: () => void;
  /** 좌 서랍 — 레이어 / 설정 / 데이터 */
  onOpenLayers?: () => void;
  onOpenSettings?: () => void;
  onOpenData?: () => void;
  siteName?: string;
  /** 드롭다운 가로 정렬 — 좌상단 햄버거는 left (기본 right는 우측 유틸용) */
  menuAlign?: "left" | "right";
  /**
   * 상단 「메뉴」 드롭다운 안에 넣을 때 — 자체 테두리·배경·내부 스크롤을 빼고
   * 항목 목록만 그린다. 스크롤은 바깥 창이 맡는다.
   */
  flat?: boolean;
  /** 항목을 골라 창을 접을 때 (보통 선택값을 받는다) */
  onAction?: () => void;
  /**
   * 메뉴 맨 끝에 붙는 다른 화면 링크 — 영어 지구본에서 상단 바 밖으로 뺀
   * 「한국 시사점(Korea brief)」처럼, 늘 펼쳐 두지 않아도 되는 문이 여기로 온다.
   */
  footerLink?: { href: string; label: string; hint?: string };
};

const MENU_COPY = {
  ko: {
    trigger: "메뉴",
    triggerAria: "유틸리티 메뉴 열기",
    layers: "레이어",
    settings: "화면 설정",
    data: "데이터·출처",
    tour: "투어",
    discord: "디스코드",
    sceneLink: "장면 링크",
    sceneCopied: "링크 복사됨",
    sceneFail: "복사 실패",
    share: "공유",
    shareBusy: "공유 중…",
    help: "도움말",
    controls: "조작키",
    purposeJob: "무엇을 볼까요?",
    sources: "데이터 출처",
    parchment: "출처 양피지 (8)",
    routeRisk: "항로 위험도",
    recordClip: "짧은 녹화",
    recordClipBusy: "녹화 중…",
  },
  en: {
    trigger: "Menu",
    triggerAria: "Open utility menu",
    layers: "Layers",
    settings: "Display",
    data: "Sources",
    tour: "Tour",
    discord: "Discord",
    sceneLink: "Scene link",
    sceneCopied: "Link copied",
    sceneFail: "Copy failed",
    share: "Share",
    shareBusy: "Sharing…",
    help: "Help",
    controls: "Controls",
    purposeJob: "What to see?",
    sources: "Data sources",
    parchment: "Source guide (8)",
    routeRisk: "Route risk",
    recordClip: "Short clip",
    recordClipBusy: "Recording…",
  },
} as const;

/**
 * 우상단 유틸(투어·공유·도움말·출처)을 하나로 묶은 드롭다운.
 */
export function UtilityChromeMenu({
  lang,
  showProTip = true,
  captureFrame,
  recordClip,
  recordClipBusy = false,
  getScene,
  onTour,
  onHelp,
  onOpenControlsGuide,
  onOpenSources,
  onOpenPurposeJob,
  onOpenParchment,
  onOpenRouteRisk,
  onOpenLayers,
  onOpenSettings,
  onOpenData,
  siteName = "CONFLICT-VIEW",
  menuAlign = "right",
  flat = false,
  onAction,
  footerLink,
}: UtilityChromeMenuProps) {
  const copy = MENU_COPY[lang] ?? MENU_COPY.ko;
  const tipCopy = PARCHMENT_PRO_TIP_COPY[lang] ?? PARCHMENT_PRO_TIP_COPY.ko;
  const menuId = useId();
  const light = useBasemapTone() === "light";
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [sceneStatus, setSceneStatus] = useState<"idle" | "ok" | "fail">("idle");

  const dismiss = useCallback(() => {
    setOpen(false);
    setTipsOpen(false);
    setSceneStatus("idle");
    onAction?.();
  }, [onAction]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) dismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, dismiss]);

  const runAndClose = useCallback(
    (action: () => void) => {
      dismiss();
      action();
    },
    [dismiss],
  );

  const handleShare = useCallback(async () => {
    if (shareBusy) return;
    trackEvent("share_view_click", undefined, { lang });
    setShareBusy(true);
    try {
      const canvas = await captureFrame();
      if (!canvas) return;
      const url = typeof window !== "undefined" ? window.location.host : "";
      const blob = await captureMapAsImage(canvas, { siteName, url });
      if (!blob) return;
      const filename = `${siteName.replace(/\s+/g, "-")}-${Date.now()}.png`;
      await shareOrDownloadImageBlob(
        blob,
        filename,
        siteName,
        lang === "en" ? `Captured from ${siteName}` : `${siteName}에서 캡처`,
      );
      trackEvent("share_view_success", undefined, { lang });
      dismiss();
    } finally {
      setShareBusy(false);
    }
  }, [dismiss, captureFrame, lang, shareBusy, siteName]);

  const handleSceneLink = useCallback(async () => {
    if (typeof window === "undefined") return;
    // 카메라·모드·레이어가 담긴 진짜 딥링크(?scene=…). 없으면 현재 URL 폴백.
    const scene = getScene?.();
    const href = scene ? buildSceneUrl(window.location.origin, scene) : window.location.href;
    if (!href) return;
    try {
      await navigator.clipboard.writeText(href);
      setSceneStatus("ok");
      trackEvent("scene_link_copy", { deep: scene ? 1 : 0 }, { lang });
      window.setTimeout(() => setSceneStatus("idle"), 1600);
    } catch {
      setSceneStatus("fail");
      window.setTimeout(() => setSceneStatus("idle"), 1600);
    }
  }, [getScene, lang]);

  const handleDiscord = useCallback(() => {
    if (!DISCORD_INVITE) return;
    trackEvent("discord_click", undefined, { lang });
    window.open(DISCORD_INVITE, "_blank", "noopener,noreferrer");
    dismiss();
  }, [dismiss, lang]);

  const itemClass = light
    ? "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-caption font-medium text-slate-800 transition hover:bg-slate-100 disabled:opacity-55"
    : "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-caption font-medium text-sky-50/95 transition hover:bg-sky-400/12 disabled:opacity-55";

  /** 좌측 메뉴 드롭다운 안에서는 햄버거를 한 번 더 누르지 않고 항목을 바로 보여 줌 */
  const inlineInDrawer = menuAlign === "left" || flat;
  const menuVisible = inlineInDrawer || open;

  const menuBody = (
    <div
      className={
        flat
          ? "space-y-0.5"
          : "max-h-[min(70vh,calc(100dvh-5.5rem))] space-y-0.5 overflow-y-auto p-1.5"
      }
    >
      {onOpenLayers || onOpenSettings || onOpenData ? (
        <div className="space-y-0.5 pb-1">
          {onOpenLayers ? (
            <button
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => runAndClose(onOpenLayers)}
            >
              <LineIcon name="layers" />
              <span>{copy.layers}</span>
            </button>
          ) : null}
          {onOpenSettings ? (
            <button
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => runAndClose(onOpenSettings)}
            >
              <LineIcon name="settings" />
              <span>{copy.settings}</span>
            </button>
          ) : null}
          {onOpenData ? (
            <button
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => runAndClose(onOpenData)}
            >
              <LineIcon name="target" />
              <span>{copy.data}</span>
            </button>
          ) : null}
          <div
            className={`my-1 border-t ${light ? "border-slate-200" : "border-sky-300/15"}`}
            role="separator"
          />
        </div>
      ) : null}

      {showProTip ? (
        <div className="rounded-lg">
          <button
            type="button"
            role="menuitem"
            aria-expanded={tipsOpen}
            className={`${itemClass} ${light ? "text-amber-800" : "text-[#f0d9a8]"}`}
            onClick={() => setTipsOpen((prev) => !prev)}
          >
            <LineIcon name="spark" />
            <span>{tipCopy.label}</span>
            <span aria-hidden className="ml-auto text-micro opacity-70">
              {tipsOpen ? "▴" : "▾"}
            </span>
          </button>
          {tipsOpen ? (
            <ol
              className={`m-0 space-y-1.5 px-2.5 pb-2 pt-0.5 text-meta leading-snug ${
                light ? "text-slate-600" : "text-sky-100/75"
              }`}
            >
              {tipCopy.tips.map((tip, index) => (
                <li key={tip} className="flex gap-1.5">
                  <span className="shrink-0 tabular-nums opacity-60">{index + 1}.</span>
                  <span>{tip}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}

      {onOpenPurposeJob ? (
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => runAndClose(onOpenPurposeJob)}
        >
          <LineIcon name="target" />
          <span>{copy.purposeJob}</span>
        </button>
      ) : null}

      <button
        type="button"
        role="menuitem"
        className={itemClass}
        onClick={() => runAndClose(onTour)}
      >
        <LineIcon name="play" />
        <span>{copy.tour}</span>
      </button>

      {onOpenRouteRisk ? (
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => runAndClose(onOpenRouteRisk)}
        >
          <LineIcon name="anchor" />
          <span>{copy.routeRisk}</span>
        </button>
      ) : null}

      {DISCORD_INVITE ? (
        <button
          type="button"
          role="menuitem"
          className={`${itemClass} text-[#c4b5fd]`}
          onClick={handleDiscord}
        >
          <LineIcon name="chat" />
          <span>{copy.discord}</span>
        </button>
      ) : null}

      <button
        type="button"
        role="menuitem"
        className={itemClass}
        onClick={() => void handleSceneLink()}
      >
        <LineIcon name="link" />
        <span>
          {sceneStatus === "ok"
            ? copy.sceneCopied
            : sceneStatus === "fail"
              ? copy.sceneFail
              : copy.sceneLink}
        </span>
      </button>

            <button
              type="button"
              role="menuitem"
              disabled={shareBusy}
              className={itemClass}
              onClick={() => void handleShare()}
            >
              <LineIcon name={shareBusy ? "clock" : "share"} />
              <span>{shareBusy ? copy.shareBusy : copy.share}</span>
            </button>

            {recordClip ? (
              <button
                type="button"
                role="menuitem"
                disabled={recordClipBusy || shareBusy}
                className={itemClass}
                onClick={() => {
                  void (async () => {
                    await recordClip();
                    dismiss();
                  })();
                }}
              >
                <LineIcon name={recordClipBusy ? "clock" : "record"} />
                <span>
                  {recordClipBusy ? copy.recordClipBusy : copy.recordClip}
                </span>
              </button>
            ) : null}

            <button
              type="button"
              role="menuitem"
              className={itemClass}
              onClick={() => runAndClose(onHelp)}
            >
        <LineIcon name="help" />
        <span>{copy.help}</span>
      </button>

      {onOpenControlsGuide ? (
        <button
          type="button"
          role="menuitem"
          className={itemClass}
          onClick={() => runAndClose(onOpenControlsGuide)}
        >
          <LineIcon name="keyboard" />
          <span>{copy.controls}</span>
        </button>
      ) : null}

      {onOpenSources ? (
        <button
          type="button"
          role="menuitem"
          className={`${itemClass} text-sky-200`}
          onClick={() => runAndClose(onOpenSources)}
        >
          <LineIcon name="books" />
          <span>{copy.sources}</span>
        </button>
      ) : null}

      {onOpenParchment ? (
        <button
          type="button"
          role="menuitem"
          className={`${itemClass} text-amber-100`}
          onClick={() => runAndClose(onOpenParchment)}
        >
          <LineIcon name="document" />
          <span>{copy.parchment}</span>
        </button>
      ) : null}

      {footerLink ? (
        <>
          <div
            className={`my-1 border-t ${light ? "border-slate-200" : "border-sky-300/15"}`}
            role="separator"
          />
          <Link
            role="menuitem"
            href={footerLink.href}
            title={footerLink.hint}
            className={itemClass}
            onClick={dismiss}
          >
            <span aria-hidden>⇢</span>
            <span>{footerLink.label}</span>
          </Link>
        </>
      ) : null}
    </div>
  );

  if (flat) {
    return (
      <div ref={rootRef} role="menu" aria-label={copy.trigger} className="w-full">
        {menuBody}
      </div>
    );
  }

  if (inlineInDrawer) {
    return (
      <div
        ref={rootRef}
        id="utility-chrome-menu-trigger"
        role="menu"
        aria-label={copy.trigger}
        className={`w-[min(calc(100vw-1.5rem),15.5rem)] overflow-hidden rounded-2xl border shadow-[0_16px_40px_rgba(15,23,42,0.18)] ${
          light
            ? "border-slate-200 bg-white"
            : "border-sky-300/20 bg-[#0c1a2e]/94 backdrop-blur-md"
        }`}
      >
        {menuBody}
      </div>
    );
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        id="utility-chrome-menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={copy.triggerAria}
        onClick={() => setOpen((prev) => !prev)}
        className={`map-chrome-control flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3 text-meta font-medium shadow-lg transition ${
          light
            ? "border-slate-300 bg-white text-slate-900 hover:bg-slate-50"
            : "border-sky-200/15 bg-[#1e3a5f]/55 text-sky-50/90 backdrop-blur-md hover:border-sky-200/30 hover:bg-[#254875]/65"
        }`}
      >
        <span aria-hidden>☰</span>
        <span>{copy.trigger}</span>
        <span aria-hidden className="text-micro opacity-70">
          {open ? "▴" : "▾"}
        </span>
      </button>

      {menuVisible ? (
        <div
          id={menuId}
          role="menu"
          aria-label={copy.trigger}
          className={`absolute top-[calc(100%+0.4rem)] right-0 z-[600] w-[min(calc(100vw-1.5rem),15.5rem)] overflow-hidden rounded-2xl border shadow-[0_16px_40px_rgba(15,23,42,0.18)] ${
            light
              ? "border-slate-200 bg-white"
              : "border-sky-300/20 bg-[#0c1a2e]/94 backdrop-blur-md"
          }`}
        >
          {menuBody}
        </div>
      ) : null}
    </div>
  );
}
