import type { NewsFeedTopic, NewsTheater } from "@/lib/news/types";
import { isSportsOrEntertainmentText } from "@/lib/news/sportEntertainmentNoise";
import { isDomesticNonSecurityNoise } from "@/lib/news/domesticNonSecurityNoise";
import { isRumorTabloidNoise } from "@/lib/news/rumorTabloidNoise";
import {
  economyGenreContentMatches,
  isEconomySoftNoise,
  type EconomyNewsGenre,
} from "@/lib/news/economyGenres";
import { DEFAULT_PACKAGE_SELECTION, type ViewPackageId } from "@/lib/viewPackages";
import {
  isJapanGeopoliticsNews,
  JAPAN_GEOPOLITICS_QUERY_ANCHOR,
  JAPAN_GEOPOLITICS_QUERY_TOPIC,
} from "@/lib/news/japanGeopolitics";
import {
  CONFLICT_NEWS_NEGATIVES,
  isAfricaConflictNews,
  isGeopoliticsOnlyTheater,
  isSouthAmericaConflictNews,
  isSoutheastAsiaConflictNews,
} from "@/lib/news/regionalConflictNews";
import {
  crinkTheaterNewsSources,
  HUB_TO_THEATER,
} from "@/data/crinkSourceRegistry";
import { crinkWatchFeedDefs } from "@/data/crinkWatchFeeds";
import { isAiCyberText } from "@/lib/aiCyber";

export type NewsFeedDef = {
  url: string;
  name: string;
  theater: NewsTheater;
  /** defense (default) | economy — geo-trader 전용 피드 */
  topic?: NewsFeedTopic;
  /** 경제 장르 — topic=economy 일 때 Intel 시트 카테고리 */
  econGenre?: EconomyNewsGenre;
  /** Skip theater keyword filter */
  unfiltered?: boolean;
  /** AI 사이버 해킹 전용 — 제목·요약에 AI 낱말과 사이버 낱말이 함께 있어야 통과 */
  aiCyber?: boolean;
  /**
   * 같은 주소가 여러 전장 목록에 실린 피드(세계면). `dedupeFeedsByUrl`이 첫 전장만 남기므로
   * 기사 전장은 제목으로 다시 고른다(`theaterFromTitle`).
   */
  multiTheater?: boolean;
};

const G = (q: string) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;

const SHARED_DEFENSE: NewsFeedDef[] = [
  { url: "https://breakingdefense.com/feed/", name: "Breaking Defense", theater: "global" },
  { url: "https://www.longwarjournal.org/feed", name: "Long War Journal", theater: "global" },
  { url: "https://www.militarytimes.com/arc/outboundfeeds/rss/?outputType=xml", name: "Military Times", theater: "global" },
  { url: "https://warontherocks.com/feed/", name: "War on the Rocks", theater: "global" },
  {
    url: "https://www.defense.gov/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=945&max=10",
    name: "DoD",
    theater: "global",
    unfiltered: true,
  },
  // 민간 OSINT·안보연구소 — 국적 불문 Tier2 (src/lib/news/mediaTiers.ts)
  { url: "https://www.bellingcat.com/feed/", name: "Bellingcat", theater: "global" },
  { url: "https://www.twz.com/feed", name: "The War Zone", theater: "global" },
  { url: "https://www.chathamhouse.org/path/whatsnew.xml", name: "Chatham House", theater: "global" },
  { url: "https://www.crisisgroup.org/rss.xml", name: "Crisis Group", theater: "global" },
  // Carnegie·Janes·IISS: 공개 RSS 없음(구독제/미공개) → 구글 뉴스 검색으로 대체
  { url: G("site:carnegieendowment.org"), name: "Carnegie Endowment", theater: "global", unfiltered: true },
  { url: G("site:janes.com"), name: "Janes", theater: "global", unfiltered: true },
  { url: G("site:iiss.org"), name: "IISS", theater: "global", unfiltered: true },
  // 의회 정보위 청문 — 공개 RSS가 없어 구글 뉴스 사이트 검색으로 받는다. 한 달 안의 청문·발표만.
  // 주소가 news.google.com이라 발행처 이름으로 기관을 확인한다(lib/intel/thinkTankSignal).
  { url: G("site:intelligence.senate.gov when:30d"), name: "Senate Intelligence", theater: "global", unfiltered: true },
  { url: G("site:intelligence.house.gov when:30d"), name: "House Intelligence", theater: "global", unfiltered: true },
];

const MIDDLE_EAST: NewsFeedDef[] = [
  { url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml", name: "BBC", theater: "middle-east", unfiltered: true },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/MiddleEast.xml", name: "NYT", theater: "middle-east", unfiltered: true },
  { url: "https://www.aljazeera.com/xml/rss/all.xml", name: "Al Jazeera", theater: "middle-east" },
  { url: "https://feeds.reuters.com/Reuters/worldNews", name: "Reuters", theater: "middle-east" },
  { url: "http://rss.cnn.com/rss/edition_meast.rss", name: "CNN", theater: "middle-east" },
  { url: "https://moxie.foxnews.com/google-publisher/world.xml", name: "Fox News", theater: "middle-east" },
  { url: "https://feeds.content.dowjones.io/public/rss/RSSWorldNews", name: "WSJ", theater: "middle-east" },
  { url: "https://www.timesofisrael.com/feed/", name: "Times of Israel", theater: "middle-east", unfiltered: true },
  { url: "https://www.jpost.com/rss/rssfeedsfrontpage.aspx", name: "JPost", theater: "middle-east", unfiltered: true },
  { url: "https://www.ynetnews.com/Integration/StoryRss2.xml", name: "Ynet", theater: "middle-east", unfiltered: true },
  { url: "https://rcs.mako.co.il/rss/news-military.xml", name: "N12", theater: "middle-east", unfiltered: true },
  { url: "https://rss.walla.co.il/feed/22", name: "Walla", theater: "middle-east", unfiltered: true },
  { url: "https://www.haaretz.com/srv/middle-east-news-rss", name: "Haaretz", theater: "middle-east", unfiltered: true },
  { url: "https://www.thenationalnews.com/arc/outboundfeeds/rss/?outputType=xml", name: "The National", theater: "middle-east" },
  { url: "https://www.dropsitenews.com/feed", name: "Drop Site", theater: "middle-east" },
  { url: "https://www.al-monitor.com/rss.xml", name: "Al-Monitor", theater: "middle-east" },
  { url: "https://thecradle.co/feed", name: "The Cradle", theater: "middle-east", unfiltered: true },
  { url: G("site:understandingwar.org Iran"), name: "ISW", theater: "middle-east", unfiltered: true },
  {
    url: "https://www.centcom.mil/DesktopModules/ArticleCS/RSS.ashx?ContentType=1&Site=808&max=20",
    name: "CENTCOM",
    theater: "middle-east",
    unfiltered: true,
  },
  { url: "https://www.presstv.ir/rss.xml", name: "PressTV", theater: "middle-east", unfiltered: true },
  { url: G("Iran Israel war military strike"), name: "Google News", theater: "middle-east", unfiltered: true },
  { url: G("Iran missile drone strike Israel"), name: "Google News", theater: "middle-east", unfiltered: true },
  { url: G('"Strait of Hormuz" OR "Red Sea" military Iran'), name: "Google News", theater: "middle-east", unfiltered: true },
  // —— 이란 본토·IRGC·핵·방공 속보 보강 (중동 슬롯이 레반트에 밀리지 않게) ——
  { url: G("Iran OR IRGC OR Tehran (missile OR drone OR airstrike OR strike OR nuclear OR Natanz OR Fordow OR Hormuz)"), name: "Google News · Iran kinetic", theater: "middle-east", unfiltered: true },
  { url: G("site:reuters.com Iran (strike OR missile OR IRGC OR nuclear)"), name: "Reuters · Iran", theater: "middle-east", unfiltered: true },
  { url: G("site:bbc.com Iran (missile OR strike OR nuclear OR IRGC)"), name: "BBC · Iran", theater: "middle-east", unfiltered: true },
  { url: G("site:aljazeera.com Iran (Israel OR missile OR strike OR nuclear)"), name: "Al Jazeera · Iran", theater: "middle-east", unfiltered: true },
  { url: G("site:understandingwar.org Iran OR \"Islamic Republic\""), name: "ISW · Iran theater", theater: "middle-east", unfiltered: true },
  // —— 중동 부족·종족·미승인·사실상 자치체 (지정학 defense 전용) ——
  {
    url: G(
      '(tribe OR tribal OR Bedouin OR clan OR sheikh OR "tribal federation" OR "Sunni tribes" OR "Anbar tribes" OR "Sinai tribes" OR "Negev Bedouin") (Iraq OR Syria OR Yemen OR Jordan OR Sinai OR Negev OR "Saudi Arabia" OR Libya OR "Middle East") (conflict OR militia OR security OR politics OR autonomy OR revolt OR ceasefire)',
    ),
    name: "Google News · ME Tribes · Clans",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Kurd OR Kurds OR Kurdistan OR KRG OR Erbil OR YPG OR PYD OR PKK OR Rojava OR AANES OR "Syrian Democratic Forces" OR SDF OR "Iraqi Kurdistan") (Syria OR Iraq OR Turkey OR Iran) (autonomy OR militia OR conflict OR referendum OR security OR diplomacy)',
    ),
    name: "Google News · Kurds · Rojava · KRG",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Druze OR Yazidi OR Assyrian OR Chaldean OR Turkmen OR Circassian OR Baloch OR Ahwazi OR "Arabistan" OR Amazigh OR Berber OR Copt OR Mandaean) (Syria OR Iraq OR Iran OR Lebanon OR Jordan OR Egypt OR "Middle East" OR "North Africa") (rights OR conflict OR militia OR autonomy OR attack OR politics)',
    ),
    name: "Google News · ME Ethnic · Minorities",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("Iranian Kurdistan" OR "PJAK" OR Balochistan OR "Jaish al-Adl" OR Ahwaz OR Ahwazi OR "Khuzestan Arab") (Iran OR Tehran) (attack OR autonomy OR minority OR crackdown OR militia OR rights)',
    ),
    name: "Google News · Iran Ethnic · Periphery",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Somaliland OR Puntland OR "Northern Cyprus" OR TRNC OR Sahrawi OR "Western Sahara" OR SADR OR "South Yemen" OR STC OR "Southern Transitional Council" OR Rojava OR AANES OR "de facto state" OR "unrecognized state") (independence OR unrecognized OR "de facto" OR referendum OR recognition OR diplomacy OR conflict OR autonomy)',
    ),
    name: "Google News · ME · Unrecognized · De Facto",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("Hashd al-Shaabi" OR "Popular Mobilization" OR PMF OR "tribal militia" OR "Sunni Awakening" OR Sahwa OR "Houthi tribes" OR "Hadhramaut" OR "Marib tribes" OR Shabwa OR "Abyan" OR "Qahtan") (Iraq OR Yemen OR Syria) (militia OR security OR politics OR clash OR government)',
    ),
    name: "Google News · ME Tribal Militias",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Sweida OR Suwayda OR Druze OR "Alawite" OR "Sunni Arab" OR "Shia militia" OR "tribal sheikh" OR "coastal Syria") (Syria OR Lebanon OR Iraq) (protest OR autonomy OR clash OR security OR government)',
    ),
    name: "Google News · Levant Communities · Autonomy",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Libya OR Fezzan OR Cyrenaica OR Tripolitania OR "Haftar" OR Amazigh OR Tuareg OR Tebu OR "Western Sahara" OR Polisario OR Sahrawi) (tribe OR tribal OR autonomy OR militia OR unrecognized OR conflict OR diplomacy)',
    ),
    name: "Google News · Maghreb · Sahara · Tribes",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("Northern Cyprus" OR TRNC OR "Turkish Republic of Northern Cyprus" OR Somaliland OR "Hargeisa") (recognition OR diplomacy OR election OR unrecognized OR independence OR Turkey OR Ethiopia OR "United Nations")',
    ),
    name: "Google News · TRNC · Somaliland Recognition",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
];

/**
 * 대이란 심층 OSINT — 핵 사찰·공식 제재·이란 업데이트·사이버 권고·내부 균열·그림자 유조선단·공습 회랑 검색 쿼리.
 * 무료 Google News RSS와 공개 RSS만 쓴다(추가 유료 API 없음). 발행처가 원문을 감추므로 제목·요약으로만 읽는다.
 */
const IRAN_OSINT_GOOGLE: NewsFeedDef[] = [
  {
    url: G('site:iaea.org (Iran OR Natanz OR Fordow OR Isfahan OR Parchin OR enrichment OR "verification and monitoring")'),
    name: "IAEA · Iran",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G("site:centcom.mil Iran (IRGC OR Hormuz OR strike OR tanker OR drone)"),
    name: "CENTCOM · Iran",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('(OFAC OR "Treasury sanctions") Iran (tanker OR IRGC OR drone OR missile OR oil) (designates OR sanctions OR designated)'),
    name: "Google News · OFAC Iran",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:understandingwar.org "Iran Update"'),
    name: "ISW · Iran Update",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:criticalthreats.org "Iran Update"'),
    name: "CTP · Iran Update",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G("site:isis-online.org (Iran OR Natanz OR Fordow OR Parchin OR Isfahan OR enrichment OR centrifuge)"),
    name: "ISIS · Iran nuclear",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  { url: "https://www.iranintl.com/en/feed", name: "Iran International", theater: "middle-east", unfiltered: true },
  { url: "https://en.irna.ir/rss", name: "IRNA", theater: "middle-east", unfiltered: true },
  {
    url: G("site:tasnimnews.com/en (IRGC OR nuclear OR missile OR Hormuz OR Iran)"),
    name: "Tasnim · Iran",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:cisa.gov (Iran OR IRGC OR "CyberAv3ngers" OR "APT33" OR "APT34" OR "MOIS")'),
    name: "CISA · Iran cyber",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:fbi.gov Iran (IRGC OR "CyberAv3ngers" OR plot OR assassination OR smuggling OR drone)'),
    name: "FBI · Iran",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('(CISA OR FBI OR NCSC) Iran (IRGC OR "APT33" OR "APT34" OR "CyberAv3ngers") (advisory OR warning OR hacked OR compromise OR "power grid" OR "water system")'),
    name: "Google News · Iran Cyber Advisory",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('(MI5 OR MI6 OR "Scotland Yard" OR "Crown Prosecution Service") Iran (plot OR assassination OR espionage OR covert OR "terror plot")'),
    name: "Google News · Iran UK Covert Plots",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('(Europol OR police OR prosecutor) Iran (IRGC OR plot OR assassination OR espionage OR smuggling) (arrest OR charged OR busted OR seized)'),
    name: "Google News · Iran Europe Plots",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('Iran (crude OR oil) (Malaysia OR Malacca OR "ship-to-ship" OR STS OR Shandong OR teapot) (tanker OR sanctions OR smuggling OR refinery)'),
    name: "Google News · Iran STS · Shandong",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('("shadow fleet" OR "dark fleet" OR tanker) Iran (OFAC OR sanctions OR designation OR seized) (crude OR oil OR shipment)'),
    name: "Google News · OFAC Iran Tankers",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('Iran (rial OR currency OR "exchange rate") (collapse OR slump OR plunge OR "record low" OR crash)'),
    name: "Google News · Iran Rial",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('Iran (power outage OR blackout OR "power shortage" OR "gas shortage" OR "electricity shortage" OR "energy crisis") (Tehran OR cities OR winter)'),
    name: "Google News · Iran Power · Gas Shortage",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('Iran (anti-government OR protests OR "general strike" OR unrest OR demonstrations) (Tehran OR cities OR students OR bazaar)'),
    name: "Google News · Iran Protests",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('(Iran OR Israel OR Iraq OR Syria OR Jordan) (NOTAM OR "airspace closed" OR "airspace restriction" OR "flight ban" OR diversion) (strike OR missile OR drone OR attack)'),
    name: "Google News · Iran Strike Corridor NOTAM",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('(Iraq OR Syria OR Jordan OR Iran) (airspace OR flights OR airlines) (divert OR suspended OR cancelled OR rerouted) (strike OR war OR Israel OR missile)'),
    name: "Google News · Iran Corridor Flight Diversions",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('(Shahed OR "Iranian drone" OR IRGC) (smuggling OR "smuggled components" OR procurement OR "export control" OR "Western electronics") (sanctions OR seized OR busted OR charged)'),
    name: "Google News · Shahed Parts Smuggling",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
];

/** 전 세계 그림자함대·제재 회피 유조선 — 지정학(defense) 전용 */
const SHADOW_FLEET_GOOGLE: NewsFeedDef[] = [
  {
    url: G(
      '(Hormuz OR Suez OR "Bab el-Mandeb" OR Malacca OR "Taiwan Strait" OR "Panama Canal" OR Bosporus) (navy OR blockade OR mine OR attack OR houthi OR IRGC OR escort OR convoy)',
    ),
    name: "Google News · Chokepoint Security",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("shadow fleet" OR "dark fleet" OR "ghost fleet" OR "ghost tanker" OR "sanctioned tanker") (oil OR crude OR shipping OR tanker OR AIS OR sanction)',
    ),
    name: "Google News · Shadow Fleet",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("AIS spoofing" OR "AIS dark" OR "AIS switch-off" OR "ship-to-ship" OR "STS transfer" OR "flag of convenience" OR "deceptive shipping" OR "vessel identity") (tanker OR oil OR sanction OR Russia OR Iran OR Venezuela)',
    ),
    name: "Google News · Shadow Fleet · AIS · STS",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("Russian shadow fleet" OR "Iran shadow fleet" OR "Iran oil smuggling" OR "price cap evasion" OR "G7 price cap" OR "oil price cap" OR "Venezuela oil") (tanker OR shipping OR sanction OR crude)',
    ),
    name: "Google News · Shadow Fleet · Russia · Iran",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("shadow fleet" OR "dark fleet" OR "sanctioned tanker") (seizure OR boarding OR "port state" OR insurance OR P&I OR "classification society" OR "false flag" OR Panama OR Liberia OR "Cook Islands")',
    ),
    name: "Google News · Shadow Fleet · Enforcement",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("shadow fleet" OR "dark fleet" OR "ghost tanker") (China OR India OR Turkey OR UAE OR "ship-to-ship" OR "blended crude" OR "opaque ownership")',
    ),
    name: "Google News · Shadow Fleet · Buyers · Hubs",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("그림자 함대" OR "다크 플릿" OR "제재 유조선" OR "그림자함대") (원유 OR 제재 OR 해운 OR 유조선 OR 러시아 OR 이란)',
    ),
    name: "Google News · Shadow Fleet · KO",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
];

