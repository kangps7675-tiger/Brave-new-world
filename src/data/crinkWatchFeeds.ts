/**
 * 중·러·이·북 감시 — CRINK 횡단 RSS·공식 발표 피드 SSOT (2026-12-20).
 *
 * 개별 국가 PR에 없던 "4국을 가로지르는" 무료·합법 피드만 둔다.
 * Direct RSS 주소는 2026-12-20에 이 환경에서 직접 요청해 200 응답과 XML 본문을 확인했다.
 * Google News RSS 질의는 news.google.com/rss/search 주소로 200 응답을 확인했다.
 * 유료 API·본문 스크레이프는 없다. 막힌 곳(SIPRI 개별 RSS 302·CTBTO 403·BIS 피드 없음)은
 * Google News 사이트 질의로 대신한다.
 */

import type { NewsTheater } from "@/lib/news/types";
import type { CrinkSourceDef } from "@/data/crinkSourceRegistry";

export type CrinkWatchFeedKind = "rss" | "google-news";
export type CrinkWatchFeedHub = "PRK" | "CHN" | "RUS" | "IRN" | "CRINK";

export type CrinkWatchFeed = {
  id: string;
  /** feedCatalog 표시 이름 — 기존 피드와 겹치지 않는 이름을 쓴다 */
  name: string;
  labelKo: string;
  url: string;
  kind: CrinkWatchFeedKind;
  theater: NewsTheater;
  hub: CrinkWatchFeedHub;
  /** 이 피드의 1차 성격 */
  category: "think-tank" | "official" | "sanctions" | "cyber" | "diplomacy" | "nuclear";
  /** 직접 응답을 확인한 날. 질의는 200까지만 확인하고 내용이 매번 달라진다 */
  verifiedAt: "2026-12-20";
  noteKo: string;
  noteEn: string;
};

const G = (q: string) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;

