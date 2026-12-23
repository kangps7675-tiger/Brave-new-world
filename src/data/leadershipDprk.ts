/**
 * 북한(조선민주주의인민공화국) 당·정·군 조직도와 현직 인물.
 *
 * 2026-12-19에 다음 자료를 서로 대조해 현직·직함을 확인했다. 한 곳에서만 확인된 인물,
 * 확인되지 않은 임기·직함은 넣지 않았다.
 *  - 통일부 북한정보포털 권력기구도(당 제9차 대회 '26.2.19~25, 9기 1차 정치국회의 '26.2.25,
 *    9기 2차 전원회의 '26.6.20~22, 당중앙군사위 제9기 2차 회의 '26.8.29, 최고인민회의 제15기 1차 회의 '26.3.22~23 반영)
 *  - KCNA 당중앙군사위원회 제9기 제2차 회의 보도(2026-08-30): 국방상·군사위원회 인선
 *  - 2026년 12월 김정은 방중 수행단 보도(연합뉴스·뉴시스·Reuters·ISW, 2026-12-01~02): 직함 재확인
 *  - Wikipedia 2026 in North Korea, 각 직위 문서, 나무위키·연합뉴스 인물 기사
 *
 * 취임일을 하루까지 확인하지 못한 자리는 month 단위 `since`와 `sinceDisplayKo/En`을 함께 적는다.
 * 2026년 2월 9차 당대회·9기 1차 전원회의 선거로 현직을 확인한 당·정 요직은 그 선거일(2026-02-23)을
 * `since`로 두고 `sinceDisplay`에 "2026년 2월"로 적는다(임명일 자체가 확인된 사람은 그 날짜를 적었다).
 * 화면과 보고서가 쓰는 배열은 `leadership.ts`가 다른 파일들과 합쳐 내보낸다.
 */
import type { CountryProfile, Leader } from "@/lib/leadership/types";

export const DPRK_COUNTRIES: readonly CountryProfile[] = [
  {
    id: "kp",
    region: "east-asia",
    nameKo: "북한",
    nameEn: "North Korea",
    lineKo:
      "당이 국가와 군을 쥔다. 조선로동당 총비서 김정은이 당·군·국가의 정상에 있고, 정치국 상무위원과 비서국이 당을 운영한다. 2026년 8월 당 중앙군사위원회 회의에서 국방상이 교체됐다.",
    lineEn:
      "The party holds the state and the military. Workers' Party General Secretary Kim Jong Un sits at the top of party, army and state, with the Politburo Presidium and Secretariat running the party. The defense minister was replaced at the Central Military Commission meeting in August 2026.",
    sources: [
      {
        label: "통일부 북한정보포털 권력기구도",
        url: "https://nkinfo.unikorea.go.kr/nkp/pge/ps/ps.do?menuId=PO009",
      },
      {
        label: "Wikipedia — Ministry of National Defence (North Korea)",
        url: "https://en.wikipedia.org/wiki/Ministry_of_National_Defence_(North_Korea)",
      },
      {
        label: "연합뉴스 김정은 방중 수행단 보도(2026-12-01)",
        url: "https://www.yna.co.kr/view/AKR20261201075451504",
      },
      {
        label: "ISW Korean Peninsula Update(2026-12-02)",
        url: "https://understandingwar.org/research/china-taiwan/korean-peninsula-update-december-2-2026/",
      },
      {
        label: "2026 in North Korea (Wikipedia)",
        url: "https://en.wikipedia.org/wiki/2026_in_North_Korea",
      },
    ],
  },
];

