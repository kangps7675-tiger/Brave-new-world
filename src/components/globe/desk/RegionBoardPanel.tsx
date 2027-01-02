"use client";

import { memo, useCallback, useEffect, useMemo, useState } from "react";
import type { StackItem } from "@/lib/incidentStack/build";
import type { UkmtoIncidentPoint } from "@/lib/ukmtoHatch";
import type { TzevaAdomPayload } from "@/lib/tzevaAdom";
import { fetchClientJson } from "@/lib/clientJsonCache";
import type { MilitaryAircraft } from "@/data/geoTypes";
import {
  REGION_PRESETS,
  aircraftCards,
  buildRegionBoard,
  flashCards,
  groundAlertCards,
  regionById,
  ukmtoCards,
  type RegionCard,
  type RegionLaneId,
  type RegionLaneInput,
  type RegionLaneState,
} from "@/lib/regionBoard/regionBoard";
import { LiveAgo } from "@/components/globe/LiveAgo";
import { PrimaryRecordBadge } from "@/components/ui/PrimaryRecordBadge";

type AdsbMilPayload = { aircraft?: MilitaryAircraft[] };

const LANE_LABEL: Record<RegionLaneId, { ko: string; en: string }> = {
  sea: { ko: "해상", en: "Sea" },
  airspace: { ko: "공역", en: "Airspace" },
  aircraft: { ko: "군용기", en: "Aircraft" },
  ground: { ko: "지상 경보", en: "Ground alerts" },
  diplomacy: { ko: "외교", en: "Diplomacy" },
  flash: { ko: "속보", en: "Flashes" },
};

const LANE_SOURCE: Record<RegionLaneId, { ko: string; en: string }> = {
  sea: { ko: "UKMTO", en: "UKMTO" },
  airspace: { ko: "NOTAM·GPS 재밍 · 준비 중", en: "NOTAM · GPS jamming · not wired yet" },
  aircraft: { ko: "ADS-B 군용기", en: "ADS-B military" },
  ground: { ko: "이스라엘 공습경보", en: "Israel air-raid alerts" },
  diplomacy: { ko: "대사관·여행경보 · 준비 중", en: "Embassy · travel advisories · not wired yet" },
  flash: { ko: "수신함 속보", en: "Inbox flashes" },
};

const STATE_LABEL: Record<RegionLaneState, { ko: string; en: string }> = {
  alert: { ko: "경보 중", en: "Active" },
  clear: { ko: "이상 없음", en: "Clear" },
  unknown: { ko: "자료 미수신", en: "No data" },
  stale: { ko: "묵음", en: "Stale" },
};

const STATE_TONE: Record<RegionLaneState, string> = {
  alert: "border-amber-400/60 text-amber-100",
  clear: "border-emerald-400/40 text-emerald-200",
  unknown: "border-white/15 text-white/45",
  stale: "border-white/20 text-white/55",
};

const POLL_MS = 60_000;

function useRegionFeeds(): {
  ground: { payload: TzevaAdomPayload | null; at: number | null };
  air: { list: MilitaryAircraft[] | null; at: number | null };
} {
  const [ground, setGround] = useState<{ payload: TzevaAdomPayload | null; at: number | null }>({
    payload: null,
    at: null,
  });
  const [air, setAir] = useState<{ list: MilitaryAircraft[] | null; at: number | null }>({
    list: null,
    at: null,
  });

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const [tz, mil] = await Promise.all([
        fetchClientJson<TzevaAdomPayload>("/api/tzeva-adom", { ttlMs: 10_000 }),
        fetchClientJson<AdsbMilPayload>("/api/adsb-mil?scope=all&max=3000", { ttlMs: 60_000 }),
      ]);
      if (cancelled) return;
      const now = Date.now();
      // 못 받은 쪽은 이전 값을 지우지 않는다. 받지 못했다는 사실만 시각이 멈춘 것으로 남는다
      if (tz && Array.isArray(tz.active) && Array.isArray(tz.history)) setGround({ payload: tz, at: now });
      if (mil && Array.isArray(mil.aircraft)) setAir({ list: mil.aircraft, at: now });
    };
    void load();
    const timer = window.setInterval(() => void load(), POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, []);

  return { ground, air };
}