export const CRINK_WATCH_FEEDS: readonly CrinkWatchFeed[] = [
  // ── 싱크탱크 (횡단) ──────────────────────────────────────
  {
    id: "crink-csis-missile-threat",
    name: "CSIS Missile Threat",
    labelKo: "CSIS 미사일 위협 프로젝트",
    url: "https://missilethreat.csis.org/feed/",
    kind: "rss",
    theater: "global",
    hub: "CRINK",
    category: "think-tank",
    verifiedAt: "2026-12-20",
    noteKo: "4국 미사일·핵 프로그램 분석. RSS 200 확인. 제목·링크 인용만 하고 원문·이미지는 재전시하지 않는다.",
    noteEn: "Missile and nuclear program analysis across the four states. RSS 200 verified; headlines and links only.",
  },
  {
    id: "crink-csis-chinapower",
    name: "CSIS ChinaPower",
    labelKo: "CSIS 차이나파워",
    url: "https://chinapower.csis.org/feed/",
    kind: "rss",
    theater: "china-taiwan",
    hub: "CHN",
    category: "think-tank",
    verifiedAt: "2026-12-20",
    noteKo: "중국 군사·경제·기술 데이터 분석. RSS 200 확인. 인용은 제목·링크만.",
    noteEn: "Chinese military, economic and technology analysis. RSS 200 verified; headlines and links only.",
  },
  {
    id: "crink-csis-beyond-parallel",
    name: "CSIS Beyond Parallel",
    labelKo: "CSIS 비욘드 패럴렐",
    url: "https://beyondparallel.csis.org/feed/",
    kind: "rss",
    theater: "korea",
    hub: "PRK",
    category: "think-tank",
    verifiedAt: "2026-12-20",
    noteKo: "북한 거점·위성 판독 분석. RSS 200 확인. 위성 그래픽 재전시 금지.",
    noteEn: "DPRK site and satellite analysis. RSS 200 verified; satellite graphics not republished.",
  },
  {
    id: "crink-csis-amti",
    name: "CSIS AMTI",
    labelKo: "CSIS 아시아 해양 투명성 이니셔티브",
    url: "https://amti.csis.org/feed/",
    kind: "rss",
    theater: "china-taiwan",
    hub: "CHN",
    category: "think-tank",
    verifiedAt: "2026-12-20",
    noteKo: "남중국해·대만해협 해상 동향. RSS 200 확인.",
    noteEn: "South China Sea and Taiwan Strait maritime developments. RSS 200 verified.",
  },
  {
    id: "crink-38-north",
    name: "38 North",
    labelKo: "38 노스",
    url: "https://www.38north.org/feed/",
    kind: "rss",
    theater: "korea",
    hub: "PRK",
    category: "think-tank",
    verifiedAt: "2026-12-20",
    noteKo: "스팀슨센터 북한 전문 매체. RSS 200 확인. 제목·요약·링크 인용만.",
    noteEn: "Stimson Center's North Korea outlet. RSS 200 verified; titles, excerpts and links only.",
  },
  {
    id: "crink-csis-global",
    name: "CSIS",
    labelKo: "CSIS",
    url: "https://www.csis.org/rss.xml",
    kind: "rss",
    theater: "global",
    hub: "CRINK",
    category: "think-tank",
    verifiedAt: "2026-12-20",
    noteKo: "CSIS 전체 연구·행사 피드. RSS 200 확인.",
    noteEn: "CSIS-wide research and event feed. RSS 200 verified.",
  },
  {
    id: "crink-rusi",
    name: "RUSI",
    labelKo: "왕립합동군사연구소(RUSI)",
    url: "https://www.rusi.org/rss/latest-publications.xml",
    kind: "rss",
    theater: "global",
    hub: "RUS",
    category: "think-tank",
    verifiedAt: "2026-12-20",
    noteKo: "영국 RUSI 최신 보고서. RSS 200 확인. 보고서 PDF 재배포 금지.",
    noteEn: "Latest RUSI publications. RSS 200 verified; report PDFs not redistributed.",
  },
  {
    id: "crink-bellingcat",
    name: "Bellingcat",
    labelKo: "벨링캣",
    url: "https://www.bellingcat.com/feed/",
    kind: "rss",
    theater: "global",
    hub: "CRINK",
    category: "think-tank",
    verifiedAt: "2026-12-20",
    noteKo: "오픈소스 조사 매체. RSS 200 확인. 이미지 재사용 금지.",
    noteEn: "Open-source investigation outlet. RSS 200 verified; images not reused.",
  },
  // ── 공식 기관·제재·사이버 ─────────────────────────────────
  {
    id: "crink-iaea-topnews",
    name: "IAEA",
    labelKo: "국제원자력기구(IAEA)",
    url: "https://www.iaea.org/feeds/topnews",
    kind: "rss",
    theater: "global",
    hub: "IRN",
    category: "official",
    verifiedAt: "2026-12-20",
    noteKo: "IAEA 주요 소식. RSS 200 확인. 사찰·이사회 발표를 1차 근거로 쓴다.",
    noteEn: "IAEA top news. RSS 200 verified; inspection and Board statements as primary sources.",
  },
  {
    id: "crink-un-press",
    name: "UN Press",
    labelKo: "유엔 언론보도",
    url: "https://press.un.org/en/rss.xml",
    kind: "rss",
    theater: "global",
    hub: "PRK",
    category: "official",
    verifiedAt: "2026-12-20",
    noteKo: "유엔 사무국·안보리 언론보도. RSS 200 확인. 안보리 성명·제재 위원회 보도를 잡는다.",
    noteEn: "UN Secretariat and Security Council press. RSS 200 verified; covers Council statements and sanctions committees.",
  },
  {
    id: "crink-doj-press",
    name: "US DOJ",
    labelKo: "미 법무부(DOJ) 보도",
    url: "https://www.justice.gov/news/rss?type=press_release",
    kind: "rss",
    theater: "global",
    hub: "CHN",
    category: "cyber",
    verifiedAt: "2026-12-20",
    noteKo: "미 법무부 보도자료. RSS 200 확인. 스파이·사이버·제재 위반 기소 1차 근거.",
    noteEn: "US Justice Department press releases. RSS 200 verified; primary source for espionage, cyber and sanctions indictments.",
  },
  {
    id: "crink-fbi-press",
    name: "FBI Press",
    labelKo: "미 연방수사국(FBI) 보도",
    url: "https://www.fbi.gov/news/press-releases/press-releases/rss.xml",
    kind: "rss",
    theater: "global",
    hub: "IRN",
    category: "cyber",
    verifiedAt: "2026-12-20",
    noteKo: "FBI 보도자료. RSS 200 확인. 사이버 귀속·적발 발표 1차 근거.",
    noteEn: "FBI press releases. RSS 200 verified; primary source for cyber attribution and takedown announcements.",
  },
  {
    id: "crink-cisa-news",
    name: "CISA News",
    labelKo: "미 사이버보안청(CISA) 소식",
    url: "https://www.cisa.gov/news.xml",
    kind: "rss",
    theater: "global",
    hub: "RUS",
    category: "cyber",
    verifiedAt: "2026-12-20",
    noteKo: "CISA 소식 피드. RSS 200 확인. 전체 권고 피드(all.xml)는 3MB라 허브 모니터에서만 따로 받는다.",
    noteEn: "CISA news feed. RSS 200 verified; the full advisories feed is 3 MB and is polled only by the hub monitor.",
  },
  // ── 외교·협상 채널 질의 ──────────────────────────────────
  {
    id: "crink-gn-kr-kp",
    name: "Google News · CRINK · 남북 대화",
    labelKo: "남북 대화·이재명-김정은 변수",
    url: G('("South Korea" OR "North Korea" OR "Lee Jae-myung" OR "Kim Jong Un") (talks OR summit OR hotline OR "inter-Korean" OR dialogue OR liaison)'),
    kind: "google-news",
    theater: "korea",
    hub: "PRK",
    category: "diplomacy",
    verifiedAt: "2026-12-20",
    noteKo: "남북 대화·접촉 채널 질의. Google News RSS 200 확인.",
    noteEn: "Inter-Korean dialogue and contact query. Google News RSS 200 verified.",
  },
  {
    id: "crink-gn-eu-ru",
    name: "Google News · CRINK · 유럽-러시아 대화",
    labelKo: "유럽-러시아 대화·르펜 변수",
    url: G('(Le Pen OR France OR Germany OR Europe OR EU) (Russia OR Putin) (dialogue OR talks OR "sanctions relief" OR summit OR normalisation OR normalization)'),
    kind: "google-news",
    theater: "russia-ukraine",
    hub: "RUS",
    category: "diplomacy",
    verifiedAt: "2026-12-20",
    noteKo: "유럽-러시아 대화 복원 변수 질의. Google News RSS 200 확인.",
    noteEn: "Europe–Russia dialogue variable query. Google News RSS 200 verified.",
  },
  {
    id: "crink-gn-us-cn",
    name: "Google News · CRINK · 미중 핫라인",
    labelKo: "미중 핫라인·정상 소통",
    url: G('("US China" OR "US-China" OR "Xi Jinping" OR "Biden Xi" OR "Trump Xi") (hotline OR "military communication" OR "military talks" OR "trade deal" OR "trade talks" OR summit)'),
    kind: "google-news",
    theater: "china-taiwan",
    hub: "CHN",
    category: "diplomacy",
    verifiedAt: "2026-12-20",
    noteKo: "미중 핫라인·정상 소통 질의. Google News RSS 200 확인.",
    noteEn: "US–China hotline and leader channel query. Google News RSS 200 verified.",
  },
  {
    id: "crink-gn-il-ir",
    name: "Google News · CRINK · 이스라엘-이란 막후",
    labelKo: "이스라엘-이란 막후·핵 협상",
    url: G('(Israel OR Iran) ("backchannel" OR "back-channel" OR "indirect talks" OR mediation OR Oman OR Qatar OR Geneva) (nuclear OR ceasefire OR missile OR sanctions)'),
    kind: "google-news",
    theater: "middle-east",
    hub: "IRN",
    category: "diplomacy",
    verifiedAt: "2026-12-20",
    noteKo: "이스라엘-이란 막후·중재 질의. Google News RSS 200 확인.",
    noteEn: "Israel–Iran back-channel and mediation query. Google News RSS 200 verified.",
  },
  {
    id: "crink-gn-cyber",
    name: "Google News · CRINK · 사이버 귀속",
    labelKo: "CRINK 사이버 귀속·권고",
    url: G('(CISA OR FBI OR NCSC OR DOJ OR Europol) (Russia OR China OR Iran OR "North Korea") (cyber OR hacking OR ransomware OR malware OR indictment OR advisory OR "APT")'),
    kind: "google-news",
    theater: "global",
    hub: "CRINK",
    category: "cyber",
    verifiedAt: "2026-12-20",
    noteKo: "4국 사이버 귀속·적발·권고 질의. Google News RSS 200 확인.",
    noteEn: "Cyber attribution, takedown and advisory query across the four states. Google News RSS 200 verified.",
  },
  {
    id: "crink-gn-sanctions",
    name: "Google News · CRINK · 제재·수출통제",
    labelKo: "OFAC·BIS·UN 제재·수출통제",
    url: G('(OFAC OR BIS OR "Entity List" OR "UN Security Council" OR "1718 Committee") (Russia OR China OR Iran OR "North Korea") (sanctions OR designations OR "export controls" OR "export restrictions")'),
    kind: "google-news",
    theater: "global",
    hub: "CRINK",
    category: "sanctions",
    verifiedAt: "2026-12-20",
    noteKo: "제재·수출통제 지정 질의. Google News RSS 200 확인.",
    noteEn: "Sanctions and export-control designation query. Google News RSS 200 verified.",
  },
  {
    id: "crink-gn-nuclear-quake",
    name: "Google News · CRINK · 핵·천층 지진",
    labelKo: "CRINK 핵·천층 지진·사보타주",
    url: G('(IAEA OR CTBTO OR USGS OR seismologists) (Iran OR "North Korea" OR Russia OR China) (nuclear OR enrichment OR "test site" OR earthquake OR seismic OR "shallow quake")'),
    kind: "google-news",
    theater: "global",
    hub: "CRINK",
    category: "nuclear",
    verifiedAt: "2026-12-20",
    noteKo: "핵·천층 지진·시험장 질의. Google News RSS 200 확인.",
    noteEn: "Nuclear, shallow-quake and test-site query. Google News RSS 200 verified.",
  },
  {
    id: "crink-gn-alignment",
    name: "Google News · CRINK · 공조·균열",
    labelKo: "4국 공조·균열·이합집산",
    url: G('("Russia China" OR "North Korea Russia" OR "China North Korea" OR "Iran Russia" OR "Iran China" OR BRICS) (alliance OR treaty OR "strategic partnership" OR friction OR snub OR competition OR summit)'),
    kind: "google-news",
    theater: "global",
    hub: "CRINK",
    category: "diplomacy",
    verifiedAt: "2026-12-20",
    noteKo: "4국 공조·균열 질의. Google News RSS 200 확인.",
    noteEn: "Alignment and friction across the four states. Google News RSS 200 verified.",
  },
  {
    id: "crink-gn-bis-site",
    name: "Google News · CRINK · BIS 수출통제",
    labelKo: "미 산업안보국(BIS) 수출통제",
    url: G("site:bis.doc.gov (Entity List OR export controls OR China OR Russia OR Iran OR North Korea)"),
    kind: "google-news",
    theater: "global",
    hub: "CHN",
    category: "sanctions",
    verifiedAt: "2026-12-20",
    noteKo: "BIS는 공개 RSS가 이 환경에서 응답하지 않아 Google News 사이트 질의로 받는다. RSS 200 확인.",
    noteEn: "BIS has no reachable public RSS here, so a Google News site query is used. RSS 200 verified.",
  },
];

