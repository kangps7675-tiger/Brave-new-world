/**
 * 상황실(CRINK 감시)・첩보전 카드에 붙는 영상 SSOT (2026-12-20).
 *
 * 지키는 것
 *  - 퍼블릭 도메인·CC 클립만 Wikimedia Commons에서 480p WebM 트랜스코드와 썸네일을 골라
 *    `curl -sI`로 HTTP 200 + `video/webm` + 라이선스/출처를 확인한 항목만 싣는다. 언론사 영상 핫링크는 없다.
 *  - 공식 기관 YouTube는 oEmbed `author_name`으로 채널(United Nations・IAEA・NATO・Department of War)을 확인했다.
 *    재생은 클릭 뒤 youtube-nocookie.com 임베드 또는 원본 링크로만 연다(자동재생·상시 로드 없음).
 *  - 클립은 `preload="none"`으로 모달을 열기 전까지 바이트를 받지 않는다. 서버 재호스팅 없음.
 *  - 라이선스・저작자・원문 링크를 모달과 `src/data/ATTRIBUTION.md`에 함께 적는다.
 */

export type IntelVideoKind = "clip" | "youtube";

export type IntelVideo = {
  id: string;
  kind: IntelVideoKind;
  title: { ko: string; en: string };
  /** 출처 기관・아카이브 이름 */
  org: string;
  /** 공개일・촬영일 (확인된 것만) */
  date?: string;
  durationSec?: number;
  license: string;
  credit: string;
  /** Wikimedia Commons 파일 문서 또는 YouTube 원본 주소 */
  sourceUrl: string;
  /** 직접 재생용 480p WebM (clip만) */
  videoUrl?: string;
  /** YouTube 영상 ID (youtube만) */
  youtubeId?: string;
  /** 확인된 썸네일・포스터 */
  posterUrl: string;
  /** 이 영상이 붙는 상황실 카드 id (crinkWatch 카드・외교 카드) */
  situationCards: readonly string[];
  /** 이 영상이 붙는 첩보전 카드 id (espionageBlocs 카드) */
  espionageCards: readonly string[];
  note: { ko: string; en: string };
  verifiedAt: string;
};

/** 화면 라벨 — .tsx에서 그림 이모지 금지를 지키려고 데이터에 둔다 */
export const INTEL_VIDEO_GLYPH = "🎬" as const;
export const INTEL_VIDEO_LABEL = { ko: "🎬 영상", en: "🎬 Video" } as const;
export const INTEL_VIDEO_VERIFIED_AT = "2026-12-20" as const;

