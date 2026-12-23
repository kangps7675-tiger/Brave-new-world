/**
 * 전 세계 해상 항로망 — 주요 해협·운하·바다 길목을 노드로 두고 최단 경로(Dijkstra)로 잇는다.
 *
 * 항구에서 가까운 길목 노드까지는 곧게 잇되, 그 선이 육지를 스치면 1° 격자 A*(oceanRoute)로
 * 바다만 따라 우회한다. 노드 사이 간선은 바다만 지나도록 좌표를 잡았고, 테스트가 1° 육지
 * 격자로 이를 확인한다. 실제 항차 경로·통항분리대(TSS)와는 다르므로 결과의 limits에 밝힌다.
 */

import { isLandLngLat } from "@/lib/landMask1deg";
import { routeOceanWaypoints } from "@/lib/oceanRoute";
import { isSeaConnected } from "@/lib/seaWaterBody";

export type LL = readonly [number, number];

export type SeaNode = {
  id: string;
  ko: string;
  en: string;
  lat: number;
  lng: number;
  /** 좁은 길목(해협·운하) — 결과에 "경유"로 보여 준다 */
  choke?: boolean;
};

export const SEA_NODES: readonly SeaNode[] = [
  // 북대서양·유럽
  { id: "atl-n", ko: "북대서양", en: "North Atlantic", lat: 52.0, lng: -30.0 },
  { id: "channel-w", ko: "영국 남서 연안", en: "Western Approaches", lat: 49.5, lng: -7.0 },
  { id: "channel", ko: "영불해협", en: "English Channel", lat: 50.3, lng: 0.0 },
  { id: "dover", ko: "도버 해협", en: "Dover Strait", lat: 51.05, lng: 1.55, choke: true },
  { id: "north-sea-s", ko: "북해 남부", en: "Southern North Sea", lat: 52.5, lng: 3.0 },
  { id: "north-sea-c", ko: "북해 중부", en: "Central North Sea", lat: 55.5, lng: 3.5 },
  { id: "north-sea-n", ko: "북해 북부", en: "Northern North Sea", lat: 59.0, lng: 2.0 },
  { id: "scotland-n", ko: "스코틀랜드 북부 앞바다", en: "North of Scotland", lat: 60.0, lng: -5.0 },
  { id: "german-bight", ko: "독일만", en: "German Bight", lat: 54.2, lng: 7.5 },
    { id: "skagerrak", ko: "스카게라크", en: "Skagerrak", lat: 58.0, lng: 9.5 },
  { id: "kattegat", ko: "카테가트", en: "Kattegat", lat: 57.6, lng: 11.2 },
  { id: "baltic-w", ko: "발트해 서부", en: "Western Baltic", lat: 55.0, lng: 14.5 },
  { id: "baltic-c", ko: "발트해 중부", en: "Central Baltic", lat: 55.5, lng: 19.0 },
  { id: "gulf-finland", ko: "핀란드만", en: "Gulf of Finland", lat: 59.5, lng: 23.5 },
  { id: "norwegian-sea", ko: "노르웨이해", en: "Norwegian Sea", lat: 66.0, lng: -2.0 },
  { id: "norway-w", ko: "노르웨이 서부 앞바다", en: "Off western Norway", lat: 68.0, lng: 3.0 },
  { id: "norway-n", ko: "노르웨이 북부 앞바다", en: "Off northern Norway", lat: 72.0, lng: 20.0 },
    { id: "lisbon-off", ko: "리스본 앞바다", en: "Off Lisbon", lat: 37.5, lng: -11.5 },
  { id: "biscay", ko: "비스케이만", en: "Bay of Biscay", lat: 44.5, lng: -10.5 },
  { id: "gibraltar", ko: "지브롤터 해협", en: "Strait of Gibraltar", lat: 35.95, lng: -5.6, choke: true },

  // 지중해·흑해
  { id: "med-w", ko: "지중해 서부", en: "Western Mediterranean", lat: 37.3, lng: 5.0 },
  { id: "ligurian", ko: "리구리아해", en: "Ligurian Sea", lat: 43.8, lng: 9.2 },
  { id: "tyrrhenian", ko: "티레니아해", en: "Tyrrhenian Sea", lat: 40.0, lng: 12.5 },
  { id: "med-c", ko: "시칠리아 해협", en: "Sicily Channel", lat: 37.3, lng: 11.8, choke: true },
  { id: "adriatic", ko: "아드리아해", en: "Adriatic Sea", lat: 43.0, lng: 14.5 },
  { id: "otranto", ko: "오트란토 해협", en: "Strait of Otranto", lat: 40.0, lng: 18.3, choke: true },
  { id: "ionian", ko: "이오니아해", en: "Ionian Sea", lat: 37.5, lng: 18.5 },
  { id: "med-e", ko: "지중해 동부", en: "Eastern Mediterranean", lat: 34.0, lng: 22.0 },
  { id: "levant", ko: "레반트 앞바다", en: "Levant Basin", lat: 34.0, lng: 33.0 },
  { id: "aegean", ko: "에게해", en: "Aegean Sea", lat: 36.8, lng: 25.0 },
  { id: "dardanelles", ko: "다르다넬스 해협", en: "Dardanelles", lat: 39.8, lng: 25.9, choke: true },
  { id: "marmara", ko: "마르마라해", en: "Sea of Marmara", lat: 40.7, lng: 27.6 },
  { id: "bosphorus", ko: "보스포루스 해협", en: "Bosphorus", lat: 41.1, lng: 29.1, choke: true },
  { id: "black-sea-w", ko: "흑해 서부", en: "Western Black Sea", lat: 43.0, lng: 28.8 },
  { id: "black-sea-c", ko: "흑해 중부", en: "Central Black Sea", lat: 43.3, lng: 33.5 },
  { id: "black-sea-e", ko: "흑해 동부", en: "Eastern Black Sea", lat: 43.0, lng: 39.0 },
  { id: "crimea-e", ko: "크림반도 동쪽 앞바다", en: "East of Crimea", lat: 44.5, lng: 38.0 },
  { id: "kerch", ko: "케르치 해협", en: "Kerch Strait", lat: 45.3, lng: 36.6, choke: true },
  { id: "azov", ko: "아조프해", en: "Sea of Azov", lat: 45.6, lng: 36.7 },

  // 수에즈·홍해
  { id: "port-said", ko: "포트사이드", en: "Port Said", lat: 31.55, lng: 32.3 },
  { id: "suez", ko: "수에즈 운하", en: "Suez Canal", lat: 30.0, lng: 32.55, choke: true },
  { id: "suez-gulf", ko: "수에즈만", en: "Gulf of Suez", lat: 28.0, lng: 33.4 },
  { id: "red-sea-n", ko: "홍해 북부", en: "Northern Red Sea", lat: 25.0, lng: 35.5 },
  { id: "red-sea-c", ko: "홍해 중부", en: "Central Red Sea", lat: 19.0, lng: 39.0 },
  { id: "red-sea-s", ko: "홍해 남부", en: "Southern Red Sea", lat: 14.0, lng: 42.3 },
  { id: "bab", ko: "바브엘만데브 해협", en: "Bab el-Mandeb", lat: 12.6, lng: 43.4, choke: true },
  { id: "aden", ko: "아덴만", en: "Gulf of Aden", lat: 12.3, lng: 46.5 },

  // 아라비아해·페르시아만
  { id: "horn", ko: "아프리카의 뿔", en: "Cape Guardafui", lat: 12.5, lng: 52.5 },
  { id: "somali-e", ko: "소말리아 동해안", en: "East Somalia coast", lat: 0.5, lng: 47.5 },
  { id: "east-africa", ko: "동아프리카 앞바다", en: "Off East Africa", lat: -4.0, lng: 42.5 },
  { id: "arabian-gulf", ko: "아라비아해 서부", en: "Western Arabian Sea", lat: 14.0, lng: 50.5 },
  { id: "arabian-c", ko: "아라비아해 중부", en: "Central Arabian Sea", lat: 15.0, lng: 62.0 },
  { id: "salalah-off", ko: "살랄라 앞바다", en: "Off Salalah", lat: 16.5, lng: 54.5 },
  { id: "arabian-ne", ko: "아라비아해 북서부", en: "Northwestern Arabian Sea", lat: 18.5, lng: 60.0 },
  { id: "oman", ko: "오만만", en: "Gulf of Oman", lat: 24.8, lng: 58.0 },
  { id: "hormuz-e", ko: "호르무즈 동쪽", en: "East of Hormuz", lat: 26.2, lng: 56.8 },
  { id: "hormuz-w", ko: "호르무즈 해협", en: "Strait of Hormuz", lat: 26.55, lng: 56.15, choke: true },
  { id: "gulf-mid", ko: "페르시아만 중부", en: "Central Persian Gulf", lat: 26.9, lng: 53.2 },
  { id: "gulf-n", ko: "페르시아만 북부", en: "Northern Persian Gulf", lat: 28.5, lng: 49.5 },

  // 인도양
  { id: "indian-n", ko: "인도 서해안 앞바다", en: "Off western India", lat: 20.0, lng: 66.0 },
  { id: "indian-c", ko: "인도양 중부", en: "Central Indian Ocean", lat: 0.0, lng: 68.0 },
  { id: "indian-s", ko: "인도양 남부", en: "Southern Indian Ocean", lat: -10.0, lng: 72.0 },
  { id: "sri-lanka-s", ko: "스리랑카 남부", en: "South of Sri Lanka", lat: 5.6, lng: 80.5 },
  { id: "bay-bengal", ko: "벵골만", en: "Bay of Bengal", lat: 10.0, lng: 85.0 },
  { id: "bay-bengal-n", ko: "벵골만 북부", en: "Northern Bay of Bengal", lat: 19.0, lng: 88.0 },
  { id: "moz-channel", ko: "모잠비크 해협", en: "Mozambique Channel", lat: -17.0, lng: 42.5 },
  { id: "madagascar-s", ko: "마다가스카르 남부", en: "South of Madagascar", lat: -33.0, lng: 45.0 },
  { id: "durban", ko: "더반 앞바다", en: "Off Durban", lat: -30.5, lng: 32.0 },
  { id: "agulhas", ko: "아굴라스 곶", en: "Cape Agulhas", lat: -38.0, lng: 22.0, choke: true },
  { id: "cape", ko: "희망봉", en: "Cape of Good Hope", lat: -35.0, lng: 19.0 },

  // 서아프리카·남대서양
  { id: "atl-canary", ko: "카나리아 제도 앞바다", en: "Off Canary Islands", lat: 27.5, lng: -18.5 },
  { id: "dakar", ko: "다카르 앞바다", en: "Off Dakar", lat: 14.5, lng: -18.5 },
  { id: "gulf-guinea", ko: "기니만", en: "Gulf of Guinea", lat: 1.0, lng: 4.5 },
  { id: "abidjan-off", ko: "아비장 앞바다", en: "Off Abidjan", lat: 3.0, lng: -6.5 },
  { id: "freetown", ko: "프리타운 앞바다", en: "Off Freetown", lat: 6.5, lng: -15.0 },
  { id: "atl-africa-s", ko: "남대서양", en: "South Atlantic", lat: -18.0, lng: 8.0 },

  // 동남아·동아시아
  { id: "malacca-w", ko: "말라카 서쪽 입구", en: "Western Malacca entrance", lat: 5.8, lng: 96.5 },
  { id: "malacca", ko: "말라카 해협", en: "Malacca Strait", lat: 3.0, lng: 100.0, choke: true },
  { id: "malacca-s", ko: "말라카 해협 남부", en: "Southern Malacca Strait", lat: 1.8, lng: 102.6, choke: true },
  { id: "singapore", ko: "싱가포르 해협", en: "Singapore Strait", lat: 1.2, lng: 104.0, choke: true },
  { id: "natuna", ko: "나투나해", en: "Natuna Sea", lat: 4.0, lng: 107.5 },
  { id: "gulf-thailand", ko: "타이만", en: "Gulf of Thailand", lat: 7.5, lng: 102.0 },
  { id: "karimata", ko: "카리마타 해협", en: "Karimata Strait", lat: -2.8, lng: 109.5 },
  { id: "sunda", ko: "순다 해협", en: "Sunda Strait", lat: -5.5, lng: 105.0, choke: true },
  { id: "java-sea", ko: "자바해", en: "Java Sea", lat: -5.0, lng: 111.5 },
  { id: "lombok", ko: "롬복 해협", en: "Lombok Strait", lat: -8.6, lng: 115.8, choke: true },
  { id: "makassar", ko: "마카사르 해협", en: "Makassar Strait", lat: -2.5, lng: 118.0 },
  { id: "flores", ko: "플로레스해", en: "Flores Sea", lat: -7.5, lng: 122.5 },
  { id: "timor", ko: "티모르해", en: "Timor Sea", lat: -12.5, lng: 127.5 },
  { id: "australia-nw", ko: "호주 북서 앞바다", en: "Northwest Australia", lat: -19.5, lng: 115.5 },
  { id: "australia-w", ko: "호주 서부 앞바다", en: "Western Australia", lat: -33.0, lng: 110.0 },
  { id: "australia-w-n", ko: "호주 서북 앞바다", en: "Off northwestern Australia", lat: -24.0, lng: 110.0 },
  { id: "bight", ko: "대호주만", en: "Great Australian Bight", lat: -35.5, lng: 118.0 },
  { id: "south-aus", ko: "사우스오스트레일리아 앞바다", en: "South Australia", lat: -36.5, lng: 137.5 },
  { id: "australia-s", ko: "호주 남부 앞바다", en: "Southern Australia", lat: -36.0, lng: 132.0 },
  { id: "bass", ko: "배스 해협", en: "Bass Strait", lat: -40.0, lng: 145.0, choke: true },
  { id: "sydney-off", ko: "시드니 앞바다", en: "Off Sydney", lat: -34.0, lng: 154.0 },
  { id: "brisbane-off", ko: "브리즈번 앞바다", en: "Off Brisbane", lat: -27.0, lng: 155.5 },
  { id: "nz-n", ko: "뉴질랜드 북부 앞바다", en: "Off northern New Zealand", lat: -36.0, lng: 176.0 },
  { id: "south-china", ko: "남중국해", en: "South China Sea", lat: 10.0, lng: 111.0 },
  { id: "sc-n", ko: "남중국해 북부", en: "Northern South China Sea", lat: 16.5, lng: 118.0 },
  { id: "sulu", ko: "술루해", en: "Sulu Sea", lat: 8.0, lng: 120.5 },
  { id: "celebes", ko: "술라웨시해", en: "Celebes Sea", lat: 4.0, lng: 124.0 },
  { id: "philippine-sea", ko: "필리핀해", en: "Philippine Sea", lat: 16.0, lng: 128.0 },
  { id: "hong-kong-sea", ko: "홍콩 앞바다", en: "Off Hong Kong", lat: 20.5, lng: 114.5 },
  { id: "pearl-river", ko: "주장 삼각주 앞바다", en: "Pearl River estuary", lat: 21.8, lng: 114.3 },
  { id: "sc-east", ko: "남중국해 동부", en: "Eastern South China Sea", lat: 14.0, lng: 117.0 },
  { id: "luzon", ko: "루손 해협", en: "Luzon Strait", lat: 19.0, lng: 119.5 },
  { id: "taiwan-strait", ko: "대만 해협", en: "Taiwan Strait", lat: 24.0, lng: 119.5, choke: true },
  { id: "taiwan-n", ko: "대만 북부 앞바다", en: "North of Taiwan", lat: 25.6, lng: 122.0 },
  { id: "taiwan-e", ko: "대만 동부 앞바다", en: "East of Taiwan", lat: 23.5, lng: 122.5 },
  { id: "ecs", ko: "동중국해", en: "East China Sea", lat: 27.0, lng: 123.5 },
  { id: "yellow-sea", ko: "황해", en: "Yellow Sea", lat: 36.0, lng: 123.5 },
  { id: "bohai", ko: "보하이해", en: "Bohai Sea", lat: 39.0, lng: 121.5 },
  { id: "korea-strait", ko: "대한해협", en: "Korea Strait", lat: 34.0, lng: 129.0, choke: true },
  { id: "korea-east", ko: "동해 중부", en: "Central East Sea", lat: 36.0, lng: 130.5 },
  { id: "japan-sea-c", ko: "동해 북부", en: "Northern East Sea", lat: 39.0, lng: 134.0 },
  { id: "japan-sea-n", ko: "일본해 서북부", en: "NW Sea of Japan", lat: 42.5, lng: 136.5 },
  { id: "tsugaru", ko: "쓰가루 해협", en: "Tsugaru Strait", lat: 41.6, lng: 141.8, choke: true },
  { id: "japan-s", ko: "일본 남부 앞바다", en: "Off southern Japan", lat: 31.5, lng: 135.5 },
  { id: "japan-e", ko: "일본 동부 태평양", en: "Off eastern Japan", lat: 35.0, lng: 143.0 },

  // 태평양
  { id: "pacific-nw", ko: "북서태평양", en: "Northwest Pacific", lat: 45.0, lng: 160.0 },
  { id: "dateline-n", ko: "북태평양 날짜변경선", en: "North Pacific near dateline", lat: 40.0, lng: 185.0 },
  { id: "pacific-n", ko: "북태평양 동부", en: "Eastern North Pacific", lat: 35.0, lng: 215.0 },
  { id: "hawaii-off", ko: "하와이 앞바다", en: "Off Hawaii", lat: 20.0, lng: 203.0 },
  { id: "pacific-c", ko: "중부 태평양", en: "Central Pacific", lat: 2.0, lng: 200.0 },
  { id: "tahiti-off", ko: "타히티 앞바다", en: "Off Tahiti", lat: -18.0, lng: 211.0 },
  { id: "us-west-n", ko: "미국 북서 연안 앞바다", en: "Off Pacific Northwest", lat: 46.0, lng: 233.0 },
  { id: "dateline-s", ko: "남태평양 날짜변경선", en: "South Pacific near dateline", lat: -25.0, lng: 178.0 },
  { id: "pacific-s", ko: "남태평양 동부", en: "Eastern South Pacific", lat: -20.0, lng: 215.0 },

  // 아메리카
  { id: "florida", ko: "플로리다 해협", en: "Straits of Florida", lat: 25.0, lng: -80.5, choke: true },
  { id: "windward", ko: "윈드워드 해협", en: "Windward Passage", lat: 20.0, lng: -73.5, choke: true },
  { id: "caribbean-e", ko: "카리브해 동부", en: "Eastern Caribbean", lat: 17.5, lng: -65.5 },
  { id: "caribbean-c", ko: "카리브해 중부", en: "Central Caribbean", lat: 15.0, lng: -74.0 },
  { id: "yucatan", ko: "유카탄 해협", en: "Yucatan Channel", lat: 21.5, lng: -86.0, choke: true },
  { id: "caribbean-w", ko: "카리브해 서부", en: "Western Caribbean", lat: 11.0, lng: -77.0 },
  { id: "panama-n", ko: "파나마 운하 카리브쪽", en: "Caribbean end of Panama Canal", lat: 9.6, lng: -79.9 },
  { id: "panama-s", ko: "파나마 운하 태평양쪽", en: "Pacific end of Panama Canal", lat: 8.0, lng: -79.6 },
  { id: "pacific-panama", ko: "파나마 앞바다 태평양", en: "Off Pacific Panama", lat: 4.0, lng: -83.0 },
  { id: "mexico-pacific", ko: "멕시코 태평양 연안", en: "Off Mexico Pacific", lat: 17.0, lng: -107.0 },
  { id: "us-west-s", ko: "미국 남서 연안 앞바다", en: "Off Southern California", lat: 32.0, lng: -123.0 },
  { id: "gulf-mexico", ko: "멕시코만", en: "Gulf of Mexico", lat: 24.5, lng: -89.5 },
  { id: "galveston", ko: "갤버스턴 앞바다", en: "Off Galveston", lat: 28.5, lng: -94.3 },
  { id: "mississippi", ko: "미시시피 하구", en: "Mississippi Delta", lat: 28.5, lng: -89.2 },
  { id: "us-east-s", ko: "미국 남동 연안", en: "Off Southeast US", lat: 31.5, lng: -78.5 },
  { id: "us-east-mid", ko: "미국 중부 동해안", en: "Off Mid-Atlantic US", lat: 37.5, lng: -73.5 },
  { id: "ny", ko: "뉴욕 앞바다", en: "Off New York", lat: 39.5, lng: -72.5 },
  { id: "atl-brazil", ko: "브라질 동부 앞바다", en: "Off eastern Brazil", lat: -22.0, lng: -37.0 },
  { id: "santos-off", ko: "산투스 앞바다", en: "Off Santos", lat: -25.5, lng: -46.0 },
  { id: "brazil-s", ko: "브라질 남부 앞바다", en: "Off southern Brazil", lat: -30.5, lng: -49.5 },
  { id: "laplata", ko: "라플라타 하구", en: "Río de la Plata", lat: -36.0, lng: -54.0 },
  { id: "amazon-off", ko: "아마존 하구 앞바다", en: "Off Amazon", lat: 0.0, lng: -41.0 },
  { id: "brazil-ne", ko: "브라질 북동 연안", en: "Off northeast Brazil", lat: -7.0, lng: -33.5 },
  { id: "pacific-sa", ko: "페루 앞바다", en: "Off Peru", lat: -12.0, lng: -82.0 },
  { id: "chile", ko: "칠레 앞바다", en: "Off Chile", lat: -33.5, lng: -74.0 },
];

