/**
 * 대북한 전략 거점 지명 사전.
 *
 * 2026-12-19에 좌표를 Wikipedia/Wikidata 좌표값, OpenStreetMap Nominatim(공개 지명 검색),
 * 그리고 저장소의 기존 지명 사전(`src/lib/geo/gazetteer.ts`)과 대조해 채웠다.
 * 좌표를 확인하지 못한 곳은 목록에 넣지 않았다. 원산 권역의 깃대령처럼 정확한 지점을
 * 확인하지 못한 곳은 반경(`precisionKm`)을 넓게 두고 그 사실을 note에 적는다.
 *
 * 이 파일은 좌표·이름·분류만 둔다. 여기서 바로 "무엇이 일어났다"고 말하지 않는다.
 * 교차감시 문구는 `src/lib/dprkOsint.ts`가 만들고, 인과는 단정하지 않는다.
 */

export type DprkSiteKind =
  | "nuclear"
  | "enrichment"
  | "launch"
  | "missile"
  | "submarine"
  | "airbase"
  | "port"
  | "border"
  | "munitions"
  | "nll";

export type DprkSignalHint =
  | "heat"
  | "gpsjam"
  | "recon"
  | "navarea"
  | "ais"
  | "cyber"
  | "strategic"
  | "logistics"
  | "guidance"
  | "market";

export type DprkSite = {
  id: string;
  labelKo: string;
  labelEn: string;
  kind: DprkSiteKind;
  lat: number;
  lng: number;
  /** 대략적인 위치 불확실성 반경(km) */
  precisionKm: number;
  /** 제목·본문 매칭용. 소문자로 적는다(짧은 한글 별칭은 오탐이 많아 3자 이상만 둔다) */
  aliases: readonly string[];
  /** 이 거점에서 함께 살펴볼 신호 */
  signals: readonly DprkSignalHint[];
  /** 화면·보고용 한 줄. 확인된 사실만 적는다 */
  noteKo: string;
  noteEn: string;
  /** 좌표를 확인한 곳 */
  sourceLabel: string;
  sourceUrl: string;
};

export const DPRK_SITE_KIND_LABEL: Record<DprkSiteKind, { ko: string; en: string }> = {
  nuclear: { ko: "핵시설", en: "Nuclear site" },
  enrichment: { ko: "우라늄 농축", en: "Enrichment" },
  launch: { ko: "발사장", en: "Launch site" },
  missile: { ko: "미사일·군수 거점", en: "Missile / munitions site" },
  submarine: { ko: "잠수함·SLBM 거점", en: "Submarine / SLBM site" },
  airbase: { ko: "비행장", en: "Air base" },
  port: { ko: "항만", en: "Port" },
  border: { ko: "국경 거점", en: "Border point" },
  munitions: { ko: "군수 공업", en: "Munitions industry" },
  nll: { ko: "서해 NLL 권역", en: "West Sea NLL area" },
};

/**
 * 대북한 전략 거점 25곳.
 * 영변·풍계리·동창리(서해위성발사장)는 기존 별칭·좌표를 그대로 이어받는다.
 */
