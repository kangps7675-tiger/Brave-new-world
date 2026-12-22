/**
 * 지정학 개관 레이어 — 참고 인포그래픽(진영 블록·핵심 군사거점·명명된 전략태세·
 * 전략지원 연결선·상황 콜아웃)을 이 앱의 기존 진영 색칠(alliedBlocCountryPolygons)
 * 위에 얹는 "전략 태세 개관" 오버레이.
 *
 * 진영 블록 음영(NATO/AUKUS/CRINK/CSTO 등)과 군사기지 레이어는 이미
 * src/lib/alliedBlocCountryPolygons.ts · src/lib/militaryBaseForces.ts 등으로
 * 구현·기본 ON 상태다. 이 파일은 그 위에 없던 3가지만 새로 더한다:
 *   1) 핵심 거점 스타 마커(동맹측/CRINK측 — 호버 시 설명)
 *   2) 명명된 전략태세 라벨(Atlantic Bastion 등 — 호버 시 설명)
 *   3) 동맹 거점 간 "전략지원" 연결선(대권호) + 상시 표시 상황 콜아웃 3건
 *
 * 좌표는 공개 자료 기준 근사치(기지 소재 도시/항만 좌표)이며, 인포그래픽처럼
 * 도식적 배치가 아니라 실측 근사 좌표를 그대로 쓴다. 예측·비공개 정보 없음.
 */

import type { SituationCallout } from "@/data/situationCalloutTypes";
import { CHINA_OSINT_GROUP_LABEL, CHINA_OSINT_PLACES } from "@/data/chinaOsintPlaces";
import {
  isRussiaStrategicGroup,
  RUSSIA_OSINT_PLACES,
  russiaOsintHaversineKm,
} from "@/data/russiaOsintPlaces";
import { BALTIC_INFRA_KIND_LABEL, BALTIC_INFRA_SEGMENTS } from "@/data/russiaBalticInfra";

export type StrategicPostureVariant =
  | "facility-allied"
  | "facility-crink"
  /** 발트해 해저 인프라 손상 지점 — 러시아 거점과 같은 레이어지만 거점이 아니라 사건 지점 */
  | "infra-crink"
  | "formation";

export type StrategicPostureSeed = {
  id: string;
  variant: StrategicPostureVariant;
  lat: number;
  lng: number;
  nameKo: string;
  nameEn: string;
  descKo: string;
  descEn: string;
  /** 거점 유형·분류 (호버 카드의 카테고리 줄, 선택) */
  kindKo?: string;
  kindEn?: string;
  /** 좌표·설명을 확인한 공개 문서 (호버 카드 출처 줄 + 클릭 시 열기, 선택) */
  sourceUrl?: string;
};

/** 두 좌표가 사실상 같은 자리인지 보는 확인 거리(km) — 같은 자리에 스타 두 개가 겹치지 않게 */
const DUPLICATE_SITE_KM = 2.5;

