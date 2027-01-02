/**
 * 출처와 한계 — 화면에 쓰는 자료를 어디서 얼마 간격으로 받는지, 무엇이 비는지 적는다.
 * 페이지는 `/sources`(`src/app/sources/page.tsx`).
 *
 * 규칙
 *  - 코드와 운영 응답에서 확인한 것만 쓴다. 추측·전망은 쓰지 않는다.
 *  - 원천이나 주기를 바꾸는 PR은 이 파일도 같이 고친다. 확인한 날은 `SOURCE_LIMITS_CHECKED_ON`에 적는다.
 *  - 사과하는 말투가 아니라 방법을 밝히는 말투로 쓴다. 한국어는 ~습니다체.
 *  - 내부 PR 번호, 환경 변수, 파일 이름은 화면 문구에 쓰지 않는다.
 *
 * 근거(2026-12-23 확인)
 *  - 뉴스: `src/lib/news/feedCatalog.ts`, 크론 10분(`wrangler.ingest.toml`), `NEWS_D1_TTL_MS` 10분
 *  - 시세: `src/lib/stockTickersFetch.ts`(Yahoo·FRED), `STOCK_TICKERS_CACHE_TTL_MS` 12분, `src/lib/quoteFreshness.ts`
 *  - 선물 실시간: `src/lib/databento/env.ts` 기본 꺼짐. 운영 `/api/stock-tickers/futures-live`가 available:false·reason disabled
 *  - 선박: `workers/cron-ingest/src/ais.ts`·`openwatersAis.ts`(지상 AIS 스냅숏, 30분 넘은 보고 제외)
 *  - UKMTO: `workers/cron-ingest/src/ukmto.ts`(5분 크론, 공개 사이트 데이터 경로)
 *  - FIRMS: `wrangler.ingest.toml`의 `FIRMS_DAY_RANGE` 2일, VIIRS 3기
 *  - 항공: `workers/cron-ingest/src/adsb.ts`(adsb.lol 하루 호출 한도, OpenSky, 유료 ADS-B Exchange는 전 세계 군용기만)
 *  - 예측시장: `/api/polymarket`(엣지 600초), `/api/polymarket/book`(10초), `/api/kalshi`(엣지 120초)
 *  - 적중률: `src/lib/verdictAccuracy.ts`(6시간 뒤 채점, 5건 전에는 비율 없음, 규칙 v2)
 */

export type SourceLimitStatus = "live" | "partial" | "off";

export type Bilingual = { ko: string; en: string };

export type SourceLimitEntry = {
  /** 공유 주소(#id)에 쓴다. 바꾸지 않는다. */
  id: string;
  name: Bilingual;
  status: SourceLimitStatus;
  /** 어디서 받나 */
  origin: Bilingual;
  /** 얼마 간격으로 받나 */
  cadence: Bilingual;
  /** 무엇이 안 되나, 무엇이 늦나 */
  limits: readonly Bilingual[];
};

/** 이 페이지의 내용을 코드·운영에서 마지막으로 맞춰 본 날(한국 시간) */
export const SOURCE_LIMITS_CHECKED_ON = "2027-01-02";

export const SOURCE_LIMIT_STATUS_LABEL: Record<SourceLimitStatus, Bilingual> = {
  live: { ko: "수신 중", en: "Live" },
  partial: { ko: "일부만", en: "Partial" },
  off: { ko: "꺼짐", en: "Off" },
};

/** 유료 계약이 없어서 CrossCheckGlobe에 없는 것. 페이지 맨 위에 둔다. */
export const NOT_SUBSCRIBED: readonly Bilingual[] = [
  {
    ko: "통신사 직접 피드(로이터·AP·AFP·연합뉴스 계약)",
    en: "Direct wire feeds (Reuters, AP, AFP, Yonhap contracts)",
  },
  {
    ko: "거래소 실시간 선물 시세",
    en: "Real-time exchange futures quotes",
  },
  {
    ko: "위성 AIS(먼바다 선박 위치)",
    en: "Satellite AIS (ship positions far from shore)",
  },
];