export const INTEL_VIDEOS: readonly IntelVideo[] = [
  {
    id: "clip-kp-icbm-bombers",
    kind: "clip",
    title: { ko: "북한 ICBM 발사 뒤 미·일 폭격기 연합비행 (2017-07-31)", en: "U.S. bombers conduct bilateral mission with allies in response to North Korea ICBM launch" },
    org: "Wikimedia Commons · DVIDS 540921",
    date: "2017-07-31",
    durationSec: 59.5,
    license: "Public domain",
    credit: "Pacific Air Forces Public Affairs",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:U.S._bombers_conduct_bilateral_mission_with_allies_in_response_to_North_Korea_ICBM_launch.webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b5/U.S._bombers_conduct_bilateral_mission_with_allies_in_response_to_North_Korea_ICBM_launch.webm/U.S._bombers_conduct_bilateral_mission_with_allies_in_response_to_North_Korea_ICBM_launch.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b5/U.S._bombers_conduct_bilateral_mission_with_allies_in_response_to_North_Korea_ICBM_launch.webm/500px-U.S._bombers_conduct_bilateral_mission_with_allies_in_response_to_North_Korea_ICBM_launch.webm.jpg",
    situationCards: ["kp-sohae", "kp-sunan-hwasong"],
    espionageCards: [],
    note: { ko: "북한이 대륙간탄도미사일을 쏜 직후 미 공군 B-1B가 일본·한국과 함께 비행한 기록 영상입니다. 대북 무력시위 자료입니다.", en: "U.S. Air Force B-1B bombers flew with Japanese and South Korean aircraft after a North Korean ICBM launch. A show-of-force record." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-kp-parade-2013",
    kind: "clip",
    title: { ko: "2013년 전승절 열병식의 북한 탄도미사일", en: "North Korea's ballistic missile — Victory Day Military Parade, 27 June 2013" },
    org: "Wikimedia Commons · Stefan Krasowski",
    date: "2013-09-02",
    durationSec: 15.7,
    license: "CC BY 2.0",
    credit: "Stefan Krasowski",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:North_Korea%27s_ballistic_missile_-_Victory_Day_Military_Parade_27_June_2013_video_01.ogv",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/08/North_Korea%27s_ballistic_missile_-_Victory_Day_Military_Parade_27_June_2013_video_01.ogv/North_Korea%27s_ballistic_missile_-_Victory_Day_Military_Parade_27_June_2013_video_01.ogv.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/North_Korea%27s_ballistic_missile_-_Victory_Day_Military_Parade_27_June_2013_video_01.ogv/960px-North_Korea%27s_ballistic_missile_-_Victory_Day_Military_Parade_27_June_2013_video_01.ogv.jpg",
    situationCards: ["kp-pyongyang-parade"],
    espionageCards: [],
    note: { ko: "2013년 6월 27일 평양 전승절 열병식에서 탄도미사일이 지나가는 짧은 영상입니다.", en: "Short clip of a ballistic missile passing during the 27 June 2013 Victory Day parade in Pyongyang." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-kp-show-of-force-2017",
    kind: "clip",
    title: { ko: "미·한 연합 무력시위 — B-1B 폭격기 비행 (2017-07-07)", en: "US–ROK show of force to DPRK, July 2017" },
    org: "Wikimedia Commons · DVIDS 537065",
    date: "2017-07-07",
    durationSec: 26.0,
    license: "Public domain",
    credit: "Senior Airman Daniel Robles, U.S. Air Force",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:US-ROK_show_of_force_to_DPRK,_July_2017.webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/42/US-ROK_show_of_force_to_DPRK%2C_July_2017.webm/US-ROK_show_of_force_to_DPRK%2C_July_2017.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/US-ROK_show_of_force_to_DPRK%2C_July_2017.webm/960px-US-ROK_show_of_force_to_DPRK%2C_July_2017.webm.jpg",
    situationCards: ["kp-sunan-hwasong"],
    espionageCards: [],
    note: { ko: "북한의 대륙간탄도미사일 시험 발사 뒤 미 공군과 한국 공군이 함께 비행한 기록입니다.", en: "U.S. and South Korean aircraft flew together after a North Korean ICBM test." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-cn-taiwan-transit",
    kind: "clip",
    title: { ko: "대만해협 통과 중 미·중 해군 근접 장면 (2023-06-05)", en: "Unsafe maritime interaction during routine Taiwan Strait transit" },
    org: "Wikimedia Commons · U.S. Pacific Fleet",
    date: "2023-06-05",
    durationSec: 30.8,
    license: "Public domain",
    credit: "Commander, U.S. Pacific Fleet",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Unsafe_Maritime_Interaction_During_Routine_Taiwan_Strait_Transit.webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/06/Unsafe_Maritime_Interaction_During_Routine_Taiwan_Strait_Transit.webm/Unsafe_Maritime_Interaction_During_Routine_Taiwan_Strait_Transit.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/06/Unsafe_Maritime_Interaction_During_Routine_Taiwan_Strait_Transit.webm/960px-Unsafe_Maritime_Interaction_During_Routine_Taiwan_Strait_Transit.webm.jpg",
    situationCards: ["cn-taiwan-strait"],
    espionageCards: [],
    note: { ko: "미 해군이 공개한 대만해협 통과 중 중국 해군 함정과의 근접 장면입니다.", en: "U.S. Navy footage of a close encounter with a Chinese warship during a Taiwan Strait transit." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-cn-taiwan-exercises-2023",
    kind: "clip",
    title: { ko: "중국 동부전구, 대만 주변 전투준비 순찰·군사훈련 (2023-04-08)", en: "PLA Eastern Theater Command patrol and exercises around Taiwan Island (2023)" },
    org: "Wikimedia Commons · China News Service",
    durationSec: 67.3,
    license: "CC BY 4.0",
    credit: "China News Service (中国新闻网)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:2023%E5%B9%B44%E6%9C%888%E6%97%A5_PLA_Eastern_Theater_Command_launches_patrol,_military_exercises_around_Taiwan_Island.webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/c/c7/2023%E5%B9%B44%E6%9C%888%E6%97%A5_PLA_Eastern_Theater_Command_launches_patrol%2C_military_exercises_around_Taiwan_Island.webm/2023%E5%B9%B44%E6%9C%888%E6%97%A5_PLA_Eastern_Theater_Command_launches_patrol%2C_military_exercises_around_Taiwan_Island.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c7/2023%E5%B9%B44%E6%9C%888%E6%97%A5_PLA_Eastern_Theater_Command_launches_patrol%2C_military_exercises_around_Taiwan_Island.webm/960px-2023%E5%B9%B44%E6%9C%888%E6%97%A5_PLA_Eastern_Theater_Command_launches_patrol%2C_military_exercises_around_Taiwan_Island.webm.jpg",
    situationCards: ["cn-taiwan-strait"],
    espionageCards: [],
    note: { ko: "중국신문사가 공개한 중국 인민해방군 동부전구의 대만 주변 훈련 영상입니다. 중국 측 발표를 그대로 옮긴 자료입니다.", en: "China News Service footage released by the PLA Eastern Theater Command on exercises around Taiwan. It is Chinese state media material, not our assessment." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-cn-jiuquan-fengyun",
    kind: "clip",
    title: { ko: "주취안에서 발사된 창정 4B·풍운 3호 07호 (2023-04-16)", en: "Fengyun-3-07 launch from Jiuquan Satellite Launch Center" },
    org: "Wikimedia Commons · China News Service",
    date: "2023-04-16",
    durationSec: 43.4,
    license: "CC BY 4.0",
    credit: "China News Service (中国新闻网)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:2023%E5%B9%B44%E6%9C%8816%E6%97%A5_%E4%B8%AD%E5%9B%BD%E6%88%90%E5%8A%9F%E5%8F%91%E5%B0%84%E9%A3%8E%E4%BA%91%E4%B8%89%E5%8F%B707%E6%98%9F.webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/25/2023%E5%B9%B44%E6%9C%8816%E6%97%A5_%E4%B8%AD%E5%9B%BD%E6%88%90%E5%8A%9F%E5%8F%91%E5%B0%84%E9%A3%8E%E4%BA%91%E4%B8%89%E5%8F%B707%E6%98%9F.webm/2023%E5%B9%B44%E6%9C%8816%E6%97%A5_%E4%B8%AD%E5%9B%BD%E6%88%90%E5%8A%9F%E5%8F%91%E5%B0%84%E9%A3%8E%E4%BA%91%E4%B8%89%E5%8F%B707%E6%98%9F.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/25/2023%E5%B9%B44%E6%9C%8816%E6%97%A5_%E4%B8%AD%E5%9B%BD%E6%88%90%E5%8A%9F%E5%8F%91%E5%B0%84%E9%A3%8E%E4%BA%91%E4%B8%89%E5%8F%B707%E6%98%9F.webm/960px-2023%E5%B9%B44%E6%9C%8816%E6%97%A5_%E4%B8%AD%E5%9B%BD%E6%88%90%E5%8A%9F%E5%8F%91%E5%B0%84%E9%A3%8E%E4%BA%91%E4%B8%89%E5%8F%B707%E6%98%9F.webm.jpg",
    situationCards: ["cn-jiuquan"],
    espionageCards: [],
    note: { ko: "주취안 위성발사센터에서 창정 4B로 풍운 3호 07호를 올린 장면입니다.", en: "A Long March 4B lifts Fengyun-3-07 from the Jiuquan Satellite Launch Center." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-ru-plesetsk-yars",
    kind: "clip",
    title: { ko: "플레세츠크에서 발사된 RS-24 야르스 대륙간탄도미사일", en: "RS-24 Yars ICBM launched from Plesetsk" },
    org: "Wikimedia Commons · Russian Ministry of Defence",
    date: "2022-10-26",
    durationSec: 59.5,
    license: "CC BY 4.0",
    credit: "Ministry of Defence of the Russian Federation",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:RS-24_Yars.webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/43/RS-24_Yars.webm/RS-24_Yars.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/43/RS-24_Yars.webm/960px-RS-24_Yars.webm.jpg",
    situationCards: ["ru-plesetsk"],
    espionageCards: [],
    note: { ko: "러시아 국방부가 공개한 플레세츠크 시험 발사장의 RS-24 야르스 발사 영상입니다.", en: "Russian Ministry of Defence footage of an RS-24 Yars ICBM launched from the Plesetsk test cosmodrome." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-ru-plesetsk-angara",
    kind: "clip",
    title: { ko: "플레세츠크에서 발사된 앙가라 1.2 (2025-03-16)", en: "Angara-1.2 launch from Plesetsk Cosmodrome (2025)" },
    org: "Wikimedia Commons · Russian Ministry of Defence",
    date: "2025-03-16",
    durationSec: 21.0,
    license: "CC BY 4.0",
    credit: "Ministry of Defence of the Russian Federation",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Angara-1.2_launch_vehicle_from_the_Plesetsk_Cosmodrome_(2025-03-16).webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f7/Angara-1.2_launch_vehicle_from_the_Plesetsk_Cosmodrome_%282025-03-16%29.webm/Angara-1.2_launch_vehicle_from_the_Plesetsk_Cosmodrome_%282025-03-16%29.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f7/Angara-1.2_launch_vehicle_from_the_Plesetsk_Cosmodrome_%282025-03-16%29.webm/960px-Angara-1.2_launch_vehicle_from_the_Plesetsk_Cosmodrome_%282025-03-16%29.webm.jpg",
    situationCards: ["ru-plesetsk"],
    espionageCards: [],
    note: { ko: "러시아 우주군이 플레세츠크에서 앙가라 1.2를 발사한 장면입니다.", en: "Russian Aerospace Forces launch of an Angara-1.2 from Plesetsk." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-ir-natanz-mop",
    kind: "clip",
    title: { ko: "포르도·나탄즈·이스파한에 쓰인 벙커버스터 폭격 시험 영상 (2025-06-21)", en: "US Bunker Buster bombs used in Fordow" },
    org: "Wikimedia Commons · White House / U.S. Air Force",
    date: "2025-06-21",
    durationSec: 63.5,
    license: "Public domain",
    credit: "White House social media; original footage Juan Femath, Air Force Television Pentagon (SAF/PAI)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:US_Bunker_Buster_bombs_used_in_Fordow.webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b6/US_Bunker_Buster_bombs_used_in_Fordow.webm/US_Bunker_Buster_bombs_used_in_Fordow.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b6/US_Bunker_Buster_bombs_used_in_Fordow.webm/960px-US_Bunker_Buster_bombs_used_in_Fordow.webm.jpg",
    situationCards: ["ir-natanz"],
    espionageCards: [],
    note: { ko: "미 백악관이 공개한 B-2 MOP 벙커버스터 시험 영상입니다. 파일 설명에는 2025년 포르도·나탄즈·이스파한에 사용된 폭탄의 효과를 보여 주는 기록이라고 적혀 있습니다.", en: "Test footage published by the White House showing effects of the B-2 MOP bunker buster used in 2025 on Fordow, Natanz and Isfahan." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-ir-hormuz-sirocco",
    kind: "clip",
    title: { ko: "호르무즈 해협에서 미 함정에 접근한 이란 혁명수비대 고속정 (2022-06-20)", en: "Iranian IRGC speedboat approaches USS Sirocco and USNS Choctaw" },
    org: "Wikimedia Commons · U.S. Navy",
    date: "2022-06-20",
    durationSec: 22.6,
    license: "Public domain",
    credit: "U.S. Navy",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Iranian_IRGC_speedboat_approaching_USS_Sirocco_and_USNS_Choctaw.webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/18/Iranian_IRGC_speedboat_approaching_USS_Sirocco_and_USNS_Choctaw.webm/Iranian_IRGC_speedboat_approaching_USS_Sirocco_and_USNS_Choctaw.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/18/Iranian_IRGC_speedboat_approaching_USS_Sirocco_and_USNS_Choctaw.webm/960px-Iranian_IRGC_speedboat_approaching_USS_Sirocco_and_USNS_Choctaw.webm.jpg",
    situationCards: ["ir-hormuz"],
    espionageCards: [],
    note: { ko: "미 해군이 공개한 호르무즈 해협 근처에서 이란 혁명수비대 고속정이 미 함정에 접근한 장면입니다.", en: "U.S. Navy footage of an IRGC Navy speedboat approaching USS Sirocco and USNS Choctaw." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-ir-hormuz-niovi",
    kind: "clip",
    title: { ko: "이란 혁명수비대에 나포된 유조선 니오비 (2023-05-03)", en: "Oil tanker Niovi seized by Iran's IRGC Navy" },
    org: "Wikimedia Commons · DVIDS 881959",
    date: "2023-05-03",
    durationSec: 59.4,
    license: "Public domain",
    credit: "NAVCENT Public Affairs",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:Oil_tanker_Niovi_seized_by_Iran%27s_Islamic_Revolutionary_Guard_Corps_Navy.webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/1/1b/Oil_tanker_Niovi_seized_by_Iran%27s_Islamic_Revolutionary_Guard_Corps_Navy.webm/Oil_tanker_Niovi_seized_by_Iran%27s_Islamic_Revolutionary_Guard_Corps_Navy.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1b/Oil_tanker_Niovi_seized_by_Iran%27s_Islamic_Revolutionary_Guard_Corps_Navy.webm/960px-Oil_tanker_Niovi_seized_by_Iran%27s_Islamic_Revolutionary_Guard_Corps_Navy.webm.jpg",
    situationCards: ["ir-hormuz"],
    espionageCards: [],
    note: { ko: "미 해군이 공개한 호르무즈 해협에서 이란 혁명수비대가 유조선 니오비를 나포한 영상입니다.", en: "U.S. Navy footage released after IRGC Navy forces seized the oil tanker Niovi in the Strait of Hormuz." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-ir-kharg-strike",
    kind: "clip",
    title: { ko: "하르그섬 대규모 정밀 타격 — 미군 (2026-03-13)", en: "U.S. forces execute large-scale precision strike on Kharg Island, Iran" },
    org: "Wikimedia Commons · DVIDS 999553",
    durationSec: 60.5,
    license: "Public domain",
    credit: "U.S. Department of Defense (DVIDS 999553)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:U_S_forces_Execute_large-scale_Precision_Strike_on_Kharg_Island,_Iran_(999553).webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/b/b3/U_S_forces_Execute_large-scale_Precision_Strike_on_Kharg_Island%2C_Iran_%28999553%29.webm/U_S_forces_Execute_large-scale_Precision_Strike_on_Kharg_Island%2C_Iran_%28999553%29.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/b/b3/U_S_forces_Execute_large-scale_Precision_Strike_on_Kharg_Island%2C_Iran_%28999553%29.webm/960px-U_S_forces_Execute_large-scale_Precision_Strike_on_Kharg_Island%2C_Iran_%28999553%29.webm.jpg",
    situationCards: ["ir-kharg"],
    espionageCards: [],
    note: { ko: "미 중부사령부가 공개한 2026년 3월 13일 하르그섬 정밀 타격 영상입니다. 미군 발표 기준 자료입니다.", en: "U.S. Central Command video of the 13 March 2026 precision strike on Kharg Island. U.S. military material." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-ir-hormuz-mine-drone",
    kind: "clip",
    title: { ko: "호르무즈 해협에서 파괴된 이란 기뢰 부설 해상 드론 (2026-12-03)", en: "CENTCOM forces destroy 2nd IRGC mine-laying sea drone" },
    org: "Wikimedia Commons · DVIDS 1031804",
    durationSec: 16.1,
    license: "Public domain",
    credit: "U.S. Department of Defense (DVIDS 1031804)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:CENTCOM_Forces_Destroy_2nd_IRGC_Mine-laying_Sea_Drone_(1031804).webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/07/CENTCOM_Forces_Destroy_2nd_IRGC_Mine-laying_Sea_Drone_%281031804%29.webm/CENTCOM_Forces_Destroy_2nd_IRGC_Mine-laying_Sea_Drone_%281031804%29.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/0/07/CENTCOM_Forces_Destroy_2nd_IRGC_Mine-laying_Sea_Drone_%281031804%29.webm/960px-CENTCOM_Forces_Destroy_2nd_IRGC_Mine-laying_Sea_Drone_%281031804%29.webm.jpg",
    situationCards: ["ir-hormuz"],
    espionageCards: [],
    note: { ko: "미 중부사령부가 호르무즈 해협에서 이란 혁명수비대의 기뢰 부설 무인정을 파괴했다고 밝힌 영상입니다.", en: "U.S. Central Command video released after forces destroyed an IRGC sea drone attempting to lay mines in the Strait of Hormuz." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "clip-ir-kharg-lexie",
    kind: "clip",
    title: { ko: "하르그섬으로 향하던 화물선 차단 — 미 중부사령부 (2026-06-02)", en: "CENTCOM disables non-compliant vessel in Arabian Gulf" },
    org: "Wikimedia Commons · DVIDS 1008989",
    durationSec: 20.1,
    license: "Public domain",
    credit: "U.S. Department of Defense (DVIDS 1008989)",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:CENTCOM_Disables_Non-Compliant_Vessel_in_Arabian_Gulf_(1008989).webm",
    videoUrl: "https://upload.wikimedia.org/wikipedia/commons/transcoded/2/2a/CENTCOM_Disables_Non-Compliant_Vessel_in_Arabian_Gulf_%281008989%29.webm/CENTCOM_Disables_Non-Compliant_Vessel_in_Arabian_Gulf_%281008989%29.webm.480p.vp9.webm",
    posterUrl: "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2a/CENTCOM_Disables_Non-Compliant_Vessel_in_Arabian_Gulf_%281008989%29.webm/960px-CENTCOM_Disables_Non-Compliant_Vessel_in_Arabian_Gulf_%281008989%29.webm.jpg",
    situationCards: ["ir-kharg"],
    espionageCards: [],
    note: { ko: "미 중부사령부가 하르그섬으로 향하던 화물선 M/T 렉시를 차단했다고 밝힌 영상입니다.", en: "U.S. Central Command video released after forces disabled the M/T Lexie transiting toward Kharg Island." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-un-iran-nuclear-bombing",
    kind: "youtube",
    title: { ko: "유엔 사무총장 \"미국의 이란 핵시설 폭격은 위험한 전환점\"", en: "UN Chief: \"Bombing of Iranian nuclear facilities by the US marks a perilous turn\"" },
    org: "United Nations",
    license: "Official YouTube channel",
    credit: "United Nations (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=-ps3Eg8qIWE",
    youtubeId: "-ps3Eg8qIWE",
    posterUrl: "https://i.ytimg.com/vi/-ps3Eg8qIWE/hqdefault.jpg",
    situationCards: ["ir-natanz", "ir-bushehr", "dip-israel-iran"],
    espionageCards: ["vienna-iaea"],
    note: { ko: "안토니우 구테흐스 유엔 사무총장이 이란 핵시설 폭격 뒤 안보리에서 한 발언입니다. 미국의 폭격을 '위험한 전환점'이라며 이란에 IAEA 사찰 접근을 촉구했습니다.", en: "UN Secretary-General António Guterres tells the Security Council that the U.S. bombing of Iranian nuclear facilities marks a perilous turn and urges IAEA access." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-un-iran-stakeout",
    kind: "youtube",
    title: { ko: "미·이스라엘·이란 충돌과 중동 영향 — 유엔 사무총장 성명", en: "US-Israel-Iran conflict & its impact on the Middle East — UN Chief's stakeout" },
    org: "United Nations",
    license: "Official YouTube channel",
    credit: "United Nations (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=QI3TdvhVhzY",
    youtubeId: "QI3TdvhVhzY",
    posterUrl: "https://i.ytimg.com/vi/QI3TdvhVhzY/hqdefault.jpg",
    situationCards: ["dip-israel-iran"],
    espionageCards: [],
    note: { ko: "미·이스라엘·이란 충돌 직후 유엔 사무총장이 기자들 앞에서 한 모두발언입니다.", en: "UN Secretary-General's remarks to reporters after the U.S.–Israel–Iran strikes." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-un-gaza-ceasefire",
    kind: "youtube",
    title: { ko: "가자 휴전 합의 — 유엔 사무총장 성명", en: "Gaza Ceasefire Deal — UN Chief Stakeout" },
    org: "United Nations",
    license: "Official YouTube channel",
    credit: "United Nations (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=GmkO1F6mz3k",
    youtubeId: "GmkO1F6mz3k",
    posterUrl: "https://i.ytimg.com/vi/GmkO1F6mz3k/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["qatar-gaza"],
    note: { ko: "가자 휴전 합의 발표 뒤 유엔 사무총장이 기자들 앞에서 한 발언입니다.", en: "UN Secretary-General's stakeout after the Gaza ceasefire deal." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-un-ukraine-briefing",
    kind: "youtube",
    title: { ko: "우크라이나: \"거의 1500일의 죽음과 파괴, 절망\" — 유엔 브리핑", en: "Ukraine: \"Nearly 1500 days of death, destruction and despair\" — Briefing" },
    org: "United Nations",
    license: "Official YouTube channel",
    credit: "United Nations (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=48KHgbXqo3k",
    youtubeId: "48KHgbXqo3k",
    posterUrl: "https://i.ytimg.com/vi/48KHgbXqo3k/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["uae-swap"],
    note: { ko: "우크라이나 전쟁의 인도적 상황을 다룬 유엔 브리핑입니다. 포로 교환 중재를 다루는 카드에 참고 영상으로 붙였습니다.", en: "UN briefing on the humanitarian toll in Ukraine. Attached as reference to the prisoner-swap mediation card." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-un-istanbul-grain",
    kind: "youtube",
    title: { ko: "이스탄불에서 열린 우크라이나 곡물 협상 — 유엔 사무총장", en: "UN Chief updates on Ukraine grain talks in Istanbul" },
    org: "United Nations",
    license: "Official YouTube channel",
    credit: "United Nations (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=EsZJ8VpsbLQ",
    youtubeId: "EsZJ8VpsbLQ",
    posterUrl: "https://i.ytimg.com/vi/EsZJ8VpsbLQ/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["turkey-istanbul"],
    note: { ko: "튀르키예 이스탄불에서 진행된 우크라이나 곡물 협상에 대해 유엔 사무총장이 전한 내용입니다.", en: "UN Secretary-General's update on Ukraine grain talks held in Istanbul." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-un-cyber-igf",
    kind: "youtube",
    title: { ko: "인터넷 거버넌스 포럼 2026 — 분쟁·위기·AI 사이버 공격 대응", en: "Securing the Internet in the New Normal: Conflict, Crises and AI-Powered Cyberattacks (IGF 2026)" },
    org: "United Nations",
    license: "Official YouTube channel",
    credit: "United Nations (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=_s-Q9PGx_t8",
    youtubeId: "_s-Q9PGx_t8",
    posterUrl: "https://i.ytimg.com/vi/_s-Q9PGx_t8/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["west-covert-networks", "kp-rgb-it"],
    note: { ko: "유엔 인터넷 거버넌스 포럼(IGF 2026) 세션입니다. 분쟁과 AI가 얽힌 사이버 공격 대응을 다룹니다.", en: "Session from the UN Internet Governance Forum 2026 on cyberattacks tied to conflict and AI." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-un-cyber-chief",
    kind: "youtube",
    title: { ko: "진화하는 사이버 위협 — 유엔 사무총장 안보리 브리핑", en: "Evolving Threats in Cyberspace — UN Chief Briefing at the Security Council" },
    org: "United Nations",
    license: "Official YouTube channel",
    credit: "United Nations (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=l-zPSSFNcEo",
    youtubeId: "l-zPSSFNcEo",
    posterUrl: "https://i.ytimg.com/vi/l-zPSSFNcEo/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["west-covert-networks"],
    note: { ko: "유엔 사무총장이 안보리에서 사이버 공간의 위협 변화를 설명한 브리핑입니다.", en: "UN Secretary-General's Security Council briefing on evolving cyber threats." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-iaea-safeguards-inspection",
    kind: "youtube",
    title: { ko: "IAEA 안전조치 현장 사찰에서는 무슨 일이 일어날까", en: "What happens during an IAEA safeguards inspection?" },
    org: "IAEAvideo",
    license: "Official YouTube channel",
    credit: "IAEAvideo (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=QoVHru46GzQ",
    youtubeId: "QoVHru46GzQ",
    posterUrl: "https://i.ytimg.com/vi/QoVHru46GzQ/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["vienna-iaea"],
    note: { ko: "IAEA 사찰관이 핵 시설에서 안전조치를 어떻게 확인하는지 짧게 설명하는 공식 영상입니다.", en: "Official IAEA video explaining what inspectors do during a safeguards inspection." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-iaea-grossi-presser",
    kind: "youtube",
    title: { ko: "IAEA 사무총장 라파엘 그로시 2026-11-18 기자회견", en: "2026-11-18 Press Conference with IAEA Director General Rafael Mariano Grossi" },
    org: "IAEAvideo",
    license: "Official YouTube channel",
    credit: "IAEAvideo (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=j2FlRqtF9aU",
    youtubeId: "j2FlRqtF9aU",
    posterUrl: "https://i.ytimg.com/vi/j2FlRqtF9aU/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["vienna-iaea"],
    note: { ko: "빈 IAEA 본부에서 열린 라파엘 그로시 사무총장 기자회견 녹화입니다.", en: "Recording of IAEA Director General Rafael Mariano Grossi's press conference in Vienna." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-iaea-iran-statement",
    kind: "youtube",
    title: { ko: "IAEA 사무총장, 이란 정세에 관한 성명", en: "IAEA Director General's Statement on the Situation in Iran" },
    org: "IAEAvideo",
    license: "Official YouTube channel",
    credit: "IAEAvideo (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=pZdUD3dlKrY",
    youtubeId: "pZdUD3dlKrY",
    posterUrl: "https://i.ytimg.com/vi/pZdUD3dlKrY/hqdefault.jpg",
    situationCards: ["ir-natanz", "ir-bushehr"],
    espionageCards: ["vienna-iaea"],
    note: { ko: "IAEA 사무총장이 이란 핵 시설 정세와 관련해 발표한 성명 영상입니다.", en: "IAEA Director General's statement on the situation in Iran." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-nato-undersea-cables",
    kind: "youtube",
    title: { ko: "NATO '새 위협 대응' 3편 — 해저 케이블", en: "Countering new threats — Episode 3: Underwater cables" },
    org: "NATO",
    license: "Official YouTube channel",
    credit: "NATO (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=CpBYYYpCl3Y",
    youtubeId: "CpBYYYpCl3Y",
    posterUrl: "https://i.ytimg.com/vi/CpBYYYpCl3Y/hqdefault.jpg",
    situationCards: ["ru-baltic-sabotage", "cn-matsu-cable"],
    espionageCards: [],
    note: { ko: "나토가 해저 케이블 같은 수중 기반 시설을 겨냥한 위협을 어떻게 보는지 설명하는 짧은 영상입니다.", en: "NATO's short explainer on threats to underwater cables and other subsea infrastructure." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-nato-cyber",
    kind: "youtube",
    title: { ko: "NATO, 사이버 공간 24시간 대비", en: "NATO Allies stay ready to protect cyberspace 24/7" },
    org: "NATO",
    license: "Official YouTube channel",
    credit: "NATO (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=4yvCoadrihg",
    youtubeId: "4yvCoadrihg",
    posterUrl: "https://i.ytimg.com/vi/4yvCoadrihg/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["west-covert-networks"],
    note: { ko: "나토가 사이버 공격에 24시간 대응 태세를 유지한다는 내용의 짧은 공식 클립입니다.", en: "Short NATO clip on Allies staying ready to protect cyberspace around the clock." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-nato-drones-warfare",
    kind: "youtube",
    title: { ko: "드론이 전쟁을 바꾸는 방식", en: "How drones are changing warfare" },
    org: "NATO",
    license: "Official YouTube channel",
    credit: "NATO (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=Zxv_8-1jZR0",
    youtubeId: "Zxv_8-1jZR0",
    posterUrl: "https://i.ytimg.com/vi/Zxv_8-1jZR0/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["ru-gru-leipzig"],
    note: { ko: "나토가 공개한 드론 전장 변화 설명 영상입니다. 라이프치히 공항 드론 공격 시도 카드에 참고로 붙였습니다.", en: "NATO explainer on how drones are changing warfare. Attached as reference to the Leipzig drone attack case." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-nato-drone-incidents",
    kind: "youtube",
    title: { ko: "NATO는 드론 사건에 어떻게 대응하는가", en: "How is NATO responding to drone incidents?" },
    org: "NATO",
    license: "Official YouTube channel",
    credit: "NATO (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=5wdkrgatAd8",
    youtubeId: "5wdkrgatAd8",
    posterUrl: "https://i.ytimg.com/vi/5wdkrgatAd8/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["ru-gru-leipzig"],
    note: { ko: "유럽 공역에서 잇따른 드론 사건에 나토가 어떻게 대응하는지 정리한 영상입니다.", en: "NATO video on how the alliance is responding to drone incidents." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-nato-semiconductors",
    kind: "youtube",
    title: { ko: "NATO '새 위협 대응' 4편 — 반도체 공급망", en: "Countering new threats — Episode 4: Semiconductor supply chains" },
    org: "NATO",
    license: "Official YouTube channel",
    credit: "NATO (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=2GQpQDiDSgc",
    youtubeId: "2GQpQDiDSgc",
    posterUrl: "https://i.ytimg.com/vi/2GQpQDiDSgc/hqdefault.jpg",
    situationCards: ["west-chips-asml"],
    espionageCards: [],
    note: { ko: "나토가 반도체 공급망이 안보에 미치는 영향을 설명하는 영상입니다.", en: "NATO explainer on semiconductor supply chains and security." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-nato-energy-grids",
    kind: "youtube",
    title: { ko: "NATO '새 위협 대응' 5편 — 전력망", en: "Countering new threats — Episode 5: Energy Grids" },
    org: "NATO",
    license: "Official YouTube channel",
    credit: "NATO (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=q5RQAJQcst4",
    youtubeId: "q5RQAJQcst4",
    posterUrl: "https://i.ytimg.com/vi/q5RQAJQcst4/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["west-covert-networks"],
    note: { ko: "나토가 전력망 같은 기반 시설을 노리는 사이버·물리 위협을 다룬 영상입니다.", en: "NATO video on cyber and physical threats to energy grids and critical infrastructure." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-nato-arctic",
    kind: "youtube",
    title: { ko: "NATO '새 위협 대응' 1편 — 북극과 고북방", en: "Countering new threats — Episode 1: Arctic and High North" },
    org: "NATO",
    license: "Official YouTube channel",
    credit: "NATO (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=0p0Y0tXynhk",
    youtubeId: "0p0Y0tXynhk",
    posterUrl: "https://i.ytimg.com/vi/0p0Y0tXynhk/hqdefault.jpg",
    situationCards: ["ru-severodvinsk", "dip-cn-ru-friction"],
    espionageCards: [],
    note: { ko: "나토가 북극·고북방의 전략 경쟁을 설명하는 영상입니다.", en: "NATO explainer on competition and security in the Arctic and High North." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-nato-asw",
    kind: "youtube",
    title: { ko: "NATO 대잠전 — 보이기 전에 이미 늦을 수 있다", en: "By the time you see them, it might already be too late — NATO's Anti-Submarine Warfare" },
    org: "NATO",
    license: "Official YouTube channel",
    credit: "NATO (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=mbuE3aQLPc0",
    youtubeId: "mbuE3aQLPc0",
    posterUrl: "https://i.ytimg.com/vi/mbuE3aQLPc0/hqdefault.jpg",
    situationCards: ["ru-severodvinsk"],
    espionageCards: [],
    note: { ko: "나토가 잠수함 탐지·대잠전을 설명하는 영상입니다. 세베로드빈스크·야센급 카드에 붙였습니다.", en: "NATO video on anti-submarine warfare and submarine detection. Attached to the Severodvinsk / Yasen-class card." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-dow-nuclear-weapon",
    kind: "youtube",
    title: { ko: "미 전쟁부 \"이란은 핵무기를 갖지 못할 것\"", en: "They're not going to have a nuclear weapon." },
    org: "Department of War",
    license: "Official YouTube channel",
    credit: "Department of War (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=fItW4qtSGjo",
    youtubeId: "fItW4qtSGjo",
    posterUrl: "https://i.ytimg.com/vi/fItW4qtSGjo/hqdefault.jpg",
    situationCards: ["ir-natanz", "ir-bushehr", "dip-israel-iran"],
    espionageCards: [],
    note: { ko: "미 전쟁부(Department of War) 공식 채널이 올린 이란 핵 문제 관련 짧은 메시지입니다.", en: "Short message on Iran's nuclear program from the U.S. Department of War's official channel." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-dow-kharg-90",
    kind: "youtube",
    title: { ko: "미군, 하르그섬의 이란 군사 표적 90여 곳 타격", en: "U.S. forces successfully struck more than 90 Iranian military targets on Kharg Island." },
    org: "Department of War",
    license: "Official YouTube channel",
    credit: "Department of War (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=JQPvcUaHhxk",
    youtubeId: "JQPvcUaHhxk",
    posterUrl: "https://i.ytimg.com/vi/JQPvcUaHhxk/hqdefault.jpg",
    situationCards: ["ir-kharg"],
    espionageCards: [],
    note: { ko: "미 전쟁부 공식 채널이 하르그섬 타격 내용을 알린 짧은 영상입니다.", en: "U.S. Department of War official clip on strikes against more than 90 military targets on Kharg Island." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-dow-cargo-ship",
    kind: "youtube",
    title: { ko: "미군, 아라비아해에서 이란 국적 화물선 차단", en: "U.S. forces in the Arabian Sea blocked an Iranian-flagged cargo ship bound for an Iranian port." },
    org: "Department of War",
    license: "Official YouTube channel",
    credit: "Department of War (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=a8DKw94siQs",
    youtubeId: "a8DKw94siQs",
    posterUrl: "https://i.ytimg.com/vi/a8DKw94siQs/hqdefault.jpg",
    situationCards: ["ir-hormuz", "dip-cn-ir"],
    espionageCards: [],
    note: { ko: "미 전쟁부 공식 채널이 아라비아해에서 이란 국적 화물선을 차단한 내용을 알린 짧은 영상입니다.", en: "U.S. Department of War clip on blocking an Iranian-flagged cargo ship in the Arabian Sea." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
  {
    id: "yt-dow-confucius",
    kind: "youtube",
    title: { ko: "미 전쟁부, 공자학원을 국가안보 위협으로 지정", en: "The War Department has designated Confucius Institutes as a threat to our national security." },
    org: "Department of War",
    license: "Official YouTube channel",
    credit: "Department of War (YouTube)",
    sourceUrl: "https://www.youtube.com/watch?v=InXHkjbMVFc",
    youtubeId: "InXHkjbMVFc",
    posterUrl: "https://i.ytimg.com/vi/InXHkjbMVFc/hqdefault.jpg",
    situationCards: [],
    espionageCards: ["cn-mss-isf"],
    note: { ko: "미 전쟁부가 공자학원을 국가안보 위협으로 지정했다고 밝힌 짧은 영상입니다.", en: "U.S. Department of War clip announcing the designation of Confucius Institutes as a national security threat." },
    verifiedAt: INTEL_VIDEO_VERIFIED_AT,
  },
];

export const INTEL_VIDEO_COUNT = INTEL_VIDEOS.length;

const INTEL_VIDEO_BY_ID: ReadonlyMap<string, IntelVideo> = new Map(INTEL_VIDEOS.map((v) => [v.id, v]));

export function findIntelVideo(id: string): IntelVideo | null {
  return INTEL_VIDEO_BY_ID.get(id) ?? null;
}

export function intelVideosForIds(ids: readonly string[] | undefined | null): IntelVideo[] {
  if (!ids || ids.length === 0) return [];
  const out: IntelVideo[] = [];
  for (const id of ids) {
    const v = INTEL_VIDEO_BY_ID.get(id);
    if (v) out.push(v);
  }
  return out;
}

/** 상황실(상황실 카드・외교 채널 카드)에 붙은 영상 */
export function intelVideosForSituationCard(cardId: string): IntelVideo[] {
  return INTEL_VIDEOS.filter((v) => v.situationCards.includes(cardId));
}

/** 첩보전 카드에 붙은 영상 */
export function intelVideosForEspionageCard(cardId: string): IntelVideo[] {
  return INTEL_VIDEOS.filter((v) => v.espionageCards.includes(cardId));
}

/** 상황실 탭・요약에 모아 보여 줄 영상 전체 */
export function situationRoomVideos(): IntelVideo[] {
  return INTEL_VIDEOS.filter((v) => v.situationCards.length > 0);
}

/** 첩보전 창에 모아 보여 줄 영상 전체 */
export function espionageRoomVideos(): IntelVideo[] {
  return INTEL_VIDEOS.filter((v) => v.espionageCards.length > 0);
}

/** YouTube 프라이버시 강화 임베드(youtube-nocookie.com). 클릭 시에만 autoplay=1 */
export function youtubeEmbedUrl(videoId: string, autoplay = false): string {
  const params = new URLSearchParams({ rel: "0", modestbranding: "1" });
  if (autoplay) params.set("autoplay", "1");
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
}

/** 같은 카드에 붙은 영상 수 — 카드 배지에 쓴다 */
export function countVideosForSituationCard(cardId: string): number {
  return intelVideosForSituationCard(cardId).length;
}

export function countVideosForEspionageCard(cardId: string): number {
  return intelVideosForEspionageCard(cardId).length;
}