const NODE: Record<string, SeaNode> = Object.fromEntries(SEA_NODES.map((n) => [n.id, n]));

export function seaNode(id: string): SeaNode | undefined {
  return NODE[id];
}

/** 바다만 지나는 간선(방향 없음). 항구는 PORT_CATALOG의 gateway로 이 망에 붙는다. */
export const SEA_EDGES: readonly (readonly [string, string])[] = [
  // 북대서양·유럽
  ["atl-n", "channel-w"],
  ["atl-n", "scotland-n"],
  ["norwegian-sea", "norway-w"],
  ["norway-w", "norway-n"],
  ["atl-n", "lisbon-off"],
  ["atl-n", "us-east-mid"],
  ["channel-w", "channel"],
  ["channel", "dover"],
  ["dover", "north-sea-s"],
  ["north-sea-s", "german-bight"],
  ["north-sea-s", "north-sea-c"],
  ["north-sea-c", "north-sea-n"],
  ["north-sea-c", "german-bight"],
  ["north-sea-n", "scotland-n"],
  ["north-sea-n", "skagerrak"],
  ["north-sea-n", "norwegian-sea"],
  ["skagerrak", "kattegat"],
  ["kattegat", "baltic-w"],
  ["baltic-w", "baltic-c"],
  ["baltic-c", "gulf-finland"],
  ["lisbon-off", "gibraltar"],
  ["lisbon-off", "biscay"],
  ["biscay", "channel-w"],
  ["biscay", "atl-n"],

  // 지중해·흑해
  ["gibraltar", "med-w"],
  ["med-w", "ligurian"],
  ["med-w", "med-c"],
  ["ligurian", "tyrrhenian"],
  ["tyrrhenian", "med-c"],
  ["med-c", "ionian"],
  ["ionian", "otranto"],
  ["otranto", "adriatic"],
  ["ionian", "med-e"],
  ["med-e", "levant"],
  ["med-e", "aegean"],
  ["levant", "port-said"],
  ["aegean", "dardanelles"],
  ["dardanelles", "marmara"],
  ["marmara", "bosphorus"],
  ["bosphorus", "black-sea-w"],
  ["black-sea-w", "black-sea-c"],
  ["black-sea-c", "black-sea-e"],
  ["black-sea-e", "crimea-e"],
  ["crimea-e", "kerch"],
  ["kerch", "azov"],

  // 수에즈·홍해
  ["port-said", "suez"],
  ["suez", "suez-gulf"],
  ["suez-gulf", "red-sea-n"],
  ["red-sea-n", "red-sea-c"],
  ["red-sea-c", "red-sea-s"],
  ["red-sea-s", "bab"],
  ["bab", "aden"],
  ["aden", "arabian-gulf"],
  ["aden", "horn"],
  ["horn", "somali-e"],
  ["somali-e", "east-africa"],

  // 아라비아해·페르시아만
  ["arabian-gulf", "arabian-c"],
  ["arabian-gulf", "salalah-off"],
  ["arabian-c", "salalah-off"],
  ["arabian-c", "indian-n"],
  ["arabian-c", "oman"],
  ["arabian-gulf", "arabian-ne"],
  ["arabian-ne", "oman"],
  ["oman", "hormuz-e"],
  ["hormuz-e", "hormuz-w"],
  ["hormuz-w", "gulf-mid"],
  ["gulf-mid", "gulf-n"],

  // 인도양·아프리카
  ["indian-n", "indian-c"],
  ["indian-c", "indian-s"],
  ["indian-c", "sri-lanka-s"],
  ["sri-lanka-s", "arabian-gulf"],
  ["sri-lanka-s", "bay-bengal"],
  ["bay-bengal", "bay-bengal-n"],
  ["sri-lanka-s", "malacca-w"],
  ["indian-s", "madagascar-s"],
  ["madagascar-s", "moz-channel"],
  ["madagascar-s", "agulhas"],
  ["moz-channel", "durban"],
  ["moz-channel", "east-africa"],
  ["durban", "agulhas"],
  ["agulhas", "cape"],
  ["cape", "atl-africa-s"],
  ["atl-africa-s", "gulf-guinea"],
  ["gulf-guinea", "abidjan-off"],
  ["abidjan-off", "freetown"],
  ["freetown", "dakar"],
  ["dakar", "atl-canary"],
  ["atl-canary", "gibraltar"],
  ["atl-canary", "atl-n"],
  ["indian-c", "australia-w"],
  ["australia-w", "bight"],
  ["bight", "australia-s"],
  ["australia-s", "south-aus"],
  ["south-aus", "bass"],
  ["australia-w", "australia-w-n"],
  ["australia-w-n", "australia-nw"],
  ["australia-nw", "timor"],
  ["indian-s", "sunda"],

  // 동남아·동아시아
  ["malacca-w", "malacca"],
  ["malacca", "malacca-s"],
  ["malacca-s", "singapore"],
  ["singapore", "natuna"],
  ["singapore", "karimata"],
  ["natuna", "karimata"],
  ["sunda", "java-sea"],
  ["gulf-thailand", "natuna"],
  ["natuna", "south-china"],
  ["karimata", "java-sea"],
  ["java-sea", "lombok"],
  ["lombok", "flores"],
  ["java-sea", "makassar"],
  ["makassar", "flores"],
  ["flores", "timor"],
  ["south-china", "hong-kong-sea"],
  ["south-china", "sc-east"],
  ["south-china", "sc-n"],
  ["sc-n", "sc-east"],
  ["sc-n", "sulu"],
  ["sulu", "sc-east"],
  ["sulu", "celebes"],
  ["sulu", "philippine-sea"],
  ["celebes", "makassar"],
  ["philippine-sea", "taiwan-e"],
  ["philippine-sea", "japan-e"],
  ["hong-kong-sea", "pearl-river"],
  ["sc-east", "luzon"],
  ["sc-east", "taiwan-e"],
  ["luzon", "taiwan-e"],
  ["taiwan-strait", "taiwan-n"],
  ["taiwan-n", "taiwan-e"],
  ["taiwan-strait", "ecs"],
  ["taiwan-strait", "south-china"],
  ["taiwan-e", "ecs"],
  ["ecs", "yellow-sea"],
  ["ecs", "korea-strait"],
  ["yellow-sea", "bohai"],
  ["yellow-sea", "korea-strait"],
  ["korea-strait", "korea-east"],
  ["korea-strait", "japan-sea-c"],
  ["korea-east", "japan-sea-c"],
  ["japan-sea-c", "japan-sea-n"],
  ["japan-sea-n", "tsugaru"],
  ["tsugaru", "japan-e"],
  ["korea-strait", "japan-s"],
  ["japan-s", "ecs"],
  ["japan-s", "japan-e"],
  ["japan-e", "pacific-nw"],
  ["japan-e", "taiwan-e"],

  // 태평양·오세아니아
  ["pacific-nw", "dateline-n"],
  ["dateline-n", "pacific-n"],
  ["dateline-n", "hawaii-off"],
  ["pacific-n", "hawaii-off"],
  ["hawaii-off", "pacific-c"],
  ["hawaii-off", "philippine-sea"],
  ["pacific-c", "pacific-s"],
  ["pacific-c", "dateline-s"],
  ["tahiti-off", "pacific-c"],
  ["tahiti-off", "pacific-s"],
  ["pacific-n", "us-west-n"],
  ["us-west-n", "us-west-s"],
  ["us-west-s", "pacific-n"],
  ["dateline-s", "pacific-s"],
  ["dateline-s", "nz-n"],
  ["dateline-s", "brisbane-off"],
  ["pacific-s", "chile"],
  ["nz-n", "sydney-off"],
  ["sydney-off", "brisbane-off"],
  ["sydney-off", "bass"],

  // 아메리카
  ["us-west-s", "mexico-pacific"],
  ["ny", "us-east-mid"],
  ["ny", "us-east-s"],
  ["us-east-mid", "us-east-s"],
  ["us-east-s", "florida"],
  ["florida", "gulf-mexico"],
  ["florida", "windward"],
  ["gulf-mexico", "galveston"],
  ["gulf-mexico", "mississippi"],
  ["gulf-mexico", "yucatan"],
  ["yucatan", "caribbean-w"],
  ["windward", "caribbean-c"],
  ["caribbean-e", "caribbean-c"],
  ["caribbean-c", "caribbean-w"],
  ["caribbean-w", "panama-n"],
  ["panama-n", "panama-s"],
  ["panama-s", "pacific-panama"],
  ["mexico-pacific", "pacific-panama"],
  ["pacific-panama", "pacific-sa"],
  ["pacific-sa", "chile"],
  ["amazon-off", "caribbean-e"],
  ["amazon-off", "brazil-ne"],
  ["brazil-ne", "atl-brazil"],
  ["atl-brazil", "santos-off"],
  ["atl-brazil", "atl-africa-s"],
  ["santos-off", "brazil-s"],
  ["brazil-s", "laplata"],
];