/**
 * 신무기 — 시험·실전배치·전장 첫 사용·전쟁이 만든 무기 개발 + 아시아 신무기 공개.
 * 신속속보 양피지(분류: weapons)로 올라가고, 기사 속 시험장·해역으로 「위치로 가기」가 된다.
 * 요약 인용 한도(220자)는 파서가 지킨다 — docs/copyright-audit-2026-08-01.md R-3.
 */
const WEAPONS_GOOGLE: NewsFeedDef[] = [
  {
    url: G(
      '("test-fired" OR "test fired" OR "test launch" OR "flight test" OR "successful test") (missile OR hypersonic OR "cruise missile" OR "ballistic missile" OR "anti-ship" OR "air defense" OR drone OR "laser weapon" OR "railgun" OR "submarine-launched" OR ICBM)',
    ),
    name: "Google News · New Weapon Tests",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("enters service" OR "entered service" OR "commissioned" OR "inducted" OR "operationally deployed" OR "initial operating capability" OR "delivered to") (hypersonic OR "missile system" OR "air defense" OR "stealth" OR "unmanned" OR drone OR fighter OR warship OR submarine OR "main battle tank")',
    ),
    name: "Google News · New Weapon Deployment",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("first combat use" OR "combat debut" OR "battlefield debut" OR "first used in combat" OR "used for the first time" OR "combat-tested" OR "battle-tested") (drone OR missile OR "glide bomb" OR "electronic warfare" OR robot OR "loitering munition" OR "unmanned" OR weapon)',
    ),
    name: "Google News · Weapons First Used in Combat",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("lessons from Ukraine" OR "wartime innovation" OR "battlefield lessons" OR "war-driven" OR "combat-proven") (drone OR "counter-drone" OR "electronic warfare" OR artillery OR "air defense" OR armor OR robotic OR "unmanned")',
    ),
    name: "Google News · War-Driven Weapons Development",
    theater: "russia-ukraine",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("North Korea" OR China OR Japan OR "South Korea" OR Taiwan OR India OR Pakistan OR Iran) ("new missile" OR "new weapon" OR "unveils" OR "test-fires" OR "hypersonic" OR "new-type" OR "new type")',
    ),
    name: "Google News · Asia & Iran New Weapons",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  { url: "https://www.navalnews.com/feed/", name: "Naval News", theater: "global" },
  {
    url: "https://www.defensenews.com/arc/outboundfeeds/rss/?outputType=xml",
    name: "Defense News",
    theater: "global",
  },
];

/**
 * 각지 군사훈련 — 유럽·인도태평양·중동·그 밖의 실시간 훈련·연습·실사격·상륙훈련.
 * 분류: posture. 훈련 지명(해역·기지·나라)으로 「위치로 가기」.
 */
const EXERCISES_GOOGLE: NewsFeedDef[] = [
  {
    url: G(
      '("military exercise" OR "joint exercise" OR "live-fire" OR "war games" OR "military drills" OR "combined exercise") (NATO OR Russia OR Belarus OR Baltic OR Poland OR Finland OR Europe OR Arctic)',
    ),
    name: "Google News · Exercises · Europe",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("military exercise" OR "joint exercise" OR "live-fire" OR "military drills" OR "war games" OR "amphibious landing" OR "joint combat readiness") (China OR Taiwan OR Japan OR Korea OR Philippines OR "South China Sea" OR "Indo-Pacific" OR Australia OR India)',
    ),
    name: "Google News · Exercises · Asia-Pacific",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("military exercise" OR "joint exercise" OR "naval drills" OR "military drills" OR "missile drill" OR "air defense drill") (Iran OR Israel OR Gulf OR "Red Sea" OR Turkey OR Egypt OR "Saudi Arabia" OR UAE OR Syria OR Iraq)',
    ),
    name: "Google News · Exercises · Middle East",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("military exercise" OR "joint exercise" OR "war games" OR "naval exercise" OR "live-fire") ("US Navy" OR "US Army" OR "US Air Force" OR "United States" OR Pacific OR Atlantic OR Africa OR "Latin America" OR Mediterranean)',
    ),
    name: "Google News · Exercises · Americas & Global",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
];

/**
 * 실시간 전선·군사작전 — 교전·진격·공세·돌파·반격·역습·탈환·후퇴·철수·기습·침투·포위·도하·상륙.
 * 기존 지역 피드는 매체 일반 뉴스여서 전선의 작전 소식이 늦게 걸린다. 전술 동작 낱말과
 * 전선 지역을 함께 묶어 Google News에서 받는다. 제목에 전선 기동 낱말이 있으면
 * `bannerSeverity`가 4로 올리고, 속보 목록·지구본 핀에도 바로 올라간다.
 * 지역만 구글이고 사이트는 news.google.com이다 — 발행처는 제목 끝에서 뽑아 매체 등급을 매긴다.
 */
const FRONTLINE_OPS_GOOGLE: NewsFeedDef[] = [
  {
    url: G(
      '(Ukraine OR Russia OR Ukrainian OR Russian) (frontline OR "front line") (clashes OR clash OR fighting OR battle OR firefight OR skirmish OR assault OR offensive OR advance OR retreat OR counterattack)',
    ),
    name: "Google News · Frontline · Ukraine Combat",
    theater: "russia-ukraine",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Ukraine OR Russia) (advance OR advances OR advancing OR assault OR breakthrough OR encirclement OR encircled OR "river crossing" OR amphibious) (Kupiansk OR Pokrovsk OR Lyman OR Bakhmut OR Avdiivka OR Kharkiv OR Kursk OR Zaporizhzhia OR Donetsk OR Luhansk OR Kherson OR Sumy OR Vovchansk OR Toretsk OR Siversk)',
    ),
    name: "Google News · Frontline · Ukraine Maneuver",
    theater: "russia-ukraine",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Ukraine OR Ukrainian OR Russia OR Russian) ("counter-offensive" OR counteroffensive OR counterattack OR "counter-attack" OR recapture OR recaptured OR liberated OR retreat OR retreating OR withdrew OR withdrawal OR "pulled back" OR "fell back" OR "defense line" OR "defence line")',
    ),
    name: "Google News · Frontline · Ukraine Counterattack & Retreat",
    theater: "russia-ukraine",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Ukraine OR Russia) (ambush OR raid OR "special forces" OR sabotage OR "behind enemy lines" OR infiltration OR "deep strike") (Crimea OR Donetsk OR Zaporizhzhia OR Belgorod OR Kursk OR Kherson OR Luhansk OR frontline OR "front line")',
    ),
    name: "Google News · Frontline · Ukraine Raids & Ambush",
    theater: "russia-ukraine",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Gaza OR Rafah OR "Khan Younis" OR Lebanon OR "south Lebanon" OR "Blue Line") (IDF OR Israel OR Israeli OR Hezbollah OR Hamas) (clashes OR fighting OR raid OR incursion OR airstrike OR ambush OR advance OR withdrawal OR "pulled out" OR "pulled back")',
    ),
    name: "Google News · Frontline · Gaza & Lebanon",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("Red Sea" OR Yemen OR Houthi OR Houthis OR Marib OR Taiz OR "Bab el-Mandeb" OR "Saudi-led coalition") (attack OR attacks OR strike OR strikes OR drone OR missile OR raid OR ambush OR offensive OR clashes OR naval OR "military operation")',
    ),
    name: "Google News · Frontline · Yemen & Red Sea",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Syria OR Iraq) (clashes OR ambush OR raid OR offensive OR incursion OR airstrike OR "military operation" OR "drone attack") (militia OR army OR SDF OR "Islamic State" OR PKK OR "Turkish military" OR "US troops")',
    ),
    name: "Google News · Frontline · Syria & Iraq",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Iran OR IRGC) (retaliation OR counterstrike OR "air defense" OR interception OR "missile strike" OR "drone strike") (Israel OR "United States" OR Gulf OR Hormuz) -talks -negotiations',
    ),
    name: "Google News · Frontline · Iran Strikes & Air Defense",
    theater: "middle-east",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("Taiwan Strait" OR Taiwan OR Kinmen OR Matsu OR Penghu) (PLA OR PLAN OR China OR Chinese) (blockade OR invasion OR "military operation" OR incursion OR "live-fire" OR "amphibious landing" OR "carrier group" OR "war drill" OR "exercise")',
    ),
    name: "Google News · Frontline · Taiwan Strait Ops",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("North Korea" OR DPRK OR "South Korean military" OR "South Korea military") (DMZ OR "border" OR "Yellow Sea" OR "NLL" OR "Northern Limit Line" OR "buffer zone") (incursion OR violation OR clashes OR "warning shots" OR "fire" OR "drill" OR "mine") -Xbox -game',
    ),
    name: "Google News · Frontline · Korean Peninsula",
    theater: "korea",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Myanmar OR Burma OR Tatmadaw OR "Arakan Army" OR "Kachin Independence Army" OR "People's Defence Force" OR "resistance forces") (offensive OR clashes OR ambush OR captured OR recaptured OR retreats OR airstrike OR "military operation" OR siege) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Frontline · Myanmar",
    theater: "southeast-asia",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Sudan OR RSF OR "Rapid Support Forces" OR "Sudanese army" OR Darfur OR Khartoum OR "El Fasher" OR "El Obeid" OR Kordofan) (offensive OR clashes OR advance OR retreat OR captures OR recaptures OR ambush OR airstrike OR siege OR "military operation") ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Frontline · Sudan",
    theater: "africa",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Mali OR "Burkina Faso" OR Niger OR Nigeria OR "Boko Haram" OR ISWAP OR JNIM OR "al-Shabaab" OR Somalia) (ambush OR offensive OR clashes OR "military operation" OR raid OR attack) (soldiers OR troops OR army OR fighters OR militants) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Frontline · Sahel & Somalia",
    theater: "africa",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(M23 OR Goma OR Bukavu OR Sake OR "DR Congo" OR "Congo army" OR "Congolese army") (advance OR offensive OR clashes OR captured OR recaptured OR retreat OR ambush OR airstrike) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Frontline · Congo & M23",
    theater: "africa",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("front line" OR frontline) (advance OR advances OR offensive OR breakthrough OR "push forward" OR "gains ground" OR "gained ground" OR retreat OR "pulled back" OR "fell back") (Ukraine OR Russia OR Gaza OR Sudan OR Myanmar OR Syria OR Lebanon OR Yemen)',
    ),
    name: "Google News · Frontline · Global Front Advances",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("counter-offensive" OR counteroffensive OR counterattack OR "counter-attack") (Ukraine OR Ukrainian OR Russia OR Russian OR Syria OR Sudan OR Myanmar OR Gaza)',
    ),
    name: "Google News · Frontline · Global Counterattacks",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(ambush OR ambushed OR "special forces raid" OR "commando raid" OR "night raid" OR "behind enemy lines" OR infiltration) (Ukraine OR Russia OR Gaza OR Lebanon OR Yemen OR Syria OR Sudan OR Myanmar OR Iraq OR Mali OR Somalia) (soldiers OR troops OR fighters OR militants OR army OR forces OR rebels) -trial -NFL -"video game"',
    ),
    name: "Google News · Frontline · Global Ambush & Raids",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(retreat OR retreating OR "pulled back" OR "fell back" OR "lines collapsed" OR "front collapsed" OR "defense line") (Ukraine OR Russia OR Syria OR Sudan OR Myanmar OR Gaza OR Lebanon OR Yemen) (troops OR forces OR army OR soldiers OR fighters)',
    ),
    name: "Google News · Frontline · Global Retreats",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(encirclement OR encircled OR "cauldron" OR "pocket" OR "river crossing" OR "amphibious landing") (Ukraine OR Ukrainian OR Russia OR Russian) (front OR frontline OR Donetsk OR Zaporizhzhia OR Kharkiv OR Kherson OR Kupiansk OR Pokrovsk OR Lyman OR Kursk OR "Dnipro River")',
    ),
    name: "Google News · Frontline · Encirclement & River Crossings",
    theater: "russia-ukraine",
    topic: "defense",
    unfiltered: true,
  },
];

/**
 * 실시간 전선 전문 매체 — 전선·군사작전을 직접 다루는 공개 RSS.
 * 매체별 RSS 약관은 `sourceCatalog.ts`의 `news-geopolitics-rss` 항목과 같고(제목·220자 요약·링크만),
 * 유료 노출 전에는 그 항목의 조건을 그대로 따른다.
 */
const FRONTLINE_OPS_FEEDS: NewsFeedDef[] = [
  { url: "https://militarnyi.com/en/feed/", name: "Militarnyi", theater: "russia-ukraine", unfiltered: true },
  { url: "https://militaryland.net/feed", name: "MilitaryLand", theater: "russia-ukraine", unfiltered: true },
  { url: "https://www.thedefensepost.com/feed/", name: "The Defense Post", theater: "global" },
  { url: "https://defence-blog.com/feed/", name: "Defence Blog", theater: "global" },
  { url: "https://defensescoop.com/feed/", name: "DefenseScoop", theater: "global" },
  { url: "https://www.irrawaddy.com/feed", name: "The Irrawaddy", theater: "southeast-asia", unfiltered: true },
  { url: "https://myanmar-now.org/en/feed/", name: "Myanmar Now", theater: "southeast-asia", unfiltered: true },
  { url: "https://www.dabangasudan.org/en/feed", name: "Radio Dabanga", theater: "africa", unfiltered: true },
];

/**
 * 하이브리드전·사보타주 — 해저케이블·파이프라인·사이버·GPS재밍·정보작전 등 회색지대.
 * 전쟁 피드만으로는 안 잡히는 인프라 공격·비대칭 위협을 지정학 RSS에 보강.
 */
const HYBRID_WARFARE_GOOGLE: NewsFeedDef[] = [
  {
    url: G(
      '("hybrid warfare" OR "hybrid war" OR "hybrid threat" OR "gray zone" OR "grey zone") (Russia OR China OR Iran OR NATO OR Europe OR Ukraine OR sabotage OR cyber OR espionage)',
    ),
    name: "Google News · Hybrid Warfare",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(sabotage OR sabotaged OR "suspected sabotage") (pipeline OR cable OR railway OR airport OR "power grid" OR "critical infrastructure" OR factory OR depot) (Russia OR Ukraine OR Europe OR Baltic OR NATO OR China OR Iran)',
    ),
    name: "Google News · Sabotage · Infrastructure",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("undersea cable" OR "subsea cable" OR "submarine cable" OR "fiber optic cable") (cut OR damaged OR severed OR sabotage OR rupture OR attack OR "anchor drag") (Baltic OR Taiwan OR Europe OR NATO OR Russia OR China OR Red Sea)',
    ),
    name: "Google News · Undersea Cable Attack",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("Nord Stream" OR Balticconnector OR "Balticconnector" OR "gas pipeline" OR "oil pipeline") (sabotage OR explosion OR rupture OR damaged OR blast OR investigation) (Baltic OR Europe OR Russia OR Ukraine OR NATO)',
    ),
    name: "Google News · Pipeline Sabotage",
    theater: "russia-ukraine",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(cyberattack OR "cyber attack" OR "cyber strike" OR "state-sponsored hack" OR "APT" OR ransomware) ("critical infrastructure" OR military OR government OR "power grid" OR Russia OR China OR Iran OR "North Korea" OR Ukraine OR NATO)',
    ),
    name: "Google News · Cyber · Hybrid",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("GPS jamming" OR "GNSS jamming" OR "GPS spoofing" OR "electronic warfare" OR "EW attack") (Baltic OR Kaliningrad OR "Black Sea" OR aviation OR shipping OR NATO OR Russia OR Ukraine OR Finland OR Estonia)',
    ),
    name: "Google News · GPS Jamming · EW",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(disinformation OR "influence operation" OR "election interference" OR "information warfare" OR "cognitive warfare" OR "propaganda campaign") (Russia OR China OR Iran OR NATO OR Ukraine OR hybrid OR sabotage)',
    ),
    name: "Google News · Info Ops · Disinfo",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(사보타주 OR 하이브리드전 OR "하이브리드 전쟁" OR 회색지대 OR "해저 케이블" OR "해저케이블" OR GPS재밍 OR "전자전") (러시아 OR 중국 OR 나토 OR 우크라이나 OR 유럽 OR 공격 OR 파손)',
    ),
    name: "Google News · Hybrid · Sabotage · KO",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
];

