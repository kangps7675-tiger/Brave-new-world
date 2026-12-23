/**
 * 매체를 이름 조각이 아니라 도메인으로 구별하는 목록. 같은 이름의 다른 매체나 주소 안의 단어에
 * 속지 않는다. 소유·재원 구조(ownership)를 같이 적어서 화면이 "러시아 국영"처럼 말할 수 있게 한다.
 *
 * ⚠ 초안이다. 매체의 소유·편집 독립성은 논쟁이 있을 수 있어, 새로 넣거나 고칠 때는 근거(RSF 지수,
 * 소유 구조 공시 등)를 note에 적고 필성이 검수한다. 목록에 없는 매체는 기본 2등급(보완 매체)이다.
 */
import type { MediaTrustTier } from "@/lib/news/types";

export type MediaOwnership =
  | "wire" //          통신사·와이어(정부에서 편집 독립)
  | "independent" //   민간 독립 언론
  | "public" //        공영(재원은 공적이나 편집 독립이 제도로 보장)
  | "state" //         국영·정부 통제 매체
  | "party" //         정파·무장단체 계열 매체
  | "osint" //         민간 OSINT
  | "think-tank"; //   연구소

export type MediaEntry = {
  name: string;
  hosts: string[];
  /**
   * Google News 중계(news.google.com)처럼 원문 도메인이 가려질 때 발행처 이름으로 찾기 위한 별칭.
   * 예: "NHK WORLD-JAPAN", "조선일보", "The Chosun Daily".
   */
  aliases?: string[];
  /** ISO 3166-1 alpha-2(소문자). 국제 매체는 null. */
  country: string | null;
  ownership: MediaOwnership;
  tier: MediaTrustTier;
  note?: string;
};

const e = (
  name: string,
  hosts: string[],
  country: string | null,
  ownership: MediaOwnership,
  tier: MediaTrustTier,
  note?: string,
  aliases?: string[],
): MediaEntry => ({
  name, hosts, country, ownership, tier, ...(note ? { note } : {}), ...(aliases ? { aliases } : {}),
});

