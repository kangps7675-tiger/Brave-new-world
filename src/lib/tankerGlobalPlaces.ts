/**
 * 전역 급유기·VIP 집결 클러스터에 붙이는 지명표.
 *
 * 감지 범위를 정하는 목록이 아니다 — 감지는 좌표 거리로만 한다(tankerVipSurge.ts).
 * 여기 있는 점들은 클러스터 중심에서 가장 가까운 넓은 지역 이름을 결정적으로 고르는 데만 쓴다.
 * 외부 지오코딩 API 호출은 0건이고, 어느 점과도 가깝지 않으면 위경도를 그대로 쓴다.
 */

export type TankerClusterPlace = {
  id: string;
  name: { ko: string; en: string };
  lat: number;
  lng: number;
};

/** 지역 중심 어림값 — 정확한 행정 경계가 아니라 넓은 지명(육지·해역)을 부르기 위한 표다. */
export const TANKER_CLUSTER_PLACES: readonly TankerClusterPlace[] = [
  // 북아메리카
  { id: "us-northeast", name: { ko: "미국 북동부", en: "US Northeast" }, lat: 42.0, lng: -75.0 },
  { id: "us-southeast", name: { ko: "미국 남동부·플로리다", en: "US Southeast / Florida" }, lat: 30.5, lng: -83.5 },
  { id: "us-midwest", name: { ko: "미국 중서부", en: "US Midwest" }, lat: 41.5, lng: -89.0 },
  { id: "us-great-plains", name: { ko: "미국 대평원", en: "US Great Plains" }, lat: 39.0, lng: -100.0 },
  { id: "us-south-central", name: { ko: "미국 남부·텍사스", en: "US South / Texas" }, lat: 31.5, lng: -97.5 },
  { id: "us-southwest", name: { ko: "미국 남서부", en: "US Southwest" }, lat: 34.0, lng: -112.0 },
  { id: "us-west", name: { ko: "미국 서부", en: "US West" }, lat: 40.0, lng: -119.0 },
  { id: "us-pacific-northwest", name: { ko: "미국 북서부", en: "US Pacific Northwest" }, lat: 46.0, lng: -121.0 },
  { id: "alaska", name: { ko: "알래스카", en: "Alaska" }, lat: 64.0, lng: -150.0 },
  { id: "hawaii", name: { ko: "하와이", en: "Hawaii" }, lat: 20.5, lng: -157.0 },
  { id: "gulf-alaska", name: { ko: "알래스카만", en: "Gulf of Alaska" }, lat: 55.0, lng: -145.0 },
  { id: "canada-east", name: { ko: "캐나다 동부", en: "Eastern Canada" }, lat: 50.0, lng: -75.0 },
  { id: "canada-west", name: { ko: "캐나다 서부", en: "Western Canada" }, lat: 55.0, lng: -115.0 },
  { id: "canada-arctic", name: { ko: "캐나다 북극권", en: "Canadian Arctic" }, lat: 70.0, lng: -100.0 },
  { id: "mexico", name: { ko: "멕시코", en: "Mexico" }, lat: 23.0, lng: -102.0 },
  { id: "gulf-mexico", name: { ko: "멕시코만", en: "Gulf of Mexico" }, lat: 25.0, lng: -90.0 },
  { id: "caribbean", name: { ko: "카리브해", en: "Caribbean Sea" }, lat: 16.0, lng: -74.0 },
  { id: "central-america", name: { ko: "중앙아메리카", en: "Central America" }, lat: 13.0, lng: -86.0 },
  // 남아메리카·대서양
  { id: "south-america-north", name: { ko: "남미 북부", en: "Northern South America" }, lat: 6.0, lng: -66.0 },
  { id: "south-america-west", name: { ko: "남미 서부", en: "Western South America" }, lat: -12.0, lng: -75.0 },
  { id: "south-america-east", name: { ko: "남미 동부·브라질", en: "Eastern South America / Brazil" }, lat: -12.0, lng: -45.0 },
  { id: "south-america-south", name: { ko: "남미 남부", en: "Southern South America" }, lat: -33.0, lng: -65.0 },
  { id: "tropical-atlantic", name: { ko: "열대 대서양", en: "Tropical Atlantic" }, lat: 5.0, lng: -30.0 },
  { id: "south-atlantic", name: { ko: "남대서양", en: "South Atlantic" }, lat: -30.0, lng: -20.0 },
  { id: "north-atlantic-west", name: { ko: "북대서양 서부", en: "Western North Atlantic" }, lat: 35.0, lng: -55.0 },
  { id: "north-atlantic-central", name: { ko: "북대서양 중부", en: "Central North Atlantic" }, lat: 40.0, lng: -35.0 },
  { id: "north-atlantic-east", name: { ko: "북대서양 동부", en: "Eastern North Atlantic" }, lat: 45.0, lng: -20.0 },
  // 유럽·북극
  { id: "uk-ireland", name: { ko: "영국·아일랜드", en: "UK / Ireland" }, lat: 54.0, lng: -3.0 },
  { id: "north-sea", name: { ko: "북해", en: "North Sea" }, lat: 56.0, lng: 3.0 },
  { id: "france-lowcountries", name: { ko: "프랑스·베네룩스", en: "France / Low Countries" }, lat: 48.5, lng: 3.0 },
  { id: "iberia", name: { ko: "이베리아반도", en: "Iberian Peninsula" }, lat: 40.0, lng: -4.0 },
  { id: "central-europe", name: { ko: "중부 유럽", en: "Central Europe" }, lat: 49.5, lng: 12.0 },
  { id: "italy", name: { ko: "이탈리아·중지중해", en: "Italy / Central Mediterranean" }, lat: 42.5, lng: 12.5 },
  { id: "western-med", name: { ko: "서지중해", en: "Western Mediterranean" }, lat: 38.0, lng: 5.0 },
  { id: "scandinavia", name: { ko: "스칸디나비아", en: "Scandinavia" }, lat: 62.0, lng: 15.0 },
  { id: "baltic", name: { ko: "발트해", en: "Baltic Sea" }, lat: 57.5, lng: 20.0 },
  { id: "balkans", name: { ko: "발칸반도", en: "Balkans" }, lat: 44.0, lng: 20.0 },
  { id: "aegean", name: { ko: "에게해·그리스", en: "Aegean / Greece" }, lat: 38.0, lng: 25.0 },
  { id: "norwegian-sea", name: { ko: "노르웨이해", en: "Norwegian Sea" }, lat: 66.0, lng: 2.0 },
  { id: "iceland", name: { ko: "아이슬란드·그린란드해", en: "Iceland / Greenland Sea" }, lat: 66.0, lng: -22.0 },
  { id: "greenland", name: { ko: "그린란드", en: "Greenland" }, lat: 72.0, lng: -42.0 },
  { id: "barents", name: { ko: "바렌츠해", en: "Barents Sea" }, lat: 73.0, lng: 35.0 },
  { id: "arctic-ocean", name: { ko: "북극해", en: "Arctic Ocean" }, lat: 84.0, lng: -30.0 },
  // 러시아·중앙아시아
  { id: "russia-northwest", name: { ko: "러시아 북서부·콜라", en: "Northwestern Russia / Kola" }, lat: 66.0, lng: 38.0 },
  { id: "russia-west", name: { ko: "러시아 서부", en: "Western Russia" }, lat: 56.0, lng: 40.0 },
  { id: "russia-south", name: { ko: "러시아 남부", en: "Southern Russia" }, lat: 48.0, lng: 42.0 },
  { id: "kazakhstan-central-asia", name: { ko: "카자흐스탄·중앙아시아", en: "Kazakhstan / Central Asia" }, lat: 46.0, lng: 62.0 },
  { id: "ural", name: { ko: "우랄", en: "Urals" }, lat: 58.0, lng: 60.0 },
  { id: "siberia-west", name: { ko: "시베리아 서부", en: "Western Siberia" }, lat: 59.0, lng: 78.0 },
  { id: "siberia", name: { ko: "시베리아", en: "Siberia" }, lat: 62.0, lng: 105.0 },
  { id: "russia-far-east", name: { ko: "러시아 극동", en: "Russian Far East" }, lat: 52.0, lng: 132.0 },
  { id: "kamchatka", name: { ko: "캄차카·오호츠크해", en: "Kamchatka / Sea of Okhotsk" }, lat: 56.0, lng: 155.0 },
  { id: "chukotka-bering", name: { ko: "추코트카·베링해", en: "Chukotka / Bering Sea" }, lat: 64.0, lng: 177.0 },
  // 중동·캅카스
  { id: "turkiye", name: { ko: "튀르키예", en: "Türkiye" }, lat: 39.0, lng: 35.0 },
  { id: "caucasus", name: { ko: "캅카스", en: "Caucasus" }, lat: 42.5, lng: 44.0 },
  { id: "levant", name: { ko: "레반트", en: "Levant" }, lat: 33.0, lng: 36.5 },
  { id: "mesopotamia", name: { ko: "이라크·시리아", en: "Iraq / Syria" }, lat: 34.0, lng: 42.0 },
  { id: "iran", name: { ko: "이란", en: "Iran" }, lat: 33.0, lng: 53.0 },
  { id: "caspian", name: { ko: "카스피해", en: "Caspian Sea" }, lat: 41.0, lng: 51.0 },
  { id: "arabia", name: { ko: "아라비아반도", en: "Arabian Peninsula" }, lat: 23.0, lng: 45.0 },
  { id: "yemen-oman", name: { ko: "예멘·오만", en: "Yemen / Oman" }, lat: 17.0, lng: 49.0 },
  // 아프리카·인도양
  { id: "north-africa", name: { ko: "북아프리카", en: "North Africa" }, lat: 29.0, lng: 10.0 },
  { id: "sahel", name: { ko: "사헬", en: "Sahel" }, lat: 15.0, lng: 5.0 },
  { id: "west-africa", name: { ko: "서아프리카", en: "West Africa" }, lat: 9.0, lng: -5.0 },
  { id: "gulf-guinea", name: { ko: "기니만", en: "Gulf of Guinea" }, lat: 1.0, lng: 3.0 },
  { id: "central-africa", name: { ko: "중앙아프리카", en: "Central Africa" }, lat: -2.0, lng: 20.0 },
  { id: "horn-africa", name: { ko: "아프리카의 뿔", en: "Horn of Africa" }, lat: 8.0, lng: 45.0 },
  { id: "east-africa", name: { ko: "동아프리카", en: "East Africa" }, lat: 0.0, lng: 37.0 },
  { id: "southern-africa", name: { ko: "남아프리카", en: "Southern Africa" }, lat: -26.0, lng: 24.0 },
  { id: "madagascar", name: { ko: "마다가스카르·모잠비크해협", en: "Madagascar / Mozambique Channel" }, lat: -18.0, lng: 45.0 },
  { id: "arabian-sea", name: { ko: "아라비아해", en: "Arabian Sea" }, lat: 17.0, lng: 63.0 },
  { id: "bay-bengal", name: { ko: "벵골만", en: "Bay of Bengal" }, lat: 15.0, lng: 88.0 },
  { id: "indian-ocean-west", name: { ko: "서인도양", en: "Western Indian Ocean" }, lat: -10.0, lng: 55.0 },
  { id: "indian-ocean", name: { ko: "인도양", en: "Indian Ocean" }, lat: -15.0, lng: 78.0 },
  { id: "indian-ocean-south", name: { ko: "남인도양", en: "Southern Indian Ocean" }, lat: -35.0, lng: 80.0 },
  // 아시아
  { id: "pakistan", name: { ko: "파키스탄", en: "Pakistan" }, lat: 30.0, lng: 69.0 },
  { id: "india", name: { ko: "인도", en: "India" }, lat: 22.0, lng: 79.0 },
  { id: "himalaya", name: { ko: "히말라야·티베트", en: "Himalaya / Tibet" }, lat: 33.0, lng: 88.0 },
  { id: "xinjiang", name: { ko: "신장·중국 서부", en: "Xinjiang / Western China" }, lat: 40.0, lng: 85.0 },
  { id: "mongolia", name: { ko: "몽골", en: "Mongolia" }, lat: 46.0, lng: 103.0 },
  { id: "china-north", name: { ko: "중국 북부", en: "Northern China" }, lat: 38.0, lng: 114.0 },
  { id: "china-east", name: { ko: "중국 동부", en: "Eastern China" }, lat: 30.0, lng: 115.0 },
  { id: "china-south", name: { ko: "중국 남부", en: "Southern China" }, lat: 24.0, lng: 108.0 },
  { id: "china-northeast", name: { ko: "중국 동북부", en: "Northeast China" }, lat: 44.0, lng: 126.0 },
  { id: "korea", name: { ko: "한반도", en: "Korean Peninsula" }, lat: 37.5, lng: 127.5 },
  { id: "japan", name: { ko: "일본", en: "Japan" }, lat: 36.0, lng: 138.0 },
  { id: "sea-of-japan", name: { ko: "동해", en: "Sea of Japan" }, lat: 39.0, lng: 135.0 },
  { id: "east-china-sea", name: { ko: "동중국해", en: "East China Sea" }, lat: 29.0, lng: 125.0 },
  { id: "taiwan-strait", name: { ko: "대만해협", en: "Taiwan Strait" }, lat: 24.0, lng: 119.5 },
  { id: "south-china-sea", name: { ko: "남중국해", en: "South China Sea" }, lat: 15.0, lng: 114.0 },
  { id: "philippines", name: { ko: "필리핀", en: "Philippines" }, lat: 12.0, lng: 122.0 },
  { id: "philippine-sea", name: { ko: "필리핀해", en: "Philippine Sea" }, lat: 16.0, lng: 130.0 },
  { id: "indochina", name: { ko: "인도차이나", en: "Indochina" }, lat: 15.0, lng: 105.0 },
  { id: "malacca", name: { ko: "말라카해협·수마트라", en: "Malacca Strait / Sumatra" }, lat: 2.0, lng: 100.0 },
  { id: "indonesia", name: { ko: "인도네시아", en: "Indonesia" }, lat: -3.0, lng: 118.0 },
  // 오세아니아·태평양
  { id: "new-guinea", name: { ko: "뉴기니", en: "New Guinea" }, lat: -4.0, lng: 140.0 },
  { id: "solomon", name: { ko: "솔로몬해", en: "Solomon Sea" }, lat: -8.0, lng: 160.0 },
  { id: "australia-north", name: { ko: "호주 북부", en: "Northern Australia" }, lat: -18.0, lng: 132.0 },
  { id: "australia-west", name: { ko: "호주 서부", en: "Western Australia" }, lat: -26.0, lng: 120.0 },
  { id: "australia-east", name: { ko: "호주 동부", en: "Eastern Australia" }, lat: -30.0, lng: 148.0 },
  { id: "australia-south", name: { ko: "호주 남부", en: "Southern Australia" }, lat: -34.0, lng: 138.0 },
  { id: "tasman", name: { ko: "태즈먼해·뉴질랜드", en: "Tasman Sea / New Zealand" }, lat: -40.0, lng: 165.0 },
  { id: "north-pacific-west", name: { ko: "북서태평양", en: "Northwestern Pacific" }, lat: 35.0, lng: 155.0 },
  { id: "north-pacific-central", name: { ko: "북태평양", en: "North Pacific" }, lat: 35.0, lng: -170.0 },
  { id: "north-pacific-east", name: { ko: "북동태평양", en: "Northeastern Pacific" }, lat: 40.0, lng: -140.0 },
  { id: "tropical-pacific", name: { ko: "열대 태평양", en: "Tropical Pacific" }, lat: 5.0, lng: -150.0 },
  { id: "south-pacific-west", name: { ko: "남서태평양", en: "Southwestern Pacific" }, lat: -20.0, lng: 175.0 },
  { id: "south-pacific", name: { ko: "남태평양", en: "South Pacific" }, lat: -25.0, lng: -130.0 },
];