/** 동맹측 핵심 군사거점 — 참고 이미지의 "AUKUS/동맹측 시설" 스타 마커에 대응 */
export const ALLIED_STRATEGIC_FACILITIES: StrategicPostureSeed[] = [
  {
    id: "fac-pearl-harbor",
    variant: "facility-allied",
    lat: 21.35,
    lng: -157.95,
    nameKo: "진주만·히캄 합동기지 (하와이)",
    nameEn: "Pearl Harbor–Hickam JB (Hawaii)",
    descKo: "미 인도태평양사령부(INDOPACOM) 본부. 태평양 전역 미군 전력의 총괄 지휘·군수 허브입니다.",
    descEn: "HQ of US INDOPACOM — the command and logistics hub for US forces across the Pacific.",
  },
  {
    id: "fac-yokosuka",
    variant: "facility-allied",
    lat: 35.29,
    lng: 139.67,
    nameKo: "요코스카 해군기지 (일본)",
    nameEn: "Yokosuka Naval Base (Japan)",
    descKo: "미 7함대 모항. 해외에 상시 배치된 유일한 미 항공모함 전단의 정박지입니다.",
    descEn: "Homeport of the US 7th Fleet — the only forward-deployed US carrier strike group base overseas.",
  },
  {
    id: "fac-sasebo",
    variant: "facility-allied",
    lat: 33.16,
    lng: 129.72,
    nameKo: "사세보 해군기지 (일본)",
    nameEn: "Sasebo Naval Base (Japan)",
    descKo: "미 강습상륙전단(7함대) 모항. 대만해협·동중국해에 근접한 상륙전력 거점입니다.",
    descEn: "Homeport of US amphibious ready forces — positioned close to the Taiwan Strait and East China Sea.",
  },
  {
    id: "fac-guam",
    variant: "facility-allied",
    lat: 13.55,
    lng: 144.93,
    nameKo: "앤더슨 공군기지·아프라항 (괌)",
    nameEn: "Andersen AFB / Apra Harbor (Guam)",
    descKo: "\"제2의 방어선\" 핵심 거점. 폭격기 순환배치와 잠수함 전대가 상주하는 서태평양 전략 요충지입니다.",
    descEn: "Key node on the \"second island chain\" — hosts bomber rotations and a forward-based submarine squadron.",
  },
  {
    id: "fac-diego-garcia",
    variant: "facility-allied",
    lat: -7.31,
    lng: 72.41,
    nameKo: "디에고가르시아 해군지원시설 (인도양)",
    nameEn: "Naval Support Facility Diego Garcia (Indian Ocean)",
    descKo: "미·영 공동 운용. 인도양 한복판에서 중동·인도태평양 양쪽에 전력을 투사하는 원거리 폭격·군수 거점입니다.",
    descEn: "Jointly run by the US and UK — a long-range bomber and logistics hub projecting into both the Middle East and Indo-Pacific.",
  },
  {
    id: "fac-subic-bay",
    variant: "facility-allied",
    lat: 14.79,
    lng: 120.28,
    nameKo: "수빅만·EDCA 순환배치 거점 (필리핀)",
    nameEn: "Subic Bay / EDCA rotational sites (Philippines)",
    descKo: "미-필리핀 확대방위협력협정(EDCA)에 따른 순환배치 거점 — 상시 기지는 아니며 남중국해 대응 전진 거점입니다.",
    descEn: "Rotational access under the US–Philippines EDCA — not a permanent base, but a forward point for South China Sea contingencies.",
  },
  {
    id: "fac-darwin",
    variant: "facility-allied",
    lat: -12.46,
    lng: 130.84,
    nameKo: "다윈·HMAS 스털링 (호주)",
    nameEn: "Darwin / HMAS Stirling (Australia)",
    descKo: "AUKUS 잠수함전력순환주둔(SRF-West) 및 미 해병대 순환배치 거점 — 인도양·남중국해 양쪽을 감제합니다.",
    descEn: "Site of AUKUS Submarine Rotational Force–West and rotational US Marine deployments, overlooking both the Indian Ocean and South China Sea.",
  },
  {
    id: "fac-ramstein",
    variant: "facility-allied",
    lat: 49.44,
    lng: 7.6,
    nameKo: "람슈타인 공군기지 (독일)",
    nameEn: "Ramstein Air Base (Germany)",
    descKo: "미 유럽 공군과 나토 공군사령부가 있는 유럽 최대 규모의 미 공군 거점이다.",
    descEn: "Hosts US Air Forces in Europe and NATO Allied Air Command.",
    kindKo: "공군·지휘 거점",
    kindEn: "Air / command hub",
    sourceUrl: "https://en.wikipedia.org/wiki/Ramstein_Air_Base",
  },
  {
    id: "fac-rota",
    variant: "facility-allied",
    lat: 36.62,
    lng: -6.33,
    nameKo: "로타 해군기지 (스페인)",
    nameEn: "Naval Station Rota (Spain)",
    descKo: "미 해군 이지스 구축함의 전방 배치 모항이다.",
    descEn: "Forward-deployed homeport for US Navy Aegis destroyers.",
    kindKo: "해군 거점",
    kindEn: "Naval base",
    sourceUrl: "https://en.wikipedia.org/wiki/Naval_Station_Rota",
  },
  {
    id: "fac-redzikowo",
    variant: "facility-allied",
    lat: 54.47,
    lng: 17.12,
    nameKo: "레지코보 이지스 어쇼어 (폴란드)",
    nameEn: "Redzikowo Aegis Ashore (Poland)",
    descKo: "나토 탄도미사일 방어체계의 육상 요격기지다.",
    descEn: "Land-based interceptor site of NATO's ballistic missile defence.",
    kindKo: "미사일 방어 거점",
    kindEn: "Missile-defence site",
    sourceUrl: "https://en.wikipedia.org/wiki/Redzikowo",
  },
  {
    id: "fac-al-udeid",
    variant: "facility-allied",
    lat: 25.12,
    lng: 51.31,
    nameKo: "알우데이드 공군기지 (카타르)",
    nameEn: "Al Udeid Air Base (Qatar)",
    descKo: "미 중부사령부 전방 사령부와 공군 전력이 있는 중동 최대 규모의 미군 기지다.",
    descEn: "Forward headquarters of US Central Command's air component, the largest US base in the Middle East.",
    kindKo: "공군·지휘 거점",
    kindEn: "Air / command hub",
    sourceUrl: "https://en.wikipedia.org/wiki/Al_Udeid_Air_Base",
  },
  {
    id: "fac-bahrain",
    variant: "facility-allied",
    lat: 26.21,
    lng: 50.61,
    nameKo: "바레인 해군지원단 (바레인)",
    nameEn: "NSA Bahrain",
    descKo: "미 5함대와 중부해군사령부 소재지로, 호르무즈 해협 방면 해상 작전을 맡는다.",
    descEn: "Home of US Fifth Fleet and Naval Forces Central Command, covering the Strait of Hormuz approaches.",
    kindKo: "해군 지휘 거점",
    kindEn: "Naval command",
    sourceUrl: "https://en.wikipedia.org/wiki/NSA_Bahrain",
  },
  {
    id: "fac-kadena",
    variant: "facility-allied",
    lat: 26.35,
    lng: 127.77,
    nameKo: "가데나 공군기지 (일본 오키나와)",
    nameEn: "Kadena Air Base (Okinawa, Japan)",
    descKo: "서태평양 최대 규모의 미 공군 기지로, 대만해협에서 가장 가까운 상시 주둔 전투기 거점 중 하나다.",
    descEn: "The largest US air base in the Western Pacific, among the closest permanent fighter bases to the Taiwan Strait.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Kadena_Air_Base",
  },
  {
    id: "fac-humphreys",
    variant: "facility-allied",
    lat: 36.96,
    lng: 127.03,
    nameKo: "캠프 험프리스 (한국 평택)",
    nameEn: "Camp Humphreys (Pyeongtaek, Korea)",
    descKo: "주한미군사령부와 연합사령부가 있는 해외 최대 규모의 미군 기지다.",
    descEn: "Home of US Forces Korea and the Combined Forces Command, the largest US overseas base.",
    kindKo: "지휘 거점",
    kindEn: "Command hub",
    sourceUrl: "https://en.wikipedia.org/wiki/Camp_Humphreys",
  },
  {
    id: "fac-pine-gap",
    variant: "facility-allied",
    lat: -23.8,
    lng: 133.74,
    nameKo: "파인갭 공동방위시설 (호주)",
    nameEn: "Pine Gap (Australia)",
    descKo: "미·호주 공동 운영 위성 지상 관제·신호정보 시설이다.",
    descEn: "Joint US–Australian satellite ground-station and signals-intelligence facility.",
    kindKo: "정보 거점",
    kindEn: "Intelligence facility",
    sourceUrl: "https://en.wikipedia.org/wiki/Pine_Gap",
  },
  {
    id: "fac-jinhae",
    variant: "facility-allied",
    lat: 35.14,
    lng: 128.66,
    nameKo: "진해 해군기지 (한국)",
    nameEn: "Jinhae Naval Base (Korea)",
    descKo: "한국 해군 작전사령부와 해군사관학교가 있는 해군의 중심 기지다.",
    descEn: "Main base of the Republic of Korea Navy, with its operations command.",
    kindKo: "해군 거점",
    kindEn: "Naval base",
    sourceUrl: "https://en.wikipedia.org/wiki/Jinhae_Naval_Base_(Republic_of_Korea)",
  },
  {
    id: "fac-jeju-naval",
    variant: "facility-allied",
    lat: 33.24,
    lng: 126.5,
    nameKo: "제주 해군기지 (한국)",
    nameEn: "Jeju Naval Base (Korea)",
    descKo: "제주 강정에 있는 한국 해군 기동전단 기지로, 동중국해·남방 해상로를 맡는다.",
    descEn: "ROK Navy fleet base at Gangjeong, Jeju, covering the East China Sea and southern sea lanes.",
    kindKo: "해군 거점",
    kindEn: "Naval base",
    sourceUrl: "https://en.wikipedia.org/wiki/Jeju_Naval_Base",
  },
  {
    id: "fac-cheongju",
    variant: "facility-allied",
    lat: 36.72,
    lng: 127.5,
    nameKo: "청주 공군기지 (한국)",
    nameEn: "Cheongju Air Base (Korea)",
    descKo: "한국 공군 F-35A 전력이 배치된 기지다.",
    descEn: "Base of the ROK Air Force's F-35A fighters.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Cheongju_Air_Base",
  },
  {
    id: "fac-kure",
    variant: "facility-allied",
    lat: 34.24,
    lng: 132.56,
    nameKo: "구레 해상자위대 기지 (일본)",
    nameEn: "JMSDF Kure (Japan)",
    descKo: "해상자위대 호위함과 잠수함의 주요 기지다.",
    descEn: "Major JMSDF base for destroyers and submarines.",
    kindKo: "해군 거점",
    kindEn: "Naval base",
    sourceUrl: "https://en.wikipedia.org/wiki/Kure,_Hiroshima",
  },
  {
    id: "fac-maizuru",
    variant: "facility-allied",
    lat: 35.48,
    lng: 135.38,
    nameKo: "마이즈루 해상자위대 기지 (일본)",
    nameEn: "JMSDF Maizuru (Japan)",
    descKo: "동해(일본해) 쪽 해상자위대 호위함 기지다.",
    descEn: "JMSDF destroyer base on the Sea of Japan coast.",
    kindKo: "해군 거점",
    kindEn: "Naval base",
    sourceUrl: "https://en.wikipedia.org/wiki/Maizuru,_Kyoto",
  },
  {
    id: "fac-chitose",
    variant: "facility-allied",
    lat: 42.79,
    lng: 141.67,
    nameKo: "지토세 항공자위대 기지 (일본)",
    nameEn: "JASDF Chitose (Japan)",
    descKo: "홋카이도의 항공자위대 전투기 기지로, 러시아 방면 방공을 맡는다.",
    descEn: "JASDF fighter base in Hokkaido covering air defence toward Russia.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Chitose_Air_Base",
  },
  {
    id: "fac-naha",
    variant: "facility-allied",
    lat: 26.2,
    lng: 127.65,
    nameKo: "나하 항공자위대 기지 (일본)",
    nameEn: "JASDF Naha (Japan)",
    descKo: "오키나와 남서 방면 방공 전투기 기지로, 센카쿠·대만 방면 긴급 발진을 맡는다.",
    descEn: "JASDF fighter base in Okinawa for southwestern air defence scrambles.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Naha_Air_Base",
  },
  {
    id: "fac-hmas-stirling",
    variant: "facility-allied",
    lat: -32.24,
    lng: 115.68,
    nameKo: "HMAS 스털링 (호주)",
    nameEn: "HMAS Stirling (Australia)",
    descKo: "호주 해군 서부 함대 기지로, AUKUS 잠수함 순환 주둔의 서부 거점이다.",
    descEn: "Royal Australian Navy's western fleet base, the AUKUS submarine rotation hub.",
    kindKo: "해군 거점",
    kindEn: "Naval base",
    sourceUrl: "https://en.wikipedia.org/wiki/HMAS_Stirling",
  },
  {
    id: "fac-tindal",
    variant: "facility-allied",
    lat: -14.52,
    lng: 132.38,
    nameKo: "RAAF 틴달 (호주)",
    nameEn: "RAAF Base Tindal (Australia)",
    descKo: "호주 북부 공군 기지로, 미 B-52 순환 배치를 위한 시설이 들어선다.",
    descEn: "Northern Australian air base hosting facilities for US bomber rotations.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/RAAF_Base_Tindal",
  },
  {
    id: "fac-lakenheath",
    variant: "facility-allied",
    lat: 52.41,
    lng: 0.56,
    nameKo: "RAF 레이큰히스 (영국)",
    nameEn: "RAF Lakenheath (UK)",
    descKo: "영국에 있는 미 공군 F-35A 기지다.",
    descEn: "US Air Force F-35A base in the UK.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/RAF_Lakenheath",
  },
  {
    id: "fac-orland",
    variant: "facility-allied",
    lat: 63.7,
    lng: 9.6,
    nameKo: "외를란 공군기지 (노르웨이)",
    nameEn: "Ørland Air Base (Norway)",
    descKo: "노르웨이 공군 F-35A의 주 기지로, 북대서양·바렌츠해 방면 방공을 맡는다.",
    descEn: "Main base of Norway's F-35A fleet covering the North Atlantic and Barents approaches.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/%C3%98rland_Main_Air_Station",
  },
  {
    id: "fac-toulon",
    variant: "facility-allied",
    lat: 43.12,
    lng: 5.93,
    nameKo: "툴롱 해군기지 (프랑스)",
    nameEn: "Toulon Naval Base (France)",
    descKo: "프랑스 항모 샤를 드골호의 모항이다.",
    descEn: "Homeport of the French carrier Charles de Gaulle.",
    kindKo: "해군 거점",
    kindEn: "Naval base",
    sourceUrl: "https://en.wikipedia.org/wiki/Toulon_Naval_Base",
  },
  {
    id: "fac-osan",
    variant: "facility-allied",
    lat: 37.09,
    lng: 127.03,
    nameKo: "오산 공군기지 (한국)",
    nameEn: "Osan Air Base (Korea)",
    descKo: "주한미군 공군의 중심 기지로, 한반도 방공·정찰 자산이 있다.",
    descEn: "Main US Air Force base in Korea, hosting air defense and reconnaissance assets.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Osan_Air_Base",
  },
  {
    id: "fac-kunsan",
    variant: "facility-allied",
    lat: 35.9,
    lng: 126.62,
    nameKo: "군산 공군기지 (한국)",
    nameEn: "Kunsan Air Base (Korea)",
    descKo: "서해 쪽에 있는 미 공군 전투비행단 기지다.",
    descEn: "US Air Force fighter wing base on the Yellow Sea coast.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Kunsan_Air_Base",
  },
  {
    id: "fac-misawa",
    variant: "facility-allied",
    lat: 40.7,
    lng: 141.37,
    nameKo: "미사와 공군기지 (일본)",
    nameEn: "Misawa Air Base (Japan)",
    descKo: "일본 북부의 미 공군·항공자위대 공용 기지로, 북쪽 방면 정찰·전투기 전력이 있다.",
    descEn: "Joint US Air Force and JASDF base in northern Japan with fighter and reconnaissance forces.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Misawa_Air_Base",
  },
  {
    id: "fac-yokota",
    variant: "facility-allied",
    lat: 35.75,
    lng: 139.35,
    nameKo: "요코타 공군기지 (일본)",
    nameEn: "Yokota Air Base (Japan)",
    descKo: "주일미군 사령부와 5공군 사령부가 있는 도쿄 서쪽의 수송 거점이다.",
    descEn: "Tokyo-area airlift hub hosting US Forces Japan and Fifth Air Force headquarters.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Yokota_Air_Base",
  },
  {
    id: "fac-iwakuni",
    variant: "facility-allied",
    lat: 34.14,
    lng: 132.24,
    nameKo: "이와쿠니 해병 항공기지 (일본)",
    nameEn: "MCAS Iwakuni (Japan)",
    descKo: "미 해병 전투기와 항모 탑재기 일부가 주둔하는 서일본 기지다.",
    descEn: "Western Japan base for US Marine fighters and part of the carrier air wing.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Marine_Corps_Air_Station_Iwakuni",
  },
  {
    id: "fac-north-west-cape",
    variant: "facility-allied",
    lat: -21.82,
    lng: 114.17,
    nameKo: "노스웨스트곶 통신기지 (호주)",
    nameEn: "Harold E. Holt / North West Cape (Australia)",
    descKo: "미·호주 공동 운영 초장파 통신소로, 인도양 잠수함과 교신한다.",
    descEn: "Joint US–Australian very-low-frequency station used to communicate with submarines in the Indian Ocean.",
    kindKo: "통신 거점",
    kindEn: "Communications station",
    sourceUrl: "https://en.wikipedia.org/wiki/Naval_Communication_Station_Harold_E._Holt",
  },
  {
    id: "fac-spangdahlem",
    variant: "facility-allied",
    lat: 49.97,
    lng: 6.69,
    nameKo: "슈팡달렘 공군기지 (독일)",
    nameEn: "Spangdahlem Air Base (Germany)",
    descKo: "독일 서부의 미 공군 기지로, 유럽 공중 전력과 지원 부대가 있다.",
    descEn: "US Air Force base in western Germany supporting air forces in Europe.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Spangdahlem_Air_Base",
  },
  {
    id: "fac-sigonella",
    variant: "facility-allied",
    lat: 37.4,
    lng: 14.92,
    nameKo: "시고넬라 해군 항공기지 (이탈리아)",
    nameEn: "NAS Sigonella (Italy)",
    descKo: "시칠리아의 미 해군 항공기지로, 지중해 해상 감시와 무인기 운용 거점이다.",
    descEn: "US naval air station in Sicily used for Mediterranean maritime surveillance and drone operations.",
    kindKo: "해군 거점",
    kindEn: "Naval air station",
    sourceUrl: "https://en.wikipedia.org/wiki/Naval_Air_Station_Sigonella",
  },
  {
    id: "fac-souda-bay",
    variant: "facility-allied",
    lat: 35.53,
    lng: 24.15,
    nameKo: "수다만 해군기지 (그리스)",
    nameEn: "Souda Bay (Greece)",
    descKo: "크레타섬의 나토 해군·공군 지원 기지로, 동지중해 미 해군이 쓴다.",
    descEn: "NATO naval and air support base on Crete, used by the US Navy in the eastern Mediterranean.",
    kindKo: "해군 거점",
    kindEn: "Naval base",
    sourceUrl: "https://en.wikipedia.org/wiki/Souda_Bay",
  },
  {
    id: "fac-naples",
    variant: "facility-allied",
    lat: 40.89,
    lng: 14.29,
    nameKo: "나폴리 해군지원단 (이탈리아)",
    nameEn: "NSA Naples (Italy)",
    descKo: "미 해군 유럽·아프리카 사령부와 6함대 사령부가 있다.",
    descEn: "Hosts US Naval Forces Europe-Africa and Sixth Fleet headquarters.",
    kindKo: "해군 거점",
    kindEn: "Naval base",
    sourceUrl: "https://en.wikipedia.org/wiki/Naval_Support_Activity_Naples",
  },
  {
    id: "fac-pituffik",
    variant: "facility-allied",
    lat: 76.53,
    lng: -68.7,
    nameKo: "피투픽 우주기지 (그린란드)",
    nameEn: "Pituffik Space Base (Greenland)",
    descKo: "북극 방면 미사일 경보 레이더가 있는 미 우주군 기지다.",
    descEn: "US Space Force base with an Arctic ballistic-missile early-warning radar.",
    kindKo: "경보 거점",
    kindEn: "Early-warning base",
    sourceUrl: "https://en.wikipedia.org/wiki/Pituffik_Space_Base",
  },
  {
    id: "fac-keflavik",
    variant: "facility-allied",
    lat: 63.98,
    lng: -22.61,
    nameKo: "케플라비크 공군기지 (아이슬란드)",
    nameEn: "Keflavik Air Base (Iceland)",
    descKo: "북대서양 잠수함 감시 초계기가 쓰는 나토 거점이다.",
    descEn: "NATO base used by maritime patrol aircraft hunting submarines in the North Atlantic.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Keflav%C3%ADk_Air_Base",
  },
  {
    id: "fac-deveselu",
    variant: "facility-allied",
    lat: 44.08,
    lng: 24.41,
    nameKo: "데베셀루 미사일방어기지 (루마니아)",
    nameEn: "Deveselu Aegis Ashore (Romania)",
    descKo: "나토 탄도미사일방어체계의 지상 이지스 기지다.",
    descEn: "Ground-based Aegis site in NATO's ballistic-missile defense system.",
    kindKo: "미사일방어 거점",
    kindEn: "Missile defense site",
    sourceUrl: "https://en.wikipedia.org/wiki/Aegis_Ashore",
  },
  {
    id: "fac-mk-air-base",
    variant: "facility-allied",
    lat: 44.36,
    lng: 28.49,
    nameKo: "미하일 코갈니체아누 기지 (루마니아)",
    nameEn: "Mihail Kogalniceanu Air Base (Romania)",
    descKo: "흑해 연안 나토 전진 거점으로 미군 순환 병력이 주둔한다.",
    descEn: "NATO forward base on the Black Sea coast with rotational US forces.",
    kindKo: "공군 거점",
    kindEn: "Air base",
    sourceUrl: "https://en.wikipedia.org/wiki/Mihail_Kog%C4%83lniceanu_International_Airport",
  },
  {
    id: "fac-powidz",
    variant: "facility-allied",
    lat: 52.38,
    lng: 17.85,
    nameKo: "포비치 미 육군 사전배치 보급기지 (폴란드)",
    nameEn: "Powidz APS-2 (Poland)",
    descKo: "미 육군의 장비 사전배치 보급 거점으로, 동유럽 증원 때 쓴다.",
    descEn: "US Army prepositioned equipment site used for reinforcement of eastern Europe.",
    kindKo: "보급 거점",
    kindEn: "Prepositioned stocks",
    sourceUrl: "https://en.wikipedia.org/wiki/Powidz_Air_Base",
  },
];