export const SOURCE_LIMITS: readonly SourceLimitEntry[] = [
  {
    id: "news",
    name: { ko: "속보·기사", en: "Breaking news and articles" },
    status: "live",
    origin: {
      ko: "언론사·연구기관·정부 기관이 공개한 RSS와 구글 뉴스 검색 RSS에서 받습니다.",
      en: "Public RSS feeds from news outlets, research institutes and government bodies, plus Google News search RSS.",
    },
    cadence: {
      ko: "서버가 10분마다 목록을 다시 모읍니다.",
      en: "The server rebuilds the list every 10 minutes.",
    },
    limits: [
      {
        ko: "통신사와 직접 계약하지 않았습니다. 언론사가 RSS에 올린 뒤에야 받으므로 실제 보도보다 몇 분에서 몇십 분 늦을 수 있습니다.",
        en: "There is no wire contract. An article arrives only after the outlet posts it to RSS, so it can trail the original report by minutes to tens of minutes.",
      },
      {
        ko: "제목과 요약만 받고 본문은 싣지 않습니다. 원문은 링크로 엽니다.",
        en: "Only the headline and summary are received; article text is not carried. The original opens from the link.",
      },
      {
        ko: "구글 뉴스로 들어온 기사는 발행처를 제목 끝의 매체 이름으로 판별합니다.",
        en: "For articles that arrive through Google News, the publisher is read from the outlet name at the end of the headline.",
      },
    ],
  },
  {
    id: "translation",
    name: { ko: "번역", en: "Translation" },
    status: "live",
    origin: {
      ko: "외국어 제목과 요약은 AI 기계 번역(Anthropic API)으로 옮기고, 자주 틀리는 표현은 규칙으로 한 번 더 고칩니다.",
      en: "Foreign-language headlines and summaries are machine-translated with an AI model (Anthropic API), then common errors are corrected by rule.",
    },
    cadence: {
      ko: "목록을 화면 언어로 만들 때 번역합니다.",
      en: "Translated when the list is built in the screen language.",
    },
    limits: [
      {
        ko: "기계 번역이라 뜻이 어긋날 수 있습니다. 숫자·이름·인용은 원문 링크로 확인하십시오.",
        en: "Machine translation can shift meaning. Check numbers, names and quotes against the original link.",
      },
    ],
  },
  {
    id: "local-flash",
    name: { ko: "현지 속보", en: "Local flash reports" },
    status: "partial",
    origin: {
      ko: "Liveuamap 편집 속보를 받고, 호출 한도가 차면 텔레그램 현지 채널로 대신합니다.",
      en: "Liveuamap editor reports; when its call quota runs out, local Telegram channels are used instead.",
    },
    cadence: {
      ko: "화면이 Liveuamap은 15초, 텔레그램은 30초마다 새로 묻습니다.",
      en: "The screen polls Liveuamap every 15 seconds and Telegram every 30 seconds.",
    },
    limits: [
      {
        ko: "텔레그램으로 대신 받은 글은 좌표가 지명 사전의 도시 중심점입니다. 정확한 타격 지점이 아닙니다.",
        en: "Posts taken from Telegram are placed at the city centre from a place-name dictionary, not at the exact strike point.",
      },
      {
        ko: "국영 매체와 정부·군 채널은 출처 옆에 표시하고 독립 보도로 세지 않습니다.",
        en: "State media and government or military channels are labelled next to the source and are not counted as independent reporting.",
      },
    ],
  },
  {
    id: "quotes",
    name: { ko: "주가·지수·원자재 시세", en: "Equity, index and commodity quotes" },
    status: "partial",
    origin: {
      ko: "Yahoo Finance 공개 시세와 미국 세인트루이스 연준 FRED의 일간 계열에서 받습니다.",
      en: "Yahoo Finance public quotes and daily series from the St. Louis Fed's FRED.",
    },
    cadence: {
      ko: "받은 지 12분이 지나면 새로 받습니다. 등락률은 전일 종가 대비입니다.",
      en: "Refetched once the copy is 12 minutes old. Changes are against the previous close.",
    },
    limits: [
      {
        ko: "거래소 실시간 시세가 아닙니다. 체결 시각과 화면 값 사이에 시차가 있습니다.",
        en: "These are not real-time exchange quotes. There is a gap between the trade time and the value on screen.",
      },
      {
        ko: "FRED 일간 계열은 며칠 늦게 올라오기도 합니다. 평일 이틀을 넘긴 값은 등락률을 비워 둡니다.",
        en: "FRED daily series can post days late. When a value is more than two weekdays old, its change is left blank.",
      },
    ],
  },
  {
    id: "futures-live",
    name: { ko: "선물 실시간 시세(1분 등락)", en: "Live futures (1-minute change)" },
    status: "off",
    origin: {
      ko: "WTI·브렌트·천연가스·금·은·구리·밀·옥수수 8종을 유료 원천 Databento에서 받도록 만들어 두었습니다.",
      en: "Built to take eight contracts (WTI, Brent, natural gas, gold, silver, copper, wheat, corn) from the paid source Databento.",
    },
    cadence: {
      ko: "지금은 받지 않습니다.",
      en: "Not being received now.",
    },
    limits: [
      {
        ko: "유료 구독을 켜지 않아 이 칸은 비어 있습니다. 선물 값은 위 시세 칸의 지연 시세로만 보입니다.",
        en: "The paid subscription is off, so this panel is empty. Futures appear only as delayed quotes in the quote panel above.",
      },
    ],
  },
  {
    id: "prediction-markets",
    name: { ko: "예측시장", en: "Prediction markets" },
    status: "live",
    origin: {
      ko: "Polymarket과 Kalshi의 공개 API에서 받습니다.",
      en: "Public APIs from Polymarket and Kalshi.",
    },
    cadence: {
      ko: "Polymarket 시장 목록은 약 10분, 호가창은 약 10초, Kalshi 목록은 약 2분 간격으로 새로 받습니다.",
      en: "Polymarket market lists refresh about every 10 minutes and its order book about every 10 seconds. Kalshi lists refresh about every 2 minutes.",
    },
    limits: [
      {
        ko: "거래소에서 체결을 직접 받는 것이 아니라 공개 API의 사본입니다. 주문은 각 거래소에서 확인하십시오.",
        en: "These are copies from public APIs, not a direct trade feed. Confirm prices on the exchange before trading.",
      },
    ],
  },
  {
    id: "ais",
    name: { ko: "선박 위치(AIS)", en: "Ship positions (AIS)" },
    status: "partial",
    origin: {
      ko: "Open Waters의 지상 수신 AIS를 받습니다. 지상 수신이 없는 일부 해역은 유료 원천 예산이 남을 때만 보강합니다.",
      en: "Shore-based AIS from Open Waters. Some areas without shore reception are filled from a paid source only while its budget lasts.",
    },
    cadence: {
      ko: "10분마다 해역 묶음을 돌아가며 받습니다. 마지막 보고가 30분을 넘긴 배는 뺍니다.",
      en: "Area batches are fetched in rotation every 10 minutes. Ships whose last report is older than 30 minutes are dropped.",
    },
    limits: [
      {
        ko: "위성 AIS 계약이 없습니다. 홍해처럼 지상 수신소가 닿지 않는 해역은 배가 비거나 성기게 보입니다.",
        en: "There is no satellite AIS contract. Where no shore station reaches, as in the Red Sea, ships appear sparse or missing.",
      },
      {
        ko: "배가 보이지 않으면 「배가 없다」가 아니라 「자료 없음」입니다. AIS를 끈 배는 잡히지 않습니다.",
        en: "No ship on the map means no data, not no ships. Vessels with AIS switched off are not captured.",
      },
    ],
  },
  {
    id: "ukmto",
    name: { ko: "선박 피습·나포 경보(UKMTO)", en: "Ship attack and seizure alerts (UKMTO)" },
    status: "live",
    origin: {
      ko: "영국 해군 해상무역작전본부(UKMTO)가 공개 사이트에 올리는 경보를 받습니다. 공식 데이터 피드 계약은 아닙니다.",
      en: "Alerts that the UK Maritime Trade Operations centre (UKMTO) posts on its public site. This is not a formal data-feed agreement.",
    },
    cadence: {
      ko: "5분마다 새 경보를 확인합니다.",
      en: "Checked for new alerts every 5 minutes.",
    },
    limits: [
      {
        ko: "UKMTO가 공지를 올린 뒤에야 받습니다. 좌표는 공지에 적힌 대략 위치입니다.",
        en: "An alert arrives only after UKMTO posts it. Coordinates are the approximate position given in the notice.",
      },
    ],
  },
  {
    id: "firms",
    name: { ko: "위성 열원(NASA FIRMS)", en: "Satellite heat detections (NASA FIRMS)" },
    status: "live",
    origin: {
      ko: "NASA FIRMS의 VIIRS 위성 3기(SNPP·NOAA-20·NOAA-21) 열점 자료를 받습니다.",
      en: "Hot-spot data from three VIIRS satellites (SNPP, NOAA-20, NOAA-21) via NASA FIRMS.",
    },
    cadence: {
      ko: "10분마다 수집하고 최근 2일 치를 보여 줍니다.",
      en: "Collected every 10 minutes; the last two days are shown.",
    },
    limits: [
      {
        ko: "위성이 그 지역 위를 지날 때만 잡힙니다.",
        en: "A detection exists only when a satellite passes over the area.",
      },
      {
        ko: "산불·가스 플레어 같은 열원도 같이 잡힙니다. 열점 하나가 공격을 뜻하지는 않습니다.",
        en: "Wildfires and gas flares are detected too. A single hot spot does not mean an attack.",
      },
    ],
  },
  {
    id: "aviation",
    name: { ko: "항공기 위치(ADS-B)", en: "Aircraft positions (ADS-B)" },
    status: "partial",
    origin: {
      ko: "adsb.lol과 OpenSky 공개 자료를 받고, 유료 ADS-B Exchange는 전 세계 군용기 조회에만 씁니다.",
      en: "Public data from adsb.lol and OpenSky; the paid ADS-B Exchange feed is used only for worldwide military aircraft.",
    },
    cadence: {
      ko: "군용기는 5분, 그 밖은 10분마다 수집합니다. adsb.lol은 하루 호출 한도 때문에 지역을 돌아가며 부릅니다.",
      en: "Military aircraft are collected every 5 minutes, the rest every 10. adsb.lol is called region by region because of its daily call limit.",
    },
    limits: [
      {
        ko: "무료 원천은 하루 한도가 있어, 한도를 다 쓰면 일부 지역이 다음 갱신까지 빕니다.",
        en: "Free sources have daily limits; once a limit is used up, some regions stay empty until it resets.",
      },
      {
        ko: "트랜스폰더(위치 송신기)를 끈 군용기는 보이지 않습니다.",
        en: "Military aircraft with transponders off do not appear.",
      },
    ],
  },
  {
    id: "verdict-accuracy",
    name: { ko: "판정 적중률", en: "Verdict hit rate" },
    status: "partial",
    origin: {
      ko: "속보에 처음 붙은 확인 배지를 그대로 저장해 두고, 같은 사건의 배지가 나중에 어떻게 됐는지로 채점합니다.",
      en: "The first confirmation badge on each breaking story is stored as it was, then scored by what later happened to the same event's badge.",
    },
    cadence: {
      ko: "배지가 붙고 6시간이 지나면 한 번 채점합니다.",
      en: "Each record is scored once, six hours after the badge was set.",
    },
    limits: [
      {
        ko: "채점 규칙을 고쳐 2026년 12월 23일부터 기록을 새로 쌓고 있습니다. 채점이 5건 쌓이기 전에는 비율을 내지 않습니다.",
        en: "The scoring rule was revised and records restarted on 23 December 2026. No rate is shown until five records have been scored.",
      },
    ],
  },
];