/** 지명표와 가장 가까운 점이 이보다 멀면 이름 대신 위경도를 쓴다. */
export const TANKER_CLUSTER_PLACE_MAX_KM = 3500;

const EARTH_RADIUS_KM = 6371;

/** 두 위경도 사이 대권 거리(km) */
export function greatCircleKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const lat1 = a.lat * toRad;
  const lat2 = b.lat * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 위경도를 사람이 읽는 꼴로 — 북위 30.5° · 서경 84.0° (en: 30.5°N, 84.0°W) */
export function formatCoordinateLabel(lat: number, lng: number, en: boolean): string {
  const latAbs = Math.abs(lat).toFixed(1);
  const lngAbs = Math.abs(lng).toFixed(1);
  if (en) {
    return `${latAbs}°${lat >= 0 ? "N" : "S"}, ${lngAbs}°${lng >= 0 ? "E" : "W"}`;
  }
  return `${lat >= 0 ? "북위" : "남위"} ${latAbs}° · ${lng >= 0 ? "동경" : "서경"} ${lngAbs}°`;
}

/**
 * 좌표에서 결정적으로 지역 이름을 고른다. 가장 가까운 지명표 점을 쓰고,
 * 그 점도 기준 거리 밖이면 위경도 표기로 돌아간다. 외부 호출 없음.
 */
export function nearestTankerClusterPlace(
  lat: number,
  lng: number,
): { id: string; name: { ko: string; en: string } } | null {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  let best: TankerClusterPlace | null = null;
  let bestKm = Number.POSITIVE_INFINITY;
  for (const place of TANKER_CLUSTER_PLACES) {
    const km = greatCircleKm({ lat, lng }, place);
    if (km < bestKm) {
      bestKm = km;
      best = place;
    }
  }
  if (!best || bestKm > TANKER_CLUSTER_PLACE_MAX_KM) return null;
  return { id: best.id, name: best.name };
}