/** CRINK측 핵심 군사거점 — 참고 이미지의 "CRINK측 시설" 스타 마커에 대응 */
export const CRINK_STRATEGIC_FACILITIES: StrategicPostureSeed[] = [
  {
    id: "fac-zhanjiang",
    variant: "facility-crink",
    lat: 21.2,
    lng: 110.4,
    nameKo: "잔장 (중국 남해함대사령부)",
    nameEn: "Zhanjiang (PLAN South Sea Fleet HQ)",
    descKo: "중국 인민해방군 해군 남해함대 사령부 — 남중국해 작전의 주 지휘 거점입니다.",
    descEn: "HQ of the PLA Navy's South Sea Fleet — the primary command node for South China Sea operations.",
  },
  {
    id: "fac-yulin",
    variant: "facility-crink",
    lat: 18.22,
    lng: 109.55,
    nameKo: "위린 해군기지 (하이난)",
    nameEn: "Yulin Naval Base (Hainan)",
    descKo: "탄도미사일 잠수함(SSBN) 기지로 알려진 지하 시설 보유 거점 — 남중국해 진출로에 위치합니다.",
    descEn: "Reported to house underground SSBN pens — sits astride China's access route into the South China Sea.",
  },
  {
    id: "fac-severomorsk",
    variant: "facility-crink",
    lat: 69.07,
    lng: 33.42,
    nameKo: "세베로모르스크 (러시아 북방함대사령부)",
    nameEn: "Severomorsk (Russian Northern Fleet HQ)",
    descKo: "러시아 북방함대 사령부·콜라반도 SSBN 기지군 — '러시아 요새(Bastion)' 방어권의 핵심입니다.",
    descEn: "HQ of Russia's Northern Fleet and the Kola Peninsula SSBN base cluster — the core of the Russian \"Bastion\" defense concept.",
  },
  {
    id: "fac-vladivostok",
    variant: "facility-crink",
    lat: 43.12,
    lng: 131.9,
    nameKo: "블라디보스토크 (러시아 태평양함대사령부)",
    nameEn: "Vladivostok (Russian Pacific Fleet HQ)",
    descKo: "러시아 태평양함대 사령부 — 동해·오호츠크해 방면 해군력의 중심입니다.",
    descEn: "HQ of Russia's Pacific Fleet, the center of Russian naval power facing the Sea of Japan and Okhotsk.",
  },
  {
    id: "fac-bandar-abbas",
    variant: "facility-crink",
    lat: 27.19,
    lng: 56.28,
    nameKo: "반다르아바스 (이란 해군기지)",
    nameEn: "Bandar Abbas (Iranian naval base)",
    descKo: "호르무즈 해협을 감제하는 이란 해군·혁명수비대 해군 거점입니다.",
    descEn: "Iranian navy and IRGC-Navy base overlooking the Strait of Hormuz.",
  },
  {
    id: "fac-nampo",
    variant: "facility-crink",
    lat: 38.74,
    lng: 125.41,
    nameKo: "남포 (북한 해군기지)",
    nameEn: "Nampo (North Korean naval base)",
    descKo: "평양의 외항이자 서해 함대 거점 — 북한 해군력의 서해안 축입니다.",
    descEn: "Pyongyang's outer port and a West Sea Fleet base — the western anchor of North Korean naval power.",
  },
];