const RUSSIA_UKRAINE: NewsFeedDef[] = [
  { url: "https://feeds.bbci.co.uk/news/world/europe/rss.xml", name: "BBC", theater: "russia-ukraine" },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/Europe.xml", name: "NYT", theater: "russia-ukraine" },
  { url: "https://www.aljazeera.com/xml/rss/all.xml", name: "Al Jazeera", theater: "russia-ukraine" },
  { url: "https://feeds.reuters.com/Reuters/worldNews", name: "Reuters", theater: "russia-ukraine" },
  { url: "https://kyivindependent.com/feed/", name: "Kyiv Independent", theater: "russia-ukraine", unfiltered: true },
  { url: "https://www.pravda.com.ua/eng/rss/", name: "Ukrainska Pravda", theater: "russia-ukraine", unfiltered: true },
  { url: "https://www.kyivpost.com/feed", name: "Kyiv Post", theater: "russia-ukraine", unfiltered: true },
  { url: "https://english.nv.ua/rss/all.xml", name: "NV", theater: "russia-ukraine", unfiltered: true },
  { url: "https://www.ukrinform.net/rss/block-lastnews", name: "Ukrinform", theater: "russia-ukraine", unfiltered: true },
  { url: "https://tass.com/rss/v2.xml", name: "TASS", theater: "russia-ukraine" },
  { url: "https://www.rt.com/rss/news/", name: "RT", theater: "russia-ukraine" },
  { url: "https://www.themoscowtimes.com/rss/news", name: "Moscow Times", theater: "russia-ukraine" },
  { url: "https://meduza.io/rss/en/all", name: "Meduza", theater: "russia-ukraine" },
  { url: "https://www.oryxspioenkop.com/feeds/posts/default", name: "Oryx", theater: "russia-ukraine" },
  // ISW: 공개 RSS 없음 → 구글 뉴스 검색으로 대체
  { url: G("site:understandingwar.org Ukraine"), name: "ISW", theater: "russia-ukraine", unfiltered: true },
  { url: G("Russia Ukraine war military"), name: "Google News", theater: "russia-ukraine", unfiltered: true },
  { url: G("Ukraine missile OR drone strike Russia"), name: "Google News", theater: "russia-ukraine", unfiltered: true },
  { url: G("Ukraine front line offensive Russia"), name: "Google News", theater: "russia-ukraine", unfiltered: true },
];

/**
 * 대중국 심층 OSINT — 싱크탱크·공식 발표·정찰/봉쇄 신호 검색 쿼리.
 * 무료 Google News RSS 검색만 쓴다(유료 API 없음). 발행처가 원문을 감추므로 제목·요약으로만 읽는다.
 */
const CHINA_OSINT_GOOGLE: NewsFeedDef[] = [
  {
    url: G('site:amti.csis.org (South China Sea OR Taiwan OR Spratly OR Paracel OR "Fiery Cross")'),
    name: "AMTI (CSIS)",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:chinapower.csis.org (PLA OR Taiwan OR military OR "South China Sea")'),
    name: "ChinaPower (CSIS)",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:airuniversity.af.edu/CASI (PLA OR China OR "Rocket Force" OR Taiwan)'),
    name: "CASI (USAF)",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:jamestown.org "China Brief" (PLA OR Taiwan OR military)'),
    name: "Jamestown China Brief",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:mnd.gov.tw (PLA OR incursion OR "Taiwan Strait" OR ADIZ OR exercise)'),
    name: "Taiwan MND",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:mod.go.jp (China OR Taiwan OR "Miyako" OR "Osumi" OR "PLA Navy" OR "joint exercise")'),
    name: "Japan MoD · JS",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:pacom.mil (China OR Taiwan OR "South China Sea" OR "Taiwan Strait")'),
    name: "INDOPACOM",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('site:mod.gov.cn (Taiwan OR "South China Sea" OR exercise OR "Rocket Force" OR spokesperson)'),
    name: "China MND · KO",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('(MOFCOM OR 商务部) (export control OR rare earth OR gallium OR germanium OR antimony OR graphite OR semiconductor)'),
    name: "Google News · China Export Controls",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G('(MSA OR 海事局 OR 航行警告) (live-fire OR "navigation warning" OR "firing zone" OR Taiwan Strait OR "South China Sea")'),
    name: "Google News · China Navigation Warnings",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('("Rocket Force" OR PLARF OR "silo field" OR "Yumen" OR "Hami" OR "Jilantai") (missile OR test OR ICBM OR silo)'),
    name: "Google News · PLARF",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G('(Taiwan OR "Taiwan Strait") ("blockade" OR "quarantine" OR "live-fire" OR ADIZ OR "median line" OR "incursion") (China OR PLA)'),
    name: "Google News · Taiwan Blockade Signals",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
];

/**
 * 대러시아 심층 OSINT 피드 (2026-12-20 추가) — 전문 OSINT·제재·전시경제·사이버·아프리카·북극·우주.
 * 주소는 src/data/russiaOsintSources.ts에서 이 환경 응답을 확인한 것만 쓴다.
 * ISW·EU 이사회는 직접 페이지가 403이라 Google News 사이트 질의로 받는다.
 */
const RUSSIA_OSINT_FEEDS: NewsFeedDef[] = [
  {
    url: G('site:understandingwar.org ("Russian Offensive Campaign Assessment" OR Ukraine OR Russia)'),
    name: "Google News · ISW 러시아 공세 평가",
    theater: "russia-ukraine",
    unfiltered: true,
  },
  {
    url: G('site:csis.org (Russia OR Ukraine OR "Russia and Eurasia") (military OR sanctions OR economy)'),
    name: "Google News · CSIS 러시아·유라시아",
    theater: "russia-ukraine",
    unfiltered: true,
  },
  {
    url: G('site:chathamhouse.org (Russia OR Ukraine OR "Russia and Eurasia")'),
    name: "Google News · Chatham House 러시아",
    theater: "russia-ukraine",
    unfiltered: true,
  },
  {
    url: "https://ofac.treasury.gov/rss.xml",
    name: "OFAC · Recent Actions",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G("site:consilium.europa.eu Russia sanctions OR restrictive measures OR shadow fleet OR price cap"),
    name: "Google News · EU 대러 제재",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G('("Urals crude" OR "Russian oil revenue" OR "oil price cap" OR "shadow fleet" OR "refinery outage") (Russia OR Russian OR discount OR refinery)'),
    name: "Google News · 우랄유·러시아 정유",
    theater: "russia-ukraine",
    topic: "economy",
    unfiltered: true,
  },
  {
    url: G('(Russia OR Russian) (rupee OR rouble OR dirham OR lira OR vostro OR re-export OR "third-country" OR "shadow insurance" OR Ingosstrakh OR "price cap") (India OR UAE OR Turkey OR Türkiye OR sanctions OR payment)'),
    name: "Google News · 러시아 우회 결제·그림자 보험",
    theater: "global",
    topic: "economy",
    unfiltered: true,
  },
  {
    url: "https://www.cisa.gov/news.xml",
    name: "CISA · News",
    theater: "global",
    unfiltered: true,
  },
  {
    url: "https://www.ncsc.gov.uk/api/1/services/v1/news-rss-feed.xml",
    name: "UK NCSC · News",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G('(Sandworm OR APT28 OR APT29 OR "Fancy Bear" OR "Cozy Bear" OR "Midnight Blizzard" OR "Forest Blizzard") (cyber OR malware OR wiper OR espionage OR "power grid" OR telecom)'),
    name: "Google News · GRU·SVR 사이버(샌드웜·APT28·APT29)",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G('("Africa Corps" OR "Африканский корпус" OR Wagner) (Mali OR Niger OR "Burkina Faso" OR "Central African Republic" OR Libya) (Russia OR Russian OR mercenary OR mining OR gold)'),
    name: "Google News · 아프리카 군단·바그너",
    theater: "africa",
    unfiltered: true,
  },
  {
    url: G('(Tartus OR Khmeimim OR Latakia OR Hmeimim) (Russia OR Russian) (navy OR "air base" OR logistics OR withdrawal OR "Il-76" OR transport)'),
    name: "Google News · 타르투스·흐메이밈 병참",
    theater: "middle-east",
    unfiltered: true,
  },
  {
    url: G('("Northern Sea Route" OR "Северный морской путь" OR NSR OR "nuclear icebreaker" OR Rosatomflot OR "Project 22220") (Russia OR Russian OR transit OR convoy OR sanctions)'),
    name: "Google News · 북극항로·원자력 쇄빙선",
    theater: "arctic",
    unfiltered: true,
  },
  {
    url: G('(Nagurskoye OR "Alexandra Land" OR Kotelny OR Tiksi OR "Franz Josef Land" OR "New Siberian Islands") (Russia OR Russian OR military OR "air base" OR Arctic)'),
    name: "Google News · 러시아 북극 전진기지",
    theater: "arctic",
    unfiltered: true,
  },
  {
    url: G('(Kosmos OR Cosmos) (satellite OR ASAT OR "close approach" OR conjunction OR debris OR inspection) (Russia OR Russian OR military OR space)'),
    name: "Google News · 코스모스 위성·ASAT",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G('(sabotage OR arson OR "hybrid attack") ("defense plant" OR "drone factory" OR "military logistics" OR railway OR "undersea cable" OR "GPS spoofing") (Russia OR Russian OR Baltic OR Poland OR Germany OR Estonia OR Lithuania)'),
    name: "Google News · 러시아 하이브리드 사보타주",
    theater: "global",
    unfiltered: true,
  },
];

const CHINA_TAIWAN: NewsFeedDef[] = [
  { url: "https://feeds.bbci.co.uk/news/world/asia/rss.xml", name: "BBC", theater: "china-taiwan" },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/AsiaPacific.xml", name: "NYT", theater: "china-taiwan" },
  { url: "https://feeds.reuters.com/Reuters/worldNews", name: "Reuters", theater: "china-taiwan" },
  {
    url: G('(Taiwan OR "South China Sea") AND (military OR "PLA" OR "White House")'),
    name: "Google News",
    theater: "china-taiwan",
    unfiltered: true,
  },
  {
    url: G("China Taiwan military strait tension"),
    name: "Google News",
    theater: "china-taiwan",
    unfiltered: true,
  },
  {
    url: G("PLA Taiwan invasion exercise"),
    name: "Google News",
    theater: "china-taiwan",
    unfiltered: true,
  },
  {
    url: G(
      '("US China" OR "US-China" OR "United States China" OR "great power competition") (military OR navy OR "South China Sea" OR Taiwan OR Indo-Pacific OR rivalry)',
    ),
    name: "Google News · US–China Rivalry",
    theater: "china-taiwan",
    unfiltered: true,
  },
  {
    url: G(
      '("South China Sea" OR Scarborough OR Spratly OR Paracel OR "West Philippine Sea") (China OR Philippines OR Vietnam OR navy OR militia OR confrontation)',
    ),
    name: "Google News · South China Sea",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("South China Sea" OR "nine-dash" OR "nine dash" OR "artificial island" OR "militarized island" OR Mischief OR Fiery OR Subi OR "Woody Island") (PLA OR PLAN OR China OR Beijing OR base OR runway OR missile OR radar)',
    ),
    name: "Google News · SCS · Islands · PLA",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("South China Sea" OR "West Philippine Sea" OR Scarborough OR "Second Thomas" OR Ayungin OR "Reed Bank" OR "BRP Sierra Madre") (Philippines OR Manila OR "coast guard" OR "water cannon" OR blockade OR confrontation OR militia)',
    ),
    name: "Google News · SCS · Philippines Clash",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("South China Sea" OR "freedom of navigation" OR FONOP OR "Taiwan Strait transit") (US OR Navy OR "7th Fleet" OR Australia OR Britain OR Japan OR "allied transit" OR destroyer OR carrier)',
    ),
    name: "Google News · SCS · FONOP · Allies",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("South China Sea" OR Paracel OR Spratly OR "West Philippine Sea") (Vietnam OR Hanoi OR Malaysia OR Indonesia OR Natuna OR Brunei OR ASEAN OR "code of conduct" OR claim OR EEZ)',
    ),
    name: "Google News · SCS · Claimants · ASEAN",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '("남중국해" OR "서필리핀해" OR 스프래틀리 OR 파라셀 OR 스카보로) (중국 OR 필리핀 OR 베트남 OR 해경 OR 해군 OR 분쟁 OR 대치 OR PLA)',
    ),
    name: "Google News · SCS · KO",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      '(Guam OR "Philippine Sea" OR "first island chain" OR "second island chain" OR "Pacific Fleet") (China OR PLA OR US OR Navy OR missile OR base)',
    ),
    name: "Google News · Pacific Theater",
    theater: "china-taiwan",
    topic: "defense",
    unfiltered: true,
  },
  ...CHINA_OSINT_GOOGLE,
];

const KOREA: NewsFeedDef[] = [
  { url: "https://feeds.bbci.co.uk/news/world/asia/rss.xml", name: "BBC", theater: "korea" },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/AsiaPacific.xml", name: "NYT", theater: "korea" },
  { url: "https://feeds.reuters.com/Reuters/worldNews", name: "Reuters", theater: "korea" },
  {
    url: "https://www.yna.co.kr/rss/northkorea.xml",
    name: "연합뉴스 북한",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '("North Korea" OR DPRK OR Pyongyang) (missile OR ICBM OR SLBM OR "ballistic missile" OR "cruise missile") site:yna.co.kr',
    ),
    name: "Yonhap · NK Missile",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '("North Korea" OR DPRK OR Pyongyang) (missile OR nuclear OR launch OR ICBM) site:dailynk.com',
    ),
    name: "Daily NK · Missile",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '("North Korea" OR DPRK OR KCNA OR Pyongyang) (missile OR satellite OR launch OR "ballistic") (site:kcna.kp OR site:korean-central-news-agency.com OR "Korean Central News Agency")',
    ),
    name: "KCNA · Missile",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '(North Korea OR Pyongyang) AND (missile OR nuclear OR "Kim Jong Un") AND (site:nknews.org OR site:dailynk.com OR site:yna.co.kr)',
    ),
    name: "Google News",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G("Korean peninsula DMZ tension military"),
    name: "Google News",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '("South Korea" OR Seoul OR USFK OR "Korean peninsula") (missile OR North OR China OR "combined exercise" OR trilateral OR defense)',
    ),
    name: "Google News · Korea Security",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '("South Korea" OR Seoul OR ROK) (warn OR warning OR threat OR threaten OR criticiz OR condemn OR sanction OR pressure OR slam OR accuse OR "foreign ministry" OR spokeswoman OR remarks OR statement) (China OR Beijing OR Pyongyang OR "North Korea" OR Moscow OR Tokyo OR Washington OR Japan OR Russia)',
    ),
    name: "Google News · Remarks aimed at Korea",
    theater: "korea",
    unfiltered: true,
  },
  // —— 대북한 심층 OSINT·공식 피드 (2026-12-19 추가) ——
  // 통일부북한정보포털·보도, 합참·국방부 발표, 일본 방위성·해상보안청, 38 North·Beyond Parallel,
  // UN·OFAC 대북 제재, 핵·미사일 거점 동향을 구글 뉴스 사이트 질의로 받는다.
  {
    url: G("site:unikorea.go.kr (북한 OR 대북 OR 통일 OR 북한이탈주민)"),
    name: "통일부 · 북한정보포털",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G('(합참 OR "Joint Chiefs of Staff" OR 국방부) (북한 OR 북한군) (미사일 OR 발사 OR 탐지 OR 훈련)'),
    name: "Google News · 합참·국방부 대북",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G("(site:mod.go.jp OR site:kaiho.mlit.go.jp) 北朝鮮 (ミサイル OR 弾道 OR 衛星 OR 航行警報)"),
    name: "Google News · 일본 방위성·해상보안청",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G('("38 North" OR "Beyond Parallel" OR "NK News" OR "Daily NK" OR "NK Leadership Watch") (North Korea OR DPRK) (missile OR nuclear OR satellite OR Kim OR enrichment)'),
    name: "Google News · DPRK OSINT",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G('(North Korea OR DPRK) (UN sanctions OR OFAC OR "1718 Committee" OR "Panel of Experts" OR sanctions)'),
    name: "Google News · 대북 제재",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G("북한 (우라늄 농축 OR 핵시설 OR 영변 OR 풍계리 OR 동창리 OR 신포 OR 나진 OR 강선) (위성 OR 열점 OR 움직임 OR 가동 OR 환적)"),
    name: "Google News · 북한 핵·미사일 거점",
    theater: "korea",
    unfiltered: true,
  },
  // —— 북한 사이버 자금줄·현지지도·장마당·북중 국경 (2026-12-20) ——
  {
    url: G('(CISA OR FBI OR KISA OR "보호나라") (Lazarus OR Andariel OR Kimsuky OR "Hidden Cobra" OR TraderTraitor OR APT38 OR "North Korea") (cyber OR crypto OR ransomware OR advisory OR hacking OR theft)'),
    name: "Google News · 북한 사이버 권고(CISA·FBI·KISA)",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G('(Lazarus OR Andariel OR Kimsuky OR TraderTraitor OR "Hidden Cobra" OR BlueNoroff) (crypto OR exchange OR wallet OR "defense" OR hacking OR theft) (North Korea OR DPRK OR 북한)'),
    name: "Google News · 북한 해킹 자금줄",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G("김정은 현지지도 (군수 OR 미사일 OR 핵 OR 경제 OR 공장 OR 농장 OR 민생 OR 주택)"),
    name: "Google News · 김정은 현지지도",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G('(데일리NK OR RFA OR 자유아시아방송 OR "Daily NK") (북한 OR 장마당 OR 물가 OR 환율 OR 쌀값 OR 국경 OR 밀수 OR 돈주)'),
    name: "Google News · 북한 장마당·물가",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G("(단둥 OR 신의주 OR 훈춘 OR 원정 OR 두만강 OR 압록강) (통관 OR 국경 OR 물류 OR 교역 OR 화물) (북한 OR 북중)"),
    name: "Google News · 북중 국경 물류",
    theater: "korea",
    unfiltered: true,
  },
];

