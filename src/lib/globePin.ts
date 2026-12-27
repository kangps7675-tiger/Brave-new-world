/**
 * 고정 핀(Pin) — 지구본 위 인프라·신호 점을 눌렀을 때 카메라를 옮기지 않고 그 자리에 꽂는 작은 표시.
 *
 * 2026-12-27 필성 지시(손맛 UX 4): 「점 클릭 시 카메라는 안 움직이고 작은 고정 핀만 꽂혀서
 * 다른 레이어 켰다 껐다 하며 겹쳐 비교 가능」. 핀은 하나만 유지되고(새 점을 누르면 그 자리로 옮김),
 * ESC·닫기 버튼으로 푼다.
 *
 * 이 파일은 핀의 내용(제목·종류·실제 사실·출처)을 만드는 순수 함수와, React 밖 저장소만 둔다.
 * 좌표는 클릭한 실제 피처의 좌표를 그대로 쓴다 — 지어낸 좌표 0건.
 */

import type { FirmsFire, MilitaryAircraft, StaticPoint } from "@/data/geoTypes";
import type { LabelLanguage } from "@/lib/layerPrefs";
import { staticKindLabel } from "@/lib/hoverLabels";
import { infraCountryName, infraStaticCalloutFor, isInfraCalloutKind } from "@/lib/infraStaticCallout";
import { OBSERVE_LEGEND_ITEMS } from "@/lib/observeLegend";
import { useSyncExternalStore } from "react";

export type GlobePinCategory = "infra" | "signal";

export type GlobePin = {
  /** 같은 점을 다시 눌러도 같게 보이도록 피처 종류+id로 만든 키 */
  id: string;
  lat: number;
  lng: number;
  /** 시설·기체 이름 (있으면) */
  title: string;
  /** 한 줄 — 종류 · 국가/상태 */
  detail: string;
  category: GlobePinCategory;
  /** 짧은 사실 줄 — 실제 데이터에 있는 값만 */
  facts: string[];
  /** 출처 표기 (있으면) */
  source?: string;
};

/**
 * 관측창 11개 토글 범례가 다루는 인프라 포인트 종류(+ 대형 댐).
 * 이 종류를 누르면 카메라를 옮기지 않고 핀만 꽂는다.
 */
export const OBSERVE_INFRA_PIN_KINDS: ReadonlySet<string> = new Set([
  ...OBSERVE_LEGEND_ITEMS.flatMap((item) => item.staticKinds ?? []),
  "dam",
]);

export function isPinnableInfraKind(kind: string): boolean {
  return OBSERVE_INFRA_PIN_KINDS.has(kind);
}

export type StaticPinPoint = Pick<StaticPoint, "id" | "kind" | "name" | "lat" | "lng" | "meta">;

function firstMetaFact(meta: StaticPoint["meta"]): string | null {
  if (!meta) return null;
  for (const [key, value] of Object.entries(meta)) {
    if (value == null || value === "") continue;
    if (key === "country") continue;
    return `${key}: ${value}`;
  }
  return null;
}

/** 인프라 정적 포인트 → 핀 내용 */
export function globePinFromStaticPoint(point: StaticPinPoint, lang: LabelLanguage): GlobePin {
  const en = lang === "en";
  const kindLabel = staticKindLabel(point.kind, lang);
  const country = infraCountryName(point.meta?.country, lang);

  if (isInfraCalloutKind(point.kind)) {
    const callout = infraStaticCalloutFor(point, lang);
    const facts = [callout?.why, callout?.facts].filter((v): v is string => Boolean(v && v.trim()));
    return {
      id: `static:${point.kind}:${point.id}`,
      lat: point.lat,
      lng: point.lng,
      title: point.name || kindLabel,
      detail: callout?.detail || [kindLabel, country].filter(Boolean).join(" · "),
      category: "infra",
      facts,
      source: callout?.source || undefined,
    };
  }

  const facts: string[] = [];
  if (country) facts.push(`${en ? "Country" : "국가"} ${country}`);
  const metaFact = firstMetaFact(point.meta);
  if (metaFact) facts.push(metaFact);
  return {
    id: `static:${point.kind}:${point.id}`,
    lat: point.lat,
    lng: point.lng,
    title: point.name || kindLabel,
    detail: kindLabel,
    category: "infra",
    facts,
  };
}