/** 명명된 전략태세 — 참고 이미지의 "Atlantic Bastion / Russian Bastion / JEF" 등 라벨 오버레이 */
export const STRATEGIC_FORMATION_LABELS: StrategicPostureSeed[] = [
  {
    id: "fmn-atlantic-bastion",
    variant: "formation",
    lat: 63,
    lng: -12,
    nameKo: "대서양 보루 (GIUK 갭)",
    nameEn: "Atlantic Bastion (GIUK Gap)",
    descKo: "그린란드-아이슬란드-영국을 잇는 대서양 대잠 감시선 — 나토가 러시아 잠수함의 대서양 진출을 감시·저지하는 전통적 관문입니다.",
    descEn: "The Greenland–Iceland–UK anti-submarine barrier — NATO's traditional gateway for monitoring Russian submarine transits into the Atlantic.",
  },
  {
    id: "fmn-russian-bastion",
    variant: "formation",
    lat: 74,
    lng: 38,
    nameKo: "러시아 요새 방어권 (콜라·바렌츠해)",
    nameEn: "Russian Bastion Defense (Kola/Barents Sea)",
    descKo: "러시아가 전략 잠수함(SSBN)을 보호하기 위해 콜라반도·바렌츠해에 구축한 다층 방공·대잠 방어권입니다.",
    descEn: "A layered air-defense and anti-submarine zone Russia maintains around the Kola Peninsula/Barents Sea to protect its SSBN fleet.",
  },
  {
    id: "fmn-eastern-flank",
    variant: "formation",
    lat: 56.5,
    lng: 25,
    nameKo: "나토 동부전선 전진배치 (발트 3국)",
    nameEn: "NATO Eastern Flank forward presence (Baltic states)",
    descKo: "2014년 이후 강화된 나토의 다국적 전투단 전진배치 — 러시아 접경 발트 3국·폴란드에 순환 배치됩니다.",
    descEn: "NATO's enhanced Forward Presence battlegroups, rotating through the Baltic states and Poland since 2014.",
  },
  {
    id: "fmn-jef",
    variant: "formation",
    lat: 58,
    lng: 8,
    nameKo: "합동원정군 (JEF)",
    nameEn: "Joint Expeditionary Force (JEF)",
    descKo: "영국 주도로 북유럽·발트해 10개국이 참여하는 신속대응 다국적군 — 나토와 별개로 운용되는 소다자 안보 협의체입니다.",
    descEn: "A UK-led rapid-response coalition of 10 Northern European and Baltic states — a minilateral security format run alongside, not inside, NATO.",
  },
  {
    id: "fmn-sovereign-bases",
    variant: "formation",
    lat: 34.65,
    lng: 33.15,
    nameKo: "주권기지구역 (키프로스)",
    nameEn: "Sovereign Base Areas (Cyprus)",
    descKo: "아크로티리·데켈리아 — 영국이 1960년 키프로스 독립 후에도 유지한 주권 영토로, 중동 방면 감청·전력투사 거점입니다.",
    descEn: "Akrotiri and Dhekelia — sovereign UK territory retained after Cyprus's 1960 independence, used for intelligence-gathering and power projection into the Middle East.",
  },
  {
    id: "fmn-fpda",
    variant: "formation",
    lat: 1.8,
    lng: 103.5,
    nameKo: "5개국 방위협정 (FPDA)",
    nameEn: "Five Power Defence Arrangements (FPDA)",
    descKo: "영국·호주·뉴질랜드·말레이시아·싱가포르 간 1971년 체결된 방위협의체 — 조약 수준 동맹은 아니지만 정례 합동훈련을 유지합니다.",
    descEn: "A 1971 defense consultative arrangement among the UK, Australia, New Zealand, Malaysia and Singapore — short of a treaty alliance, but sustains regular joint exercises.",
  },
  {
    id: "fmn-submarine-patrol",
    variant: "formation",
    lat: 47.75,
    lng: -122.73,
    nameKo: "전략핵잠수함 초계 거점 (뱅고어)",
    nameEn: "SSBN deterrence patrol base (Bangor)",
    descKo: "미 해군 뱅고어 기지 — 태평양 방면 오하이오급 전략핵잠수함(SSBN) 초계의 모항입니다. 대서양 쪽은 킹스베이·파슬레인이 맡습니다.",
    descEn: "US Navy Naval Base Kitsap–Bangor — homeport for Pacific Ohio-class SSBN deterrence patrols. The Atlantic side is covered by Kings Bay and Faslane.",
  },
];