/** CRINK theater-news 보조 (허브 모니터와 분리 — 속보 스트림용) */
const CRINK_THEATER_NEWS: NewsFeedDef[] = crinkTheaterNewsSources()
  .filter((s) => Boolean(s.feedUrl))
  .map((s) => ({
    url: s.feedUrl!,
    name: s.label,
    theater: HUB_TO_THEATER[s.hub],
    unfiltered: true,
  }));

/**
 * 중·러·이·북 감시 — 4국을 가로지르는 CRINK 횡단 피드(2026-12-20).
 * 싱크탱크(CSIS Missile Threat·ChinaPower·Beyond Parallel·AMTI·38 North·RUSI·Bellingcat),
 * 공식 기관(IAEA·UN·DOJ·FBI·CISA), 협상 채널 질의를 속보 스트림에 함께 싣는다.
 * 주소 검증은 `src/data/crinkWatchFeeds.ts`에 적어 두었다.
 */
const CRINK_WATCH_FEEDS_DEF: NewsFeedDef[] = crinkWatchFeedDefs().map((f) => ({
  url: f.url,
  name: f.name,
  theater: f.theater,
  unfiltered: true,
}));

const JAPAN: NewsFeedDef[] = [
  // 와이어는 지정학 키워드 필터 통과분만 (unfiltered 금지)
  { url: "https://feeds.bbci.co.uk/news/world/asia/rss.xml", name: "BBC", theater: "japan" },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/AsiaPacific.xml", name: "NYT", theater: "japan" },
  { url: "https://feeds.reuters.com/Reuters/worldNews", name: "Reuters", theater: "japan" },
  {
    url: "https://www.japantimes.co.jp/feed/",
    name: "Japan Times",
    theater: "japan",
    // 내정·사회 혼입 방지 — THEATER_RELEVANCE / isJapanGeopoliticsNews로 거름
  },
  {
    url: G(
      `${JAPAN_GEOPOLITICS_QUERY_ANCHOR} AND ${JAPAN_GEOPOLITICS_QUERY_TOPIC} AND (site:kyodonews.net OR site:nikkei.com OR site:japantimes.co.jp OR site:nhk.or.jp OR site:reuters.com)`,
    ),
    name: "Google News · Japan Security",
    theater: "japan",
    unfiltered: true,
  },
  {
    url: G(
      '(Japan OR SDF OR Okinawa OR Senkaku OR Kuril OR "Northern Territories") (military OR missile OR PLA OR Russia OR "coast guard" OR "gray zone" OR defense OR drill OR deployment)',
    ),
    name: "Google News · Japan Military",
    theater: "japan",
    unfiltered: true,
  },
  {
    url: G(
      '(AUKUS OR Quad OR "Indo-Pacific" OR "US-Japan" OR "Japan Australia" OR "Japan South Korea" OR trilateral) (defense OR security OR submarine OR alliance OR exercise OR deterrence)',
    ),
    name: "Google News · AUKUS · Quad · Japan",
    theater: "japan",
    unfiltered: true,
  },
  {
    url: G(
      '(Japan OR SDF OR "Self-Defense Force") (China OR PLA OR Russia OR Kuril OR "Northern Territories" OR Taiwan OR counterstrike OR "extended deterrence" OR "defense budget" OR "remote islands" OR Nansei OR Yonaguni)',
    ),
    name: "Google News · Japan · Indo-Pacific Defense",
    theater: "japan",
    unfiltered: true,
  },
  {
    url: G(
      '(Japan OR Tokyo OR SDF) ("North Korea" OR Pyongyang OR abductee OR ICBM OR "ballistic missile") (security OR defense OR intercept OR sanction)',
    ),
    name: "Google News · Japan–North Korea",
    theater: "japan",
    unfiltered: true,
  },
];

const SOUTH_ASIA: NewsFeedDef[] = [
  { url: "https://feeds.bbci.co.uk/news/world/asia/rss.xml", name: "BBC", theater: "south-asia" },
  { url: "https://rss.nytimes.com/services/xml/rss/nyt/AsiaPacific.xml", name: "NYT", theater: "south-asia" },
  { url: "https://feeds.reuters.com/Reuters/worldNews", name: "Reuters", theater: "south-asia" },
  {
    url: G(
      '(India OR Modi) AND (geopolitics OR "foreign policy" OR security) AND (site:thehindu.com OR site:indianexpress.com)',
    ),
    name: "Google News · India",
    theater: "south-asia",
    unfiltered: true,
  },
  {
    url: G('("Line of Actual Control" OR India OR Pakistan) AND (border OR tension)'),
    name: "Google News · LAC",
    theater: "south-asia",
    unfiltered: true,
  },
  {
    url: G("India Pakistan military Kashmir conflict"),
    name: "Google News",
    theater: "south-asia",
    unfiltered: true,
  },
  {
    url: G("Afghanistan Taliban military strike"),
    name: "Google News",
    theater: "south-asia",
    unfiltered: true,
  },
  {
    url: G(
      '("Indian Ocean" OR Maldives OR "Bay of Bengal" OR Andaman OR "Sri Lanka" OR Hambantota) (navy OR China OR India OR port OR base OR security)',
    ),
    name: "Google News · Indian Ocean",
    theater: "south-asia",
    unfiltered: true,
  },
  {
    url: G(
      '(India OR Pakistan OR Bangladesh OR Myanmar) (navy OR missile OR border OR "Chinese port" OR BRI OR "string of pearls")',
    ),
    name: "Google News · South Asia Security",
    theater: "south-asia",
    unfiltered: true,
  },
];

/** 동남아 — 지정학(남중국해·미얀마 등)만. topic=defense, 지경학 피드와 분리 */
const SOUTHEAST_ASIA: NewsFeedDef[] = [
  {
    url: G(
      `(ASEAN OR Vietnam OR Philippines OR Indonesia OR Malaysia OR Myanmar OR "South China Sea" OR Scarborough OR Spratly OR Malacca OR Tatmadaw OR Arakan) (military OR navy OR militia OR PLA OR confrontation OR missile OR exercise OR "coast guard" OR junta OR rebel OR strike) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · SE Asia Security",
    theater: "southeast-asia",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `("South China Sea" OR "West Philippine Sea" OR Scarborough OR Spratly OR Paracel) (PLA OR PLAN OR "coast guard" OR militia OR confrontation OR navy OR Philippines OR Vietnam) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · South China Sea",
    theater: "southeast-asia",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `("Second Thomas Shoal" OR Ayungin OR Scarborough OR "West Philippine Sea" OR "BRP Sierra Madre" OR "Reed Bank") (Philippines OR "coast guard" OR China OR "water cannon" OR blockade OR resupply OR collision) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · SCS · PH–CN Flashpoints",
    theater: "southeast-asia",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Natuna OR "North Natuna" OR Paracel OR Spratly OR "Vanguard Bank" OR Luconia OR "Louisa Reef") (Indonesia OR Vietnam OR Malaysia OR Brunei OR China OR EEZ OR navy OR "coast guard" OR militia OR fishing) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · SCS · Natuna · Claimants",
    theater: "southeast-asia",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `("South China Sea" OR "code of conduct" OR "ASEAN China") (ASEAN OR diplomacy OR summit OR mediation OR claim OR arbitration OR UNCLOS) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · SCS · ASEAN Diplomacy",
    theater: "southeast-asia",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Myanmar OR Burma OR Tatmadaw OR Rakhine OR Arakan OR PDF OR "military council") (military OR junta OR rebel OR strike OR offensive OR militia OR airstrike) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Myanmar Conflict",
    theater: "southeast-asia",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Philippines OR Marawi OR "Abu Sayyaf" OR Moro OR Indonesia OR Malaysia) (military OR navy OR militia OR terror OR base OR exercise OR China) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · SE Asia Insurgency",
    theater: "southeast-asia",
    topic: "defense",
    unfiltered: true,
  },
];

/** 남미 — 지정학(국경·무장·외세 군사)만. topic=defense */
const SOUTH_AMERICA: NewsFeedDef[] = [
  {
    url: G(
      `(Venezuela OR Guyana OR Essequibo OR Colombia OR FARC OR ELN) (military OR militia OR border OR navy OR missile OR deployment OR clash OR armed) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · LatAm Frontline",
    theater: "south-america",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Venezuela OR Maduro OR Caracas) (military OR Russia OR Iran OR China OR sanction OR navy OR base OR missile) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Venezuela Security",
    theater: "south-america",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Brazil OR Argentina OR Chile OR Peru OR Bolivia OR Ecuador) (military OR navy OR border OR exercise OR Russia OR China OR "security cooperation" OR base) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · South America Military",
    theater: "south-america",
    topic: "defense",
    unfiltered: true,
  },
];

/** 아프리카 — 지정학(사헬·수단·콩고 등)만. topic=defense */
const AFRICA: NewsFeedDef[] = [
  {
    url: G(
      `(Sahel OR Mali OR Niger OR Burkina OR Wagner OR "Africa Corps") (military OR militia OR jihad OR coup OR strike OR drone OR Russia OR junta) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Sahel Conflict",
    theater: "africa",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Sudan OR Darfur OR RSF OR Hemedti OR "Rapid Support") (military OR militia OR war OR strike OR offensive OR siege) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Sudan War",
    theater: "africa",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Congo OR DRC OR M23 OR Rwanda OR Somalia OR "Al-Shabaab" OR Libya OR Haftar OR Ethiopia OR Tigray) (military OR militia OR rebel OR war OR offensive OR drone) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Africa Frontline",
    theater: "africa",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(
      `(Nigeria OR "Boko Haram" OR ISWAP OR Mozambique OR "Cabo Delgado" OR Chad OR CAR) (military OR militia OR jihad OR strike OR insurgency) ${CONFLICT_NEWS_NEGATIVES}`,
    ),
    name: "Google News · Africa Insurgency",
    theater: "africa",
    topic: "defense",
    unfiltered: true,
  },
];

/** 북극 — 항로·자원·군사 주권 경쟁 */
const ARCTIC: NewsFeedDef[] = [
  {
    url: G(
      '(Arctic OR "Northern Sea Route" OR "Northwest Passage" OR Svalbard OR Greenland) (military OR navy OR Russia OR NATO OR China OR security OR base OR icebreaker)',
    ),
    name: "Google News · Arctic Security",
    theater: "arctic",
    unfiltered: true,
  },
  {
    url: G(
      '(Arctic OR "High North" OR Barents OR "Arctic Council") (Russia OR Norway OR "United States" OR Canada OR NATO OR submarine OR radar)',
    ),
    name: "Google News · High North",
    theater: "arctic",
    unfiltered: true,
  },
  {
    url: G(
      '("Northern Sea Route" OR "Arctic shipping" OR icebreaker OR "Arctic LNG") (Russia OR China OR sanction OR military)',
    ),
    name: "Google News · Arctic Route",
    theater: "arctic",
    unfiltered: true,
  },
];

/** 대서양 — NATO·GIUK·대서양 동맹 해역 */
const ATLANTIC: NewsFeedDef[] = [
  {
    url: G(
      '("North Atlantic" OR GIUK OR "GIUK gap" OR Iceland OR Greenland OR "Atlantic Fleet") (NATO OR submarine OR Russia OR navy OR patrol OR exercise)',
    ),
    name: "Google News · North Atlantic",
    theater: "atlantic",
    unfiltered: true,
  },
  {
    url: G(
      '(NATO OR "North Atlantic") (submarine OR "anti-submarine" OR "maritime security" OR convoy OR "sea lines") (Russia OR Atlantic OR Arctic)',
    ),
    name: "Google News · NATO Atlantic",
    theater: "atlantic",
    unfiltered: true,
  },
  {
    url: G(
      '("Atlantic Alliance" OR "transatlantic" OR "US Navy" OR "Second Fleet") (Atlantic OR Europe OR Russia OR deployment OR exercise)',
    ),
    name: "Google News · Transatlantic Defense",
    theater: "atlantic",
    unfiltered: true,
  },
];