export const MEDIA_REGISTRY: readonly MediaEntry[] = [
  // 통신사
  e("Reuters", ["reuters.com"], "gb", "wire", 1),
  e("Associated Press", ["apnews.com", "ap.org"], "us", "wire", 1),
  e("AFP", ["afp.com"], "fr", "wire", 1),
  e("dpa", ["dpa.com", "dpa-international.com"], "de", "wire", 1),
  e("EFE", ["efe.com"], "es", "wire", 1),
  e("ANSA", ["ansa.it"], "it", "wire", 1),
  e("PTI", ["ptinews.com"], "in", "wire", 1),
  e("Yonhap", ["yna.co.kr", "yonhapnews.co.kr", "yonhapnews.net", "yonhapnewstv.co.kr"], "kr", "wire", 1, "국가기간통신사이나 편집 독립 인정", ["연합뉴스", "연합뉴스TV", "Yonhap News", "Yonhap News Agency", "Yonhap News TV"]),
  e("Newsis", ["newsis.com"], "kr", "wire", 1, "민영 뉴스 통신사", ["뉴시스", "Newsis Korea"]),
  e("News1", ["news1.kr"], "kr", "wire", 1, "민영 뉴스 통신사", ["뉴스1", "News1 Korea"]),
  e("Kyodo", ["kyodonews.net", "kyodonews.jp"], "jp", "wire", 1),
  e("Jiji", ["jiji.com"], "jp", "wire", 1),
  // 민간 독립 언론
  e("The New York Times", ["nytimes.com"], "us", "independent", 1),
  e("The Washington Post", ["washingtonpost.com"], "us", "independent", 1),
  e("The Wall Street Journal", ["wsj.com"], "us", "independent", 1),
  e("Financial Times", ["ft.com"], "gb", "independent", 1),
  e("Bloomberg", ["bloomberg.com"], "us", "independent", 1),
  e("The Guardian", ["theguardian.com"], "gb", "independent", 1),
  e("The Economist", ["economist.com"], "gb", "independent", 1),
  e("CNBC", ["cnbc.com"], "us", "independent", 1),
  e("CNN", ["cnn.com"], "us", "independent", 2),
  e("Fox News", ["foxnews.com"], "us", "independent", 2),
  e("NBC News", ["nbcnews.com"], "us", "independent", 2),
  e("The Hindu", ["thehindu.com"], "in", "independent", 2),
  e("Times of India", ["timesofindia.indiatimes.com", "indiatimes.com"], "in", "independent", 2),
  e("SCMP", ["scmp.com"], "hk", "independent", 2, "알리바바 소유"),
  // 공영(편집 독립 제도)
  e("BBC", ["bbc.com", "bbc.co.uk"], "gb", "public", 1),
  e("NHK", ["nhk.or.jp"], "jp", "public", 1, "Google News 발행처 표기(NHK WORLD · NHK WORLD-JAPAN · NHK NEWS WEB)도 같은 매체로 본다", ["NHK WORLD", "NHK WORLD-JAPAN", "NHK NEWS WEB", "NHKニュース", "NHK 뉴스"]),
  e("Deutsche Welle", ["dw.com"], "de", "public", 1, "정부 재원, 법으로 편집 독립 규정"),
  e("KBS", ["kbs.co.kr"], "kr", "public", 1, "공영방송(법정 편집 독립). 정권별 편향·인사 개입 논란은 있음", ["KBS News", "KBS World", "KBS 뉴스", "KBS뉴스", "Korean Broadcasting System"]),
  e("MBC", ["imbc.com", "mbc.co.kr"], "kr", "public", 1, "공영방송(방송문화진흥회 대주주). 정권별 편향 논란은 있음", ["MBC News", "MBC 뉴스", "MBC뉴스", "Munhwa Broadcasting Corporation", "문화방송"]),
  // 한국 주요 언론 — Google News 중계(news.google.com)는 원문 도메인이 가려져 발행처 이름(publisher)만 남는다.
  // 2026-12-20: 이름만으로 매체를 못 찾아 정상 언론이 미확인(outletVetted=false)으로 떨어지던 문제를 고친다.
  // 등급 기준은 위와 같다 — 방송·통신은 편집 독립 구조가 확인돼 1등급, 종합·경제 일간지는 편향 논란으로 2등급.
  e("YTN", ["ytn.co.kr"], "kr", "independent", 1, "24시간 뉴스 전문 채널", ["YTN News", "YTN 뉴스", "YTN뉴스"]),
  e("SBS", ["sbs.co.kr"], "kr", "independent", 1, "민영 지상파 방송", ["SBS News", "SBS 뉴스", "SBS뉴스", "Seoul Broadcasting System"]),
  e("Chosun Ilbo", ["chosun.com", "chosunbiz.com"], "kr", "independent", 2, "종합일간지 — 보수 논조 편향 논란. 영문판 The Chosun Daily 포함", ["조선일보", "조선닷컴", "조선비즈", "ChosunBiz", "The Chosun Ilbo", "Chosun Daily", "The Chosun Daily"]),
  e("JoongAng Ilbo", ["joongang.co.kr", "joins.com", "koreajoongangdaily.com"], "kr", "independent", 2, "종합일간지 — 편향 논란. 영문판 Korea JoongAng Daily 포함", ["중앙일보", "JoongAng Daily", "Korea JoongAng Daily", "The Korea JoongAng Daily"]),
  e("The Dong-A Ilbo", ["donga.com"], "kr", "independent", 2, "종합일간지 — 편향 논란", ["동아일보", "Dong-A Ilbo", "DongA Ilbo", "The DongA Ilbo"]),
  e("The Hankyoreh", ["hani.co.kr"], "kr", "independent", 2, "종합일간지 — 진보 논조 편향 논란", ["한겨레", "한겨레신문", "Hankyoreh"]),
  e("Kyunghyang Shinmun", ["khan.co.kr"], "kr", "independent", 2, "종합일간지 — 진보 논조 편향 논란", ["경향신문", "The Kyunghyang Shinmun"]),
  e("The Korea Times", ["koreatimes.co.kr"], "kr", "independent", 2, "영자 일간지 — 편향 논란", ["코리아타임스", "Korea Times"]),
  e("The Korea Herald", ["koreaherald.com"], "kr", "independent", 2, "영자 일간지 — 편향 논란", ["코리아헤럴드", "Korea Herald"]),
  e("Maeil Business Newspaper", ["mk.co.kr", "pulsenews.co.kr"], "kr", "independent", 2, "경제 일간지 — 편향 논란. 영문판 Pulse 포함", ["매일경제", "매일경제신문", "Maeil Business", "Maeil Business News Korea", "Pulse by Maeil"]),
  e("The Korea Economic Daily", ["hankyung.com", "kedglobal.com"], "kr", "independent", 2, "경제 일간지 — 편향 논란. 영문판 KED Global 포함", ["한국경제", "한국경제신문", "Korea Economic Daily", "KED Global", "KEDGlobal"]),
  e("JTBC", ["jtbc.co.kr"], "kr", "independent", 2, "종합편성채널 — 편향 논란", ["JTBC News", "JTBC 뉴스", "JTBC뉴스"]),
  e("Hankook Ilbo", ["hankookilbo.com"], "kr", "independent", 2, "종합일간지 — 편향 논란", ["한국일보", "The Hankook Ilbo"]),
  e("Seoul Shinmun", ["seoul.co.kr"], "kr", "independent", 2, "종합일간지 — 편향 논란", ["서울신문", "The Seoul Shinmun"]),
  e("Kookmin Ilbo", ["kmib.co.kr"], "kr", "independent", 2, "종합일간지 — 편향 논란", ["국민일보", "Kukmin Ilbo", "The Kukmin Daily"]),
  // 일본 일간지 — 구글 뉴스 경유 글이 판정에서 빠지던 것을 바로잡으며 추가(2026-12-20, 필성 검수 대상)
  e("Nikkei", ["nikkei.com"], "jp", "independent", 2, "경제 일간지. 영문판 Nikkei Asia 포함", ["日本経済新聞", "日経新聞", "Nikkei Asia"]),
  e("The Asahi Shimbun", ["asahi.com"], "jp", "independent", 2, "종합일간지", ["朝日新聞", "Asahi Shimbun"]),
  e("The Yomiuri Shimbun", ["yomiuri.co.jp"], "jp", "independent", 2, "종합일간지. 영문판 The Japan News 포함", ["読売新聞", "Yomiuri Shimbun", "The Japan News"]),
  e("The Mainichi", ["mainichi.jp"], "jp", "independent", 2, "종합일간지", ["毎日新聞", "Mainichi Shimbun"]),
  e("The Japan Times", ["japantimes.co.jp"], "jp", "independent", 2, "영자 일간지", ["Japan Times"]),
  // 그 밖에 구글 뉴스로 자주 들어오는 편집국 있는 매체(2026-12-20, 필성 검수 대상)
  e("i24NEWS", ["i24news.tv"], "il", "independent", 2, "이스라엘 민영 국제 뉴스 채널", ["i24 News"]),
  e("Fortune", ["fortune.com"], "us", "independent", 2, "경제 잡지·온라인"),
  e("The Defense Post", ["thedefensepost.com"], null, "independent", 2, "국방 전문 온라인 매체", ["Defense Post"]),
  e("The Tribune", ["tribuneindia.com"], "in", "independent", 2, "인도 일간지", ["Tribune India", "The Tribune India"]),
  // 운영 판정에서 정상 언론인데 빠지던 7곳(2026-12-20, 필성 승인 — 2등급)
  e("Gulf News", ["gulfnews.com"], "ae", "independent", 2, "UAE 영자 일간지. 두바이 기반 민간 소유"),
  e("The Washington Times", ["washingtontimes.com"], "us", "independent", 2, "미국 일간지. 보수 논조", ["Washington Times"]),
  e("India Today", ["indiatoday.in"], "in", "independent", 2, "인도 시사 잡지·방송 그룹"),
  e("Il Sole 24 Ore", ["ilsole24ore.com"], "it", "independent", 2, "이탈리아 경제 일간지. 이탈리아 산업연맹 소유", ["Il Sole 24 ORE", "Sole 24 Ore"]),
  e("Firstpost", ["firstpost.com"], "in", "independent", 2, "인도 온라인 뉴스. Network18 계열"),
  e("Seoul Economic Daily", ["sedaily.com"], "kr", "independent", 2, "경제 일간지", ["서울경제", "서울경제신문"]),
  e("The Media Line", ["themedialine.org"], null, "independent", 2, "중동 전문 비영리 통신", ["Media Line"]),
  // 우크라이나·러시아 독립/망명
  e("Kyiv Independent", ["kyivindependent.com"], "ua", "independent", 1),
  e("Kyiv Post", ["kyivpost.com"], "ua", "independent", 1),
  e("Ukrinform", ["ukrinform.net", "ukrinform.ua"], "ua", "wire", 2, "국가 통신사. 직접통제형은 아니지만(PRESS_FREEDOM_REFERENCE UA partly-free) 전시 제약이 있어 2등급(2026-12-20)"),
  e("Ukrainska Pravda", ["pravda.com.ua"], "ua", "independent", 2),
  e("Meduza", ["meduza.io"], "lv", "independent", 1, "러시아어 망명 매체"),
  e("The Moscow Times", ["themoscowtimes.com"], "nl", "independent", 1, "러시아 관련 망명 매체"),
  e("Mediazona", ["zona.media", "mediazona.ru"], null, "independent", 1),
  // 중동
  e("Al Jazeera", ["aljazeera.com"], "qa", "independent", 2, "카타르 왕실 재원"),
  e("Al Arabiya", ["alarabiya.net"], "sa", "independent", 2, "사우디 계열 소유"),
  e("Haaretz", ["haaretz.com"], "il", "independent", 2),
  e("The Times of Israel", ["timesofisrael.com"], "il", "independent", 2),
  e("The Jerusalem Post", ["jpost.com"], "il", "independent", 2),
  e("Ynet", ["ynetnews.com", "ynet.co.il"], "il", "independent", 2),
  e("Iran International", ["iranintl.com"], "gb", "independent", 2, "런던 기반 페르시아어 매체"),
  e("Anadolu Agency", ["aa.com.tr"], "tr", "wire", 2, "국영 통신사이나 경계 사례로 2등급 유지(기존 정책)"),
  // 국영·정부 통제
  e("TASS", ["tass.com", "tass.ru"], "ru", "state", 3),
  e("RIA Novosti", ["ria.ru", "rian.ru"], "ru", "state", 3),
  e("RT", ["rt.com"], "ru", "state", 3),
  e("Sputnik", ["sputniknews.com", "sputnikglobe.com"], "ru", "state", 3),
  e("Rossiyskaya Gazeta", ["rg.ru"], "ru", "state", 3),
  e("Xinhua", ["xinhuanet.com", "news.cn"], "cn", "state", 3),
  e("CGTN", ["cgtn.com"], "cn", "state", 3),
  e("Global Times", ["globaltimes.cn"], "cn", "state", 3),
  e("China Daily", ["chinadaily.com.cn"], "cn", "state", 3),
  e("People's Daily", ["people.com.cn", "peopledaily.com.cn"], "cn", "state", 3),
  e("CCTV", ["cctv.com", "cctv.cn"], "cn", "state", 3),
  e("KCNA", ["kcna.kp", "kcna.co.jp"], "kp", "state", 3),
  e("Rodong Sinmun", ["rodong.rep.kp"], "kp", "state", 3),
  e("Press TV", ["presstv.ir", "presstv.com"], "ir", "state", 3),
  e("IRNA", ["irna.ir", "irna.ir"], "ir", "state", 3),
  e("Fars News", ["farsnews.ir"], "ir", "state", 3, "IRGC 계열"),
  e("Tasnim", ["tasnimnews.com"], "ir", "state", 3, "IRGC 계열"),
  e("Mehr News", ["mehrnews.com"], "ir", "state", 3),
  e("SANA", ["sana.sy"], "sy", "state", 3),
  e("TRT World", ["trtworld.com", "trt.net.tr"], "tr", "state", 3),
  // 정파·무장단체 계열
  e("Al-Manar", ["almanar.com.lb"], "lb", "party", 3, "헤즈볼라 계열"),
  e("Al-Masirah", ["almasirah.net", "almasirah.net.ye"], "ye", "party", 3, "후티 계열"),
  // OSINT·연구소
  e("Bellingcat", ["bellingcat.com"], null, "osint", 2),
  e("Oryx", ["oryxspioenkop.com"], null, "osint", 2),
  e("The War Zone", ["twz.com", "thedrive.com"], "us", "osint", 2),
  e("ISW", ["understandingwar.org"], "us", "think-tank", 2),
  e("Critical Threats", ["criticalthreats.org"], "us", "think-tank", 2),
  e("CSIS", ["csis.org"], "us", "think-tank", 2),
  e("Chatham House", ["chathamhouse.org"], "gb", "think-tank", 2),
  e("International Crisis Group", ["crisisgroup.org"], null, "think-tank", 2),
  e("Carnegie", ["carnegieendowment.org"], "us", "think-tank", 2),
  e("38 North", ["38north.org"], "us", "think-tank", 2),
  e("NK News", ["nknews.org"], null, "osint", 2),
  e("Jamestown Foundation", ["jamestown.org"], "us", "think-tank", 2),
  e("IISS", ["iiss.org"], "gb", "think-tank", 2),
  e("Janes", ["janes.com"], "gb", "think-tank", 2),
];

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/** 주소의 도메인으로 매체를 찾는다. 하위 도메인(en.yna.co.kr 등)도 잡는다. */
export function mediaByHost(host: string): MediaEntry | null {
  const h = host.toLowerCase().replace(/^www\./, "");
  if (!h) return null;
  return MEDIA_REGISTRY.find((row) => row.hosts.some((domain) => hostMatches(h, domain))) ?? null;
}