/**
 * 대중국 OSINT 거점(로켓군 사일로·발사장·5대 전구·해군·조선소·대만해협·남중국해 암초·해외기지)을
 * 「CRINK측 시설」 스타 마커로 합친다. 기존에 같은 자리로 있던 잔장·위린은 뺀다.
 * 반도체·희토류·비축유 같은 산업 인프라는 이 군사 거점 레이어에 넣지 않는다(별도 chinaOsintPlaces 레이어).
 */
const CRINK_EXISTING_FACILITY_KEYS = new Set(["cn-zhanjiang", "cn-sanya-yulin"]);
const STRATEGIC_CHINA_GROUPS = new Set(["amphibious", "rocket", "maritime", "lac", "overseas", "nuclear-test"]);

export function chinaOsintFacilitySeeds(): StrategicPostureSeed[] {
  return CHINA_OSINT_PLACES.filter(
    (p) =>
      p.precision !== "region" &&
      !CRINK_EXISTING_FACILITY_KEYS.has(p.id) &&
      STRATEGIC_CHINA_GROUPS.has(p.group),
  ).map((p) => ({
    id: `fac-${p.id}`,
    variant: "facility-crink" as const,
    lat: p.lat,
    lng: p.lng,
    nameKo: p.nameKo,
    nameEn: p.nameEn,
    descKo: p.noteKo,
    descEn: p.noteEn,
    kindKo: CHINA_OSINT_GROUP_LABEL[p.group].ko,
    kindEn: CHINA_OSINT_GROUP_LABEL[p.group].en,
  }));
}

