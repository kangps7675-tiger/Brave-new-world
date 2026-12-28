import type { LabelLanguage } from "@/lib/layerPrefs";
import { BRAND_MOTIF, BRAND_NAME } from "@/lib/brand";
import {
  FLASH_VERDICTS,
  FLASH_VERDICT_TONE,
  flashVerdictHint,
  flashVerdictLabel,
  type FlashVerdict,
  type FlashVerdictTone,
} from "@/lib/news/flashVerdict";
import { DEEP_REPORT_CATEGORIES, weekdayLabel } from "@/lib/deepReportCategories";
import { chokepointSceneHref, getChokepoint } from "@/data/chokepoints";
import { josa } from "@/lib/koreanJosa";

/**
 * 랜딩 문구 — 2026-12-28 A안(`인프라, 분쟁, 시장. 한 화면에.`)으로 히어로를 갈아엎었다.
 *
 * 2026-12-15 Base44 시안의 관제판 짜임은 그대로 두고, 첫 화면 문구만 3모드
 * (`1 인프라` · `2 분쟁` · `3 시장`) 중심으로 바꿨다. 예전 히어로는 팩트체크 뉴스레터
 * (`먼저 온 속보는 자주 틀립니다`, `07:00 브리핑 받기`)라 제품의 핵심이 화면에 없었다.
 *
 * 숫자는 코드에서 확인한 값만 쓴다: 공식 LIVE 21곳(`OFFICIAL_LIVE_AUTO_CHANNELS` =
 * 중앙은행 5 + 정부기관 16), S&P 500 503종목(`SP500_CONSTITUENTS`), 선물 19·옵션·변동성 6·
 * 중국주식 9타일(`TRADER_WALL_MARKET_PANELS`), 길목 8곳(`CHOKEPOINTS`), 축 5, 분야 7, 제공 범위 27.
 * 없는 수치·없는 기능은 후킹을 위해 넣지 않는다.
 *
 * 확인 상태 네 칸의 이름과 뜻은 여기서 새로 쓰지 않고 `@/lib/news/flashVerdict`에서 가져온다.
 */

/** 확인 상태 칩의 테두리·글자색 — 어두운 바탕에서 네 칸이 서로 구분되게 */
export const VERDICT_CHIP: Record<FlashVerdictTone, string> = {
  ok: "border-cv-ok/45 text-cv-ok",
  warn: "border-cv-warn/45 text-cv-warn",
  solo: "border-[#8c7556]/70 text-[#cbb48f]",
  muted: "border-cv-hairline text-cv-text/40",
};

/** 사건 파일 안 주장 판정 칩 — `@/lib/caseFile/verdict`의 네 값을 그대로 쓴다 */
export const CLAIM_CHIP = {
  confirmed: "text-cv-ok",
  partial: "text-cv-warn",
  unconfirmed: "text-cv-text/35",
  refuted: "text-[#ff6b6f]",
} as const;

/**
 * 「길목」 절의 차례와 짧은 이름.
 * 좌표·고도·장면 링크는 여기서 만들지 않고 `@/data/chokepoints`에서 그대로 가져온다 —
 * 랜딩이 따로 숫자를 들고 있으면 지구본과 다른 자리로 날아가게 된다.
 */
const LANDING_CHOKEPOINT_ORDER: ReadonlyArray<{ slug: string; ko: string; en: string }> = [
  { slug: "strait-of-hormuz", ko: "호르무즈", en: "Hormuz" },
  { slug: "bab-el-mandeb", ko: "바브엘만데브", en: "Bab el-Mandeb" },
  { slug: "suez-canal", ko: "수에즈", en: "Suez" },
  { slug: "strait-of-malacca", ko: "믈라카", en: "Malacca" },
  { slug: "taiwan-strait", ko: "대만 해협", en: "Taiwan Strait" },
  { slug: "turkish-straits", ko: "터키 해협", en: "Turkish Straits" },
  { slug: "panama-canal", ko: "파나마", en: "Panama" },
  { slug: "danish-straits", ko: "덴마크 해협", en: "Danish Straits" },
];

/** 랜딩의 길목 한 곳 — 누르면 이 좌표로 지구본이 간다 */
export type LandingChokepoint = {
  slug: string;
  /** 칩·점 이름표 (짧은 이름) */
  label: string;
  /** 버튼 이름·읽어 주기용 온전한 지명 */
  name: string;
  lat: number;
  lng: number;
  /** 그 길목의 장면 고도(0.05~4) */
  altitude: number;
  /** `/landing`에서 눌렀을 때 갈 지구본 장면 주소 */
  href: string;
};

function landingChokepoints(lang: LabelLanguage): LandingChokepoint[] {
  const out: LandingChokepoint[] = [];
  for (const entry of LANDING_CHOKEPOINT_ORDER) {
    const cp = getChokepoint(entry.slug);
    // 좌표를 모르는 길목은 목록에 세우지 않는다 — 누르면 엉뚱한 자리로 가는 칩보다 낫다
    if (!cp) continue;
    out.push({
      slug: cp.slug,
      label: lang === "en" ? entry.en : entry.ko,
      name: lang === "en" ? cp.name.en : cp.name.ko,
      lat: cp.lat,
      lng: cp.lng,
      altitude: cp.scene.altitude,
      href: chokepointSceneHref(cp),
    });
  }
  return out;
}

export function pick(lang: LabelLanguage, ko: string, en: string): string {
  return lang === "en" ? en : ko;
}

