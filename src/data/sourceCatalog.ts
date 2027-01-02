export interface NewsLayerSourceNote {
  layerId: string;
  source: string;
  url: string;
  cadence: string;
  attribution: string;
  notes: string;
  /**
   * `blocked` — 데이터 품질/출처 문제로 **의도적으로 노출을 막은 레이어**.
   * shipped 로 되돌리기 전에 반드시 `blockedReason` 을 해소할 것.
   */
  status: "shipped" | "planned" | "blocked";
  /** status="blocked" 일 때 필수 — 왜 막았는지 한 줄. */
  blockedReason?: string;
  ingest:
    | "static-build"
    | "cached-api"
    | "live-poll"
    | "mapped-existing"
    | "live-api"
    /** 서드파티 데모 저장소에서 온 합성 데이터. 프로덕션 노출 금지. */
    | "synthetic-demo";
  /**
   * 데이터셋 라이선스 식별자.
   *
   * 세 부류 (`src/lib/licensing/odblDataPolicy.ts`):
   *  - 직접 만든 판단·기록물 → `"proprietary"` (독점, 허락 없는 복제 금지)
   *  - ODbL 원본에서 상속된 파생물(OSM·VIINA 등) → `"ODbL-1.0"`
   *  - 외부 원본 → `"upstream"` 또는 실제 ID (예: `"CC-BY-4.0"`)
   * **ODbL은 기본값이 아니다.** 복제·재사용을 허용하는 공개 라이선스이므로
   * 상속 의무가 있을 때만 쓴다. 권리가 없는 것(언론 기사·외부 통계·피드)을
   * `proprietary`/`ODbL-1.0`으로 적지 말 것. 모르면 비운다.
   */
  dataLicense?:
    | "ODbL-1.0"
    | "CC-BY-4.0"
    | "CC0-1.0"
    | "MIT"
    | "OGL"
    | "KOGL"
    | "public-domain"
    | "upstream"
    | "proprietary"
    | "unknown";
  /**
   * 상업적 이용 가능 여부 — **유료화의 정본**.
   *
   * ⚠️ 핵심 오해: "데이터를 팔지 않으니 상업적 이용이 아니다"는 **틀렸다.**
   *    Creative Commons NonCommercial 정의는
   *    "not primarily intended for or directed towards commercial advantage
   *     **or monetary compensation**" 이다. 요금제는 그 자체로 monetary compensation 이다.
   *    화면에 그려서 보여주기만 해도, 그 화면에 접근료를 받으면 상업적 이용이다.
   *
   * ⚠️ 렌더 전용 게이트(viinaRenderGate)는 **재배포** 축의 방어이지
   *    **상업성** 축의 방어가 아니다. 두 축은 별개다.
   *
   *   allowed          CC BY · ODbL · MIT · CC0 · 공공저작물 — 표기만 하면 유료 노출 가능
   *   license-required 상업 이용에 별도 계약·로열티가 필요 (ACLED·SIPRI·MarineTraffic 등)
   *   prohibited       약관이 상업 이용을 명시적으로 금지 (adsb.fi 등)
   *   unknown          미확인 — **유료 티어 노출 금지.** 확인 전까지 allowed 로 올리지 말 것
   */
  commercialUse: "allowed" | "license-required" | "prohibited" | "unknown";
  /** 상업 이용 판단 근거·조건 한 줄. allowed 가 아니면 필수. */
  commercialNote?: string;
  /**
   * 공공누리(KOGL) 유형 — 한국 공공데이터에만 붙는다.
   *
   * ⚠️ "공공데이터"는 두 법 체계를 가리킨다:
   *   · 공공데이터법 (data.go.kr)  — **사실의 집합.** 저작권이 안 붙어 상업 제한 없음
   *   · 공공누리 (저작권법)        — **저작물이 포함된** 공공데이터에만 부착
   *
   * 통계 수치(관세청 금액·해수부 척수)는 사실이라 저작물성이 약하다.
   * 그래도 기관이 유형을 표시해뒀으면 그걸 따르는 게 안전하다.
   *
   *   type-1  출처표시만 — 상업 이용 가능
   *   type-2  출처표시 + 상업금지 → 유료 티어 불가
   *   type-3  출처표시 + 변경금지 → ⚠️ 우리 파이프라인은 데이터를 변경한다
   *           (roundCoord 반올림 · capArrayGeographic 표본추출)
   *   type-4  상업금지 + 변경금지 → 유료 티어 불가
   *   none    표시 없음 (순수 공공데이터) — 실무상 type-1 과 동일하게 취급
   */
  koglType?: "type-1" | "type-2" | "type-3" | "type-4" | "none";
}

/** 주요 실시간 출처 — 자료출처 패널 상단·도움말에 고정 표기 */
export type PrimaryLiveSource = {
  id: "nasa-firms" | "adsb" | "marinetraffic" | "liveuamap";
  nameKo: string;
  nameEn: string;
  product: string;
  url: string;
  layers: string;
  noteKo: string;
};

export const PRIMARY_LIVE_SOURCES: PrimaryLiveSource[] = [
  {
    id: "nasa-firms",
    nameKo: "미 항공우주국(NASA) 위성 열점",
    nameEn: "NASA Satellite Thermal (FIRMS)",
    product: "VIIRS NRT (NOAA-20 / SNPP)",
    url: "https://firms.modaps.eosdis.nasa.gov/",
    layers: "위성 화재·폭격 추정 (/api/firms-fires)",
    noteKo:
      "근실시간 위성 열원 탐지. Cron → D1 → 공개 /firms 폴백. 지도 표기: 미 항공우주국(NASA) 위성 열점.",
  },
  {
    id: "adsb",
    nameKo: "항공기 실시간 항적(ADS-B)",
    nameEn: "Aircraft tracking (OpenSky / ADS-B)",
    product: "항공기 실시간 항적(OpenSky / ADS-B)",
    url: "https://www.adsbexchange.com/",
    layers: "군용기·민간 항적 (/api/adsb-mil, /api/adsb-traffic)",
    noteKo:
      "항공기 실시간 항적(ADS-B). 공개 항적망을 우선 쓰고, 키가 있으면 ADSBexchange를 씁니다. 군용 ICAO hex는 Bellingcat Turnstone(adsb-history) modes.csv로 보강. 출처: https://github.com/bellingcat/adsb-history.git · 지도 표기: 항공기 실시간 항적(ADS-B).",
  },
  {
    id: "marinetraffic",
    nameKo: "MarineTraffic",
    nameEn: "MarineTraffic AIS",
    product: "exportvessels · Open Waters AIS 폴백",
    url: "https://www.marinetraffic.com/",
    layers: "선박 AIS (/api/ais) · 위장선박 (/api/ais-disguised)",
    noteKo:
      "민간 화물·탱커·여객 등. MarineTraffic 키가 없거나 실패하면 Open Waters AIS(openwaters.io) 스냅숏으로 보강한다. 위장·다크플리트 시드는 AIS_Tracker(https://github.com/arandomguyhere/AIS_Tracker.git). 지도 표기: MarineTraffic · Open Waters AIS.",
  },
  {
    id: "liveuamap",
    nameKo: "Liveuamap",
    nameEn: "Live Universal Awareness Map",
    product: "mpts API · areas of control (GeoJSON)",
    url: "https://liveuamap.com/",
    layers: "전선 속보·통제면 (/api/liveuamap · Cesium 핀/fill)",
    noteKo:
      "유료 API. 데이터·타일·영역 폴리곤은 liveuamap.com 참조와 함께 이용 가능(About/ToS). 서버만 키로 sync. 지도·양피지 표기: Liveuamap.",
  },
];

/**
 * CrossCheckGlobe adapted source catalog.
 * URLs map to `/data/{profile}/*.json` static assets or `/api/*` routes in this app.
 */