/**
 * 대러시아 심층 OSINT 거점(russiaOsintPlaces.ts, PR #995) 중 군사·전략 거점을
 * 중국과 같은 「CRINK측 시설」 스타 마커로 합친다.
 *
 * - 산업 거점(energy-trade: 원유·LNG 수출항, 가스프롬 본사)은 중국의 economic·energy처럼 뺀다.
 * - 기존 CRINK 거점으로 이미 별이 있는 세베로모르스크·블라디보스토크는 중복해서 그리지 않는다.
 * - 이미 그려진 거점과 2.5km 안에 겹치는 좌표도 건너뛴다(중복 핀 방지).
 */
const CRINK_EXISTING_RUSSIA_FACILITY_KEYS = new Set(["ru-severomorsk", "ru-vladivostok"]);

export function russiaOsintFacilitySeeds(): StrategicPostureSeed[] {
  const alreadyDrawn: StrategicPostureSeed[] = [
    ...ALLIED_STRATEGIC_FACILITIES,
    ...CRINK_STRATEGIC_FACILITIES,
    ...chinaOsintFacilitySeeds(),
  ];
  const out: StrategicPostureSeed[] = [];
  for (const p of RUSSIA_OSINT_PLACES) {
    if (!isRussiaStrategicGroup(p.group)) continue;
    if (CRINK_EXISTING_RUSSIA_FACILITY_KEYS.has(p.id)) continue;
    const dup =
      alreadyDrawn.some((s) => russiaOsintHaversineKm(p.lat, p.lng, s.lat, s.lng) < DUPLICATE_SITE_KM) ||
      out.some((s) => russiaOsintHaversineKm(p.lat, p.lng, s.lat, s.lng) < DUPLICATE_SITE_KM);
    if (dup) continue;
    out.push({
      id: `fac-${p.id}`,
      variant: "facility-crink",
      lat: p.lat,
      lng: p.lng,
      nameKo: p.nameKo,
      nameEn: p.nameEn,
      descKo: p.noteKo,
      descEn: p.noteEn,
      kindKo: p.kindKo,
      kindEn: p.kindEn,
      sourceUrl: p.sourceUrl,
    });
  }
  return out;
}