const HANGUL_RE = /[\uac00-\ud7a3]/;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * 발행처 이름 안에 별칭이 들어 있는가.
 * - 한글 별칭은 조사가 붙어도 잡히게 부분 문자열로 본다("조선일보는", "연합뉴스TV").
 * - 라틴 별칭은 낱말 경계로만 본다. "SBS"가 "SBSA"에, "Korea Times"가 "Korea Timeshare"에 걸리지 않게.
 */
function aliasMatches(name: string, alias: string): boolean {
  const needle = alias.trim().toLowerCase();
  if (!needle) return false;
  if (HANGUL_RE.test(needle)) return name.includes(needle);
  return new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(needle)}(?:$|[^a-z0-9])`).test(name);
}

/**
 * 매체 이름·별칭으로 등록 매체를 찾는다. Google News 중계처럼 원문 도메인이 가려진 기사의
 * 발행처 이름(publisher)을 등록 매체로 되돌리는 데 쓴다. 목록에 없으면 null.
 */
export function mediaByName(source: string): MediaEntry | null {
  const name = source.trim().toLowerCase();
  if (!name) return null;
  return (
    MEDIA_REGISTRY.find((row) =>
      [row.name, ...(row.aliases ?? [])].some((alias) => aliasMatches(name, alias)),
    ) ?? null
  );
}
