"use client";

import { useEffect, useMemo, useState } from "react";
import type { AisVessel, FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { StackItem } from "@/lib/incidentStack/build";
import type { TelegramAlert } from "@/lib/telegramAlerts";
import { checkSlots, type CheckPlace, type CheckSlot } from "@/lib/crossCheck/incidentSlots";
import {
  loadFrontMap,
  loadStrikeOriginals,
  type FrontMap,
  type SensorHit,
  type StatementPost,
  type TrackFix,
} from "@/lib/crossCheck/witnessFeeds";
import { relatedReports, type RelatedReport } from "@/lib/crossCheck/relatedReports";

export type UseCheckSlotsArgs = {
  item: StackItem;
  place: CheckPlace;
  /** 받아 둔 선박 위치. 없으면 위치 대조를 열지 않는다. */
  vessels?: readonly AisVessel[] | null;
  fires?: readonly FirmsFire[] | null;
  aircraft?: readonly MilitaryAircraft[] | null;
  posts?: readonly TelegramAlert[] | null;
  /** 이미 화면에 떠 있는 전선 면. 없으면 같은 기록을 받아 온다. */
  front?: FrontMap;
  /** 좌표 대조가 없는 속보(거시)면 false — 대조 칸을 열지 않는다 */
  enabled?: boolean;
};

export type CheckSlotRows = {
  slots: CheckSlot[];
  reports: RelatedReport[];
};

/**
 * 한 사건의 대조 칸을 만든다. 카드를 열 때만 필요한 기록(경보 이력·전선 면)은
 * 여기서 받아 오고, 받는 동안에는 "아직 대조하지 않음"으로 남긴다.
 * 대조 칸(CrossCheckSlots)과 양피지 사건 파일(ParchmentDossier)이 같은 값·같은 로딩을 쓴다.
 */
export function useCheckSlots({
  item,
  place,
  vessels,
  fires,
  aircraft,
  posts,
  front,
  enabled = true,
}: UseCheckSlotsArgs): CheckSlotRows {
  const [remote, setRemote] = useState<SensorHit | null>(null);
  const [remoteLooked, setRemoteLooked] = useState(false);
  const [loadedFront, setLoadedFront] = useState<FrontMap>(null);

  useEffect(() => {
    if (!enabled) return;
    if (place !== "strike") return;
    let alive = true;
    setRemote(null);
    setRemoteLooked(false);
    void loadStrikeOriginals({ lat: item.lat, lng: item.lng, at: item.at }).then((found) => {
      if (!alive) return;
      setRemote(found.hit);
      setRemoteLooked(found.looked);
    });
    return () => {
      alive = false;
    };
  }, [enabled, place, item.id, item.at, item.lat, item.lng]);

  useEffect(() => {
    if (!enabled) return;
    if (place !== "front") return;
    if ((front?.features?.length ?? 0) > 0) return;
    let alive = true;
    void loadFrontMap().then((map) => {
      if (alive) setLoadedFront(map);
    });
    return () => {
      alive = false;
    };
  }, [enabled, place, front]);

  const frontMap = (front?.features?.length ?? 0) > 0 ? front : loadedFront;

  return useMemo(() => {
    if (!enabled) return { slots: [], reports: [] };
    const tracks: TrackFix[] | undefined = aircraft?.map((row) => ({
      lat: row.lat,
      lng: row.lng,
      timestamp: row.timestamp,
      callsign: row.callsign,
    }));
    const statements: StatementPost[] | undefined = posts?.map((row) => ({
      channelUsername: row.channelUsername,
      channelTitle: row.channelTitle,
      text: row.text,
      receivedAt: row.receivedAt,
      messageUrl: row.messageUrl,
      placeLat: row.placeLat,
      placeLng: row.placeLng,
      textTruncated: row.textTruncated,
    }));
    return {
      slots: checkSlots(item, place, { vessels, fires, tracks, posts: statements, remote, remoteLooked, front: frontMap }),
      reports: place === "ship" ? relatedReports(item) : [],
    };
  }, [aircraft, enabled, fires, frontMap, item, place, posts, remote, remoteLooked, vessels]);
}