/** 위경도 두 점 사이 거리(해리) */
const R_NM = 3440.065;
const rad = (d: number) => (d * Math.PI) / 180;

export function distanceNm(a: LL, b: LL): number {
  const h =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.min(1, Math.sqrt(h)));
}

type Edge = { to: string; nm: number };
const ADJ: Record<string, Edge[]> = {};
for (const [a, b] of SEA_EDGES) {
  const na = NODE[a];
  const nb = NODE[b];
  if (!na || !nb) throw new Error(`seaRoutes: unknown edge ${a}-${b}`);
  const nm = distanceNm([na.lat, na.lng], [nb.lat, nb.lng]);
  (ADJ[a] ??= []).push({ to: b, nm });
  (ADJ[b] ??= []).push({ to: a, nm });
}

/** 노드 A→B 최단 바다 경로(노드 id 배열). 길목 이름을 결과에 쓰려고 노드 경로를 남긴다. */
export function shortestSeaNodePath(
  fromId: string,
  toId: string,
  blocked?: ReadonlySet<string>,
): string[] | null {
  if (!NODE[fromId] || !NODE[toId]) return null;
  if (blocked?.has(fromId) || blocked?.has(toId)) return null;
  if (fromId === toId) return [fromId];
  const target = NODE[toId]!;
  const open = new Set<string>([fromId]);
  const came = new Map<string, string>();
  const g = new Map<string, number>([[fromId, 0]]);
  const f = new Map<string, number>([[fromId, 0]]);

  while (open.size > 0) {
    let cur: string | null = null;
    let best = Infinity;
    for (const id of open) {
      const v = f.get(id) ?? Infinity;
      if (v < best) {
        best = v;
        cur = id;
      }
    }
    if (!cur) break;
    if (cur === toId) {
      const out = [cur];
      while (came.has(out[0]!)) out.unshift(came.get(out[0]!)!);
      return out;
    }
    open.delete(cur);
    for (const e of ADJ[cur] ?? []) {
      if (blocked?.has(e.to)) continue;
      const ng = (g.get(cur) ?? Infinity) + e.nm;
      if (ng >= (g.get(e.to) ?? Infinity)) continue;
      const t = NODE[e.to]!;
      came.set(e.to, cur);
      g.set(e.to, ng);
      f.set(e.to, ng + distanceNm([t.lat, t.lng], [target.lat, target.lng]));
      open.add(e.to);
    }
  }
  return null;
}

