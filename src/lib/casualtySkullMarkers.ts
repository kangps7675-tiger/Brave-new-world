/**
 * 사상자 HTML 마커 — Mediazona(우크라 명의 KIA·CSIS WIA).
 */
import type { CasualtySkullHtmlMarker } from "@/components/globe/types";
import {
  CASUALTY_ELEGY_LINES,
  WOUNDED_FIXED_NOTE,
} from "@/lib/warCasualtyOverlay";
import type { MediazonaCasualtySnapshot } from "@/lib/mediazonaCasualties";

export const MEDIAZONA_CASUALTY_MARKER_ID = "mediazona-ru-kia";

export function isMediazonaCasualtyId(id: string | undefined): boolean {
  return Boolean(id && id.startsWith("mediazona"));
}

export function buildMediazonaCasualtyMarker(
  snap: MediazonaCasualtySnapshot,
  lang: "ko" | "en",
): CasualtySkullHtmlMarker {
  const en = lang === "en";
  return {
    markerId: `casualty-skull-${MEDIAZONA_CASUALTY_MARKER_ID}`,
    displayKind: "casualty-skull" as const,
    id: MEDIAZONA_CASUALTY_MARKER_ID,
    theaterId: "russia-ukraine",
    locationCode: "UKR",
    lat: snap.marker.lat,
    lng: snap.marker.lng,
    killed: snap.confirmedNamedDeaths,
    wounded: snap.estimatedWounded,
    killedLabel: en ? snap.marker.killedLabelEn : snap.marker.killedLabelKo,
    woundedLabel: en ? snap.marker.woundedLabelEn : snap.marker.woundedLabelKo,
    asOf: snap.confirmedNamedDeathsAsOf,
    sourceHint: en
      ? `Mediazona × BBC named KIA (lower bound) · CSIS WIA estimate · ${snap.confirmedNamedDeathsAsOf}`
      : `Mediazona × BBC 명의 확인 전사(하한) · CSIS 부상 추정 · ${snap.confirmedNamedDeathsAsOf}`,
    elegyLines: en ? CASUALTY_ELEGY_LINES.en : CASUALTY_ELEGY_LINES.ko,
    woundedNote: en ? WOUNDED_FIXED_NOTE.en : WOUNDED_FIXED_NOTE.ko,
    hideWounded: false,
    territorySpanDeg: 5.5,
    sourceAttribution: "Mediazona × BBC · CSIS WIA est.",
    admin1Name: "Donetska",
  };
}
