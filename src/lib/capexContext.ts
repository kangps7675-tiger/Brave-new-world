/**
 * 국책·전략 인프라 투자(캐펙스) 속보 ↔ 동일 산업군 참고 상장사 · 대표 거점 좌표.
 *
 * 금색 국책투자 배너·속보 수신함·양피지 사건 파일이 「관련 기업」과 「어디서 벌어지는 일인가」를
 * 한눈에 보여 주려고 쓴다. 판별은 `lib/strategicInvestmentFlash`가 하고, 여기서는 그 다섯 갈래에
 * 같은 산업군의 공개 상장사와 이미 저장소에 검증돼 있는 실존 시설 좌표만 붙인다.
 *
 * 지키는 것
 *  - 투자 권유가 아니다. 「동일 산업군 참고 상장사 · 투자 권유 아님」 중립 표기만 쓴다.
 *    매매 판단을 권하는 낱말이나 평가·전망 표현은 어디에도 두지 않는다.
 *  - 없는 시세·없는 좌표를 지어내지 않는다. 좌표는 `facilityFocus.ts`·`data/groundFacilities.ts`·
 *    `scripts/data/sigint-converted/ai-data-centers.json`·`lib/geo/worldCities.ts`·
 *    `lib/ports/worldPorts.data.ts`·`data/chinaOsintPlaces.ts`에 실제로 있는 값만 쓴다.
 *  - 제목에 구체 거점·국가가 있으면 그곳을 먼저 고른다(제목 → 본문 → 갈래 기본 거점).
 *  - 순수 상수·순수 함수만 둔다(React·네트워크 없음).
 */

import type { FacilityFocus } from "@/lib/facilityFocus";
import { ECON_GENRE_FOCUS, POWER_FOCUS } from "@/lib/facilityFocus";
import {
  classifyStrategicInvestmentFlash,
  type StrategicInvestmentKind,
  type StrategicInvestmentMatch,
} from "@/lib/strategicInvestmentFlash";

export type CapexReferenceOrigin = "US" | "KR" | "CN" | "HK";

export type CapexReferenceTicker = {
  /** Yahoo Finance 호환 심볼 — `lib/stockTickers.ts` 카탈로그에 등록된 것만 쓴다 */
  symbol: string;
  /** 상장 지역(미국·한국·중국 본토·홍콩). ADR 은 본사 기준으로 적는다 */
  origin: CapexReferenceOrigin;
};

/** 화면에 붙는 중립 머리글 — 투자 권유가 아님을 같은 줄에 둔다 */
export const CAPEX_REFERENCE_LABEL: Record<"ko" | "en", string> = {
  ko: "동일 산업군 참고 상장사 · 투자 권유 아님",
  en: "Industry reference tickers · not investment advice",
};

/** 배지·칩 위에 마우스를 올렸을 때 읽는 한 줄 */
export const CAPEX_REFERENCE_NOTE: Record<"ko" | "en", string> = {
  ko: "같은 산업군의 상장사 목록입니다. 매매 판단을 권하지 않으며 투자 권유가 아닙니다.",
  en: "Listed companies in the same industry. Not a recommendation and not investment advice.",
};

/** 대표 거점 이동 단추의 이름 */
export const CAPEX_FOCUS_LABEL: Record<"ko" | "en", string> = {
  ko: "대표 거점",
  en: "Reference site",
};

export const CAPEX_FOCUS_MOVE_LABEL: Record<"ko" | "en", string> = {
  ko: "거점 이동",
  en: "Go to site",
};

/**
 * 다섯 갈래별 동일 산업군 참고 상장사.
 * 미국 대표 기업 → 한국 → 중국·홍콩 순서로 둔다. 모두 `STOCK_TICKER_SYMBOLS`에 있다.
 */
export const CAPEX_KIND_TICKERS: Record<StrategicInvestmentKind, readonly CapexReferenceTicker[]> = {
  data_center: [
    { symbol: "NVDA", origin: "US" },
    { symbol: "VRT", origin: "US" },
    { symbol: "ETN", origin: "US" },
    { symbol: "PWR", origin: "US" },
    { symbol: "BABA", origin: "CN" },
    { symbol: "BIDU", origin: "CN" },
    { symbol: "0700.HK", origin: "HK" },
  ],
  semiconductor: [
    { symbol: "TSM", origin: "US" },
    { symbol: "ASML", origin: "US" },
    { symbol: "NVDA", origin: "US" },
    { symbol: "INTC", origin: "US" },
    { symbol: "005930.KS", origin: "KR" },
    { symbol: "000660.KS", origin: "KR" },
    { symbol: "0981.HK", origin: "HK" },
    { symbol: "1211.HK", origin: "HK" },
  ],
  sovereign_fund: [
    { symbol: "ETN", origin: "US" },
    { symbol: "GEV", origin: "US" },
    { symbol: "PWR", origin: "US" },
    { symbol: "VRT", origin: "US" },
    { symbol: "0883.HK", origin: "HK" },
  ],
  energy_grid: [
    { symbol: "CEG", origin: "US" },
    { symbol: "VST", origin: "US" },
    { symbol: "SMR", origin: "US" },
    { symbol: "GEV", origin: "US" },
    { symbol: "ETN", origin: "US" },
    { symbol: "PWR", origin: "US" },
    { symbol: "CCJ", origin: "US" },
    { symbol: "0883.HK", origin: "HK" },
  ],
  defense_industrial: [
    { symbol: "LMT", origin: "US" },
    { symbol: "RTX", origin: "US" },
    { symbol: "NOC", origin: "US" },
    { symbol: "HII", origin: "US" },
    { symbol: "329180.KS", origin: "KR" },
    { symbol: "042660.KS", origin: "KR" },
    { symbol: "BWXT", origin: "US" },
    { symbol: "GD", origin: "US" },
    { symbol: "012450.KS", origin: "KR" },
    { symbol: "047810.KS", origin: "KR" },
  ],
};

