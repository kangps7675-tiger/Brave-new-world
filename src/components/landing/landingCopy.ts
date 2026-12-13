import type { LabelLanguage } from "@/lib/layerPrefs";
import { BRAND_MOTIF, BRAND_NAME } from "@/lib/brand";
import {
  FLASH_VERDICTS,
  flashVerdictHint,
  flashVerdictLabel,
  flashVerdictNote,
  type FlashVerdict,
} from "@/lib/news/flashVerdict";

/**
 * 랜딩의 확인 배지 색 — 제품 배지(`FLASH_VERDICT_INK`)와 같은 계열만 쓴다.
 * 확인 초록 · 유력 호박 · 단독 보도 옅은 갈색 · 자료 없음 회색.
 * 색만 보고 판정을 읽지 않도록 배지에는 언제나 단어가 함께 붙는다.
 */
const BADGE_CLASS: Record<FlashVerdict, string> = {
  confirmed: "bg-[#1f4630] text-[#f2efe6]",
  likely: "bg-[#8a5a12] text-[#fbf3e2]",
  solo: "bg-[#5e4e3a] text-[#f2efe6]",
  nodata: "border border-dashed border-[#8a8275] text-[#d7e0e6]",
};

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
    navAsk: t("무엇을 알려 주나", "What it shows"),
    navWho: t("누가 쓰나", "Who it's for"),
    navTrust: t("믿을 수 있나", "Can you trust it"),
    navSurvey: t("설문조사", "Survey"),
    navSurveyHint: t("새 탭에서 열림", "Opens in a new tab"),
    // 한국 시사점 링크의 문구는 화면마다 같은 이름을 쓰도록 src/lib/navExits.ts 에 있다.
    openGlobe: t("지구본 열기", "Open the globe"),
    sections: [
      { id: "top", label: t("처음", "Top") },
      { id: "ask", label: t("질문 넷", "Four questions") },
      { id: "flow", label: t("경보가 뜨면", "When an alert hits") },
      { id: "front", label: t("메일 예시", "Email example") },
      { id: "read", label: t("화면 읽는 법", "How to read it") },
      { id: "breaking", label: t("속보", "Alerts") },
      { id: "features", label: t("상세 기능", "Features") },
      { id: "devices", label: t("데스크톱·휴대폰", "Desktop and phone") },
      { id: "who", label: t("누가 쓰나", "Who it's for") },
      { id: "name", label: t("이름의 뜻", "The name") },
      { id: "trust", label: t("믿을 수 있나", "Trust") },
      { id: "faq", label: t("자주 묻는 질문", "FAQ") },
    ],
    heroEyebrow: t(
      "지정학 속보 브리핑 · 근거는 원문에서",
      "Geopolitical alert briefing · evidence from the original",
    ),
    heroLine1: t("속보 하나가,", "One alert,"),
    heroLine2: t("배경까지 이어집니다.", "and the back story follows."),
    heroBody: t(
      "연구자와 기자가 팩트를 맞춰 보고 원문을 인용하듯, 보도와 공식 문서를 나란히 놓고 확인합니다. 처음 보는 나라와 사건도 속보 하나에서 출발해 배경과 다음 일정까지 따라갈 수 있어요. 확인된 것과 아직 근거가 부족한 것은 3D 지구본에서 나눠 보여 줍니다.",
      "The way researchers and reporters check a fact and quote the original: reports and official documents side by side. An unfamiliar country becomes something you can follow from one alert to its background and next dates. What is confirmed and what still lacks evidence are kept apart on the 3D globe.",
    ),
    heroRead: t("화면 읽는 법 먼저 보기", "How to read the screen"),
    heroDeep: t("심층 보고서 받아 보기", "Get in-depth reports"),
    heroDeepTag: t("확인하면 바로", "Sent on confirm"),
    heroDeepNote: t(
      "한 주제를 줄글로 깊이 풀어 쓴 보고서입니다. 확인을 누르면 고르신 분야를 바로 보내 드려요.",
      "One topic, written out in depth. Confirm and we email what you picked right away.",
    ),
    heroBeta: t("베타 기간에는 가입 없이 바로 볼 수 있어요.", "During beta you can look without signing up."),
    threatEyebrow: t("지금 확인할 수 있는 것", "What the desk can check right now"),
    threatTitle: t("상선 피격, 위성 열원, 공식 관보를 한 화면에서 봅니다.", "Ship attacks, satellite heat, and official documents, side by side."),
    stats: [
      {
        n: FLASH_VERDICTS.length,
        s: t("가지", "labels"),
        label: t(
          `소식마다 붙는 확인 상태(${FLASH_VERDICTS.map((v) => flashVerdictLabel(v, "ko")).join("·")})`,
          `Status on every alert (${FLASH_VERDICTS.map((v) => flashVerdictLabel(v, "en").toLowerCase()).join(", ")})`,
        ),
      },
      { n: 8, s: t("종", "sources"), label: t("서로 맞춰 보는 공개 출처", "Public sources checked against each other") },
      { n: 6, s: t("시간", "hours"), label: t("마다 새로 고르는 사진 뉴스", "Between each photo-news pick") },
      { n: 9, s: t("개", "tools"), label: t("핵심 화면 밖 상세 기능", "Tools beyond the main screen") },
    ],
    askEyebrow: t("속보를 보면 궁금해지는 것", "What you wonder when an alert lands"),
    askTitle1: t("보통은 창을 여러 개 열어야 알 수 있는 것들입니다.", "Usually you need several windows open to find these out."),
    askTitle2: t("여기서는 지구본 하나에서 봅니다.", "Here they are on one globe."),
    questions: [
      {
        q: t("어느 전선이 움직였나?", "Which front moved?"),
        a: t(
          "떨어진 곳만 지도에 찍고, 그 땅을 누가 쥐고 있는지를 함께 봅니다. 발사했다는 말만으로는 켜지 않습니다.",
          "Only a reported impact is pinned, together with who holds that ground. A claim that something was launched is not enough.",
        ),
      },
      {
        q: t("다음 공식 일정은 언제인가?", "When is the next official date?"),
        a: t(
          "선거와 당대회를 가까운 날부터 보여 줍니다. 투표일이 없으면 법에 적힌 말만 둡니다. 날짜가 지나면 목록에서 빠지고, 우크라이나 대통령 선거만 새 날짜가 나올 때까지 남습니다.",
          "Elections and party congresses, nearest first. If no polling day is set, only the legal wording stays. A passed date leaves the list. Ukraine’s presidential election stays until a new date is set.",
        ),
      },
      {
        q: t("그 나라 헌법에는 뭐라고 적혀 있나?", "What does that country’s constitution say?"),
        a: t(
          "원문은 그 나라 공식 사이트에서 엽니다. 한 권의 헌법전이 없는 나라는 법에 적힌 기본 문서만 엽니다.",
          "The text opens on that country’s official site. Where there is no single constitution, only the basic document named in that country’s law is opened.",
        ),
      },
      {
        q: t("누가 누구를 돕고 있나?", "Who is backing whom?"),
        a: t(
          "무기와 에너지를 주고받는 관계를 곡선으로 잇습니다. 전선에서 움직이는 쪽이 어디서 힘을 얻는지 보게 합니다.",
          "Curves link partners that trade weapons and energy, so you can see where a side on the front draws support.",
        ),
      },
    ],
    flowEyebrow: t("교차검증 과정", "The cross-check"),
    flowTitle: t(
      "속보 하나를 직접 확인하는 과정을, 한 단계씩 보세요.",
      "Watch one alert get checked, one step at a time.",
    ),
    flowNote: t(
      "예시 속보로 보여 드립니다. 단계를 누르면 그 장면으로 가고, 마우스를 올리면 멈춰요. 6·7단계(직접 판정)는 준비 중입니다.",
      "Shown with an example alert. Click a step to jump to it; hover to pause. Steps 6 and 7 (judging it yourself) are in preparation.",
    ),
    frontEyebrow: t("이메일 브리핑 예시", "Email briefing example"),
    frontTitle: t("결론부터, 그 아래에 사진과 근거.", "The bottom line first, then photos and evidence."),
    frontLead: t(
      "맨 위 한 줄 결론과 분야별 책갈피, 분야마다 대표 사진과 기사 링크 카드, 한국에 미치는 영향, 그리고 눌러서 확인할 수 있는 근거 순서입니다. 아래는 짜임을 보여 드리려고 만든 가상의 예시 화면이에요. 메일은 확인을 누르면 바로, 그 뒤로는 매일 아침 7시에 갑니다.",
      "A one-line bottom line and section bookmarks, then a photo and article link cards per section, what it means for Korea, and evidence you can open. Below is an invented example screen made to show the layout. Sending the email is in preparation.",
    ),
    readEyebrow: t("화면 읽는 법", "How to read the screen"),
    readTitle1: t("반짝이는 데는 다 이유가 있어요.", "Everything that glows is there for a reason."),
    readTitle2: t("색과 모양 몇 개만 알면 됩니다.", "A few colors and shapes are all you need."),
    read: [
      {
        title: t("배 — 피격당한 배와 항공모함", "A ship is one reported attacked or threatened"),
        body: t(
          "상선이 피격·위협받았다는 해상 경보(UKMTO)가 난 자리에 배 표시가 뜨고, 주변 선박 위치(AIS)와 군함도 함께 보입니다. 이름이 붙은 큰 배는 항공모함이에요.",
          "A ship mark stands where a merchant ship was reported attacked or threatened (UKMTO), with nearby vessel positions (AIS) and warships. A large named ship is a carrier.",
        ),
      },
      {
        title: t("불꽃은 위성이 잡은 열원", "A flame is heat a satellite picked up"),
        body: t(
          "인공위성이 10분 단위로 찍은 뜨거운 점(FIRMS)입니다. 포격·산불·공장 화재가 같은 점으로 보여 무엇이 탔는지는 말하지 않아요. 항구·정유소처럼 시설을 맞혔다는 보도가 있으면 시설 이름을 함께 붙입니다.",
          "Heat picked up by satellite, refreshed about every ten minutes (FIRMS). Shelling, wildfires, and factory fires all look the same, so the dot does not say what burned. When a report says a port or refinery was hit, the facility name is attached.",
        ),
      },
      {
        title: t("붉은 면은 전쟁 중인 땅", "Red ground is land at war"),
        body: t(
          "우크라이나 점령 지역, 예멘·레바논의 무장세력 통제 구역처럼 그 땅을 누가 쥐고 있는지 칠합니다.",
          "Who holds the ground: occupied Ukraine, and armed-group control in Yemen and Lebanon.",
        ),
      },
      {
        title: t("비행기는 지금 떠 있는 군용기", "Aircraft are military planes in the air now"),
        body: t(
          "항공기 위치 신호(ADS-B)로 전선 위를 나는 정찰기·급유기를 보여 줍니다. 신호를 끈 비행기는 보이지 않아요.",
          "ADS-B shows reconnaissance aircraft and tankers over a front. A plane with its signal off is not on the map.",
        ),
      },
      {
        title: t("깜빡이는 점은 방금 들어온 속보", "A blinking dot is an alert that just arrived"),
        body: t(
          "전선 속보가 가리키는 자리입니다. 테두리 색은 확인 상태(확인·유력·단독 보도·자료 없음)를 뜻해요.",
          "Where a front-line alert points. The ring color is the confirmation status: confirmed, likely, single report, no data.",
        ),
      },
      {
        title: t("빛나는 선은 누가 누구를 돕는지", "A glowing line shows who is backing whom"),
        body: t(
          "이란·러시아처럼 같은 편끼리 무기와 에너지를 주고받는 관계를 곡선으로 잇습니다. 공격하는 쪽이 어디서 힘을 얻는지 보여요.",
          "Curves link partners such as Iran and Russia that trade weapons and energy. They show where an attacker draws support.",
        ),
      },
    ],
    readFoot: t(
      "지구본 위 표시에 마우스를 올리면 콜아웃으로 먼저 미리 보고, 누르면 그 사건의 양피지 사건 파일이 열립니다. 위쪽 「묻기」에 \"홍해\", \"호르무즈\", \"대만\"처럼 적으면 그 전선으로 날아가요.",
      "Hover a mark on the globe for a quick callout; click it and that event’s parchment case file opens. Type “Red Sea”, “Hormuz”, or “Taiwan” in Ask and the globe flies to that front.",
    ),
    breakingEyebrow: t("속보 기능", "Alert tools"),
    breakingTitle: t(
      "전선에 닿는 군사·외교 속보를 받습니다.",
      "Military and diplomatic alerts that touch a front.",
    ),
    breakingLead: t(
      "중동, 러시아·우크라이나, 중국·대만, 한반도, 남아시아·동남아의 군사·외교 소식을 매체 수십 곳에서 받습니다. 먼저 묻는 건 하나예요. 이 소식이 어느 전선에 닿고, 다음 일정과 어떻게 겹치는가.",
      "Military and diplomatic reports from the Middle East, Russia and Ukraine, China and Taiwan, the Korean peninsula, and South and Southeast Asia. The first question is which front it touches, and how it sits next to the next official date.",
    ),
    breakingKinds: [
      {
        tag: t("해상 피격", "Ship attacks"),
        title: t("상선이 피격·위협받았다는 경보", "A merchant ship reported attacked or threatened"),
        body: t(
          "UKMTO에 올라온 상선 피격·위협 경보를 그 배와 해역 위치에 붙입니다. 어떤 배가 어디서 습격당했는지, 주변 선박 위치(AIS)와 군함, 항행경보를 한 화면에 놓고, 위성이 같은 무렵에 잡은 열원이 있으면 함께 표시합니다.",
          "UKMTO reports of a merchant ship attacked or threatened are pinned to the vessel and its waters: which ship, where, beside nearby vessel positions (AIS), warships, and navigation warnings — with any satellite heat detected around the same time.",
        ),
        flow: t(
          "예) 홍해 상선 피격 경보 → 그 배의 사건 파일과 주변 선박",
          "Example: a ship attacked in the Red Sea → that vessel’s case file and nearby ships",
        ),
      },
      {
        tag: t("정세 변화", "Politics"),
        title: t("협상·휴전·제재, 그리고 위협 발언", "Talks, ceasefires, sanctions, and threats"),
        body: t(
          "정상회담, 휴전·정전 협상, 제재, 대사 소환 같은 외교 움직임과 최후통첩·보복 선언 같은 강한 말을 따로 모아요. 좋은 쪽이든 나쁜 쪽이든 방향은 가리지 않습니다.",
          "Summits, ceasefire talks, sanctions, recalled ambassadors, ultimatums, and threats of retaliation. The direction does not matter. Both easing and worsening are collected.",
        ),
        flow: t(
          "예) 휴전 협상 → 전선이 잦아들 수 있음 · 최후통첩 → 전선이 커질 수 있음",
          "Example: ceasefire talks can mean a quieter front · an ultimatum can mean a wider one",
        ),
      },
      {
        tag: t("길목 소식", "Chokepoints"),
        title: t("길목의 안보와 정치에 닿는 소식", "News that touches a passage’s security and politics"),
        body: t(
          "공격 경보와 그 길목의 안보·정치 보도를 한곳으로 묶어요. 에너지에 닿는 소식도 같이 봅니다.",
          "Attack warnings and the security and political reporting for that passage, in one place. Energy news is included.",
        ),
        flow: t(
          "예) 길목 인근 경보 → 그 전선 브리프 · 다음 공식 일정",
          "Example: a warning near a passage → that front’s brief, and the next official date",
        ),
      },
    ],
    breakingNote: t(
      "속보가 많을수록 정말 급한 것이 묻히기 쉬워요. 그래서 많이 띄우기보다, 한 번만 · 근거와 함께 · 급한 것만 알리는 쪽으로 만들었습니다.",
      "A flood of alerts hides the urgent ones. So the desk shows something once, with its sourcing, and only when it is urgent.",
    ),
    breaking: [
      {
        tag: t("수신함", "The tray"),
        title: t("새 속보는 오른쪽 수신함에 쌓입니다", "New flashes stack in the tray on the right"),
        body: t(
          "지구본 오른쪽 실시간 속보 수신함에 새 소식이 위에서부터 쌓입니다. 타격·선박·정세·훈련처럼 종류별로 묶이고, 30분 안에 들어온 소식에는 NEW 표시가 붙어요. 지구본을 가리지 않고 옆에 붙어 있으며, 연 카드는 읽음으로 바뀌고 사건 파일 위의 3/12 같은 표시로 목록을 넘겨 볼 수 있습니다.",
          "New items land at the top of the Live flashes tray beside the globe, grouped by kind: strikes, ships, posture, exercises. Anything from the last 30 minutes is marked NEW. The tray sits beside the globe, not over it; opened items are marked read, and a 3/12 counter steps through the list.",
        ),
      },
      {
        tag: t("급한 속보", "Urgent"),
        title: t("정말 급한 속보만 양피지로 한 번 펼쳐집니다", "Only a genuinely urgent alert opens as a parchment — once"),
        body: t(
          "접속한 뒤 새로 나온 급한 속보(또는 10분 안에 나온 것)만 한 번씩 펼쳐요. 같은 속보가 다시 뜨지 않고, 20초 뒤엔 저절로 접힙니다. 다른 안내가 떠 있으면 끝날 때까지 기다렸다 나오고, 나머지 소식은 수신함에 조용히 쌓입니다.",
          "Only an urgent alert that arrives after you open the desk, or within the last 10 minutes, opens once. It does not repeat and closes itself after 20 seconds. If another notice is up, it waits; everything else stacks quietly in the tray.",
        ),
      },
      {
        tag: t("걸러내기", "Filtered"),
        title: t("반증이 나온 소문은 띄우지 않습니다", "A rumor with a contradicting report is not shown"),
        body: t(
          "속보를 내보내기 전에 최근 72시간 보도와 맞춰 보고, 반대되는 보도가 있으면 발행하지 않아요. 그래도 뉴스 창의 속보 칸에는 「미검증 속보 · 참고용」이라고 붙여 둡니다.",
          "Before an alert is issued it is checked against the last 72 hours. A contradicting report blocks it. The news pane still marks unverified items as unverified, for reference.",
        ),
      },
      {
        tag: t("지도에서 읽기", "On the map"),
        title: t("마커에 올리면 콜아웃, 누르면 사건 파일", "Hover for a callout, click for the case file"),
        body: t(
          "지도 위 속보·피격 마커에 마우스를 올리면 카메라는 그대로 두고, 제목·출처·확인 상태만 담은 작은 콜아웃이 그 자리에 뜹니다. 마커나 콜아웃을 누르면 화면을 가득 채우는 양피지 사건 파일이 열려요. 1차 근거 대조표와 쟁점별 검증, 위성 전/후 사진, 원문 보관함까지 한 장에서 봅니다. 콜아웃으로 마우스를 옮기는 동안은 닫히지 않습니다.",
          "Hover an alert or strike marker and a small callout opens in place — title, source, and status only, with the camera staying put. Click the marker or the callout and a full-screen parchment case file opens: the primary-source check table, issue-by-issue verification, before/after satellite images, and the source archive. The callout waits while you move the mouse onto it.",
        ),
      },
      {
        tag: t("소리", "Sound"),
        title: t("가장 급한 것만 소리가 납니다", "Only the most urgent item makes a sound"),
        body: t(
          "S급 속보에만 짧은 SOS 신호음이 울리고, A급은 소리 없이 배너로만 알려요. 사이렌처럼 계속 울리는 소리는 없습니다.",
          "Only an S-level alert plays a short SOS tone. A-level alerts are a silent banner. Nothing keeps wailing like a siren.",
        ),
      },
      {
        tag: t("휴대폰 · 알림", "Phone"),
        title: t("휴대폰은 지구본 없이 알림 목록으로", "On a phone, a list of alerts instead of the globe"),
        body: t(
          "작은 화면에서는 전장별로 묶은 알림·속보 목록이 열립니다. 하루 한 번 \"상황이 바뀌었다\"는 푸시를 받을 수 있고, 변화가 없는 날은 보내지 않아요. 메일은 매일 아침 브리핑 한 통입니다.",
          "A small screen opens alerts grouped by theater. You can get one push a day when the picture has changed. Quiet days send nothing. Email is one morning briefing.",
        ),
      },
    ],
    breakingLimit: t(
      "아직 없는 것. 모든 정세 속보에 「어느 전선에 닿는가」 판정이 자동으로 붙는 건 아닙니다. 위치 태그와 전선별 묶음까지가 지금 범위예요. 속보 하나하나를 휴대폰으로 즉시 보내 주는 푸시는 아직 없습니다. 지금은 하루 한 번의 상황 변화 푸시와 하루 한 번의 메일이 전부예요. 수신함 머리에는 지금 쌓인 속보 개수가 숫자로 남아, 조용하다고 끝난 것으로 오해하지 않게 합니다.",
      "Not yet. Not every political alert is automatically tagged with the front it touches. Location tags and grouping by front are the current range. There is no instant push for each alert. What exists is one daily “the picture changed” push and one daily email. The tray header keeps a count of what has stacked up, so quiet does not look like over.",
    ),
    featuresEyebrow: t("상세 기능", "More tools"),
    featuresTitle: t("핵심 화면 말고도, 이런 기능이 있어요.", "Beyond the main screen, these tools are there."),
    features: [
      {
        title: t("뉴스 창", "News"),
        body: t(
          "검증된 보도, 전장별 뉴스, 텔레그램 현지 채널을 한 창에서 봅니다. 기사마다 붙은 지도 버튼을 누르면 그 현장으로 바로 날아가요.",
          "Checked reporting, news by theater, and local Telegram channels in one pane. The map button on an item flies you to the place.",
        ),
        where: t("지구본 아래 「뉴스」 버튼", "News button under the globe"),
      },
      {
        title: t("전선 속보 수신함", "Front-line alert tray"),
        body: t(
          "그 전선에서 보고된 사건이 오른쪽 수신함에 종류별로 쌓입니다. 카드를 누르면 1차 근거 사건 파일이 열리고, 정말 급한 소식만 양피지로 한 번 먼저 펼쳐져요.",
          "Events reported on that front stack in the tray on the right, grouped by kind. Click a card for its primary-source case file; only a genuinely urgent item opens once as a parchment first.",
        ),
        where: t("지구본 오른쪽", "Right side of the globe"),
      },
      {
        title: t("국가 중대 일정", "Major national dates"),
        body: t(
          "선거와 당대회를 가까운 날부터 보여 주고, 날짜의 근거가 된 공식 글을 함께 엽니다.",
          "Elections and party congresses, nearest first, with the official text the date comes from.",
        ),
        where: t("지구본 오른쪽", "Right side of the globe"),
      },
      {
        title: t("오늘의 등불", "Today’s lamp"),
        body: t(
          "6시간마다 지금 꼭 봐야 할 사진 뉴스를 골라 펼쳐 드립니다. 「왜 중요?」를 누르면 그 기사가 어느 전선과 닿는지 짧게 풀어 줘요.",
          "Every six hours, one photo story you should see. “Why it matters” says which front it touches.",
        ),
        where: t("지구본을 열면 자동으로", "Opens with the globe"),
      },
      {
        title: t("묻기", "Ask"),
        body: t(
          "\"홍해\", \"호르무즈\", \"대만\"처럼 짧게 적으면 관련 표시가 켜지고 지구본이 그 전선으로 이동합니다.",
          "Type a short name such as “Red Sea”, “Hormuz”, or “Taiwan”. The matching layers turn on and the globe flies to that front.",
        ),
        where: t("지구본 위쪽 검색창 옆", "Next to search, above the globe"),
      },
      {
        title: t("타격 확인", "Strike check"),
        body: t(
          "경보가 뜨면 그 장소와 시각을 지도의 다른 자료와 맞춰, 보도와 맞는 것과 맞지 않는 것을 나눕니다.",
          "When an alert arrives, its place and time are checked against the other layers, and split into what matches and what does not.",
        ),
        where: t("따로 열리는 페이지", "A separate page"),
        href: "/strikes",
      },
      {
        title: t("기사 확인", "Article check"),
        body: t(
          "속보 기사를 붙여 넣으면 장소와 시각을 뽑아, 지도로 확인되는 것과 확인되지 않는 것을 나눠 보여 줍니다.",
          "Paste an alert story. Place and time are pulled out, then split into what the map can confirm and what it cannot.",
        ),
        where: t("따로 열리는 페이지", "A separate page"),
        href: "/investigate",
      },
      {
        title: t("매일 아침 브리핑 메일", "A daily morning briefing"),
        body: t(
          "전선별 새 소식과 공식 문서 원문, 한국 시사점을 매일 아침 7시에 한 통으로 받습니다. 확인 링크를 눌러야 발송이 시작돼요.",
          "Front-by-front news and primary documents, one email at 7 a.m. KST; the Korean edition adds what it means for Korea. Mail starts only after you open the confirmation link.",
        ),
        where: t("이 페이지 맨 아래", "Bottom of this page"),
      },
      {
        title: t("데이터 출처", "Sources"),
        body: t(
          "표시마다 어디서 온 자료인지, 얼마나 자주 바뀌는지, 무엇을 알 수 없는지를 정리해 두었습니다.",
          "For each layer: where it came from, how often it changes, and what it cannot tell you.",
        ),
        where: t("지구본 왼쪽 메뉴", "Menu on the left of the globe"),
      },
    ],
    devicesEyebrow: t("데스크톱 · 휴대폰", "Desktop and phone"),
    devicesTitle1: t("큰 화면에서는 지구본으로,", "On a big screen, the globe."),
    devicesTitle2: t("휴대폰에서는 목록으로.", "On a phone, a list."),
    deskTitle: t("데스크톱: 주로 쓰는 화면", "Desktop: the main screen"),
    desk: [
      t("3D 지구본 위에 전선, 군용기, 위성 열원, 속보를 모두 겹쳐 봅니다.", "Fronts, aircraft, satellite heat, and alerts stacked on the 3D globe."),
      t("전선 속보, 국가 중대 일정, 뉴스 창을 옆에 띄워 두고 함께 봅니다.", "Front-line alerts, major dates, and the news pane stay open beside it."),
      t("넓은 화면에서 전선 하나를 끝까지 따라가며 읽는 데 맞춰져 있어요.", "A wide screen is for following one front all the way through."),
    ],
    phoneTitle: t("휴대폰: 한 장씩 넘기는 브리핑", "Phone: the briefing, one card at a time"),
    phone: [
      t("무거운 3D 지구본 대신 속보·경보를 글 목록으로 가볍게 봅니다.", "Alerts as a text list, instead of the heavy 3D globe."),
      t("알림을 허용하면 새 소식을 푸시로 받을 수 있어요.", "Allow notifications and new items can arrive as a push."),
      t("오늘 핵심 3장과 내 나라 화면에서 속보 뒤의 배경을 한 장씩 읽습니다. 자세히 볼 일은 데스크톱에서 이어서 보세요.", "Three key cards and your country screen let you read the background behind the alerts, one at a time. The close reading still happens on the desktop."),
    ],
    whoEyebrow: t("누가 쓰나", "Who it's for"),
    whoTitle1: t("처음 보는 사람도,", "Even on a first look,"),
    whoTitle2: t("기자처럼 원문까지 확인합니다.", "you check it like a reporter."),
    audiences: [
      {
        who: t("국제정세를 처음 파고드는 사람", "New to world affairs"),
        body: t(
          "낯선 나라 이름이 나와도, 그 땅을 누가 쥐고 있는지와 공격이 어디에 떨어졌는지를 한 화면에서 볼 수 있습니다.",
          "Even with an unfamiliar country, you can see who holds the ground and where an impact was reported, on one screen.",
        ),
      },
      {
        who: t("다음 일정을 챙겨 보는 사람", "Tracking the next official date"),
        body: t(
          "가까운 공식 일정부터 보고, 투표일이 없으면 법에 적힌 말만 확인합니다.",
          "The nearest official date first. If no polling day is set, only the legal wording.",
        ),
      },
      {
        who: t("기자·연구자처럼 원문까지 보는 사람", "Reading to the original, like a reporter"),
        body: t(
          "그 나라 공식 사이트의 헌법, 또는 헌법전이 없으면 기본법을 열어 일정 옆에서 읽습니다.",
          "The constitution on that country’s official site, or the basic law where there is no single constitution, read beside the dates.",
        ),
      },
    ],
    straitsEyebrow: t("해운 연재 · 첫 주제", "Shipping series · first topic"),
    straitsTitle: t("첫 연재는 바닷길입니다. 길목을 하나씩 넘겨 보세요.", "The first series is about sea lanes. Move through the passages one by one."),
    straitOpen: t("전선 안내 열기", "Open the front brief"),
    straits: [
      { slug: "strait-of-hormuz", name: t("호르무즈 해협", "Strait of Hormuz"), en: "STRAIT OF HORMUZ", stat: t("이란 앞바다. 다음 선거일은 아직 없음", "Off Iran. The next polling day is not set"), what: t("걸프 전선이 모이는 좁은 바다. 의회·대통령 선거를 2028년에 치른다는 말만 있습니다.", "The narrow water where the Gulf front gathers. Officials have only said the parliamentary and presidential votes fall in 2028.") },
      { slug: "bab-el-mandeb", name: t("바브엘만데브 해협", "Bab el-Mandeb"), en: "BAB EL-MANDEB", stat: t("후티가 홍해 입구를 압박", "The Houthis press the Red Sea gate"), what: t("홍해로 들어가는 입구. 예멘 전선이 이 바다까지 이어집니다.", "The gate into the Red Sea. Yemen’s front reaches this water.") },
      { slug: "suez-canal", name: t("수에즈 운하", "Suez Canal"), en: "SUEZ CANAL", stat: t("홍해 전선이 이어지는 운하", "The canal the Red Sea front runs into"), what: t("아시아와 유럽이 맞닿는 자리. 홍해에서 일어난 일이 그대로 올라옵니다.", "Where Asia and Europe meet. What happens in the Red Sea comes straight up.") },
      { slug: "strait-of-malacca", name: t("말라카 해협", "Strait of Malacca"), en: "STRAIT OF MALACCA", stat: t("동남아시아의 좁은 길목", "The narrow passage of Southeast Asia"), what: t("말레이시아·인도네시아·싱가포르가 맞닿고, 동아시아 전선으로 이어집니다.", "Malaysia, Indonesia, and Singapore meet here, on the way to the East Asian fronts.") },
      { slug: "taiwan-strait", name: t("대만해협", "Taiwan Strait"), en: "TAIWAN STRAIT", stat: t("지방선거 2026년 11월 28일 지남", "Local elections held 28 November 2026"), what: t("대만과 중국이 맞닿은 바다. 다음 대통령 선거의 날은 아직 공고되지 않았습니다.", "The water between Taiwan and China. A presidential polling day has not been announced.") },
      { slug: "turkish-straits", name: t("튀르키예 해협", "Turkish Straits"), en: "BOSPORUS · DARDANELLES", stat: t("법령상 선거일 2028년 5월 7일", "The statutory election day is 7 May 2028"), what: t("흑해 전쟁과 지중해를 잇는 길. 조기 선거를 정하지 않으면 그 일요일입니다.", "The link between the Black Sea war and the Mediterranean. That Sunday holds unless an early election is called.") },
    ],
    nameEyebrow: t("서비스 소개", "About"),
    nameTitle: t("속보를 받고, 원문으로 확인합니다.", "Get the alert. Check the original."),
    nameSub: t(`${BRAND_NAME.ko} · ${BRAND_MOTIF.ko}`, `${BRAND_NAME.en} · ${BRAND_MOTIF.en.toLowerCase()}`),
    name1: t(
      "속보가 들어오면 출처와 위치를 함께 보여 줍니다.",
      "When an alert comes in, its source and location come with it.",
    ),
    name2: t(
      "그 속보가 어느 전선에 닿는지, 다음 공식 일정은 언제인지 이어서 살펴봅니다.",
      "Then which front it touches, and when the next official date falls.",
    ),
    name3: t(
      "무엇이 확인됐고 무엇이 아직 불분명한지, 원문과 함께 나란히 둡니다.",
      "What is confirmed and what is still unclear sit side by side, with the original text.",
    ),
    trustEyebrow: t("믿을 수 있나", "Can you trust it"),
    trustTitle1: t("비밀 자료는 없습니다.", "There is no secret material."),
    trustTitle2: t("공개 정보를 서로 맞춰 봅니다.", "Public sources are checked against each other."),
    trustBody: t(
      "전선 속보, 비행기 위치 신호, 위성, 각국 공식 글, 언론 보도처럼 공개된 정보를 한곳에 모으고 출처끼리 얼마나 맞는지 따져서 보여 줍니다. 데이터마다 어디서 왔고 어떤 한계가 있는지는 지구본 안 「데이터 출처」에서 확인할 수 있어요.",
      "Front-line alerts, aircraft signals, satellites, official texts, and press reports — public information, gathered in one place and weighed for how well the sources agree. Where each layer came from, and what it cannot say, is under Sources on the globe.",
    ),
    sources: [
      [t("각국 선거 공식 글", "Official election texts"), t("투표일·임기·당대회", "Polling days, terms, party congresses")],
      [t("각국 헌법 원문", "Constitutional texts"), t("그 나라 공식 사이트의 현행본", "The current text on that country’s official site")],
      ["Liveuamap", t("전선 속보·점령 지역", "Front-line alerts and occupied ground")],
      ["ADS-B", t("군용기 위치 신호", "Military aircraft signals")],
      ["NASA FIRMS", t("위성 화재·열 감지", "Satellite fire and heat detection")],
      [t("언론 보도", "Press reports"), t("떨어진 곳과 외교 움직임", "Reported impacts and diplomatic moves")],
    ] as Array<[string, string]>,
    badgeTitle: t("소식마다 붙는 확인 상태", "Confirmation status on each item"),
    /**
     * 배지 넷은 제품이 쓰는 판정 그대로다 — 이름도 설명도 `flashVerdict` 한 곳에서 온다.
     * 랜딩만 다른 말(탄탄함·교차확인·얇음·모으는 중)을 쓰면, 같은 소식을 두 개의 등급으로 읽는다.
     */
    badges: FLASH_VERDICTS.map((verdict) => ({
      tag: flashVerdictLabel(verdict, lang),
      cls: BADGE_CLASS[verdict],
      body: flashVerdictHint(verdict, lang),
    })),
    badgeFoot: `${flashVerdictNote(lang)} ${t(
      "근거가 적은 속보는 크게 띄우지 않습니다. 사라진 게 아니라, 읽기 전에 한 번 걸러 둔 거예요.",
      "Alerts with thin sourcing are not put up large. They are not gone — they were filtered before you had to read them.",
    )}`,
    faqEyebrow: t("자주 묻는 질문", "FAQ"),
    faq: [
      {
        q: t("돈을 내야 하나요?", "Do I have to pay?"),
        a: t(
          "지금은 베타 기간이라 가입 없이 바로 볼 수 있습니다. 정식 출시 후에는 알림 같은 일부 기능이 유료가 될 예정이며, 시작 전에 미리 알려 드립니다.",
          "Beta is open without an account. After launch, some tools such as alerts are expected to be paid. That will be said before it starts.",
        ),
      },
      {
        q: t("정말 정보기관 자료를 쓰나요?", "Does this really use intelligence-agency material?"),
        a: t(
          "아니요. 비밀 자료는 하나도 없습니다. 전선 속보, 비행기 위치 신호, 위성 화재 감지, 각국 공식 글, 언론 보도처럼 누구나 볼 수 있는 공개 정보를 모아 서로 맞춰 보여 줍니다. 정부·정보기관과도 관계가 없습니다.",
          "No. There is no classified material. Front-line alerts, aircraft signals, satellite fire detection, official texts, and press reports — public information, checked against itself. There is no relationship with a government or an intelligence service.",
        ),
      },
      {
        q: t("얼마나 자주 새로 바뀌나요?", "How often does it change?"),
        a: t(
          "출처마다 다릅니다. 비행기 위치와 전선 속보는 몇 분 단위로 바뀌고, 공식 일정은 그 나라 글이 새로 나올 때 고칩니다.",
          "It depends on the source. Aircraft positions and front-line alerts move on a scale of minutes. Official dates change when that country publishes a new text.",
        ),
      },
      {
        q: t("지난 선거는 왜 안 보이나요?", "Why is a past election missing?"),
        a: t(
          "날짜가 지나면 목록에서 빠집니다. 우크라이나 대통령 선거만, 새 날짜가 나오기 전까지 지난 날을 남겨 둡니다.",
          "A passed date leaves the list. Ukraine’s presidential election stays until a new date is set.",
        ),
      },
    ],
    ctaTitle1: t("속보 하나,", "One alert —"),
    ctaTitle2: t("직접 확인해 보세요.", "check it yourself."),
    ctaBody: t(
      "지구본을 열어서 눈에 띄는 점을 하나 눌러 보세요. 가입도 설치도 필요 없습니다.",
      "Open the globe and tap any dot. No account, no install.",
    ),
    footer: t(
      "공개 정보를 모아 보여 주는 서비스이며, 정부·정보기관과는 관계가 없습니다. 전선과 일정에 관한 최종 판단은 이용자에게 있습니다.",
      "A service that gathers public information. It has no relationship with a government or an intelligence service. The final reading of a front or a date stays with you.",
    ),
    curtainSoonNav: (pct: number) => (en ? `Opening soon ${pct}%` : `곧 열려요 ${pct}%`),
    curtainSoon: (pct: number) => (en ? `Opens as soon as it’s ready · ${pct}%` : `준비되면 바로 열려요 · ${pct}%`),
    curtainPct: (pct: number) => (en ? `Globe ${pct}%` : `지구본 ${pct}%`),
    curtainPrep: (pct: number) => (en ? `Open the globe · preparing ${pct}%` : `지구본 열기 · 준비 중 ${pct}%`),
    curtainAria: t(`${BRAND_NAME.ko} 소개`, `About ${BRAND_NAME.en}`),
  };
}
