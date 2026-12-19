/**
 * CRINK 허브 전문 소스 SSOT.
 * feedCatalog / referenceMonitor / mediaTiers / thumb 차단이 여기를 읽는다.
 *
 * 텍스트: 제목·짧은 요약·원문 링크만. 본문·위성 원본·전선 타일 재전시 금지.
 * 이미지: never-source-asset — 기관 og/enclosure를 카드 메인으로 쓰지 않음.
 */

import type { AxisHubId } from "@/data/axisNetwork";
import type { NewsTheater } from "@/lib/news/types";

export type CrinkSourceRole =
  | "primary"
  | "secondary"
  | "counterLens"
  | "outboundOnly";

export type CrinkIngestKind = "rss" | "google-site" | "outbound";

export type CrinkSourceDef = {
  id: string;
  label: string;
  labelKo: string;
  hub: AxisHubId;
  role: CrinkSourceRole;
  /** 허브 모니터(분석) vs 전장 속보 보조 */
  stream: "hub-monitor" | "theater-news";
  ingest: CrinkIngestKind;
  /** RSS URL 또는 Google News q= 용 site 쿼리 */
  feedUrl?: string;
  googleQuery?: string;
  homepage: string;
  /** og/enclosure 차단용 호스트 (소문자, www 없이) */
  blockHosts: string[];
  imagePolicy: "never-source-asset";
  commercialUse: "unknown" | "license-required";
  commercialNote: string;
  /** mediaTiers 매칭용 키워드 */
  tierNeedles: string[];
  /** counterLens / outbound 안내 */
  note?: string;
};

const G = (q: string) =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;

