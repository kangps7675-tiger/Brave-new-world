import type { AisVessel, MilitaryAircraft } from "@/data/geoTypes";

/**
 * 라이브 폴링(선박·항공기) 응답이 직전에 화면에 반영한 목록과 같은지 비교한다.
 *
 * 위치·식별자·표시에 쓰는 상태만 본다. `timestamp`·`seen`·`seenPos`·`rssi`처럼
 * 서버가 매 응답마다 새로 찍는 값은 빼야, 같은 위치 스냅샷이 다시 와도
 * setState(=대시보드 전체 리렌더)를 건너뛸 수 있다.
 */
export function aisVesselSnapshotKey(vessel: AisVessel): string {
  return [
    vessel.id,
    vessel.mmsi,
    vessel.lat,
    vessel.lng,
    vessel.speedOverGround ?? "",
    vessel.courseOverGround ?? "",
    vessel.trueHeading ?? "",
    vessel.shipType ?? "",
    vessel.shipName ?? "",
    vessel.category,
    vessel.militaryKind ?? "",
    vessel.disguised ? 1 : 0,
    vessel.disguisedKind ?? "",
    vessel.sanctionsMatch?.entityName ?? "",
  ].join("|");
}

export function aircraftSnapshotKey(aircraft: MilitaryAircraft): string {
  return [
    aircraft.id,
    aircraft.hex,
    aircraft.callsign ?? "",
    aircraft.registration ?? "",
    aircraft.originCountry ?? "",
    aircraft.onGround ?? "",
    aircraft.lat,
    aircraft.lng,
    aircraft.altitude ?? "",
    aircraft.altitudeGeom ?? "",
    aircraft.groundSpeed ?? "",
    aircraft.indicatedAirspeed ?? "",
    aircraft.trueAirspeed ?? "",
    aircraft.mach ?? "",
    aircraft.track ?? "",
    aircraft.trackRate ?? "",
    aircraft.roll ?? "",
    aircraft.magHeading ?? "",
    aircraft.trueHeading ?? "",
    aircraft.baroRate ?? "",
    aircraft.geomRate ?? "",
    aircraft.squawk ?? "",
    aircraft.emergency ?? "",
    aircraft.type ?? "",
    aircraft.category ?? "",
    aircraft.dbFlags ?? "",
    aircraft.windDirection ?? "",
    aircraft.windSpeed ?? "",
    aircraft.navAltitudeMcp ?? "",
    aircraft.navHeading ?? "",
    aircraft.navModes?.join(",") ?? "",
    aircraft.role ?? "",
    aircraft.strategicRecon ?? "",
    aircraft.bellingcatMilitary ? 1 : 0,
  ].join("|");
}

/** 두 목록이 같은 순서·같은 스냅샷인지 (키 함수로 비교) */
export function sameLiveSnapshot<T>(
  prev: readonly T[],
  next: readonly T[],
  keyOf: (item: T) => string,
): boolean {
  if (prev === next) return true;
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i += 1) {
    if (keyOf(prev[i]) !== keyOf(next[i])) return false;
  }
  return true;
}

export function sameAisVesselList(
  prev: readonly AisVessel[],
  next: readonly AisVessel[],
): boolean {
  return sameLiveSnapshot(prev, next, aisVesselSnapshotKey);
}

export function sameAircraftList(
  prev: readonly MilitaryAircraft[],
  next: readonly MilitaryAircraft[],
): boolean {
  return sameLiveSnapshot(prev, next, aircraftSnapshotKey);
}