export type RegionBoardPanelProps = {
  en: boolean;
  items: readonly StackItem[];
  ukmtoIncidents?: readonly UkmtoIncidentPoint[] | null;
  ukmtoStatus?: "idle" | "loading" | "ok" | "error";
  /** 카드를 누르면 — 노트 보고서 */
  onSelectStackItem?: (id: string) => void;
  onOpenUkmtoAlertA4?: (incident: UkmtoIncidentPoint) => void;
  onFlyToCoords?: (lat: number, lng: number) => void;
};

function formatUtc(at: number): string {
  const d = new Date(at);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}Z`;
}

function RegionBoardPanelImpl({
  en,
  items,
  ukmtoIncidents,
  ukmtoStatus = "idle",
  onSelectStackItem,
  onOpenUkmtoAlertA4,
  onFlyToCoords,
}: RegionBoardPanelProps) {
  const [regionId, setRegionId] = useState(REGION_PRESETS[0].id);
  const box = regionById(regionId);
  const { ground, air } = useRegionFeeds();
  // 표시용 기준 시각은 자료가 바뀔 때만 바꾼다(렌더마다 새로 만들지 않는다)
  const now = useMemo(
    () => Date.now(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, ukmtoIncidents, ground.at, air.at, regionId],
  );

  const board = useMemo(() => {
    const inputs: Partial<Record<RegionLaneId, RegionLaneInput>> = {};
    const ukmtoOk = ukmtoStatus === "ok" && ukmtoIncidents != null;
    inputs.sea = {
      received: ukmtoOk,
      lastReceivedAt: null,
      cards: ukmtoOk ? ukmtoCards(ukmtoIncidents ?? []) : [],
    };
    inputs.flash = {
      received: items.length > 0,
      lastReceivedAt: null,
      cards: flashCards(items),
    };
    if (ground.payload && ground.at != null) {
      inputs.ground = {
        received: true,
        lastReceivedAt: ground.at,
        cards: groundAlertCards(ground.payload),
      };
    }
    if (air.list && air.at != null) {
      const a = aircraftCards(air.list, box, air.at);
      inputs.aircraft = { received: true, lastReceivedAt: air.at, cards: a.cards, total: a.total };
    }
    return buildRegionBoard({ box, now, inputs });
  }, [box, now, items, ukmtoIncidents, ukmtoStatus, ground, air]);

  const openCard = useCallback(
    (c: RegionCard) => {
      if (c.ref.kind === "stack") {
        onSelectStackItem?.(c.ref.id);
        return;
      }
      if (c.ref.kind === "ukmto") {
        const refId = c.ref.id;
        const inc = (ukmtoIncidents ?? []).find((u) => u.id === refId);
        if (inc && onOpenUkmtoAlertA4) {
          onOpenUkmtoAlertA4(inc);
          return;
        }
      }
      onFlyToCoords?.(c.lat, c.lng);
    },
    [onSelectStackItem, onOpenUkmtoAlertA4, onFlyToCoords, ukmtoIncidents],
  );

  const pick = (o: { ko: string; en: string }) => (en ? o.en : o.ko);

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-region-board={regionId}>
      <div
        className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-white/10 px-3 py-1.5"
        role="tablist"
        aria-label={en ? "Region" : "권역"}
        data-region-chips
      >
        {REGION_PRESETS.map((r) => {
          const on = r.id === regionId;
          return (
            <button
              key={r.id}
              type="button"
              role="tab"
              aria-selected={on}
              data-region-chip={r.id}
              onClick={() => setRegionId(r.id)}
              className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-micro leading-none transition-colors ${
                on
                  ? "border-amber-400/70 bg-amber-400/15 font-semibold text-amber-100"
                  : "border-white/15 bg-white/5 text-white/60 hover:border-white/30 hover:text-white/90"
              }`}
            >
              {en ? r.labelEn : r.labelKo}
            </button>
          );
        })}
      </div>

      <div className="intel-scroll-y min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <ul className="grid grid-cols-2 gap-1.5 sm:grid-cols-3" data-region-lanes>
          {board.lanes.map((l) => (
            <li
              key={l.lane}
              data-region-lane={l.lane}
              data-region-lane-state={l.state}
              className="rounded-[2px] border border-white/10 bg-black/30 px-2 py-1.5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-white/90">{pick(LANE_LABEL[l.lane])}</span>
                <span
                  className={`rounded-[2px] border px-1 py-0.5 text-micro leading-none ${STATE_TONE[l.state]}`}
                >
                  {pick(STATE_LABEL[l.state])}
                  {l.state === "alert" ? ` ${l.count}` : ""}
                </span>
              </div>
              <div className="mt-1 text-micro text-white/45">{pick(LANE_SOURCE[l.lane])}</div>
              <div className="text-micro tabular-nums text-white/45">
                {l.lastReceivedAt != null ? (
                  <>
                    {en ? "Received " : "수신 "}
                    <LiveAgo at={l.lastReceivedAt} en={en} />
                  </>
                ) : l.state === "unknown" ? (
                  en ? "Not received" : "수신 기록 없음"
                ) : en ? (
                  "Receipt time unknown"
                ) : (
                  "수신 시각 미확인"
                )}
              </div>
            </li>
          ))}
        </ul>

        <p className="mt-2 text-micro text-white/40" data-region-note>
          {en
            ? "Clear means the source was received and nothing fell inside the box. No data means it was not received. Last 24 hours, positions are coordinate-box matches."
            : "「이상 없음」은 자료를 받았는데 이 상자 안이 비었다는 뜻이고, 「자료 미수신」은 받지 못했다는 뜻입니다. 최근 24시간, 좌표 상자 안 기준입니다."}
        </p>

        <ol className="mt-2 flex flex-col gap-1.5" data-region-cards>
          {board.cards.length === 0 ? (
            <li className="rounded-[2px] border border-white/10 px-2 py-3 text-xs text-white/50" data-region-empty>
              {en ? "No cards in this box in the last 24 hours." : "이 권역에 최근 24시간 카드가 없습니다."}
            </li>
          ) : (
            board.cards.map((c) => (
              <li key={c.id} data-region-card={c.lane} className="flex items-stretch gap-1">
                <button
                  type="button"
                  onClick={() => openCard(c)}
                  className="flex min-w-0 flex-1 flex-col gap-1 rounded-[2px] border border-white/10 bg-black/25 px-2 py-1.5 text-left hover:border-white/30"
                >
                  <span className="flex flex-wrap items-center gap-1.5 text-micro text-white/50">
                    <span className="rounded-[2px] border border-white/15 px-1 py-0.5 leading-none text-white/70">
                      {pick(LANE_LABEL[c.lane])}
                    </span>
                    <span className="tabular-nums">{formatUtc(c.at)}</span>
                    <span>{c.sourceLabel}</span>
                    {c.primary ? <PrimaryRecordBadge en={en} issuer={c.sourceLabel} compact /> : null}
                  </span>
                  <span className="text-sm leading-snug text-white/90">{c.title}</span>
                  {c.place ? <span className="text-micro text-white/50">{c.place}</span> : null}
                </button>
                <button
                  type="button"
                  data-region-map
                  onClick={() => onFlyToCoords?.(c.lat, c.lng)}
                  className="shrink-0 rounded-[2px] border border-white/15 px-2 text-micro text-white/70 hover:border-white/30 hover:text-white"
                  aria-label={`${en ? "Show on map" : "지도에서 보기"} ${c.lat.toFixed(2)}, ${c.lng.toFixed(2)}`}
                >
                  {en ? "Map ▸" : "지도 ▸"}
                </button>
              </li>
            ))
          )}
        </ol>
      </div>
    </div>
  );
}

export const RegionBoardPanel = memo(RegionBoardPanelImpl);
