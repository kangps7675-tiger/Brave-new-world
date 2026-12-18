"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { LabelLanguage } from "@/lib/layerPrefs";
import type { TankerVipContact, TankerVipSurge, TankerVipSurgeTrigger } from "@/lib/tankerVipSurge";
import { zc } from "@/lib/uiStack";

function triggerLabel(trigger: TankerVipSurgeTrigger, en: boolean): string {
  if (trigger === "tankers") return en ? "Tankers 3+" : "급유기 3대+";
  if (trigger === "vip") return en ? "VIP 2+" : "VIP 2대+";
  return en ? "4+ combined" : "합산 4대+";
}

function contactName(contact: TankerVipContact): string {
  return contact.callsign || contact.registration || contact.hex.toUpperCase();
}

function kindLabel(kind: TankerVipContact["kind"], en: boolean): string {
  if (kind === "vip") return "VIP";
  return en ? "Tanker" : "급유기";
}

/**
 * 집결 상세 — 어느 권역에 어떤 기체가 모였는지 보여 준다.
 * 권역 이름을 누르면 그 권역 중심으로 지구본을 옮긴다.
 */
export function TankerVipSurgePanel({
  lang,
  surges,
  onFlyTo,
}: {
  lang: LabelLanguage;
  surges: readonly TankerVipSurge[];
  onFlyTo: (lat: number, lng: number) => void;
}) {
  const en = lang === "en";
  return (
    <div className="text-cv-text">
      <div className="mb-1 flex items-baseline justify-between gap-2 px-0.5">
        <span className="font-mono text-micro uppercase tracking-[0.12em] text-amber-200/80">
          {en ? "Tanker · VIP government aircraft" : "공중급유기 · VIP 정부기"}
        </span>
        <span className="text-micro text-cv-text3">{en ? "live ADS-B" : "실시간 ADS-B"}</span>
      </div>

      {surges.map((surge) => (
        <div
          key={surge.regionId}
          data-tanker-vip-surge-region={surge.regionId}
          className="mt-1 rounded border border-amber-500/20 bg-amber-500/[0.04] p-1.5 first:mt-0"
        >
          <button
            type="button"
            data-tanker-vip-surge-fly={surge.regionId}
            onClick={() => onFlyTo(surge.center.lat, surge.center.lng)}
            title={en ? "Fly to this region" : "이 권역으로 이동"}
            className="flex w-full items-center gap-1.5 text-left text-meta font-semibold text-amber-50 transition hover:text-amber-200"
          >
            <span className="truncate">{en ? surge.regionName.en : surge.regionName.ko}</span>
            <span className="ml-auto shrink-0 font-mono text-micro font-normal text-amber-200/80">
              {en ? "go →" : "이동 →"}
            </span>
          </button>

          <div className="mt-1 flex flex-wrap items-center gap-1 font-mono text-micro text-amber-100/85">
            <span data-tanker-vip-count="tanker">
              {en ? `Tankers ${surge.tankerCount}` : `급유기 ${surge.tankerCount}`}
            </span>
            <span data-tanker-vip-count="vip">
              {en ? `VIP ${surge.vipCount}` : `VIP ${surge.vipCount}`}
            </span>
            {surge.triggers.map((trigger) => (
              <span
                key={trigger}
                className="rounded-sm border border-amber-400/30 px-1 text-amber-200/80"
              >
                {triggerLabel(trigger, en)}
              </span>
            ))}
          </div>

          <ul className="mt-1 divide-y divide-amber-500/10">
            {surge.aircraft.map((contact) => (
              <li
                key={contact.hex || contact.id}
                data-tanker-vip-aircraft={contact.hex || contact.id}
                className="flex items-center gap-1.5 py-0.5 font-mono text-micro"
              >
                <span
                  className={`shrink-0 rounded-sm px-1 ${
                    contact.kind === "vip"
                      ? "bg-sky-500/20 text-sky-100"
                      : "bg-amber-500/20 text-amber-100"
                  }`}
                >
                  {kindLabel(contact.kind, en)}
                </span>
                <span className="truncate text-cv-text">{contactName(contact)}</span>
                {contact.type ? (
                  <span className="ml-auto shrink-0 text-cv-text3">{contact.type}</span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}

      <p className="mt-1.5 px-0.5 text-micro leading-snug text-cv-text3">
        {en
          ? "Counts only aircraft currently airborne and visible on ADS-B in each region. A surge is 3+ tankers, 2+ VIP aircraft, or 4+ combined."
          : "지금 ADS-B에 떠 있는 기체만 권역별로 셉니다. 급유기 3대 이상, VIP 2대 이상, 또는 합산 4대 이상이면 집결로 봅니다."}
      </p>
    </div>
  );
}

/**
 * 상단 상황 알약 옆의 「급유기·VIP 집결」 배지.
 *
 * 집결이 있을 때만 나타난다. 누르면 권역별 기체 목록이 열리고, 권역 이름을 누르면
 * 그 권역으로 시점이 간다. 자료가 없으면 아무것도 그리지 않는다.
 */
export function TankerVipSurgeBadge({
  lang,
  surges,
  compact = false,
  onFlyTo,
}: {
  lang: LabelLanguage;
  surges: readonly TankerVipSurge[];
  compact?: boolean;
  onFlyTo: (lat: number, lng: number) => void;
}) {
  const en = lang === "en";
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  useEffect(() => {
    if (surges.length === 0 && open) setOpen(false);
  }, [open, surges.length]);

  if (surges.length === 0) return null;

  const aircraftTotal = surges.reduce((sum, surge) => sum + surge.totalCount, 0);
  const badgeLabel = en
    ? `Tanker and VIP government aircraft surge: ${surges.length} region${surges.length > 1 ? "s" : ""}, ${aircraftTotal} aircraft`
    : `공중급유기·VIP 정부기 집결 ${surges.length}개 권역, ${aircraftTotal}대`;

  return (
    <section
      ref={rootRef}
      data-tanker-vip-surge-badge
      aria-label={en ? "Tanker and VIP surge signal" : "급유기·VIP 집결 신호"}
      className="pointer-events-auto relative"
    >
      <button
        type="button"
        id="tanker-vip-surge-toggle"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-haspopup="dialog"
        aria-label={badgeLabel}
        title={
          en
            ? "Tanker / VIP government aircraft are clustering. Open details."
            : "공중급유기·VIP 정부기가 한 권역에 모였습니다. 눌러서 상세 보기"
        }
        className={`flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-meta shadow-lg transition ${
          open
            ? "border-amber-400/70 bg-amber-500/20 text-amber-50"
            : "border-amber-400/50 bg-[#2a1d08]/85 text-amber-100 hover:border-amber-300/70 hover:bg-amber-500/20"
        }`}
      >
        <span aria-hidden>✈</span>
        {compact ? (
          <span className="font-semibold tabular-nums">{surges.length}</span>
        ) : (
          <>
            <span className="font-semibold">{en ? "Tanker · VIP surge" : "급유기·VIP 집결"}</span>
            <span className="tabular-nums opacity-80">{surges.length}</span>
          </>
        )}
      </button>

      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label={en ? "Tanker and VIP surge details" : "급유기·VIP 집결 상세"}
          data-tanker-vip-surge-panel
          className={`absolute right-0 top-full ${zc("panel")} mt-1 max-h-[min(70vh,32rem)] w-[min(24rem,calc(100vw-1.5rem))] overflow-y-auto rounded-md border border-amber-400/40 bg-[#120e08]/96 p-2 shadow-2xl`}
        >
          <TankerVipSurgePanel
            lang={lang}
            surges={surges}
            onFlyTo={(lat, lng) => {
              setOpen(false);
              onFlyTo(lat, lng);
            }}
          />
        </div>
      ) : null}
    </section>
  );
}
