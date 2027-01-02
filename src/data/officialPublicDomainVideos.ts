/**
 * 미 국방부 DVIDS 공식 공개(Public Domain) 영상 목록 — **실제로 확인한 4건만** 싣는다.
 *
 * 확인 내용 (2027-01-02, DVIDS 원문 페이지 + CDN 응답 직접 대조):
 *  - DVIDS 영상 번호 · VIRIN · 촬영·공개일(2027-01-01) · 배포 기관(U.S. Central Command)
 *  - 원문 페이지 `dvidshub.net/video/{id}/…` 와 CDN MP4 (`d34w7g4gy10iej.cloudfront.net`) HTTP 200
 *  - 원문 위치 표기: (UNDISCLOSED LOCATION) — 그래서 `locationReleased: false`, 좌표 없음
 *
 * 여기 없는 영상은 화면에 붙지 않는다. 주소나 VIRIN 을 지어 넣지 않는다.
 */

import type { OfficialVideo } from "@/lib/officialVideo/officialVideo";

export const OFFICIAL_DVIDS_CATALOG_VERIFIED_AT = "2027-01-02" as const;

export const OFFICIAL_PUBLIC_DOMAIN_VIDEOS: readonly OfficialVideo[] = [
  {
    provider: "dvids",
    dvidsId: "1034784",
    virin: "270101-D-D0477-1002",
    title: "CENTCOM Initiates Major Combat Operations Against Iran's Islamic Revolutionary Guard Corps (IRGC)",
    titleKo: "미 중부사령부, 이란 혁명수비대(IRGC) 대상 대규모 전투 작전 개시",
    sourceUrl:
      "https://www.dvidshub.net/video/1034784/centcom-initiates-major-combat-operations-against-irans-islamic-revolutionary-guard-corps-irgc",
    videoUrl: "https://d34w7g4gy10iej.cloudfront.net/video/2701/DOD_112242959/DOD_112242959.mp4",
    posterUrl:
      "https://d1ldvf68ux039x.cloudfront.net/thumbs/frames/video/2701/1034784/DOD_112242959.0000001/1000w_q95.jpg",
    date: "2027-01-01",
    credit: "U.S. Central Command",
    license: "public-domain",
    durationSec: 60,
    locationReleased: false,
    locationLabel: "(UNDISCLOSED LOCATION)",
    description:
      "At the direction of the Commander in Chief, U.S. Central Command has initiated major combat operations against Iran's Islamic Revolutionary Guard Corps (IRGC). The operations are ongoing. (U.S. Central Command Video)",
  },
  {
    provider: "dvids",
    dvidsId: "1034785",
    virin: "270101-D-D0477-1002",
    title: "Destroyers Launch Tomahawk Land Attack Missiles During Operation Epic Fury",
    titleKo: "구축함, '에픽 퓨리' 재개에 토마호크 순항미사일 발사",
    sourceUrl:
      "https://www.dvidshub.net/video/1034785/destroyers-launch-tomahawk-land-attack-missiles-during-operation-epic-fury",
    videoUrl: "https://d34w7g4gy10iej.cloudfront.net/video/2701/DOD_112242970/DOD_112242970.mp4",
    posterUrl:
      "https://d1ldvf68ux039x.cloudfront.net/thumbs/frames/video/2701/1034785/DOD_112242970.0000001/1000w_q95.jpg",
    date: "2027-01-01",
    credit: "U.S. Central Command",
    license: "public-domain",
    durationSec: 28,
    locationReleased: false,
    locationLabel: "(UNDISCLOSED LOCATION)",
    description:
      "Video of U.S. Navy destroyers launching Tomahawk Land Attack Missiles during the opening moments of the resumption of Operation Epic Fury. (U.S. Central Command Video)",
  },
  {
    provider: "dvids",
    dvidsId: "1034787",
    virin: "270101-D-D0477-3002",
    title: "U.S. Navy Launches Fighter Jets and TLAMs During Resumption of Operation Epic Fury",
    titleKo: "미 해군, '에픽 퓨리' 재개에 전투기·토마호크(TLAM) 발사",
    sourceUrl:
      "https://www.dvidshub.net/video/1034787/us-navy-launches-fighter-jets-and-tlams-during-resumption-operation-epic-fury",
    videoUrl: "https://d34w7g4gy10iej.cloudfront.net/video/2701/DOD_112242977/DOD_112242977.mp4",
    posterUrl:
      "https://d1ldvf68ux039x.cloudfront.net/thumbs/frames/video/2701/1034787/DOD_112242977.0000001/1000w_q95.jpg",
    date: "2027-01-01",
    credit: "U.S. Central Command",
    license: "public-domain",
    durationSec: 32,
    locationReleased: false,
    locationLabel: "(UNDISCLOSED LOCATION)",
    description:
      "U.S. Navy forces from the USS Theodore Roosevelt (CVN 71) and USS George H.W. Bush (CVN 77) carrier strike groups launch fighter jets and Tomahawk Land Attack Missiles during the resumption of Operation Epic Fury. (U.S. Central Command Video)",
  },
  {
    provider: "dvids",
    dvidsId: "1034788",
    virin: "270101-D-D0477-1006",
    title: "U.S. Forces Aggressively Strike Iranian Military Targets",
    titleKo: "미군, 이란 군사 목표물 대규모 타격",
    sourceUrl: "https://www.dvidshub.net/video/1034788/us-forces-aggressively-strike-iranian-military-targets",
    videoUrl: "https://d34w7g4gy10iej.cloudfront.net/video/2701/DOD_112242978/DOD_112242978.mp4",
    posterUrl:
      "https://d1ldvf68ux039x.cloudfront.net/thumbs/frames/video/2701/1034788/DOD_112242978.0000001/1000w_q95.jpg",
    date: "2027-01-01",
    credit: "U.S. Central Command",
    license: "public-domain",
    durationSec: 23,
    locationReleased: false,
    locationLabel: "(UNDISCLOSED LOCATION)",
    description:
      "U.S. forces aggressively strike Iranian military targets during the resumption of Operation Epic Fury. (U.S. Central Command Video)",
  },
];