/**
 * 발트해 해저 인프라(케이블·가스관·전력선) 손상 지점 6곳 — 러시아 하이브리드 축의 현장이다.
 * 거점(기지)이 아니라 사건 지점이므로 `infra-crink` 변형으로 따로 표시하고,
 * 귀속이 사건마다 달라 「CRINK측 거점」이라고 쓰지 않는다.
 */
export function balticInfraSeeds(): StrategicPostureSeed[] {
  return BALTIC_INFRA_SEGMENTS.map((s) => {
    const kind = BALTIC_INFRA_KIND_LABEL[s.kind];
    return {
      id: `infra-${s.id}`,
      variant: "infra-crink" as const,
      lat: s.lat,
      lng: s.lng,
      nameKo: s.nameKo,
      nameEn: s.nameEn,
      descKo: s.noteKo,
      descEn: s.noteEn,
      kindKo: `${kind.ko} · ${s.incidentDate}`,
      kindEn: `${kind.en} · ${s.incidentDate}`,
      sourceUrl: s.sourceUrl,
    };
  });
}

export const ALL_STRATEGIC_POSTURE_SEEDS: StrategicPostureSeed[] = [
  ...ALLIED_STRATEGIC_FACILITIES,
  ...CRINK_STRATEGIC_FACILITIES,
  ...chinaOsintFacilitySeeds(),
  ...russiaOsintFacilitySeeds(),
  ...balticInfraSeeds(),
  ...STRATEGIC_FORMATION_LABELS,
];