export function crinkWatchFeedById(id: string): CrinkWatchFeed | undefined {
  return CRINK_WATCH_FEEDS.find((f) => f.id === id);
}

export function crinkWatchFeedsVerifiedOn(date: string): CrinkWatchFeed[] {
  return CRINK_WATCH_FEEDS.filter((f) => f.verifiedAt === date);
}

/** feedCatalog의 `NewsFeedDef`로 옮길 때 쓰는 최소 모양 */
export function crinkWatchFeedDefs(): Array<{
  url: string;
  name: string;
  theater: NewsTheater;
  unfiltered: true;
}> {
  return CRINK_WATCH_FEEDS.map((f) => ({
    url: f.url,
    name: f.name,
    theater: f.theater,
    unfiltered: true as const,
  }));
}

function feedHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

/**
 * `crinkSourceRegistry.ts`에 합칠 CRINK 횡단 소스.
 * hub가 CRINK인 항목은 허브 분류가 필요해 CHN으로 둔다(횡단 피드라 어느 한 나라 전용이 아니다).
 */
export const CRINK_WATCH_SOURCES: CrinkSourceDef[] = CRINK_WATCH_FEEDS.map((f) => {
  const host = feedHost(f.url);
  const isOfficial = f.category === "official" || f.category === "cyber" || f.category === "sanctions";
  return {
    id: f.id,
    label: f.name,
    labelKo: f.labelKo,
    hub: f.hub === "CRINK" ? "CHN" : f.hub,
    role: isOfficial ? "primary" : "secondary",
    stream: "hub-monitor",
    ingest: f.kind === "rss" ? "rss" : "google-site",
    feedUrl: f.url,
    homepage: f.kind === "rss" ? f.url : "https://news.google.com/",
    blockHosts: host && host !== "news.google.com" ? [host] : [],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: `${f.noteKo} ${f.noteEn}`,
    tierNeedles: [f.name.toLowerCase(), f.labelKo.toLowerCase()],
    note: `${f.verifiedAt} 200 확인 · ${f.category}`,
  };
});