/**
 * 두 점을 잇는 선이 육지를 지나지 않는지 (1° 격자, 끝점 근처는 항구 좌표라 건너뜀)
 */
export function segmentStaysWet(a: LL, b: LL): boolean {
  const samples = Math.max(6, Math.min(40, Math.ceil(distanceNm(a, b) / 60)));
  for (let i = 1; i < samples; i += 1) {
    const t = i / samples;
    const lat = a[0] + (b[0] - a[0]) * t;
    const lng = a[1] + (b[1] - a[1]) * t;
    if (isLandLngLat(lng, lat)) return false;
  }
  return true;
}

type LLp = { lat: number; lng: number };
const legCache = new Map<string, LL[]>();

/**
 * 항구 좌표 → 길목 노드. 곧은 선이 육지를 스치면 바다만 따라 우회한다.
 *
 * 우회도 실패하면 기본은 null — 육지를 가로지르는 선을 항로로 그리지 않는다(내륙·호수 항구).
 * 다만 손수 고른 항구의 길목은 `allowLandFallback`으로 예전처럼 직선을 남긴다. 1° 격자가
 * 좁은 만을 육지로 칠하는 곳(핀란드만 동쪽 끝의 상트페테르부르크 등)에서 그 항구의
 * 항로가 통째로 사라지는 것을 막기 위해서다.
 */
