/**
 * 교전국·당사자 군·무장세력(러시아·중국·이란/IRGC·후티·북한·이스라엘/헤즈볼라/하마스·우크라이나·쿠바·베네수엘라)의
 * 성명·발표를 「당사자/교전국 성명 · 독립 교차확인 대기」(`partyOnly` / `unverified_claim`)로 가른다.
 *
 * 원칙 — 1000% 사실주의
 *  - 이 기관·매체가 낸 문서는 그 자체로는 사실의 확인이 아니다. 어느 쪽이 말했는지(당사자)만 말한다.
 *  - 독립 Tier 1 매체의 교차 보도나 물리 센서(위성 열점·공습경보·UKMTO 등)의 교차확인이 붙기 전에는
 *    사건 판정 배지를 `confirmed`(확인)로 올리지 않는다.
 *  - 좌표는 명시된 지명을 검증된 지명 사전(`geo/gazetteer.ts`)에서 찾았을 때만 쓴다. 추측 좌표는 만들지 않는다.
 *    나라 이름만 있는 성명은 좌표가 없다(사전이 국가 중심 좌표를 내놓지 않는다).
 *  - 지구본 위 표시는 기존 폭발 파동 함수(`lib/shockwave`)를 색만 적색(`#dc2626` / `#ef4444`)으로 바꿔 쓴다.
 */

import { matchGazetteerAll, MARITIME_PLACE_IDS } from "@/lib/geo/gazetteer";
import { shockwaveFramesColored, type ShockwaveRing } from "@/lib/shockwave";

/** 판정 코드 — 화면·API·테스트가 함께 쓰는 말 */
export const PARTY_ONLY_CODE = "unverified_claim" as const;

/** 화면에 적는 라벨. 어느 언어 화면에서도 같은 뜻을 쓴다 */
export const PARTY_ONLY_LABEL = {
  ko: "당사자/교전국 성명 · 독립 교차확인 대기",
  en: "Party/belligerent statement · awaiting independent verification",
} as const;

/** 적색 폭발 파동 색 — 기존 파동과 같은 계산, 색만 시뻘겋게 */
export const PARTY_PULSE_INNER_COLOR = "#dc2626";
export const PARTY_PULSE_OUTER_COLOR = "#ef4444";

export type PartySide =
  | "russia"
  | "china"
  | "iran"
  | "houthi"
  | "yemen-gov"
  | "dprk"
  | "israel"
  | "hezbollah"
  | "hamas"
  | "ukraine"
  | "cuba"
  | "venezuela";

export type PartySideMeta = {
  side: PartySide;
  ko: string;
  en: string;
};

export const PARTY_SIDES: Readonly<Record<PartySide, PartySideMeta>> = {
  russia: { side: "russia", ko: "러시아", en: "Russia" },
  china: { side: "china", ko: "중국", en: "China" },
  iran: { side: "iran", ko: "이란·IRGC", en: "Iran · IRGC" },
  houthi: { side: "houthi", ko: "예멘 후티(안사르 알라)", en: "Yemen's Houthis (Ansar Allah)" },
  "yemen-gov": { side: "yemen-gov", ko: "예멘 정부군", en: "Yemeni government forces" },
  dprk: { side: "dprk", ko: "북한", en: "North Korea" },
  israel: { side: "israel", ko: "이스라엘(IDF)", en: "Israel (IDF)" },
  hezbollah: { side: "hezbollah", ko: "헤즈볼라", en: "Hezbollah" },
  hamas: { side: "hamas", ko: "하마스", en: "Hamas" },
  ukraine: { side: "ukraine", ko: "우크라이나", en: "Ukraine" },
  cuba: { side: "cuba", ko: "쿠바", en: "Cuba" },
  venezuela: { side: "venezuela", ko: "베네수엘라", en: "Venezuela" },
};

