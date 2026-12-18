"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useBasemapTone } from "@/hooks/useBasemapTone";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { zc } from "@/lib/uiStack";
import {
  menuPanelBox,
  subscribeTopMenu,
  TOP_MENU_HEIGHT_FALLBACK,
  TOP_MENU_WIDTH_PX,
  type MenuPanelBox,
} from "@/lib/topMenu";

type TopMenuDropdownProps = {
  lang: LabelLanguage;
  /**
   * 펼친 창 안쪽 — 메뉴 항목과 레일 슬롯.
   * 함수로 주면 닫기 함수를 받는다 (항목을 고른 뒤 창을 접을 때).
   */
  children?: ReactNode | ((close: () => void) => ReactNode);
  /** 투어·가이드가 강제로 펼칠 때 */
  forceOpen?: boolean;
  /**
   * 첫 방문 투어 스포트라이트가 잡는 id.
   * 왼쪽 서랍 손잡이를 없앤 뒤에도 투어 단계(`#chrome-menu-peep`)가 살아 있게 같은 id를 쓴다.
   */
  triggerId?: string;
  className?: string;
};

/**
 * 상단 좌측 「메뉴」 버튼과 반투명 드롭다운.
 *
 * 왼쪽 가장자리 호버 서랍(HoverSideDrawer side="left")을 대신한다.
 * 창은 body로 포털해 상단 바의 쌓임 맥락에 갇히지 않게 하고,
 * 닫힌 동안에도 자식을 마운트해 둔다 — 안쪽 레일 슬롯(`#chrome-left-rail-slot`)에
 * DashboardOverlayHost가 포털로 넣는 위젯이 상태를 잃지 않게.
 */
export function TopMenuDropdown({
  lang,
  children,
  forceOpen = false,
  triggerId,
  className = "",
}: TopMenuDropdownProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [box, setBox] = useState<MenuPanelBox | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const light = useBasemapTone() === "light";
  const visible = open || forceOpen;

  useEffect(() => {
    setMounted(true);
  }, []);

  const measure = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === "undefined") return null;
    const rect = el.getBoundingClientRect();
    return menuPanelBox(
      { top: rect.top, bottom: rect.bottom, left: rect.left },
      { width: window.innerWidth, height: window.innerHeight },
    );
  }, []);

  const openMenu = useCallback(() => {
    setBox(measure());
    setOpen(true);
  }, [measure]);

  const closeMenu = useCallback(() => setOpen(false), []);

  /** 바깥 클릭·Escape로 닫기 — 펼친 동안에만 듣는다 */
  useEffect(() => {
    if (!visible) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [visible]);

  /** 화면 크기가 바뀌면 자리·높이 다시 계산 */
  useEffect(() => {
    if (!visible) return;
    const sync = () => setBox(measure());
    window.addEventListener("resize", sync);
    window.addEventListener("scroll", sync, true);
    return () => {
      window.removeEventListener("resize", sync);
      window.removeEventListener("scroll", sync, true);
    };
  }, [visible, measure]);

  /** 첫 방문 투어 등 다른 트리에서 펼치기/닫기 요청 */
  useEffect(
    () => subscribeTopMenu(openMenu, closeMenu),
    [openMenu, closeMenu],
  );

  useEffect(() => {
    if (!forceOpen) return;
    setBox(measure());
  }, [forceOpen, measure]);

  const label = lang === "en" ? "Menu" : "메뉴";
  const closeLabel = lang === "en" ? "Close menu" : "메뉴 닫기";

  const triggerClass = light
    ? "whitespace-nowrap rounded-full border px-2.5 py-0.5 text-meta font-semibold tracking-wide shadow-none transition " +
      (visible
        ? "border-cyan-700/60 bg-cyan-700/15 text-slate-900"
        : "border-slate-400/50 bg-white/65 text-slate-900 hover:border-cyan-700/45 hover:bg-cyan-700/10")
    : "whitespace-nowrap rounded-[2px] border px-2.5 py-1 font-mono text-micro font-semibold uppercase tracking-[0.1em] shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition " +
      (visible
        ? "border-cv-amber/60 bg-cv-amber/10 text-cv-amberText"
        : "border-cv-termLine bg-cv-termBg/95 text-cv-termText hover:border-cv-amber/50 hover:text-cv-amberText");

  const panelClass = light
    ? "border-slate-300/70 bg-white/95"
    : "border-cv-termLine bg-cv-termBg text-cv-termText";

  const panel = (
    <div
      ref={panelRef}
      id={panelId}
      role="dialog"
      aria-label={label}
      aria-hidden={!visible}
      data-top-menu-panel={visible ? "open" : "closed"}
      className={`fixed ${zc("navMenu")} flex flex-col overflow-hidden border transition-[opacity,transform] duration-150 ease-out ${
        light ? "rounded-2xl shadow-[0_24px_60px_rgba(3,10,22,0.45)]" : "rounded-[2px] shadow-[0_18px_48px_rgba(0,0,0,0.7)]"
      } ${
        visible
          ? "pointer-events-auto translate-y-0 opacity-100"
          : "pointer-events-none invisible -translate-y-1 opacity-0"
      } ${panelClass}`}
      style={{
        top: `${box?.top ?? 0}px`,
        left: `${box?.left ?? 0}px`,
        width: `${box?.width ?? TOP_MENU_WIDTH_PX}px`,
        maxHeight: box ? `${box.maxHeight}px` : TOP_MENU_HEIGHT_FALLBACK,
      }}
    >
      <div
        className={`flex shrink-0 items-center justify-between gap-2 border-b px-3 py-1.5 ${
          light ? "border-slate-200" : "border-cv-termLine bg-cv-termPanel"
        }`}
      >
        <span
          className={`text-micro font-semibold uppercase tracking-[0.22em] ${
            light ? "text-slate-500" : "font-mono text-cv-amberText"
          }`}
        >
          {label}
        </span>
        <button
          type="button"
          onClick={() => {
            setOpen(false);
            triggerRef.current?.focus();
          }}
          aria-label={closeLabel}
          className={`px-1.5 text-meta leading-none transition ${
            light
              ? "rounded-full text-slate-500 hover:text-slate-900"
              : "rounded-[2px] text-cv-termMuted hover:text-cv-amberText"
          }`}
        >
          {"\u2715"}
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
        {typeof children === "function" ? children(closeMenu) : children}
      </div>
    </div>
  );

  return (
    <div className={`relative shrink-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        id={triggerId}
        aria-haspopup="dialog"
        aria-expanded={visible}
        aria-controls={panelId}
        aria-label={label}
        onClick={() => (visible ? closeMenu() : openMenu())}
        className={triggerClass}
        data-top-menu-trigger="1"
      >
        <span aria-hidden className="mr-1">
          {"\u2630"}
        </span>
        <span>{label}</span>
        <span aria-hidden className="ml-1 opacity-70">
          {visible ? "\u25B4" : "\u25BE"}
        </span>
      </button>
      {mounted ? createPortal(panel, document.body) : null}
    </div>
  );
}