export function legToNode(port: LL, nodeId: string, opts: { allowLandFallback?: boolean } = {}): LL[] | null {
  const key = `${port[0].toFixed(3)},${port[1].toFixed(3)}>${nodeId}${opts.allowLandFallback ? "!" : ""}`;
  const hit = legCache.get(key);
  if (hit) return hit;
  const n = NODE[nodeId];
  if (!n) return null;
  const target: LL = [n.lat, n.lng];
  let out: LL[];
  if (segmentStaysWet(port, target)) {
    out = [port, target];
  } else {
    const routed = routeOceanWaypoints([
      { lat: port[0], lng: port[1] } satisfies LLp,
      { lat: n.lat, lng: n.lng } satisfies LLp,
    ]);
    // 우회 결과가 노드에 닿아야 항로로 쓴다 — 도중에 끊겼거나 비면 이을 수 없는 항구다
    const last = routed[routed.length - 1];
    if (routed.length < 2 || !last || distanceNm([last.lat, last.lng], target) > 5) {
      if (!opts.allowLandFallback) return null;
      out = [port, target];
    } else {
      out = routed.map((p) => [p.lat, p.lng] as LL);
    }
  }
  if (legCache.size > 400) legCache.clear();
  legCache.set(key, out);
  return out;
}

export type SeaPortPoint = { lat: number; lng: number; gateway?: string | null };