export const NEWS_LAYER_SOURCE_CATALOG: NewsLayerSourceNote[] = [
  // Dynamic / real-time layers
  {
    layerId: "intel-hotspots",
    source: "Configurable GeoJSON feed",
    url: "/api/intel-hotspots",
    cadence: "Configured",
    attribution: "External provider",
    notes:
      "Intel/security hotspot events from a configurable GeoJSON endpoint (INTEL_HOTSPOTS_URL).",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "unknown",
    commercialNote:
      "외부 제공자 설정형 엔드포인트. 운영자가 소스별로 확인해야 함.",
  },
  {
    layerId: "conflict-zones",
    source: "AI war-zone demo (local heuristics)",
    url: "/api/layers/conflict-zones",
    cadence: "2 min (120s TTL)",
    attribution: "Natural Earth + GDELT war clustering",
    notes:
      "Demo mode: no external AI API. Heuristically detects war zones from territorial disputes and recent combat news density.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote: "Natural Earth(퍼블릭 도메인) + GDELT(공개). 상업 이용 가능.",
  },
  {
    layerId: "military-activity",
    source: "항공기 실시간 항적(ADS-B) (군용기) + Bellingcat Turnstone hex DB",
    url: "/api/adsb-mil",
    cadence: "Cron warm ~10m · toggle on-demand D1",
    attribution:
      "항공기 실시간 항적(ADS-B) · Military hex: https://github.com/bellingcat/adsb-history.git (MIT)",
    notes:
      "Military aircraft via ADS-B. Cron → D1 `adsb_aircraft` (mode=mil). ICAO hex military flags enriched from Bellingcat/Turnstone modes.csv (adsb-history, MIT). User toggle reads D1 first; ?live=1 forces upstream.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "allowed",
    commercialNote:
      "2026-08-01 재판정 (prohibited → allowed). adsb.fi('for personal, non-commercial use only')와 airplanes.live(독점 라이선스 미확인)를 런타임 폴백에서 완전히 제거했다. 남은 소스는 adsb.lol(ODbL — 출처 표기만) + ADSBexchange(상업 키) + Bellingcat adsb-history(MIT) 뿐이다. ⚠️ 폴백에 adsb.fi·airplanes.live 를 되돌리면 이 등급도 함께 내려야 한다. @see src/lib/adsbClient.ts · workers/cron-ingest/src/adsb.ts",
  },
  {
    layerId: "reef-watch",
    source: "ReefWatch feature registry + 항공기 실시간 항적(OpenSky)",
    url: "/api/reefwatch",
    cadence: "Client poll 3 min while ON · server cache 90s · one combined SCS bbox request",
    attribution:
      "ReefWatch (MIT) https://github.com/NinhGhoster/ReefWatch · 항공기 실시간 항적(OpenSky) https://opensky-network.org/",
    notes:
      "Feature-centric SCS monitoring bridge. Renders 77 Spratly/Paracel features from ReefWatch target_features.json. Polls OpenSky once over the combined bbox (quick_check policy) and attributes aircraft only within ±0.15° (~16.7 km) of a feature. Not a live battlefield truth engine; Planet/imagery ingest stays optional upstream.",
    status: "shipped",
    ingest: "live-poll",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "ReefWatch 는 MIT 이나 OpenSky Network 가 비상업·연구용. 상업 시 OpenSky 계약 필요.",
  },
  {
    layerId: "air-traffic",
    source: "항공기 실시간 항적(ADS-B) (민간 항적)",
    url: "/api/adsb-traffic",
    cadence: "Cron hub warm ~10m · toggle on-demand D1",
    attribution: "항공기 실시간 항적(ADS-B)",
    notes:
      "Civilian ADS-B traffic (exclude dbFlags&1 and Bellingcat military hex). Cron warms hub grids into D1; viewport query prefers D1 bbox then live.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "allowed",
    commercialNote:
      "2026-08-01 재판정 (prohibited → allowed). adsb.fi·airplanes.live 를 런타임 폴백에서 제거하고 adsb.lol(ODbL) + ADSBexchange 만 남겼다. ⚠️ 되돌리면 등급도 함께 내릴 것.",
  },
  {
    layerId: "ais",
    source: "MarineTraffic (AIS) · Open Waters AIS",
    url: "/api/ais",
    cadence: "Cron ~10m · toggle on-demand D1",
    attribution: "MarineTraffic · Open Waters AIS",
    notes:
      "Commercial AIS via MarineTraffic → D1 `ais_vessels`. Toggle reads D1 first; Open Waters AIS (/v1/vessels snapshot, area-limited) when MT is unavailable. aisstream.io shut down 2026-12-31 UTC and is legacy fallback only.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "MarineTraffic 상업 라이선스 필요. Open Waters AIS 무료 등급(익명·개인 토큰)은 비상업 전용 — 상업 이용은 Region($99/월)·World($199/월) 또는 기여자 등급. 원천별 조건이 따로 붙는다(AISHub 재배포 금지로 기본 제외, 자원봉사 수신 ODbL). docs/ais-openwaters.md. 핵심 해역 위성 보강(Datalastic, 키가 있을 때만)은 약관 8절에서 시각화는 허락하고 원본·API 응답 공개는 막는다. docs/ais-satellite.md",
  },
  {
    layerId: "disguised-vessels",
    source: "AIS_Tracker (위장·다크플리트 선박)",
    url: "/api/ais-disguised",
    cadence: "Static seed (OSINT watchlist)",
    attribution:
      "https://github.com/arandomguyhere/AIS_Tracker.git — vessels DB · dark_fleet.py · demo_data",
    notes:
      "Civilian vessels conducting military missions / dark fleet / arsenal-ship seed from AIS_Tracker. Seed positions + name/MMSI match against live AIS when available.",
    status: "shipped",
    ingest: "static-build",
    commercialUse: "allowed",
    commercialNote: "AIS_Tracker — MIT License (시드 목록).",
  },
  {
    layerId: "gfw-dark-fleet",
    source: "Global Fishing Watch v3 Events (AIS 꺼짐 의심·해상 접촉·표류)",
    url: "https://globalfishingwatch.org/our-apis/documentation/docs/v3/events → /api/dark-fleet",
    cadence: "레이어 토글 시 1회 · 10분 TTL 캐시 · 서버 토큰(GFW_API_TOKEN) 있을 때만",
    attribution: "Powered by Global Fishing Watch. (https://globalfishingwatch.org)",
    notes:
      "v3 Events API의 public-global-gaps-events:latest(gap-intentional-disabling=true, 12시간 이상·해안 50해리 밖 등 GFW 분류 모델), " +
      "public-global-encounters-events:latest(500m 이내 2시간 이상, 환적 가능성), public-global-loitering-events:latest를 읽어 " +
      "위장·그림자 함대 레이어에 이벤트 마커로 섞는다. 토큰은 서버 환경변수 GFW_API_TOKEN 에만 두고 응답·클라이언트에 싣지 않는다. " +
      "토큰이 없으면 업스트림을 부르지 않고 { available: false, reason: 'token_missing' } — 가짜 데이터를 만들지 않는다. " +
      "GFW 값은 AIS 궤적으로 추정한 'apparent' 이벤트이며 의도적 AIS 꺼짐·환적의 확정이 아니다. " +
      "public-global-gaps-events:latest 는 GFW 문서상 시험(prototype) 단계라 틀리거나 빠진 항목이 있을 수 있다. " +
      "요청 한도는 하루 50,000회·월 1,500,000회(계정 합산).",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "GFW API 약관(2026-12-24 확인): 비상업 이용만 허용(CC BY-NC 4.0). 유료·상업 서비스에 쓰려면 GFW와 별도 계약이 필요하다(apis@globalfishingwatch.org). " +
      "출처 표기 'Powered by Global Fishing Watch.'와 https://globalfishingwatch.org 링크가 필요하다. " +
      "유료 티어에서는 /api/dark-fleet 이 license_required 로 막고, 토큰이 없으면 빈 값으로 조용히 비활성한다.",
  },
  {
    layerId: "tunnels",
    source: "CrossCheckGlobe submarine tunnel seed → D1",
    url: "/api/submarine-tunnels",
    cadence: "On demand (seeded once)",
    attribution: "CrossCheckGlobe logistics seed",
    notes:
      "Major undersea tunnels (Eurotunnel, Seikan, Marmaray, …). Stored in D1 `submarine_tunnels`; fetched only when layer toggled ON.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "proprietary",
    commercialUse: "allowed",
    commercialNote: "자체 제작 시드 — 우리 저작물.",
  },
  {
    layerId: "firms-fires",
    source: "미 항공우주국(NASA) 위성 열점 (VIIRS NRT)",
    url: "/api/firms-fires",
    cadence: "Cron ~10m · viewport bbox",
    attribution: "미 항공우주국(NASA) 위성 열점",
    notes:
      "Near-real-time satellite fire detections (VIIRS NOAA-20 / SNPP NRT). Cron → D1 → /api/firms-fires. Map attribution: 미 항공우주국(NASA) 위성 열점.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote: "미 항공우주국(NASA) 위성 열점 — 미 정부 저작물, 퍼블릭 도메인.",
  },
  {
    layerId: "cloud-cover",
    source: "NOAA/NESDIS GMGSI 전 지구 장파 적외 합성 (nowCOAST GeoServer WMS)",
    url: "https://nowcoast.noaa.gov/geoserver/observations/satellite/ows (layer=global_longwave_imagery_mosaic)",
    cadence: "1시간 합성 · 자료 지연 2~3시간 · showClouds ON일 때만 브라우저가 타일 직접 요청",
    attribution: "NOAA/NESDIS GMGSI",
    notes:
      "GOES-18/19 · Meteosat-9/10 · Himawari-9 를 한 장으로 합성한 장파 적외(≈12µm) — 위도 ±72.7°, 약 3km. WMS 타일은 알파가 없는 회색조라, 받은 브라우저 안에서 밝기→알파·높이별 색(낮은 구름은 청회색, 높은 구름은 순백)으로 다시 구워 쓴다(MapLibre 커스텀 프로토콜, src/lib/cloudCoverLayer.ts). 순백(255)은 합성 범위 밖의 자료 없음 채움색이라 지운다. 키·프록시·서버 비용 없음.",
    status: "shipped",
    ingest: "live-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote:
      "NOAA/NESDIS 위성 합성 — 미국 정부 공개 자료(퍼블릭 도메인). 상업 이용 가능, 출처 표기 요청.",
  },
  {
    layerId: "celestial-sky",
    source: "Hipparcos 별 목록 · 은하수 등광도선 (d3-celestial 0.7.35 데이터) · 천체력 직접 계산",
    url: "https://github.com/ofrohn/d3-celestial",
    cadence: "정적 파일(public/sky) · 해·달·행성 위치는 브라우저가 시각만으로 계산",
    attribution: "Hipparcos (ESA) · d3-celestial (Olaf Frohn, BSD-3-Clause)",
    notes:
      "지구본 뒤 우주와 둘레의 해·달은 장식이 아니라 지금 시각의 실제 하늘이다. 별은 Hipparcos 6등성까지 5,044개(J2000)를 세차·항성시로 돌리고, 은하수는 d3-celestial의 등광도선(José R. Vieira)을 2도 격자로 바꿔 쓴다. 달은 Meeus 『천문 알고리즘』 47장 주요 항, 행성은 Schlyter 궤도요소, 해는 평균 근점이각 식이며 astropy 내장 역표와 0.03도 안쪽으로 맞췄다(src/lib/celestial.test.ts). 외부 호출 없음. 데이터 생성은 scripts/build-sky-data.py.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "upstream",
    commercialUse: "allowed",
    commercialNote:
      "d3-celestial BSD-3-Clause(public/licenses/d3-celestial-BSD-3-Clause.txt에 원문). Hipparcos 별 위치는 사실 자료.",
  },
  {
    layerId: "night-side",
    source: "Natural Earth 10m (도시 면적·도로·도시 점) + 바탕지도 벡터 + 자체 태양 위치 계산",
    url: "https://www.naturalearthdata.com/",
    cadence:
      "태양 위치 0.5°마다(2분) 음영 타일 주소 갈아끼움 · 도시 불빛은 저장소의 정적 파일(public/data/night-lights) · 항상 켜짐",
    attribution: "Natural Earth · World Bank (CC BY 4.0)",
    notes:
      "밤 반구는 태양 적위·그리니치 항성시로 직접 계산해 칠한다(외부 호출 0회). 도시 불빛은 위성 야경 타일을 쓰지 않고 Natural Earth의 도시 점·도시 면적·고속도로를 scripts/build-night-lights-vector.py로 줄여 벡터로 칠한다(src/lib/nightLightsGlobal.ts). 줌 7.5부터는 바탕지도 타일의 길·건물이 이어받는다(src/lib/nightSideLayer.ts). 도로 자료가 드문 지역은 도시 점과 면적만 보인다. 나라별 밝기는 World Bank 전력 접근률(CC BY 4.0)과 위성 분석 보도로 줄였다(scripts/data/wb-electricity-access-2024.csv, 근거는 public/data/night-lights/meta.json). 밤 음영은 지형·바다·도로 위, 국경선·지명·통제면 아래에 앉는다.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote: "Natural Earth — 퍼블릭 도메인. World Bank 전력 접근률은 CC BY 4.0이라 출처 표기가 필요하고 레이어 출처에 올린다.",
  },
  {
    layerId: "tzeva-adom",
    source: "Pikud HaOref (unofficial JSON)",
    url: "/api/tzeva-adom",
    cadence: "Client poll only while showTzevaAdom ON (stub 3s / live 15s); server cache ~2.5s",
    attribution: "Israel Home Front Command (Oref)",
    notes:
      "Tzeva Adom rocket/missile alerts via AlertsHistory.json — same feed as DavidTheExplorer/Tzeva-Adom-API. Geo-restricted to Israeli IP; use OREF_HISTORY_URL proxy abroad.",
    status: "shipped",
    ingest: "live-poll",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "Pikud HaOref 비공식 엔드포인트. 상업 이용 시 정식 채널 문의 필요.",
  },
  {
    layerId: "ukmto-incidents",
    source: "UKMTO / Royal Navy (unofficial endpoint)",
    url: "/api/ukmto",
    cadence: "Cron ~30 min min-interval (unofficial upstream, polled politely) → D1",
    attribution: "UK Maritime Trade Operations (Royal Navy) · Open Government Licence",
    notes:
      "Merchant vessel attack / boarding / hijack / suspicious-activity warnings (Red Sea, Gulf of Aden, Strait of Hormuz, etc.). No documented public API — endpoint identified via client JS bundle inspection. Not an official alert substitute; see README 비공식 엔드포인트 사용 원칙.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "OGL",
    commercialUse: "license-required",
    commercialNote:
      "OGL 자체는 상업 허용이나 **비공식(리버스 엔지니어링) 엔드포인트**를 쓰고 있음. 수익화 시 Royal Navy/UKMTO 정식 피드 요청 필요 — 프로젝트 자체 원칙.",
  },
  {
    layerId: "marine-weather",
    source: "NOAA NCEP GFS-Wave (WAVEWATCH III) · NODD AWS bucket noaa-gfs-bdp-pds",
    url: "/api/marine-weather",
    cadence: "Cron */10 incremental (2 files/tick) → D1, model cycles 00/06/12/18 UTC, 0–72h every 6h",
    attribution: "NOAA NCEP GFS-Wave (WAVEWATCH III)",
    notes:
      "해역 대표 지점(src/lib/marineWeather/zones.ts) 유의파고·주기·방향·풍속·풍향·너울·풍랑. .idx + HTTP Range 로 필요한 변수만 받아 Worker 안에서 GRIB2 디코딩. 전구 0.25° 격자라 해협 안쪽·연안은 부정확 — 항해용 예보 아님. 지도 레이어·케이스 파일 연결 전이라 planned.",
    status: "planned",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote: "미국 정부(NOAA) 자료 — 퍼블릭 도메인. 출처 표기 권장, NOAA 보증처럼 보이게 쓰지 말 것.",
  },
  {
    layerId: "navarea-warnings",
    source: "JHOD NAVAREA XI · NGA NAVAREA IV/XII · China MSA Hainan (public HTML) + FAA TFR/NOTAM",
    url: "/api/navarea",
    cadence: "Cron self-throttle ~30 min (worker */10, NAVAREA min-interval) → D1 snapshot replace",
    attribution: "Japan Coast Guard (JHOD) · U.S. NGA · China MSA (Hainan MSA) · FAA TFR/NOTAM",
    notes:
      "Sources publish event-driven into static TXT/HTML (no webhook). CrossCheckGlobe polls; each successful poll recomputes the full in-force snapshot and replaces by region. IDs are region-prefixed (XI-26-0330, IV-26-0695, CN-26-HN274). Optional ?region=XI filter. Prefer 15–30 min poll — not FIRMS/AIS cadence. China MSA Hainan MSA launch/rocket notices are ingested as region CN (English HNnnn/yy articles only).",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote:
      "일본 해상보안청·미 NGA 항행경보 — 공공저작물. 중국 해사국 공고 — 정부 기관 공식 공고문. FAA TFR/NAS — 미 정부 퍼블릭 도메인. 출처 표기. UKHO(NAVAREA I)는 상업 재배포 금지라 넣지 않음.",
  },
  {
    layerId: "launch-impact-zones",
    source: "NAVAREA (JHOD XI · NGA IV/XII) · China MSA · FAA TFR/NOTAM launch-hazard wording",
    url: "/api/navarea · /api/notam",
    cadence: "Same NAVAREA snapshot + /api/notam cache (120s) · client polls on the news rhythm",
    attribution: "Japan Coast Guard (JHOD) · U.S. NGA · China MSA (Hainan MSA) · FAA",
    notes:
      "Dedicated missile/rocket impact & splashdown hazard layer: only warnings whose text cites ballistic/missile, launch-vehicle/space-launch or falling-debris/re-entry wording. Real GeoJSON polygon from official vertices, circle from stated radius NM, or point-only crosshair — never a fabricated shape. Hover/click card shows issuing authority, warning ID, time, shape type, original excerpt and a factual disclaimer. No real-time IMO API exists; uses JHOD/NGA WWNWS coordinators + China MSA + FAA TFR.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "allowed",
    commercialNote:
      "JHOD·NGA 공공저작물, 중국 해사국 공식 공고문, FAA TFR(미 정부 퍼블릭 도메인). 출처 표기. UKHO(© Crown copyright·상업 재배포 금지)·인도 NHO(구식 PDF)·파키스탄 NHO(503 점검)·한국 KHOA(JHOD XI 미러 중복)는 넣지 않음.",
  },
  {
    layerId: "military-exercises",
    source: "NAVAREA exercise notices · news_stream keyword slice → D1 military_exercises",
    url: "/api/military-exercises",
    cadence: "Cron with NAVAREA/news ingest · client poll ~3 min (auto-alert even if layer off)",
    attribution: "Underlying NAVAREA / outlet credits per exercise sources_json",
    notes:
      "Normalized military exercise zones (cyan hatch). Confidence: announced / announced_osint / unverified; client may soft-bump to announced_rf when ADS-B/AIS points fall in bbox — RF is a bonus, not proof. DPRK/IR auto-alert does not force military ADS-B ON. See docs/exercise-alerts.md.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "훈련별 출처가 매체 인용. 유료 노출 전 개별 확인.",
  },
  {
    layerId: "newfeeds-iran",
    source: "NewFeeds (ktoetotam/NewFeeds)",
    url: "/api/newfeeds/sync · /api/newfeeds-attacks?iran=1 · news-stream",
    cadence: "Cron POST /api/newfeeds/sync → D1/memory · client reads snapshot",
    attribution:
      "NewFeeds · https://github.com/ktoetotam/NewFeeds (MIT) — underlying outlets retained per article",
    notes:
      "프로덕션 경로( stub/시드 아님 ). cron이 attacks.json + feeds/iran.json을 당겨 D1·메모리에 적재하고, 지도는 conflict-events 이란 전장 칩으로, 하단 속보는 news-stream Tier-3으로 노출. NEXT_PUBLIC_CONFLICT_EVENTS_REPLACE_LEGACY(기본 on)면 레거시 토글은 숨기고 통합 레이어만 쓴다. Always credit NewFeeds.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote: "NewFeeds — MIT License.",
  },
  {
    layerId: "neptun",
    source: "NEPTUN (neptun.in.ua)",
    url: "/api/neptun",
    cadence: "WebSocket stream · REST fallback 5s",
    attribution: "NEPTUN — Карта повітряних тривог України",
    notes:
      "Ukraine air threats (UAV, missile, KAB) and official air-raid alerts. Free public API, no key. Not an official alert system — informational only.",
    status: "shipped",
    ingest: "live-poll",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "NEPTUN 비공식 피드. 상업 이용 시 제공자 문의 필요.",
  },
  {
    layerId: "ucdp-events",
    source: "UCDP GED 26.1 (미수집 — 현재 파일은 데모 스냅샷)",
    url: "https://ucdpapi.pcr.uu.se/api/gedevents/26.1 → /data/{profile}/ucdp-events.json",
    cadence: "Build-time fetch (npm run data:ucdp) · annual GED releases",
    attribution: "(출처 미연결 — 노출 차단됨)",
    notes:
      "⚠️ 이 항목은 오랫동안 실제와 달랐다. 카탈로그는 'UCDP GED 26.1 검증 사망 코딩 이벤트' 라고 " +
      "적어뒀지만, shipped 파일은 15건뿐이고 전부 source='sigint-snapshot' · id='ucdp-snap-N' 인 " +
      "데모 데이터였다 (실제 GED 는 30만 건 이상). .env 의 UCDP_ACCESS_TOKEN 은 이미 채워져 있으므로 " +
      "`npm run data:ucdp` 만 실행하면 된다. 실행 후 status 를 shipped 로 되돌릴 것. " +
      "Source: https://ucdp.uu.se/downloads/index.html · API: https://ucdpapi.pcr.uu.se",
    status: "blocked",
    blockedReason:
      "카탈로그는 UCDP GED 라 적었으나 실제 데이터는 데모 15건 (2026-07-31 감사 P0-3). " +
      "npm run data:ucdp 미실행.",
    ingest: "synthetic-demo",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "UCDP GED — CC BY 4.0 (실데이터 연결 후 유효).",
  },
  {
    layerId: "space-launches",
    source: "The Space Devs (LL2)",
    url: "/api/space-launches",
    cadence: "1 hour",
    attribution: "The Space Devs",
    notes: "Recent orbital launches via Launch Library 2 free tier.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote: "The Space Devs (Launch Library 2) — 공개 라이선스, 표기 조건.",
  },
  {
    layerId: "recon-satellites",
    source: "CelesTrak (T.S. Kelso)",
    url: "/api/satellites",
    cadence: "6–12 hours (TLE)",
    attribution: "Orbital elements: CelesTrak (T.S. Kelso)",
    notes:
      "GP TLEs from the military and earth-resources groups plus recon-family name queries, filtered by public recon-family patterns. Navigation, comms and early-warning series, debris, and TLEs older than 45 days are dropped. Positions computed client-side via SGP4; horizon ring is theoretical footprint, not imaging activity.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote: "CelesTrak TLE — 공개 배포, 표기 조건.",
  },
  {
    layerId: "gps-interference",
    source: "GPSJam.org (John Wiseman)",
    url: "/api/gps-jam",
    cadence: "Daily CSV (~04:00 UTC) · realtime ADS-B NIC/NACp sample every 30 min (CDN 15 min)",
    attribution:
      "GPS interference: GPSJam.org (John Wiseman) · 항공기 실시간 항적(ADS-B) NIC/NACp",
    notes:
      "Share of aircraft reporting GNSS anomalies per H3 res-4 cell. MIN_AIRCRAFT filter applied. Realtime sample: 항공기 실시간 항적(ADS-B) + 250NM circles at the top 4 yesterday hotspots, NIC<=4 or NACp<=5, H3 res-2, min 5 aircraft, surge = +20pp vs yesterday. Does NOT show jammer/equipment locations. Unofficial static feed. Home mode: live (tracks) with ADS-B/AIS — solo mode retired. Geomagnetic context (NOAA SWPC planetary K-index / G-scale) is shown with the layer to flag natural-cause overlap; it never attributes a GNSS anomaly to a cause.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "GPSJam.org·ADSBexchange — 상업 이용 조건 확인 필요.",
  },
  {
    layerId: "cyber-incidents",
    source: "GDELT Geo 2.0",
    url: "/api/gdelt?theme=cyber",
    cadence: "2 minutes",
    attribution: "GDELT Project",
    notes: "Cyber attack / ransomware events via GDELT theme query.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote: "GDELT — 공개, 상업 이용 가능.",
  },
  {
    layerId: "election-events",
    source: "GDELT Geo 2.0",
    url: "/api/gdelt?theme=election",
    cadence: "2 hours",
    attribution: "GDELT Project",
    notes: "Election, vote, referendum events via GDELT.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote: "GDELT — 공개, 상업 이용 가능.",
  },

  // Static / mapped-existing layers
  {
    layerId: "military-bases",
    source: "Static build",
    url: "/data/{profile}/military-bases.json",
    cadence: "Project versioned",
    attribution: "OpenStreetMap / public datasets",
    notes: "U.S. bases plus Korea/Japan/Philippines OSM airfields and eastern NATO front-line air/naval sites.",
    status: "shipped",
    ingest: "mapped-existing",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike.",
  },
  {
    layerId: "crink-infra-power",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-power.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 변전소·발전소. Geofabrik PBF → pyosmium 추출, public/data/crink/ 정적 파일로 서빙.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "crink-infra-border",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-border.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 국경 검문소. Geofabrik PBF → pyosmium 추출, public/data/crink/ 정적 파일로 서빙.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "crink-infra-dam",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-dam.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 댐·저수지. Geofabrik PBF → pyosmium 추출, public/data/crink/ 정적 파일로 서빙.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "crink-infra-aeroway",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-aeroway.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 활주로·공항. Geofabrik PBF → pyosmium 추출, public/data/crink/ 정적 파일로 서빙.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "crink-infra-harbour",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-harbour.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 항만. Geofabrik PBF → pyosmium 추출, public/data/crink/ 정적 파일로 서빙.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "crink-infra-checkpoint",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-checkpoint.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 군사 검문소. Geofabrik PBF → pyosmium 추출, public/data/crink/ 정적 파일로 서빙.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "crink-infra-rail",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-rail.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 주요 철도. Geofabrik PBF → pyosmium 추출, public/data/crink/ 정적 파일로 서빙.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "crink-infra-road",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-road.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 주요 도로. Geofabrik PBF → pyosmium 추출, public/data/crink/ 정적 파일로 서빙.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "crink-infra-pipeline",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-pipeline.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 가스·석유 파이프라인 (man_made=pipeline, substance 필터). 2026-09-16 카테고리 추가, 아직 실추출/병합 전 — showCrinkInfraPipeline 기본 OFF.",
    status: "planned",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "crink-infra-power-line",
    source: "Static build (scripts/crink-infra, OpenStreetMap)",
    url: "/data/crink/crink-power-line.geojson",
    cadence: "Manual re-extract (Geofabrik PBF → pyosmium)",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes: "CRINK 인프라 — 고압 송전선·배전선 전체 지오메트리 (power=line/minor_line). 2026-09-16 카테고리 추가, 아직 실추출/병합 전 — showCrinkInfraPowerLine 기본 OFF. rail/road와 동일하게 .geojson.gz 사이드카로 서빙 예정(merge_geojson.py GZIP_CATEGORIES); 압축 후에도 너무 크면 벡터타일(tippecanoe/PMTiles) 전환 검토.",
    status: "planned",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap(ODbL) — 상업 이용 가능, 표기+share-alike 필요.",
  },
  {
    layerId: "nuclear-sites",
    source: "Global Energy Monitor (GEM) — Global Nuclear Power Tracker",
    url: "/data/{profile}/nuclear-sites.json",
    cadence: "Static build (GEM 2026-08 release; scripts/build-infra-static-datasets.py)",
    attribution: "Global Energy Monitor (CC BY 4.0)",
    notes:
      "GEM 원자력 발전 트래커 2026-08 릴리스(유닛 1,825개)를 발전소(gem_location_id) 단위 300곳으로 묶었다(51개국, 가동·건설·계획). " +
      "중복 방지를 위해 GEM 유닛 레이어 gem-nuclear 와 같은 원본을 쓴다.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "Global Energy Monitor — CC BY 4.0.",
  },
  {
    layerId: "safecast-radiation",
    source: "Safecast",
    url: "/api/safecast",
    cadence: "Hourly cached near priority nuclear sites",
    attribution: "Radiation: Safecast (api.safecast.org)",
    notes:
      "µSv/h gauges near Zaporizhzhia, Fukushima, Yongbyon, Dimona, Chernobyl, Kori, Sellafield when nuclear sites layer is on.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "Safecast — CC BY.",
  },
  {
    layerId: "noaa-swpc",
    source: "NOAA SWPC",
    url: "/api/swpc",
    cadence: "~10 min (Kp / R-S-G scales)",
    attribution: "Space weather: NOAA SWPC",
    notes: "Planetary K-index and NOAA R/S/G scales as a status chip under the global index.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote: "NOAA SWPC — 미 정부 저작물, 퍼블릭 도메인.",
  },
  {
    layerId: "noaa-swpc-kp",
    source: "NOAA SWPC 행성 K 지수 (3시간)",
    url: "/api/space-weather",
    cadence: "3 hours (planetary K-index) · 15 min cache (CDN 10 min)",
    attribution: "Space weather: NOAA SWPC",
    notes:
      "NOAA planetary K-index (3-hour) and G-scale (G0–G5) for the GPS jamming layer's natural-cause guard. Flags overlap with geomagnetic storms (Kp >= 5) only; never attributes a GNSS anomaly to a cause.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote:
      "NOAA SWPC — 미 정부 저작물, 퍼블릭 도메인. 출처 표기 권장, NOAA 보증처럼 보이게 쓰지 말 것.",
  },
  {
    layerId: "adsb-emergency",
    source: "항공기 실시간 항적(ADS-B) · 긴급 스쿽",
    url: "/api/adsb-emergency",
    cadence: "~45s poll",
    attribution: "ADS-B emergency squawk · 항공기 실시간 항적(ADS-B)",
    notes: "Squawk 7700/7600/7500 emergency contacts — auto flyTo + siren + banner.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "allowed",
    commercialNote: "adsb.lol — ODbL. 상업 이용 가능, 표기 필수.",
  },
  {
    layerId: "missile-silos",
    source: "PLARF Silo Study (KMZ / shapefile)",
    url: "/api/layers/strategic-missile?dataset=silos",
    cadence: "Project versioned",
    attribution: "PLARF Silo Study · China missile silo construction 2019-2021",
    notes:
      "312 identified silos across the Yumen, Hami and Hanggin Banner fields, plus 560 candidate grid cells and 619 access-road segments.",
    status: "shipped",
    ingest: "static-build",
    commercialUse: "unknown",
    commercialNote:
      "공개 연구(PLARF Silo Study) 기반. 원저자 조건 미확인.",
  },
  {
    layerId: "strategic-missile-bases",
    source: "RVSN order of battle (open-source curation)",
    url: "/api/layers/strategic-missile?dataset=bases",
    cadence: "Project versioned",
    attribution: "Russian Strategic Rocket Forces — open-source order of battle",
    notes:
      "27th/31st/33rd Missile Army garrisons with silo vs road-mobile basing. Garrison towns, not launch positions.",
    status: "shipped",
    ingest: "static-build",
    commercialUse: "unknown",
    commercialNote:
      "공개 전투서열 연구. 원저자 조건 미확인.",
  },
  {
    layerId: "missile-launch-tests",
    source: "NTI / CNS India and Pakistan Missile Launch Tracker",
    url: "/api/layers/strategic-missile?dataset=launches",
    cadence: "Tracker release versioned (v2026.1)",
    attribution: "NTI / CNS James Martin Center for Nonproliferation Studies",
    notes:
      "326 India/Pakistan launch tests since 1979 with facility coordinates, missile family, apogee and outcome.",
    status: "shipped",
    ingest: "static-build",
    commercialUse: "unknown",
    commercialNote:
      "NTI/CNS James Martin Center — 재배포 조건 미확인.",
  },
  {
    layerId: "reference-monitor",
    source: "CSIS Beyond Parallel RSS · NTI WordPress REST",
    url: "/api/reference-monitor",
    cadence: "~6h poll (cron ingest)",
    attribution: "CSIS Beyond Parallel · Nuclear Threat Initiative",
    notes:
      "Watches both publishers for new or silently revised analysis, tags each item against our map topics (missile-silo, dprk, plarf …) and keeps only relevant items in D1.",
    status: "shipped",
    ingest: "live-poll",
    commercialUse: "unknown",
    commercialNote:
      "CSIS Beyond Parallel·NTI — RSS 인용 범위 확인 필요.",
  },
  {
    layerId: "crink-hub-monitor",
    source: "38 North · AMTI · Critical Threats · ISW · Jamestown · ASPI 외 CRINK 전문",
    url: "/api/reference-monitor?hub=",
    cadence: "~6h poll (cron ingest) · client poll while hub open",
    attribution: "Each outlet RSS terms · title/summary/link only",
    notes:
      "CRINK 허브 우레일 — crinkSourceRegistry hub-monitor 피드. 속보 news-stream hero와 분리. 기관 위성·맵 원본 미포함.",
    status: "shipped",
    ingest: "live-poll",
    commercialUse: "unknown",
    commercialNote:
      "연구소별 RSS 약관 상이. 제목·짧은 요약·원문 링크만. 그래픽·전선 타일 재전시 금지.",
  },
  {
    layerId: "crink-thumb-sentinel-nasa",
    source: "Sentinel Hub (optional) · NASA GIBS Worldview Snapshots",
    url: "https://wvs.earthdata.nasa.gov/",
    cadence: "On ingest geocode · R2 cache thumbs/sat/*",
    attribution: "Copernicus Sentinel / NASA GIBS (public domain)",
    notes:
      "좌표 있는 허브 카드 썸네일. Sentinel 키 없으면 NASA GIBS. CSIS/ISW og:image 미사용.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote: "Sentinel CC BY 4.0 표기 · NASA 퍼블릭 도메인.",
  },
  {
    layerId: "crink-thumb-globe-bake",
    source: "CrossCheckGlobe MapLibre capture (Playwright bake)",
    url: "/internal/globe-thumb",
    cadence: "CI/local bake → R2 thumbs/globe/{placeId}.jpg",
    attribution: "CrossCheckGlobe globe render",
    notes:
      "가제트 placeId 프리베이크. Workers 요청 경로에서 헤드리스 렌더하지 않음.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "자체 렌더링 — 저작권 이슈 없음.",
  },
  {
    layerId: "basemap-openfreemap-liberty",
    source: "OpenFreeMap Liberty (MapLibre)",
    url: "https://tiles.openfreemap.org/styles/liberty",
    cadence: "Vector style CDN",
    attribution: "© OpenFreeMap · © OpenMapTiles · © OpenStreetMap contributors",
    notes:
      "Nav 「지형」 — OpenFreeMap Liberty 벡터 + DEM. 고줌에서 Esri World Imagery가 바탕에 드러남(도로·라벨은 벡터 유지).",
    status: "shipped",
    ingest: "mapped-existing",
    dataLicense: "upstream",
    commercialUse: "allowed",
    commercialNote: "OpenFreeMap·OpenMapTiles·OSM(ODbL) — 표기 필수.",
  },
  {
    layerId: "basemap-esri-world-imagery",
    source: "Esri World Imagery",
    url: "https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9",
    cadence: "Raster tiles CDN",
    attribution: "Esri, Maxar, Earthstar Geographics, GIS User Community",
    notes:
      "Terrain basemap underlay — MapLibre raster below Liberty vector fills (fade-in on zoom).",
    status: "shipped",
    ingest: "mapped-existing",
    commercialUse: "unknown",
    commercialNote: "Esri World Imagery — 출처 표기 필수. 상용 재배포 시 Esri 약관 확인.",
  },
  {
    layerId: "basemap-blue-marble",
    source: "NASA Blue Marble 음영 기복·해저 지형 (GIBS WMTS)",
    url: "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg",
    cadence: "정적 합성(시간 차원 없음). 타일은 GIBS에서 브라우저가 직접 받는다",
    attribution: "Blue Marble © NASA Earth Observatory · GIBS",
    notes:
      "지구 전체 줌(0~8.5)의 땅·바다 바탕. 한 장짜리 일관된 합성이라 Esri 사진의 지역별 색 얼룩이 없고 바다가 수심에 따라 짙어진다. 줌 3.5부터 Esri 사진이 위로 올라오고 8.5에서 이쪽이 빠진다. 지형 모드와 초경량 모드에서는 받지 않는다.",
    status: "shipped",
    ingest: "mapped-existing",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote: "NASA 자료(퍼블릭 도메인). 출처 표기를 유지한다.",
  },
  {
    layerId: "basemap-aws-terrarium",
    source: "AWS Terrain Tiles (Terrarium)",
    url: "https://registry.opendata.aws/terrain-tiles/",
    cadence: "Static DEM tiles",
    attribution: "Elevation © AWS Terrain Tiles (Terrarium)",
    notes: "MapLibre setTerrain DEM for intel/terrain exaggeration.",
    status: "shipped",
    ingest: "mapped-existing",
    commercialUse: "allowed",
    commercialNote: "AWS Terrain Tiles — 공개 배포.",
  },
  {
    layerId: "basemap-openfreemap-buildings",
    source: "Cesium OSM Buildings (Ion) · OpenFreeMap fallback",
    url: "https://cesium.com/platform/cesium-ion/content/cesium-osm-buildings/",
    cadence: "3D Tiles (zoom ≥ 14)",
    attribution: "© Cesium OSM Buildings · © OpenStreetMap contributors",
    notes:
      "Terrain mode zoom ≥ 14: Cesium OSM Buildings (3D Tiles via deck.gl, shared MapLibre WebGL). Fill-extrusion fallback if no Ion token.",
    status: "shipped",
    ingest: "mapped-existing",
    dataLicense: "upstream",
    commercialUse: "allowed",
    commercialNote:
      "Cesium OSM Buildings — OSM(ODbL) 표기 + Cesium ion 약관. 세슘 뷰어가 아니라 타일셋만 사용.",
  },
  {
    layerId: "ai-data-centers",
    source: "Local build + Wikidata SPARQL",
    url: "/api/layers/ai-data-centers",
    cadence: "4 hours",
    attribution: "Wikidata (CC0) / OpenStreetMap contributors (ODbL)",
    notes:
      "AI/cloud data center clusters from Wikidata entities and OSM facilities. Deterministic confidence and importance scoring. Clusters merge nearby sites within 50 km.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "Wikidata(CC0) + OSM(ODbL) — 상업 이용 가능.",
  },
  {
    layerId: "trade-routes",
    source: "Shipping Lanes (Benden / CIA World Oceans map)",
    url: "https://github.com/newzealandpaul/Shipping-Lanes",
    cadence: "Project versioned (upstream GeoJSON)",
    attribution:
      "Benden, P. (2022). Global Shipping Lanes. Zenodo. CC BY 4.0 — https://doi.org/10.5281/zenodo.6361763",
    notes:
      "Upstream GeoJSON vertices from Benden Global Shipping Lanes (Major/Middle/Minor). Coordinates preserved at build (no ocean A* reshape). Low-opacity cyan strokes; rose tint near curated chokepoints. Not live AIS tracks.",
    status: "shipped",
    ingest: "mapped-existing",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote:
      "CC BY 4.0 — 저작자 표기 필수 (Benden 2022 · Zenodo DOI 10.5281/zenodo.6361763). Statista 재사용 제외는 업스트림 LICENSE·docs/third-party/shipping-lanes.md 참고.",
  },
  {
    layerId: "logistics-risk",
    source: "국제통화기금(IMF) 항만 물동량 (IMF/Oxford) · curated choke atlas",
    url: "/api/portwatch",
    cadence: "PortWatch weekly (Tue); atlas project-versioned",
    attribution: "Chokepoint transits: 국제통화기금(IMF) 항만 물동량 (IMF/Oxford)",
    notes:
      "Maritime chokepoints (Suez, Hormuz, Malacca, etc.). B-grade transit stress from IMF PortWatch daily volumes (7d vs 30d baseline); A-grade from UKMTO. Oil volatility (C) not connected. Hover/click shows LogisticsStressCard.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote: "IMF PortWatch — 공개.",
  },
  {
    layerId: "critical-nodes",
    source: "Critical Node Atlas (EkoA/chokepoints-project)",
    url: "src/data/vendor/chokepoints-nodes.json",
    cadence: "Project versioned (upstream MIT)",
    attribution: "Critical Node Atlas · MIT License",
    notes:
      "31 strategic chokepoints across maritime, cables, energy, financial, and tech layers. Shared by conflict and economy modes.",
    status: "shipped",
    ingest: "static-build",
    commercialUse: "allowed",
    commercialNote: "Critical Node Atlas — MIT License.",
  },
  {
    layerId: "oil-pipelines",
    source: "Global Energy Monitor (GEM)",
    url: "/data/{profile}/oil-pipelines.json",
    cadence: "Static build (GEM 2026-06)",
    attribution: "Global Energy Monitor (CC BY 4.0)",
    notes: "Oil and NGL pipeline segments from GEM GOIT tracker.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "Global Energy Monitor — CC BY 4.0. NC 조항 없음, 상업 이용 가능.",
  },
  {
    layerId: "gas-pipelines",
    source: "Global Energy Monitor (GEM)",
    url: "/data/{profile}/gas-pipelines.json",
    cadence: "Static build (GEM 2025-11)",
    attribution: "Global Energy Monitor (CC BY 4.0)",
    notes: "Gas transmission pipelines from GEM GGIT tracker.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "Global Energy Monitor — CC BY 4.0.",
  },
  {
    layerId: "lng-terminals",
    source: "Global Energy Monitor (GEM) — Global Gas Infrastructure Tracker, LNG terminals",
    url: "/data/{profile}/lng-terminals.json",
    cadence: "Static build (GEM 2026-10 release; scripts/build-infra-static-datasets.py)",
    attribution: "Global Energy Monitor (CC BY 4.0)",
    notes:
      "GEM GGIT 2026-10 릴리스 LNG 터미널 유닛 1,273개를 터미널(projectid) 단위 477곳으로 묶었다(99개국). " +
      "상태: operating 255 · construction 67 · proposed 155 — cancelled·shelved·retired·idled·mothballed 제외. " +
      "GEM 등록 폼 대신 CC BY 4.0 미러(source.coop portolan-mirrors)의 GeoParquet 에서 빌드한다.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "Global Energy Monitor — CC BY 4.0.",
  },
  {
    layerId: "oil-refineries",
    source: "Climate TRACE v6 — oil and gas refining assets",
    url: "/data/{profile}/oil-refineries.json",
    cadence: "Static build (Climate TRACE v6; scripts/build-infra-static-datasets.py)",
    attribution: "Climate TRACE (CC BY 4.0)",
    notes:
      "Climate TRACE v6 정유 자산 728곳(110개국). 가동 정유소 위치와 처리능력(BBL/일)·자산유형·운영사를 담는다. " +
      "kind: oil-refinery — 인프라 범례 토글 showOilRefineries 로 연결(오른쪽 그룹 범례 「에너지」).",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "Climate TRACE — CC BY 4.0.",
  },
  {
    layerId: "dams",
    source: "Global Dam Watch database v1.0 — barriers (large dams)",
    url: "/data/{profile}/dams.json",
    cadence: "Static build (GDW v1.0, 2024; scripts/build-infra-static-datasets.py)",
    attribution: "Global Dam Watch v1.0 (Lehner et al., 2024; CC BY 4.0)",
    notes:
      "GDW v1.0 장벽 41,145곳 중 대형만 골랐다(1,403곳·113개국, 이름 없는 51곳 제외): 저수용량 1,000백만㎥↑ 또는 댐 높이 100m↑ 또는 저수면적 100㎢↑ 또는 수력 100MW↑. " +
      "수력 발전소는 GEM gem-hydro 레이어가 따로 맡는다. kind: dam.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "Global Dam Watch — CC BY 4.0.",
  },
  {
    layerId: "subsea-pipelines",
    source: "GEM offshore + EMODnet Human Activities",
    url: "/data/{profile}/subsea-pipelines.json",
    cadence: "Static build (GEM keywords + EMODnet WFS)",
    attribution:
      "Global Energy Monitor (CC BY 4.0); EMODnet Human Activities (European Commission)",
    notes:
      "Worldwide offshore/subsea oil·gas from GEM name/location heuristics, plus European seas from EMODnet WFS. Zoomed-in OSM underwater merges client-side.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "GEM(CC BY 4.0) + EMODnet(공개).",
  },
  {
    layerId: "pipelines-osm",
    source: "OpenStreetMap (Overpass)",
    url: "/api/pipelines-osm",
    cadence: "On zoom (regional+), 1h cache",
    attribution: "© OpenStreetMap contributors (ODbL)",
    notes:
      "Viewport Overpass: man_made=pipeline (substance oil|gas|petroleum) and location=underwater|offshore|seabed. Merged with GEM/EMODnet when zoomed in.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "OpenStreetMap — ODbL.",
  },
  {
    layerId: "economic-centers",
    source: "Local build + World Bank context",
    url: "/api/layers/economic-centers",
    cadence: "4 hours",
    attribution:
      "Wikidata (CC0) / OpenStreetMap contributors (ODbL) / World Bank Open Data (CC BY 4.0)",
    notes:
      "Major global economic hubs scored by finance infrastructure, trade gateway presence, urban scale, and country GDP.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "Wikidata(CC0) + OSM(ODbL) + World Bank(CC BY 4.0).",
  },
  {
    layerId: "escalation-signals",
    source: "파생 지표 (뉴스 파이프라인 위 계산)",
    url: "src/lib/escalationSignals.ts · 근거: src/lib/escalationTheory.ts",
    cadence: "뉴스 수집과 동일 (별도 크롤러 없음)",
    attribution:
      "판정 축은 RAND 확전 문헌 (Morgan et al., Dangerous Thresholds MG-614 · Radin et al., A Vocabulary of Escalation RR-A1933-1) · 전이 경로는 Forsberg, Neighbors at Risk",
    notes:
      "이미 수집 중인 기사에 '임계선을 넘었는가'를 계산해 붙이는 파생 지표다. 새 크롤러·LLM 없음. " +
      "RAND 정의(확전 = 강도 또는 범위의 증가로서 참여자 중 하나 이상이 중요하다고 여기는 임계선을 넘는 것)를 따르며, " +
      "수직(강도)/수평(범위) 차원으로 분류한다. " +
      "⚠️ 확전 여부·확률·의도를 판정하지 않는다. 의도 축(고의·비의도·사고)은 공개 보도로 알 수 없어 분류에서 제외했다. " +
      "⚠️ 모든 점수 항목은 매칭 근거 문자열과 함께 UI 에 공개된다 — 사용자가 판정을 검증할 수 있어야 한다. " +
      "가중치는 '임계선을 넘었을 때 대응 의무가 얼마나 성문화되어 있는가' 기준이며 심각도가 아니다.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "proprietary",
    commercialUse: "allowed",
    commercialNote: "자체 파생 지표 — 우리 저작물. 문헌은 개념 인용.",
  },
  {
    layerId: "mof-port-flows",
    source: "해양수산부 항만 입출항 (PORT-MIS)",
    url: "https://www.data.go.kr/data/15059059/openapi.do → /data/{profile}/korea-macro.json",
    cadence: "월간 통계 · cron 1회/일 (npm run korea:fetch)",
    attribution: "해양수산부 · 공공데이터포털(data.go.kr)",
    notes:
      "항만별 입출항 실적 + 한중일물류 입출항정보. **화물량·다음항·목적지를 포함한다.** " +
      "신고 기반이라 AIS 보다 정확하고, 'ais' 레이어의 MarineTraffic 상업 라이선스 문제를 " +
      "부분적으로 우회한다. 실시간 위치는 못 주지만 '물량이 어디로 흐르나'를 준다 — " +
      "해운 B2B 가 실제로 묻는 질문이다. " +
      "⚠️ 톤수는 G/T·D/W/T·실화물톤이 섞여 온다. 단위별로 분리 보존하며 합산하지 않는다. " +
      "⚠️ 입출항 방향 표기가 제각각이라(I/O·입항/출항·ENTRY) 매핑 실패 시 null 로 둔다(추측 금지).",
    status: "planned",
    ingest: "static-build",
    commercialUse: "unknown",
    commercialNote:
      "활용신청 페이지 하단의 공공누리 유형 확인 전까지 유료 노출 금지. " +
      "입출항 척수·톤수는 사실의 집합이라 저작물성이 약하지만 확인 전에는 unknown 을 유지한다.",
  },
  {
    layerId: "korea-macro-ecos",
    source: "한국은행 경제통계시스템(ECOS)",
    url: "https://ecos.bok.or.kr/api/StatisticSearch/... → /data/{profile}/korea-macro.json",
    cadence: "일·월 혼재 · cron 1회/일",
    attribution: "한국은행 경제통계시스템(ECOS)",
    notes:
      "원/달러 환율·기준금리·국고채 3년. 시장 등불·티커에 붙는다. " +
      "⚠️ **data.go.kr 이 아니라 자체 포털**이라 이용약관이 별도다. " +
      "⚠️ 실패를 HTTP 200 + RESULT.CODE 로 준다 — 조용한 실패를 막으려 파서가 예외를 던진다. " +
      "⚠️ 분기 기간이 5자리(20261)로 와서 월(202601)과 구분해야 한다. " +
      "⚠️ 결측을 0 으로 만들면 '환율 0원'이 되어 차트가 무너진다 — null 로 둔다.",
    status: "planned",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "unknown",
    commercialNote:
      "ECOS 자체 이용약관 확인 필요 (data.go.kr 공공데이터법 체계와 별개). 확인 전 유료 노출 금지.",
  },
  {
    layerId: "korea-macro-kosis",
    source: "통계청 KOSIS 공유서비스",
    url: "https://kosis.kr/openapi/... → /data/{profile}/korea-macro.json",
    cadence: "월·분기 · cron 1회/일",
    attribution: "통계청 KOSIS",
    notes:
      "에너지 수급·산업 통계. 지경학 양피지 보조. " +
      "⚠️ **자체 포털** — 이용약관 별도. " +
      "⚠️ 정상 응답은 최상위가 **배열**이고 실패는 객체(err 필드)다. " +
      "⚠️ 단위(UNIT_NM)가 행마다 다를 수 있어 버리면 다른 지표를 같은 축에 그리게 된다.",
    status: "planned",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "unknown",
    commercialNote:
      "KOSIS 자체 이용약관 확인 필요. 확인 전 유료 노출 금지.",
  },
  {
    layerId: "kcs-trade",
    source: "관세청 무역통계 (품목별 수출입실적)",
    url: "https://www.data.go.kr/data/15101609/openapi.do → /data/{profile}/kcs-trade.json",
    cadence: "월간·10일 단위 갱신 · cron 1회/일 (npm run kcs:fetch)",
    attribution: "관세청 무역통계 · 공공데이터포털(data.go.kr)",
    notes:
      "HS 코드별 한국 수출입 실적. **GTA 와 HS 챕터(앞 2자리)로 조인한다** — " +
      "GTA 가 '어떤 조치가 있었나'(정책)를 주고, 관세청이 '그래서 물동량이 어떻게 움직였나'(실적)를 준다. " +
      "거기에 GEM 시설 레이어를 붙이면 '그 공장이 어디 있나'까지 이어진다. " +
      "⚠️ 원본 금액 단위가 **천 달러**다 — exportUsd/importUsd 가 달러 환산값이고 " +
      "exportThousandUsd 가 원본이다. 원본을 달러로 표기하면 1000배 틀린다. " +
      "⚠️ HS 부호는 앞자리 0 이 잘려 오는 경우가 있어 normalizeHs() 로 복원한다 ('208'→'0208').",
    status: "planned",
    ingest: "static-build",
    commercialUse: "unknown",
    commercialNote:
      "활용신청 페이지 하단의 공공누리 유형 확인 전까지 유료 노출 금지. " +
      "통계 수치는 사실의 집합이라 저작물성이 약해 제1유형이거나 표시가 없을 가능성이 높지만, " +
      "확인 전에는 unknown 을 유지한다 (미확인 ≠ 안전).",
  },
  {
    layerId: "gta-interventions",
    source: "Global Trade Alert",
    url: "https://api.globaltradealert.org/api/v1/data/ → /api/layers/gta-interventions",
    cadence: "Daily (npm run gta:fetch · cron 1회/일)",
    attribution: "Global Trade Alert (globaltradealert.org) · CC BY 4.0",
    notes:
      "무역정책 조치 — 관세·보조금·수출제한 등. GTA 연구진이 관보·공식문서를 코딩한 2차 자료다. " +
      "⚠️ 레코드에 좌표가 없다(관할권 UN 코드·HS 품목·CPC 섹터뿐). 지구본에는 " +
      "implementer 중심 → affected 중심 호(arc)로 렌더한다 (gtaTradePaths.ts). " +
      "⚠️ Red/Amber/Green 은 GTA 의 평가이지 객관적 사실 판정이 아니므로 UI 에서 반드시 귀속 표기할 것. " +
      "basic 접근은 셀프서비스 API 키로 가능하고, full 접근(설명·1차출처·관세율 prior/new)은 " +
      "data@globaltradealert.org 승인 대상이다. " +
      "UI 배선 완료(레이어 토글·호 렌더·country-centroids 조회) — 남은 건 .env 의 " +
      "GTA_API_KEY 발급·등록과 npm run gta:fetch 최초 실행뿐. 키 없으면 레이어를 켜도 빈 화면(정상 동작).",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "데이터는 CC BY 4.0 이나 GTA 서비스 약관이 'free for non-commercial users'. 아직 SaaS(유료 티어) 전이라 지금은 노출하되, 유료화 시 이 레이어부터 재검토하거나 상업 라이선스를 문의할 것 (data@globaltradealert.org).",
  },
  {
    layerId: "atop-alliances-draft",
    source: "ATOP (Alliance Treaty Obligations and Provisions) v5.1",
    url: "http://www.atopdata.org/data.html",
    cadence: "1회성 — 신규 허브 국가 조사할 때 또는 ATOP 신버전 발간 시에만 재실행 (실시간 폴링 아님)",
    attribution: "Leeds et al., ATOP Project v5.1 (atopdata.org)",
    notes:
      "동맹조약 원문을 코딩한 학술 데이터셋(커버리지 1815–2018). 기존 관계망 오버레이" +
      "(src/lib/alliedBlocCountryPolygons.ts, NATO/AUKUS/CRINK/CSTO/미국 양자조약 6단계 분류)를 " +
      "자동 대체하지 않는다 — 그건 이미 nato.int·odkb-csto.org·뉴스로 출처를 단 수기 큐레이션이다. " +
      "scripts/fetch-atop-alliances.js가 하는 일은 (1) 기존 분류와 ATOP 공식 조약 데이터를 대조해 " +
      "불일치·누락을 QA하고 (2) 다음 허브 후보 국가의 동맹 관계 초안을 사람이 처음부터 조사하는 대신 " +
      "제공하는 것. ⚠️ 2018년 이후 조약(2024 북·러 포괄적 전략 동반자 조약 등)은 이 데이터셋에 없음 — " +
      "반드시 수기 오버라이드 필요. 원본 CSV/Stata는 직접 다운로드해야 함(가입 불필요, 스크립트가 " +
      "자동 다운로드하지 않음) — `node scripts/fetch-atop-alliances.js <원본.csv>`. 결과는 " +
      "scripts/data/atop-alliances-draft.json 초안일 뿐, 병합은 사람이 diff 보고 판단.",
    status: "planned",
    ingest: "static-build",
    commercialUse: "unknown",
    commercialNote: "ATOP는 학술 인용 요구가 있는 무료 공개 데이터. 상업 배포 전 atopdata.org 이용조건 재확인 필요. 수집은 1회성 CLI(자동 폴링 아님).",
  },
  {
    layerId: "icow-territorial-claims-draft",
    source: "ICOW (Issue Correlates of War) Territorial Claims Data",
    url: "http://www.paulhensel.org/icowterr.html",
    cadence: "1회성 — 신규 허브 후보 조사할 때 또는 ICOW 신버전 발간 시에만 재실행 (실시간 폴링 아님)",
    attribution: "Hensel & Mitchell, ICOW Territorial Claims Data (paulhensel.org / data.icow.org)",
    notes:
      "국경·영유권 분쟁 dyad를 코딩한 학술 데이터셋. 기존 TERRITORIAL_DISPUTE_EPISODES" +
      "(src/data/territorialDisputeEpisodes.ts)의 줄글 서사(briefing/presentLink 등)는 자동 생성하지 " +
      "않는다 — 뇌피셜 서사 금지 원칙. scripts/fetch-territorial-claims.js는 구조적 사실(당사국·연도· " +
      "클레임명)만 초안으로 뽑고, 기존 아카이브와 이름 매칭 휴리스틱으로 중복 후보만 표시한다(확정 아님). " +
      "⚠️ 원본 데이터셋 버전에 따라 최신 커버리지가 2000년대~2010년대 초반에서 끊김 — 2020 나고르노-" +
      "카라바흐 2차, 2023~ 가자 등 최근 분쟁은 당연히 빠져 있고 실행 로그가 실제 fileYearRange를 출력함. " +
      "briefing류 줄글은 LLM 초안 + 필성 검수로 별도 채운 뒤 사람이 territorialDisputeEpisodes.ts에 " +
      "직접 반영. 원본 CSV는 직접 다운로드해야 함 — `node scripts/fetch-territorial-claims.js <원본.csv>`. " +
      "결과는 scripts/data/territorial-claims-draft.json.",
    status: "planned",
    ingest: "static-build",
    commercialUse: "unknown",
    commercialNote: "ICOW는 학술 인용 요구가 있는 무료 공개 데이터. 상업 배포 전 paulhensel.org 이용조건 재확인 필요. 수집은 1회성 CLI(자동 폴링 아님).",
  },
  {
    layerId: "peacesciencer-dyad-backdrop",
    source: "peacesciencer (R) · CoW contiguity · Thompson strategic rivalries",
    url: "https://svmiller.com/peacesciencer/",
    cadence: "1회성 CLI — dyad 카피 갱신 시에만 Rscript 재실행 (실시간 폴링 아님)",
    attribution:
      "Miller, peacesciencer (Conflict Management and Peace Science, 2022); " +
      "Correlates of War Direct Contiguity; Thompson et al. strategic rivalries — cite via ps_cite()",
    notes:
      "속보 양피지(buildFlashCausalEssay)에 국가쌍 역사 배경 1문단을 붙인다. " +
      "지정학(conflict)·지경학(economy) 모드에서만 — 역사·관측·항적에서는 생략. " +
      "사실 코어(접경·라이벌)는 고정, 속보 앵글(kinetic/patrol/diplomacy/chokepoint/market)에 따라 " +
      "강조·연한 구조 전망만 바뀐다. 단정·투자 권유·공식 경보 아님 고지 포함. " +
      "수치 뼈대는 scripts/export-peacesciencer-dyads.R → scripts/data/peacesciencer-dyads-draft.json, " +
      "유저 문장은 src/data/peaceScienceDyads.ts + src/lib/peaceScienceAngles.ts. " +
      "조회·문단 조립은 src/lib/peaceScienceInsight.ts.",
    status: "shipped",
    ingest: "static-build",
    commercialUse: "unknown",
    commercialNote:
      "학술 패키지·CoW/라이벌리 원천 — 상업 배포 전 각 데이터셋 이용조건·인용 재확인. 수집은 1회성 CLI.",
  },
  {
    layerId: "world-stats",
    source: "Statistics of the World API",
    url: "/api/world-stats/countries",
    cadence: "1 hour cache (API Pro)",
    attribution: "Statistics of the World · World Bank WDI / IMF (provider terms apply)",
    notes:
      "Country GDP·population·trade·defense·inflation·growth cards for econ insight parchment and region panel. History shock + peer compare. Proxied with STATSOFTHEWORLD_API_KEY. Routes: /macro, /market-lamp, /compare, /rankings, /history. Bulk CSV: statisticsoftheworld.com/data.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "Statistics of the World — 유료 API, 제공자 약관에 상업 조건 확인.",
  },
  {
    layerId: "critical-minerals",
    source: "USGS Professional Paper 1802 — Global Distribution of Selected Mines, Deposits, and Districts of Critical Minerals",
    url: "/data/{profile}/resources.json",
    cadence: "Static build (USGS data release 10.5066/F7GH9GQR, 2017; scripts/build-infra-static-datasets.py)",
    attribution: "U.S. Geological Survey (public domain)",
    notes:
      "USGS PP 1802 핵심광물 매장지 2,121곳(116개국, 22개 광물 — 리튬·코발트·희토류·흑연·망간·티타늄·니오븀·탄탈럼 등). " +
      "좌표·광종·매장유형·국가는 USGS 원본값 그대로. resources 뷰포트 레이어 파일(resources.json)로 실린다.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote: "미 지질조사국(USGS) — 미 정부 저작물, 퍼블릭 도메인.",
  },
  {
    layerId: "resource-deposits",
    source: "Curated strategic deposit footprints",
    url: "/data/{profile}/resource-deposits.json",
    cadence: "Static build (scripts/build-resource-deposits.js)",
    attribution: "CrossCheckGlobe curated outlines (approximate extents)",
    notes:
      "Irregular Polygon footprints for major lithium/REE/uranium/titanium/copper belts. Not cadastral geology — thematic map extents. Shown with showResources.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "proprietary",
    commercialUse: "allowed",
    commercialNote: "자체 큐레이션 외곽선 — 우리 저작물.",
  },
  {
    layerId: "internet-exchanges",
    source: "World Bank — Internet Exchange Points (2020 release)",
    url: "/data/{profile}/internet-exchanges.json",
    cadence: "Static build (scripts/build-infra-static-datasets.py)",
    attribution: "World Bank, Internet Exchange Points (CC BY 4.0)",
    notes:
      "전 세계 IXP 876곳(150개국). 세계은행이 CC BY 4.0 으로 공개한 IXP 목록을 쓴다 — 원 데이터는 PCH·PeeringDB·HE 목록을 " +
      "GeoNames 도시 좌표로 지오코딩한 것이라 좌표 정밀도는 '도시'다(meta.coordPrecision=city). " +
      "⚠️ PeeringDB 원본은 AUP(https://www.peeringdb.com/aup)가 상업적 이용·벌크 재배포를 금지하므로 직접 쓰지 않는다. " +
      "갱신: python3 scripts/build-infra-static-datasets.py --only internet-exchanges",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "World Bank — CC BY 4.0. PeeringDB 원본은 AUP 로 상업 이용 금지 — 사용하지 않는다.",
  },
  {
    layerId: "sanctions-entities",
    source: "OFAC SDN + UN 안보리 제재대상 (vendor 번들 → 로컬 빌드)",
    url: "/api/layers/sanctions-entities",
    cadence: "Daily (24h cache) · vendor 파일 갱신 시 npm run sanctions:build 재실행",
    attribution: "US Treasury OFAC / UN Security Council",
    notes:
      "2026-09 재구축 완료. scripts/build-sanctions-entities.js 가 " +
      "scripts/vendor/sigint-news-layers/sanctions-entities.json (14MB, 리포에 이미 있음) 을 " +
      "파싱해 개인·법인·선박 19,709건 (OFAC 18,707 · UN 1,002) 을 산출한다. " +
      "⚠️ vendor 파일이 약 11.18MB 지점에서 손상돼 있어 그 앞부분만 파싱한다 — " +
      "원본을 다시 받으면 이 손상 처리는 제거 가능. " +
      "⚠️ 좌표가 실제로 있는 건 268건(1.4%)뿐이다. 나머지를 국가 중심점에 찍어 지어내지 않고, " +
      "두 갈래로 낸다: points(좌표 있는 것만) + rollup(관할권별 집계, 국가 음영용이지 핀이 아님). " +
      "⚠️ EU·UK 명단은 이 vendor 파일에 없다 — lists 표기에서 뺐다. 필요하면 별도 수집 필요.",
    status: "shipped",
    ingest: "static-build",
    commercialUse: "allowed",
    commercialNote: "OFAC(미 정부 저작물)·UN 안보리 제재목록 — 공공 목록, 상업 이용 가능.",
  },
  {
    layerId: "refugee-camps",
    source: "Static build",
    url: "/data/{profile}/refugee-camps.json",
    cadence: "Project versioned",
    attribution: "UNHCR / public datasets",
    notes: "Major UNHCR-registered refugee settlements and camps.",
    status: "shipped",
    ingest: "static-build",
    commercialUse: "allowed",
    commercialNote: "UNHCR 등 공공 데이터.",
  },
  {
    layerId: "arms-embargo-zones",
    source: "Official lists · local build",
    url: "/api/layers/arms-embargo-zones",
    cadence: "Daily (24h cache)",
    attribution: "UN / EU / UK / US + Wikidata",
    notes:
      "Country-level arms embargo zones from official sources with Wikidata SPARQL fallback.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "CC0-1.0",
    commercialUse: "allowed",
    commercialNote: "UN·EU·UK·US 공공 목록 + Wikidata(CC0).",
  },
  {
    /*
     * 2026-08-01 감사에서 신설.
     *
     * `feedCatalog.ts` 의 지정학 RSS 피드(12개 전역 × 매체, 항목 220여 개)가
     * **카탈로그에 등재조차 안 돼 있었다.** 가장 저작권 민감한 자산이
     * `verify:commercial` 게이트의 관할 밖이라, 게이트가 "통과"를 찍어도
     * 실제로는 점검되지 않은 상태였다.
     *
     * @see docs/copyright-audit-2026-08-01.md — O-2
     */
    layerId: "news-geopolitics-rss",
    source: "BBC / Reuters / NYT / WSJ / Al Jazeera / TASS / RT 외 60여 매체",
    url: "/api/news-stream",
    cadence: "90s cache",
    attribution: "Each outlet RSS terms",
    notes:
      "지정학 뉴스 스트림 — feedCatalog.ts 의 12개 전역(global·middle-east·russia-ukraine·china-taiwan·korea·japan·south-asia·southeast-asia·africa·arctic·atlantic·south-america) RSS 피드. 제목 + 최대 220자 스니펫 + 원문 링크만 보관하며 한국어 번역본을 함께 제공한다.",
    status: "shipped",
    ingest: "live-poll",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "매체별 RSS 약관이 제각각이다. NYT·WSJ·Reuters 등 주요 매체는 RSS 를 개인·비상업 이용으로 한정한다. 제목+링크 인용은 통상 허용되나 (a) 본문 스니펫 재배포와 (b) 한국어 번역(2차적저작물 작성, 저작권법 제22조)은 별개 권리다. 스니펫 상한 220자(RSS_BODY_SNIPPET_MAX)·표시 200자(LAMP_DISPLAY_SUMMARY_MAX)로 묶어뒀으나, 유료 노출 전 매체별 개별 확인 또는 자체 LLM 요약(docs/llm-news-digest.md)으로 대체 필요.",
  },
  {
    /*
     * YouTube Atom 피드(feeds/videos.xml) 기반. 2026-08-01 감사에서 신설.
     * 구현은 ToS 준수 패턴 — 공식 embed 플레이어 + i.ytimg.com 썸네일 핫링크.
     * 영상 파일 다운로드·재호스팅 없음.
     */
    layerId: "news-video-youtube",
    source: "YouTube (BBC / Reuters / AP / Al Jazeera / DW / Bloomberg / CNBC / FT)",
    url: "/api/video-news",
    cadence: "폴링 (Atom)",
    attribution: "YouTube · 각 채널 저작권자",
    notes:
      "방송·와이어 공식 채널의 Atom 피드. 재생은 공식 embed 플레이어(youtube.com/embed), 썸네일은 i.ytimg.com 핫링크 — 영상 파일을 내려받거나 재호스팅하지 않는다.",
    status: "shipped",
    ingest: "live-poll",
    dataLicense: "upstream",
    commercialUse: "unknown",
    commercialNote:
      "YouTube ToS 는 API Services 또는 공식 embed 플레이어 외의 프로그램적 접근을 제한한다. 공개 Atom 피드(feeds/videos.xml) 사용은 회색지대 — 유료 노출 전 YouTube Data API v3 로 전환하거나 약관 확인 필요. 재생·썸네일 구현 자체는 ToS 가 요구하는 패턴을 따르고 있다.",
  },
  {
    layerId: "news-economy-rss",
    source: "Reuters / WSJ / CNBC / FT / Google News",
    url: "/api/news-stream?packages=geo-trader",
    cadence: "90s cache",
    attribution: "Each outlet RSS terms",
    notes:
      "Major-industry & company headlines for geo-trader: Big Tech/AI, semis (Nvidia·TSMC·ASML), EV/batteries, oil majors, shipping lines, plus market wires. Fetched via ALL_ECON_FEEDS.",
    status: "shipped",
    ingest: "live-poll",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "매체별 RSS 약관. 제목+링크 인용은 통상 허용되나 본문·이미지 재배포는 별도. 유료 노출 전 매체별 확인.",
  },
  {
    layerId: "telegram-osint",
    source: "IRONSIGHT (Nobler Works)",
    url: "/api/telegram-alerts",
    cadence: "Embed scrape · sync on demand",
    attribution: "Copyright (c) 2026 Nobler Works · MIT License",
    notes:
      "Public Telegram channel catalog derived from IRONSIGHT (MIT). Post bodies belong to channel operators — in-product shows ~half snippet only; full post via t.me CTA (optional click-to-load embed). Not in LLM pipeline. See telegramOsintPolicy.ts.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "IRONSIGHT 채널 카탈로그는 MIT. 채널 게시물은 운영자 저작물 — 제품은 약 절반 스니펫만 표시하고 전문은 t.me CTA. 임베드는 사용자 클릭 시에만.",
  },
  {
    layerId: "app-data",
    source: "Natural Earth + GDELT build",
    url: "/api/data-stream?file=app-data.json",
    cadence: "Static build · stream on demand",
    attribution: "Natural Earth · GDELT",
    notes:
      "Manifest app-data.json + countries/disputes/places chunks. First paint loads countries+disputes only; places.json deferred. gzip: npm run data:compress.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote: "Natural Earth(퍼블릭 도메인) + GDELT(공개).",
  },
  {
    layerId: "dispute-zones-me",
    source: "IRONSIGHT regionBoxes → disputes.json → D1 hatch",
    url: "/api/render/dispute-paths",
    cadence: "Build / Cron warm · toggle on-demand D1",
    attribution: "Copyright (c) 2026 Nobler Works · MIT License (IRONSIGHT reference)",
    notes:
      "Middle East combat/tension boxes (IRONSIGHT iran-israel) merged into disputes.json. Hatch precomputed to D1 `dispute_hatch_paths`; client fetches on war/diplomatic toggle only.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote: "IRONSIGHT — MIT License.",
  },
  {
    layerId: "viina-ukraine-control",
    source: "VIINA → D1 hatch snapshot",
    url: "/api/render/ukraine-control-paths",
    cadence: "Build / Cron warm · toggle on-demand D1",
    attribution: "VIINA · Open Database License (ODbL) v1.0",
    notes:
      "Ukraine control hatch precomputed (`ukraine:hatch:build`) into D1. Globe toggles fetch snapshot paths only — no client geometry hatch. VIINA raw stays private.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "ODbL-1.0",
    commercialUse: "allowed",
    commercialNote: "VIINA — ODbL. 상업 이용 가능하되 렌더 전용 유지(원본 export 금지).",
  },
  {
    layerId: "liveuamap-frontline-events",
    source: "Liveuamap mpts → memory store (48h)",
    url: "/api/liveuamap · POST /api/liveuamap/sync",
    cadence: "UA ≥15m warm on GET · cron sync · client poll 15s · 1 event = 1 parchment",
    attribution: "Liveuamap — frontline OSINT (approximate geolocation)",
    notes:
      "서버만 LIVEUAMAP_API_KEY로 mpts 호출. Point 1건=양피지 1장. 일 200 캡·regions 슬롯. Cesium 쪽지/독/양피지·핀. KO는 sync 시 titleKo/bodyKo. 출처 표기: liveuamap.com.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote:
      "Liveuamap About/ToS: data·map tiles·area polygons may be used in your work with reference to liveuamap.com; paid API for integrating into software. 3rd-party photos/text via source link remain under original network ToS. 서버 전용 키·attribution 유지.",
  },
  {
    layerId: "liveuamap-control-polygons",
    source: "Liveuamap mpts fields/kmls → D1 liveua-{region}",
    url: "/api/deepstate/frontlines?region=ukraine|yemen|lebanon",
    cadence: "Same sync as events · empty fields → layer off",
    attribution: "Liveuamap — areas of control (approx. geocoding)",
    notes:
      "점령면 본선. 가짜 면 생성 금지. 우크라는 LiveUA 우선·DeepState 폴백(resolveUkraineOccupied). YE/LB는 LiveUA만. 출처 표기: liveuamap.com.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote:
      "동일 Liveuamap ToS(영역 폴리곤 포함, liveuamap.com 참조). DeepState 폴백 레이어는 별도 license-required.",
  },
  {
    layerId: "deepstate-ukraine-occupied",
    source: "DeepState Map → 3-day occupied coordinate snapshot (LiveUA fallback)",
    url: "/api/deepstate/frontlines",
    cadence: "Off by default (DEEPSTATE_ENABLED=1 only after permission)",
    attribution: "DeepStateMap.live — occupied coordinates (fallback when LiveUA empty)",
    notes:
      "LiveUA 통제면이 없을 때만 사용. news_project occupiedUkraine처럼 좌표만 3일마다 반영. 유저 GET은 D1/정적 스냅샷만 읽고, 3일이 지났을 때만 DeepState history/last를 한 번 친다.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "DeepStateMap API는 상업 사전승인제. LiveUA 안정 시 warm 축소 — 승인 후 유지하거나 LiveUA만 사용.",
  },
  {
    layerId: "korea-missile-incidents",
    source: "GDELT live · DPRK missile dens",
    url: "/api/gdelt + src/data/koreaMissileIncidentsSeed.ts",
    cadence: "Live GDELT · layer toggle",
    attribution: "GDELT · open reporting / known launch anchors",
    notes:
      "주황 네온 점+물결. 상시 시드가 아니라 최신(24h) 미사일·발사 속보가 있을 때만 점등. 탄착군 미확정 — 발생 좌표 기준. 실시간 궤적·탄착은 우크라 NEPTUN. NEXT_PUBLIC_CONFLICT_EVENTS_REPLACE_LEGACY(기본 on) 켜지면 conflict-events 로 대체되어 숨김 — 코드는 병행 롤백용으로 유지.",
    status: "shipped",
    ingest: "live-api",
    commercialUse: "allowed",
    commercialNote: "GDELT — 공개.",
  },
  {
    layerId: "ukraine-strikes-russia",
    source: "GDELT live · 러시아 피격지 앵커",
    url: "/api/gdelt + src/data/russiaStrikeIncidentsSeed.ts",
    cadence: "Live GDELT · layer toggle",
    attribution: "GDELT · reported strikes on Russian targets (unverified)",
    notes:
      "우크라이나 → 러시아(및 점령지) 타격. 러시아는 공식 실시간 방공 경보를 공개하지 않아 궤적·탄착 불가 — 자주 피격되는 지점(벨고로드·쿠르스크·엥겔스·세바스토폴·정유소 등) 앵커에 최신(24h) GDELT 속보가 러시아 표적 지명과 함께 있을 때만 실제 사건 좌표로 점등, 없으면 큐레이션 앵커 상위 5곳을 『앵커만 (라이브 없음)』으로 표시. 모두 「보도·미확인」. NEPTUN(우크라로 오는 위협)의 반대 방향. 2026-12-27 — conflict-events 대체에서 빼고 전술장(2키) 기본 ON 레이어로 되살렸다(데이터: GDELT 공개 + 공개 보도 기반 앵커).",
    status: "shipped",
    ingest: "live-api",
    commercialUse: "allowed",
    commercialNote: "GDELT — 공개.",
  },
  {
    layerId: "china-theater-incidents",
    source: "GDELT live · China theater dens (dyad layers)",
    url: "/api/gdelt + src/data/chinaTheaterIncidentsSeed.ts",
    cadence: "Live GDELT · layer toggles",
    attribution: "GDELT · theater dens for China↔Taiwan / Japan / Philippines / US↔China",
    notes:
      "빨간 네온 점 + 물방울 리플. 시드 앵커는 매칭용 — 최신(24h) GDELT 속보가 앵커 근처에 있을 때만 사건 좌표에 표시. NEXT_PUBLIC_CONFLICT_EVENTS_REPLACE_LEGACY(기본 on) 켜지면 conflict-events(대만 전장)로 대체되어 숨김 — 코드는 병행 롤백용으로 유지.",
    status: "shipped",
    ingest: "live-api",
    commercialUse: "allowed",
    commercialNote: "GDELT — 공개.",
  },
  {
    layerId: "conflict-events",
    source: "Conflict Events pipeline — GDELT + NewFeeds + news-stream (dedup·cluster)",
    url: "src/lib/conflictEvents/* (buildConflictEventClusters, 클라이언트 병합 — 별도 API 없음)",
    cadence: "렌더 시 즉시 병합 · geohash(정밀도5)+10km+2h+자카드≥0.34 클러스터링",
    attribution: "GDELT · NewFeeds (MIT) · news-geopolitics-rss 산하 매체 — 호버 시 개별 소스명 표시",
    notes:
      "13개 전장(이란·우크라이나·예멘–사우디·대만·한국·레바논·시리아·쿠릴·발트·흑해·캅카스·일본·중앙아시아) 통합 이벤트 레이어. GDELT·NewFeeds·news-stream 원시 이벤트를 지오해시+시간+자카드 유사도로 클러스터링해 중복 핀을 제거하고, 독립 소스 수 기반 confidence(단일 보도/corroborated/high-confidence)를 매긴다. NEXT_PUBLIC_CONFLICT_EVENTS_REPLACE_LEGACY(기본 on)가 켜지면 korea-missile-incidents·china-theater-incidents·newfeeds-iran 3개 레거시 레이어를 대체해 숨긴다(2026-12-27 ukraine-strikes-russia는 전술장 기본 ON 레이어로 복귀). 좌표 미확정 애매 케이스만 배치당 최대 8건 LLM(gazetteer id만 선택, 좌표 창작 금지)로 보강.",
    status: "shipped",
    ingest: "mapped-existing",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "GDELT(공개)·NewFeeds(MIT) 부분은 상업 이용 가능하나, news-stream 병합분은 news-geopolitics-rss 항목과 동일한 매체별 RSS 약관 제약을 그대로 상속한다 — 유료 노출 전 그쪽 확인과 동일 조건 적용.",
  },
  {
    layerId: "nuclear-warheads",
    source: "Our World in Data — Nuclear warhead stockpiles",
    url: "https://ourworldindata.org/grapher/nuclear-warhead-stockpiles-lines",
    cadence: "Annual (OWID/FAS) · static seed",
    attribution: "Our World in Data · FAS Nuclear Notebook",
    notes:
      "각국 좌표 위 ICBM 아이콘 + 최신(2026) 핵탄두 보유 수. 보유 9개국(러·미·중·프·영·인·파·이스라엘·북한)만 표시, 폐기국(남아공)·세계 합계 제외.",
    status: "shipped",
    ingest: "static-build",
    dataLicense: "CC-BY-4.0",
    commercialUse: "allowed",
    commercialNote: "Our World in Data(CC BY) + FAS Nuclear Notebook.",
  },
  {
    layerId: "mediazona-casualties",
    source: "Mediazona × BBC (KIA) · CSIS estimate (WIA)",
    url: "/api/mediazona-casualties",
    cadence: "Homepage scrape · 1h cache · Kaggle panel seed fallback",
    attribution: "Mediazona · BBC Russian Service · CSIS (WIA est.) · Meduza",
    notes:
      "Globe overlay: named RU KIA (lower bound) + CSIS WIA estimate on the Ukraine theater. (Removed from map UI with frontline casualty layer.)",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "Mediazona·BBC·Meduza — 언론사 저작물. 수치 인용과 본문 재배포는 다름.",
  },
  {
    layerId: "living-conflict-taiwan",
    source: "GDELT Doc 2.0 (query_tag=taiwan-tension) · optional Telegram OSINT",
    url: "/api/living-conflict/taiwan-strait",
    cadence: "Cron heuristic curate · daily · seed baseline always available",
    attribution: "GDELT Project · Telegram public channels (when available)",
    notes:
      "진행형 대만해협 타임라인. LLM 없이 점수·시간 상위 헤드라인을 1~2줄로 압축. 「자동 요약 · 오보 가능」 고지. 수동 검수는 시드/JSON 덮어쓰기.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "GDELT 는 공개이나 Telegram 채널 글은 운영자 소유.",
  },
  {
    layerId: "strait-replay-portwatch",
    source: "국제통화기금(IMF) 항만 물동량 (IMF/Oxford)",
    url: "https://portwatch.imf.org/",
    cadence: "Weekly PortWatch refresh · backfill into D1",
    attribution: "Chokepoint transits: 국제통화기금(IMF) 항만 물동량 (IMF/Oxford)",
    notes:
      "Strait event history replay — daily vessel counts for Hormuz / Red Sea–Suez / Malacca. Read-only API /api/strait-replay. Outcomes are not EvidenceBundle observations.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote:
      "IMF PortWatch — publicly documented chokepoint transit statistics; attribution required.",
  },
  {
    layerId: "strait-replay-fred",
    source: "US Federal Reserve (St. Louis Fed)",
    url: "https://fred.stlouisfed.org/",
    cadence: "Daily series backfill (Federal Reserve economic data)",
    attribution: "US Federal Reserve (St. Louis Fed) · FRED®",
    notes:
      "Price outcome cache only (Brent DCOILBRENTEU, DTWEXBGS, VIXCLS). Never used as gate/EvidenceBundle observation. Yahoo/CME not used for backfill.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote:
      "FRED terms allow redistribution with attribution — https://fred.stlouisfed.org/docs/api/terms_of_use.html",
  },
  {
    layerId: "strait-replay-events",
    source: "Curated strait events (+ optional GDELT candidates)",
    url: "/api/strait-replay",
    cadence: "Human curation; GDELT candidates reviewed:false until approved",
    attribution: "Curated event list · GDELT Project (candidates only, with citation)",
    notes:
      "Human-reviewed strait incidents for replay. Synthetic seed rows marked isSynthetic. GDELT candidates stay hidden until reviewed.",
    status: "shipped",
    ingest: "static-build",
    commercialUse: "allowed",
    commercialNote:
      "Curated citations + GDELT public data (citation required). LiveUAMap/Yahoo histories are not ingested.",
  },
  {
    layerId: "internet-outages",
    source: "조지아텍 인터넷 차단 감시(IODA) (Georgia Tech Internet Outage Detection & Analysis)",
    url: "/api/internet-outages",
    cadence: "Client poll · server cache 120s · upstream window 7d (사건 신호) · 5min cache · 24h window (/api/layers/internet-outages 상황판)",
    attribution: "Georgia Tech IODA · CAIDA https://ioda.inetintel.cc.gatech.edu/",
    notes:
      "국가 단위 인터넷 장애 신호. 조지아텍 인터넷 차단 감시(IODA)가 BGP·ping-slash24·merit-nt·gtr 시계열에서 자동 생성한 alert(critical·warning)를 7일 창으로 받아, 정상 표본을 버리고 나라별로 묶어 보여 준다. 장애의 원인·규모를 단정하지 않고 '조지아텍 인터넷 차단 감시(IODA)가 신호를 냈다'까지만 말한다. 상류가 죽으면 마지막 성공 응답을 degraded로 표시해 1시간까지 재사용한다. 지구본 옆 상황판 「차단」은 /api/layers/internet-outages 에서 하루 창 표본을 받아 관측값이 평소값의 절반 아래로 떨어진 국가 단위 경보만 남기고, 국가 좌표와 점수를 붙여 보여 준다.",
    status: "shipped",
    ingest: "live-api",
    dataLicense: "unknown",
    commercialUse: "unknown",
    commercialNote:
      "IODA 데이터의 상업 이용 조건(CAIDA 이용약관) 확인 전. ioda.inetintel.cc.gatech.edu 약관을 확인한 뒤에 유료 티어 노출 여부를 올릴 것.",
  },
  // —— 시세(트레이더 화면·속보 자산 칩·급변 경보) — 2026-12-20 라이선스 목록에 처음 넣음 ——
  {
    layerId: "market-quotes-yahoo",
    source: "Yahoo Finance (quote · 일봉 차트)",
    url: "/api/stock-tickers",
    cadence: "Server cache 12 min · 전일 대비",
    attribution: "Yahoo Finance",
    notes:
      "선물·지수·환율·주식 현재가와 일봉 스파크라인. Databento·FRED가 비거나 더 오래된 값일 때의 기본 원천이다. 날짜가 평일 이틀을 넘게 묵은 값은 등락률을 비우고 기준일만 보낸다(quoteFreshness.ts).",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "Yahoo 이용약관은 개인·비상업 이용만 허락한다. 유료 화면에 시세를 싣기 전에 거래소 또는 라이선스를 가진 시세 벤더 계약이 필요하다.",
  },
  {
    layerId: "market-quotes-sp500",
    source: "Yahoo Finance (quote · S&P 500 503종목 · 나스닥 100 101종목)",
    url: "/api/sp500-heatmap",
    cadence: "Server cache 60 s · 화면 60초 폴링 · 전일 대비",
    attribution: "Yahoo Finance · 구성 종목 목록 Wikipedia (CC BY-SA 4.0)",
    notes:
      "시장 히트맵(섹터→세부 산업→종목 시가총액 트리맵). 기본은 S&P 500 503종목(`/api/sp500-heatmap`), `?universe=nasdaq100`은 나스닥 100 101종목(100개 회사, Alphabet A·C 2증권). 현재가·전일 대비 등락률·시가총액·시세 시각만 싣는다. S&P 500 구성 종목·GICS 분류는 Wikipedia 표 사본(src/data/sp500ConstituentsCsv.ts), 나스닥 100은 Wikipedia 「List of NASDAQ-100 companies」(2026-12-21 기준 사본, src/data/nasdaq100ConstituentsCsv.ts) — S&P 500에 있는 86종목은 그 표의 GICS 분류를 재사용하고 나머지 15종목만 ICB 업종을 쓴다.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "Yahoo 이용약관은 개인·비상업 이용만 허락한다(market-quotes-yahoo와 같은 원천). 유료 화면에 싣기 전에 시세 벤더 계약이 필요하다.",
  },
  {
    layerId: "market-quotes-databento-cme",
    source: "Databento (CME Globex ohlcv-1d · ohlcv-1s)",
    url: "/api/stock-tickers",
    cadence: "일봉 12 min cache · 1초봉 1 s cache",
    attribution: "Databento · CME Group",
    notes:
      "원유·가스·금속·곡물 연속 선물(CL·BZ·NG·GC·SI·HG·ZW·ZC). 일봉은 /api/stock-tickers, 1초봉은 /api/stock-tickers/futures-live. JSON 응답의 시각은 hd.ts_event에 있다(jsonRow.ts).",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "license-required",
    commercialNote:
      "CME 시세를 화면에 다시 보여 주려면 CME 정보 라이선스(표시·비표시 구분)와 Databento 재배포 조건을 따로 맞춰야 한다. 계약 전까지 유료 티어에 싣지 않는다.",
  },
  {
    layerId: "market-quotes-fred",
    source: "US Federal Reserve (St. Louis Fed) · FRED® 일간·월간 계열",
    url: "/api/stock-tickers",
    cadence: "Daily series (발표가 며칠 늦다) · 월간 FEDFUNDS",
    attribution: "US Federal Reserve (St. Louis Fed) · FRED®",
    notes:
      "WTI·브렌트·헨리허브(EIA), 달러·환율(연준 H.10), 국채 금리(재무부), 연방기금 실효금리. 거래소 시세가 비었거나 FRED 관측일이 더 새로울 때만 쓴다. 헨리허브는 현물이라 NG 선물과 값이 다르다.",
    status: "shipped",
    ingest: "cached-api",
    commercialUse: "allowed",
    commercialNote:
      "FRED 약관은 출처 표기를 조건으로 재배포를 허락한다. 쓰는 계열은 EIA·연준·재무부 공공 자료다. 제3자 저작권 계열(LBMA 금 가격 등)은 넣지 않는다 — https://fred.stlouisfed.org/docs/api/terms_of_use.html",
  },
  {
    layerId: "notam-airspace-alerts",
    source: "FAA Temporary Flight Restrictions (TFR) · FAA NAS Status",
    url: "/api/notam",
    cadence: "Client poll · server cache 120s · TFR polygon cache 30min",
    attribution: "FAA — tfr.faa.gov · nasstatus.faa.gov",
    notes:
      "미국 FAA 공역 경보만. **전 세계 NOTAM이 아니다.** FAA NOTAM 전체 API(external-api.faa.gov/notamapi)는 키가 필요해(키 없이 401) 붙이지 못했고, 키 없이 열려 있는 두 소스를 쓴다 — ① TFR 목록(tfr.faa.gov/tfrapi/getTfrList)과 GeoServer WFS 폴리곤(V_TFR_LOC): 임시비행제한의 유형(HAZARDS·SECURITY·VIP·SPECIAL 등)·장소·주·발효/만료 날짜(날짜 단위). ② NAS Status(nasstatus.faa.gov): 공항 폐쇄·Ground Stop만, 운영 지연 프로그램은 버린다. 폐쇄 사유 원문에서 NOTAM 번호와 UTC 유효기간을 뽑아 분 단위로 표시한다. 만료된 경보는 응답에서 빼고 개수만 counts.expiredDropped 에 남긴다. 소스가 죽으면 마지막 성공 응답을 degraded·stale 로 1시간까지 재사용하고, 한쪽만 죽으면 다른 쪽은 그대로 보여 준다.",
    status: "shipped",
    ingest: "live-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote:
      "미국 연방정부(FAA) 공개 데이터 — 미 정부 저작물, 퍼블릭 도메인(17 U.S.C. §105). 출처(FAA)를 표기하고 FAA가 보증한다는 식으로 쓰지 말 것.",
  },
  {
    layerId: "official-records-dod-contracts",
    source: "U.S. Department of War — Contracts (war.gov RSS)",
    url: "/api/dod-contracts",
    cadence: "Client poll 15 min · server cache 10 min · CDN 5 min",
    attribution: "U.S. Department of War (war.gov, 옛 defense.gov) — Contracts",
    notes:
      "미 국방부 일일 계약 공고. war.gov Contracts RSS(ContentType=400)로 일자별 공고를 받고, 최신 1~2일 본문이 열리면 소단위(Army·Navy·Air Force·DLA·MDA 등) 계약 문단에서 업체·금액·무기 체계 낱말을 뽑아 1등급 공식 원문(A4)으로 싣는다. 이 서버에서 본문 기사와 목록 HTML은 Akamai 403이라 본문이 막히면 일자 공고 제목만 남긴다. defense.gov는 war.gov로 301 넘어간다.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote:
      "미국 연방정부(국방부) 저작물 — 퍼블릭 도메인(17 U.S.C. §105). 출처(war.gov)를 표기하고 국방부가 보증한다는 식으로 쓰지 말 것.",
  },
  {
    layerId: "official-records-usaspending-awards",
    source: "USAspending.gov — U.S. DoD contract awards (U.S. Treasury open API)",
    url: "/api/dod-contracts",
    cadence: "Client poll 15 min · server cache 10 min · CDN 5 min",
    attribution: "USAspending.gov — U.S. Department of the Treasury (api.usaspending.gov)",
    notes:
      "미 국방부(기관 코드 097)가 최근 새로 맺은 5천만 달러 이상 계약 중 탄약·미사일·화력통제·레이더·항공·우주·함정·추진(PSC 10~20·28·58) 품목을 USAspending.gov 공식 API `spending_by_award`에서 키 없이 읽는다. 응답의 금액·수주사·기준 의무일·설명·PSC를 있는 그대로 싣고 원문 주소는 `usaspending.gov/award/<generated_internal_id>`다. 최근 30일 창에 결과가 없으면 90 → 180 → 365일로 넓히고 실제로 읽은 창을 `usaspending.windowDays`에 남긴다. 없는 값을 지어내지 않는다.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote:
      "미국 연방정부(재무부 USAspending.gov) 공개 데이터 — 미 정부 저작물, 퍼블릭 도메인(17 U.S.C. §105). 출처(USAspending.gov)를 표기하고 정부가 보증한다는 식으로 쓰지 말 것.",
  },
  {
    layerId: "official-records-sam-gov",
    source: "SAM.gov — U.S. DoD contract opportunities (Get Opportunities API, API key required)",
    url: "/api/dod-contracts",
    cadence: "Client poll 15 min · server cache 10 min · only when SAM_GOV_API_KEY is set",
    attribution: "SAM.gov — U.S. General Services Administration",
    notes:
      "미 국방부 입찰 공고(사전 공고·입찰·낙찰). SAM.gov Get Opportunities API는 무료 공개 API 키(`SAM_GOV_API_KEY`)가 있어야 응답한다. 키가 없으면 응답의 `samGov`가 `{ available: false, reason: \"api_key_missing\" }`으로 비활성 상태만 싣고 공고를 지어내지 않는다. 키를 넣으면 최근 14일 미 국방부 공고 중 PSC 분류나 제목이 무기·탄약·미사일·레이더·항공·함정에 닿는 항목만 싣는다.",
    status: "planned",
    ingest: "cached-api",
    dataLicense: "public-domain",
    commercialUse: "allowed",
    commercialNote:
      "미국 연방정부(GSA SAM.gov) 공개 데이터 — 미 정부 저작물, 퍼블릭 도메인(17 U.S.C. §105). 키를 넣기 전까지는 비활성(`api_key_missing`)이며, 출처(SAM.gov)를 표기하고 정부가 보증한다는 식으로 쓰지 말 것.",
  },
  {
    layerId: "official-records-unsc-iaea",
    source: "UN Meetings Coverage & Press Releases (press.un.org RSS) · IAEA News / Top News RSS",
    url: "/api/unsc-iaea",
    cadence: "Client poll 15 min · server cache 10 min · CDN 5 min",
    attribution: "United Nations — press.un.org · International Atomic Energy Agency (IAEA) — iaea.org",
    notes:
      "UN 안보리 공식 보도자료·안보리 발언(press.un.org RSS)과 IAEA 핵시설·사찰·확산 관련 발표(iaea.org News·Top News RSS)를 1등급 공식 원문(A4)으로 싣는다. 보도자료 리드(설명)만 쓰고, 없는 본문을 지어내지 않는다. IAEA 개별 기사 HTML은 Cloudflare 403이라 피드가 준 글만 싣는다. 유엔 저작권 안내: 뉴스 자료는 출처를 밝히면 사용할 수 있다. IAEA 약관: 출처를 밝히고 IAEA의 보증을 암시하지 않으면 상업·비상업 제품에 쓸 수 있다.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "allowed",
    commercialNote:
      "UN 뉴스 자료는 출처 표기 조건으로 사용 가능(UN Copyright 안내), IAEA 사이트 콘텐츠는 출처를 밝히고 보증을 암시하지 않는 조건으로 상업 제품 이용 가능(IAEA 약관). 출처(UN·IAEA)와 원문 링크를 달고, 두 기관이 이 서비스를 보증한다는 인상을 주지 말 것.",
  },
  {
    layerId: "easa-czib",
    source: "EASA Conflict Zone Information Bulletins (CZIB) — 공식 CSV 목록",
    url: "/api/easa-czib",
    cadence: "Client read 30 min · server cache 1 h · CDN 1 h",
    attribution: "European Union Aviation Safety Agency (EASA) — easa.europa.eu/en/domains/air-operations/czibs",
    notes:
      "EASA가 고위험 공역마다 내는 분쟁지역 공지 중 지금 유효한 것을 나라 코드와 함께 사건 파일 근거 줄로 붙인다(좌표 없는 사건만). EASA가 직접 주는 CSV 한 장을 읽고 페이지를 긁지 않는다. 공지는 «고위험 경고»이지 «공역 폐쇄»가 아니다. 폐쇄는 그 나라의 NOTAM이 선언하며 NOTAM 원문은 모으지 않는다. EASA 저작권 안내(2027-01-02 확인): «출처를 밝히면 복제가 허용된다». 개별 자료에 사전 허락 표시가 있으면 그 표시가 우선한다.",
    status: "shipped",
    ingest: "cached-api",
    dataLicense: "upstream",
    commercialUse: "allowed",
    commercialNote:
      "EASA 저작권 안내는 출처 표기 조건으로 복제를 허용한다(상업 이용을 따로 막는 문구는 못 봤다). 기관명(EASA)과 공지 원문 링크를 달고, EASA가 이 서비스를 보증한다는 인상을 주지 말 것. 공지별로 사전 허락이 필요하다는 표시가 붙은 자료는 쓰지 않는다. 법률 자문이 아니라 사이트 안내문을 읽은 것이다.",
  },
];

