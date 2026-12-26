"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DESK_LABEL, DESK_NUM } from "@/components/globe/desk/DeskPanel";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { formatCoordinateLabel } from "@/lib/tankerGlobalPlaces";
import {
  tankerVipContactLabel,
  tankerVipTypeLabel,
  type TankerVipContact,
  type TankerVipDetectionMode,
  type TankerVipSurge,
  type TankerVipSurgeTrigger,
} from "@/lib/tankerVipSurge";
import { tankerSurgeTrailStatus } from "@/lib/tankerSurgeTrails";
import { classifyGovCommandAircraft, govCommandShortLabel } from "@/lib/govCommandAircraft";
import { zc } from "@/lib/uiStack";

function triggerLabel(
  trigger: TankerVipSurgeTrigger,
  en: boolean,
  mode: TankerVipDetectionMode,
): string {
  if (trigger === "tankers_converging") {
    return en ? "Tankers 4+ converging" : "급유기 4대+ 수렴";
  }
  const global = mode === "global_cluster";
  if (trigger === "tankers") {
    if (global) return en ? "Tankers 6+" : "급유기 6대+";
    return en ? "Tankers 3+" : "급유기 3대+";
  }
  if (trigger === "vip") {
    if (global) return en ? "VIP 3+" : "VIP 3대+";
    return en ? "VIP 2+" : "VIP 2대+";
  }
  if (global) return en ? "8+ combined" : "합산 8대+";
  return en ? "4+ combined" : "합산 4대+";
}

function kindLabel(kind: TankerVipContact["kind"], en: boolean): string {
  if (kind === "vip") return "VIP";
  return en ? "Tanker" : "급유기";
}

function trailStatusLabel(contact: TankerVipContact, en: boolean): string {
  const status = tankerSurgeTrailStatus(contact);
  if (!status.hasLine) return en ? "recording track" : "관측 누적 중";
  return en ? `track ${status.points} pts` : `궤적 ${status.points}점`;
}