/**
 * 가까운 길목 노드 후보를 거리순으로. 항구에서 가장 가까운 노드가 반도·섬 건너편에
 * 있을 수 있어서, 이어 보기를 여러 후보로 해 본다.
 */
function nearestNodes(p: SeaPortPoint, count: number): Array<{ id: string; nm: number }> {
  const all = SEA_NODES.map((n) => ({ id: n.id, nm: distanceNm([p.lat, p.lng], [n.lat, n.lng]) }));
  all.sort((a, b) => a.nm - b.nm);
  return all.slice(0, count);
}

export type GatewayOptions = {
  /** 이어 볼 가까운 후보 수 (기본 4) */
  candidates?: number;
};

/**
 * 항구가 망에 붙을 길목을 고른다.
 *  ① 지정된 gateway가 있으면 그대로 (손수 고른 164개 항구)
 *  ② 호수·카스피해처럼 대양과 끊긴 물은 null
 *  ③ 가까운 노드부터 차례대로, 항구에서 바다로 이어지는 길이 있는지 본다
 *  ④ 다 실패하면 null — 육로로만 닿는 항구다
 *
 * 1° 격자에서 항구 바로 얕은 물이 육지로 찍히는 일이 흔해서, 곧은 선만 보고는 고를 수 없다.
 * 그 대신 실제로 이어 보는 편(legToNode, A* 우회)이 정확하다.
 */