export const DPRK_LEADERS: readonly Leader[] = [
  // ── 국가원수 ─────────────────────────────────────────────
  {
    id: "kim-jong-un",
    country: "kp",
    nameKo: "김정은",
    nameEn: "Kim Jong Un",
    titleKo: "조선로동당 총비서·국무위원장",
    titleEn: "Workers' Party General Secretary and President of State Affairs",
    tier: 0,
    reportsTo: null,
    role: "state",
    since: "2012-04-11",
    sinceDisplayKo: "2012년 4월",
    sinceDisplayEn: "April 2012",
    predecessor: {
      nameKo: "김정일",
      nameEn: "Kim Jong Il",
      endedAt: "2011-12-17",
      reasonKo: "사망",
      reasonEn: "death",
    },
    summaryKo:
      "조선로동당 총비서이자 국무위원장, 당 중앙군사위원회 위원장이다. 2026년 2월 당 제9차 대회에서 총비서로 다시 선출됐고, 3월 최고인민회의 제15기 제1차 회의에서 국무위원장에 재선됐다.",
    summaryEn:
      "General Secretary of the Workers' Party, President of the State Affairs Commission and chairman of the party's Central Military Commission. Re-elected general secretary at the 9th Party Congress in February 2026 and president at the Supreme People's Assembly in March 2026.",
    aliases: ["김정은", "김정은 위원장", "Kim Jong Un", "Kim Jong-un", "Kim Jong Un chairman"],
    postKeywords: ["조선로동당 총비서", "국무위원장", "WPK general secretary", "North Korean leader", "김정은 위원장"],
    wikiUrl: "https://en.wikipedia.org/wiki/Kim_Jong_Un",
    update: {
      date: "2026-12-18",
      ko: "9기 3차 확대 전원회의를 주재해 2027년 당·국가 사업 방향을 논의했다.",
      en: "Chaired the third enlarged plenary of the 9th Central Committee to set the direction of party and state work for 2027.",
    },
  },

  // ── 내각 ────────────────────────────────────────────────
  {
    id: "pak-thae-song",
    country: "kp",
    nameKo: "박태성",
    nameEn: "Pak Thae Song",
    titleKo: "내각총리",
    titleEn: "Premier",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "state",
    since: "2024-12-27",
    sinceDisplayKo: "2024년 12월",
    sinceDisplayEn: "December 2024",
    predecessor: {
      nameKo: "김덕훈",
      nameEn: "Kim Tok Hun",
      endedAt: "2024-12-27",
      reasonKo: "교체",
      reasonEn: "replaced",
    },
    summaryKo:
      "내각총리이자 정치국 상무위원, 국무위원회 부위원장이다. 2026년 3월 최고인민회의 제15기 제1차 회의에서 총리로 다시 임명됐다.",
    summaryEn:
      "Premier, Presidium member of the Political Bureau and vice-chairman of the State Affairs Commission. Reappointed premier at the first session of the 15th Supreme People's Assembly in March 2026.",
    aliases: ["박태성", "Pak Thae Song", "Pak Thae-song", "북한 총리"],
    postKeywords: ["내각총리", "북한 총리", "Premier of North Korea"],
    wikiUrl: "https://en.wikipedia.org/wiki/Pak_Thae-song",
  },
  {
    id: "kim-tok-hun",
    country: "kp",
    nameKo: "김덕훈",
    nameEn: "Kim Tok Hun",
    titleKo: "내각 제1부총리",
    titleEn: "First Vice-Premier",
    tier: 1,
    reportsTo: "pak-thae-song",
    role: "economy",
    since: "2024-12-27",
    sinceDisplayKo: "2024년 12월",
    sinceDisplayEn: "December 2024",
    summaryKo:
      "내각 제1부총리이자 정치국 위원, 국무위원이다. 2024년 12월까지 총리를 지냈고, 2026년 3월 제15기 최고인민회의에서 제1부총리로 임명됐다.",
    summaryEn:
      "First Vice-Premier, Politburo member and State Affairs Commission member. Served as premier until December 2024 and was appointed first vice-premier at the 15th Supreme People's Assembly in March 2026.",
    aliases: ["김덕훈", "Kim Tok Hun", "Kim Tok-hun"],
    postKeywords: ["제1부총리", "First Vice-Premier", "북한 제1부총리"],
    wikiUrl: "https://en.wikipedia.org/wiki/Kim_Tok_Hun",
  },

  // ── 당 지도부 ───────────────────────────────────────────
  {
    id: "jo-yong-won",
    country: "kp",
    nameKo: "조용원",
    nameEn: "Jo Yong Won",
    titleKo: "당 조직비서 겸 조직지도부장",
    titleEn: "Party Secretary for Organization and Director of the Organization and Guidance Department",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "state",
    since: "2021-01-10",
    sinceDisplayKo: "2021년 1월",
    sinceDisplayEn: "January 2021",
    summaryKo:
      "당 중앙위원회 정치국 상무위원 겸 비서, 조직지도부장. 고위 인사와 검열, 당 규율을 맡는다.",
    summaryEn:
      "Presidium member and secretary of the Workers' Party Central Committee, and director of the Organization and Guidance Department. Oversees senior appointments, inspections and party discipline.",
    aliases: ["조용원", "Jo Yong Won", "Jo Yong-won", "조용원 비서"],
    postKeywords: ["조직비서", "조직지도부장", "Organization and Guidance Department", "WPK organization secretary"],
    wikiUrl: "https://en.wikipedia.org/wiki/Jo_Yong-won",
  },
  {
    id: "ri-il-hwan",
    country: "kp",
    nameKo: "리일환",
    nameEn: "Ri Il Hwan",
    titleKo: "당 선전선동비서 겸 선전선동부장",
    titleEn: "Party Secretary for Propaganda and Director of the Propaganda and Agitation Department",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "state",
    since: "2021-01-10",
    sinceDisplayKo: "2021년 1월",
    sinceDisplayEn: "January 2021",
    summaryKo:
      "당 중앙위원회 정치국 상무위원 겸 비서, 선전선동부장. 국가체육지도위원회 위원장도 맡는다.",
    summaryEn:
      "Presidium member and secretary of the Workers' Party Central Committee, and director of the Propaganda and Agitation Department. Also chairs the State Sports Guidance Commission.",
    aliases: ["리일환", "Ri Il Hwan", "Ri Il-hwan"],
    postKeywords: ["선전선동비서", "선전선동부장", "Propaganda and Agitation Department"],
  },
  {
    id: "kim-yo-jong",
    country: "kp",
    nameKo: "김여정",
    nameEn: "Kim Yo Jong",
    titleKo: "당 총무부장",
    titleEn: "Director of the General Affairs Department",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "foreign",
    since: "2026-02-23",
    sinceDisplayKo: "2026년 2월",
    sinceDisplayEn: "February 2026",
    summaryKo:
      "조선로동당 중앙위원회 총무부장이자 정치국 후보위원. 2026년 2월 당 제9차 대회에서 부서 책임자로 승진했고, 대외정책을 총괄한다.",
    summaryEn:
      "Director of the Workers' Party Central Committee's General Affairs Department and candidate member of the Political Bureau. Promoted to full department director at the 9th Party Congress in February 2026 and oversees external policy.",
    aliases: ["김여정", "Kim Yo Jong", "Kim Yo-jong"],
    postKeywords: ["총무부장", "김여정 부장", "General Affairs Department"],
    wikiUrl: "https://en.wikipedia.org/wiki/Kim_Yo_Jong",
  },
  {
    id: "kim-song-nam",
    country: "kp",
    nameKo: "김성남",
    nameEn: "Kim Song Nam",
    titleKo: "당 국제비서 겸 국제부장",
    titleEn: "Party Secretary for International Affairs and Director of the International Department",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "foreign",
    since: "2021-01-10",
    sinceDisplayKo: "2021년 1월",
    sinceDisplayEn: "January 2021",
    summaryKo:
      "당 국제비서 겸 국제부장, 정치국 위원, 최고인민회의 외교위원장. 당 대 당 외교를 맡는다.",
    summaryEn:
      "Party secretary and director of the International Department, Politburo member and chairman of the Supreme People's Assembly Foreign Affairs Committee. Handles party-to-party diplomacy.",
    aliases: ["김성남", "Kim Song Nam", "Kim Song-nam"],
    postKeywords: ["국제비서", "국제부장", "International Department", "WPK international secretary"],
  },
  {
    id: "ju-chang-il",
    country: "kp",
    nameKo: "주창일",
    nameEn: "Ju Chang Il",
    titleKo: "당 근로단체비서 겸 근로단체부장",
    titleEn: "Party Secretary for Working Organizations and Director of the Working Organizations Department",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "state",
    since: "2026-02-23",
    sinceDisplayKo: "2026년 2월",
    sinceDisplayEn: "February 2026",
    summaryKo:
      "당 중앙위원회 정치국 위원 겸 비서, 근로단체부장. 청년·직맹·농근맹·여맹 등 대중단체를 지도한다.",
    summaryEn:
      "Politburo member and secretary of the Workers' Party Central Committee, and director of the Working Organizations Department. Oversees mass organizations including the youth, workers', farmers' and women's unions.",
    aliases: ["주창일", "Ju Chang Il", "Ju Chang-il"],
    postKeywords: ["근로단체비서", "근로단체부장", "Working Organizations Department"],
  },
  {
    id: "an-kum-chol",
    country: "kp",
    nameKo: "안금철",
    nameEn: "An Kum Chol",
    titleKo: "당 경제부장",
    titleEn: "Director of the Economic Department",
    tier: 2,
    reportsTo: "kim-jong-un",
    role: "economy",
    since: "2026-02-23",
    sinceDisplayKo: "2026년 2월",
    sinceDisplayEn: "February 2026",
    summaryKo:
      "당 중앙위원회 정치국 위원, 경제부장. 최고인민회의 예산위원회 위원장도 맡는다.",
    summaryEn:
      "Politburo member and director of the Workers' Party Central Committee's Economic Department. Also chairs the Supreme People's Assembly Budget Committee.",
    aliases: ["안금철", "An Kum Chol", "An Kum-chol"],
    postKeywords: ["경제부장", "Economic Department", "예산위원회"],
  },
  {
    id: "jo-chun-ryong",
    country: "kp",
    nameKo: "조춘룡",
    nameEn: "Jo Chun Ryong",
    titleKo: "당 군수공업부장",
    titleEn: "Director of the Munitions Industry Department",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "defense",
    since: "2026-02-23",
    sinceDisplayKo: "2026년 2월",
    sinceDisplayEn: "February 2026",
    summaryKo:
      "당 중앙위원회 정치국 위원 겸 군수공업부장, 당 중앙군사위원. 핵·미사일을 포함한 군수품 생산을 지도한다.",
    summaryEn:
      "Politburo member, director of the Munitions Industry Department and member of the party Central Military Commission. Oversees munitions production including nuclear and missile programs.",
    aliases: ["조춘룡", "Jo Chun Ryong", "Jo Chun-ryong"],
    postKeywords: ["군수공업부장", "Munitions Industry Department", "군수공업부"],
  },
  {
    id: "ri-hi-yong",
    country: "kp",
    nameKo: "리히용",
    nameEn: "Ri Hi Yong",
    titleKo: "당 규율조사부장 겸 당중앙검사위원장",
    titleEn: "Director of the Discipline Inspection Department and Chairman of the Party Central Inspection Commission",
    tier: 2,
    reportsTo: "kim-jong-un",
    role: "security",
    since: "2026-02-23",
    sinceDisplayKo: "2026년 2월",
    sinceDisplayEn: "February 2026",
    summaryKo:
      "당 중앙위원회 정치국 위원, 규율조사부장, 당중앙검사위원장. 당 재정과 조직 규율을 감사한다.",
    summaryEn:
      "Politburo member, director of the Discipline Inspection Department and chairman of the Party Central Inspection Commission. Audits party finances and organizational discipline.",
    aliases: ["리히용", "Ri Hi Yong", "Ri Hi-yong"],
    postKeywords: ["규율조사부장", "당중앙검사위원장", "Discipline Inspection Department"],
  },
  {
    id: "kim-jae-ryong",
    country: "kp",
    nameKo: "김재룡",
    nameEn: "Kim Jae Ryong",
    titleKo: "당 중앙위원회 제1부부장",
    titleEn: "First Deputy Director of the Workers' Party Central Committee",
    tier: 2,
    reportsTo: "jo-yong-won",
    role: "state",
    since: "2026-02-23",
    sinceDisplayKo: "2026년 2월",
    sinceDisplayEn: "February 2026",
    summaryKo:
      "당 중앙위원회 정치국 위원·제1부부장, 국무위원. 2026년 12월 김정은의 방중 수행단에 포함됐다.",
    summaryEn:
      "Politburo member, first deputy director of the Workers' Party Central Committee and State Affairs Commission member. Joined Kim Jong Un's delegation to China in December 2026.",
    aliases: ["김재룡", "Kim Jae Ryong", "Kim Jae-ryong"],
    postKeywords: ["제1부부장", "당 중앙위원회 제1부부장"],
  },

  // ── 외교 ────────────────────────────────────────────────
  {
    id: "choe-son-hui",
    country: "kp",
    nameKo: "최선희",
    nameEn: "Choe Son Hui",
    titleKo: "외무상",
    titleEn: "Minister of Foreign Affairs",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "foreign",
    since: "2022-06-08",
    sinceDisplayKo: "2022년 6월",
    sinceDisplayEn: "June 2022",
    predecessor: {
      nameKo: "리선권",
      nameEn: "Ri Son Gwon",
      endedAt: "2022-06-08",
      reasonKo: "교체",
      reasonEn: "replaced",
    },
    summaryKo:
      "외무상이자 정치국 위원, 국무위원. 대미 협상을 오래 맡아 온 대표적 미국통으로, 2026년 12월 김정은의 첫 중국 국빈방문에 동행했다.",
    summaryEn:
      "Foreign minister, Politburo member and State Affairs Commission member. A veteran of US negotiations, she joined Kim Jong Un's first state visit to China in December 2026.",
    aliases: ["최선희", "Choe Son Hui", "Choe Son-hui", "북한 외무상"],
    postKeywords: ["외무상", "Foreign Minister", "Ministry of Foreign Affairs", "북한 외무상"],
    wikiUrl: "https://en.wikipedia.org/wiki/Choe_Son_Hui",
  },

  // ── 군 ────────────────────────────────────────────────
  {
    id: "pak-jong-chon",
    country: "kp",
    nameKo: "박정천",
    nameEn: "Pak Jong Chon",
    titleKo: "당 중앙군사위원회 부위원장",
    titleEn: "Vice-Chairman of the Party Central Military Commission",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "defense",
    since: "2026-08-29",
    sinceDisplayKo: "2026년 8월",
    sinceDisplayEn: "August 2026",
    summaryKo:
      "당 중앙군사위원회 부위원장·정치국 위원. 2026년 8월 29일 제9기 제2차 군사위 회의에서 부위원장으로 보선됐다.",
    summaryEn:
      "Vice-chairman of the Workers' Party Central Military Commission and Politburo member. By-elected vice-chairman at the second meeting of the 9th Central Military Commission on 29 August 2026.",
    aliases: ["박정천", "Pak Jong Chon", "Pak Jong-chon"],
    postKeywords: ["당 중앙군사위원회 부위원장", "Central Military Commission", "군사위 부위원장"],
  },
  {
    id: "jong-kyong-thaek",
    country: "kp",
    nameKo: "정경택",
    nameEn: "Jong Kyong Thaek",
    titleKo: "당 중앙군사위원회 부위원장 겸 군정지도부장",
    titleEn: "Vice-Chairman of the Party Central Military Commission and Director of the Military Affairs Department",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "defense",
    since: "2026-02-23",
    sinceDisplayKo: "2026년 2월",
    sinceDisplayEn: "February 2026",
    summaryKo:
      "당 중앙군사위원회 부위원장, 정치국 위원 겸 비서, 군정지도부장. 2026년 2월 군정비서로 임명돼 군사 분야 당 사업을 맡는다.",
    summaryEn:
      "Vice-chairman of the Workers' Party Central Military Commission, Politburo member and secretary, and director of the Military Affairs Department. Appointed party secretary for military affairs in February 2026.",
    aliases: ["정경택", "Jong Kyong Thaek", "Jong Kyong-thaek"],
    postKeywords: ["군정지도부장", "군정비서", "Military Affairs Department"],
  },
  {
    id: "ri-yong-gil",
    country: "kp",
    nameKo: "리영길",
    nameEn: "Ri Yong Gil",
    titleKo: "조선인민군 총참모장",
    titleEn: "Chief of the General Staff of the Korean People's Army",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "defense",
    since: "2023-08-10",
    sinceDisplayKo: "2023년 8월",
    sinceDisplayEn: "August 2023",
    predecessor: {
      nameKo: "박수일",
      nameEn: "Pak Su Il",
      endedAt: "2023-08-10",
      reasonKo: "교체",
      reasonEn: "replaced",
    },
    summaryKo:
      "조선인민군 총참모장(차수). 정치국 후보위원·당 중앙군사위원이며 2023년 8월 세 번째로 총참모장에 올랐다.",
    summaryEn:
      "Chief of the General Staff of the Korean People's Army (Vice Marshal), candidate Politburo member and party Central Military Commission member. Took the post for a third time in August 2023.",
    aliases: ["리영길", "Ri Yong Gil", "Ri Yong-gil", "북한 총참모장"],
    postKeywords: ["총참모장", "조선인민군 총참모장", "Chief of the General Staff"],
    wikiUrl: "https://en.wikipedia.org/wiki/Ri_Yong-gil",
  },
  {
    id: "kim-song-gi",
    country: "kp",
    nameKo: "김성기",
    nameEn: "Kim Song Gi",
    titleKo: "국방상",
    titleEn: "Minister of National Defence",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "defense",
    since: "2026-08-29",
    sinceDisplayKo: "2026년 8월",
    sinceDisplayEn: "August 2026",
    predecessor: {
      nameKo: "노광철",
      nameEn: "No Kwang Chol",
      endedAt: "2026-08-29",
      reasonKo: "국방상 교체, 군수공업부 제1부부장 전보",
      reasonEn: "replaced as defense minister; moved to first vice-director of the Munitions Industry Department",
    },
    summaryKo:
      "국방상·정치국 위원·당 중앙군사위원. 2026년 8월 29일 군사위 회의에서 국방상으로 임명됐고, 그전에는 인민군 총정치국장이었다.",
    summaryEn:
      "Minister of National Defence, Politburo member and party Central Military Commission member. Appointed defense minister at the Central Military Commission meeting on 29 August 2026, after serving as director of the KPA General Political Bureau.",
    aliases: ["김성기", "Kim Song Gi", "Kim Song-gi", "북한 국방상"],
    postKeywords: ["국방상", "국방성", "Minister of National Defence", "북한 국방상"],
    wikiUrl: "https://en.wikipedia.org/wiki/Kim_Song-gi_(North_Korean_general)",
  },
  {
    id: "yu-kwang-u",
    country: "kp",
    nameKo: "유광우",
    nameEn: "Yu Kwang U",
    titleKo: "조선인민군 총정치국 제1부국장",
    titleEn: "First Vice-Director of the KPA General Political Bureau",
    tier: 2,
    reportsTo: "kim-jong-un",
    role: "defense",
    since: "2026-08-29",
    sinceDisplayKo: "2026년 8월",
    sinceDisplayEn: "August 2026",
    summaryKo:
      "조선인민군 총정치국 제1부국장·정치국 위원. 2026년 8월 29일 군사위 회의에서 총정치국 제1부국장으로 임명됐고, 그전에는 인민군 보안국장이었다.",
    summaryEn:
      "First vice-director of the KPA General Political Bureau and Politburo member. Appointed at the Central Military Commission meeting on 29 August 2026, after serving as director of the KPA Security Bureau.",
    aliases: ["유광우", "Yu Kwang U", "Yu Kwang-u"],
    postKeywords: ["총정치국 제1부국장", "General Political Bureau"],
  },
  {
    id: "ri-chang-ho",
    country: "kp",
    nameKo: "리창호",
    nameEn: "Ri Chang Ho",
    titleKo: "총참모부 부총참모장 겸 정찰정보총국장",
    titleEn: "Deputy Chief of the General Staff and Director of the General Reconnaissance Information Bureau",
    tier: 2,
    reportsTo: "ri-yong-gil",
    role: "intel",
    since: "2022-04-25",
    sinceDisplayKo: "2022년 4월",
    sinceDisplayEn: "April 2022",
    summaryKo:
      "조선인민군 총참모부 부총참모장 겸 정찰정보총국장(상장). 당 중앙군사위원·당 중앙위원이며, 2026년 2월 열병식에서 해외작전부대 종대를 인솔했다.",
    summaryEn:
      "Deputy chief of the KPA General Staff and director of the General Reconnaissance Information Bureau (Colonel General). A party Central Military Commission and Central Committee member who led the overseas operations formation at the February 2026 parade.",
    aliases: ["리창호", "Ri Chang Ho", "Ri Chang-ho", "정찰총국장", "정찰정보총국장"],
    postKeywords: ["정찰정보총국장", "정찰총국장", "Reconnaissance General Bureau", "General Reconnaissance Information Bureau"],
  },
  {
    id: "jang-chang-ha",
    country: "kp",
    nameKo: "장창하",
    nameEn: "Jang Chang Ha",
    titleKo: "미사일총국 총국장",
    titleEn: "General Director of the Missile Administration",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "defense",
    since: "2023-09-01",
    sinceDisplayKo: "2023년",
    sinceDisplayEn: "2023",
    summaryKo:
      "국가항공우주기술총국(미사일총국) 총국장(대장). 당 중앙위원·최고인민회의 대의원이며, 2026년 국영매체가 미사일총국 총국장으로 호명했다.",
    summaryEn:
      "General director of the Missile Administration (Army General), a party Central Committee member and Supreme People's Assembly deputy. State media named him general director of the Missile Administration in 2026.",
    aliases: ["장창하", "Jang Chang Ha", "Jang Chang-ha", "미사일총국장", "미사일총국 총국장"],
    postKeywords: ["미사일총국", "미사일총국장", "Missile Administration", "Missile General Bureau"],
    wikiUrl: "https://en.wikipedia.org/wiki/Jang_Chang-ha",
  },

  // ── 안전·보안 ───────────────────────────────────────────
  {
    id: "pang-tu-sop",
    country: "kp",
    nameKo: "방두섭",
    nameEn: "Pang Tu Sop",
    titleKo: "사회안전상",
    titleEn: "Minister of Social Security",
    tier: 1,
    reportsTo: "kim-jong-un",
    role: "security",
    since: "2026-02-23",
    sinceDisplayKo: "2026년 2월",
    sinceDisplayEn: "February 2026",
    summaryKo:
      "사회안전상·정치국 후보위원·국무위원. 2026년 2월 제9차 당대회 뒤에도 내각 사회안전성을 맡고 있다.",
    summaryEn:
      "Minister of Social Security, candidate Politburo member and State Affairs Commission member. Continued to head the Cabinet's Social Security Ministry after the 9th Party Congress in February 2026.",
    aliases: ["방두섭", "Pang Tu Sop", "Pang Tu-sop"],
    postKeywords: ["사회안전상", "사회안전성", "Minister of Social Security"],
  },
  {
    id: "kim-chol-won",
    country: "kp",
    nameKo: "김철원",
    nameEn: "Kim Chol Won",
    titleKo: "최고검찰소장",
    titleEn: "Prosecutor General of the Central Public Prosecutors Office",
    tier: 2,
    reportsTo: "kim-jong-un",
    role: "security",
    since: "2026-02-23",
    sinceDisplayKo: "2026년 2월",
    sinceDisplayEn: "February 2026",
    summaryKo:
      "최고검찰소장·정치국 후보위원·국무위원. 최고인민회의 법제위원회 부위원장도 맡는다.",
    summaryEn:
      "Prosecutor General of the Central Public Prosecutors Office, candidate Politburo member and State Affairs Commission member. Also serves as vice-chairman of the Supreme People's Assembly Legislation Committee.",
    aliases: ["김철원", "Kim Chol Won", "Kim Chol-won"],
    postKeywords: ["최고검찰소장", "Central Public Prosecutors Office"],
  },
];