export function landingCopy(lang: LabelLanguage) {
  const en = lang === "en";
  const t = (ko: string, english: string) => (en ? english : ko);

  return {
    pageTitle: t(
      `${BRAND_NAME.ko} — ${BRAND_MOTIF.ko}`,
      `${BRAND_NAME.en} — ${BRAND_MOTIF.en}`,
    ),
    navAria: t("주 메뉴", "Main"),
    /** 상단 메뉴 다섯 — 1·2·3 세 화면이 먼저 서고, 판정 기준과 브리핑으로 닫는다 */
    nav: [
      { id: "mode-infra", label: t("1 인프라", "1 Infra") },
      { id: "mode-conflict", label: t("2 분쟁", "2 Conflict") },
      { id: "mode-markets", label: t("3 시장", "3 Markets") },
      { id: "verification", label: t("판정 기준", "Grading") },
      { id: "briefing", label: t("브리핑", "Briefings") },
    ],
    navSurvey: t("설문조사", "Survey"),
    navSurveyHint: t("새 탭에서 열림", "Opens in a new tab"),
    navPublicBeta: t("공개 베타", "Public beta"),
    openBeta: t("지구본 열기", "Open the globe"),
    openGlobe: t("지구본 열기", "Open the globe"),

    hero: {
      badgeBeta: t("공개 베타 · 가입 없음", "Public beta · no signup"),
      badgeLang: t("한국어 · ENGLISH", "Korean · English"),
      titleLead: t("인프라, 분쟁, 시장.", "Infra. Conflict. Markets."),
      titleAccent: t("한 화면에", "One screen"),
      titleTrail: t(".", "."),
      body: t(
        "키 하나로 1 인프라, 2 분쟁, 3 시장을 오갑니다. 해저케이블·항로·에너지 인프라, 전선·드론·함정·교차검증, 15분 봉 차트 월·S&P 500 503종목 히트맵·공식 LIVE 21곳·폴리마켓·칼시 예측시장이 한 터미널에 다 있습니다.",
        "One key moves between 1 Infra, 2 Conflict and 3 Markets. Undersea cables and sea lanes, energy infrastructure, front lines, drones, ships and cross-checks, a 15-minute candle chart wall, a 503-stock S&P 500 heatmap, 21 official live channels and Polymarket · Kalshi prediction markets all sit in one terminal.",
      ),
      ctaOpen: t("지금 터미널 열기 (무료)", "Open the terminal (free)"),
      ctaModes: t("3모드 둘러보기", "See the 3 views"),
      meta: [
        t("가입 없이 무료", "Free, no signup"),
        t("3모드 · 키 하나로 전환", "3 views · one key"),
        t("공식 LIVE 21곳", "21 official live channels"),
        t("S&P 500 503종목", "503 S&P 500 stocks"),
      ],
    },

    /** 3모드 — 히어로 아래 절과 히어로 오른쪽 카드, `/` 360° 히어로가 같이 쓴다 */
    modes: {
      eyebrow: t("3모드", "3 views"),
      title: t("키 하나로 오가는 세 화면.", "Three views, one key."),
      body: t(
        "1 인프라, 2 분쟁, 3 시장. 같은 지구본 위에서 숫자 키 하나로 오갑니다. 시장 화면은 읽기 전용이고 매매를 권하지 않습니다.",
        "1 Infra, 2 Conflict, 3 Markets. One number key moves between them on the same globe. The markets view is read-only and recommends no trades.",
      ),
      previewAria: t("터미널 3모드", "Terminal · 3 views"),
      previewTitle: t("터미널 · 3모드", "Terminal · 3 views"),
      previewFoot: t("키 하나로 전환 · 가입 없이 무료", "One key to switch · free, no signup"),
      items: [
        {
          key: "1",
          id: "mode-infra",
          label: t("인프라", "Infra"),
          tag: t("OSINT 지도", "OSINT map"),
          line: t("해저케이블 · 항로 · 에너지 인프라", "Undersea cables · sea lanes · energy"),
          body: t(
            "인텔 다크 지도에 해저케이블·해상 항로·AI 데이터센터·IXP·파이프라인·LNG 터미널·정유시설·발전소·대형 댐이 깔립니다. 위성 열점(FIRMS), 군용기 ADS-B, GPS 교란, 항모·핵잠·전군 편제가 같이 켜집니다.",
            "A dark intel map with undersea cables, sea lanes, AI data centers, IXPs, pipelines, LNG terminals, refineries, power plants and large dams. Satellite heat (FIRMS), military ADS-B, GPS jamming, carriers, nuclear subs and order of battle come on with it.",
          ),
          chips: [
            t("해저케이블", "Undersea cables"),
            t("해상 항로", "Sea lanes"),
            t("데이터센터·IXP", "Data centers · IXP"),
            t("파이프라인·전력망", "Pipelines · grid"),
            t("LNG·정유", "LNG · refineries"),
            t("위성 열점·GPS", "FIRMS · GPS"),
          ],
        },
        {
          key: "2",
          id: "mode-conflict",
          label: t("분쟁", "Conflict"),
          tag: t("실시간", "Live"),
          line: t("전선 · 드론 · 함정 · 교차검증", "Front lines · drones · ships · cross-checks"),
          body: t(
            "우크라이나 전선과 본토 타격, 예멘–사우디·홍해 전장, 유럽 드론 피격, 공습·미사일 낙하, UKMTO 해상 경보, 위성 열감지를 진영색 위에 겹칩니다. 오른쪽 속보창에서 확인 상태를 붙여 교차검증합니다.",
            "Ukraine's front line and strikes inside Russia, Yemen–Saudi and the Red Sea, European drone incidents, airstrikes and missile tracks, UKMTO warnings and satellite heat over faction colors. The right-hand news panel keeps each item's verification status.",
          ),
          chips: [
            t("우크라 전선·본토 타격", "Ukraine front · strikes"),
            t("예멘–사우디·홍해", "Yemen–Saudi · Red Sea"),
            t("드론·공습·미사일", "Drones · strikes · missiles"),
            t("UKMTO 해상 경보", "UKMTO warnings"),
            t("진영색", "Faction colors"),
            t("교차검증 속보", "Verified news"),
          ],
        },
        {
          key: "3",
          id: "mode-markets",
          label: t("시장", "Markets"),
          tag: t("상황판", "Situation board"),
          line: t("15분 봉 · S&P 500 503종목 · 공식 LIVE 21곳", "15m candles · 503 S&P 500 stocks · 21 official live"),
          body: t(
            "15분 봉 차트 월과 글로벌 지수, S&P 500 503종목 히트맵, 선물 19·옵션·변동성 6·중국주식 9타일, 공식 LIVE 방송 21곳, 폴리마켓·칼시 예측시장을 한 화면에 놓습니다. 방송은 켤 때만 나오고, 매매를 권하지 않습니다.",
            "A 15-minute candlestick chart wall and global indices, a 503-stock S&P 500 heatmap, 19 futures, 6 options and volatility and 9 China stock tiles, 21 official live channels and Polymarket · Kalshi prediction markets on one screen. Broadcast stays off until you turn it on, and nothing here recommends a trade.",
          ),
          chips: [
            t("15분 봉 차트 월", "15m candle chart wall"),
            t("S&P 500 503종목", "503 S&P 500 stocks"),
            t("선물 19 · 옵션 6 · 중국 9", "19 futures · 6 options · 9 China"),
            t("공식 LIVE 21곳", "21 official live channels"),
            t("폴리마켓·칼시", "Polymarket · Kalshi"),
          ],
        },
      ],
    },

    /** 히어로 오른쪽 사건 파일 카드 — 짜임을 보여 주는 예시다 */
    caseCard: {
      aria: t("사건 파일 예시", "Example case file"),
      file: t("사건 파일 · 예시", "Case file · example"),
      verdict: flashVerdictLabel("likely", lang),
      kind: t("해상 · 12월 14일 03:40 UTC", "Maritime · 14 Dec 03:40 UTC"),
      headline: t(
        "반다르아바스 북동쪽에서 유조선 승선 보고",
        "Tanker boarding reported north-east of Bandar Abbas",
      ),
      step: t("확전 3단계 · 인프라·항로", "Escalation 3 · infrastructure & shipping"),
      axesCount: t("3 / 5 축", "3 / 5 axes"),
      evidence: [
        { state: "hit", label: t("보도·통신", "Press & wires"), value: t("3곳", "3 sources") },
        { state: "hit", label: t("위성 열점", "Satellite heat"), value: t("1건", "1 detection") },
        { state: "hit", label: t("해운 (UKMTO·AIS)", "Maritime (UKMTO, AIS)"), value: t("2건", "2 records") },
        { state: "none", label: t("통신 (조지아텍 IODA)", "Connectivity (Georgia Tech IODA)"), value: t("자료 없음", "No data") },
        { state: "none", label: t("지진 (미 지질조사국)", "Seismic (US Geological Survey)"), value: t("자료 없음", "No data") },
      ],
      tableTitle: t("주장 대조", "Claim comparison"),
      rows: [
        { claim: t("배에 누군가 올랐다", "Vessel boarded"), source: t("보도 2곳", "2 sources"), grade: t("확인", "Confirmed"), tone: "confirmed" as const },
        { claim: t("AIS 03:10–04:25 끊김", "AIS gap 03:10–04:25"), source: t("해운", "Maritime"), grade: t("확인", "Confirmed"), tone: "confirmed" as const },
        { claim: t("승선 시도 단계", "Boarding attempt"), source: t("보도 1곳", "1 source"), grade: t("일부 확인", "Partly confirmed"), tone: "partial" as const },
        { claim: t("선원 상태", "Crew status"), source: "—", grade: t("확인 못함", "Unconfirmed"), tone: "unconfirmed" as const },
      ],
      foot: t(
        "예시입니다. 오늘 실제 사건은 지구본에서 엽니다.",
        "An example. Real cases open from the globe.",
      ),
    },

    /** 오늘 실제로 판정이 끝난 사건 한 줄 — 못 받으면 예시라고 적고 선다 */
    liveCase: {
      aria: t("오늘의 대표 사건", "Today’s lead case"),
      label: t("오늘 확인된 사건", "Checked today"),
      recent: t("최근 확인된 사건", "Recently checked"),
      example: t("예시", "Example"),
      exampleTitle: t("오늘 사건을 받아 오는 중입니다", "Fetching today’s case"),
      exampleBody: t(
        "실제 사건이 들어오면 제목과 확인 상태가 이 자리에 걸립니다.",
        "A real headline and its status land here once the feed answers.",
      ),
      open: t("지구본에서 열기", "Open on the globe"),
      openPointHint: t("이 사건 자리로 지구본 열기", "Open the globe at this case"),
      sources: (n: number) => t(`독립 매체 ${n}곳`, `${n} independent outlet${n === 1 ? "" : "s"}`),
      noIndependent: t("독립 보도 없음", "No independent report"),
      untranslated: t("영문 원문 제목 · 번역 전", "Original title · not translated"),
    },

    gap: {
      eyebrow: t("빈틈", "The gap"),
      title: t(
        "같은 유조선, 세 개의 다른 이야기.",
        "One tanker, three different stories.",
      ),
      body: t(
        "한 채널은 유조선에 누군가 올랐다고 하고, 다른 채널은 훈련이었다고 합니다. 세 번째 글에는 위치가 없습니다. 어느 판에 두 번째 출처가 붙었는지 알려 주는 곳이 없어서, 사람은 소문을 그대로 옮기거나 식은 뒤에 읽습니다.",
        "One channel says a tanker was boarded. Another calls it a drill. A third carries no location at all. Nothing shows which version has a second source behind it, so you either repeat the rumour or read it a day late.",
      ),
      cards: [
        {
          tag: t("빠름", "Fast"),
          body: t(
            "속보는 몇 분이면 도착하고, 두 번째 출처를 찾는 데는 몇 시간이 걸립니다.",
            "A report reaches you in minutes. A second source takes hours to find.",
          ),
        },
        {
          tag: t("시끄러움", "Loud"),
          body: t(
            "나중에 나온 반박 기사가 처음 속보 옆에 같이 붙지는 않습니다.",
            "The report that contradicts a claim almost never sits next to it.",
          ),
        },
        {
          tag: t("빈칸", "Empty"),
          body: t(
            "AIS가 잠잠하면 아무 일도 없었다고 넘어갑니다. 그런데 그건 자료가 없다는 뜻입니다.",
            "A silent AIS feed reads as nothing happened. It only means there is no data.",
          ),
        },
      ],
    },

    grading: {
      eyebrow: t("판정 기준", "How grading works"),
      title: t("모르면 모른다고 남깁니다.", "When we don’t know, we say so."),
      body: t(
        "속보마다 두 가지를 따로 매깁니다. 사건이 어디까지 갔는지(확전 계단), 서로 다른 근거가 몇 축에서 켜졌는지. 받지 못한 자료는 ‘자료 없음’으로 남깁니다. 0으로 메우지도, 확인으로 올리지도 않습니다.",
        "Each flashpoint gets two separate grades: how far up the escalation ladder it sits, and how many independent evidence axes lit up. A source we could not reach stays no data. It never becomes a zero, and never becomes confirmed.",
      ),
      axis1: {
        kicker: t("축 01 · 확전 계단", "Axis 01 · escalation"),
        title: t("사건이 어디까지 갔는가", "How far the event went"),
        steps: [
          { n: "1", label: t("외교·수사", "Diplomatic & investigative"), width: "w-1/3" },
          { n: "2", label: t("국지 교전", "Local engagement"), width: "w-2/3" },
          { n: "3", label: t("인프라·항로", "Infrastructure & shipping"), width: "w-full" },
        ],
        foot: t("핵·전략은 위 세 계단과 섞지 않고 따로 셉니다", "Nuclear & strategic counted on their own"),
      },
      axis2: {
        kicker: t("축 02 · 근거", "Axis 02 · evidence"),
        title: t("서로 다른 다섯 축", "Five independent axes"),
        rows: [
          { id: "report", label: t("보도·통신", "Press & wires"), note: t("통신사·주요 언론 보도, 현지 텔레그램", "Wires, major outlets, local Telegram channels") },
          { id: "heat", label: t("위성 열점", "Satellite heat"), note: t("미 항공우주국(NASA) 위성 열점", "NASA Satellite Thermal heat detections") },
          { id: "sea", label: t("해운", "Maritime"), note: t("UKMTO 경보, AIS 위치·단절, NAVAREA 항행경보", "UKMTO advisories, AIS tracks and gaps, NAVAREA warnings") },
          { id: "network", label: t("통신", "Connectivity"), note: t("조지아텍 인터넷 차단 감시(IODA) 장애 신호", "Georgia Tech IODA internet outage signals") },
          { id: "quake", label: t("지진", "Seismic"), note: t("미 지질조사국(USGS) 지진 기록", "US Geological Survey (USGS) earthquake records") },
        ],
      },
      labels: {
        kicker: t("판정", "The labels"),
        title: t("네 칸의 뜻", "What each label means"),
        badges: FLASH_VERDICTS.map((verdict: FlashVerdict) => ({
          verdict,
          tag: flashVerdictLabel(verdict, lang),
          body: flashVerdictHint(verdict, lang),
          tone: FLASH_VERDICT_TONE[verdict],
        })),
      },
      refuse: {
        kicker: t("하지 않는 것", "What it will not do"),
        items: [
          t(
            "반대 보도가 나오면 속보로 띄우지 않습니다. 최근 72시간 보도를 먼저 맞춰 봅니다.",
            "When a strong opposing report exists, the flashpoint stays down. The last 72 hours are checked first.",
          ),
          t(
            "AIS가 잠잠하면 ‘자료 없음’으로 적습니다. ‘배가 없다’고 적지는 않습니다.",
            "A silent AIS feed is written as no data, never as no vessel.",
          ),
          t(
            "공식 문서는 핵심어가 실제로 겹칠 때만 붙입니다. 제목·날짜·링크만 두고 본문을 복사하지 않습니다.",
            "Official documents attach only when the keywords actually overlap. Title, date and link only, never copied body text.",
          ),
          t(
            "아직 없는 기능은 ‘준비 중’이라고 적습니다. 있는 것처럼 쓰지 않습니다.",
            "Features that do not exist yet are labelled as in preparation, not implied.",
          ),
        ],
      },
    },

    /**
     * 「제공 범위」 — 이 사이트가 지금 실제로 하는 일을 네 묶음으로 전부 적는다.
     * 화면에 없는 것은 적지 않는다. 숫자는 코드에서 확인한 값만 쓴다
     * (길목 8곳, 근거 축 다섯, 센서 일곱, 심층 7분야, 22개 언어).
     */
    delivers: {
      eyebrow: t("제공 범위", "What you get"),
      title: t("스물일곱 가지, 전부 지금 돌아갑니다.", "Twenty-seven things, all running today."),
      body: t(
        "네 묶음으로 나눴습니다. 지도에 얹는 층은 사건 파일의 주장과 이어질 때만 켜 두고, 근거로 확인할 수 없는 층은 기본으로 꺼 둡니다.",
        "Four groups. A map layer switches on only while it connects to a claim in a case file; a layer that cannot be checked against evidence stays off by default.",
      ),
      modules: [
        {
          no: "01",
          tag: t("지정학", "Geopolitics"),
          title: t("교차검증", "Cross-verification"),
          items: [
            {
              name: t("지구본 위 속보", "Alerts on the globe"),
              note: t(
                "중동, 러시아·우크라이나, 중국·대만, 한반도, 남아시아·동남아의 군사·외교 소식을 전선별로 찍습니다. 최근 72시간 보도와 맞춰 본 뒤에 띄웁니다.",
                "Military and diplomatic items pinned by front: the Middle East, Russia-Ukraine, China-Taiwan, the Korean peninsula, South and South-east Asia. Each is checked against the last 72 hours of reporting before it goes up.",
              ),
            },
            {
              name: t("판정 두 벌", "Two sets of labels"),
              note: t(
                "사건 파일은 확인·일부 확인·확인 못함·반박됨, 속보는 확인·유력·단독 보도·자료 없음으로 나뉩니다.",
                "Case files use confirmed, partly confirmed, unconfirmed and refuted. Alerts use confirmed, likely, single report and no data.",
              ),
            },
            {
              name: t("확전 계단", "Escalation ladder"),
              note: t(
                "외교·수사 → 국지 교전 → 인프라·항로. 핵·전략은 이 세 계단과 섞지 않고 따로 셉니다.",
                "Diplomatic and investigative, then local engagement, then infrastructure and shipping. Nuclear and strategic cases are counted apart.",
              ),
            },
            {
              name: t("물리 근거 일곱", "Seven physical sources"),
              note: t(
                "미 항공우주국(NASA) 위성 열점, 미 지질조사국(USGS) 지진, 조지아텍 인터넷 차단 감시(IODA) 통신 장애, GPS 재밍 추정, NAVAREA 항행경보, UKMTO 해상 경보, 군용기 ADS-B와 긴급 스쿽.",
                "NASA Satellite Thermal heat, US Geological Survey (USGS) seismic, Georgia Tech IODA outages, GPS-jamming estimates, NAVAREA warnings, UKMTO maritime advisories, military ADS-B and emergency squawks.",
              ),
            },
            {
              name: t("사건 파일", "Case file"),
              note: t(
                "주장별 대조표와 시간순 기록, 원문 문서(제목·날짜·링크), 사건마다 공유 주소가 붙습니다.",
                "Claim-by-claim table, a chronological record, official documents by title, date and link, and a shareable address for each case.",
              ),
            },
            {
              name: t("국가 일정·헌법", "National dates & constitutions"),
              note: t(
                "선거와 당대회를 가까운 날부터 보여 줍니다. 그 날짜를 뒷받침하는 공식 글과 그 나라 헌법 원문이 함께 열립니다.",
                "Elections and party congresses, nearest first. The official text behind each date and that country’s constitution open with it.",
              ),
            },
            {
              name: t("조직도·인물", "Org charts & figures"),
              note: t(
                "나라별 조직도와 인물을 따라가고, 인물마다 발언·동향과 원문 링크를 붙입니다.",
                "Org charts and key figures by country, with statements, movements and source links for each person.",
              ),
            },
            {
              name: t("한국 시사점", "Korea implications"),
              note: t(
                "한 사건이 한국 외교와 경제에 무엇을 뜻하는지, 그 주장을 실은 출처와 함께 봅니다.",
                "What one event means for Korean diplomacy and the economy, with the sources that carry the claim.",
              ),
            },
            {
              name: t("미사일 추적", "Missile tracker"),
              note: t(
                "북한 발표를 합참·일본 방위성·미 펜타곤 발표와 나란히 놓고, 공개 지명으로 궤적을 다시 그립니다.",
                "North Korean announcements set beside ROK JCS, Japan’s MoD and Pentagon statements, with trajectories redrawn from public place names.",
              ),
            },
          ],
          foot: t("모두 지구본과 사건 파일 안에서 열립니다.", "All of it opens inside the globe and its case files."),
        },
        {
          no: "02",
          tag: t("예측 시장", "Prediction markets"),
          title: t("폴리마켓 터미널", "Polymarket terminal"),
          items: [
            {
              name: t("실시간 호가창", "Live order book"),
              note: t(
                "CLOB 호가를 WebSocket으로 받아 최우선 매수·매도, 스프레드, 구간별 깊이를 확률로 보여 줍니다.",
                "CLOB quotes over WebSocket: best bid, best ask, spread and depth by price band, read as a probability.",
              ),
            },
            {
              name: t("큰손 테이프", "Whale tape"),
              note: t(
                "큰 체결을 시간순으로 흘리고, 지갑 하나를 골라 포지션과 최근 체결을 살펴봅니다.",
                "Large fills stream in time order. Open any wallet for its positions and recent fills.",
              ),
            },
            {
              name: t("5분 급변 알림", "Five-minute spike alert"),
              note: t(
                "5분 창에서 3%p 넘게 움직이면 카드가 뜨고, 켜 두면 소리로도 알립니다.",
                "A move of more than 3 points inside five minutes opens a card, and a sound if you turn it on.",
              ),
            },
            {
              name: t("왜 움직였나", "Why it moved"),
              note: t(
                "공식 일정·문서, 물리 지표, 최근 48시간 보도 세 축에 맞춰 봅니다. 이유를 못 찾으면 ‘미확인’으로 적습니다.",
                "Checked against official dates and documents, physical indicators and the last 48 hours of reporting. If no reason turns up, it says unconfirmed.",
              ),
            },
            {
              name: t("시장 목록·보유자", "Markets & holders"),
              note: t(
                "질문 목록과 검색, 시장별 상위 보유자 분포까지 봅니다. 주문·지갑 연결은 하지 않습니다.",
                "A searchable list of questions and the top holders of each market. No orders, no wallet connection.",
              ),
            },
          ],
          foot: t("읽기만 합니다. 매매를 권하지 않습니다.", "Read-only. Nothing here recommends a trade."),
        },
        {
          no: "03",
          tag: t("하늘 · 바다", "Air & sea"),
          title: t("실시간 관제", "Live tracking"),
          items: [
            {
              name: t("군용기", "Military aircraft"),
              note: t(
                "지금 떠 있는 군용기를 민항기와 같은 평면 실루엣으로 찍고, 긴급 스쿽(7500·7600·7700)이 잡히면 따로 알립니다.",
                "Military aircraft in the air now, drawn as flat silhouettes like civil traffic, with separate alerts for emergency squawks (7500, 7600, 7700).",
              ),
            },
            {
              name: t("민항기", "Civil traffic"),
              note: t(
                "전 세계 민항기 위치를 ADS-B로 받아 함께 그립니다. 색으로 군용기와 구분합니다.",
                "Worldwide civil positions over ADS-B, drawn alongside. Colour tells them from military traffic.",
              ),
            },
            {
              name: t("함정·항모 전단", "Warships & carrier groups"),
              note: t(
                "AIS로 확인된 군함과 항모 전단, 5대양 군사 활동, NAVAREA 항행경보를 함께 봅니다.",
                "Warships and carrier groups identified over AIS, military activity across five oceans, and NAVAREA warnings.",
              ),
            },
            {
              name: t("위장선박", "Disguised vessels"),
              note: t(
                "신호를 끄거나 도색을 바꾼 배의 공개 좌표를 표시합니다. 실시간 위치는 아닙니다.",
                "Public coordinates for vessels that went dark or changed paint. Not live positions.",
              ),
            },
            {
              name: t("길목 여덟 곳", "Eight chokepoints"),
              note: t(
                "호르무즈, 바브엘만데브, 수에즈, 믈라카, 대만 해협, 터키 해협, 파나마, 덴마크 해협.",
                "Hormuz, Bab el-Mandeb, Suez, Malacca, the Taiwan Strait, the Turkish Straits, Panama and the Danish Straits.",
              ),
            },
            {
              name: t("항로 위험 계산", "Route risk check"),
              note: t(
                "전 세계 항로망을 따라 항구에서 항구로 구간을 나눠, 경보·해상 상태·전쟁위험 보험료를 견줍니다.",
                "Port to port along the worldwide lane network, split into segments, with warnings, sea state and war-risk premiums side by side.",
              ),
            },
            {
              name: t("구름", "Cloud cover"),
              note: t(
                "적외 위성으로 지금 찍은 구름을 항공기 아래, 속보 핀 위에 얹습니다.",
                "Infrared satellite cloud, under the aircraft and over the alert pins. It is an observation, not a forecast.",
              ),
            },
          ],
          foot: t("값이 없는 구간은 비워 두고 0으로 채우지 않습니다.", "Stretches with no data stay empty. Nothing is filled in with a zero."),
        },
        {
          no: "04",
          tag: t("리서치", "Research"),
          title: t("찾고 남기고 받습니다", "Search, keep, receive"),
          items: [
            {
              name: t("통합 검색", "Unified search"),
              note: t(
                "한 칸에서 지명·지역, 속보·기사, 공식 자료, 예측 시장 네 갈래를 같이 찾습니다.",
                "One field searches places, alerts, official documents and prediction markets together.",
              ),
            },
            {
              name: t("색인함", "Index box"),
              note: t(
                "본문에서 표시한 문장과 스크랩에 메모·태그를 달고, 계정 없이 브라우저에 바로 저장합니다. JSON·Markdown으로 내보냅니다.",
                "Highlights and scraps take memos and tags, saved in the browser with no account, exported as JSON or Markdown.",
              ),
            },
            {
              name: t("기사 확인", "Article check"),
              note: t(
                "기사나 글을 붙여 넣으면 장소와 시각을 뽑아 미 항공우주국(NASA) 위성 열점·AIS·미 지질조사국(USGS) 자료와 맞춰 봅니다. 확인된 것과 빈칸을 나눠 보여 줍니다.",
                "Paste an article or post. Place and time come out, get checked against NASA Satellite Thermal, AIS and the US Geological Survey (USGS), then split into found and blank.",
              ),
            },
            {
              name: t("07:00 아침 브리핑", "07:00 morning briefing"),
              note: t(
                "전선별 새 소식과 공식 문서 원문을 보냅니다. 한국어 판에는 한국 시사점이 붙습니다. 메일은 22개 언어로 나갑니다.",
                "New items per front and the official documents behind them, with Korea implications in the Korean edition. Email in 22 languages.",
              ),
            },
            {
              name: t("07:30 심층 보고서", "07:30 deep report"),
              note: t(
                "요일마다 한 분야, 모두 7분야입니다. 근거를 인용과 각주로 달고, 인쇄하거나 PDF로 저장합니다.",
                "One field per weekday, seven in all, with sources quoted and footnoted. Prints or saves to PDF.",
              ),
            },
            {
              name: t("휴대폰 앱", "Phone app"),
              note: t(
                "PWA로 설치해 앱처럼 열고, 하루 한 번 상황 변화 푸시를 받습니다. 작은 화면은 목록으로 읽습니다.",
                "Install it as a PWA for the app-style screen, with one push a day when the picture changes. On a small screen it reads as a list.",
              ),
            },
          ],
          foot: t("계정은 필요 없습니다.", "No account needed."),
        },
      ],
    },

    caseSection: {
      eyebrow: t("사건 파일", "Case file"),
      title: t("소문 하나가 사건 파일이 되기까지.", "How a rumour becomes a case file."),
      body: t(
        "마커를 열면 그 안의 주장이 나옵니다. 어느 주장에 보도 두 곳이 붙었는지, 어느 주장에 위성 열점 하나뿐인지, 기록이 어디서 멈추는지를 한 화면에서 봅니다. 확신인 척하는 숫자 하나로 요약하지 않습니다.",
        "Open a marker and you get the claims inside it: which one has two outlets behind it, which one has a single heat detection, and exactly where the record stops. No single number pretending to be certainty.",
      ),
      table: {
        title: t("주장 대조 · 호르무즈", "Claim comparison · Hormuz"),
        share: t("공유 · /case/사건번호", "Share · /case/<id>"),
        head: [t("주장", "Claim"), t("보도", "Press"), t("물리", "Physical"), t("판정", "Grade")],
        rows: [
          { claim: t("배 두 척에 승선", "Two vessels boarded"), press: t("2곳", "2 sources"), physical: t("AIS 단절", "AIS gap"), grade: t("확인", "Confirmed"), tone: "confirmed" as const },
          { claim: t("AIS 03:10–04:25 끊김", "AIS interrupted 03:10–04:25"), press: "—", physical: t("해운", "Maritime"), grade: t("확인", "Confirmed"), tone: "confirmed" as const },
          { claim: t("승선 시도 보도", "Boarding attempt reported"), press: t("1곳", "1 source"), physical: "—", grade: t("일부 확인", "Partly confirmed"), tone: "partial" as const },
          { claim: t("선원 피해", "Crew casualties"), press: "—", physical: "—", grade: t("확인 못함", "Unconfirmed"), tone: "unconfirmed" as const },
          { claim: t("선박 국적 통보", "Flag state notified"), press: t("반박 1곳", "1 against"), physical: "—", grade: t("반박됨", "Refuted"), tone: "refuted" as const },
        ],
        footLeft: t("반대 보도 72시간 확인", "Opposing report checked, 72h"),
        footRight: t("사건 판정: 일부 확인", "Case grade: partly confirmed"),
        footNote: t(
          "표는 짜임을 보여 주는 예시입니다.",
          "The table is an example of the layout.",
        ),
      },
      points: [
        {
          title: t("주장별 대조", "Claim-by-claim comparison"),
          body: t(
            "보도에 담긴 주장을 하나씩 세우고, 어느 축이 받쳐 주는지 옆에 붙입니다.",
            "Every assertion in the reporting, one per line, beside the axis that supports it.",
          ),
        },
        {
          title: t("시간순 기록", "Chronological record"),
          body: t(
            "무엇이 언제 보도됐고, 새 근거가 들어온 뒤 어느 주장이 바뀌었는지 남깁니다.",
            "What was reported when, and which claim moved after new evidence arrived.",
          ),
        },
        {
          title: t("원문 문서", "Official documents"),
          body: t(
            "관보·부처·국제기구 문서를 제목과 날짜, 링크로 붙입니다. 본문은 복사하지 않습니다.",
            "Registers, ministries and international bodies, attached by title, date and link.",
          ),
        },
        {
          title: t("공유 링크", "A shareable link"),
          body: t(
            "사건마다 주소가 있습니다. /case/사건번호로 그대로 건넵니다.",
            "Every case has an address. /case/<id> hands it on as it is.",
          ),
        },
      ],
    },

    investigate: {
      eyebrow: t("기사 확인", "Article check"),
      title: t("기사를 붙여 넣으면, 확인되는 것과 빈칸이 갈립니다.", "Paste a claim. What can be confirmed splits from what cannot."),
      body: t(
        "기사나 채널 글을 그대로 붙여 넣습니다. 장소와 시각을 뽑아 내고, 지구본이 실제로 확인할 수 있는 것과 없는 것을 나눠 보여 줍니다. 아무것도 못 찾은 칸도 비운 채로 남깁니다.",
        "Drop in an article or a channel post. It pulls out the place and the time, then separates what the globe can verify from what it cannot. The parts that come back empty stay empty.",
      ),
      points: [
        t(
          "장소와 시각은 추측하지 않고 뽑아 냅니다. 위치를 못 찾으면 못 찾았다고 적습니다.",
          "Place and time are extracted, not guessed. If a location cannot be resolved, it says so.",
        ),
        t(
          "그 시각 창에 맞춰 미 항공우주국(NASA) 위성 열점·AIS·미 지질조사국(USGS)을 조회합니다.",
          "Physical checks run against NASA Satellite Thermal, AIS and the US Geological Survey (USGS) for that window.",
        ),
        t(
          "확인되지 않은 것은 판정으로 올리지 않고 그대로 남깁니다.",
          "What stays unconfirmed is left that way instead of rounded up to a verdict.",
        ),
        t(
          "링크 하나, 문단 하나, 전달받은 글이면 됩니다.",
          "A link, a paragraph, or a forwarded post will do.",
        ),
      ],
      panel: {
        title: t("기사 확인", "Article check"),
        path: "/investigate",
        pastedLabel: t("붙여 넣은 글", "Pasted"),
        pasted: t(
          "“현지 해운 안보 소식통에 따르면 12월 14일 03:40 UTC, 반다르아바스 북동쪽 약 40해리에서 유조선에 승선이 있었다.”",
          "“A tanker was boarded roughly 40 nm north-east of Bandar Abbas at 03:40 UTC on 14 December, according to a shipping security source.”",
        ),
        rows: [
          { state: "ok", label: t("장소 확인", "Place resolved"), value: t("반다르아바스, 호르무즈간", "Bandar Abbas, Hormuzgan") },
          { state: "ok", label: t("시각 확인", "Time resolved"), value: t("12월 14일 · 03:40 UTC", "14 Dec · 03:40 UTC") },
          { state: "ok", label: t("위성 열점", "Thermal anomaly"), value: t("미 항공우주국(NASA) 위성 열점 · 반경 30km 안 1건", "NASA Satellite Thermal · 1 detection within 30 km") },
          { state: "warn", label: t("AIS 창", "AIS in window"), value: t("선박 14척 · 단절 2건", "14 vessels · 2 gaps") },
          { state: "none", label: t("공식 기록", "Official record"), value: t("없음", "None found") },
        ],
        resultLabel: t("일부 확인", "Partly confirmed"),
        result: t(
          "물리 근거는 사건을 받쳐 줍니다. 공식 기록이 없어 승선 자체는 ‘일부 확인’에 머뭅니다.",
          "Physical evidence supports the event. No official record was found, so the boarding itself stays partly confirmed.",
        ),
        note: t("예시입니다. 실제 확인은 /investigate에서 합니다.", "An example. Real checks run at /investigate."),
      },
    },

    maritime: {
      eyebrow: t("해운 · 길목", "Maritime & chokepoints"),
      title: t("길목 여덟 곳, 지금 그 안에 있는 배.", "Eight chokepoints, and the ships inside them right now."),
      body: t(
        "길목마다 상황판이 따로 있습니다. 공격 경보, 군함, 주변 통항, 지금 내려진 항행경보를 한 화면에 놓습니다.",
        "Each passage gets its own view: attack warnings, warships, nearby traffic and the navigation warnings in force.",
      ),
      /** 길목 여벌 — 좌표는 `@/data/chokepoints`에서, 링크는 그 길목의 장면 주소 */
      chips: landingChokepoints(lang),
      /** 길목 단추의 읽어 주기 이름 — 지명 받침에 따라 을/를을 고른다 */
      chipAria: (name: string) => t(`${josa(name, "을/를")} 지구본에서 열기`, `Open ${name} on the globe`),
      globeFoot: [t("정사영 · 지형 음영", "Orthographic · terrain hillshade"), t("전선: 홍해", "Theater: Red Sea")],
      stats: [
        { n: "8", label: t("길목", "chokepoints") },
        { n: "5", label: t("대양", "oceans") },
        { n: "72h", label: t("보도 창", "report window") },
      ],
      insideTitle: t("길목에서 같이 보는 것", "What comes with a passage"),
      inside: [
        t("상선이 피격·위협받았다는 UKMTO 경보가 그 배와 해역에 붙습니다.", "UKMTO reports of a ship attacked or threatened, pinned to the vessel and its waters."),
        t("주변 통항(AIS)과 군함, 항모 전단을 같은 화면에 둡니다.", "Nearby traffic (AIS), warships and carrier groups on the same screen."),
        t("지금 내려진 NAVAREA 항행경보를 면으로 칠합니다.", "NAVAREA warnings in force, drawn as areas."),
        t("같은 시각·자리에 잡힌 위성 열점이 있으면 함께 표시합니다.", "Any satellite heat detected at that place and time is shown beside it."),
      ],
      note: t(
        "위성 열점은 불이 났다는 관측일 뿐, 무엇이 탔는지 말하지 않습니다. UKMTO 공격은 배 이름이 맞을 때만 ‘확인’으로 올립니다.",
        "A heat detection only says a fire was there, not what burned. A UKMTO attack is raised to confirmed only when the vessel name matches.",
      ),
    },

    briefing: {
      eyebrow: t("브리핑", "Briefings"),
      title: t("07:00에 한 통. 요일마다 심층 한 편.", "One email at 07:00. One deep report each weekday."),
      body: t(
        "메일은 확인 링크를 누른 뒤에 나갑니다. 아침 브리핑과 심층 보고서는 해지도 따로라, 매일만, 심층만, 둘 다 고를 수 있습니다.",
        "Both go out after you open the confirmation link, and each has its own unsubscribe: the daily, the weekday reports, or both.",
      ),
      schedule: {
        title: t("발송 일정 · 한국시간", "Schedule · Korea Standard Time"),
        dailyTime: "07:00",
        dailyTitle: t("매일 브리핑", "Daily briefing"),
        dailyBody: t(
          "전선별 새 소식과 공식 문서 원문을 보냅니다. 한국어 판에는 한국 시사점이 붙습니다.",
          "New items per front, official documents in their original form, and Korea implications in the Korean edition.",
        ),
        deepTime: "07:30",
        deepTitle: t("심층 · 요일마다 한 분야", "Deep dive · one field per weekday"),
        days: DEEP_REPORT_CATEGORIES.slice()
          .sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7))
          .map((c) => ({
            day: weekdayLabel(c.weekday, lang === "ko" ? "ko" : "en"),
            label: lang === "ko" ? c.ko : c.en,
          })),
        pwa: t(
          "휴대폰에서는 PWA로 설치해 앱처럼 열고, 하루 한 번 상황 변화 푸시를 받습니다.",
          "On a phone, install it as a PWA for the app-style screen, with one push a day when the picture changes.",
        ),
        facts: [
          t("확인 링크 필요", "Confirm link"),
          t("해지 따로", "Separate unsubscribe"),
          t("메일 22개 언어", "Email in 22"),
        ],
      },
      betaNote: t(
        "베타 · 가입 없이 무료. Pro는 첫 2개월 $29/월, 이후 $49/월이고 아직 출시 준비 중이라 얼리버드 예약만 받습니다.",
        "Beta · free to read · no account. Pro is $29/mo for the first two months, then $49/mo — still in preparation, early-bird reservations only.",
      ),
    },

    faq: {
      eyebrow: t("묻는 말", "Questions"),
      title: t("무엇을 하고, 무엇을 하지 않는지.", "What it does, and what it does not."),
      items: [
        {
          q: t("읽으려면 계정이 필요한가요?", "Do I need an account to read it?"),
          a: t(
            "아닙니다. 공개 베타라 가입 없이 읽습니다. 메일은 브리핑을 받을 때만 필요하고, 확인 링크를 누르기 전에는 나가지 않습니다.",
            "No. It is in public beta and open to read without signing up. An email is needed only for the briefings, and nothing is sent until you confirm the link.",
          ),
        },
        {
          q: t("확인·유력·단독 보도·자료 없음은 무슨 뜻인가요?", "What do the four labels mean?"),
          a: FLASH_VERDICTS.map((v: FlashVerdict) => `${flashVerdictLabel(v, lang)}: ${flashVerdictHint(v, lang)}`).join(" "),
        },
        {
          q: t("근거는 어디서 오나요?", "Where does the evidence come from?"),
          a: t(
            "통신사·주요 언론 보도와 현지 텔레그램, 미 항공우주국(NASA) 위성 열점, UKMTO 경보와 AIS, NAVAREA 항행경보, 조지아텍 인터넷 차단 감시(IODA) 장애 신호, 미 지질조사국(USGS) 지진 기록, 그리고 각국 관보·부처·국제기구 문서입니다. 문서는 제목·날짜·링크만 붙이고 본문을 복사하지 않습니다.",
            "Wires and major outlets, local Telegram channels, NASA Satellite Thermal heat detections, UKMTO advisories and AIS, NAVAREA warnings, Georgia Tech IODA outage signals, US Geological Survey (USGS) earthquake records, and documents from registers, ministries and international bodies. Documents are attached by title, date and link only; no body text is copied.",
          ),
        },
        {
          q: t("돈을 내야 하나요?", "Is it free, and what will it cost later?"),
          a: t(
            "베타 기간에는 무료로 읽습니다. Pro는 첫 2개월 $29/월, 그 뒤 $49/월이고 아직 출시 준비 중이라 결제는 열리지 않았습니다. 지금은 얼리버드 예약만 받고, 인프라 지구본, LIVE 방송, 속보 헤드라인, 원문 링크, A4 3줄 요약은 무료로 남습니다.",
            "Reading is free during the beta. Pro is $29/mo for the first two months, then $49/mo; it is still in preparation, so checkout is not open and only early-bird reservations are taken. The Infra globe, the live broadcast, flash headlines, source links and the 3-line A4 brief stay free.",
          ),
        },
        {
          q: t("투자 도구인가요? 조언을 주나요?", "Is it a trading tool, or does it give advice?"),
          a: t(
            "아닙니다. 무엇이 보도됐고 무엇이 확인됐고 기록이 어디서 멈추는지 보여 주는 읽기 도구입니다. 신호도 추천도 없습니다.",
            "No. It is a reading tool: what was reported, what has been confirmed, and where the record stops. No signals, no recommendations.",
          ),
        },
        {
          q: t("무슨 언어로 볼 수 있나요?", "Which languages does it come in?"),
          a: t(
            "화면은 한국어가 기본이고 영어로 바꿀 수 있습니다. 메일은 22개 언어로 보냅니다.",
            "Korean by default, with an English switch. Emails go out in 22 languages.",
          ),
        },
      ],
    },

    footer: {
      tagline: t(
        "1 인프라, 2 분쟁, 3 시장. 3D 지구본 위에서 해저케이블·항로·전선·드론·15분 봉 차트와 예측시장을 한 터미널로 봅니다. 한국어와 영어로 열립니다.",
        "1 Infra, 2 Conflict, 3 Markets. Undersea cables, sea lanes, front lines, drones, a 15-minute chart wall and prediction markets on one 3D globe. In Korean and English.",
      ),
      summaryTitle: t("시스템 요약", "System summary"),
      summaryStatus: t("베타", "beta"),
      summary: [
        t(
          "modes → 1 인프라 · 2 분쟁 · 3 시장 · 키 하나로 전환",
          "modes → 1 Infra · 2 Conflict · 3 Markets · one key",
        ),
        t(
          "markets → 15분 봉 · S&P 500 503종목 · 공식 LIVE 21곳 · 폴리마켓·칼시",
          "markets → 15m candles · 503 S&P 500 stocks · 21 official live · Polymarket · Kalshi",
        ),
        t(
          "grading → 축 2개 · 판정 4칸 · 자료 없음 ≠ 0",
          "grading → 2 axes · 4 labels · no data ≠ zero",
        ),
        t("build 0.2.0 · 공개 베타 · 한국어 + 영어", "build 0.2.0 · public beta · korean + english"),
      ],
      backToTop: t("맨 위로", "Back to top"),
      corrections: t("정정 기록", "Corrections log"),
      sources: t("출처와 한계", "Sources and limits"),
      legal: t("© 2026 CrossCheckGlobe · 공개 베타", "© 2026 CrossCheckGlobe · public beta"),
      independent: t(
        "정부·정보기관과 관계없는 독립 도구",
        "Independent tool · no government affiliation",
      ),
      disclaimer: t(
        "공개 정보를 모아 보여 주는 서비스이며, 정부·정보기관과는 관계가 없습니다. 전선과 일정을 어떻게 읽을지는 이용자가 정합니다.",
        "A service that gathers public information. It has no relationship with a government or an intelligence service. How you read a front or a date is yours.",
      ),
    },

    curtainSoonNav: (pct: number) => (en ? `Opening ${pct}%` : `여는 중 ${pct}%`),
    curtainSoon: (pct: number) => (en ? `Opens as soon as it’s ready · ${pct}%` : `준비되는 대로 엽니다 · ${pct}%`),
    curtainPct: (pct: number) => (en ? `Globe ${pct}%` : `지구본 ${pct}%`),
    curtainPrep: (pct: number) => (en ? `Open the globe · loading ${pct}%` : `지구본 열기 · 준비 중 ${pct}%`),
    curtainAria: t(`${BRAND_NAME.ko} 소개`, `About ${BRAND_NAME.en}`),
  };
}