function site(
  nameKo: string,
  nameEn: string,
  lat: number,
  lng: number,
  source: string,
): FacilityFocus {
  return { nameKo, nameEn, lat, lng, source };
}

type FocusRule = { re: RegExp; focus: FacilityFocus };

/** 데이터센터·AI 클러스터 — `scripts/data/sigint-converted/ai-data-centers.json` (공개 위키·OSM 묶음) */
const DC_SOURCE = "scripts/data/sigint-converted/ai-data-centers.json (sigint snapshot)";

const DATA_CENTER_RULES: readonly FocusRule[] = [
  { re: /\b(ashburn|northern\s+virginia|loudoun)\b|애시번/i, focus: site("북버지니아 데이터센터 허브 (애시번)", "Northern Virginia data center hub (Ashburn)", 39.0438, -77.487, DC_SOURCE) },
  { re: /\b(texas|dallas|fort\s+worth|dfw|abilene|stargate)\b|텍사스|댈러스/i, focus: site("댈러스-포트워스 데이터센터 허브 (텍사스)", "Dallas–Fort Worth data center hub (Texas)", 32.78, -96.82, DC_SOURCE) },
  { re: /\b(silicon\s+valley|santa\s+clara|san\s+jose)\b|실리콘밸리/i, focus: site("실리콘밸리 데이터센터 허브 (산타클라라)", "Silicon Valley data center hub (Santa Clara)", 37.34, -121.89, DC_SOURCE) },
  { re: /\b(arizona|phoenix|mesa)\b|애리조나|피닉스/i, focus: site("피닉스 데이터센터 허브 (애리조나)", "Phoenix data center hub (Arizona)", 33.56, -111.89, DC_SOURCE) },
  { re: /\b(chicago|illinois)\b|시카고/i, focus: site("시카고 데이터센터 허브", "Chicago data center hub", 41.85, -87.86, DC_SOURCE) },
  { re: /\b(portland|hillsboro|oregon)\b|오리건|힐즈버러/i, focus: site("포틀랜드 데이터센터 허브 (힐즈버러)", "Portland data center hub (Hillsboro)", 45.59, -122.33, DC_SOURCE) },
  { re: /\b(atlanta|georgia)\b|애틀랜타|조지아/i, focus: site("애틀랜타 데이터센터 허브", "Atlanta data center hub", 33.75, -84.39, DC_SOURCE) },
  { re: /\b(salt\s+lake|utah)\b|솔트레이크/i, focus: site("솔트레이크시티 데이터센터 허브", "Salt Lake City data center hub", 40.76, -112.07, DC_SOURCE) },
  { re: /\b(ireland|dublin)\b|아일랜드|더블린/i, focus: site("더블린 데이터센터 허브", "Dublin data center hub", 53.35, -6.26, DC_SOURCE) },
  { re: /\b(netherlands|amsterdam)\b|네덜란드|암스테르담/i, focus: site("암스테르담 데이터센터 허브", "Amsterdam data center hub", 52.37, 4.9, DC_SOURCE) },
  { re: /\b(germany|frankfurt)\b|독일|프랑크푸르트/i, focus: site("프랑크푸르트 데이터센터 허브", "Frankfurt data center hub", 50.11, 8.68, DC_SOURCE) },
  { re: /\b(london|slough|united\s+kingdom|britain|uk)\b|런던|영국/i, focus: site("런던(슬라우) 데이터센터 허브", "London (Slough) data center hub", 51.52, -0.08, DC_SOURCE) },
  { re: /\b(paris|france)\b|파리|프랑스/i, focus: site("파리 데이터센터 허브", "Paris data center hub", 48.86, 2.35, DC_SOURCE) },
  { re: /\b(stockholm|sweden)\b|스톡홀름|스웨덴/i, focus: site("스톡홀름 데이터센터 허브", "Stockholm data center hub", 59.33, 18.07, DC_SOURCE) },
  { re: /\b(helsinki|hamina|finland)\b|헬싱키|핀란드/i, focus: site("헬싱키(하미나) 데이터센터 허브", "Helsinki (Hamina) data center hub", 60.17, 24.94, DC_SOURCE) },
  { re: /\b(lulea|luleå)\b/i, focus: site("룰레오 데이터센터 허브", "Luleå data center hub", 65.58, 20.22, DC_SOURCE) },
  { re: /\b(singapore)\b|싱가포르/i, focus: site("싱가포르 데이터센터 허브", "Singapore data center hub", 1.29, 103.85, DC_SOURCE) },
  { re: /\b(tokyo|japan)\b|도쿄|일본/i, focus: site("도쿄 데이터센터 허브", "Tokyo data center hub", 35.69, 139.69, DC_SOURCE) },
  { re: /\b(osaka)\b|오사카/i, focus: site("오사카 데이터센터 허브", "Osaka data center hub", 34.69, 135.5, DC_SOURCE) },
  { re: /\b(seoul|korea|south\s+korea)\b|서울|한국/i, focus: site("서울 데이터센터 허브", "Seoul data center hub", 37.57, 126.98, DC_SOURCE) },
  { re: /\b(hong\s+kong)\b|홍콩/i, focus: site("홍콩 데이터센터 허브", "Hong Kong data center hub", 22.32, 114.17, DC_SOURCE) },
  { re: /\b(beijing)\b|베이징|북경/i, focus: site("베이징 데이터센터 허브", "Beijing data center hub", 39.9, 116.41, DC_SOURCE) },
  { re: /\b(shanghai)\b|상하이|상해/i, focus: site("상하이 데이터센터 허브", "Shanghai data center hub", 31.23, 121.47, DC_SOURCE) },
  { re: /\b(shenzhen)\b|선전|심천/i, focus: site("선전 데이터센터 허브", "Shenzhen data center hub", 22.54, 114.06, DC_SOURCE) },
  { re: /\b(hangzhou)\b|항저우/i, focus: site("항저우 데이터센터 허브", "Hangzhou data center hub", 30.29, 120.15, DC_SOURCE) },
  { re: /\b(mumbai|india)\b|뭄바이|인도/i, focus: site("뭄바이 데이터센터 허브", "Mumbai data center hub", 19.08, 72.88, DC_SOURCE) },
  { re: /\b(chennai)\b|첸나이/i, focus: site("첸나이 데이터센터 허브", "Chennai data center hub", 13.08, 80.27, DC_SOURCE) },
  { re: /\b(sydney|australia)\b|시드니|호주/i, focus: site("시드니 데이터센터 허브", "Sydney data center hub", -33.87, 151.21, DC_SOURCE) },
  { re: /\b(sao\s+paulo|brazil)\b|상파울루|브라질/i, focus: site("상파울루 데이터센터 허브", "São Paulo data center hub", -23.55, -46.63, DC_SOURCE) },
  { re: /\b(toronto|canada)\b|토론토|캐나다/i, focus: site("토론토 데이터센터 허브", "Toronto data center hub", 43.65, -79.38, DC_SOURCE) },
  { re: /\b(tel\s+aviv|israel)\b|텔아비브|이스라엘/i, focus: site("텔아비브 데이터센터 허브", "Tel Aviv data center hub", 32.08, 34.78, DC_SOURCE) },
  { re: /\b(dubai|uae|abu\s+dhabi)\b|두바이|아부다비/i, focus: site("두바이 데이터센터 허브", "Dubai data center hub", 25.2, 55.27, DC_SOURCE) },
  { re: /\b(jakarta|indonesia)\b|자카르타|인도네시아/i, focus: site("자카르타 데이터센터 허브", "Jakarta data center hub", -6.21, 106.85, DC_SOURCE) },
  { re: /\b(madrid|spain)\b|마드리드|스페인/i, focus: site("마드리드 데이터센터 허브", "Madrid data center hub", 40.42, -3.7, DC_SOURCE) },
  { re: /\b(johannesburg|south\s+africa)\b|요하네스버그|남아프리카/i, focus: site("요하네스버그 데이터센터 허브", "Johannesburg data center hub", -26.2, 28.04, DC_SOURCE) },
  { re: /\b(warsaw|poland)\b|바르샤바|폴란드/i, focus: site("바르샤바 데이터센터 허브", "Warsaw data center hub", 52.23, 21.01, DC_SOURCE) },
  { re: /\b(milan|italy)\b|밀라노|이탈리아/i, focus: site("밀라노 데이터센터 허브", "Milan data center hub", 45.46, 9.19, DC_SOURCE) },
  { re: /\b(queretaro|querétaro|mexico)\b|케레타로|멕시코/i, focus: site("케레타로 데이터센터 허브", "Querétaro data center hub", 20.59, -100.39, DC_SOURCE) },
  { re: /\b(saudi|riyadh|humain)\b|사우디|리야드/i, focus: site("리야드 금융 허브 (PIF 본거지)", "Riyadh financial hub (PIF home base)", 24.71, 46.68, "src/data/financialMarketHubs.ts riyadh") },
];

