/**
 * 물리적 교차 근거의 화면 문구.
 *
 * 숫자·시각·출처는 호출하는 쪽이 넣는다. 여기서는 이름과 한계 문장만 둔다.
 * 문장은 짧게, 한 문장에 한 가지만 쓴다.
 */

import type { LocalizedText, PhysicalSensorId, SensorState } from "./types";

export const SENSOR_LABEL: Record<PhysicalSensorId, LocalizedText> = {
  firms: { ko: "위성 열점", en: "Satellite heat" },
  notam: { ko: "공역 통제", en: "Airspace control" },
  "adsb-mil": { ko: "군용기", en: "Military aircraft" },
  "adsb-emergency": { ko: "항공기 비상 신호", en: "Aircraft emergency signal" },
  "ais-disguised": { ko: "위장 선박", en: "Disguised vessel" },
  usgs: { ko: "지진", en: "Earthquake" },
};

export const SENSOR_SOURCE: Record<PhysicalSensorId, string> = {
  firms: "NASA FIRMS",
  notam: "FAA TFR · NAS Status",
  "adsb-mil": "ADS-B",
  "adsb-emergency": "ADS-B 7500/7600/7700",
  "ais-disguised": "AIS_Tracker",
  usgs: "USGS",
};

export const STATE_LABEL: Record<SensorState, LocalizedText> = {
  observed: { ko: "관측", en: "seen" },
  clear: { ko: "관측 없음", en: "nothing seen" },
  unavailable: { ko: "수신 안 됨", en: "not received" },
};

/** 센서가 무엇을 보고 무엇을 말하지 않는지. 패널 아래에 그대로 붙는다. */
export const SENSOR_SCOPE: Record<PhysicalSensorId, LocalizedText> = {
  firms: {
    ko: "위성 열점은 불이 났다는 관측입니다. 무엇이 탔는지, 누가 냈는지는 알려 주지 않습니다.",
    en: "A heat detection says a fire was there. It does not say what burned or who started it.",
  },
  notam: {
    ko: "미국 FAA가 내는 임시비행제한과 공항 상태만 봅니다. 다른 나라 공역 통제는 이 피드에 없습니다.",
    en: "Covers only US FAA temporary flight restrictions and airport status. Other countries' airspace notices are not in this feed.",
  },
  "adsb-mil": {
    ko: "군용기 위치는 지금 잡히는 스냅샷입니다. 지나간 시각의 항적은 없습니다.",
    en: "Military positions are the snapshot we receive now. There is no track for past hours.",
  },
  "adsb-emergency": {
    ko: "7500·7600·7700 코드를 지금 받습니다. 지난 기록은 없고, 사유는 코드에 담기지 않습니다.",
    en: "Reads live 7500, 7600 and 7700 codes. Past records are not kept, and the code does not carry the reason.",
  },
  "ais-disguised": {
    ko: "위장선박 위치는 공개 자료의 시드 좌표입니다. 실시간 위치도, 관측 시각도 없습니다.",
    en: "Disguised vessel positions are seed coordinates from public OSINT. No live fix and no observation time.",
  },
  usgs: {
    ko: "지진은 흔들림 기록입니다. 폭발이 지진처럼 잡힐 수 있지만 원인은 USGS가 말하지 않습니다.",
    en: "An earthquake is a shaking record. An explosion can register as one, but USGS does not say what caused it.",
  },
};

/** 못 받았을 때. 어느 센서가 왜 비었는지 호출하는 쪽이 덧붙인다. */
export const UNAVAILABLE_DEFAULT: LocalizedText = {
  ko: "센서 데이터를 받지 못했습니다.",
  en: "Sensor data did not load.",
};

/** 지나간 사건을 현재 위치 피드로 대조할 수 없을 때. */
export const SNAPSHOT_OUT_OF_WINDOW: LocalizedText = {
  ko: "현재 위치만 받는 센서입니다. 사건 시각과 겹치는 창이 없어 대조하지 않았습니다.",
  en: "This sensor carries current positions only. The event falls outside the window we can compare, so nothing was checked.",
};

/** 관측이 0건일 때. 뒤졌다는 사실과 창을 함께 적는다. */
export function clearNote(sensor: PhysicalSensorId, radiusKm: number, windowHours: number): LocalizedText {
  if (sensor === "notam") {
    return {
      ko: `반경 ${radiusKm}km 안에 사건 시각에 발효 중이던 미국 공역 경보가 없습니다.`,
      en: `No US airspace notice was in force within ${radiusKm} km at the event time.`,
    };
  }
  if (sensor === "ais-disguised") {
    return {
      ko: `시드 좌표 반경 ${radiusKm}km 안에 위장선박 기록이 없습니다.`,
      en: `No disguised vessel seed sits within ${radiusKm} km.`,
    };
  }
  return {
    ko: `반경 ${radiusKm}km, 사건 시각 ±${windowHours}시간 안에 관측된 기록이 없습니다.`,
    en: `Nothing observed within ${radiusKm} km and ±${windowHours} h of the event.`,
  };
}

/** 패널 아래 한 줄. 판정하지 않는다는 선을 긋는다. */
export const PHYSICAL_FOOTNOTE: LocalizedText = {
  ko: "센서는 그 자리, 그 시각에 그런 관측이 있었다는 것까지만 말합니다. 누가 했는지, 무엇 때문인지는 판정하지 않습니다.",
  en: "Sensors say only that an observation existed at that place and time. They do not judge who did it or why.",
};

/** 위성 카드가 무엇을 보여 주는지. */
export function satelliteCaption(date: string, sourceName: string, resolution: string): LocalizedText {
  return {
    ko: `사건일 광역 트루컬러 · ${sourceName} · ${date} UTC · ${resolution}`,
    en: `Event-day wide true colour · ${sourceName} · ${date} UTC · ${resolution}`,
  };
}

export const SATELLITE_MISSING: LocalizedText = {
  ko: "이 날짜의 일별 트루컬러 영상이 없습니다. 2000년 이전 사건이면 위성 그림을 걸지 않습니다.",
  en: "No daily true-colour scene for this date. Events before 2000 have no such imagery.",
};