export type PartyStatementInfo = {
  side: PartySide;
  sideKo: string;
  sideEn: string;
  /** 문서를 낸 기관·매체 */
  sourceKo: string;
  sourceEn: string;
  /** 그 나라 정부·군이 직접 낸 공식 사이트인가(아니면 국영·당 계열 매체 중계) */
  official: boolean;
  /** 판정 코드 — 언제나 unverified_claim */
  verdict: typeof PARTY_ONLY_CODE;
  label: { ko: string; en: string };
};

type HostRule = {
  host: string;
  side: PartySide;
  sourceKo: string;
  sourceEn: string;
  official: boolean;
};

/** 호스트(소문자, www 없음) 끝에 맞춘다. 더 구체적인 호스트를 먼저 둔다. */
const HOST_RULES: readonly HostRule[] = [
  // —— 러시아 ——
  { host: "mil.ru", side: "russia", sourceKo: "러시아 국방부", sourceEn: "Russian Ministry of Defence", official: true },
  { host: "mid.ru", side: "russia", sourceKo: "러시아 외무부", sourceEn: "Russian Ministry of Foreign Affairs", official: true },
  { host: "kremlin.ru", side: "russia", sourceKo: "크렘린(러시아 대통령실)", sourceEn: "The Kremlin", official: true },
  { host: "tass.com", side: "russia", sourceKo: "타스 통신(국영)", sourceEn: "TASS (Russian state news agency)", official: false },
  { host: "tass.ru", side: "russia", sourceKo: "타스 통신(국영)", sourceEn: "TASS (Russian state news agency)", official: false },
  { host: "ria.ru", side: "russia", sourceKo: "리아노보시티(국영)", sourceEn: "RIA Novosti (state-owned)", official: false },
  { host: "rian.ru", side: "russia", sourceKo: "리아노보시티(국영)", sourceEn: "RIA Novosti (state-owned)", official: false },
  { host: "sputnikglobe.com", side: "russia", sourceKo: "스푸트니크(국영)", sourceEn: "Sputnik (state-owned)", official: false },
  { host: "sputniknews.com", side: "russia", sourceKo: "스푸트니크(국영)", sourceEn: "Sputnik (state-owned)", official: false },
  { host: "tvzvezda.ru", side: "russia", sourceKo: "즈베즈다 TV(국방부 채널)", sourceEn: "Zvezda TV (Russian Defence Ministry channel)", official: false },
  { host: "rg.ru", side: "russia", sourceKo: "로시스카야 가제타(정부 기관지)", sourceEn: "Rossiyskaya Gazeta (Russian government newspaper)", official: false },
  // —— 중국 ——
  { host: "mod.gov.cn", side: "china", sourceKo: "중국 국방부", sourceEn: "China Ministry of National Defense", official: true },
  { host: "mfa.gov.cn", side: "china", sourceKo: "중국 외교부", sourceEn: "China Ministry of Foreign Affairs", official: true },
  { host: "fmprc.gov.cn", side: "china", sourceKo: "중국 외교부", sourceEn: "China Ministry of Foreign Affairs", official: true },
  { host: "mofcom.gov.cn", side: "china", sourceKo: "중국 상무부", sourceEn: "China Ministry of Commerce", official: true },
  { host: "globaltimes.cn", side: "china", sourceKo: "글로벌타임스(당 관영)", sourceEn: "Global Times (CCP-affiliated)", official: false },
  { host: "cgtn.com", side: "china", sourceKo: "CGTN(중국 국영방송)", sourceEn: "CGTN (Chinese state broadcaster)", official: false },
  { host: "xinhuanet.com", side: "china", sourceKo: "신화통신(국영)", sourceEn: "Xinhua (state news agency)", official: false },
  { host: "news.cn", side: "china", sourceKo: "신화통신(국영)", sourceEn: "Xinhua (state news agency)", official: false },
  { host: "people.com.cn", side: "china", sourceKo: "인민일보", sourceEn: "People's Daily", official: false },
  { host: "peopledaily.com.cn", side: "china", sourceKo: "인민일보", sourceEn: "People's Daily", official: false },
  { host: "chinadaily.com.cn", side: "china", sourceKo: "차이나데일리", sourceEn: "China Daily", official: false },
  { host: "cctv.com", side: "china", sourceKo: "CCTV(중국 국영방송)", sourceEn: "CCTV (Chinese state broadcaster)", official: false },
  { host: "cctv.cn", side: "china", sourceKo: "CCTV(중국 국영방송)", sourceEn: "CCTV (Chinese state broadcaster)", official: false },
  { host: "ecns.cn", side: "china", sourceKo: "중국신문사(中新社·국영)", sourceEn: "China News Service (state-owned)", official: false },
  { host: "chinanews.com.cn", side: "china", sourceKo: "중국신문망(中新网)", sourceEn: "China News Service (Chinanews)", official: false },
  { host: "chinanews.com", side: "china", sourceKo: "중국신문망(中新网)", sourceEn: "China News Service (Chinanews)", official: false },
  { host: "81.cn", side: "china", sourceKo: "중국군망(81.cn·인민해방군 공식)", sourceEn: "China Military Online (PLA official)", official: true },
  // —— 이란·IRGC ——
  { host: "irna.ir", side: "iran", sourceKo: "이란 국영 IRNA 통신", sourceEn: "IRNA (Iranian state news agency)", official: false },
  { host: "isna.ir", side: "iran", sourceKo: "이란 학생통신 ISNA", sourceEn: "ISNA (Iranian Students' News Agency)", official: false },
  { host: "tasnimnews.com", side: "iran", sourceKo: "타스님 통신(IRGC 계열)", sourceEn: "Tasnim News Agency (IRGC-affiliated)", official: false },
  { host: "farsnews.ir", side: "iran", sourceKo: "파르스 통신(IRGC 계열)", sourceEn: "Fars News Agency (IRGC-affiliated)", official: false },
  { host: "mehrnews.com", side: "iran", sourceKo: "메흐르 통신(국영)", sourceEn: "Mehr News Agency (state-linked)", official: false },
  { host: "presstv.ir", side: "iran", sourceKo: "프레스TV(국영)", sourceEn: "Press TV (Iranian state broadcaster)", official: false },
  { host: "sepahnews.com", side: "iran", sourceKo: "세파 뉴스(IRGC 공식)", sourceEn: "Sepah News (IRGC official)", official: true },
  { host: "sepahnews.ir", side: "iran", sourceKo: "세파 뉴스(IRGC 공식)", sourceEn: "Sepah News (IRGC official)", official: true },
  { host: "president.ir", side: "iran", sourceKo: "이란 대통령실", sourceEn: "Office of the President of Iran", official: true },
  { host: "mfa.ir", side: "iran", sourceKo: "이란 외무부", sourceEn: "Iran Ministry of Foreign Affairs", official: true },
  { host: "khamenei.ir", side: "iran", sourceKo: "이란 최고지도자 사무소", sourceEn: "Office of the Supreme Leader of Iran", official: true },
  // —— 예멘 후티(안사르 알라) ——
  { host: "saba.ye", side: "houthi", sourceKo: "예멘 사바 통신(후티 측)", sourceEn: "SABA (Houthi-run Yemeni news agency)", official: false },
  { host: "sabanews.net", side: "houthi", sourceKo: "예멘 사바 통신(후티 측)", sourceEn: "SABA (Houthi-run Yemeni news agency)", official: false },
  { host: "almasirah.net", side: "houthi", sourceKo: "알마시라(후티 계열)", sourceEn: "Al-Masirah (Houthi-affiliated)", official: false },
  // —— 예멘 정부군 ——
  { host: "26sepnews.net", side: "yemen-gov", sourceKo: "예멘 정부군 26 September", sourceEn: "26 September (Yemeni government forces)", official: false },
  // —— 북한 ——
  { host: "kcna.kp", side: "dprk", sourceKo: "조선중앙통신(KCNA)", sourceEn: "KCNA (Korean Central News Agency)", official: true },
  { host: "kcna.co.jp", side: "dprk", sourceKo: "조선중앙통신(KCNA)", sourceEn: "KCNA (Korean Central News Agency)", official: true },
  { host: "rodong.rep.kp", side: "dprk", sourceKo: "로동신문", sourceEn: "Rodong Sinmun", official: true },
  { host: "mfa.gov.kp", side: "dprk", sourceKo: "북한 외무성", sourceEn: "DPRK Ministry of Foreign Affairs", official: true },
  { host: "uriminzokkiri.com", side: "dprk", sourceKo: "우리민족끼리", sourceEn: "Uriminzokkiri", official: false },
  { host: "korea-dpr.com", side: "dprk", sourceKo: "조선민주주의인민공화국 위원회", sourceEn: "DPRK Committee", official: true },
  { host: "naenara.com.kp", side: "dprk", sourceKo: "내나라", sourceEn: "Naenara", official: true },
  // —— 이스라엘(IDF) ——
  { host: "idf.il", side: "israel", sourceKo: "이스라엘 방위군(IDF)", sourceEn: "Israel Defense Forces (IDF)", official: true },
  { host: "mod.gov.il", side: "israel", sourceKo: "이스라엘 국방부", sourceEn: "Israel Ministry of Defense", official: true },
  { host: "mfa.gov.il", side: "israel", sourceKo: "이스라엘 외무부", sourceEn: "Israel Ministry of Foreign Affairs", official: true },
  { host: "gov.il", side: "israel", sourceKo: "이스라엘 정부", sourceEn: "Government of Israel", official: true },
  // —— 헤즈볼라 ——
  { host: "almanar.com.lb", side: "hezbollah", sourceKo: "알마나르(헤즈볼라 계열)", sourceEn: "Al-Manar (Hezbollah-affiliated)", official: false },
  // —— 하마스 ——
  { host: "palinfo.com", side: "hamas", sourceKo: "팔레스타인 인포메이션 센터(하마스 계열)", sourceEn: "Palestine Information Center (Hamas-affiliated)", official: false },
  { host: "alqassam.ps", side: "hamas", sourceKo: "알카삼 여단(하마스 무장조직)", sourceEn: "Al-Qassam Brigades (Hamas armed wing)", official: false },
  { host: "hamas.ps", side: "hamas", sourceKo: "하마스", sourceEn: "Hamas", official: false },
  // —— 우크라이나 ——
  { host: "mod.gov.ua", side: "ukraine", sourceKo: "우크라이나 국방부", sourceEn: "Ministry of Defence of Ukraine", official: true },
  { host: "mil.gov.ua", side: "ukraine", sourceKo: "우크라이나 국방부", sourceEn: "Ministry of Defence of Ukraine", official: true },
  { host: "armyinform.com.ua", side: "ukraine", sourceKo: "아미인폼(국방부 통신)", sourceEn: "ArmyInform (Ukrainian MoD news agency)", official: false },
  { host: "president.gov.ua", side: "ukraine", sourceKo: "우크라이나 대통령실", sourceEn: "Office of the President of Ukraine", official: true },
  { host: "mfa.gov.ua", side: "ukraine", sourceKo: "우크라이나 외무부", sourceEn: "Ministry of Foreign Affairs of Ukraine", official: true },
  { host: "ukrinform.net", side: "ukraine", sourceKo: "우크리인폼(국영 통신)", sourceEn: "Ukrinform (state news agency)", official: false },
  { host: "ukrinform.ua", side: "ukraine", sourceKo: "우크리인폼(국영 통신)", sourceEn: "Ukrinform (state news agency)", official: false },
  { host: "gur.gov.ua", side: "ukraine", sourceKo: "우크라이나 국방정보총국(GUR)", sourceEn: "Defence Intelligence of Ukraine (GUR)", official: true },
  { host: "ssu.gov.ua", side: "ukraine", sourceKo: "우크라이나 보안국(SBU)", sourceEn: "Security Service of Ukraine (SBU)", official: true },
  // —— 쿠바 ——
  { host: "cubadebate.cu", side: "cuba", sourceKo: "쿠바데바테(국영 매체)", sourceEn: "Cubadebate (Cuban state media)", official: false },
  { host: "plenglish.com", side: "cuba", sourceKo: "프렌사 라티나(국영 통신)", sourceEn: "Prensa Latina (Cuban state news agency)", official: false },
  { host: "granma.cu", side: "cuba", sourceKo: "그란마(공산당 기관지)", sourceEn: "Granma (Communist Party newspaper)", official: false },
  { host: "radiohc.cu", side: "cuba", sourceKo: "라디오 아바나 쿠바(국영)", sourceEn: "Radio Havana Cuba (state radio)", official: false },
  { host: "cubaminrex.cu", side: "cuba", sourceKo: "쿠바 외무부", sourceEn: "Cuba Ministry of Foreign Affairs", official: true },
  { host: "minrex.gob.cu", side: "cuba", sourceKo: "쿠바 외무부", sourceEn: "Cuba Ministry of Foreign Affairs", official: true },
  // —— 베네수엘라 ——
  { host: "mppre.gob.ve", side: "venezuela", sourceKo: "베네수엘라 외무부", sourceEn: "Venezuela Ministry of People's Power for Foreign Affairs", official: true },
  { host: "vtv.gob.ve", side: "venezuela", sourceKo: "베네수엘라 국영 TV(VTV)", sourceEn: "Venezuelan state television (VTV)", official: false },
  { host: "avn.info.ve", side: "venezuela", sourceKo: "베네수엘라 국영통신 AVN", sourceEn: "AVN (Venezuelan state news agency)", official: false },
  { host: "telesurtv.net", side: "venezuela", sourceKo: "텔레수르(베네수엘라 정부 지원)", sourceEn: "teleSUR (Venezuela-backed)", official: false },
  { host: "defensa.gob.ve", side: "venezuela", sourceKo: "베네수엘라 국방부", sourceEn: "Venezuela Ministry of Defense", official: true },
];