/**
 * 집결 상세 — 어느 곳에 어떤 기체가 모였는지 보여 준다.
 * 이름을 누르면 그 집결지 중심으로 지구본을 옮긴다.
 * 전역 클러스터는 「전역 클러스터」 표시와 함께 실제로 잰 반경·방향만 적는다.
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
    <div className="text-cv-termText">
      <div className="mb-1 flex items-baseline justify-between gap-2 px-0.5">
        <span className={DESK_LABEL}>
          {en ? "Tanker · VIP government aircraft" : "공중급유기 · VIP 정부기"}
        </span>
        <span className={`${DESK_NUM} text-micro text-cv-termMuted`}>{en ? "live ADS-B" : "실시간 ADS-B"}</span>
      </div>

      {surges.map((surge) => {
        const mode: TankerVipDetectionMode = surge.detectionMode ?? "strategic_region";
        const global = mode === "global_cluster";
        const hasHeading = typeof surge.dominantHeadingDeg === "number";
        return (
          <div
            key={surge.regionId}
            data-tanker-vip-surge-region={surge.regionId}
            data-tanker-vip-surge-mode={mode}
            className="mt-1 rounded-[2px] border border-cv-termLine bg-cv-termPanel p-1.5 first:mt-0"
          >
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-tanker-vip-surge-fly={surge.regionId}
                onClick={() => onFlyTo(surge.center.lat, surge.center.lng)}
                title={en ? "Fly to this location" : "이 위치로 이동"}
                className="flex min-w-0 flex-1 items-center gap-1.5 text-left text-meta font-semibold text-cv-termText transition hover:text-cv-amberText"
              >
                <span className="truncate">{en ? surge.regionName.en : surge.regionName.ko}</span>
                <span className={`${DESK_NUM} ml-auto shrink-0 text-micro font-normal text-cv-termMuted`}>
                  {en ? "go →" : "이동 →"}
                </span>
              </button>
              {global ? (
                <span
                  data-tanker-vip-global-chip
                  className="shrink-0 rounded-[2px] border border-[#a855f7]/60 bg-[#a855f7]/15 px-1 font-mono text-micro text-[#e9d5ff]"
                >
                  {en ? "Global cluster" : "전역 클러스터"}
                </span>
              ) : null}
            </div>

            <div className={`mt-1 flex flex-wrap items-center gap-1 font-mono text-micro text-cv-text2 ${DESK_NUM}`}>
              <span data-tanker-vip-count="tanker">
                {en ? `Tankers ${surge.tankerCount}` : `급유기 ${surge.tankerCount}`}
              </span>
              <span data-tanker-vip-count="vip">
                {en ? `VIP ${surge.vipCount}` : `VIP ${surge.vipCount}`}
              </span>
              {surge.triggers.map((trigger) => (
                <span
                  key={trigger}
                  data-tanker-vip-trigger={trigger}
                  className="rounded-[2px] border border-cv-amber/45 px-1 text-cv-amberText"
                >
                  {triggerLabel(trigger, en, mode)}
                </span>
              ))}
            </div>

            {global ? (
              <div
                data-tanker-vip-observed
                className={`mt-1 flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-micro text-cv-termMuted ${DESK_NUM}`}
              >
                <span className="tabular-nums">
                  {en
                    ? `radius ${surge.observedRadiusKm} km`
                    : `관측 반경 ${surge.observedRadiusKm} km`}
                </span>
                <span className="tabular-nums">
                  {formatCoordinateLabel(surge.center.lat, surge.center.lng, en)}
                </span>
                {hasHeading ? (
                  <span className="tabular-nums">
                    {en
                      ? `heading ${surge.dominantHeadingDeg}° · ${surge.headingConvergedCount}/${surge.headingObservedCount} same direction`
                      : `방향 ${surge.dominantHeadingDeg}° · ${surge.headingConvergedCount}/${surge.headingObservedCount}대 수렴`}
                  </span>
                ) : null}
              </div>
            ) : null}

            <ul className="mt-1 divide-y divide-cv-termLine/60">
              {surge.aircraft.map((contact) => {
                const typeLabel = tankerVipTypeLabel(contact.type);
                // E-4B · VC-25 같은 정부 지휘기·전용기 — 기종·콜사인으로 가려지면 특별 배지
                const govCommand = classifyGovCommandAircraft({
                  type: contact.type,
                  callsign: contact.callsign,
                });
                return (
                  <li
                    key={contact.hex || contact.id}
                    data-tanker-vip-aircraft={contact.hex || contact.id}
                    className="flex items-center gap-1.5 py-0.5 font-mono text-micro"
                  >
                    <span
                      className={`shrink-0 rounded-[2px] border px-1 ${
                        contact.kind === "vip"
                          ? "border-cv-info/40 bg-cv-info/15 text-cv-info"
                          : "border-cv-amber/45 bg-cv-amber/15 text-cv-amberText"
                      }`}
                    >
                      {kindLabel(contact.kind, en)}
                    </span>
                    <span
                      data-tanker-vip-label={contact.hex || contact.id}
                      className="truncate text-cv-termText"
                    >
                      {tankerVipContactLabel(contact)}
                    </span>
                    {typeLabel ? (
                      <span className="shrink-0 text-cv-termMuted">{typeLabel}</span>
                    ) : null}
                    {govCommand ? (
                      <span
                        data-gov-command-tag={govCommand.class}
                        title={en ? govCommand.label : govCommand.labelKo}
                        className="shrink-0 rounded-[2px] border border-cv-warn/60 bg-cv-warn/10 px-1 font-bold text-cv-warn"
                      >
                        {govCommandShortLabel(govCommand)}
                      </span>
                    ) : null}
                    <span
                      data-tanker-vip-trail={contact.hex || contact.id}
                      className="ml-auto shrink-0 text-cv-termMuted"
                    >
                      {trailStatusLabel(contact, en)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}

      <p className="mt-1.5 px-0.5 text-micro leading-snug text-cv-termMuted">
        {en
          ? "Counts only aircraft currently airborne and visible on ADS-B. Inside the fixed strategic regions a surge is 3+ tankers, 2+ VIP aircraft, or 4+ combined. Elsewhere a cluster needs 6+ tankers within 700 km, 4+ tankers converging on one heading, 3+ VIP, or 8+ combined. Purple trails connect stored or observed positions only; with one point no line is drawn."
          : "지금 ADS-B에 떠 있는 기체만 셉니다. 고정 전략 권역 안은 급유기 3대 이상, VIP 2대 이상, 또는 합산 4대 이상이면 집결로 봅니다. 권역 밖은 반경 700 km 안에 급유기 6대 이상, 급유기 4대 이상이 같은 방향(±45°)으로 수렴, VIP 3대 이상, 또는 합산 8대 이상일 때만 집결로 봅니다. 보라색 궤적은 저장·관측된 위치만 잇고, 한 점뿐이면 선을 긋지 않습니다."}
      </p>
    </div>
  );
}

/**
 * 상단 상황 알약 옆의 「급유기·VIP 집결」 배지.
 *
 * 집결이 있을 때만 나타난다. 누르면 권역·클러스터별 기체 목록이 열리고, 이름을 누르면
 * 그곳으로 시점이 간다. 자료가 없으면 아무것도 그리지 않는다.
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
  const hasGlobal = surges.some((surge) => surge.detectionMode === "global_cluster");
  const unitEn = hasGlobal
    ? `${surges.length} cluster${surges.length > 1 ? "s" : ""}`
    : `${surges.length} region${surges.length > 1 ? "s" : ""}`;
  const unitKo = hasGlobal ? `${surges.length}곳` : `${surges.length}개 권역`;
  const badgeLabel = en
    ? `Tanker and VIP government aircraft surge: ${unitEn}, ${aircraftTotal} aircraft`
    : `공중급유기·VIP 정부기 집결 ${unitKo}, ${aircraftTotal}대`;

  return (
    <section
      ref={rootRef}
      data-tanker-vip-surge-badge
      data-tanker-vip-surge-has-global={hasGlobal ? "1" : "0"}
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
            : "공중급유기·VIP 정부기가 한곳에 모였습니다. 눌러서 상세 보기"
        }
        className={`flex items-center gap-1 whitespace-nowrap rounded-[2px] border px-2 py-1 font-mono text-micro font-semibold shadow-[0_6px_18px_rgba(0,0,0,0.5)] transition ${
          hasGlobal
            ? open
              ? "border-[#a855f7]/70 bg-[#a855f7]/15 text-[#e9d5ff]"
              : "border-cv-termLine bg-cv-termBg text-cv-termText hover:border-[#a855f7]/70"
            : open
              ? "border-cv-amber/70 bg-cv-amber/15 text-cv-amberText"
              : "border-cv-termLine bg-cv-termBg text-cv-termText hover:border-cv-amber/60"
        }`}
      >
        <span aria-hidden className={hasGlobal ? "text-[#c084fc]" : "text-cv-amberText"}>✈</span>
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
          className={`absolute right-0 top-full ${zc("panel")} mt-1 max-h-[min(70vh,32rem)] w-[min(24rem,calc(100vw-1.5rem))] overflow-y-auto rounded-[2px] border border-cv-termLine bg-cv-termBg p-2 font-mono text-micro text-cv-termText shadow-[0_12px_32px_rgba(0,0,0,0.65)]`}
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