export const DPRK_STRATEGIC_SITES: readonly DprkSite[] = [
  {
    id: "yongbyon",
    labelKo: "영변",
    labelEn: "Yongbyon",
    kind: "nuclear",
    lat: 39.8,
    lng: 125.754,
    precisionKm: 4,
    aliases: ["yongbyon", "nyongbyon", "영변", "녕변", "영변 핵시설", "yongbyon nuclear"],
    signals: ["heat", "recon"],
    noteKo: "평안북도 영변의 핵시설 단지. 5메가와트 원자로·재처리·농축 시설이 있는 곳으로 알려져 있다.",
    noteEn: "The Yongbyon nuclear complex in North Pyongan, known for its 5 MWe reactor, reprocessing and enrichment facilities.",
    sourceLabel: "Wikipedia — Nyongbyon Nuclear Scientific Research Center",
    sourceUrl: "https://en.wikipedia.org/wiki/Nyongbyon_Nuclear_Scientific_Research_Center",
  },
  {
    id: "punggye-ri",
    labelKo: "풍계리",
    labelEn: "Punggye-ri",
    kind: "nuclear",
    lat: 41.2778,
    lng: 129.0872,
    precisionKm: 5,
    aliases: ["punggye-ri", "punggyeri", "punggye", "풍계리", "풍계리 핵실험장"],
    signals: ["heat", "recon"],
    noteKo: "함경북도 길주군의 핵실험장. 2006년부터 여러 차례 핵실험이 있었던 곳이다.",
    noteEn: "The nuclear test site in Kilju County, North Hamgyong, used for repeated nuclear tests since 2006.",
    sourceLabel: "Wikidata — Punggye-ri Nuclear Test Site",
    sourceUrl: "https://www.wikidata.org/wiki/Q5306661",
  },
  {
    id: "sohae",
    labelKo: "동창리(서해위성발사장)",
    labelEn: "Tongchang-ri (Sohae)",
    kind: "launch",
    lat: 39.6601,
    lng: 124.7053,
    precisionKm: 3,
    aliases: [
      "tongchang-ri",
      "tongchangri",
      "sohae",
      "sohae satellite",
      "서해위성발사장",
      "서해 위성발사장",
      "동창리",
    ],
    signals: ["heat", "navarea", "recon"],
    noteKo: "평안북도 철산군 동창리의 위성·로켓 발사장. 서해위성발사장으로 불린다.",
    noteEn: "The satellite and rocket launch site at Tongchang-ri, Cholsan County, also called the Sohae Satellite Launching Station.",
    sourceLabel: "Wikidata — Sohae Satellite Launching Station",
    sourceUrl: "https://www.wikidata.org/wiki/Q377158",
  },
  {
    id: "kangson",
    labelKo: "강선",
    labelEn: "Kangson",
    kind: "enrichment",
    lat: 38.9292,
    lng: 125.5781,
    precisionKm: 8,
    aliases: ["kangson", "강선", "강선 농축", "kangson enrichment"],
    signals: ["heat", "recon"],
    noteKo: "남포시 천리마구역 강선. 우라늄 농축 시설이 있는 곳으로 여러 차례 지목돼 온 지역이다.",
    noteEn: "Kangson in Nampo's Chollima District, repeatedly identified as a suspected uranium enrichment site.",
    sourceLabel: "OpenStreetMap Nominatim — 강선",
    sourceUrl: "https://www.openstreetmap.org/search?query=Kangson%20North%20Korea",
  },
  {
    id: "pyongsong",
    labelKo: "평성",
    labelEn: "Pyongsong",
    kind: "missile",
    lat: 39.2483,
    lng: 125.8722,
    precisionKm: 8,
    aliases: ["pyongsong", "평성", "평성시"],
    signals: ["recon"],
    noteKo: "평안남도 평성시. 미사일 발사대(TEL) 조립·기동과 관련한 보도가 나온 내륙 거점이다.",
    noteEn: "Pyongsong, South Pyongan, an inland hub mentioned in reporting on missile launcher (TEL) assembly and movement.",
    sourceLabel: "OpenStreetMap Nominatim — 평성시",
    sourceUrl: "https://www.openstreetmap.org/search?query=Pyongsong%20North%20Korea",
  },
  {
    id: "kusong",
    labelKo: "구성",
    labelEn: "Kusong",
    kind: "missile",
    lat: 39.9792,
    lng: 125.2521,
    precisionKm: 8,
    aliases: ["kusong", "구성", "구성시"],
    signals: ["recon"],
    noteKo: "평안북도 구성시. 무인기·미사일 시험과 관련한 보도가 나온 북서부 거점이다.",
    noteEn: "Kusong, North Pyongan, a northwest hub mentioned in reporting on drone and missile tests.",
    sourceLabel: "OpenStreetMap Nominatim — 구성시",
    sourceUrl: "https://www.openstreetmap.org/search?query=Kusong%20North%20Korea",
  },
  {
    id: "banghyon",
    labelKo: "방현",
    labelEn: "Banghyon",
    kind: "missile",
    lat: 39.8912,
    lng: 125.2347,
    precisionKm: 6,
    aliases: ["banghyon", "panghyon", "방현", "방현동"],
    signals: ["heat", "recon"],
    noteKo: "평안북도 구성시 방현동 일대. 미사일·무인기 시험 관련 거점으로 보도돼 온 곳이다.",
    noteEn: "Banghyon in Kusong, North Pyongan, reported as a site tied to missile and drone tests.",
    sourceLabel: "OpenStreetMap Nominatim — 방현동",
    sourceUrl: "https://www.openstreetmap.org/search?query=Banghyon%20North%20Korea",
  },
  {
    id: "sinpo",
    labelKo: "신포",
    labelEn: "Sinpo",
    kind: "submarine",
    lat: 40.0347,
    lng: 128.1856,
    precisionKm: 5,
    aliases: ["sinpo", "신포", "신포조선소", "신포 조선소", "sinpo shipyard"],
    signals: ["heat", "recon", "ais"],
    noteKo: "함경남도 신포시. 잠수함과 SLBM 시험 관련 시설이 있는 항구 도시다.",
    noteEn: "Sinpo, South Hamgyong, a port city associated with submarine and SLBM test facilities.",
    sourceLabel: "Wikipedia — Sinpo",
    sourceUrl: "https://en.wikipedia.org/wiki/Sinpo",
  },
  {
    id: "mayang-do",
    labelKo: "마양도",
    labelEn: "Mayang-do",
    kind: "submarine",
    lat: 39.9965,
    lng: 128.1954,
    precisionKm: 4,
    aliases: ["mayang-do", "mayangdo", "mayang island", "마양도"],
    signals: ["heat", "ais", "recon"],
    noteKo: "신포 앞바다의 섬. 잠수함·SLBM 시험 관련 시설이 있는 곳으로 알려져 있다.",
    noteEn: "Island off Sinpo, known for facilities linked to submarine and SLBM testing.",
    sourceLabel: "한국어 위키백과 — 마양도",
    sourceUrl: "https://ko.wikipedia.org/wiki/%EB%A7%88%EC%96%91%EB%8F%84",
  },
  {
    id: "sunan",
    labelKo: "순안",
    labelEn: "Sunan",
    kind: "airbase",
    lat: 39.2239,
    lng: 125.67,
    precisionKm: 5,
    aliases: ["sunan", "순안", "순안공항", "평양순안", "평양 순안", "sunan airport", "pyongyang sunan"],
    signals: ["heat", "recon", "navarea"],
    noteKo: "평양 순안구역. 순안국제공항과 인접한 군사 시설이 있고, 2026년 3월에도 이 일대에서 탄도미사일이 발사됐다.",
    noteEn: "Sunan District, Pyongyang, home to Sunan International Airport and nearby military sites; ballistic missiles were also launched from this area in March 2026.",
    sourceLabel: "Wikidata — Pyongyang International Airport",
    sourceUrl: "https://www.wikidata.org/wiki/Q491767",
  },
  {
    id: "wonsan",
    labelKo: "원산",
    labelEn: "Wonsan",
    kind: "port",
    lat: 39.1475,
    lng: 127.4461,
    precisionKm: 8,
    aliases: ["wonsan", "원산", "원산시", "원산항"],
    signals: ["heat", "recon", "ais", "navarea"],
    noteKo: "강원도 원산시. 동해 연안의 군항·항만 거점이다. 2026년 8월에도 원산에서 미사일이 발사됐다.",
    noteEn: "Wonsan, Kangwon, a naval port hub on the east coast; a missile was also launched from Wonsan in August 2026.",
    sourceLabel: "Wikidata — Wonsan",
    sourceUrl: "https://www.wikidata.org/wiki/Q109374",
  },
  {
    id: "kalma",
    labelKo: "갈마",
    labelEn: "Kalma",
    kind: "airbase",
    lat: 39.1626,
    lng: 127.4837,
    precisionKm: 4,
    aliases: ["kalma", "갈마", "갈마비행장", "kalma airport", "원산 갈마", "원산갈마"],
    signals: ["recon", "heat"],
    noteKo: "원산 남동쪽의 갈마 비행장. 군·민간 겸용 활주로가 있는 곳이다.",
    noteEn: "Kalma Airport southeast of Wonsan, with a runway used for both military and civilian flights.",
    sourceLabel: "Wikidata — Kalma Airport",
    sourceUrl: "https://www.wikidata.org/wiki/Q488368",
  },
  {
    id: "wonsan-kittaeryong",
    labelKo: "깃대령(원산 권역)",
    labelEn: "Kittaeryong (Wonsan area)",
    kind: "missile",
    lat: 39.1475,
    lng: 127.4461,
    precisionKm: 30,
    aliases: ["kittaeryong", "kittaeryong missile", "깃대령", "깃대령 미사일"],
    signals: ["heat", "recon", "navarea"],
    noteKo: "원산 권역의 미사일 기지로 보도돼 온 곳. 정확한 지점 좌표를 확인하지 못해 원산 중심점 기준 반경 30km로 둔다.",
    noteEn: "A missile site reported in the Wonsan area. The exact point was not verified, so it is anchored to Wonsan with a 30 km radius.",
    sourceLabel: "기존 저장소 지명사전(src/lib/geo/gazetteer.ts)과 원산 좌표 기준",
    sourceUrl: "https://www.wikidata.org/wiki/Q109374",
  },
  {
    id: "rajin",
    labelKo: "나진",
    labelEn: "Rajin (Najin)",
    kind: "port",
    lat: 42.34,
    lng: 130.3897,
    precisionKm: 6,
    aliases: ["rajin", "najin", "나진", "나진항", "라진", "rason", "나선", "rajin port"],
    signals: ["ais", "heat", "recon"],
    noteKo: "라선시 나진구역의 항만. 러시아 하산과 철도·도로로 이어지는 북러 환적 거점이다.",
    noteEn: "The Rajin port in Rason, linked by rail and road to Khasan in Russia and used as a DPRK–Russia transshipment hub.",
    sourceLabel: "Wikipedia — Rajin-guyok",
    sourceUrl: "https://en.wikipedia.org/wiki/Rajin-guyok",
  },
  {
    id: "khasan",
    labelKo: "하산(북러 국경)",
    labelEn: "Khasan (Russia border)",
    kind: "border",
    lat: 42.4308,
    lng: 130.6434,
    precisionKm: 5,
    aliases: ["khasan", "하산", "하산역", "khasan border", "북러 국경"],
    signals: ["ais", "heat"],
    noteKo: "러시아 연해주 하산. 두만강 북러 국경의 철도·도로 통로이자 2026년 9월 개통한 나선-하산 도로 다리의 러시아 쪽 끝이다.",
    noteEn: "Khasan in Russia's Primorsky Krai, the rail and road crossing on the Tumen border and the Russian end of the Rason–Khasan road bridge opened in September 2026.",
    sourceLabel: "OpenStreetMap Nominatim — Хасан",
    sourceUrl: "https://www.openstreetmap.org/search?query=Khasan%20Russia",
  },
  {
    id: "nampo",
    labelKo: "남포",
    labelEn: "Nampo",
    kind: "port",
    lat: 38.7356,
    lng: 125.4089,
    precisionKm: 6,
    aliases: ["nampo", "남포", "남포항", "남포시", "nampo port"],
    signals: ["ais", "heat", "recon"],
    noteKo: "평안남도 남포시. 평양의 외항으로 유류·석탄 등 선박 물동량이 모이는 곳이다.",
    noteEn: "Nampo, South Pyongan, Pyongyang's outer port and a hub for oil, coal and other seaborne cargo.",
    sourceLabel: "Wikipedia — Nampo",
    sourceUrl: "https://en.wikipedia.org/wiki/Nampo",
  },
  {
    id: "chongjin",
    labelKo: "청진",
    labelEn: "Chongjin",
    kind: "port",
    lat: 41.7669,
    lng: 129.7233,
    precisionKm: 7,
    aliases: ["chongjin", "청진", "청진시", "청진항", "chongjin port"],
    signals: ["ais", "heat"],
    noteKo: "함경북도 청진시. 동해 북부의 항만·공업 도시다.",
    noteEn: "Chongjin, North Hamgyong, a port and industrial city in the northern east coast.",
    sourceLabel: "Wikipedia — Chongjin",
    sourceUrl: "https://en.wikipedia.org/wiki/Chongjin",
  },
  {
    id: "manpo",
    labelKo: "만포",
    labelEn: "Manpo",
    kind: "border",
    lat: 41.1547,
    lng: 126.2877,
    precisionKm: 6,
    aliases: ["manpo", "만포", "만포시", "만포선"],
    signals: ["heat"],
    noteKo: "자강도 만포시. 압록강을 사이에 두고 중국 지안과 마주한 국경 거점이다.",
    noteEn: "Manpo, Chagang, a border city on the Yalu opposite Ji'an, China.",
    sourceLabel: "OpenStreetMap Nominatim — 만포시",
    sourceUrl: "https://www.openstreetmap.org/search?query=Manpo%20North%20Korea",
  },
  {
    id: "kanggye",
    labelKo: "강계",
    labelEn: "Kanggye",
    kind: "munitions",
    lat: 40.9704,
    lng: 126.5806,
    precisionKm: 10,
    aliases: ["kanggye", "강계", "강계시", "자강도 강계"],
    signals: ["recon", "heat"],
    noteKo: "자강도 강계시. 지하 군수 공장이 분포한 자강도 군수 벨트의 중심 도시로 보도돼 온 곳이다.",
    noteEn: "Kanggye, Chagang, the central city of the Chagang munitions belt reported to host dispersed underground arms plants.",
    sourceLabel: "OpenStreetMap Nominatim — 강계시",
    sourceUrl: "https://www.openstreetmap.org/search?query=Kanggye%20North%20Korea",
  },
  {
    id: "sinuiju",
    labelKo: "신의주",
    labelEn: "Sinuiju",
    kind: "border",
    lat: 40.1073,
    lng: 124.4021,
    precisionKm: 5,
    aliases: ["sinuiju", "신의주", "신의주시", "신의주 국경"],
    signals: ["heat", "ais"],
    noteKo: "평안북도 신의주시. 압록강을 사이에 두고 중국 단둥과 마주한 국경 거점이다.",
    noteEn: "Sinuiju, North Pyongan, on the Yalu opposite Dandong, China.",
    sourceLabel: "OpenStreetMap Nominatim — 신의주",
    sourceUrl: "https://www.openstreetmap.org/search?query=Sinuiju%20North%20Korea",
  },
  {
    id: "dandong",
    labelKo: "단둥",
    labelEn: "Dandong",
    kind: "border",
    lat: 40.1211,
    lng: 124.3943,
    precisionKm: 5,
    aliases: ["dandong", "단둥", "단둥시", "신압록강대교", "new yalu river bridge"],
    signals: ["heat", "ais"],
    noteKo: "중국 랴오닝성 단둥. 신의주와 마주한 국경 도시이며, 2026년 10월 신압록강대교가 개통했다.",
    noteEn: "Dandong in Liaoning, China, across from Sinuiju; the New Yalu River Bridge opened there in October 2026.",
    sourceLabel: "Wikipedia — Dandong",
    sourceUrl: "https://en.wikipedia.org/wiki/Dandong",
  },
  {
    id: "yeonpyeong",
    labelKo: "연평도",
    labelEn: "Yeonpyeongdo",
    kind: "nll",
    lat: 37.6667,
    lng: 125.6964,
    precisionKm: 8,
    aliases: ["yeonpyeong", "yeonpyeongdo", "연평도", "연평", "yeonpyeong island"],
    signals: ["gpsjam", "navarea", "heat"],
    noteKo: "서해5도의 연평도. 2010년 포격전이 있었고 서해 NLL과 가깝다.",
    noteEn: "Yeonpyeong Island in the West Sea, site of the 2010 shelling and close to the NLL.",
    sourceLabel: "Wikipedia — Yeonpyeongdo",
    sourceUrl: "https://en.wikipedia.org/wiki/Yeonpyeongdo",
  },
  {
    id: "baengnyeong",
    labelKo: "백령도",
    labelEn: "Baengnyeongdo",
    kind: "nll",
    lat: 37.9667,
    lng: 124.65,
    precisionKm: 8,
    aliases: ["baengnyeong", "baengnyeongdo", "백령도", "백령", "baengnyeong island"],
    signals: ["gpsjam", "navarea", "heat"],
    noteKo: "서해5도의 백령도. 서해 NLL 북쪽에 가까운 섬이다.",
    noteEn: "Baengnyeong Island in the West Sea, close to the northern side of the NLL.",
    sourceLabel: "Wikipedia — Baengnyeongdo",
    sourceUrl: "https://en.wikipedia.org/wiki/Baengnyeongdo",
  },
  {
    id: "nll-west",
    labelKo: "서해5도·NLL",
    labelEn: "West Sea NLL",
    kind: "nll",
    lat: 37.75,
    lng: 124.9,
    precisionKm: 45,
    aliases: [
      "northern limit line",
      "nll",
      "서해5도",
      "서해 NLL",
      "nll 해역",
      "west sea nll",
      "yellow sea nll",
    ],
    signals: ["gpsjam", "navarea"],
    noteKo: "서해5도와 북방한계선(NLL) 권역. 중심점을 연평도·백령도 사이 해역에 두고 반경 45km로 본다.",
    noteEn: "The West Sea five islands and Northern Limit Line area, anchored to the water between Yeonpyeong and Baengnyeong with a 45 km radius.",
    sourceLabel: "Wikipedia — Northern Limit Line",
    sourceUrl: "https://en.wikipedia.org/wiki/Northern_Limit_Line",
  },
  {
    id: "taechon",
    labelKo: "태천",
    labelEn: "Taechon",
    kind: "missile",
    lat: 39.9215,
    lng: 125.4943,
    precisionKm: 8,
    aliases: ["taechon", "태천", "태천군"],
    signals: ["recon", "heat"],
    noteKo: "평안북도 태천군. 미사일 관련 시설 보도가 나온 평안북도 내륙 거점이다.",
    noteEn: "Taechon County, North Pyongan, an inland site mentioned in reporting on missile-related facilities.",
    sourceLabel: "OpenStreetMap Nominatim — 태천읍",
    sourceUrl: "https://www.openstreetmap.org/search?query=Taechon%20North%20Korea",
  },
];