const SHARED_ECONOMY: NewsFeedDef[] = [
  {
    url: "https://www.cbr.ru/rss/RssNews",
    name: "Bank of Russia · CBR",
    theater: "russia-ukraine",
    // 기준금리·외환 결정은 트레이더 판 소식이다. 안보 판에 목록·통계 페이지가 섞였다(2026-12-23 13차 점검). 안보 판 목록(`RUSSIA_OSINT_FEEDS`)에서 옮겼다 — 거기 있으면 기본 판 빌드가 받아 안보 목록에 실렸다(14차 점검)
    topic: "economy",
    unfiltered: true,
  },
  // —— 시장 와이어 (속보 뼈대) ——
  {
    url: "https://feeds.reuters.com/reuters/businessNews",
    name: "Reuters Business",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },
  {
    url: "https://feeds.content.dowjones.io/public/rss/RSSMarketsMain",
    name: "WSJ Markets",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },
  {
    url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100003114",
    name: "CNBC",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },
  {
    url: "https://www.ft.com/?format=rss",
    name: "Financial Times",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },
  {
    url: "https://feeds.bbci.co.uk/news/business/rss.xml",
    name: "BBC Business",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },
  {
    url: "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml",
    name: "NYT Business",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },
  {
    url: "https://feeds.bloomberg.com/markets/news.rss",
    name: "Bloomberg Markets",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },

  // —— AI · 빅테크 ——
  {
    url: G(
      '(Apple OR Microsoft OR Google OR Alphabet OR Amazon OR Meta OR "OpenAI" OR Netflix) (stock OR earnings OR revenue OR AI OR cloud OR antitrust)',
    ),
    name: "Google · Big Tech",
    theater: "global",
    topic: "economy",
    econGenre: "tech",
    unfiltered: true,
  },
  {
    url: G(
      '("OpenAI" OR Anthropic OR "Google DeepMind" OR "Microsoft Copilot" OR ChatGPT OR "generative AI") (funding OR valuation OR partnership OR enterprise)',
    ),
    name: "Google · AI Labs",
    theater: "global",
    topic: "economy",
    econGenre: "tech",
    unfiltered: true,
  },
  {
    url: G(
      '(Amazon OR AWS OR "Microsoft Azure" OR "Google Cloud" OR Oracle) (cloud OR "data center" OR capex OR AI)',
    ),
    name: "Google · Cloud Majors",
    theater: "global",
    topic: "economy",
    econGenre: "tech",
    unfiltered: true,
  },

  // —— 반도체 (엔비디아·파운드리·장비) ——
  {
    url: G(
      '(Nvidia OR TSMC OR ASML OR "SK hynix" OR Samsung OR Intel OR AMD OR Broadcom OR Qualcomm) (chip OR semiconductor OR GPU OR foundry OR earnings)',
    ),
    name: "Google · Chip Majors",
    theater: "global",
    topic: "economy",
    econGenre: "chips",
    unfiltered: true,
  },
  {
    url: G(
      '(Nvidia OR "Jensen Huang") (GPU OR AI OR "data center" OR Blackwell OR CUDA)',
    ),
    name: "Google · Nvidia",
    theater: "global",
    topic: "economy",
    econGenre: "chips",
    unfiltered: true,
  },
  {
    url: G(
      '(TSMC OR "Taiwan Semiconductor") (capacity OR fab OR Apple OR Nvidia OR "advanced node")',
    ),
    name: "Google · TSMC",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "chips",
    unfiltered: true,
  },
  {
    url: G(
      '(ASML OR "extreme ultraviolet" OR EUV) (lithography OR chip OR semiconductor)',
    ),
    name: "Google · ASML",
    theater: "global",
    topic: "economy",
    econGenre: "chips",
    unfiltered: true,
  },
  {
    url: G(
      '("export control" OR "chip ban" OR "CHIPS Act") (China OR Huawei OR semiconductor OR Nvidia)',
    ),
    name: "Google · Chip Controls",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "chips",
    unfiltered: true,
  },

  // —— 전기차 · 모빌리티 · 배터리 ——
  {
    url: G(
      '(Tesla OR BYD OR Toyota OR Hyundai OR "Volkswagen" OR Rivian) (EV OR "electric vehicle" OR delivery OR earnings OR Autopilot)',
    ),
    name: "Google · EV Makers",
    theater: "global",
    topic: "economy",
    econGenre: "auto",
    unfiltered: true,
  },
  {
    url: G(
      '(CATL OR Panasonic OR "LG Energy" OR "Samsung SDI" OR "solid-state battery") (battery OR EV OR gigafactory)',
    ),
    name: "Google · Batteries",
    theater: "global",
    topic: "economy",
    econGenre: "auto",
    unfiltered: true,
  },
  {
    url: G(
      '(Tesla OR "Elon Musk") (stock OR Robotaxi OR Optimus OR energy OR Gigafactory)',
    ),
    name: "Google · Tesla",
    theater: "global",
    topic: "economy",
    econGenre: "auto",
    unfiltered: true,
  },

  // —— 에너지 · 원유 · 가스 · 원자재 자산 (지경학 핵심) ——
  {
    url: G(
      '("Exxon Mobil" OR ExxonMobil OR Chevron OR Shell OR BP OR TotalEnergies OR Aramco OR Equinor OR ConocoPhillips OR Eni) (oil OR gas OR LNG OR crude OR earnings OR dividend OR upstream OR downstream)',
    ),
    name: "Google · Oil Majors",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '(Brent OR WTI OR "crude oil" OR "oil price" OR "oil prices" OR "oil futures" OR "oil inventory" OR "EIA inventory" OR "API inventory") (price OR rally OR plunge OR barrel OR futures OR market)',
    ),
    name: "Google · Crude · Brent · WTI",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '(OPEC OR "OPEC+" OR "oil production" OR "production cut" OR "output cut" OR quota OR "spare capacity") (oil OR crude OR barrel OR Saudi OR Russia OR UAE)',
    ),
    name: "Google · OPEC · Production",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '("natural gas" OR LNG OR "Henry Hub" OR TTF OR JKM OR "gas price" OR "gas futures" OR "gas storage") (price OR market OR Europe OR Asia OR US OR export OR import)',
    ),
    name: "Google · Natural Gas · LNG Prices",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '(LNG OR "liquefied natural gas" OR "LNG cargo" OR "LNG tanker" OR "LNG terminal" OR "LNG export" OR "LNG import") (price OR contract OR spot OR Qatar OR US OR Australia OR Europe OR Asia)',
    ),
    name: "Google · LNG Trade · Cargoes",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '(Aramco OR ADNOC OR "QatarEnergy" OR Petronas OR "Petrobras" OR Rosneft OR Gazprom OR "CNPC" OR "Sinopec" OR "Saudi Aramco") (oil OR gas OR LNG OR investment OR IPO OR production OR export)',
    ),
    name: "Google · NOCs · State Energy",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '(Hormuz OR "Strait of Hormuz" OR "Red Sea" OR Suez OR "Bab el-Mandeb") (oil OR crude OR LNG OR tanker OR freight OR insurance OR premium OR disruption OR risk)',
    ),
    name: "Google · Energy Chokepoint Risk",
    theater: "middle-east",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '("oil sanction" OR "energy sanction" OR "oil embargo" OR "price cap" OR "oil price cap" OR "shadow fleet" OR "sanctioned oil") (Russia OR Iran OR Venezuela OR crude OR tanker OR export)',
    ),
    name: "Google · Energy Sanctions · Price Cap",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '("strategic petroleum reserve" OR SPR OR "oil stockpile" OR "emergency oil" OR "IEA release" OR "oil release") (US OR China OR Japan OR IEA OR inventory)',
    ),
    name: "Google · SPR · Oil Stocks",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '(pipeline OR "oil pipeline" OR "gas pipeline" OR "Nord Stream" OR TurkStream OR "Power of Siberia" OR "Keystone" OR "CPC pipeline") (oil OR gas OR LNG OR transit OR tariff OR capacity OR flow OR Europe OR Russia OR China)',
    ),
    name: "Google · Oil · Gas Pipelines",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '("geoeconomics" OR "geo-economics" OR "economic statecraft" OR "weaponized interdependence" OR "friendshoring" OR "nearshoring" OR "de-risking" OR decoupling) (trade OR sanction OR tariff OR investment OR supply OR China OR US OR energy)',
    ),
    name: "Google · Geoeconomics · Statecraft",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(gold OR copper OR silver OR aluminum OR iron OR "iron ore" OR uranium OR wheat OR corn OR soybean OR "commodity price" OR commodities) (price OR futures OR rally OR plunge OR inventory OR market OR trade)',
    ),
    name: "Google · Commodity Assets",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },
  {
    url: G(
      '("oil ETF" OR "energy ETF" OR XLE OR USO OR "crude futures" OR "gas futures" OR "commodity ETF" OR "energy stock") (price OR market OR rally OR plunge OR traders OR investors)',
    ),
    name: "Google · Energy · Commodity Assets Trade",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },
  {
    url: G(
      '(원유 OR 브렌트 OR WTI OR 천연가스 OR LNG OR OPEC OR "에너지 가격" OR 유가) (가격 OR 급등 OR 급락 OR 선물 OR 제재 OR 수출 OR 수입)',
    ),
    name: "Google · Oil · Gas · KO",
    theater: "global",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },

  // —— 해운 · 물류 기업 ——
  {
    url: G(
      '(Maersk OR "MSC" OR COSCO OR Hapag-Lloyd OR "Evergreen Marine" OR "HMM") (freight OR container OR shipping OR rate)',
    ),
    name: "Google · Shipping Lines",
    theater: "global",
    topic: "economy",
    econGenre: "shipping",
    unfiltered: true,
  },
  {
    url: G(
      '("Red Sea" OR Suez OR Hormuz OR Malacca OR "Taiwan Strait" OR "Panama Canal" OR "Bab el-Mandeb" OR Bosporus) (oil OR crude OR LNG OR freight OR shipping OR tanker OR insurance OR logistics OR reroute)',
    ),
    name: "Google · Chokepoint Freight · Oil",
    theater: "global",
    topic: "economy",
    econGenre: "shipping",
    unfiltered: true,
  },
  {
    url: G('"Red Sea" OR Suez OR Hormuz OR "shipping rates" OR "container freight" OR Baltic'),
    name: "Google · Freight Routes",
    theater: "middle-east",
    topic: "economy",
    econGenre: "shipping",
    unfiltered: true,
  },
  {
    url: G(
      '(FedEx OR UPS OR "DHL" OR "Amazon logistics") (shipping OR freight OR supply OR warehouse)',
    ),
    name: "Google · Logistics",
    theater: "global",
    topic: "economy",
    econGenre: "shipping",
    unfiltered: true,
  },

  // —— 인프라 · 광물 · 케이블 ——
  {
    url: G(
      '("critical minerals" OR "rare earth" OR lithium OR cobalt OR nickel) (mining OR China OR Australia OR investment)',
    ),
    name: "Google · Critical Minerals",
    theater: "global",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },
  {
    url: G(
      '("subsea cable" OR "undersea cable" OR "data center") (Google OR Microsoft OR Amazon OR Meta OR investment)',
    ),
    name: "Google · Cables · DC",
    theater: "global",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },
  {
    url: G(
      '("Belt and Road" OR BRI OR AIIB OR "port investment" OR "foreign direct investment") infrastructure',
    ),
    name: "Google · BRI · FDI",
    theater: "global",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },

  // —— 거시·정책 (짧게) ——
  {
    url: G(
      'Fed OR ECB OR "Bank of Japan" OR "Federal Reserve" (rate OR hike OR cut OR inflation)',
    ),
    name: "Google · Central Banks",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      'sanctions OR tariff OR "trade war" OR "export control" OR WTO (China OR US OR EU)',
    ),
    name: "Google · Trade · Sanctions",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: "https://www.imf.org/en/News/RSS",
    name: "IMF News",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },

  // —— 미·중 경쟁 · 중국·아시아 거시/테크 (미국 일변도 방지) ——
  {
    url: G(
      '(China OR Beijing OR PBOC OR "People\'s Bank of China" OR yuan OR renminbi) (GDP OR inflation OR stimulus OR "property" OR "local government debt" OR "industrial policy")',
    ),
    name: "Google · China Macro",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(China OR Beijing OR Chinese) ("industrial policy" OR "Made in China 2025" OR "new productive forces" OR "advanced manufacturing" OR "smart manufacturing" OR robotics OR "industrial robot" OR "factory expansion" OR gigafactory OR "capacity expansion") (EV OR battery OR solar OR semiconductor OR chip OR AI OR shipbuilding OR steel OR export)',
    ),
    name: "Google · China Industrial Policy",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },
  {
    url: G(
      '(China OR Chinese OR Beijing) (BYD OR CATL OR Huawei OR SMIC OR "CRRC" OR Longi OR "Tongwei" OR DJI OR Xiaomi OR "NIO" OR "XPeng" OR "Li Auto") (factory OR plant OR production OR export OR capacity OR EV OR battery OR solar OR chip OR robot OR AI)',
    ),
    name: "Google · China Industry Champions",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "tech",
    unfiltered: true,
  },
  {
    url: G(
      '(China OR Chinese) (solar OR photovoltaic OR "wind power" OR "green hydrogen" OR "power grid" OR "high-speed rail" OR shipbuilding OR "container ship" OR "LNG carrier") (export OR capacity OR investment OR subsidy OR plant)',
    ),
    name: "Google · China Clean Tech · Shipbuilding",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },
  {
    url: G(
      '(Huawei OR Alibaba OR Tencent OR ByteDance OR "SMIC" OR CATL OR BYD OR Xiaomi) (China OR Chinese) (stock OR earnings OR AI OR chip OR EV OR export)',
    ),
    name: "Google · China Tech · Majors",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "tech",
    unfiltered: true,
  },
  {
    url: G(
      '("US China" OR "U.S.-China" OR "China US" OR "trade war" OR "export control" OR "rare earth" OR de-risking OR decoupling OR "entity list" OR "outbound investment") (tariff OR semiconductor OR EV OR solar OR battery OR investment OR sanction)',
    ),
    name: "Google · US–China Rivalry",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '("US China" OR "U.S.-China" OR "China US" OR Washington OR Beijing) (tariff OR "Section 301" OR "chip ban" OR "entity list" OR "outbound investment screen" OR "critical minerals" OR "rare earth export") (economy OR trade OR industry OR semiconductor OR EV)',
    ),
    name: "Google · US–China Economic War",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '("sovereign wealth fund" OR PIF OR "Qatar Investment Authority" OR ADIA OR Mubadala OR "China Investment Corporation" OR Temasek OR "state-owned") (port OR terminal OR semiconductor OR "critical minerals" OR "rare earth" OR "subsea cable" OR "data center" OR shipyard OR pipeline) (stake OR invest OR acquire OR acquisition)',
    ),
    name: "Google · Sovereign Funds · Strategic Stakes",
    theater: "global",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },
  {
    url: G(
      '(CFIUS OR "outbound investment" OR "reverse CFIUS" OR "investment screening" OR divestiture OR "Chinese investment" OR "Chinese acquisition") (China OR Chinese OR Beijing) (semiconductor OR port OR "critical minerals" OR "data center" OR "AI chips" OR shipbuilding OR battery)',
    ),
    name: "Google · US–China Investment Screening",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(Africa OR "Latin America" OR "Central Asia" OR Europe OR ASEAN OR Pacific OR Balkans) (port OR "critical minerals" OR lithium OR "rare earth" OR "data center" OR "subsea cable" OR railway OR "power grid") (Chinese OR Gulf OR Japanese OR Indian OR Turkish OR Korean OR "European Union" OR American) (invest OR stake OR financing OR acquire OR concession)',
    ),
    name: "Google · Strategic Investment · Emerging Regions",
    theater: "global",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },
  {
    url: G(
      '(Japan OR Korea OR India OR ASEAN OR Taiwan OR "Bank of Japan" OR "Bank of Korea" OR RBI OR "Central Bank of Taiwan") (rate OR inflation OR GDP OR semiconductor OR supply chain OR FDI)',
    ),
    name: "Google · Asia Macro · Peers",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(Korea OR "South Korea" OR Seoul OR Samsung OR "SK hynix" OR Hyundai OR "Bank of Korea") (stock OR earnings OR chip OR rate OR GDP OR export OR tariff OR "supply chain" OR investment OR FDI OR semiconductor)',
    ),
    name: "Google · Korea Macro · Majors",
    theater: "korea",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '("South Korea" OR Seoul OR Samsung OR "SK hynix" OR Hyundai) (China OR US OR Japan OR tariff OR sanction OR "export control" OR "supply chain" OR chip OR semiconductor) (earnings OR GDP OR export OR investment OR plant OR factory) -opinion -editorial -column',
    ),
    name: "Google · Korea Geoeconomic Hard News",
    theater: "korea",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '("South Korea" OR Seoul OR Samsung OR "SK hynix" OR Hyundai OR POSCO OR "LG Energy") (EV OR battery OR shipbuilding OR "memory chip" OR HBM OR fab OR plant OR export OR FDI)',
    ),
    name: "Google · Korea Industry · Export",
    theater: "korea",
    topic: "economy",
    econGenre: "chips",
    unfiltered: true,
  },
  {
    url: G(
      '(Japan OR Tokyo OR Toyota OR SoftBank OR Sony OR "Bank of Japan" OR yen OR Nikkei) (stock OR earnings OR rate OR GDP OR semiconductor OR export OR inflation)',
    ),
    name: "Google · Japan Macro · Majors",
    theater: "japan",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(Japan OR Tokyo OR Toyota OR Sony OR SoftBank OR Keyence OR "Tokyo Electron" OR FastRetailing) (China OR US OR ASEAN OR tariff OR "supply chain" OR semiconductor OR FDI OR plant OR factory) (earnings OR investment OR export) -opinion -editorial',
    ),
    name: "Google · Japan Geoeconomic Hard News",
    theater: "japan",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(Japan OR "Bank of Japan" OR yen OR "carry trade") (rate OR hike OR cut OR intervention OR "bond yield" OR ETF OR "fiscal")',
    ),
    name: "Google · Japan Rates · Yen",
    theater: "japan",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(Taiwan OR Taipei OR TSMC OR "Taiwan Semiconductor" OR UMC OR MediaTek OR ASE) (GDP OR export OR chip OR fab OR foundry OR investment OR "AI chip" OR Apple OR Nvidia)',
    ),
    name: "Google · Taiwan Macro · Chips",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "chips",
    unfiltered: true,
  },
  {
    url: G(
      '(Taiwan OR Taipei OR TSMC) (China OR Beijing OR US OR "export control" OR "supply chain" OR FDI OR "advanced node" OR "CoWoS" OR packaging) (semiconductor OR fab OR investment OR earnings)',
    ),
    name: "Google · Taiwan Geoeconomic Hard News",
    theater: "china-taiwan",
    topic: "economy",
    econGenre: "chips",
    unfiltered: true,
  },

  // —— 동남아 · 남아시아 지경학 ——
  {
    url: G(
      '(ASEAN OR Indonesia OR Vietnam OR Thailand OR Malaysia OR Philippines OR Singapore OR "Jakarta" OR Hanoi) (FDI OR "supply chain" OR semiconductor OR EV OR battery OR nickel OR tin OR "data center" OR GDP OR inflation OR tariff)',
    ),
    name: "Google · ASEAN Macro · Supply Chain",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(Vietnam OR Indonesia OR Malaysia OR Thailand OR Philippines) (China OR US OR Japan OR Korea OR Taiwan) (factory OR plant OR FDI OR "friendshoring" OR "nearshoring" OR relocation OR chip OR EV)',
    ),
    name: "Google · ASEAN Friendshoring · FDI",
    theater: "global",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },
  {
    url: G(
      '(Indonesia OR "Nickel" OR Freeport OR "EV battery" OR Vietnam OR "Samsung Vietnam" OR "Intel Malaysia" OR Singapore OR "Jurong Island") (mining OR smelter OR fab OR investment OR export OR plant)',
    ),
    name: "Google · ASEAN Critical Minerals · Plants",
    theater: "global",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },
  {
    url: G(
      '(Malacca OR "Strait of Malacca" OR Singapore OR "South China Sea" OR Natuna) (shipping OR freight OR LNG OR oil OR chokepoint OR insurance OR logistics)',
    ),
    name: "Google · SE Asia Chokepoints · Shipping",
    theater: "global",
    topic: "economy",
    econGenre: "shipping",
    unfiltered: true,
  },
  {
    url: G(
      '(India OR Modi OR Mumbai OR "Reserve Bank of India" OR RBI OR rupee OR Sensex OR Nifty) (GDP OR inflation OR rate OR FDI OR semiconductor OR "PLI" OR export OR tariff OR "bond")',
    ),
    name: "Google · India Macro · Markets",
    theater: "south-asia",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(India OR Modi) (China OR US OR Russia OR Middle East OR ASEAN OR "supply chain" OR semiconductor OR "critical minerals" OR oil OR LNG OR "rupee trade") (trade OR investment OR FDI OR sanction OR tariff)',
    ),
    name: "Google · India Geoeconomic Hard News",
    theater: "south-asia",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '("Sri Lanka" OR Hambantota OR Bangladesh OR Pakistan OR Maldives OR "Bay of Bengal" OR "Indian Ocean") (port OR debt OR BRI OR China OR India OR IMF OR shipping OR LNG OR investment)',
    ),
    name: "Google · South Asia Ports · Debt · BRI",
    theater: "south-asia",
    topic: "economy",
    econGenre: "infra",
    unfiltered: true,
  },

  // —— 중동 지경학 (에너지·투자·항로) ——
  {
    url: G(
      '(Saudi OR "Saudi Arabia" OR Aramco OR Riyadh OR "Vision 2030" OR PIF OR "Public Investment Fund") (oil OR LNG OR investment OR IPO OR AI OR "data center" OR tourism OR petrochemical)',
    ),
    name: "Google · Saudi · Vision 2030",
    theater: "middle-east",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '(UAE OR Dubai OR Abu OR ADNOC OR "QatarEnergy" OR Qatar OR "Qatar Investment Authority" OR Kuwait OR Bahrain) (oil OR LNG OR investment OR sovereign OR AI OR finance OR trade)',
    ),
    name: "Google · Gulf Sovereign · Energy",
    theater: "middle-east",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '(Iran OR Tehran OR Hormuz OR "Israeli" OR Israel) (oil OR sanction OR shipping OR insurance OR "oil export" OR tanker OR economy)',
    ),
    name: "Google · Iran · Hormuz Oil Economy",
    theater: "middle-east",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '("Red Sea" OR Suez OR "Bab el-Mandeb" OR Hormuz) (freight OR insurance OR reroute OR tanker OR LNG OR crude OR shipping OR premium)',
    ),
    name: "Google · Middle East Chokepoint Freight",
    theater: "middle-east",
    topic: "economy",
    econGenre: "shipping",
    unfiltered: true,
  },
  {
    url: G(
      '(Israel OR Tel Aviv OR "Tel Aviv Stock" OR "Bank of Israel") (tech OR cybersecurity OR IPO OR investment OR gas OR Leviathan OR economy OR rate)',
    ),
    name: "Google · Israel Tech · Energy Economy",
    theater: "middle-east",
    topic: "economy",
    econGenre: "tech",
    unfiltered: true,
  },

  // —— 유럽 · 러시아 거시/에너지/제재 (기존 유지) ——
  {
    url: G(
      '(ECB OR "European Central Bank" OR Lagarde OR Eurozone OR Germany OR France OR "EU Commission") (rate OR inflation OR GDP OR fiscal OR industrial)',
    ),
    name: "Google · Europe Macro",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(Siemens OR SAP OR "LVMH" OR Volkswagen OR TotalEnergies OR BP OR Nestle OR "Deutsche Bank") (earnings OR stock OR Europe OR EU)',
    ),
    name: "Google · Europe Majors",
    theater: "global",
    topic: "economy",
    econGenre: "markets",
    unfiltered: true,
  },
  {
    url: G(
      '(EU OR Brussels OR "European Commission" OR CBAM OR "Critical Raw Materials" OR "Net-Zero Industry") (China OR US OR tariff OR subsidy OR industrial OR semiconductor OR EV)',
    ),
    name: "Google · EU Industrial · Trade Policy",
    theater: "global",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
  {
    url: G(
      '(Russia OR Moscow OR Kremlin OR Gazprom OR Rosneft OR "Central Bank of Russia" OR ruble) (sanction OR oil OR gas OR energy OR economy OR export)',
    ),
    name: "Google · Russia Economy · Energy",
    theater: "russia-ukraine",
    topic: "economy",
    econGenre: "energy",
    unfiltered: true,
  },
  {
    url: G(
      '(Russia OR Ukraine) (sanction OR "oil price cap" OR pipeline OR LNG OR grain OR wheat)',
    ),
    name: "Google · Russia–EU Energy · Trade",
    theater: "russia-ukraine",
    topic: "economy",
    econGenre: "macro",
    unfiltered: true,
  },
];