/** NASA FIRMS 위성 화재 점 → 핀 내용 */
export function globePinFromFirmsFire(fire: FirmsFire, lang: LabelLanguage): GlobePin {
  const en = lang === "en";
  const facts: string[] = [];
  if (typeof fire.frp === "number" && Number.isFinite(fire.frp)) {
    facts.push(`FRP ${Math.round(fire.frp)} MW`);
  }
  if (fire.confidence != null && String(fire.confidence).trim() !== "") {
    facts.push(`${en ? "Confidence" : "신뢰도"} ${fire.confidence}`);
  }
  const when = [fire.acqDate, fire.acqTime].filter(Boolean).join(" ");
  if (when) facts.push(en ? `Observed ${when}` : `관측 ${when}`);
  if (fire.satellite) facts.push(fire.satellite);
  return {
    id: `firms:${fire.id}`,
    lat: fire.lat,
    lng: fire.lng,
    title: en ? "NASA FIRMS satellite fire" : "NASA FIRMS 위성 화재",
    detail: en ? "Signal · thermal anomaly" : "신호 · 열점 탐지",
    category: "signal",
    facts,
  };
}

/** 군용기 점 → 핀 내용 */
export function globePinFromMilitaryAircraft(aircraft: MilitaryAircraft, lang: LabelLanguage): GlobePin {
  const en = lang === "en";
  const facts: string[] = [];
  if (aircraft.type) facts.push(aircraft.type);
  if (aircraft.registration) facts.push(aircraft.registration);
  if (aircraft.altitude != null) facts.push(`${aircraft.altitude} ft`);
  if (aircraft.groundSpeed != null) facts.push(`${aircraft.groundSpeed} kn`);
  if (aircraft.squawk) facts.push(`SQK ${aircraft.squawk}`);
  return {
    id: `mil:${aircraft.id || aircraft.hex}`,
    lat: aircraft.lat,
    lng: aircraft.lng,
    title: aircraft.callsign || aircraft.hex || aircraft.type || (en ? "Military aircraft" : "군용기"),
    detail: en ? "Signal · military aircraft" : "신호 · 군용기 항적",
    category: "signal",
    facts,
  };
}

/** GPS 교란 구역(다각형) → 핀 내용 — 중심 좌표는 구역에서 가장 심한 H3 셀 중심(실제 투영값) */
export function globePinFromGpsJamCell(
  cell: {
    hex?: string;
    name?: string;
    level?: string;
    ratio?: number;
    total?: number;
    cellCount?: number;
    center: { lat: number; lng: number };
  },
  lang: LabelLanguage,
): GlobePin {
  const en = lang === "en";
  const facts: string[] = [];
  if (typeof cell.ratio === "number" && Number.isFinite(cell.ratio)) {
    facts.push(`${en ? "Jammed ratio" : "교란 비율"} ${Math.round(cell.ratio * 100)}%`);
  }
  if (typeof cell.total === "number" && Number.isFinite(cell.total)) {
    facts.push(`${en ? "Samples" : "표본"} ${cell.total}`);
  }
  if (typeof cell.cellCount === "number" && Number.isFinite(cell.cellCount) && cell.cellCount > 1) {
    facts.push(`${en ? "Cells" : "셀"} ${cell.cellCount}`);
  }
  return {
    id: `gps-jam:${cell.hex ?? cell.name ?? "cell"}`,
    lat: cell.center.lat,
    lng: cell.center.lng,
    title: cell.name || (en ? "GPS jamming cell" : "GPS 교란 셀"),
    detail: [en ? "Signal · GPS interference" : "신호 · GPS 교란", cell.level].filter(Boolean).join(" · "),
    category: "signal",
    facts,
  };
}

/* ── 저장소(React 밖) ─────────────────────────────────────────── */

let current: GlobePin | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const fn of listeners) fn();
}

export function setGlobePin(pin: GlobePin): void {
  if (!Number.isFinite(pin.lat) || !Number.isFinite(pin.lng)) return;
  if (current && current.id === pin.id && current.lat === pin.lat && current.lng === pin.lng) return;
  current = pin;
  emit();
}

export function clearGlobePin(): void {
  if (current === null) return;
  current = null;
  emit();
}

export function getGlobePin(): GlobePin | null {
  return current;
}

export function subscribeGlobePin(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useGlobePin(): GlobePin | null {
  return useSyncExternalStore(subscribeGlobePin, getGlobePin, () => null);
}

/** 테스트용 */
export function __resetGlobePinForTests(): void {
  current = null;
  listeners.clear();
}
