/**
 * ADS-B 비상 스쿼크 도우미. 7700 일반 비상, 7600 무선 통신 두절, 7500 공중 납치.
 *
 * ADS-B가 보내는 것은 4자리 코드뿐이다. 기체 고장인지 의료 문제인지, 협박인지 아닌지는
 * 코드에 담기지 않으므로 화면 문구는 코드가 실제로 말하는 데까지만 쓴다.
 */

export const EMERGENCY_SQUAWKS = ["7700", "7600", "7500"] as const;
export type EmergencySquawk = (typeof EMERGENCY_SQUAWKS)[number];

export function normalizeSquawk(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "").slice(0, 4);
  return digits.length === 4 ? digits : null;
}

export function isEmergencySquawk(raw: string | null | undefined): raw is EmergencySquawk {
  const sq = normalizeSquawk(raw);
  return sq === "7700" || sq === "7600" || sq === "7500";
}

/** 코드가 뜻하는 것 한 줄. 사유가 코드에 없다는 사실까지 같이 적는다. */
export function emergencySquawkMeaning(squawk: string, ko: boolean): string {
  switch (normalizeSquawk(squawk)) {
    case "7700":
      return ko
        ? "7700 일반 비상 (기체·응급 등, 사유는 코드에 없음)"
        : "7700 General emergency (reason not in the code)";
    case "7600":
      return ko ? "7600 무선 통신 두절" : "7600 Radio failure";
    case "7500":
      return ko ? "7500 공중 납치" : "7500 Hijack";
    default:
      return ko ? `비상 코드 ${squawk}` : `Emergency code ${squawk}`;
  }
}

export type AdsbEmergencyView = {
  squawk: string;
  activeCount: number;
};

export type AdsbEmergencyCopy = {
  headline: string;
  badge: string;
  count: string;
  body: string;
  dismiss: string;
  goToObserve: string;
};

/**
 * 배너 문구. needsObserve면 항적이 보이지 않는 화면이라 자동 이동·사이렌 없이
 * 관측대로 가는 버튼만 둔다.
 */
export function adsbEmergencyCopy(
  view: AdsbEmergencyView,
  ko: boolean,
  needsObserve = false,
): AdsbEmergencyCopy {
  const { squawk, activeCount } = view;
  const badge = emergencySquawkMeaning(squawk, ko);

  if (ko) {
    return {
      headline: "항공기 비상 신호 감지",
      badge,
      count: `현재 전 세계 하늘에서 비상 신호를 보낸 항공기 ${activeCount}대`,
      body: needsObserve
        ? `항공기가 관제소에 비상 코드(스쿼크 ${squawk})를 보냈어요. 사유는 코드에 없고, 항적은 관측대에서만 보입니다.`
        : `항공기가 관제소에 비상 코드(스쿼크 ${squawk})를 보내 그 위치로 지도를 옮겼어요. 사유는 코드에 없습니다. 사이렌은 설정에서 끌 수 있습니다.`,
      dismiss: "닫기",
      goToObserve: "관측대에서 보기",
    };
  }

  return {
    headline: "Aircraft emergency signal",
    badge,
    count: `${activeCount} aircraft currently broadcasting an emergency code worldwide`,
    body: needsObserve
      ? `The aircraft sent emergency code ${squawk} to air traffic control. The code does not carry the reason, and live tracks only show in the Observatory.`
      : `The aircraft sent emergency code ${squawk} to air traffic control, so the map moved to its position. The code does not carry the reason. You can mute sirens in settings.`,
    dismiss: "Dismiss",
    goToObserve: "Show in Observatory",
  };
}

export const ADSB_EMERGENCY_ATTRIBUTION = "ADS-B emergency squawk: adsb.lol";