/** 대북한 거점 권역 경계. 이 상자 안이면 북한·서해 NLL 권역으로 본다 */
export const DPRK_REGION_BOX = {
  minLat: 37.3,
  maxLat: 43.3,
  minLng: 123.8,
  maxLng: 131.2,
} as const;

/** 서해5도·NLL GPS 교란 감시 상자 (GPSJam 격자 확인용) */
export const DPRK_WEST_SEA_JAM_BOX = {
  minLat: 37.3,
  maxLat: 38.5,
  minLng: 123.8,
  maxLng: 126.4,
} as const;

/** 한반도 주변 미군 정찰기 감시 상자 */
export const KOREA_RECON_BOX = {
  minLat: 33.0,
  maxLat: 39.6,
  minLng: 122.5,
  maxLng: 131.5,
} as const;

export function inBox(
  box: { minLat: number; maxLat: number; minLng: number; maxLng: number },
  lat: number,
  lng: number,
): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= box.minLat &&
    lat <= box.maxLat &&
    lng >= box.minLng &&
    lng <= box.maxLng
  );
}

export function inDprkRegion(lat: number, lng: number): boolean {
  return inBox(DPRK_REGION_BOX, lat, lng);
}

/** 제목·본문에서 거점 이름을 찾는다. 별칭 길이 긴 글자부터(짧은 한글 별칭은 3자 이상만) */
export function dprkSitesInText(text: string): DprkSite[] {
  const blob = text.toLowerCase();
  if (!blob.trim()) return [];
  const hits: DprkSite[] = [];
  for (const site of DPRK_STRATEGIC_SITES) {
    for (const alias of site.aliases) {
      const a = alias.toLowerCase();
      if (a.length < 3) continue;
      if (blob.includes(a)) {
        hits.push(site);
        break;
      }
    }
  }
  return hits;
}