/** 중앙아시아 — global 전장 Google 쿼리 (NewsTheater 별도 버킷 없음) */
const CENTRAL_ASIA_GOOGLE: NewsFeedDef[] = [
  {
    url: G('(Central Asia) AND ("Great Game" OR "Geopolitics" OR "Security")'),
    name: "Google News · Central Asia",
    theater: "global",
    unfiltered: true,
  },
];

/**
 * 국가 간 외교·동맹 재편 — 신냉전 질서(정상회담·동맹·정상화·다자외교).
 * 전쟁 피드만으로는 안 보이는 관계 재편을 지정학 탭에 보강.
 */
const DIPLOMACY_GOOGLE: NewsFeedDef[] = [
  {
    url: G(
      '(diplomacy OR "diplomatic relations" OR "foreign minister" OR summit OR "state visit" OR alliance) (geopolitics OR "great power" OR "cold war" OR realignment OR "strategic partnership")',
    ),
    name: "Google News · Interstate Diplomacy",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '("US China" OR "United States China" OR "US-China") (diplomacy OR summit OR "state visit" OR bilateral OR "strategic dialogue" OR "foreign minister")',
    ),
    name: "Google News · US–China Diplomacy",
    theater: "china-taiwan",
    unfiltered: true,
  },
  {
    url: G(
      '(NATO OR "European Union" OR G7 OR "EU summit") (diplomacy OR summit OR enlargement OR accession OR "security partnership" OR "foreign minister")',
    ),
    name: "Google News · NATO · EU Diplomacy",
    theater: "russia-ukraine",
    unfiltered: true,
  },
  {
    url: G(
      '("Russia China" OR "Russia North Korea" OR "China North Korea" OR BRICS) (summit OR treaty OR alliance OR partnership OR diplomacy OR "state visit")',
    ),
    name: "Google News · Axis Diplomacy",
    theater: "global",
    unfiltered: true,
  },
  // —— 반서방·비서방 축 국가 간 외교 (서로 간의 정상회담·조약·다자기구) ——
  {
    url: G(
      '("Russia China" OR "Putin Xi" OR "Beijing Moscow") (diplomacy OR summit OR treaty OR alliance OR "no-limits" OR partnership OR "state visit" OR "foreign minister")',
    ),
    name: "Google News · Russia–China Diplomacy",
    theater: "china-taiwan",
    unfiltered: true,
  },
  {
    url: G(
      '("Russia Iran" OR "Iran Russia" OR "Moscow Tehran" OR "Putin Raisi" OR "Putin Pezeshkian") (diplomacy OR summit OR treaty OR alliance OR partnership OR "state visit" OR "foreign minister")',
    ),
    name: "Google News · Russia–Iran Diplomacy",
    theater: "middle-east",
    unfiltered: true,
  },
  {
    url: G(
      '("China Iran" OR "Iran China" OR "Beijing Tehran" OR "comprehensive strategic partnership" Iran China) (diplomacy OR summit OR treaty OR partnership OR "state visit" OR "foreign minister")',
    ),
    name: "Google News · China–Iran Diplomacy",
    theater: "middle-east",
    unfiltered: true,
  },
  {
    url: G(
      '("Russia North Korea" OR "North Korea Russia" OR "Putin Kim" OR "Pyongyang Moscow" OR "Kim Jong Un" Russia) (diplomacy OR summit OR treaty OR alliance OR partnership OR "state visit")',
    ),
    name: "Google News · Russia–DPRK Diplomacy",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '("China North Korea" OR "North Korea China" OR "Beijing Pyongyang" OR "Xi Kim" OR "Kim Jong Un" China) (diplomacy OR summit OR treaty OR alliance OR partnership OR "state visit")',
    ),
    name: "Google News · China–DPRK Diplomacy",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '("Iran North Korea" OR "North Korea Iran" OR "Tehran Pyongyang") (diplomacy OR summit OR missile OR nuclear OR partnership OR "foreign minister")',
    ),
    name: "Google News · Iran–DPRK Diplomacy",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '("Russia China Iran" OR "China Russia Iran" OR "axis of upheaval" OR "CRINK") (diplomacy OR summit OR alliance OR partnership OR coordination)',
    ),
    name: "Google News · Russia–China–Iran Axis",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '(SCO OR "Shanghai Cooperation" OR CSTO OR "Collective Security Treaty") (summit OR diplomacy OR membership OR enlargement OR "foreign minister" OR partnership)',
    ),
    name: "Google News · SCO · CSTO Diplomacy",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '(BRICS OR "BRICS+" OR "BRICS summit") (diplomacy OR enlargement OR membership OR "Global South" OR partnership OR "de-dollar" OR "new development bank") -Quad -NATO',
    ),
    name: "Google News · BRICS Diplomacy",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '(Belarus OR Lukashenko) (Russia OR China OR Iran OR "North Korea") (diplomacy OR summit OR treaty OR alliance OR "state visit" OR partnership)',
    ),
    name: "Google News · Belarus Axis Diplomacy",
    theater: "russia-ukraine",
    unfiltered: true,
  },
  {
    url: G(
      '(Venezuela OR Cuba OR Nicaragua OR Maduro OR Díaz-Canel) (Russia OR China OR Iran) (diplomacy OR summit OR alliance OR partnership OR "state visit" OR "foreign minister")',
    ),
    name: "Google News · LatAm Anti-West Diplomacy",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '(Syria OR Assad OR "Bashar al-Assad") (Russia OR Iran OR China OR "North Korea") (diplomacy OR summit OR alliance OR partnership OR "state visit" OR recognition)',
    ),
    name: "Google News · Syria Axis Diplomacy",
    theater: "middle-east",
    unfiltered: true,
  },
  {
    url: G(
      '(Sahel OR Mali OR Niger OR Burkina OR Wagner OR "Africa Corps") (Russia OR China OR Iran) (diplomacy OR military OR partnership OR "security agreement" OR "foreign minister")',
    ),
    name: "Google News · Sahel–Russia Diplomacy",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '("Global South" OR "non-aligned" OR NAM OR "anti-Western" OR "multipolar") (diplomacy OR summit OR alliance OR partnership OR "foreign minister" OR realignment)',
    ),
    name: "Google News · Global South · Multipolar Diplomacy",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '(Israel OR Iran OR Saudi OR UAE OR Qatar OR "Abraham Accords") (diplomacy OR normalization OR mediation OR ceasefire OR "foreign minister" OR summit)',
    ),
    name: "Google News · Middle East Diplomacy",
    theater: "middle-east",
    unfiltered: true,
  },
  {
    url: G(
      '("South Korea" OR Japan OR trilateral OR "Camp David") (diplomacy OR summit OR alliance OR "foreign minister" OR "security cooperation" OR "state visit")',
    ),
    name: "Google News · Korea–Japan Diplomacy",
    theater: "korea",
    unfiltered: true,
  },
  {
    url: G(
      '(Japan OR Tokyo OR SDF OR Okinawa OR Kuril OR "Northern Territories") (diplomacy OR summit OR "foreign minister" OR "security partnership" OR Quad OR AUKUS OR alliance OR China OR Russia OR "North Korea" OR Taiwan OR deterrence OR "defense cooperation" OR "peace treaty") -election -tourism -yen -Nikkei',
    ),
    name: "Google News · Japan Diplomacy",
    theater: "japan",
    unfiltered: true,
  },
  {
    url: G(
      '(India OR Quad OR BRICS OR "Global South" OR Modi) (diplomacy OR summit OR "foreign policy" OR "strategic partnership" OR "foreign minister")',
    ),
    name: "Google News · India · Multilateral Diplomacy",
    theater: "south-asia",
    unfiltered: true,
  },
  {
    url: G(
      '(Ukraine OR Russia) (diplomacy OR negotiation OR "peace talks" OR mediator OR "foreign minister" OR summit OR "security guarantee")',
    ),
    name: "Google News · Ukraine Diplomacy",
    theater: "russia-ukraine",
    unfiltered: true,
  },
];

