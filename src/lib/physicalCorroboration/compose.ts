/**
 * 센서 묶음 → 사건 하나의 물리적 교차 근거.
 *
 * 순수 함수다. 네트워크·D1을 모른다. 수집은 `collect`가 맡는다.
 *
 * `clear`(뒤졌는데 기록 없음)와 `unavailable`(못 받음)을 끝까지 가른다.
 * 현재 위치만 주는 센서는 지난 사건에 대조하지 않고 `unavailable`로 남긴다.
 * 그 자리에 "없음"이라고 적으면 사실과 달라진다.
 */

import { SENSOR_SCOPE, SNAPSHOT_OUT_OF_WINDOW, UNAVAILABLE_DEFAULT, clearNote } from "./copy";
import {
  PHYSICAL_RADIUS_KM,
  PHYSICAL_WINDOW_HOURS,
  matchAirspace,
  matchDisguisedVessels,
  matchEmergency,
  matchFires,
  matchMilitary,
  matchQuakes,
  sortSignals,
} from "./match";
import { buildSatelliteView } from "./satellite";
import type {
  PhysicalCorroborationResult,
  PhysicalFeeds,
  PhysicalSensorId,
  PhysicalSignal,
  SensorFeed,
  SensorReport,
} from "./types";

const HOUR_MS = 3_600_000;

/** 센서 하나의 보고서를 만든다. feeds가 없으면 미수신으로 남는다. */
function report(
  sensor: PhysicalSensorId,
  signals: PhysicalSignal[],
  feed: SensorFeed<unknown> | undefined,
): SensorReport {
  const windowHours = PHYSICAL_WINDOW_HOURS[sensor];
  const radiusKm = PHYSICAL_RADIUS_KM[sensor];
  const base = {
    sensor,
    signals,
    radiusKm,
    windowHours,
    scope: SENSOR_SCOPE[sensor],
    fetchedAt: feed?.status === "ok" ? feed.fetchedAt : null,
  };
  if (feed && feed.status === "unavailable") {
    return { ...base, state: "unavailable", note: feed.note ?? UNAVAILABLE_DEFAULT };
  }
  if (signals.length > 0) return { ...base, state: "observed", note: null };
  return { ...base, state: "clear", note: clearNote(sensor, radiusKm, windowHours) };
}

export function buildPhysicalCorroboration(
  input: { lat: number; lng: number; at: number; now?: number },
  feeds: PhysicalFeeds,
): PhysicalCorroborationResult {
  const { lat, lng, at } = input;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { ok: false, reason: "invalid-coordinates" };
  }
  if (!Number.isFinite(at) || at <= 0) return { ok: false, reason: "invalid-time" };

  const now = input.now != null && Number.isFinite(input.now) ? input.now : Date.now();
  const snapshotAt = (feed: SensorFeed<unknown>): number | null =>
    feed.status === "ok" && feed.fetchedAt ? Date.parse(feed.fetchedAt) : null;

  const militaryAt = snapshotAt(feeds.military);
  const emergencyAt = snapshotAt(feeds.emergency);

  // 현재 위치 센서는 사건 시각이 창 밖이면 대조하지 않는다.
  const militaryInWindow = Math.abs(now - at) <= PHYSICAL_WINDOW_HOURS["adsb-mil"] * HOUR_MS;
  const emergencyInWindow = Math.abs(now - at) <= PHYSICAL_WINDOW_HOURS["adsb-emergency"] * HOUR_MS;

  const militarySignals = militaryInWindow
    ? matchMilitary(feeds.military.items, lat, lng, at, militaryAt)
    : [];
  const emergencySignals = emergencyInWindow
    ? matchEmergency(feeds.emergency.items, lat, lng, at, emergencyAt)
    : [];

  const reports: SensorReport[] = [
    report("firms", matchFires(feeds.fires.items, lat, lng, at), feeds.fires),
    report("notam", matchAirspace(feeds.airspace.items, lat, lng, at), feeds.airspace),
    militaryInWindow
      ? report("adsb-mil", militarySignals, feeds.military)
      : {
          ...report("adsb-mil", [], feeds.military),
          state: "unavailable",
          note: SNAPSHOT_OUT_OF_WINDOW,
        },
    emergencyInWindow
      ? report("adsb-emergency", emergencySignals, feeds.emergency)
      : {
          ...report("adsb-emergency", [], feeds.emergency),
          state: "unavailable",
          note: SNAPSHOT_OUT_OF_WINDOW,
        },
    report(
      "ais-disguised",
      matchDisguisedVessels(feeds.disguisedVessels.items, lat, lng),
      feeds.disguisedVessels,
    ),
    report("usgs", matchQuakes(feeds.quakes.items, lat, lng, at), feeds.quakes),
  ];

  const signals = sortSignals(reports.flatMap((entry) => entry.signals));
  const counts = {
    observed: reports.filter((entry) => entry.state === "observed").length,
    clear: reports.filter((entry) => entry.state === "clear").length,
    unavailable: reports.filter((entry) => entry.state === "unavailable").length,
  };

  return {
    ok: true,
    lat,
    lng,
    at,
    checkedAt: new Date(now).toISOString(),
    sensors: reports,
    signals,
    counts,
    satellite: buildSatelliteView({ lat, lng, at, now }),
  };
}
