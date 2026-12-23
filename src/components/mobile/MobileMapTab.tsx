"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import { mobileFeedPlace } from "@/lib/mobileFeed/feedModel";
import { nearbyPlaces } from "@/lib/nearbyContext";
import { mobileAppEmptyText } from "@/lib/mobileApp/tabs";
import {
  FRONT_CHIPS,
  frontChip,
  frontChipNear,
  type FrontChipId,
} from "@/lib/mobileApp/frontChips";
import { haptic } from "@/lib/mobileApp/haptics";
import { MT } from "@/components/mobile/mobileTerminal";

const MobileFrontMap = dynamic(() => import("@/components/mobile/MobileFrontMap"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-[#02040a]" />,
});

const PAPER = MT.bg;
const INK = MT.text;
const MUTED = MT.text3;
const RULE = MT.line;

/** 지도에 한 번에 올릴 점 수 — 폰에서 마커가 서로 겹치지 않을 만큼만 */
const MAX_POINTS = 120;

/** 이 시간 안에 들어온 사건은 깜빡이는 점으로 그린다 */
const FRESH_MS = 6 * 60 * 60 * 1000;

function utcStamp(at: number): string {
  if (!Number.isFinite(at)) return "";
  return `${new Date(at).toISOString().slice(5, 16).replace("T", " ")}Z`;
}

function hasCoord(item: StackItem): boolean {
  return (
    Number.isFinite(item.lat) &&
    Number.isFinite(item.lng) &&
    !(item.lat === 0 && item.lng === 0)
  );
}

export type MobileMapSignalFocus = { lat: number; lng: number; title: string; subtitle?: string | null };

export type MobileMapTabProps = {
  items: readonly StackItem[];
  /** 지도 가운데에 놓을 사건 — 사건 파일의 「지도에서 보기」가 정한다 */
  focusId?: string | null;
  /** 첫 화면 「핵심 선행 신호」 히어로의 「지도에서 보기」가 정한 좌표 — 전선 칩을 누르면 그 해역이 앞선다 */
  signalFocus?: MobileMapSignalFocus | null;
  /** 사건 탭의 전선 칩을 눌러 들어왔을 때 — 그 해역을 먼저 본다 */
  initialChip?: FrontChipId | null;
  /** 점을 눌렀을 때 — 그 사건의 양피지 사건 파일을 연다 */
  onOpen: (id: string) => void;
  en: boolean;
};

/**
 * 폰 사건 지도 — 최근 사건 점을 지도에 찍고, 점을 누르면 그 사건 파일이 열린다.
 * 3D 지구본은 폰에서 열지 않는다. 여기는 MapLibre 2D 한 장이다.
 *
 * 위쪽 전선 칩(호르무즈·홍해·흑해·한반도·우크라이나)을 누르면 지도가 그 해역으로
 * 미끄러져 간다. 손가락으로 축소·이동하던 사람이 한 번에 돌아올 수 있게,
 * 6시간 안에 들어온 점은 옅게 깜빡여 "지금 벌어지는 일"을 눈으로 먼저 잡게 한다.
 */
export function MobileMapTab({ items, focusId = null, signalFocus = null, initialChip = null, onOpen, en }: MobileMapTabProps) {
  /** 지금 보고 있는 전선 — null이면 사건 파일이 정한 가운데 사건을 본다 */
  const [chip, setChip] = useState<FrontChipId | null>(initialChip ?? null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);

  const points = useMemo(
    () =>
      items
        .filter(hasCoord)
        .slice()
        .sort((a, b) => (Number.isFinite(b.at) ? b.at : 0) - (Number.isFinite(a.at) ? a.at : 0))
        .slice(0, MAX_POINTS),
    [items],
  );

  const focus = useMemo(
    () => points.find((p) => p.id === focusId) ?? points[0] ?? null,
    [points, focusId],
  );

  /** 칩을 눌렀을 때 가운데로 놓을 점 — 그 전선에서 가장 최근 사건 */
  const chipFocus = useMemo(() => {
    if (!chip) return null;
    return points.find((p) => frontChipNear(p.lat, p.lng, 1200) === chip) ?? null;
  }, [chip, points]);

  const active = chip ? frontChip(chip) : null;
  /** 전선 칩을 고르면 그 해역이 앞선다 — 아니면 히어로가 고른 선행 신호 자리 */
  const signalTarget = active ? null : signalFocus;
  /** 지도가 바라볼 자리 — 전선을 골랐으면 그 해역, 아니면 선행 신호, 아니면 가운데 사건 */
  const camera = active
    ? { lat: active.lat, lng: active.lng, zoom: active.zoom }
    : signalTarget
      ? { lat: signalTarget.lat, lng: signalTarget.lng, zoom: 2.8 }
      : null;
  const center = signalTarget ?? focus ?? null;

  const dots = useMemo(
    () =>
      points
        .filter((p) => p.id !== focus?.id)
        .map((p) => ({
          id: p.id,
          lat: p.lat,
          lng: p.lng,
          fresh: Number.isFinite(p.at) && now - p.at < FRESH_MS && now >= p.at,
        })),
    [points, focus?.id, now],
  );

  const freshCount = useMemo(
    () => points.filter((p) => Number.isFinite(p.at) && now - p.at < FRESH_MS && now >= p.at).length,
    [points, now],
  );

  const places = useMemo(
    () => (center ? nearbyPlaces(center.lat, center.lng, en ? "en" : "ko", 600, 3) : []),
    [center, en],
  );

  const empty = mobileAppEmptyText("map", en);

  if (!focus && !signalFocus) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 px-6 text-center">
        <p className="text-caption font-semibold" style={{ color: INK }}>
          {empty.title}
        </p>
        <p className="text-micro leading-relaxed" style={{ color: MUTED }}>
          {empty.note}
        </p>
      </div>
    );
  }

  /** 아래 카드에서 여는 사건 — 전선을 보고 있으면 그 전선의 최근 사건, 아니면 가운데 사건 */
  const cardItem = active ? (chipFocus ?? focus) : focus;
  const callout = signalTarget
    ? {
        title: signalTarget.title,
        subtitle: signalTarget.subtitle ?? (en ? "Lead signal location" : "선행 신호 위치"),
      }
    : focus
      ? {
          title: `${en ? "Event" : "사건"} · ${utcStamp(focus.at)}`,
          subtitle: mobileFeedPlace(focus.place, focus.lat, focus.lng, en),
        }
      : undefined;

  return (
    <div className="flex h-full min-h-0 flex-col" data-mobile-map-tab>
      <div className="shrink-0 border-b px-3 pb-1.5 pt-1.5" style={{ borderColor: RULE, background: MT.panel }}>
        <div
          role="group"
          aria-label={en ? "Jump to a front" : "전선으로 바로 가기"}
          className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5"
        >
          {FRONT_CHIPS.map((front) => {
            const on = chip === front.id;
            return (
              <button
                key={front.id}
                type="button"
                onClick={() => {
                  haptic("front");
                  setChip(on ? null : front.id);
                }}
                aria-pressed={on}
                data-mobile-front-chip={front.id}
                className="flex min-h-[44px] shrink-0 items-center rounded-[2px] border px-2.5 text-micro font-semibold transition-colors active:bg-cv-termLine/40 motion-reduce:transition-none"
                style={{
                  borderColor: on ? "rgba(245,158,11,0.7)" : RULE,
                  background: on ? MT.amberWash : MT.bg,
                  color: on ? MT.amber : MT.text2,
                }}
              >
                {en ? front.labelEn : front.labelKo}
              </button>
            );
          })}
        </div>
        <p className="mt-1 font-mono text-micro leading-snug tabular-nums" style={{ color: MUTED }}>
          {active
            ? en
              ? `Looking at ${active.labelEn}. Tap the chip again to go back.`
              : `${active.labelKo} 쪽을 보고 있습니다. 칩을 한 번 더 누르면 돌아갑니다.`
            : en
              ? `${points.length} events. ${freshCount > 0 ? `${freshCount} in the last 6 hours blink.` : "Tap a dot to open its case file."}`
              : `사건 ${points.length}건. ${freshCount > 0 ? `최근 6시간 ${freshCount}건이 깜빡입니다.` : "점을 누르면 그 사건 파일이 열립니다."}`}
        </p>
      </div>
      <div className="relative min-h-0 flex-1">
        <MobileFrontMap
          lat={camera ? camera.lat : (center?.lat ?? 0)}
          lng={camera ? camera.lng : (center?.lng ?? 0)}
          zoom={camera ? camera.zoom : focusId ? 4.2 : 2.4}
          interactive
          ariaLabel={en ? "Event map" : "사건 지도"}
          callout={callout}
          dots={dots}
          places={places}
          onDotClick={onOpen}
        />
        {signalTarget ? (
          <div
            className="absolute inset-x-3 bottom-14 rounded-[2px] border px-3 py-2 shadow-2xl"
            style={{ borderColor: "rgba(245,158,11,0.65)", background: "rgba(15,23,42,0.96)", color: INK }}
            data-mobile-map-signal
          >
            <span className="block text-micro font-semibold" style={{ color: MUTED }}>
              {en ? "Lead signal location" : "선행 신호 위치"}
            </span>
            <span className="mt-0.5 block line-clamp-2 text-meta font-semibold leading-snug">
              {signalTarget.title}
            </span>
            {signalTarget.subtitle ? (
              <span className="mt-0.5 block text-micro" style={{ color: MUTED }}>
                {signalTarget.subtitle}
              </span>
            ) : null}
          </div>
        ) : active && !chipFocus ? (
          <p
            className="absolute inset-x-3 bottom-14 rounded-[2px] border px-3 py-2 text-center text-micro"
            style={{ borderColor: RULE, background: "rgba(15,23,42,0.94)", color: MUTED }}
          >
            {en ? "No recent event on this front." : "이 전선에는 최근 사건이 없습니다."}
          </p>
        ) : cardItem ? (
          <button
            type="button"
            onClick={() => onOpen(cardItem.id)}
            className="absolute inset-x-3 bottom-14 rounded-[2px] border px-3 py-2 text-left shadow-2xl"
            style={{ borderColor: "rgba(245,158,11,0.65)", background: "rgba(15,23,42,0.96)", color: INK }}
            data-mobile-map-focus
          >
            <span className="block font-mono text-micro font-semibold uppercase tracking-[0.1em]" style={{ color: MT.amber }}>
              {active && chipFocus
                ? en
                  ? `Newest on ${active.labelEn}`
                  : `${active.labelKo} 최근 사건`
                : en
                  ? "In the middle"
                  : "가운데 사건"}
            </span>
            <span className="mt-0.5 block line-clamp-2 text-meta font-semibold leading-snug">
              {cardItem.title}
            </span>
            <span className="mt-0.5 block font-mono text-micro" style={{ color: MT.amber }}>
              {en ? "Open case file →" : "사건 파일 열기 →"}
            </span>
          </button>
        ) : null}
      </div>
      <p className="shrink-0 border-t px-3 py-1.5 text-micro" style={{ color: MT.muted, background: PAPER, borderColor: RULE }}>
        {en
          ? "Dots mark reported events. Their positions are approximate."
          : "점은 보도된 사건의 대략 위치입니다."}
      </p>
    </div>
  );
}

export default MobileMapTab;
