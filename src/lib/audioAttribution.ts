/**
 * Freesound 저작권 고지 — CC0은 명시 의무 없음(목록에서 제외).
 * CC-BY / CC-BY-NC 만 수록. URL·저작자·작품명·라이선스 필수.
 *
 * 예외 — CC0(퍼블릭 도메인)이라 의무는 없지만 업로더가 페이지 링크 표기를 직접
 * 권고한 음원은 `FREESOUND_CC0_LINK_REQUESTS`에 따로 적어 「출처 ▸」 모달에 함께 보여 준다.
 *
 * 출처: freesound.org 각 사운드 페이지 (라이선스·업로더 확인일 2026-07 / 2026-12).
 */

export type FreesoundLicense = "CC-BY" | "CC-BY-NC";

export type FreesoundAttribution = {
  freesoundId: number;
  title: string;
  author: string;
  license: FreesoundLicense;
  url: string;
  /** 매니페스트 eventId (참고) */
  eventIds: string[];
};

/** 저작물 명시가 필요한 음원만 (CC0 제외) */
export const FREESOUND_ATTRIBUTIONS: readonly FreesoundAttribution[] = [
  // ── 신규 인프라 클릭 ──────────────────────────────────────────
  {
    freesoundId: 789950,
    title: "Starting of jet engine",
    author: "DerrickMckinnon",
    license: "CC-BY",
    url: "https://freesound.org/s/789950/",
    eventIds: ["aircraft-military"],
  },
  {
    freesoundId: 843948,
    title: "Riverside",
    author: "freekit",
    license: "CC-BY",
    url: "https://freesound.org/s/843948/",
    eventIds: ["ais-merchant"],
  },
  {
    freesoundId: 189860,
    title: "NOAA 19 satellite",
    author: "saphe",
    license: "CC-BY",
    url: "https://freesound.org/s/189860/",
    eventIds: ["recon-satellite"],
  },
  {
    freesoundId: 113606,
    title: "WALLA_airport.wav",
    author: "costaipsa",
    license: "CC-BY",
    url: "https://freesound.org/s/113606/",
    eventIds: ["airport-walla"],
  },
  {
    freesoundId: 44823,
    title: "dronnee.aif",
    author: "tim.kahn",
    license: "CC-BY",
    url: "https://freesound.org/s/44823/",
    eventIds: ["chokepoint-drone"],
  },
  {
    freesoundId: 130017,
    title: "Crane ship unloading sand 1.wav",
    author: "abuurman",
    license: "CC-BY",
    url: "https://freesound.org/s/130017/",
    eventIds: ["logistics-hub-crane"],
  },
  {
    freesoundId: 693576,
    title:
      "Sea dramatics on cliffs around Zawn Wells, near Land's End (lower position)",
    author: "Philip_Goddard",
    license: "CC-BY-NC",
    url: "https://freesound.org/s/693576/",
    eventIds: ["shipping-lane-sea"],
  },
  {
    freesoundId: 658248,
    title: "thunder in the city 1358 220519_0361.ogg",
    author: "klankbeeld",
    license: "CC-BY",
    url: "https://freesound.org/s/658248/",
    eventIds: ["globe-global-thunder"],
  },
  {
    freesoundId: 474404,
    title: "tunnel traffic ambience 190610_0020.ogg",
    author: "klankbeeld",
    license: "CC-BY",
    url: "https://freesound.org/s/474404/",
    eventIds: ["submarine-tunnel-ambience"],
  },
  {
    freesoundId: 530974,
    title: "Wind energy plant inside atmo",
    author: "TimoSchmied",
    license: "CC-BY",
    url: "https://freesound.org/s/530974/",
    eventIds: ["nuclear-plant"],
  },
  {
    freesoundId: 58823,
    title: "ab6b 60 industrial.mp3",
    author: "ERH",
    license: "CC-BY-NC",
    url: "https://freesound.org/s/58823/",
    eventIds: ["oil-gas-plant"],
  },
  {
    freesoundId: 410422,
    title: "Wide shot of Open-pit Mining processing plant.wav",
    author: "jb_stems",
    license: "CC-BY-NC",
    url: "https://freesound.org/s/410422/",
    eventIds: ["coal-mining"],
  },
  {
    freesoundId: 768932,
    title: "crowd military mexican army college marching chanting",
    author: "jerry.berumen",
    license: "CC-BY",
    url: "https://freesound.org/s/768932/",
    eventIds: ["mil-base-crowd"],
  },
  {
    freesoundId: 135836,
    title: "horror ambience 14.wav",
    author: "klankbeeld",
    license: "CC-BY",
    url: "https://freesound.org/s/135836/",
    eventIds: ["missile-silo"],
  },

  // ── 기존 매니페스트 (CC0 제외) ────────────────────────────────
  {
    freesoundId: 840902,
    title: "mortar bomb fireworks New Year Netherlands 918 pm 251231_0059",
    author: "klankbeeld",
    license: "CC-BY",
    url: "https://freesound.org/s/840902/",
    eventIds: ["frontline-fpv-detonation"],
  },
  {
    freesoundId: 161806,
    title: "remix #2 of 42024__digifishmusic__missile-strike.wav",
    author: "Timbre",
    license: "CC-BY-NC",
    url: "https://freesound.org/s/161806/",
    eventIds: ["frontline-bombing"],
  },
  {
    freesoundId: 587014,
    title: "Something dark",
    author: "Victor_Natas",
    license: "CC-BY",
    url: "https://freesound.org/s/587014/",
    eventIds: ["breaking-dark-bed"],
  },
  {
    freesoundId: 810746,
    title: "loud thunder 02",
    author: "mokasza",
    license: "CC-BY",
    url: "https://freesound.org/s/810746/",
    eventIds: ["global-thunder-b"],
  },
  {
    freesoundId: 612277,
    title: "10835 big fire loop.wav",
    author: "Robinhood76",
    license: "CC-BY-NC",
    url: "https://freesound.org/s/612277/",
    eventIds: ["firms-exercise"],
  },
  {
    freesoundId: 620324,
    title: "Campfire crackling - Loop",
    author: "marb7e",
    license: "CC-BY",
    url: "https://freesound.org/s/620324/",
    eventIds: ["firms-wildfire-crackle"],
  },
  {
    freesoundId: 159470,
    title: "05-Bakken_Distant-Ambience.wav",
    author: "JorgenJak",
    license: "CC-BY",
    url: "https://freesound.org/s/159470/",
    eventIds: ["construction-ambient"],
  },
  {
    freesoundId: 610761,
    title: "Computer Server Room Ambience Loop.wav",
    author: "DeVern",
    license: "CC-BY",
    url: "https://freesound.org/s/610761/",
    eventIds: ["datacenter-hum"],
  },
  {
    freesoundId: 833599,
    title: "Bright Synth Ping / UI Bell Tone",
    author: "subquire",
    license: "CC-BY",
    url: "https://freesound.org/s/833599/",
    eventIds: ["flyto-arrive", "parchment-flyaway"],
  },
  {
    freesoundId: 458586,
    title: "UI, Mechanical, Notification, 01, FX.wav",
    author: "InspectorJ",
    license: "CC-BY",
    url: "https://freesound.org/s/458586/",
    eventIds: ["mode-switch", "ui-click"],
  },
  {
    freesoundId: 413749,
    title: "UI Confirmation Alert, D1.wav",
    author: "InspectorJ",
    license: "CC-BY",
    url: "https://freesound.org/s/413749/",
    eventIds: ["boot-ready"],
  },
  {
    freesoundId: 140891,
    title: "WrappingPaper1 wrap_home_Jan2012.aif",
    author: "jgeralyn",
    license: "CC-BY",
    url: "https://freesound.org/s/140891/",
    eventIds: ["parchment-fold"],
  },
] as const;