/** 지역별 주요 Google News RSS 쿼리 (문서·디버그용) */
export const GOOGLE_NEWS_QUERIES: Record<string, string> = {
  "china-taiwan": '(Taiwan OR "South China Sea") AND (military OR "PLA" OR "White House")',
  "us-china-rivalry":
    '("US China" OR "US-China" OR "great power competition") (military OR navy OR Taiwan OR Indo-Pacific)',
  "south-china-sea":
    '("South China Sea" OR Scarborough OR Spratly OR Paracel OR "West Philippine Sea" OR "nine-dash" OR "Second Thomas" OR Natuna OR FONOP) (China OR Philippines OR Vietnam OR navy OR "coast guard")',
  "pacific-theater":
    '(Guam OR "Philippine Sea" OR "island chain") (China OR PLA OR US OR Navy)',
  korea:
    '(North Korea OR Pyongyang) AND (missile OR nuclear OR "Kim Jong Un") AND (site:nknews.org OR site:dailynk.com OR site:yna.co.kr)',
  japan:
    `${JAPAN_GEOPOLITICS_QUERY_ANCHOR} AND ${JAPAN_GEOPOLITICS_QUERY_TOPIC}`,
  "aukus-quad":
    '(AUKUS OR Quad OR "Indo-Pacific") (defense OR security OR alliance OR submarine)',
  "south-asia-india":
    '(India OR Modi) AND (geopolitics OR "foreign policy" OR security) AND (site:thehindu.com OR site:indianexpress.com)',
  "south-asia-lac": '("Line of Actual Control" OR India OR Pakistan) AND (border OR tension)',
  "indian-ocean":
    '("Indian Ocean" OR Maldives OR "Bay of Bengal" OR Andaman) (navy OR China OR India OR port OR security)',
  arctic:
    '(Arctic OR "Northern Sea Route" OR "High North" OR Greenland) (military OR navy OR NATO OR Russia OR China)',
  atlantic:
    '("North Atlantic" OR GIUK OR "Atlantic Fleet") (NATO OR submarine OR Russia OR navy)',
  "central-asia": '(Central Asia) AND ("Great Game" OR "Geopolitics" OR "Security")',
  diplomacy:
    '(diplomacy OR "diplomatic relations" OR "foreign minister" OR summit OR alliance) (geopolitics OR "great power" OR realignment)',
  "diplomacy-us-china":
    '("US China" OR "US-China") (diplomacy OR summit OR bilateral OR "strategic dialogue")',
  "diplomacy-nato-eu":
    '(NATO OR "European Union" OR G7) (diplomacy OR summit OR enlargement OR "security partnership")',
  "diplomacy-middle-east":
    '(Israel OR Iran OR Saudi OR UAE OR "Abraham Accords") (diplomacy OR normalization OR mediation)',
  "diplomacy-anti-west":
    '("Russia China" OR "Russia Iran" OR "China Iran" OR "Russia North Korea" OR SCO OR CSTO OR BRICS) (diplomacy OR summit OR treaty OR alliance)',
  "diplomacy-axis-latam":
    '(Venezuela OR Cuba OR Nicaragua) (Russia OR China OR Iran) (diplomacy OR summit OR partnership)',
  "diplomacy-sahel-russia":
    '(Mali OR Niger OR Burkina OR Sahel) (Russia OR China) (diplomacy OR partnership OR "security agreement")',
  "shadow-fleet":
    '("shadow fleet" OR "dark fleet" OR "ghost fleet" OR "sanctioned tanker" OR "AIS spoofing" OR "ship-to-ship" OR "price cap evasion") (oil OR tanker OR sanction)',
  "hybrid-warfare":
    '("hybrid warfare" OR "hybrid war" OR "gray zone" OR "grey zone" OR "hybrid threat") (Russia OR China OR Iran OR NATO OR sabotage OR cyber)',
  sabotage:
    '(sabotage OR "suspected sabotage") (pipeline OR cable OR railway OR "critical infrastructure" OR "power grid") (Russia OR Europe OR Baltic OR NATO OR China)',
  "undersea-cable-attack":
    '("undersea cable" OR "subsea cable" OR "submarine cable") (cut OR damaged OR severed OR sabotage OR rupture) (Baltic OR Taiwan OR Europe OR NATO OR Russia OR China)',
  "pipeline-sabotage":
    '("Nord Stream" OR Balticconnector OR "gas pipeline") (sabotage OR explosion OR rupture OR damaged) (Baltic OR Europe OR Russia OR NATO)',
  "cyber-hybrid":
    '(cyberattack OR "cyber attack" OR "state-sponsored hack") ("critical infrastructure" OR military OR Russia OR China OR Iran OR "North Korea" OR Ukraine)',
  "gps-jamming-ew":
    '("GPS jamming" OR "GNSS jamming" OR "GPS spoofing" OR "electronic warfare") (Baltic OR Kaliningrad OR aviation OR shipping OR NATO OR Russia)',
  "middle-east-tribes":
    '(tribe OR tribal OR Bedouin OR clan OR Kurd OR Druze OR Yazidi OR Baloch OR Amazigh) (Iraq OR Syria OR Yemen OR Iran OR Libya OR "Middle East") (autonomy OR militia OR conflict)',
  "middle-east-unrecognized":
    '(Somaliland OR "Northern Cyprus" OR TRNC OR Sahrawi OR "Western Sahara" OR Rojava OR STC OR "South Yemen" OR KRG) (unrecognized OR "de facto" OR independence OR recognition)',
  "economy-energy":
    '("Exxon Mobil" OR Chevron OR Shell OR Aramco OR OPEC OR Brent OR WTI OR LNG OR "natural gas" OR "oil price")',
  "economy-oil-gas-assets":
    '(Brent OR WTI OR "crude oil" OR LNG OR "Henry Hub" OR TTF OR gold OR copper OR "commodity price") (price OR futures OR market)',
  "economy-geoeconomics":
    '("geoeconomics" OR "economic statecraft" OR "friendshoring" OR "de-risking" OR "oil sanction" OR "energy sanction" OR "price cap") (trade OR energy OR China OR Russia)',
  "economy-macro":
    'Fed OR ECB OR sanctions OR tariff OR "trade war" OR inflation OR China OR "industrial policy"',
  "economy-shipping":
    '(Maersk OR COSCO OR "Red Sea" OR Suez OR Hormuz OR Malacca OR "Panama Canal" OR "shipping rates" OR freight OR tanker)',
  "economy-chips":
    '(Nvidia OR TSMC OR ASML OR Samsung OR "SK hynix" OR Intel OR AMD OR SMIC OR Huawei) (chip OR semiconductor OR GPU)',
  "economy-tech":
    '(Apple OR Microsoft OR Google OR Amazon OR Meta OR OpenAI OR Huawei OR Alibaba OR Tencent) (stock OR AI OR cloud OR earnings)',
  "economy-auto":
    '(Tesla OR BYD OR Toyota OR Hyundai OR CATL) (EV OR battery OR earnings)',
  "economy-infra-critical":
    '("critical minerals" OR "rare earth" OR "subsea cable" OR "data center" OR "Made in China" OR "new productive forces") investment',
  "economy-infra-bri":
    '"Belt and Road" OR BRI OR AIIB OR "port investment" OR FDI',
  "economy-china-industry":
    '(China OR Beijing) ("industrial policy" OR "Made in China 2025" OR "new productive forces" OR "advanced manufacturing" OR solar OR shipbuilding OR BYD OR CATL OR SMIC OR Huawei)',
  "economy-korea-japan-taiwan":
    '(Korea OR Japan OR Taiwan OR Samsung OR "SK hynix" OR Toyota OR TSMC) (chip OR GDP OR export OR FDI OR rate)',
  "economy-asean-south-asia":
    '(ASEAN OR Indonesia OR Vietnam OR India OR Malacca OR Hambantota) (FDI OR "supply chain" OR nickel OR semiconductor OR port OR BRI)',
  "economy-middle-east":
    '(Saudi OR Aramco OR ADNOC OR Qatar OR UAE OR Hormuz OR "Red Sea" OR "Vision 2030") (oil OR LNG OR investment OR shipping)',
  "allied-nuclear-korea":
    '("South Korea" OR Seoul OR ROK OR "Lee Jae Myung") ("nuclear weapons" OR "nuclear armament" OR "nuclear sharing" OR "nuclear umbrella" OR enrichment OR reprocessing OR "123 agreement" OR "Nuclear Consultative Group" OR NCG OR "extended deterrence")',
  "allied-nuclear-japan":
    '(Japan OR Tokyo OR Takaichi OR "Chief Cabinet Secretary") ("non-nuclear principles" OR "nuclear sharing" OR "nuclear-powered submarine" OR Rokkasho OR plutonium OR "nuclear umbrella" OR "extended deterrence")',
  "allied-nuclear-poland":
    '(Poland OR Warsaw OR Tusk OR Nawrocki OR Duda) ("nuclear sharing" OR "nuclear umbrella" OR "French nuclear" OR "nuclear deterrent" OR "dual-capable aircraft" OR DCA OR "European nuclear")',
  "allied-nuclear-germany-eu":
    '(Germany OR Berlin OR Merz OR Macron OR France OR EU) ("nuclear umbrella" OR "nuclear deterrence" OR "forward deterrence" OR "nuclear sharing" OR "nuclear steering group" OR "European nuclear")',
  "allied-nuclear-saudi":
    '(Saudi Arabia OR Riyadh OR "Mohammed bin Salman") ("nuclear weapons" OR "uranium enrichment" OR "civil nuclear" OR "123 agreement" OR "Additional Protocol" OR "nuclear cooperation")',
  "allied-nuclear-taiwan":
    '(Taiwan OR Taipei OR "Lai Ching-te") ("nuclear weapons" OR "nuclear deterrence" OR "extended deterrence" OR "nuclear latency" OR "nuclear umbrella" OR "nuclear power" OR SMR)',
  "allied-nuclear-context":
    '("extended deterrence" OR "nuclear sharing" OR "nuclear umbrella" OR "nuclear latency" OR "nuclear cascade") ("South Korea" OR Japan OR Poland OR Germany OR "Saudi Arabia" OR Taiwan)',
};

export const ECON_RELEVANCE =
  /oil|gas|lng|opec|brent|wti|crude|henry\s?hub|ttf\b|jkm\b|sanction|tariff|trade|fed|ecb|rate|inflation|gdp|recession|supply\s?chain|shipping|freight|container|hormuz|suez|red\s?sea|malacca|panama|bab[\s-]?el|bosporus|taiwan\s?strait|tanker|semiconductor|chip|gpu|nvidia|tsmc|asml|samsung|hynix|intel|amd|broadcom|qualcomm|apple|microsoft|google|alphabet|amazon|meta|openai|anthropic|tesla|byd|toyota|hyundai|catl|exxon|chevron|shell|aramco|bp|totalenergies|equinor|conocophillips|gazprom|rosneft|adnoc|qatarenergy|petronas|maersk|cosco|hapag|fedex|ups|datacenter|data\s?center|cloud|aws|azure|market|stocks|earnings|bond|dollar|yuan|yen|euro|commodit|gold|copper|silver|uranium|wheat|soybean|energy|pipeline|nord\s?stream|spr\b|strategic\s?petroleum|geoeconom|friendshoring|nearshoring|de[\s-]?risk|decoupl|bank|currency|imf|wto|export|import|port\b|vix|infrastructure|bri\b|belt\s?and\s?road|aiib|world\s?bank|adb\b|fdi|foreign\s?direct|critical\s?mineral|rare\s?earth|lithium|cobalt|nickel|subsea|undersea\s?cable|rail\s?corridor|power\s?grid|chips?\s?act|foundry|euv|gigafactory|ev\b|electric\s?vehicle|battery|sovereign\s?debt|fiscal|oecd|antitrust|capex|china|chinese|beijing|huawei|alibaba|tencent|smic|pboc|renminbi|industrial\s?policy|made\s?in\s?china|new\s?productive\s?forces|advanced\s?manufacturing|shipbuilding|photovoltaic|solar\s?panel|entity\s?list|section\s?301|export\s?control|korea|seoul|japan|tokyo|taiwan|taipei|asean|indonesia|vietnam|thailand|malaysia|philippines|singapore|india|modi|rupee|rbi|sensex|saudi|uae|dubai|vision\s?2030|pli\b|hambantota|원유|유가|천연가스|지경학/i;

export const THEATER_RELEVANCE: Record<NewsTheater, RegExp> = {
  "middle-east":
    /iran|israel|idf|irgc|hezbollah|hamas|houthi|lebanon|gaza|tehran|tel\s?aviv|jerusalem|yemen|iraq|syria|gulf|hormuz|red\s?sea|missile|strike|nuclear|centcom|middle\s?east|west\s?bank|golan|khamenei|netanyahu|drone|saudi|emirates|uae|gcc|abraham\s?accords|normalization|diplomacy|summit|mediation|tribe|tribal|bedouin|clan|sheikh|kurd|kurdistan|krg|erbil|ypg|pyd|pkk|rojava|aanes|sdf\b|druze|yazidi|assyrian|chaldean|turkmen|circassian|baloch|ahwazi|amazigh|berber|tuareg|tebu|copt|mandaean|pjak|jaish\s?al[\s-]?adl|somaliland|puntland|hargeisa|northern\s?cyprus|trnc|sahrawi|western\s?sahara|polisario|sadr\b|south\s?yemen|stc\b|hashd|popular\s?mobilization|pmf\b|sahwa|sweida|suwayda|alawite|hadhramaut|marib|shabwa|abyan|fezzan|cyrenaica|tripolitania|haftar|libya|de\s?facto|unrecognized|autonomy|부족|종족|쿠르드|드루즈|예지디|소말릴란드|로자바|미승인|베두인|투아레그/i,
  "russia-ukraine":
    /ukrain|russia|russian|putin|zelensky|kyiv|kharkiv|odesa|dnipro|donbas|crimea|sevastopol|kremlin|moscow|belgorod|wagner|himars|atacms|shahed|nato|diplomacy|summit|negotiation|peace\s?talks|foreign\s?minister|shadow\s?fleet|dark\s?fleet|oil\s?price\s?cap|sabotage|nord\s?stream|balticconnector|hybrid|undersea\s?cable|gps\s?jamming|cyberattack/i,
  "china-taiwan":
    /china|taiwan|taipei|beijing|pla|strait|senkaku|diaoyu|south\s?china\s?sea|west\s?philippine\s?sea|scarborough|spratly|paracel|nine[\s-]?dash|artificial\s?island|fonop|freedom\s?of\s?navigation|second\s?thomas|ayungin|reed\s?bank|mischief|fiery\s?cross|subi\b|woody\s?island|maritime\s?militia|coast\s?guard|xi\s?jinping|cross[\s-]?strait|kinmen|us[\s-]?china|indo[\s-]?pacific|guam|philippine\s?sea|first\s?island\s?chain|second\s?island\s?chain|great\s?power\s?competition|diplomacy|summit|bilateral|strategic\s?dialogue|state\s?visit|남중국해|서필리핀해|스프래틀리|파라셀|스카보로/i,
  korea:
    /north\s?korea|south\s?korea|pyongyang|seoul|dmz|dprk|kim\s?jong|korean\s?peninsula|icbm|ballistic|rok\b|usfk|diplomacy|summit|trilateral|alliance|foreign\s?minister/i,
  japan:
    /okinawa|senkaku|diaoyu|nansei|yonaguni|kuril|kurils|northern\s?territor|habomai|shikotan|kunashiri|kunashir|etorofu|iturup|self[\s-]?defense\s?force|\bsdf\b|jmsdf|usfj|yokosuka|sasebo|kadena|aukus|quad\b|indo[\s-]?pacific|foip|extended\s?deterrence|counterstrike|defense\s?budget|remote\s?islands|gray\s?zone|adiz|pla\b|plan\b|ballistic|abductee|trilateral|us[\s-]?japan|japan[\s-]?australia|japan[\s-]?korea|korea[\s-]?japan|north\s?korea|pyongyang|china|russia|taiwan|missile|defense|security|military|alliance|exercise|drill|maritime|일본|도쿄|오키나와|센카쿠|쿠릴|북방영토|자위대|방위|안보|미사일|동맹|인도태평양|확장억제|반격능력|미일|한일|러시아/i,
  "south-asia":
    /india|pakistan|kashmir|afghanistan|taliban|myanmar|bangladesh|sri\s?lanka|nepal|maldives|modi|rawalpindi|line\s?of\s?actual\s?control|lac\b|indian\s?ocean|bay\s?of\s?bengal|andaman|hambantota|string\s?of\s?pearls|central\s?asia|kazakh|uzbek|turkmen|kyrgyz|tajik|diplomacy|summit|brics|quad|foreign\s?policy|strategic\s?partnership/i,
  "southeast-asia":
    /vietnam|philippines?|indonesia|malaysia|thailand|singapore|myanmar|burma|cambodia|laos?|brunei|asean|south\s?china\s?sea|west\s?philippine\s?sea|scarborough|spratly|paracel|nine[\s-]?dash|second\s?thomas|ayungin|reed\s?bank|natuna|vanguard\s?bank|luconia|code\s?of\s?conduct|unclos|malacca|tatmadaw|arakan|rakhine|pdf\b|marawi|moro|abu\s?sayyaf|pla\b|plan\b|coast\s?guard|maritime\s?militia|militia|junta|rebel|missile|navy|military|exercise|동남아|베트남|필리핀|인도네시아|미얀마|남중국해|서필리핀해|나타누아|말라카/i,
  "south-america":
    /venezuela|guyana|essequibo|colombia|farc|eln\b|brazil|argentina|chile|peru|bolivia|ecuador|paraguay|uruguay|suriname|latin\s?america|south\s?america|maduro|caracas|military|militia|border|navy|missile|sanction|russia|iran|china|armed|clash|남미|베네수엘라|가이아나|콜롬비아/i,
  africa:
    /africa|sahel|mali|niger|burkina|sudan|darfur|rsf\b|hemedti|congo|drc\b|m23\b|ethiopia|tigray|somalia|al[\s-]?shabaab|libya|haftar|wagner|africa\s?corps|mozambique|cabo\s?delgado|chad|cameroon|nigeria|boko\s?haram|iswap|eritrea|south\s?sudan|military|militia|jihad|coup|rebel|drone|strike|war|아프리카|사헬|말리|니제르|수단|콩고|소말리아|와그너/i,
  arctic:
    /arctic|high\s?north|northern\s?sea\s?route|northwest\s?passage|svalbard|greenland|barents|arctic\s?council|icebreaker|arctic\s?lng|polar\s?silk|북극|북해항로|그린란드|스발바르/i,
  atlantic:
    /north\s?atlantic|giuk|atlantic\s?fleet|second\s?fleet|transatlantic|atlantic\s?alliance|anti[\s-]?submarine|sea\s?lines|iceland|azores|대서양|대서양동맹|지유케이/i,
  global:
    /military|defense|war|conflict|strike|missile|pentagon|nato|sanction|geopolitic|great\s?game|central\s?asia|diplomacy|diplomatic|summit|alliance|embassy|foreign\s?minister|bilateral|multilateral|realignment|state\s?visit|strategic\s?partnership|brics|g7|sco\b|csto|multipolar|global\s?south|non[\s-]?aligned|venezuela|cuba|nicaragua|sahel|wagner|africa\s?corps|crink|axis\s?of\s?upheaval|shadow\s?fleet|dark\s?fleet|ghost\s?fleet|ghost\s?tanker|ais\s?spoof|ship[\s-]?to[\s-]?ship|sts\s?transfer|price\s?cap\s?evasion|sanctioned\s?tanker|deceptive\s?shipping|hybrid\s?war|hybrid\s?threat|gray\s?zone|grey\s?zone|sabotage|cyberattack|cyber\s?attack|undersea\s?cable|subsea\s?cable|submarine\s?cable|gps\s?jamming|gnss\s?jamming|electronic\s?warfare|disinformation|influence\s?operation|nord\s?stream|balticconnector|critical\s?infrastructure|그림자\s?함대|다크\s?플릿|제재\s?유조선|하이브리드|사보타주|해저\s?케이블|회색지대/i,
};