export const CRINK_SOURCES: CrinkSourceDef[] = [
  // ── PRK ──────────────────────────────────────────────
  {
    id: "38-north",
    label: "38 North",
    labelKo: "38 노스",
    hub: "PRK",
    role: "primary",
    stream: "hub-monitor",
    ingest: "rss",
    feedUrl: "https://www.38north.org/feed/",
    homepage: "https://www.38north.org/",
    blockHosts: ["38north.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "Stimson 38 North — RSS 제목·요약·링크 인용만. 위성 그래픽 재전시 금지.",
    tierNeedles: ["38 north", "38north"],
  },
  {
    id: "csis-beyond-parallel",
    label: "CSIS Beyond Parallel",
    labelKo: "CSIS 비욘드 패럴렐",
    hub: "PRK",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "rss",
    feedUrl: "https://beyondparallel.csis.org/feed/",
    homepage: "https://beyondparallel.csis.org/",
    blockHosts: ["beyondparallel.csis.org", "csis.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "CSIS Beyond Parallel — RSS 인용 범위 확인 필요. 위성 자산 재전시 금지.",
    tierNeedles: ["beyond parallel", "csis"],
  },
  {
    id: "nk-news",
    label: "NK News",
    labelKo: "NK 뉴스",
    hub: "PRK",
    role: "secondary",
    stream: "theater-news",
    ingest: "google-site",
    googleQuery: 'site:nknews.org (missile OR nuclear OR Kim OR Pyongyang OR satellite)',
    feedUrl: G('site:nknews.org (missile OR nuclear OR Kim OR Pyongyang OR satellite)'),
    homepage: "https://www.nknews.org/",
    blockHosts: ["nknews.org", "nkpro.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "license-required",
    commercialNote: "NK News/NK Pro — 무료 헤드라인·사이트 검색만. Pro 유료 본문 수집 금지.",
    tierNeedles: ["nk news", "nknews", "nk pro"],
  },
  {
    id: "unikorea-dprk",
    label: "통일부 북한정보포털·보도",
    labelKo: "통일부 북한정보포털",
    hub: "PRK",
    role: "primary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: "site:unikorea.go.kr (북한 OR 대북 OR 통일 OR 북한이탈주민)",
    feedUrl: G("site:unikorea.go.kr (북한 OR 대북 OR 통일 OR 북한이탈주민)"),
    homepage: "https://www.unikorea.go.kr/",
    blockHosts: ["unikorea.go.kr"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "통일부 북한정보포털·보도자료 — 제목·링크 인용만. 정부 공개자료 상업 이용 약관은 별도 확인.",
    tierNeedles: ["통일부", "통일부 북한정보포털", "unikorea"],
  },
  {
    id: "rok-jcs-mnd-dprk",
    label: "합참·국방부 대북 발표",
    labelKo: "합참·국방부 대북 발표",
    hub: "PRK",
    role: "secondary",
    stream: "theater-news",
    ingest: "google-site",
    googleQuery: "(합참 OR 국방부) (북한 OR 북한군) (미사일 OR 발사 OR 탐지 OR 훈련)",
    feedUrl: G("(합참 OR 국방부) (북한 OR 북한군) (미사일 OR 발사 OR 탐지 OR 훈련)"),
    homepage: "https://www.mnd.go.kr/",
    blockHosts: ["mnd.go.kr"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "대한민국 합참·국방부 대북 발표 보도 — 공개 보도 링크 인용.",
    tierNeedles: ["합참", "합동참모본부", "대한민국 국방부"],
  },
  {
    id: "japan-mod-jcg-dprk",
    label: "일본 방위성·해상보안청 대북 발표",
    labelKo: "일본 방위성·해상보안청",
    hub: "PRK",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: "(site:mod.go.jp OR site:kaiho.mlit.go.jp) 北朝鮮 (ミサイル OR 弾道 OR 衛星 OR 航行警報)",
    feedUrl: G("(site:mod.go.jp OR site:kaiho.mlit.go.jp) 北朝鮮 (ミサイル OR 弾道 OR 衛星 OR 航行警報)"),
    homepage: "https://www.mod.go.jp/",
    blockHosts: ["mod.go.jp", "kaiho.mlit.go.jp"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "일본 방위성·해상보안청 공개 발표 — 링크·제목 인용. NAVAREA XI는 일본 해상보안청 공식 항행경보로 별도 수집(공공저작물).",
    tierNeedles: ["방위성", "해상보안청", "일본 방위성"],
  },
  {
    id: "un-ofac-dprk-sanctions",
    label: "UN·OFAC 대북 제재 문서",
    labelKo: "UN·OFAC 대북 제재",
    hub: "PRK",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: '(UN OR OFAC OR "1718 Committee" OR "Panel of Experts") "North Korea" (sanctions OR designation OR report)',
    feedUrl: G('(UN OR OFAC OR "1718 Committee" OR "Panel of Experts") "North Korea" (sanctions OR designation OR report)'),
    homepage: "https://www.un.org/securitycouncil/sanctions/1718",
    blockHosts: ["un.org", "treasury.gov"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "UN 안보리 1718 제재위·미 재무부 OFAC 공개 문서 — 제목·링크 인용. 미 연방정부 저작물은 공공 도메인, UN 문서는 별도 약관 확인.",
    tierNeedles: ["1718", "ofac", "un panel of experts", "대북 제재"],
  },
  {
    id: "dailynk",
    label: "Daily NK (English)",
    labelKo: "데일리NK",
    hub: "PRK",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "rss",
    feedUrl: "https://www.dailynk.com/english/feed/",
    homepage: "https://www.dailynk.com/english/",
    blockHosts: ["dailynk.com"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "Daily NK — 공개 RSS 제목·요약·링크 인용만. 현지 소식통 기반 보도로 단독 확인 필요.",
    tierNeedles: ["daily nk", "dailynk"],
  },
  {
    id: "rfa-korean",
    label: "RFA 한국어 (자유아시아방송)",
    labelKo: "자유아시아방송(RFA)",
    hub: "PRK",
    role: "secondary",
    stream: "theater-news",
    ingest: "rss",
    feedUrl: "https://www.rfa.org/arc/outboundfeeds/korean/rss/",
    homepage: "https://www.rfa.org/korean/",
    blockHosts: ["rfa.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "미국 정부 지원 민영 방송(RFA) 한국어 RSS — 제목·링크 인용. 상업 이용 약관은 별도 확인.",
    tierNeedles: ["rfa", "자유아시아방송"],
  },
  {
    id: "dprk-cyber-advisories",
    label: "북한 사이버 위협 공개 권고 (CISA·FBI·KISA)",
    labelKo: "북한 사이버 권고(CISA·FBI·KISA)",
    hub: "PRK",
    role: "primary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery:
      '(site:cisa.gov OR site:fbi.gov OR site:ic3.gov OR site:kisa.or.kr OR site:boho.or.kr) (Lazarus OR Andariel OR Kimsuky OR "Hidden Cobra" OR "North Korea" OR DPRK) (cyber OR crypto OR ransomware OR advisory)',
    feedUrl: G('(site:cisa.gov OR site:fbi.gov OR site:ic3.gov OR site:kisa.or.kr OR site:boho.or.kr) (Lazarus OR Andariel OR Kimsuky OR "Hidden Cobra" OR "North Korea" OR DPRK) (cyber OR crypto OR ransomware OR advisory)'),
    homepage: "https://www.cisa.gov/cybersecurity-advisories/all.xml",
    blockHosts: ["cisa.gov", "fbi.gov", "ic3.gov", "kisa.or.kr", "boho.or.kr"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "미 CISA·FBI(IC3)·한국 KISA 공개 보안 권고 — 제목·링크 인용. 미 연방정부 저작물은 공공 도메인, KISA 자료는 이용조건 확인 필요.",
    tierNeedles: ["cisa", "fbi", "kisa", "보호나라", "lazarus", "andariel", "kimsuky"],
  },
  // ── CHN ──────────────────────────────────────────────
  {
    id: "amti",
    label: "AMTI (CSIS)",
    labelKo: "AMTI",
    hub: "CHN",
    role: "primary",
    stream: "hub-monitor",
    ingest: "rss",
    feedUrl: "https://amti.csis.org/feed/",
    homepage: "https://amti.csis.org/",
    blockHosts: ["amti.csis.org", "csis.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "CSIS AMTI — RSS 인용만. 섬 군사기지화 위성 원본 재전시 금지.",
    tierNeedles: ["amti", "asia maritime transparency"],
  },
  {
    id: "chinapower",
    label: "ChinaPower (CSIS)",
    labelKo: "차이나파워",
    hub: "CHN",
    role: "primary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: "site:chinapower.csis.org (PLA OR Taiwan OR military OR South China Sea)",
    feedUrl: G("site:chinapower.csis.org (PLA OR Taiwan OR military OR South China Sea)"),
    homepage: "https://chinapower.csis.org/",
    blockHosts: ["chinapower.csis.org", "csis.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "CSIS ChinaPower — 제목·링크 인용. 차트·그래픽 재호스팅 금지.",
    tierNeedles: ["chinapower", "china power"],
  },
  {
    id: "jamestown-china-brief",
    label: "Jamestown China Brief",
    labelKo: "제임스톤 차이나 브리프",
    hub: "CHN",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: 'site:jamestown.org "China Brief" (PLA OR Taiwan OR military)',
    feedUrl: G('site:jamestown.org "China Brief" (PLA OR Taiwan OR military)'),
    homepage: "https://jamestown.org/",
    blockHosts: ["jamestown.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "Jamestown — RSS/사이트 검색 인용만.",
    tierNeedles: ["jamestown", "china brief"],
  },
  {
    id: "aspi-pressure-points",
    label: "ASPI Pressure Points",
    labelKo: "ASPI 프레셔 포인트",
    hub: "CHN",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: 'site:aspi.org.au (PLA OR "South China Sea" OR coercion OR Taiwan)',
    feedUrl: G('site:aspi.org.au (PLA OR "South China Sea" OR coercion OR Taiwan)'),
    homepage: "https://www.aspi.org.au/",
    blockHosts: ["aspi.org.au"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "ASPI — 오픈소스 DB 링크 인용. 원본 데이터셋 무단 미러 금지.",
    tierNeedles: ["aspi", "pressure points"],
  },
  {
    id: "casi",
    label: "CASI (US Air Force)",
    labelKo: "CASI(미 공군 중국항공우주연구소)",
    hub: "CHN",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: 'site:airuniversity.af.edu/CASI (PLA OR China OR "Rocket Force" OR Taiwan)',
    feedUrl: G('site:airuniversity.af.edu/CASI (PLA OR China OR "Rocket Force" OR Taiwan)'),
    homepage: "https://www.airuniversity.af.edu/CASI/",
    blockHosts: ["airuniversity.af.edu"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "미 공군대학 CASI — 제목·링크 인용만. 보고서 PDF·이미지 재배포 금지.",
    tierNeedles: ["casi", "china aerospace studies institute"],
  },
  {
    id: "taiwan-mnd",
    label: "Taiwan MND",
    labelKo: "대만 국방부",
    hub: "CHN",
    role: "primary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: 'site:mnd.gov.tw (PLA OR incursion OR "Taiwan Strait" OR ADIZ OR exercise)',
    feedUrl: G('site:mnd.gov.tw (PLA OR incursion OR "Taiwan Strait" OR ADIZ OR exercise)'),
    homepage: "https://www.mnd.gov.tw/",
    blockHosts: ["mnd.gov.tw"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "대만 국방부 공식 발표 — 제목·원문 링크 인용만. 보도자료 이미지 재사용 금지.",
    tierNeedles: ["mnd", "taiwan ministry of national defense", "國防部"],
  },
  {
    id: "japan-mod-js",
    label: "Japan MoD / JS",
    labelKo: "일본 방위성·통합막료감부",
    hub: "CHN",
    role: "primary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: 'site:mod.go.jp (China OR Taiwan OR "Miyako" OR "Osumi" OR "PLA Navy" OR "joint exercise")',
    feedUrl: G('site:mod.go.jp (China OR Taiwan OR "Miyako" OR "Osumi" OR "PLA Navy" OR "joint exercise")'),
    homepage: "https://www.mod.go.jp/js/",
    blockHosts: ["mod.go.jp"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "일본 방위성·통합막료감부 공시(해협 통과·중국 함정 동향) — 제목·링크 인용만.",
    tierNeedles: ["mod", "joint staff", "統合幕僚監部", "japan ministry of defense"],
  },
  {
    id: "indopacom",
    label: "INDOPACOM",
    labelKo: "미 인도태평양사령부",
    hub: "CHN",
    role: "primary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: 'site:pacom.mil (China OR Taiwan OR "South China Sea" OR "Taiwan Strait")',
    feedUrl: G('site:pacom.mil (China OR Taiwan OR "South China Sea" OR "Taiwan Strait")'),
    homepage: "https://www.pacom.mil/",
    blockHosts: ["pacom.mil"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "미 국방부 공개 보도자료 — 제목·링크 인용만. 미 정부 저작물이지만 사진 재호스팅은 하지 않음.",
    tierNeedles: ["indopacom", "pacific command", "pacom"],
  },
  {
    id: "china-mod",
    label: "China MND",
    labelKo: "중국 국방부",
    hub: "CHN",
    role: "counterLens",
    stream: "hub-monitor",
    ingest: "outbound",
    homepage: "http://eng.mod.gov.cn/",
    blockHosts: ["eng.mod.gov.cn", "mod.gov.cn"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "중국 국방부 대변인 발표 — 1차 카드 제외, 반대편 렌즈 링크만.",
    tierNeedles: ["china military online", "中国国防部"],
    note: "counter-lens only",
  },
  {
    id: "china-mofcom",
    label: "China MOFCOM",
    labelKo: "중국 상무부",
    hub: "CHN",
    role: "counterLens",
    stream: "hub-monitor",
    ingest: "outbound",
    homepage: "https://english.mofcom.gov.cn/",
    blockHosts: ["mofcom.gov.cn"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "중국 상무부 수출통제·희토류 공시 — 1차 카드 제외, 원문 링크만.",
    tierNeedles: ["mofcom", "ministry of commerce", "商务部"],
    note: "counter-lens only",
  },
  {
    id: "china-msa",
    label: "China MSA",
    labelKo: "중국 해사국",
    hub: "CHN",
    role: "counterLens",
    stream: "hub-monitor",
    ingest: "outbound",
    homepage: "https://www.msa.gov.cn/",
    blockHosts: ["msa.gov.cn"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "중국 해사국 항행경보(실탄사격·항행금지) — 원문 링크만.",
    tierNeedles: ["msa", "china maritime safety administration", "海事局"],
    note: "counter-lens only",
  },
  {
    id: "scspi",
    label: "SCSPI (PKU)",
    labelKo: "SCSPI",
    hub: "CHN",
    role: "counterLens",
    stream: "hub-monitor",
    ingest: "outbound",
    homepage: "https://www.scspi.org/",
    blockHosts: ["scspi.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "북경대 관변 성격 — 1차 카드 제외, 반대편 렌즈 링크만.",
    tierNeedles: ["scspi"],
    note: "counter-lens only",
  },
  // ── RUS ──────────────────────────────────────────────
  {
    id: "isw-ukraine",
    label: "ISW",
    labelKo: "ISW",
    hub: "RUS",
    role: "primary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: "site:understandingwar.org Ukraine",
    feedUrl: G("site:understandingwar.org Ukraine"),
    homepage: "https://www.understandingwar.org/",
    blockHosts: ["understandingwar.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "ISW — 제목·링크 인용. 전선 맵·그래픽 재전시 금지.",
    tierNeedles: ["isw", "institute for the study of war", "understandingwar"],
  },
  {
    id: "oryx",
    label: "Oryx",
    labelKo: "오릭스",
    hub: "RUS",
    role: "secondary",
    stream: "theater-news",
    ingest: "rss",
    feedUrl: "https://www.oryxspioenkop.com/feeds/posts/default",
    homepage: "https://www.oryxspioenkop.com/",
    blockHosts: ["oryxspioenkop.com"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "Oryx — 장비 손실 트래킹 링크. 원본 사진 재호스팅 금지.",
    tierNeedles: ["oryx"],
  },
  {
    id: "mediazona",
    label: "Mediazona",
    labelKo: "메디아조나",
    hub: "RUS",
    role: "secondary",
    stream: "theater-news",
    ingest: "rss",
    feedUrl: "https://zona.media/rss",
    homepage: "https://zona.media/",
    blockHosts: ["zona.media"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "Mediazona — RSS 인용. 전사자 명단 원본 재배포 금지.",
    tierNeedles: ["mediazona", "zona.media"],
  },
  {
    id: "russia-matters",
    label: "Russia Matters",
    labelKo: "러시아 매터스",
    hub: "RUS",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: 'site:russiamatters.org (Ukraine OR ISW OR DeepState OR frontline)',
    feedUrl: G('site:russiamatters.org (Ukraine OR ISW OR DeepState OR frontline)'),
    homepage: "https://www.russiamatters.org/",
    blockHosts: ["russiamatters.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "Harvard Belfer Russia Matters — 주간 비교 리포트 링크.",
    tierNeedles: ["russia matters", "russiamatters"],
  },
  {
    id: "deepstate-map",
    label: "DeepState Map",
    labelKo: "딥스테이트 맵",
    hub: "RUS",
    role: "outboundOnly",
    stream: "hub-monitor",
    ingest: "outbound",
    homepage: "https://deepstatemap.live/",
    blockHosts: ["deepstatemap.live"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "전선 타일 미러 금지 — 아웃바운드 칩만.",
    tierNeedles: ["deepstate"],
    note: "outbound link chip only — no tile scrape",
  },
  // ── IRN ──────────────────────────────────────────────
  {
    id: "critical-threats",
    label: "Critical Threats",
    labelKo: "크리티컬 쓰레츠",
    hub: "IRN",
    role: "primary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: 'site:criticalthreats.org (Iran OR IRGC OR "Iran Update")',
    feedUrl: G('site:criticalthreats.org (Iran OR IRGC OR "Iran Update")'),
    homepage: "https://www.criticalthreats.org/",
    blockHosts: ["criticalthreats.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "AEI CTP — Iran Update 제목·링크. 지도·그래픽 재전시 금지.",
    tierNeedles: ["critical threats", "criticalthreats"],
  },
  {
    id: "isis-wisconsin",
    label: "ISIS (Wisconsin Project)",
    labelKo: "ISIS(위스콘신 프로젝트)",
    hub: "IRN",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: "site:isis-online.org (Iran OR Natanz OR Fordow OR enrichment OR centrifuge)",
    feedUrl: G("site:isis-online.org (Iran OR Natanz OR Fordow OR enrichment OR centrifuge)"),
    homepage: "https://isis-online.org/",
    blockHosts: ["isis-online.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "Institute for Science and International Security — 핵시설 분석 링크. IS(이슬람국가)와 별개.",
    tierNeedles: ["isis-online", "isis wisconsin", "wisconsin project"],
  },
  {
    id: "washington-institute",
    label: "Washington Institute",
    labelKo: "워싱턴 연구소",
    hub: "IRN",
    role: "secondary",
    stream: "hub-monitor",
    ingest: "google-site",
    googleQuery: "site:washingtoninstitute.org (Iran OR IRGC OR proxy OR Hezbollah)",
    feedUrl: G("site:washingtoninstitute.org (Iran OR IRGC OR proxy OR Hezbollah)"),
    homepage: "https://www.washingtoninstitute.org/",
    blockHosts: ["washingtoninstitute.org"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "TWI — 정책 분석 링크 인용.",
    tierNeedles: ["washington institute", "washingtoninstitute"],
  },
  {
    id: "iran-international",
    label: "Iran International",
    labelKo: "이란 인터내셔널",
    hub: "IRN",
    role: "secondary",
    stream: "theater-news",
    ingest: "rss",
    feedUrl: "https://www.iranintl.com/en/rss",
    homepage: "https://www.iranintl.com/",
    blockHosts: ["iranintl.com"],
    imagePolicy: "never-source-asset",
    commercialUse: "unknown",
    commercialNote: "반체제 성향 페르시아어권 뉴스 — Tier2·편향 라벨. RSS 헤드라인만.",
    tierNeedles: ["iran international", "iranintl"],
  },
];

export function crinkSourcesForHub(hub: AxisHubId): CrinkSourceDef[] {
  return CRINK_SOURCES.filter((s) => s.hub === hub);
}

export function crinkHubMonitorSources(): CrinkSourceDef[] {
  return CRINK_SOURCES.filter(
    (s) => s.stream === "hub-monitor" && s.ingest !== "outbound" && s.role !== "counterLens",
  );
}

export function crinkTheaterNewsSources(): CrinkSourceDef[] {
  return CRINK_SOURCES.filter((s) => s.stream === "theater-news" && s.ingest !== "outbound");
}

export function crinkOutboundChips(hub: AxisHubId): CrinkSourceDef[] {
  return CRINK_SOURCES.filter(
    (s) => s.hub === hub && (s.role === "outboundOnly" || s.role === "counterLens"),
  );
}

export function crinkSourceById(id: string): CrinkSourceDef | undefined {
  return CRINK_SOURCES.find((s) => s.id === id);
}

/** og/enclosure 차단 호스트 집합 (www 제거·소문자) */
export function crinkBlockedImageHosts(): Set<string> {
  const set = new Set<string>();
  for (const s of CRINK_SOURCES) {
    for (const h of s.blockHosts) {
      set.add(h.replace(/^www\./, "").toLowerCase());
    }
  }
  // 공통 CSIS / ISW
  set.add("csis.org");
  set.add("understandingwar.org");
  set.add("38north.org");
  return set;
}

export function isCrinkBlockedImageHost(hostname: string): boolean {
  const host = hostname.replace(/^www\./, "").toLowerCase();
  const blocked = crinkBlockedImageHosts();
  if (blocked.has(host)) return true;
  for (const b of blocked) {
    if (host === b || host.endsWith(`.${b}`)) return true;
  }
  return false;
}

export function isCrinkAnalysisUrl(url: string): boolean {
  try {
    return isCrinkBlockedImageHost(new URL(url).hostname);
  } catch {
    return false;
  }
}

export const HUB_TO_THEATER: Record<AxisHubId, NewsTheater> = {
  PRK: "korea",
  CHN: "china-taiwan",
  RUS: "russia-ukraine",
  IRN: "middle-east",
};

export const THEATER_TO_HUB: Partial<Record<NewsTheater, AxisHubId>> = {
  korea: "PRK",
  "china-taiwan": "CHN",
  "russia-ukraine": "RUS",
  "middle-east": "IRN",
};

export const HUB_TOPIC_FOR_API: Record<AxisHubId, string[]> = {
  PRK: ["dprk", "nuclear-facility", "missile-test", "hub:PRK"],
  CHN: ["china", "naval", "plarf", "hub:CHN"],
  RUS: ["russia", "hub:RUS"],
  IRN: ["iran", "nuclear-facility", "hub:IRN"],
};