export function gatewayForPoint(p: SeaPortPoint, opts: GatewayOptions = {}): string | null {
  if (p.gateway && NODE[p.gateway]) return p.gateway;
  if (!isSeaConnected(p.lat, p.lng, SEA_NODES)) return null;
  const candidates = nearestNodes(p, opts.candidates ?? 4);
  for (const c of candidates) {
    if (legToNode([p.lat, p.lng], c.id)) return c.id;
  }
  return null;
}

/**
 * 화면에서 고를 수 있는 항구인지 — 검색 결과마다 불리므로 A* 없이 빠르게 본다.
 * 1° 격자에서 항구가 대양과 이어진 물에 닿는지만 본다(호수·카스피해·내륙 하천은 제외).
 * 실제 항로 연결은 항로를 계산할 때 다시 판단한다.
 */
export function isOnSeaNetwork(lat: number, lng: number): boolean {
  return isSeaConnected(lat, lng, SEA_NODES);
}


export type SeaPathLeg = {
  /** "port"는 항구 자체, 그 밖은 seaRoutes 노드 id */
  a: string;
  b: string;
  points: LL[];
};

export type SeaPath = {
  /** 항구 → 항구 전체 점열 [lat, lng] — 날짜변경선을 넘으면 경도가 180을 넘어 이어진다 */
  points: LL[];
  /** 구간별 점열 (항구→길목, 길목→길목, 길목→항구) */
  legs: SeaPathLeg[];
  /** 지나는 길목 노드 (해협·운하만) */
  via: SeaNode[];
  /** 거쳐 간 노드 id 전체 */
  nodeIds: string[];
};

function unwrap(points: LL[]): LL[] {
  const out: LL[] = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (!prev) {
      out.push(p);
      continue;
    }
    const lng = p[1] + Math.round((prev[1] - p[1]) / 360) * 360;
    out.push([p[0], lng]);
  }
  return out;
}

function dedupe(points: LL[]): LL[] {
  const out: LL[] = [];
  for (const p of points) {
    const prev = out[out.length - 1];
    if (prev && distanceNm(prev, p) < 0.5) continue;
    out.push(p);
  }
  return out;
}

/**
 * 두 항구를 곧게, 혹은 바다만 따라 바로 잇는다. 못 이으면 null.
 *
 * 항구 좌표 자체가 1° 육지 칸에 찍히는 일이 흔해서, 바다 우회는 항구에서 조금
 * 떨어진 물칸에서 시작해 조금 못 미쳐 끝난다. 그 틈(최대 120해리)은 항구와 이어 준다 —
 * 그렇지 않으면 남아공·보르네오 같은 연안 항구의 곧은 항로가 통째로 버려진다.
 */
function directLeg(from: SeaPortPoint, to: SeaPortPoint): LL[] | null {
  const a: LL = [from.lat, from.lng];
  const b: LL = [to.lat, to.lng];
  const gcd = distanceNm(a, b);
  if (segmentStaysWet(a, b)) return [a, b];

  const routed = routeOceanWaypoints([{ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }]);
  if (routed.length < 2) return null;
  const first = routed[0]!;
  const last = routed[routed.length - 1]!;
  if (distanceNm([first.lat, first.lng], a) > 120) return null;
  if (distanceNm([last.lat, last.lng], b) > 120) return null;

  const points: LL[] = [a, ...routed.map((p) => [p.lat, p.lng] as LL), b];
  // 중간이 끊긴 채 짧아진 체인은 걸러 낸다 — 바다 항로가 대권보다 짧을 수는 없다
  const len = pathLengthNm(points);
  if (len < gcd * 0.98) return null;
  return points;
}

/** 점열의 길이(해리) */
function pathLengthNm(points: readonly LL[]): number {
  let sum = 0;
  for (let i = 0; i < points.length - 1; i += 1) sum += distanceNm(points[i]!, points[i + 1]!);
  return sum;
}