export function formatFreesoundCredit(a: FreesoundAttribution): string {
  return `"${a.title}" by ${a.author} — ${a.url} (${a.license})`;
}

/** CC0라 명시 의무는 없지만, 업로더가 페이지 링크 표기를 권고한 음원 */
export type FreesoundLinkRequest = {
  title: string;
  author: string;
  /** 표시용 라이선스 */
  license: string;
  /** 라이선스 원문 URL */
  licenseUrl: string;
  /** Freesound 페이지 URL */
  url: string;
  /** 쓰는 곳 (한국어) */
  usageKo: string;
  /** 쓰는 곳 (영어) */
  usageEn: string;
};

/**
 * CC0(퍼블릭 도메인)이지만 업로더가 페이지 링크 표기를 권고해 함께 적는 음원.
 *  - qubodup (Military Alarm & Noise): "This sound is cc0/public domain but I highly
 *    recommend that you include a link to this page when using it, to avoid misunderstandings."
 *    https://freesound.org/people/qubodup/sounds/184357/ (2026-12-19 확인)
 */
export const FREESOUND_CC0_LINK_REQUESTS: readonly FreesoundLinkRequest[] = [
  {
    title: "Military Alarm & Noise",
    author: "qubodup",
    license: "Freesound · CC0 / US Government Public Domain",
    licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
    url: "https://freesound.org/people/qubodup/sounds/184357/",
    usageKo: "초긴급 지정학 Flash 경보(직접 타격·도시 함락·핵·수렴 경보 등, 30분 쿨다운) — 4초 모스 «FLASH»와 동시 재생 (/sounds/military-alarm.mp3)",
    usageEn:
      "Critical geopolitical Flash alert only (direct strikes, city falls, nuclear, convergence alerts; 30-minute cooldown) — played with the 4-second FLASH morse (/sounds/military-alarm.mp3)",
  },
] as const;

export function formatFreesoundLinkRequestCredit(a: FreesoundLinkRequest): string {
  return `${a.title} — ${a.author} (${a.license}) — ${a.url}`;
}