const NOISE =
  /world.?cup|\bfifa\b|\bioc\b|olympic|premier.?league|champions.?league|super.?bowl|\bnba\b|\bnfl\b|\bnhl\b|\bmlb\b|grammy|oscar|\bemmy|box.?office|celebrity|eurovision|\bsport(?:s)?\b|football|soccer|basketball|baseball|tennis|cricket|\bgolf\b|formula\s?1|\bf1\b|스포츠|축구|야구|농구|올림픽|월드컵|연예/i;

/**
 * 국책·전략 인프라 대형 투자 전용 Google News RSS —
 * AI/하이퍼스케일 데이터센터 착공, CHIPS Act/IRA 반도체·배터리 보조금,
 * 국부펀드(PIF·ADIA·GIC·테마섹) 투자, 원전·SMR·전력망 계약 등
 * `strategicInvestmentFlash`가 골드 Flash 배너로 띄울 1차 소식을 기본 인텔 피드에서도 수신한다.
 */
const STRATEGIC_CAPEX_GOOGLE: NewsFeedDef[] = [
  {
    url: G(
      '("data center" OR "AI factory" OR "Stargate" OR "sovereign AI") (construction OR "breaks ground" OR billion OR gigawatt OR approved OR contract)',
    ),
    name: "Google News · Data Center & Sovereign AI Capex",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '("CHIPS Act" OR "EU Chips" OR "Inflation Reduction Act" OR "Critical Raw Materials") (subsidy OR grant OR award OR billion OR approved OR funding)',
    ),
    name: "Google News · CHIPS & Industrial Subsidies",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '(PIF OR ADIA OR Mubadala OR Temasek OR GIC OR "sovereign wealth") (invests OR billion OR infrastructure OR "data center" OR semiconductor OR energy)',
    ),
    name: "Google News · Sovereign Wealth & State Capex",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '(SMR OR "small modular reactor" OR "nuclear plant" OR "power grid" OR "subsea cable" OR HVDC) (contract OR approved OR billion OR construction OR "data center")',
    ),
    name: "Google News · Nuclear SMR & Grid Contracts",
    theater: "global",
    unfiltered: true,
  },
  {
    url: G(
      '(데이터센터 OR 반도체 클러스터 OR 원전 수주 OR 전력망 OR 국책사업) (착공 OR 확정 OR 투자 OR 조원 OR 계약)',
    ),
    name: "Google News · 국책·데이터센터 투자",
    theater: "korea",
    unfiltered: true,
  },
];

/**
 * 미 동맹국 핵 임계·핵확산 도미노 Google News RSS —
 * 한국·일본·폴란드·독일/EU·사우디·대만의 핵무장·핵공유·재처리·농축·NCG·확장억제 논의를
 * 추가 유료 API 없이 기본 인텔 피드에서도 받는다.
 * 전장은 global, unfiltered로 둔다(일본·동남아 같은 별도 필터에 걸려 핵 논의가 빠지지 않게).
 */
const ALLIED_NUCLEAR_GOOGLE: NewsFeedDef[] = [
  {
    url: G(GOOGLE_NEWS_QUERIES["allied-nuclear-korea"]!),
    name: "Google News · Allied Nuclear · Korea",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(GOOGLE_NEWS_QUERIES["allied-nuclear-japan"]!),
    name: "Google News · Allied Nuclear · Japan",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(GOOGLE_NEWS_QUERIES["allied-nuclear-poland"]!),
    name: "Google News · Allied Nuclear · Poland",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(GOOGLE_NEWS_QUERIES["allied-nuclear-germany-eu"]!),
    name: "Google News · Allied Nuclear · Germany & EU",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(GOOGLE_NEWS_QUERIES["allied-nuclear-saudi"]!),
    name: "Google News · Allied Nuclear · Saudi Arabia",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(GOOGLE_NEWS_QUERIES["allied-nuclear-taiwan"]!),
    name: "Google News · Allied Nuclear · Taiwan",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
  {
    url: G(GOOGLE_NEWS_QUERIES["allied-nuclear-context"]!),
    name: "Google News · Allied Nuclear · Extended Deterrence",
    theater: "global",
    topic: "defense",
    unfiltered: true,
  },
];

/**
 * AI 사이버 해킹 / AI-enabled Cyber Ops RSS (2026-12-20 추가).
 *
 * 국가배후 APT(중국·러시아·이란·북한)의 AI 피싱·자동 익스플로잇·딥페이크 침투·AI 공급망 공격을
 * 추가 유료 API 0원으로 포착한다. 제목·링크 인용만 한다.
 *
 * 직접 RSS 6개는 2026-12-20 이 환경에서 curl로 HTTP 200과 XML 본문을 확인했다:
 * Google Threat Intelligence(만디언트)·Microsoft Security Blog·The Record·BleepingComputer·
 * Krebs on Security·The Hacker News. CISA·UK NCSC 권고는 이미 등록된 공개 피드
 * (CISA · News, UK NCSC · News)가 함께 받고, Google News 질의(영문 7 + 한국어 1)로 보도를 넓힌다.
 * 질의 모두 2026-12-20 HTTP 200 확인.
 *
 * 각 피드는 aiCyber 표시로 제목·요약에 AI 낱말과 사이버 낱말이 함께 있을 때만 통과시킨다.
 */
const AI_CYBER_FEEDS: NewsFeedDef[] = [
  {
    url: "https://cloudblog.withgoogle.com/topics/threat-intelligence/rss/",
    name: "Google Threat Intelligence · Mandiant",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: "https://www.microsoft.com/en-us/security/blog/feed/",
    name: "Microsoft Security Blog",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: "https://therecord.media/feed",
    name: "The Record",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: "https://www.bleepingcomputer.com/feed/",
    name: "BleepingComputer",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: "https://krebsonsecurity.com/feed/",
    name: "Krebs on Security",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: "https://feeds.feedburner.com/TheHackersNews",
    name: "The Hacker News",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
];

const AI_CYBER_GOOGLE: NewsFeedDef[] = [
  {
    url: G(
      '(AI OR LLM OR ChatGPT OR "generative AI" OR deepfake) (cyberattack OR hacking OR phishing OR intrusion OR exploit OR malware) (APT OR "state-sponsored" OR China OR Russia OR Iran OR "North Korea")',
    ),
    name: "Google News · AI Cyber · State-Backed AI Attacks",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: G(
      '("AI-enabled" OR "LLM-assisted" OR "AI-generated" OR "AI-driven") (cyber OR hacking OR phishing OR intrusion OR malware OR espionage) (state-sponsored OR APT OR hackers OR Russia OR China OR Iran OR "North Korea")',
    ),
    name: "Google News · AI Cyber · AI-enabled Cyber Ops",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: G(
      '(deepfake OR "voice cloning" OR "AI voice") (hack OR hackers OR fraud OR breach OR intrusion OR espionage) (APT OR "state-sponsored" OR Lazarus OR "North Korea" OR Russia OR China OR Iran)',
    ),
    name: "Google News · AI Cyber · Deepfake Intrusion",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: G(
      '("prompt injection" OR "AI supply chain" OR "model poisoning" OR "AI agent" OR "agentic AI") (attack OR hacking OR exploit OR breach OR vulnerability) (cyber OR security)',
    ),
    name: "Google News · AI Cyber · Prompt Injection & AI Supply Chain",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: G(
      '(site:microsoft.com/en-us/security/blog OR site:cloudblog.withgoogle.com/topics/threat-intelligence) (AI OR LLM OR deepfake) (threat OR intrusion OR phishing OR espionage)',
    ),
    name: "Google News · AI Cyber · GTI & Microsoft Research",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: G(
      '(AI OR LLM) (phishing OR spearphishing OR "spear-phishing" OR malware OR "cyber operation") (Russia OR China OR Iran OR "North Korea" OR GRU OR SVR OR MSS OR Lazarus OR Kimsuky OR "Volt Typhoon")',
    ),
    name: "Google News · AI Cyber · APT AI Phishing",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: G(
      '(site:cisa.gov OR site:ncsc.gov.uk OR site:fbi.gov OR site:ic3.gov) (AI OR LLM OR "AI-generated" OR deepfake OR "AI-enabled") (cyber OR hacking OR phishing OR malware OR advisory)',
    ),
    name: "Google News · AI Cyber · Official Advisories",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
  {
    url: G(
      '(AI OR 인공지능 OR 딥페이크) (해킹 OR 사이버 공격 OR 피싱 OR 악성코드 OR 침투) (국가배후 OR 북한 OR 중국 OR 러시아 OR 이란 OR APT)',
    ),
    name: "Google News · AI Cyber · 한국어 보도",
    theater: "global",
    topic: "defense",
    aiCyber: true,
  },
];

export const ALL_NEWS_FEEDS: NewsFeedDef[] = dedupeFeedsByUrl([
  ...MIDDLE_EAST,
  ...IRAN_OSINT_GOOGLE,
  ...RUSSIA_UKRAINE,
  ...RUSSIA_OSINT_FEEDS,
  ...CHINA_TAIWAN,
  ...KOREA,
  ...CRINK_THEATER_NEWS,
  ...JAPAN,
  ...SOUTH_ASIA,
  ...SOUTHEAST_ASIA,
  ...SOUTH_AMERICA,
  ...AFRICA,
  ...ARCTIC,
  ...ATLANTIC,
  ...SHADOW_FLEET_GOOGLE,
  ...HYBRID_WARFARE_GOOGLE,
  ...WEAPONS_GOOGLE,
  ...EXERCISES_GOOGLE,
  ...FRONTLINE_OPS_GOOGLE,
  ...FRONTLINE_OPS_FEEDS,
  ...CENTRAL_ASIA_GOOGLE,
  ...DIPLOMACY_GOOGLE,
  ...STRATEGIC_CAPEX_GOOGLE,
  ...ALLIED_NUCLEAR_GOOGLE,
  ...AI_CYBER_FEEDS,
  ...AI_CYBER_GOOGLE,
  ...CRINK_WATCH_FEEDS_DEF,
  ...SHARED_DEFENSE,
]);

export const ALL_ECON_FEEDS: NewsFeedDef[] = dedupeFeedsByUrl(SHARED_ECONOMY);

function dedupeFeedsByUrl(feeds: NewsFeedDef[]): NewsFeedDef[] {
  const theaters = new Map<string, Set<NewsTheater>>();
  for (const feed of feeds) {
    const set = theaters.get(feed.url) ?? new Set<NewsTheater>();
    set.add(feed.theater);
    theaters.set(feed.url, set);
  }
  const seen = new Set<string>();
  const out: NewsFeedDef[] = [];
  for (const feed of feeds) {
    if (seen.has(feed.url)) continue;
    seen.add(feed.url);
    out.push((theaters.get(feed.url)?.size ?? 0) > 1 ? { ...feed, multiTheater: true } : feed);
  }
  return out;
}

/** view 패키지에 따라 defense / economy RSS 목록 선택 */
export function feedsForPackages(packages: ViewPackageId[]): NewsFeedDef[] {
  const ids = packages.length > 0 ? packages : DEFAULT_PACKAGE_SELECTION;
  // 해운 위험 — 해협·유가·운임·보험 기사는 경제 피드(「Energy Chokepoint Risk」 등)에 있어 같이 받는다
  const wantEcon = ids.includes("geo-trader") || ids.includes("maritime");
  const wantDefense = ids.some((id) => id !== "geo-trader") || ids.length > 1;

  const merged: NewsFeedDef[] = [];
  if (wantDefense) merged.push(...ALL_NEWS_FEEDS);
  if (wantEcon) merged.push(...ALL_ECON_FEEDS);
  return dedupeFeedsByUrl(merged);
}

/**
 * 이 묶음이 기본 판과 같은 뉴스 빌드인가 — 경제 피드(지경학·해운)를 부르지 않으면 `feedsForPackages`가
 * 기본 판과 같은 피드를 돌리고 경제 전용 모드도 아니다. 같은 빌드를 키만 달리해 따로 돌리면 크론·서버가
 * 같은 일을 여러 번 하고, 분쟁 감시 판은 저장본이 비어 「모으는 중」만 나갔다(2026-12-23 진단).
 */
export function usesDefaultNewsBuild(packages: ViewPackageId[] | undefined): boolean {
  if (!packages?.length) return true;
  return !packages.includes("geo-trader") && !packages.includes("maritime");
}

export function isEconomyNewsMode(packages: ViewPackageId[]): boolean {
  const ids = packages.filter((id) => id !== "custom");
  return ids.length > 0 && ids.every((id) => id === "geo-trader");
}

function isEconomyFeedItemRelevant(
  title: string,
  category: string | undefined,
  feed: NewsFeedDef,
): boolean {
  const blob = `${title} ${category || ""}`;
  if (isEconomySoftNoise(blob) || NOISE.test(title)) return false;
  const genre = feed.econGenre ?? "markets";
  // 개별 장르(인프라·광물 등)는 피드 태그만으로 통과시키지 않고 본문 키워드를 확인
  if (genre !== "markets" && !economyGenreContentMatches(blob, genre)) return false;
  if (isNonEconomicHardNews(blob)) return false;
  if (feed.unfiltered) return true;
  return ECON_RELEVANCE.test(blob);
}

/**
 * 시장 와이어(거르지 않는 피드)에 실려 온 수사·사법 기사 — 돈·시장 낱말이 하나도 없으면 트레이더 판에서 뺀다
 * (2026-12-23 13차 점검: CNBC 「U.S. court finds FBI violated domestic surveillance rules」).
 */
const NON_ECON_LEGAL_RE =
  /\b(?:fbi|surveillance|court (?:finds|rules|ruled)|judge (?:rules|ruled|blocks)|indicted|arrested|police|murder|manslaughter|sentenced)\b/i;
export function isNonEconomicHardNews(text: string): boolean {
  return NON_ECON_LEGAL_RE.test(text) && !ECON_RELEVANCE.test(text);
}

export type FeedItemMeta = {
  /** Google News 중계 기사의 발행처(제목 뒤 «- Reuters») — 발행처 이름으로 타블로이드·Tier 1을 가린다 */
  publisher?: string;
  /** 기사 원문 주소 */
  link?: string;
  summary?: string;
};

export function isFeedItemRelevant(
  title: string,
  category: string | undefined,
  feed: NewsFeedDef,
  meta?: FeedItemMeta,
): boolean {
  if (NOISE.test(title)) return false;
  // 종목 이름이 없고 `clash`만 있는 스포츠 기사는 NOISE로 안 걸린다 (2026-12-13 크리켓 사례)
  if (isSportsOrEntertainmentText(`${title} ${category || ""}`)) return false;
  // 국내 정치·지역 사건은 전장 피드라도 받지 않는다 — 번역·사진 보강 비용도 아낀다 (2026-12-15)
  if (isDomesticNonSecurityNoise(title, category, feed.topic)) return false;
  // 찌라시·루머·타블로이드·미확인 카더라는 받지도 않는다 (2026-12-20)
  if (
    isRumorTabloidNoise({
      title,
      category,
      link: meta?.link,
      source: feed.name,
      publisher: meta?.publisher,
    })
  ) {
    return false;
  }
  // AI 사이버 해킹 전용 피드 — AI 낱말과 사이버 낱말이 함께 있을 때만 통과 (2026-12-20)
  if (feed.aiCyber) {
    return isAiCyberText(`${title} ${category || ""}`);
  }
  if (feed.topic === "economy") {
    return isEconomyFeedItemRelevant(title, category, feed);
  }
  if (feed.unfiltered) {
    // Google 쿼리도 사회·지경학 혼입 시 한 번 더 거름
    if (feed.theater === "japan") {
      return isJapanGeopoliticsNews(`${title} ${category || ""}`);
    }
    // 동남아·남미·아프리카 — 지정학만 (지경학 topic 피드가 있어도 전장 필터는 충돌 전용)
    if (isGeopoliticsOnlyTheater(feed.theater)) {
      const blob = `${title} ${category || ""}`;
      if (feed.theater === "southeast-asia") return isSoutheastAsiaConflictNews(blob);
      if (feed.theater === "south-america") return isSouthAmericaConflictNews(blob);
      return isAfricaConflictNews(blob);
    }
    return true;
  }
  const blob = `${title} ${category || ""}`;
  if (feed.theater === "japan") return isJapanGeopoliticsNews(blob);
  if (feed.theater === "southeast-asia") return isSoutheastAsiaConflictNews(blob);
  if (feed.theater === "south-america") return isSouthAmericaConflictNews(blob);
  if (feed.theater === "africa") return isAfricaConflictNews(blob);
  return THEATER_RELEVANCE[feed.theater].test(blob);
}