const FAB_SOURCE = "src/data/groundFacilities.ts CURATED_CHIP_SITES (OSM Nominatim 2026-12-20)";
const CN_SEMI_SOURCE = "src/data/chinaOsintPlaces.ts (semiconductor, 공개 OSINT)";

const SEMICONDUCTOR_RULES: readonly FocusRule[] = [
  { re: /\b(ocotillo|chandler)\b/i, focus: site("인텔 오코틸로(챈들러)", "Intel Ocotillo campus (Chandler)", 33.2414, -111.8849, FAB_SOURCE) },
  { re: /\b(tainan|fab\s*18)\b|타이난/i, focus: site("TSMC 난커 18공장 (타이난)", "TSMC Fab 18 (Tainan)", 23.1161, 120.2615, FAB_SOURCE) },
  { re: /\b(kaohsiung|fab\s*22)\b|가오슝/i, focus: site("TSMC 가오슝 22공장", "TSMC Fab 22 (Kaohsiung)", 22.7099, 120.3133, FAB_SOURCE) },
  { re: /\b(taichung)\b|타이중/i, focus: site("TSMC 타이중 팹", "TSMC Taichung (AP5)", 24.2153, 120.6161, FAB_SOURCE) },
  { re: /\b(hsinchu|신주)\b/i, focus: ECON_GENRE_FOCUS.chips },
  { re: /\b(arizona|phoenix)\b|애리조나|피닉스/i, focus: site("TSMC 애리조나 Fab 21", "TSMC Arizona Fab 21", 33.7779, -112.1622, FAB_SOURCE) },
  { re: /\b(kumamoto|jasm)\b|구마모토/i, focus: site("JASM 구마모토 (TSMC)", "JASM Kumamoto (TSMC)", 32.8865, 130.8433, FAB_SOURCE) },
  { re: /\b(pyeongtaek|평택)\b/i, focus: site("삼성전자 평택캠퍼스", "Samsung Pyeongtaek campus", 37.0356, 127.0602, FAB_SOURCE) },
  { re: /\b(hwaseong|화성)\b/i, focus: site("삼성전자 화성캠퍼스", "Samsung Hwaseong campus", 37.2185, 127.066, FAB_SOURCE) },
  { re: /\b(giheung|기흥)\b/i, focus: site("삼성전자 기흥캠퍼스", "Samsung Giheung campus", 37.2288, 127.0842, FAB_SOURCE) },
  { re: /\b(icheon|이천)\b/i, focus: site("SK하이닉스 이천캠퍼스", "SK hynix Icheon campus", 37.2501, 127.4821, FAB_SOURCE) },
  { re: /\b(wuxi|우시)\b/i, focus: site("SK하이닉스 우시", "SK hynix Wuxi", 31.544, 120.3902, FAB_SOURCE) },
  { re: /\b(dalian|다롄)\b/i, focus: site("SK하이닉스 다롄", "SK hynix Dalian", 39.0787, 121.8741, FAB_SOURCE) },
  { re: /\b(xi'?an|시안)\b/i, focus: site("삼성전자 시안", "Samsung Xi'an", 34.1075, 108.7958, FAB_SOURCE) },
  { re: /\b(austin)\b|오스틴/i, focus: site("삼성 오스틴 반도체", "Samsung Austin Semiconductor", 30.375, -97.6378, FAB_SOURCE) },
  { re: /\b(dresden)\b|드레스덴/i, focus: site("인피니언 드레스덴", "Infineon Dresden", 51.104, 13.7756, FAB_SOURCE) },
  { re: /\b(crolles)\b/i, focus: site("ST마이크로 크롤", "STMicroelectronics Crolles", 45.2689, 5.8811, FAB_SOURCE) },
  { re: /\b(leixlip)\b/i, focus: site("인텔 레익슬립 (아일랜드)", "Intel Ireland (Leixlip)", 53.3737, -6.5215, FAB_SOURCE) },
  { re: /\b(kiryat\s+gat)\b/i, focus: site("인텔 키르얏가트", "Intel Kiryat Gat", 31.5946, 34.79, FAB_SOURCE) },
  { re: /\b(boise|idaho)\b/i, focus: site("마이크론 보이시", "Micron Boise", 43.5275, -116.1444, FAB_SOURCE) },
  { re: /\b(manassas)\b/i, focus: site("마이크론 매너서스", "Micron Manassas", 38.7483, -77.505, FAB_SOURCE) },
  { re: /\b(hiroshima)\b|히로시마/i, focus: site("마이크론 히로시마", "Micron Hiroshima", 34.3851, 132.684, FAB_SOURCE) },
  { re: /\b(globalfoundries|global\s+foundries|malta)\b/i, focus: site("글로벌파운드리스 Fab 8 (몰타)", "GlobalFoundries Fab 8 (Malta)", 42.9708, -73.7565, FAB_SOURCE) },
  { re: /\b(sherman)\b/i, focus: site("텍사스인스트루먼트 셔먼", "Texas Instruments Sherman", 33.5655, -96.6083, FAB_SOURCE) },
  { re: /\b(hillsboro|ronler)\b/i, focus: site("인텔 론러에이커스 (힐즈버러)", "Intel Ronler Acres (Hillsboro)", 45.5464, -122.9118, FAB_SOURCE) },
  { re: /\b(smic)\b|중신궈지/i, focus: site("SMIC 상하이(장장)", "SMIC Shanghai (Zhangjiang)", 31.208, 121.61, CN_SEMI_SOURCE) },
  { re: /\b(ymtc|yangtze\s+memory|wuhan)\b|우한/i, focus: site("YMTC 우한(창장저장)", "YMTC Wuhan (Yangtze Memory)", 30.595, 114.298, CN_SEMI_SOURCE) },
  { re: /\b(cxmt|changxin|hefei)\b|허페이/i, focus: site("CXMT 허페이(창신저장)", "CXMT Hefei (ChangXin Memory)", 31.821, 117.227, CN_SEMI_SOURCE) },
  { re: /\b(korea|south\s+korea)\b|한국/i, focus: site("삼성전자 평택캠퍼스", "Samsung Pyeongtaek campus", 37.0356, 127.0602, FAB_SOURCE) },
  { re: /\b(taiwan)\b|대만/i, focus: ECON_GENRE_FOCUS.chips },
  { re: /\b(shanghai)\b|상하이|상해/i, focus: site("SMIC 상하이(장장)", "SMIC Shanghai (Zhangjiang)", 31.208, 121.61, CN_SEMI_SOURCE) },
  { re: /\b(beijing)\b|베이징|북경/i, focus: site("SMIC 베이징", "SMIC Beijing", 39.795, 116.507, CN_SEMI_SOURCE) },
  { re: /\b(shenzhen)\b|선전|심천/i, focus: site("SMIC 선전", "SMIC Shenzhen", 22.547, 114.054, CN_SEMI_SOURCE) },
];

const NUCLEAR_SOURCE = "src/data/groundFacilities.ts CURATED_NUCLEAR_SITES (OSM Nominatim 2026-12-20)";
const POWER_HUB_SOURCE = "src/data/groundFacilities.ts CURATED_POWER_HUBS (OSM 2026-12-20)";
const GRID_SOURCE = "src/data/groundFacilities.ts CURATED_GRID_ENERGY_SITES (Wikipedia·OSM 2026-12-20)";

const ENERGY_GRID_RULES: readonly FocusRule[] = [
  { re: /\bhinkley\b|힝클리/i, focus: site("힝클리포인트 원전", "Hinkley Point NPP", 51.2092, -3.1274, NUCLEAR_SOURCE) },
  { re: /\bsizewell\b|사이즈웰/i, focus: POWER_FOCUS.uk },
  { re: /\bsellafield\b/i, focus: site("셀라필드 핵시설", "Sellafield", 54.4166, -3.5102, NUCLEAR_SOURCE) },
  { re: /\btorness\b/i, focus: site("토네스 원전", "Torness NPP", 55.9683, -2.4088, NUCLEAR_SOURCE) },
  { re: /\bflamanville\b/i, focus: site("플라망빌 원전", "Flamanville NPP", 49.538, -1.8809, NUCLEAR_SOURCE) },
  { re: /\bpenly\b/i, focus: site("펜리 원전", "Penly NPP", 49.9756, 1.2152, NUCLEAR_SOURCE) },
  { re: /\btaishan\b/i, focus: site("타이산 원전", "Taishan NPP", 21.9122, 112.9796, NUCLEAR_SOURCE) },
  { re: /\byangjiang\b/i, focus: site("양장 원전", "Yangjiang NPP", 21.7095, 112.2621, NUCLEAR_SOURCE) },
  { re: /\bdaya\s+bay\b/i, focus: site("다야완 원전", "Daya Bay NPP", 22.5971, 114.5443, NUCLEAR_SOURCE) },
  { re: /\bfuqing\b/i, focus: site("푸칭 원전", "Fuqing NPP", 25.4428, 119.4454, NUCLEAR_SOURCE) },
  { re: /\bhongyanhe\b/i, focus: site("훙옌허 원전", "Hongyanhe NPP", 39.7916, 121.4811, NUCLEAR_SOURCE) },
  { re: /\bhaiyang\b/i, focus: site("하이양 원전", "Haiyang NPP", 36.7111, 121.3855, NUCLEAR_SOURCE) },
  { re: /\bsanmen\b/i, focus: site("산먼 원전", "Sanmen NPP", 29.0991, 121.6405, NUCLEAR_SOURCE) },
  { re: /\bqinshan\b/i, focus: site("친산 원전", "Qinshan NPP", 30.4487, 120.9362, NUCLEAR_SOURCE) },
  { re: /\b(ohi|ōi)\b/i, focus: site("오이 원전", "Ōi NPP", 35.5411, 135.6509, NUCLEAR_SOURCE) },
  { re: /\bkudankulam\b/i, focus: site("쿠단쿨람 원전", "Kudankulam NPP", 8.1724, 77.7042, NUCLEAR_SOURCE) },
  { re: /\btarapur\b/i, focus: site("타라푸르 원전", "Tarapur NPP", 19.8325, 72.6686, NUCLEAR_SOURCE) },
  { re: /\bkalpakkam\b/i, focus: site("칼팍캄 원전(인근)", "Kalpakkam (town, NPP nearby)", 12.5093, 80.1572, NUCLEAR_SOURCE) },
  { re: /\bkozloduy\b/i, focus: site("코즐로두이 원전", "Kozloduy NPP", 43.7427, 23.7769, NUCLEAR_SOURCE) },
  { re: /\bcernavoda\b/i, focus: site("체르나보다 원전", "Cernavodă NPP", 44.321, 28.0596, NUCLEAR_SOURCE) },
  { re: /\btemelin\b/i, focus: site("테멜린 원전", "Temelín NPP", 49.1797, 14.3777, NUCLEAR_SOURCE) },
  { re: /\bdukovany\b/i, focus: site("두코바니 원전", "Dukovany NPP", 49.084, 16.1504, NUCLEAR_SOURCE) },
  { re: /\bpaks\b/i, focus: site("팍스 원전", "Paks NPP", 46.5776, 18.8487, NUCLEAR_SOURCE) },
  { re: /\bkrsko\b/i, focus: site("크르슈코 원전", "Krško NPP", 45.9382, 15.5159, NUCLEAR_SOURCE) },
  { re: /\balmaraz\b/i, focus: site("알마라스 원전", "Almaraz NPP", 39.8074, -5.6956, NUCLEAR_SOURCE) },
  { re: /\bcofrentes\b/i, focus: site("코프렌테스 원전", "Cofrentes NPP", 39.2146, -1.0529, NUCLEAR_SOURCE) },
  { re: /\basco\b/i, focus: site("아스코 원전", "Ascó NPP", 41.2018, 0.5663, NUCLEAR_SOURCE) },
  { re: /\bolkiluoto\b/i, focus: site("올킬루오토 원전", "Olkiluoto NPP", 61.2372, 21.4386, NUCLEAR_SOURCE) },
  { re: /\bloviisa\b/i, focus: site("로비사 원전", "Loviisa NPP", 60.3707, 26.3454, NUCLEAR_SOURCE) },
  { re: /\bforsmark\b/i, focus: site("포르스마르크 원전", "Forsmark NPP", 60.4038, 18.1686, NUCLEAR_SOURCE) },
  { re: /\bringhals\b/i, focus: site("링할스 원전", "Ringhals NPP", 57.2614, 12.1106, NUCLEAR_SOURCE) },
  { re: /\bbruce\b/i, focus: site("브루스 원전", "Bruce NPP", 44.323, -81.5818, NUCLEAR_SOURCE) },
  { re: /\bdarlington\b/i, focus: site("달링턴 원전", "Darlington NPP", 43.8704, -78.7197, NUCLEAR_SOURCE) },
  { re: /\bvogtle\b/i, focus: site("보글 원전 (조지아)", "Vogtle NPP (Georgia)", 33.1394, -81.7646, NUCLEAR_SOURCE) },
  { re: /\bcomanche\s+peak\b/i, focus: site("코만치피크 원전 (텍사스)", "Comanche Peak NPP (Texas)", 32.2982, -97.7922, NUCLEAR_SOURCE) },
  { re: /\bangra\b/i, focus: site("앙그라 원전", "Angra NPP", -23.0102, -44.4564, NUCLEAR_SOURCE) },
  { re: /\bhanbit\b|한빛/i, focus: site("한빛 원전", "Hanbit NPP", 35.4107, 126.4171, NUCLEAR_SOURCE) },
  { re: /\bkori\b|고리/i, focus: site("고리 원전", "Kori NPP", 35.3205, 129.2946, NUCLEAR_SOURCE) },
  { re: /\b(three\s+gorges)\b/i, focus: site("싼샤 댐 수력", "Three Gorges Dam", 30.8262, 111.0076, POWER_HUB_SOURCE) },
  { re: /\b(neurath)\b|노이라트/i, focus: site("노이라트 발전소", "Neurath Power Station", 51.0375, 6.6161, GRID_SOURCE) },
  { re: /\b(rehden)\b|레덴/i, focus: site("레덴 가스 저장고", "Rehden gas storage", 52.6156531, 8.492527, GRID_SOURCE) },
  { re: /\b(changi|changi\s+south)\b|창이/i, focus: ECON_GENRE_FOCUS.infra },
  { re: /\btoucheng\b/i, focus: site("터우청 해저케이블 육양지 (대만)", "Toucheng subsea cable landing (Taiwan)", 24.86, 121.8, "public/data/lite/cable-landings.json.gz (submarine_cable_information)") },
  { re: /\b(korea|south\s+korea)\b|한국/i, focus: site("고리 원전", "Kori NPP", 35.3205, 129.2946, NUCLEAR_SOURCE) },
  { re: /\b(taiwan)\b|대만/i, focus: site("터우청 해저케이블 육양지 (대만)", "Toucheng subsea cable landing (Taiwan)", 24.86, 121.8, "public/data/lite/cable-landings.json.gz (submarine_cable_information)") },
  { re: /\b(japan)\b|일본/i, focus: site("오이 원전", "Ōi NPP", 35.5411, 135.6509, NUCLEAR_SOURCE) },
  { re: /\b(france)\b|프랑스/i, focus: site("플라망빌 원전", "Flamanville NPP", 49.538, -1.8809, NUCLEAR_SOURCE) },
  { re: /\b(united\s+kingdom|britain|uk|london)\b|영국/i, focus: site("힝클리포인트 원전", "Hinkley Point NPP", 51.2092, -3.1274, NUCLEAR_SOURCE) },
  { re: /\b(china|beijing|shanghai|shenzhen)\b|중국/i, focus: site("하이양 원전", "Haiyang NPP", 36.7111, 121.3855, NUCLEAR_SOURCE) },
  { re: /\b(india)\b|인도/i, focus: site("쿠단쿨람 원전", "Kudankulam NPP", 8.1724, 77.7042, NUCLEAR_SOURCE) },
  { re: /\b(canada)\b|캐나다/i, focus: site("달링턴 원전", "Darlington NPP", 43.8704, -78.7197, NUCLEAR_SOURCE) },
  { re: /\b(sweden)\b|스웨덴/i, focus: site("포르스마르크 원전", "Forsmark NPP", 60.4038, 18.1686, NUCLEAR_SOURCE) },
  { re: /\b(finland)\b|핀란드/i, focus: site("올킬루오토 원전", "Olkiluoto NPP", 61.2372, 21.4386, NUCLEAR_SOURCE) },
  { re: /\b(czech|czechia)\b|체코/i, focus: site("두코바니 원전", "Dukovany NPP", 49.084, 16.1504, NUCLEAR_SOURCE) },
  { re: /\b(spain)\b|스페인/i, focus: site("알마라스 원전", "Almaraz NPP", 39.8074, -5.6956, NUCLEAR_SOURCE) },
  { re: /\b(hungary)\b|헝가리/i, focus: site("팍스 원전", "Paks NPP", 46.5776, 18.8487, NUCLEAR_SOURCE) },
  { re: /\b(romania)\b|루마니아/i, focus: site("체르나보다 원전", "Cernavodă NPP", 44.321, 28.0596, NUCLEAR_SOURCE) },
  { re: /\b(bulgaria)\b|불가리아/i, focus: site("코즐로두이 원전", "Kozloduy NPP", 43.7427, 23.7769, NUCLEAR_SOURCE) },
  { re: /\b(brazil)\b|브라질/i, focus: site("앙그라 원전", "Angra NPP", -23.0102, -44.4564, NUCLEAR_SOURCE) },
  { re: /\b(united\s+states|u\.s\.|america|usa)\b|미국/i, focus: site("보글 원전 (조지아)", "Vogtle NPP (Georgia)", 33.1394, -81.7646, NUCLEAR_SOURCE) },
];

const PORT_SOURCE = "src/lib/ports/worldPorts.data.ts (World Port Index)";
const MIL_OSINT_SOURCE = "src/data/chinaOsintPlaces.ts · russiaOsintPlaces.ts · dprkStrategicSites.ts";

const DEFENSE_INDUSTRIAL_RULES: readonly FocusRule[] = [
  { re: /\b(newport\s+news|huntington\s+ingalls|\bhii\b|virginia-class)\b/i, focus: site("뉴포트뉴스 조선소·항만 (버지니아)", "Newport News shipyard port (Virginia)", 36.9667, -76.4333, PORT_SOURCE) },
  { re: /\b(philly|philadelphia|hanwha\s+philly)\b|필라델피아/i, focus: site("필라델피아 항만", "Port of Philadelphia", 39.95, -75.1333, PORT_SOURCE) },
  { re: /\b(ulsan|hyundai\s+heavy|hd\s+hyundai)\b|울산|현대중공업/i, focus: site("울산항 (조선 클러스터)", "Ulsan port (shipbuilding cluster)", 35.45, 129.4, PORT_SOURCE) },
  { re: /\b(geoje|okpo|hanwha\s+ocean)\b|거제|한화오션/i, focus: site("부산항 (동남권 조선 클러스터)", "Busan port (southeastern shipbuilding cluster)", 35.1, 129.0333, PORT_SOURCE) },
  { re: /\b(busan)\b|부산/i, focus: site("부산항", "Busan port", 35.1, 129.0333, PORT_SOURCE) },
  { re: /\b(jiangnan|changxing)\b|강남조선소|창싱다오/i, focus: site("상하이 장싱다오 (강남조선소)", "Jiangnan Shipyard (Changxing Island, Shanghai)", 31.354, 121.737, MIL_OSINT_SOURCE) },
  { re: /\b(hudong|zhonghua)\b|후둥/i, focus: site("상하이 후둥중화조선소", "Hudong-Zhonghua Shipbuilding (Shanghai)", 31.277, 121.569, MIL_OSINT_SOURCE) },
  { re: /\b(severodvinsk|sevmash)\b|세베로드빈스크/i, focus: site("세베로드빈스크 (세브마시 조선소)", "Severodvinsk (Sevmash shipyard)", 64.5667, 39.8667, MIL_OSINT_SOURCE) },
  { re: /\bsinpo\b|신포/i, focus: site("신포 (잠수함 조선소)", "Sinpo (submarine shipyard)", 40.0347, 128.1856, MIL_OSINT_SOURCE) },
  { re: /\b(bremerton|puget\s+sound|psns)\b/i, focus: site("브레머튼 항만", "Bremerton port", 47.5667, -122.65, PORT_SOURCE) },
  { re: /\b(bath|bath\s+iron|\bbiw\b)\b/i, focus: site("배스 항만 (메인)", "Bath port (Maine)", 43.9167, -69.8167, PORT_SOURCE) },
  { re: /\b(pascagoula|ingalls)\b/i, focus: site("파스카굴라 항만", "Pascagoula port", 30.35, -88.5667, PORT_SOURCE) },
  { re: /\b(groton|electric\s+boat|new\s+london)\b/i, focus: site("뉴런던 항만 (그로턴)", "New London port (Groton)", 41.35, -72.0833, PORT_SOURCE) },
  { re: /\b(kiel|tkms|thyssenkrupp\s+marine)\b/i, focus: site("킬 항만 (독일)", "Kiel port (Germany)", 54.3167, 10.1333, PORT_SOURCE) },
  { re: /\btoulon\b/i, focus: site("툴롱 항만", "Toulon port", 43.1, 5.9167, PORT_SOURCE) },
  { re: /\bbrest\b/i, focus: site("브레스트 항만", "Brest port", 48.3833, -4.5, PORT_SOURCE) },
  { re: /\bcherbourg\b/i, focus: site("셰르부르 항만", "Cherbourg port", 49.65, -1.6333, PORT_SOURCE) },
  { re: /\b(barrow|bae\s+submarines)\b/i, focus: site("배로인퍼니스 항만 (영국)", "Barrow in Furness port (UK)", 54.1167, -3.2333, PORT_SOURCE) },
  { re: /\brosyth\b/i, focus: site("로지스 항만 (영국)", "Rosyth port (UK)", 56.0167, -3.4333, PORT_SOURCE) },
  { re: /\byokosuka\b|요코스카/i, focus: site("요코스카 항만", "Yokosuka port", 35.2833, 139.6667, PORT_SOURCE) },
  { re: /\bkure\b|구레/i, focus: site("구레 항만", "Kure port", 34.2333, 132.55, PORT_SOURCE) },
  { re: /\b(korea|south\s+korea)\b|한국/i, focus: site("울산항 (조선 클러스터)", "Ulsan port (shipbuilding cluster)", 35.45, 129.4, PORT_SOURCE) },
  { re: /\b(china|beijing|shanghai)\b|중국/i, focus: site("상하이 장싱다오 (강남조선소)", "Jiangnan Shipyard (Changxing Island, Shanghai)", 31.354, 121.737, MIL_OSINT_SOURCE) },
  { re: /\b(united\s+kingdom|britain|uk)\b|영국/i, focus: site("배로인퍼니스 항만 (영국)", "Barrow in Furness port (UK)", 54.1167, -3.2333, PORT_SOURCE) },
  { re: /\b(united\s+states|u\.s\.|america|usa)\b|미국/i, focus: site("뉴포트뉴스 조선소·항만 (버지니아)", "Newport News shipyard port (Virginia)", 36.9667, -76.4333, PORT_SOURCE) },
];

const CITY_SOURCE = "src/lib/geo/worldCities.ts";
const HUB_SOURCE = "src/data/financialMarketHubs.ts";

const SOVEREIGN_FUND_RULES: readonly FocusRule[] = [
  { re: /\b(pif|public\s+investment\s+fund|saudi|riyadh|humain)\b|사우디|리야드/i, focus: site("리야드 금융 허브 (PIF 본거지)", "Riyadh financial hub (PIF home base)", 24.71, 46.68, HUB_SOURCE) },
  { re: /\b(temasek|gic|singapore)\b|테마섹|싱가포르/i, focus: site("싱가포르 금융 허브 (테마섹·GIC 본거지)", "Singapore financial hub (Temasek · GIC home base)", 1.35, 103.8, HUB_SOURCE) },
  { re: /\b(adia|mubadala|abu\s+dhabi|uae|emirates)\b|아부다비|무바달라/i, focus: site("아부다비", "Abu Dhabi", 24.467, 54.367, CITY_SOURCE) },
  { re: /\b(qia|qatar|doha)\b|카타르|도하/i, focus: site("도하", "Doha", 25.287, 51.533, CITY_SOURCE) },
  { re: /\b(cic|china\s+investment|aiib)\b|중국투자/i, focus: site("베이징", "Beijing", 39.931, 116.386, CITY_SOURCE) },
  { re: /\b(korea|kdb|kexim)\b|한국|산업은행|수출입은행/i, focus: site("서울", "Seoul", 37.568, 126.998, CITY_SOURCE) },
  { re: /\b(jbic|jica|japan)\b|일본/i, focus: site("도쿄", "Tokyo", 35.687, 139.749, CITY_SOURCE) },
  { re: /\b(norfund|norway)\b|노르웨이/i, focus: site("오슬로", "Oslo", 59.919, 10.748, CITY_SOURCE) },
  { re: /\b(london|united\s+kingdom|britain|uk)\b|영국|런던/i, focus: site("런던", "London", 51.502, -0.119, CITY_SOURCE) },
  { re: /\b(washington|dfc)\b|워싱턴/i, focus: site("워싱턴 DC", "Washington, D.C.", 38.901, -77.011, CITY_SOURCE) },
];

/** 갈래별 제목·본문 매칭 규칙 */
export const CAPEX_FOCUS_RULES: Record<StrategicInvestmentKind, readonly FocusRule[]> = {
  data_center: DATA_CENTER_RULES,
  semiconductor: SEMICONDUCTOR_RULES,
  sovereign_fund: SOVEREIGN_FUND_RULES,
  energy_grid: ENERGY_GRID_RULES,
  defense_industrial: DEFENSE_INDUSTRIAL_RULES,
};

/** 제목에 구체 거점·국가가 없을 때 쓰는 갈래별 대표 거점 */
export const CAPEX_KIND_FOCUS: Record<StrategicInvestmentKind, FacilityFocus> = {
  data_center: site("북버지니아 데이터센터 허브 (애시번)", "Northern Virginia data center hub (Ashburn)", 39.0438, -77.487, DC_SOURCE),
  semiconductor: ECON_GENRE_FOCUS.chips,
  sovereign_fund: site("리야드 금융 허브 (PIF 본거지)", "Riyadh financial hub (PIF home base)", 24.71, 46.68, HUB_SOURCE),
  energy_grid: POWER_FOCUS.uk,
  defense_industrial: site("뉴포트뉴스 조선소·항만 (버지니아)", "Newport News shipyard port (Virginia)", 36.9667, -76.4333, PORT_SOURCE),
};

/**
 * 여러 갈래가 걸린 글(예: 국부펀드 + 데이터센터)의 참고 상장사를 순서대로 합친다.
 * 갈래 순서는 판별기가 정한 `kinds` 순서를 따르고, 같은 심볼은 한 번만 둔다.
 */
export function capexReferenceSymbols(kinds: readonly StrategicInvestmentKind[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const kind of kinds) {
    for (const ref of CAPEX_KIND_TICKERS[kind] ?? []) {
      if (seen.has(ref.symbol)) continue;
      seen.add(ref.symbol);
      out.push(ref.symbol);
    }
  }
  return out;
}

/**
 * 글에 맞는 대표 거점 — 제목에서 갈래 순서대로 규칙을 먼저 보고, 없으면 본문, 그래도 없으면
 * 첫 갈래의 기본 거점. 반환값의 `kind`는 어느 갈래의 거점인지 적는다.
 */
export function capexFocusFor(
  kinds: readonly StrategicInvestmentKind[],
  title: string | null | undefined,
  text?: string | null,
): { kind: StrategicInvestmentKind; focus: FacilityFocus; fromTitle: boolean } {
  const ordered = kinds.filter((kind) => CAPEX_FOCUS_RULES[kind] != null);
  const head = (title ?? "").replace(/\s+/g, " ").trim();
  const body = (text ?? "").replace(/\s+/g, " ").trim();
  if (head) {
    for (const kind of ordered) {
      for (const rule of CAPEX_FOCUS_RULES[kind]) {
        if (rule.re.test(head)) return { kind, focus: rule.focus, fromTitle: true };
      }
    }
  }
  if (body) {
    for (const kind of ordered) {
      for (const rule of CAPEX_FOCUS_RULES[kind]) {
        if (rule.re.test(body)) return { kind, focus: rule.focus, fromTitle: false };
      }
    }
  }
  const fallbackKind = ordered[0] ?? "data_center";
  return { kind: fallbackKind, focus: CAPEX_KIND_FOCUS[fallbackKind], fromTitle: false };
}

export type CapexContext = {
  /** 판별 결과 — 가장 두드러진 갈래와 걸린 갈래 전부 */
  match: StrategicInvestmentMatch;
  kind: StrategicInvestmentKind;
  kinds: StrategicInvestmentKind[];
  /** 동일 산업군 참고 상장사 심볼 (Yahoo 호환, 중복 없음) */
  tickers: string[];
  /** 대표 실존 거점 */
  focus: FacilityFocus;
  /** 대표 거점이 어느 갈래의 규칙에서 고른 것인지 */
  focusKind: StrategicInvestmentKind;
  /** 제목의 구체 거점·국가로 골랐는가 */
  focusFromTitle: boolean;
};

/**
 * 국책·전략 투자 속보 글 하나 → 동일 산업군 참고 상장사·대표 거점. 속보가 아니면 null.
 * 판별(`classifyStrategicInvestmentFlash`)을 그대로 쓴다 — 두 곳에서 다른 기준을 쓰지 않는다.
 */
export function capexContextFor(
  title: string | null | undefined,
  text?: string | null,
): CapexContext | null {
  const match = classifyStrategicInvestmentFlash(title, text);
  if (!match) return null;
  const kinds = [...match.kinds];
  const picked = capexFocusFor(kinds, title, text);
  return {
    match,
    kind: match.kind,
    kinds,
    tickers: capexReferenceSymbols(kinds),
    focus: picked.focus,
    focusKind: picked.kind,
    focusFromTitle: picked.fromTitle,
  };
}

/** 중국·미국 위험 문구 없이 화면이 참고 상장사 수를 셀 때 쓰는 상한 */
export const CAPEX_REFERENCE_VISIBLE_MAX = 5;