export type PartyStatementDocInput = {
  url?: string | null;
  issuerId?: string | null;
  feed?: string | null;
  agency?: string | null;
};

/** 텔레그램 공개 채널(t.me/s/<channel> 의 게시물 주소 t.me/<channel>/<id>) — 공식 채널만 */
const TELEGRAM_CHANNEL_RULES: Readonly<Record<string, HostRule>> = {
  mod_russia: { host: "t.me", side: "russia", sourceKo: "러시아 국방부 텔레그램", sourceEn: "Russian Ministry of Defence (Telegram)", official: true },
  mid_russia: { host: "t.me", side: "russia", sourceKo: "러시아 외무부 텔레그램", sourceEn: "Russian Ministry of Foreign Affairs (Telegram)", official: true },
  tass_agency: { host: "t.me", side: "russia", sourceKo: "타스 통신 텔레그램", sourceEn: "TASS (Telegram)", official: false },
  rian_ru: { host: "t.me", side: "russia", sourceKo: "리아노보시티 텔레그램", sourceEn: "RIA Novosti (Telegram)", official: false },
};

function hostOf(url: string | null | undefined): string {
  try {
    return new URL((url ?? "").trim()).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/**
 * 주소(호스트)로 당사자·교전국 문서인지 가른다. 호스트가 규칙에 없으면 null이다 — 모르는 곳을 당사자로 찍지 않는다.
 * 텔레그램(t.me/<channel>/<id>)은 공식 채널 이름(mod_russia·MID_Russia…)을 아는 경우에만 당사자로 본다.
 */
export function partyStatementOf(doc: PartyStatementDocInput | null | undefined): PartyStatementInfo | null {
  if (!doc) return null;
  const host = hostOf(doc.url);
  if (!host) return null;
  if (host === "t.me" || host === "telegram.me") {
    let channel = "";
    try {
      channel = new URL(doc.url!).pathname.split("/").filter(Boolean)[0]?.toLowerCase() ?? "";
    } catch {
      channel = "";
    }
    const tg = TELEGRAM_CHANNEL_RULES[channel];
    if (!tg) return null;
    const side = PARTY_SIDES[tg.side];
    return {
      side: tg.side,
      sideKo: side.ko,
      sideEn: side.en,
      sourceKo: tg.sourceKo,
      sourceEn: tg.sourceEn,
      official: tg.official,
      verdict: PARTY_ONLY_CODE,
      label: PARTY_ONLY_LABEL,
    };
  }
  for (const rule of HOST_RULES) {
    if (host === rule.host || host.endsWith(`.${rule.host}`)) {
      const side = PARTY_SIDES[rule.side];
      return {
        side: rule.side,
        sideKo: side.ko,
        sideEn: side.en,
        sourceKo: rule.sourceKo,
        sourceEn: rule.sourceEn,
        official: rule.official,
        verdict: PARTY_ONLY_CODE,
        label: PARTY_ONLY_LABEL,
      };
    }
  }
  return null;
}

export function isPartyStatementDoc(doc: PartyStatementDocInput | null | undefined): boolean {
  return partyStatementOf(doc) !== null;
}

/** 당사자·교전국 문서가 모두 이 상태인지 — 하나라도 독립 기관 문서가 섞이면 false */
export function partyOnlyDocs(docs: readonly PartyStatementDocInput[]): boolean {
  return docs.length > 0 && docs.every((d) => isPartyStatementDoc(d));
}

/**
 * 당사자 피드(국영·당 계열 매체 중계 포함)에서 남길 글인지 — 군사·외교·성명·대변인 브리핑 관련 낱말이 있을 때만.
 * 스포츠·연예·문화·날씨 같은 일상 기사는 걸러 낸다.
 */
const PARTY_RELEVANCE_RES: readonly RegExp[] = [
  /\b(attack|attacks|strikes?|struck|missiles?|ballistic|cruise|rockets?|drones?|uav|unmanned|air ?defen[cs]e|defen[cs]e ministry|ministry of defen[cs]e|foreign ministry|foreign minister|military|armed forces|army|navy|fleet|warships?|submarines?|destroyer|frigate|carrier|bomber|fighter jets?|warplanes?|aircraft|air force|exercises?|drills?|live-fire|frontline|front line|shelling|artillery|offensive|captured|liberated|ceasefire|truce|nuclear|denuclear|irgc|revolutionary guards?|sanctions?|ultimatum|statement|spokes(?:man|person|woman)|briefing|press conference|intercept(?:ed|s)?|destroyed|sabotage|provocation|border|maritime|blockade|seized|tankers?|vessels?|combat|troops|deployment|deployed|sorties?|airstrikes?|air strikes?|air raids?|airspace|no-fly|territorial|sovereignty|hypersonic|test-fired|launch(?:ed|es)?|mobiliz|martial law|hostages?|pows?|annex|warns?|warned|warning|treaty|ratified|ratification|plenary|central committee|delegation|bilateral|summit|accord|memorandum|resolution|live-fire|salvo|garrison|outpost|incursion|satellite|aerospace)\b/i,
  /(удар|ракет|дрон|бпла|пво|противовоздушн|миноборон|военн|флот|корабл|учени|полигон|фронт|обстрел|артиллер|контрнаступлен|наступлени[ея] (?:вс|войск|сил|врага|противника|украинск|российск)|перехват|ядерн|санкц|заявлен|брифинг|предупрежд|провокац|границ|вмф|вкс|авиац|беспилотн|уничтож|сбит|штаб|спикер|пресс-секрет|совбез|путин|лавров|захарова|песков|операц|боевик|боеприпас|пораз|атак|штурм|позиц|мобилиз|переговор|договор|оборон|мид(?![а-яё])|дипломат|посол|саммит|делегац|соглашени|брифинг)/i,
  /(导弹|火箭|无人机|国防部|国防|军队|解放军|演习|演训|实弹|海警|海军|空军|陆军|火箭军|战区|军委|打击|拦截|制裁|发言人|发布会|例行记者会|例行新闻|记者会|警告|台湾|南海|钓鱼岛|仁爱礁|黄岩岛|军演|巡航|战备|边境|停火|核|开火|射击|轰炸|航母|护卫舰|驱逐舰|登陆舰|侵犯|驱离|外交|声明|谈判|协议|主权|领海|空域|峰会|访问|联合)/,
  /(موشک|پهپاد|سپاه|ارتش|حمله|دفاع|وزارت دفاع|رزمایش|تحریم|سخنگو|نشست خبری|هواپیما|ناو|شناور|پدافند|انفجار|مذاکره|توافق|آمریکا|اسرائیل|غزه|لبنان|یمن|تنش|بحران|گفتگو|بیانیه|اقدام|پاسخ|تهدید|منطقه|دریا|تنگه|نیرو|نیروهای مسلح|رئیس‌جمهور|وزیر|دیدار|سفر)/,
  /(удар|ракет|дрон|бпла|ппо|міноборон|військ|фронт|контрнаступ|наступальн|наступ(?![а-яіїєґ])|обстр|артилер|перехоп|збит|ядерн|санкц|заява|речник|брифинг|кордон|вмс|повітрян|розвідк|штаб|окупант|ворог|атак|штурм|позиц|безпілотн|операц|оборон|підрозділ|зброя|переговор|договір|територ)/i,
  /(ataque|misil|dron|defensa|ej[ée]rcito|militar|armada|maniobra|sancio|vocero|comunicado|explosi|frontera|bloqueo|buque|avi[oó]n|guerra|conflicto|declaraci|rechaz|condena|denuncia|operaci|combate|tropas|armas|seguridad|soberan|territorio|reuni[oó]n|acuerdo)/i,
  /(هجوم|هجمات|صاروخ|طيران|مسير|مسيرة|الدفاع|الجيش|القوات المسلحة|مناور|عقوبات|الناطق|بيان|معركة|جبهة|استهداف|العدوان|مليشيا|الحوثي|تحرير|عملية|قصف|مدفعية|اشتباك|جندي|جنود|قتلى|جرحى|اسير|أسرى|حدود|سلاح|أسلحة|صاروخي|طائرة|طيران مسير)/,
];

const PARTY_NOISE_RE =
  /\b(sports?|football|soccer|olympiad|olympic|tennis|basketball|cricket|hockey|festival|concert|box office|horoscope|recipe|celebrity|weather forecast|lottery|cinema|coupe|league|tournament|championship|striker|goalkeeper|playoffs?)\b|(спорт|футбол|олимп|теннис|хоккей|фестивал|концерт|гороскоп|рецепт|погода|кино|звёзд|чемпионат|турнир|матч)|(体育|足球|奥运|网球|篮球|演唱会|音乐节|票房|星座|食谱|天气预报|彩票|电影|春晚|联赛)/i;

export function isPartyStatementRelevant(title: string, summary = ""): boolean {
  const text = `${title} ${summary}`.trim();
  if (!text) return false;
  if (PARTY_NOISE_RE.test(text)) return false;
  return PARTY_RELEVANCE_RES.some((re) => re.test(text));
}

export type PartyStatementLocation = {
  placeId: string;
  placeKo: string;
  placeEn: string;
  lat: number;
  lng: number;
  precision: "city" | "region";
};

/**
 * 성명 제목·요약에 **명시된** 해역·기지·도시 이름만 검증된 지명 사전에서 찾는다.
 * - 사전에 없거나 나라 이름뿐이면 null — 좌표를 지어내지 않는다.
 * - 해역(호르무즈·흑해·대만해협…) → 지역 → 도시 순으로 고른다.
 */
export function partyStatementLocation(text: string | null | undefined): PartyStatementLocation | null {
  const blob = (text ?? "").trim();
  if (!blob) return null;
  const hits = matchGazetteerAll(blob);
  if (hits.length === 0) return null;
  const rank = (id: string, precision: string): number => (MARITIME_PLACE_IDS.has(id) ? 0 : precision === "region" ? 1 : 2);
  const sorted = [...hits].sort((a, b) => rank(a.id, a.precision) - rank(b.id, b.precision));
  const hit = sorted[0]!;
  if (hit.precision !== "city" && hit.precision !== "region") return null;
  if (!Number.isFinite(hit.lat) || !Number.isFinite(hit.lng)) return null;
  return {
    placeId: hit.id,
    placeKo: hit.ko,
    placeEn: hit.en,
    lat: hit.lat,
    lng: hit.lng,
    precision: hit.precision,
  };
}

export type PartyStatementMarkerDoc = {
  id?: string;
  url?: string | null;
  issuerId?: string | null;
  feed?: string | null;
  agency?: string | null;
  title?: string | null;
  titleEn?: string | null;
  summary?: string | null;
  summaryEn?: string | null;
  publishedAt?: string | null;
  mediaUrl?: string | null;
  mediaType?: string | null;
};

export type PartyStatementMarker = {
  docId: string;
  title: string;
  url: string;
  side: PartySide;
  sideKo: string;
  sideEn: string;
  sourceKo: string;
  sourceEn: string;
  publishedAt: string | null;
  placeId: string;
  placeKo: string;
  placeEn: string;
  lat: number;
  lng: number;
  precision: "city" | "region";
  mediaUrl?: string;
  mediaType?: string;
};

/**
 * 지구본에 적색 파동으로 울릴 당사자 성명 — 제목·요약에 명시된 지명이 검증된 좌표로 잡히는 문서만.
 * 최신순으로 자르고(기본 12개), 같은 문서는 한 번만.
 */
export function partyStatementMarkersOf(
  docs: readonly PartyStatementMarkerDoc[],
  opts: { max?: number } = {},
): PartyStatementMarker[] {
  const max = opts.max ?? 12;
  const out: PartyStatementMarker[] = [];
  const seen = new Set<string>();
  for (const doc of docs) {
    const info = partyStatementOf(doc);
    if (!info) continue;
    const text = [doc.title, doc.titleEn, doc.summary, doc.summaryEn].filter((p): p is string => Boolean(p && p.trim())).join(". ");
    const loc = partyStatementLocation(text);
    if (!loc) continue;
    const key = doc.id ?? doc.url ?? `${doc.title ?? ""}|${loc.placeId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      docId: String(doc.id ?? doc.url ?? key),
      title: String(doc.title ?? ""),
      url: String(doc.url ?? ""),
      side: info.side,
      sideKo: info.sideKo,
      sideEn: info.sideEn,
      sourceKo: info.sourceKo,
      sourceEn: info.sourceEn,
      publishedAt: doc.publishedAt ?? null,
      placeId: loc.placeId,
      placeKo: loc.placeKo,
      placeEn: loc.placeEn,
      lat: loc.lat,
      lng: loc.lng,
      precision: loc.precision,
      ...(doc.mediaUrl ? { mediaUrl: doc.mediaUrl } : {}),
      ...(doc.mediaType ? { mediaType: doc.mediaType } : {}),
    });
  }
  out.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  return out.slice(0, max);
}

/**
 * 적색 폭발 파동 — 기존 속보 파동(`shockwaveFrames`)과 같은 계산을 색만 시뻘겋게 쓴다.
 * 저사양(ultraLite)·모션 줄이기에서는 부르는 쪽이 이 함수를 쓰지 않고 정적 마커만 남긴다.
 */
export function partyStatementPulseFrames(age: number): ShockwaveRing[] {
  return shockwaveFramesColored(age, PARTY_PULSE_INNER_COLOR, PARTY_PULSE_OUTER_COLOR);
}
