/**
 * 물리적 교차 근거 — 사건 좌표·시각 옆에 실제 센서 기록을 나란히 놓는 자료형.
 *
 * 센서는 여섯 가지다. NASA FIRMS 열이상, 미국 FAA 공역 통제, 군용기 ADS-B,
 * 긴급 스쿼크(7500·7600·7700), 위장 선박 AIS 시드, USGS 지진.
 *
 * 지키는 것
 *  - 응답에 있는 값만 옮긴다. 없는 시각·거리·출처는 null로 두고 0으로 채우지 않는다.
 *  - `clear`(뒤졌는데 없음)와 `unavailable`(못 받음)을 가른다. 이 둘을 섞으면
 *    "없다"는 말이 거짓이 된다.
 *  - 센서가 말하는 것은 "그 자리, 그 시각에 그런 관측이 있었다"까지다.
 */

import type { AirspaceAlert } from "@/lib/notam";
import type { DisguisedVessel } from "@/data/disguisedVessels";
import type { FirmsFire, MilitaryAircraft } from "@/data/geoTypes";
import type { UsgsQuakeRow } from "@/lib/dossierCrossVerify";

export type PhysicalSensorId =
  | "firms"
  | "notam"
  | "adsb-mil"
  | "adsb-emergency"
  | "ais-disguised"
  | "usgs";

export type SensorState = "observed" | "clear" | "unavailable";

export type LocalizedText = { ko: string; en: string };

export type PhysicalSignal = {
  sensor: PhysicalSensorId;
  id: string;
  lat: number | null;
  lng: number | null;
  /** 관측 시각(epoch ms). 응답에 시각이 없으면 null. */
  observedAt: number | null;
  /** 사건 지점에서 잰 거리(km). 좌표가 없으면 null. */
  distanceKm: number | null;
  /** 사건 시각과의 차이(분). 양쪽 시각 중 하나라도 없으면 null. */
  minutesFromEvent: number | null;
  /** 한 줄 값 — 숫자와 고유명사만. */
  title: LocalizedText;
  /** 어디서 무엇을 봤는지 한 줄 더. */
  detail: LocalizedText | null;
  /** 응답이 스스로 밝힌 출처 이름. */
  source: string | null;
  /** 응답이 실제로 준 주소만. 조합해 만들지 않는다. */
  href: string | null;
  /** 응답에서 그대로 옮긴 값들. */
  raw: string | null;
};

export type SensorReport = {
  sensor: PhysicalSensorId;
  state: SensorState;
  signals: PhysicalSignal[];
  radiusKm: number;
  windowHours: number;
  /** 이 센서가 무엇을 보고 무엇을 말하지 않는지. */
  scope: LocalizedText;
  /** `clear`·`unavailable`일 때 그 이유. */
  note: LocalizedText | null;
  /** 센서 응답을 받은 시각(ISO). 못 받았으면 null. */
  fetchedAt: string | null;
};

export type SatelliteView = {
  /** YYYY-MM-DD (UTC) — 장면이 찍힌 날 */
  date: string;
  /** NASA GIBS 레이어 id */
  layer: string;
  /** 사람이 읽는 위성 이름 */
  sourceName: string;
  url: string;
  /** 센티널-2 10m 확대 링크 */
  href: string;
  attribution: string;
  halfSpanKm: number;
  resolution: string;
};

export type PhysicalCorroborationResult =
  | { ok: false; reason: "invalid-coordinates" | "invalid-time" }
  | {
      ok: true;
      lat: number;
      lng: number;
      at: number;
      /** 이 답을 만든 시각(ISO) */
      checkedAt: string;
      sensors: SensorReport[];
      /** 센서를 가리지 않고 가까운 순으로 모은 신호 */
      signals: PhysicalSignal[];
      counts: { observed: number; clear: number; unavailable: number };
      satellite: SatelliteView | null;
    };

/** 센서 하나를 읽은 결과. `status`가 `unavailable`이면 items는 빈 배열이다. */
export type SensorFeed<T> =
  | {
      status: "ok";
      items: T[];
      fetchedAt: string | null;
      /** 응답은 받았지만 범위·한계에 대한 말이 필요할 때 */
      note?: LocalizedText;
    }
  | {
      status: "unavailable";
      items: [];
      fetchedAt: null;
      note: LocalizedText;
    };

export type PhysicalFeeds = {
  fires: SensorFeed<FirmsFire>;
  airspace: SensorFeed<AirspaceAlert>;
  military: SensorFeed<MilitaryAircraft>;
  emergency: SensorFeed<MilitaryAircraft>;
  disguisedVessels: SensorFeed<DisguisedVessel>;
  quakes: SensorFeed<UsgsQuakeRow>;
};