/** OFAC·UN 제재 명단 빌드 요약 — UI·양피지·레이어 패널 공통 */
export const SANCTIONS_ENTITY_SUMMARY = {
  total: 19_709,
  ofac: 18_707,
  un: 1_002,
  withCoords: 268,
} as const;

export type SourceCatalogStats = {
  total: number;
  shipped: number;
  planned: number;
  blocked: number;
};

export function getSourceCatalogStats(): SourceCatalogStats {
  let shipped = 0;
  let planned = 0;
  let blocked = 0;
  for (const note of NEWS_LAYER_SOURCE_CATALOG) {
    if (note.status === "shipped") shipped += 1;
    else if (note.status === "planned") planned += 1;
    else if (note.status === "blocked") blocked += 1;
  }
  return { total: NEWS_LAYER_SOURCE_CATALOG.length, shipped, planned, blocked };
}

export function blockedSourceNotes(): NewsLayerSourceNote[] {
  return NEWS_LAYER_SOURCE_CATALOG.filter((note) => note.status === "blocked");
}

export function getSourceNote(layerId: string): NewsLayerSourceNote | undefined {
  return NEWS_LAYER_SOURCE_CATALOG.find((note) => note.layerId === layerId);
}

/** attribution · cadence caption for UI source lines */
export function catalogCaption(layerId: string): string {
  const note = getSourceNote(layerId);
  if (!note) return "";
  return `${note.attribution} · ${note.cadence}`;
}