export type StrategicSupportLink = {
  id: string;
  fromId: string;
  toId: string;
  nameKo: string;
  nameEn: string;
  descKo: string;
  descEn: string;
};

/** 동맹측 거점 간 "전략지원" 연결선 — 참고 이미지의 진주만→요코스카/사세보/아프라항 화살표에 대응 */
export const STRATEGIC_SUPPORT_LINKS: StrategicSupportLink[] = [
  {
    id: "link-pearl-yokosuka",
    fromId: "fac-pearl-harbor",
    toId: "fac-yokosuka",
    nameKo: "진주만 → 요코스카",
    nameEn: "Pearl Harbor → Yokosuka",
    descKo: "INDOPACOM 본부에서 서태평양 전진배치 함대로 이어지는 지휘·군수 지원선입니다.",
    descEn: "Command-and-logistics link from INDOPACOM headquarters to the forward-deployed fleet in the Western Pacific.",
  },
  {
    id: "link-pearl-guam",
    fromId: "fac-pearl-harbor",
    toId: "fac-guam",
    nameKo: "진주만 → 괌",
    nameEn: "Pearl Harbor → Guam",
    descKo: "제1도련선 밖 '제2방어선' 괌으로 이어지는 폭격기·잠수함 순환배치 지원선입니다.",
    descEn: "Rotational bomber and submarine reinforcement link to Guam, the anchor of the \"second island chain.\"",
  },
  {
    id: "link-guam-sasebo",
    fromId: "fac-guam",
    toId: "fac-sasebo",
    nameKo: "괌 → 사세보",
    nameEn: "Guam → Sasebo",
    descKo: "괌에서 대만해협 인접 상륙전력 거점 사세보로 이어지는 전진배치 지원선입니다.",
    descEn: "Forward-support link from Guam to Sasebo, the amphibious-force base closest to the Taiwan Strait.",
  },
];

/** 지정학 개관에서 상시 표시할 상황 콜아웃 3건 — 참고 이미지의 주석 박스에 대응 */
export const STRATEGIC_OVERVIEW_CALLOUTS: SituationCallout[] = [
  {
    id: "overview-dprk-missile",
    theater: "korea",
    lat: 40.5,
    lng: 127.3,
    title: "북한 탄도미사일 위협",
    body: "단거리~대륙간 탄도미사일 개발 지속 (각국 정부 발표 기준). 유엔 안보리 결의 위반 사안입니다.",
    side: "red",
  },
  {
    id: "overview-crimea-annexation",
    theater: "russia-ukraine",
    lat: 45.3,
    lng: 34.4,
    title: "러시아의 크름반도 병합",
    body: "2014년 병합 이후 유엔총회 결의(68/262 등)로 다수 회원국이 불인정하고 있는 사안입니다.",
    side: "red",
  },
  {
    id: "overview-scs-ecs-clashes",
    theater: "china-taiwan",
    lat: 16,
    lng: 114,
    title: "남중국해·동중국해 충돌",
    body: "영유권·항행의 자유를 둘러싼 대치가 반복됩니다 (필리핀·베트남·일본 등 각국 발표 기준).",
    side: "neutral",
  },
];

/**
 * 해운 위험 첫 화면의 상시 콜아웃 — 지정학 개관 3건(북한·크름·남중국해) 대신 랜딩이 다루는 길목 3곳.
 * 바다를 지나는 배에게 무슨 일이 생기는지(공격 수단 → 운항·보험에 미치는 결과) 순서로 쓴다.
 */
export const MARITIME_OVERVIEW_CALLOUTS: SituationCallout[] = [
  {
    id: "overview-hormuz",
    theater: "middle-east",
    lat: 26.4,
    lng: 56.6,
    title: "호르무즈 해협",
    body: "걸프 산유국의 원유·LNG가 빠져나가는 유일한 바닷길입니다. 유조선 나포·기뢰·드론 위협이 나오면 이 해역 전쟁위험 보험료가 먼저 뜁니다.",
    side: "red",
  },
  {
    id: "overview-bab-el-mandeb",
    theater: "middle-east",
    lat: 13.2,
    lng: 42.9,
    title: "바브엘만데브 — 홍해 입구",
    body: "예멘 후티 반군이 드론·미사일·무인 보트로 지나가는 상선을 공격해 온 길목입니다. 위험이 커지면 배들이 희망봉으로 돌아가 항해가 1~2주 길어집니다.",
    side: "red",
  },
  {
    id: "overview-black-sea",
    theater: "russia-ukraine",
    lat: 44.6,
    lng: 33.6,
    title: "흑해 — 항구와 유조선",
    body: "우크라이나·러시아의 항구와 유조선이 드론·미사일·해상 드론에 맞는 바다입니다. 수출항이 맞으면 곡물·원유 선적이 멈추거나 밀립니다.",
    side: "neutral",
  },
];

export function strategicFacilityById(id: string): StrategicPostureSeed | undefined {
  return ALL_STRATEGIC_POSTURE_SEEDS.find((s) => s.id === id);
}