/** 항로가 스치는 길목 노드 — 점열 순서대로, 45해리 안에 든 것만 */
function nodesNearPath(points: readonly LL[], nm = 45): string[] {
  const out: string[] = [];
  for (const p of points) {
    let best: { id: string; nm: number } | null = null;
    for (const n of SEA_NODES) {
      const d = distanceNm(p, [n.lat, n.lng]);
      if (!best || d < best.nm) best = { id: n.id, nm: d };
    }
    if (best && best.nm <= nm && !out.includes(best.id)) out.push(best.id);
  }
  return out;
}

/** 짧은 구간은 노드 망을 돌아가지 말고 바다로 곧장 잇는 쪽이 정확하다 */
const MAX_DIRECT_NM = 1500;
const DIRECT_RATIO = 1.4;

function directRoute(from: SeaPortPoint, to: SeaPortPoint): SeaPath | null {
  const direct = directLeg(from, to);
  if (!direct) return null;
  const points = unwrap(dedupe(direct));
  const near = nodesNearPath(points);
  return {
    points,
    legs: [{ a: "port", b: "port", points }],
    via: near.map((id) => NODE[id]!).filter((n) => n.choke),
    nodeIds: near,
  };
}

/** 두 항구(좌표)를 바다만 따라 잇는다. 망에 붙지 못하면 null. */
export function planSeaPath(
  from: SeaPortPoint,
  to: SeaPortPoint,
  opts?: { blocked?: ReadonlySet<string> | readonly string[] },
): SeaPath | null {
  const a = gatewayForPoint(from);
  const b = gatewayForPoint(to);
  if (!a || !b) return null;
  const blocked = opts?.blocked
    ? opts.blocked instanceof Set
      ? opts.blocked
      : new Set(opts.blocked)
    : undefined;
  if (blocked?.has(a) || blocked?.has(b)) return null;
  const nodePath = shortestSeaNodePath(a, b, blocked);
  if (!nodePath) return null;

  const head = legToNode([from.lat, from.lng], a, { allowLandFallback: Boolean(from.gateway && NODE[from.gateway]) });
  const tail = legToNode([to.lat, to.lng], b, { allowLandFallback: Boolean(to.gateway && NODE[to.gateway]) });
  if (!head || !tail) return null;

  // 같은 길목에 붙는 두 항구 — 노드까지 갔다 오지 말고 곧창 잇는다 (같은 만·연안)
  if (a === b) {
    const direct = directLeg(from, to);
    if (direct) {
      const points = unwrap(dedupe(direct));
      return { points, legs: [{ a: "port", b: "port", points }], via: [], nodeIds: [a] };
    }
  }

  const legs: SeaPathLeg[] = [{ a: "port", b: a, points: head }];
  for (let i = 1; i < nodePath.length; i += 1) {
    const prev = NODE[nodePath[i - 1]!]!;
    const cur = NODE[nodePath[i]!]!;
    legs.push({ a: prev.id, b: cur.id, points: [[prev.lat, prev.lng], [cur.lat, cur.lng]] });
  }
  legs.push({ a: b, b: "port", points: [...tail].reverse() });

  // 노드 망을 거치느라 곧창 거리보다 크게 돌아가는 경우(같은 바다의 가까운 두 항구)는
  // 바다로 곧장 이어 본다. 곧은 선이 바다로 이어지는 경우에는 거리와 상관없이 그 선을 쓴다.
  // 다만 노드 항로가 해협·운하를 지난다면 곧장 잇지 않는다 — 구간별 위험도는 길목 단위로
  // 매기므로, 길목을 건너뛰면 위험 표시가 통째로 사라진다.
  // 우회로(희망봉·순다)를 지을 때도 길목을 피해야 하므로 곧장 잇기를 쓰지 않는다.
  const crossesChoke = nodePath.some((id) => NODE[id]?.choke);
  const gcd = distanceNm([from.lat, from.lng], [to.lat, to.lng]);
  if (!blocked && !crossesChoke) {
    const straight = segmentStaysWet([from.lat, from.lng], [to.lat, to.lng]);
    if (straight) {
      const route = directRoute(from, to);
      if (route) return route;
    } else if (gcd <= MAX_DIRECT_NM) {
      const nodeLen = legs.reduce((sum, l) => sum + pathLengthNm(l.points), 0);
      if (nodeLen > gcd * DIRECT_RATIO) {
        const route = directRoute(from, to);
        if (route && pathLengthNm(route.points) < nodeLen) return route;
      }
    }
  }

  const flat: LL[] = [];
  for (const leg of legs) flat.push(...leg.points);
  const points = unwrap(dedupe(flat));
  if (points.length < 2) return null;

  // 경도 언랩 결과를 구간 점열에도 맞춘다 (마지막 점의 경도를 기준으로 앞에서부터)
  for (const leg of legs) leg.points = unwrap(leg.points);

  const via = nodePath
    .map((id) => NODE[id]!)
    .filter((n) => n.choke && n.id !== a && n.id !== b);
  return { points, legs, via, nodeIds: nodePath };
}

/** 항로 점열 위의 중간 지점(거리 기준). 지도 중심 이동에 쓴다. */
export function routeMidpoint(points: readonly LL[]): { lat: number; lng: number } {
  if (points.length === 0) return { lat: 0, lng: 0 };
  if (points.length === 1) return { lat: points[0]![0], lng: points[0]![1] };
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) total += distanceNm(points[i]!, points[i + 1]!);
  let target = total / 2;
  for (let i = 0; i < points.length - 1; i += 1) {
    const seg = distanceNm(points[i]!, points[i + 1]!);
    if (target <= seg && seg > 0) {
      const t = target / seg;
      return {
        lat: points[i]![0] + (points[i + 1]![0] - points[i]![0]) * t,
        lng: points[i]![1] + (points[i + 1]![1] - points[i]![1]) * t,
      };
    }
    target -= seg;
  }
  const last = points[points.length - 1]!;
  return { lat: last[0], lng: last[1] };
}
