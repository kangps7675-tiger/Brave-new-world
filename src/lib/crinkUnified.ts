/**
 * CRINK 통합 교차감시 — 4국 OSINT 블록을 하나로 잇는 순수 계산.
 *
 * 하는 일
 *  - 4국 사이버 행위자(라자루스·김수키 / 볼트·솔트 타이푼·APT40 / 샌드웜·APT28·APT29 / APT33·APT34·CyberAv3ngers)를
 *    하나의 표로 묶고, 기사 문장에서 읽히면 공개 귀속 기관(CISA·FBI·DOJ·NCSC·Europol) 링크를 붙인다.
 *  - 4국 공조·균열(중러·북러·북중·이러·중이·브릭스)과 서방 접점(미중 핫라인·미러 종전·남북 대화·이란-사우디 정상화·이스라엘-이란)을
 *    외교 채널 카드(`crinkWatch`)와 대조한다.
 *  - OFAC SDN·UN 통합 제재 목록, IMF PortWatch 물동량, 0~5km 천층 지진을 함께 볼 축으로 놓는다.
 *
 * 지키는 것
 *  - 공개 귀속은 기관 발표 기준이며 확정 판결이 아니다. 문구에 "공개 귀속 기준"을 붙인다.
 *  - 목록 대조는 링크와 조건을 제시하지, 실제 목록에 등재됐다고 지어내지 않는다.
 */

import type { CrossBlock, CrossLang, UsgsQuakeRow } from "@/lib/dossierCrossVerify";
import { AI_CYBER_ATTRIBUTION_NOTE, classifyAiCyber, type AiCyberHit } from "@/lib/aiCyber";
import {
  CRINK_DIPLOMACY_CARDS,
  CRINK_WATCH_CARDS,
  type CrinkCountryId,
} from "@/data/crinkWatch";
import { intelVideosForSituationCard, type IntelVideo } from "@/data/intelVideos";

export type CrinkCyberActor = {
  id: string;
  country: CrinkCountryId;
  nameKo: string;
  nameEn: string;
  /** 기사에서 읽히는 별칭(소문자) */
  aliases: readonly string[];
  attributionKo: string;
  attributionEn: string;
  targetsKo: string;
  targetsEn: string;
  sources: readonly { label: string; url: string }[];
};

const CISA_ADVISORIES = {
  label: "CISA Cybersecurity Advisories",
  url: "https://www.cisa.gov/news-events/cybersecurity-advisories",
};
const FBI_CYBER = { label: "FBI Cyber", url: "https://www.fbi.gov/investigate/cyber" };
const DOJ_NSD = { label: "U.S. DOJ National Security Division", url: "https://www.justice.gov/nsd" };
const NCSC = { label: "UK NCSC", url: "https://www.ncsc.gov.uk/" };
const EUROPOL = { label: "Europol", url: "https://www.europol.europa.eu/" };
// AI 악용 사이버 작전 공개 보고 — 위협인텔·보안기업 평가이며 법원 판결·정부 확정 귀속과 구분한다
const MS_THREAT_INTEL_AI = {
  label: "Microsoft Threat Intelligence — ARTEX (2026-11-25)",
  url: "https://www.microsoft.com/en-us/security/blog/2026/11/25/what-defenders-need-to-know-artex-agentic-ai-framework-threat-actors-abuse/",
};
const MS_STORM_0940 = {
  label: "Microsoft — Storm-0940 ARTEX supply chain (2026-10-21)",
  url: "https://www.microsoft.com/en-us/security/blog/2026/10/21/storm-0940-uses-artex-agentic-ai-connectwise-supply-chain-compromise/",
};
const PROOFPOINT_TA419 = {
  label: "Proofpoint — China-aligned TA419 AI policy phishing (2026-10-01)",
  url: "https://www.proofpoint.com/us/blog/threat-insight/hallucinating-credibility-china-aligned-ta419-impersonates-its-way-us-ai-policy",
};

export const CRINK_CYBER_ACTORS: readonly CrinkCyberActor[] = [
  {
    id: "lazarus",
    country: "kp",
    nameKo: "라자루스·안다리엘",
    nameEn: "Lazarus / Andariel",
    aliases: ["lazarus", "andariel", "hidden cobra", "apt38", "bluenoroff", "trader traitor", "sapphire sleet", "unc1069", "라자루스", "안다리엘"],
    attributionKo: "공개 귀속: 북한 정찰총국 계열",
    attributionEn: "Public attribution: DPRK Reconnaissance General Bureau-linked",
    targetsKo: "암호화폐 거래소·국방·금융망",
    targetsEn: "Crypto exchanges, defense and finance",
    sources: [CISA_ADVISORIES, FBI_CYBER, DOJ_NSD],
  },
  {
    id: "kimsuky",
    country: "kp",
    nameKo: "김수키",
    nameEn: "Kimsuky",
    aliases: ["kimsuky", "thallium", "velvet chollima", "apt43", "김수키"],
    attributionKo: "공개 귀속: 북한 정찰총국 계열",
    attributionEn: "Public attribution: DPRK Reconnaissance General Bureau-linked",
    targetsKo: "정부·싱크탱크·학계·대사관",
    targetsEn: "Government, think tanks, academia and embassies",
    sources: [CISA_ADVISORIES, FBI_CYBER, NCSC],
  },
  {
    id: "volt-typhoon",
    country: "cn",
    nameKo: "볼트 타이푼",
    nameEn: "Volt Typhoon",
    aliases: ["volt typhoon", "bronze silhouette", "vanguard panda", "볼트 타이푼"],
    attributionKo: "공개 귀속: 중국 인민해방군 지원 조직",
    attributionEn: "Public attribution: PRC state-sponsored, PLA-linked",
    targetsKo: "전력·수도·통신·교통 등 기반 시설",
    targetsEn: "Energy, water, telecom and transportation infrastructure",
    sources: [CISA_ADVISORIES, FBI_CYBER, NCSC],
  },
  {
    id: "salt-typhoon",
    country: "cn",
    nameKo: "솔트 타이푼",
    nameEn: "Salt Typhoon",
    aliases: ["salt typhoon", "earth estries", "ghost emperor", "솔트 타이푼"],
    attributionKo: "공개 귀속: 중국 국가 지원 조직",
    attributionEn: "Public attribution: PRC state-sponsored",
    targetsKo: "통신사업자·감청 인프라·정부",
    targetsEn: "Telecom carriers, wiretap infrastructure and government",
    sources: [CISA_ADVISORIES, FBI_CYBER, DOJ_NSD],
  },
  {
    id: "apt40",
    country: "cn",
    nameKo: "APT40·레비아탄",
    nameEn: "APT40 / Leviathan",
    aliases: ["apt40", "apt 40", "leviathan", "temp.periscope", "kryptonite panda", "레비아탄"],
    attributionKo: "공개 귀속: 중국 국가안전부(MSS) 지원",
    attributionEn: "Public attribution: PRC Ministry of State Security-linked",
    targetsKo: "해운·방위산업·정부·연구기관",
    targetsEn: "Maritime, defense industry, government and research",
    sources: [CISA_ADVISORIES, DOJ_NSD, NCSC],
  },
  {
    id: "sandworm",
    country: "ru",
    nameKo: "샌드웜",
    nameEn: "Sandworm",
    aliases: ["sandworm", "apt44", "seashell blizzard", "voodoo bear", "샌드웜"],
    attributionKo: "공개 귀속: 러시아 총정보국(GRU) 계열",
    attributionEn: "Public attribution: Russian GRU-linked",
    targetsKo: "우크라이나·유럽 전력망·통신·운송",
    targetsEn: "Ukraine and European power, telecom and transport",
    sources: [CISA_ADVISORIES, NCSC, EUROPOL],
  },
  {
    id: "apt28",
    country: "ru",
    nameKo: "APT28·팬시 베어",
    nameEn: "APT28 / Fancy Bear",
    aliases: ["apt28", "apt 28", "fancy bear", "forest blizzard", "sofacy", "팬시 베어"],
    attributionKo: "공개 귀속: 러시아 총정보국(GRU) 계열",
    attributionEn: "Public attribution: Russian GRU-linked",
    targetsKo: "정부·군·정당·방위산업",
    targetsEn: "Governments, militaries, political parties and defense",
    sources: [CISA_ADVISORIES, DOJ_NSD, NCSC],
  },
  {
    id: "apt29",
    country: "ru",
    nameKo: "APT29·노벨리움",
    nameEn: "APT29 / Nobelium",
    aliases: ["apt29", "apt 29", "cozy bear", "nobelium", "midnight blizzard", "노벨리움"],
    attributionKo: "공개 귀속: 러시아 대외정보국(SVR) 계열",
    attributionEn: "Public attribution: Russian SVR-linked",
    targetsKo: "정부 공급망·클라우드·외교 기관",
    targetsEn: "Government supply chains, cloud providers and diplomacy",
    sources: [CISA_ADVISORIES, FBI_CYBER, NCSC],
  },
  {
    id: "apt33",
    country: "ir",
    nameKo: "APT33·일린",
    nameEn: "APT33 / Elfin",
    aliases: ["apt33", "apt 33", "elfin", "peach sandstorm", "refined kitten", "일린"],
    attributionKo: "공개 귀속: 이란 IRGC 계열(연구기관 추정 포함)",
    attributionEn: "Public attribution: IRGC-linked (includes research-group assessment)",
    targetsKo: "항공·에너지·방산",
    targetsEn: "Aviation, energy and defense",
    sources: [CISA_ADVISORIES, FBI_CYBER, EUROPOL],
  },
  {
    id: "apt34",
    country: "ir",
    nameKo: "APT34·오일리그",
    nameEn: "APT34 / OilRig",
    aliases: ["apt34", "apt 34", "oilrig", "helix kitten", "hazel sandstorm", "오일리그"],
    attributionKo: "공개 귀속: 이란 국가 지원 조직",
    attributionEn: "Public attribution: Iranian state-sponsored",
    targetsKo: "중동 정부·통신·금융",
    targetsEn: "Middle East governments, telecom and finance",
    sources: [CISA_ADVISORIES, FBI_CYBER, EUROPOL],
  },
  {
    id: "cyberav3ngers",
    country: "ir",
    nameKo: "사이버어벤저스",
    nameEn: "CyberAv3ngers",
    aliases: ["cyberav3ngers", "cyber avengers", "사이버어벤저스"],
    attributionKo: "공개 귀속: 이란 IRGC 계열(미 정부 권고)",
    attributionEn: "Public attribution: IRGC-affiliated per US advisory",
    targetsKo: "수도·에너지 PLC 등 산업제어장치",
    targetsEn: "Water and energy PLCs and industrial control systems",
    sources: [CISA_ADVISORIES, FBI_CYBER],
  },
  {
    id: "storm-0940",
    country: "cn",
    nameKo: "스톰-0940",
    nameEn: "Storm-0940",
    aliases: ["storm-0940", "storm 0940"],
    attributionKo: "공개 귀속: 중국 연계 국가 지원 행위자(마이크로소프트 평가)",
    attributionEn: "Public attribution: China-state-aligned per Microsoft assessment",
    targetsKo: "다국적 기업 공급망·클라우드",
    targetsEn: "Multinational supply chains and cloud environments",
    sources: [MS_STORM_0940, MS_THREAT_INTEL_AI],
  },
  {
    id: "ta419",
    country: "cn",
    nameKo: "TA419",
    nameEn: "TA419",
    aliases: ["ta419", "ta 419"],
    attributionKo: "공개 귀속: 중국 연계 첩보 행위자(프루프포인트 평가)",
    attributionEn: "Public attribution: China-aligned espionage actor per Proofpoint assessment",
    targetsKo: "미국 AI 정책 전문가·싱크탱크·대학·법무법인",
    targetsEn: "U.S. AI policy experts, think tanks, universities and law firms",
    sources: [PROOFPOINT_TA419],
  },
];

export type CrinkCyberHit = {
  actor: CrinkCyberActor;
  phrase: string;
};

export function classifyCrinkCyber(text: string | null | undefined): CrinkCyberHit | null {
  const low = (text ?? "").toLowerCase();
  if (!low) return null;
  let best: CrinkCyberHit | null = null;
  for (const actor of CRINK_CYBER_ACTORS) {
    for (const alias of actor.aliases) {
      if (!low.includes(alias)) continue;
      if (!best || alias.length > best.phrase.length) best = { actor, phrase: alias };
    }
  }
  return best;
}

const CYBER_GENERIC =
  /\b(cyber\s*attacks?|cyberattacks?|ransomware|malware|hack(?:er|ers|ed|ing)?|intrusion|breach(?:ed|es)?|data breach|cisa|fbi|ncsc|doj|indict(?:ed|ment)?|advisory|zero[- ]?day)\b|사이버|해킹|랜섬웨어|악성코드|권고|기소/i;

const SANCTIONS_RE =
  /\b(ofac|sdn|specifically designated nationals?|sanction(?:s|ed|ing)|designat(?:e|ed|ion)|entity list|export controls?|bis\b|un security council|1718 committee|arms embargo|price cap|shadow fleet)\b|제재|지정|수출통제|수출 통제|엔티티\s*리스트|안보리|그림자\s*유조선|가격\s*상한/i;

const CHOKEPOINT_ROWS: ReadonlyArray<{ id: string; re: RegExp; ko: string; en: string }> = [
  { id: "hormuz", re: /\bhormuz\b|호르무즈/i, ko: "호르무즈 해협", en: "Strait of Hormuz" },
  { id: "taiwan-strait", re: /taiwan strait|대만\s*해협/i, ko: "대만해협", en: "Taiwan Strait" },
  { id: "malacca", re: /malacca|말라카/i, ko: "말라카 해협", en: "Strait of Malacca" },
  { id: "red-sea", re: /red sea|bab el[- ]?mandeb|홍해|바브엘만데브/i, ko: "홍해·바브엘만데브", en: "Red Sea / Bab el-Mandeb" },
  { id: "suez", re: /\bsuez\b|수에즈/i, ko: "수에즈 운하", en: "Suez Canal" },
  { id: "baltic", re: /\bbaltic sea\b|발트해/i, ko: "발트해", en: "Baltic Sea" },
  { id: "black-sea", re: /\bblack sea\b|흑해/i, ko: "흑해", en: "Black Sea" },
];

const CRINK_COUNTRY_RE: ReadonlyArray<{ id: CrinkCountryId; re: RegExp; labelKo: string; labelEn: string }> = [
  { id: "kp", re: /\b(north korea\w*|dprk|pyongyang|kim jong[- ]?un|yongbyon|hwasong)\b|북한|평양|김정은|영변|화성-/i, labelKo: "북한", labelEn: "North Korea" },
  { id: "cn", re: /\b(china|chinese|beijing|pla\b|plaaf|plan\b|xi jinping|taiwan|smic|fujian)\b|중국|베이징|시진핑|대만|인민해방군/i, labelKo: "중국", labelEn: "China" },
  { id: "ru", re: /\b(russia\w*|kremlin|putin|moscow|ukraine|kaliningrad|novaya zemlya|plesetsk)\b|러시아|크렘린|푸틴|모스크바|우크라이나|칼리닌그라드/i, labelKo: "러시아", labelEn: "Russia" },
  { id: "ir", re: /\b(iran\w*|irgc|tehran|khamenei|pezeshkian|natanz|fordow|hormuz|kharg)\b|이란|테헤란|하메네이|나탄즈|포르도|호르무즈/i, labelKo: "이란", labelEn: "Iran" },
];

export function crinkCountryMentions(text: string | null | undefined): Array<{ id: CrinkCountryId; labelKo: string; labelEn: string }> {
  const t = text ?? "";
  return CRINK_COUNTRY_RE.filter((row) => row.re.test(t)).map((row) => ({ id: row.id, labelKo: row.labelKo, labelEn: row.labelEn }));
}

export function detectCrinkDiplomacy(text: string | null | undefined) {
  const low = (text ?? "").toLowerCase();
  if (!low) return [];
  return CRINK_DIPLOMACY_CARDS.filter((card) => card.keywords.some((kw) => low.includes(kw.toLowerCase())));
}

/** IMF PortWatch에서 물동량을 대조할 만한 해협·해역 */
export function detectCrinkChokepoint(text: string | null | undefined) {
  const t = text ?? "";
  return CHOKEPOINT_ROWS.find((row) => row.re.test(t)) ?? null;
}

/** 감시 카드 반경 안(기본 150km)에서 이 사건이 걸리는 카드 */
export function crinkCardsNear(lat: number | null | undefined, lng: number | null | undefined, radiusKm = 150) {
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];
  const out: Array<{ card: (typeof CRINK_WATCH_CARDS)[number]; km: number }> = [];
  for (const card of CRINK_WATCH_CARDS) {
    const km = haversine(lat, lng, card.lat, card.lng);
    if (km <= Math.max(radiusKm, card.quakeKm ?? 0)) out.push({ card, km });
  }
  return out.sort((a, b) => a.km - b.km);
}

function haversine(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371.0088;
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

export type CrinkUnifiedAxisId = "crinkBloc" | "cyber" | "sanctions" | "shipping" | "crinkQuake";

export type CrinkUnifiedAxis = {
  id: CrinkUnifiedAxisId;
  state: "hit" | "clear" | "unknown";
  detail: { ko: string; en: string };
  href: string | null;
  raw: string | null;
  at: number | null;
};

export type CrinkUnifiedWatch = {
  label: { ko: string; en: string };
  headline: { ko: string; en: string };
  detail: { ko: string; en: string };
  tone: "alert" | "steady" | "muted" | "plain";
  axes: CrinkUnifiedAxis[];
  cyber: CrinkCyberHit | null;
  /** AI 악용 사이버 해킹 신호 — 공개 보안기관·위협인텔 평가 기준(AI_CYBER_ATTRIBUTION_NOTE) */
  aiCyber: AiCyberHit | null;
  /** 0~5km 천층 지진이 감시 반경 안에 있으면 그 카드 이름 */
  quakeCards: string[];
  /** 이 사건 문장·좌표에 걸린 상황실 카드들에 붙은 공식/퍼블릭 도메인 영상 */
  videos: IntelVideo[];
};

export type CrinkVideoLink = {
  id: string;
  title: { ko: string; en: string };
  org: string;
  sourceUrl: string;
  kind: IntelVideo["kind"];
};

const OFAC_SEARCH = "https://sanctionssearch.ofac.treas.gov/";
const PORTWATCH = "https://portwatch.imf.org/";

/**
 * CRINK 통합 교차감시 블록. 걸리는 축이 하나도 없으면 null.
 * `quakes`를 주면 감시 카드 반경 안 0~5km 천층 지진도 같은 블록에 적는다.
 */
export function buildCrinkUnifiedWatch(args: {
  text: string;
  lat?: number | null;
  lng?: number | null;
  quakes?: readonly UsgsQuakeRow[] | null;
  now?: number;
}): CrinkUnifiedWatch | null {
  const text = args.text ?? "";
  const countries = crinkCountryMentions(text);
  const diplomacy = detectCrinkDiplomacy(text);
  const cyberHit = classifyCrinkCyber(text);
  const aiCyber = classifyAiCyber(text);
  const genericCyber = CYBER_GENERIC.test(text);
  const sanctions = SANCTIONS_RE.test(text);
  const choke = detectCrinkChokepoint(text);
  const near = crinkCardsNear(args.lat, args.lng, 150);
  const shallowQuakeCards: string[] = [];
  if (args.quakes && near.length > 0) {
    for (const { card } of near) {
      const qk = card.quakeKm;
      if (!qk) continue;
      const hit = args.quakes.some((q) => {
        if (q.depthKm == null || q.depthKm > 5) return false;
        if (q.mag != null && q.mag < 2) return false;
        return haversine(card.lat, card.lng, q.lat, q.lng) <= qk;
      });
      if (hit) shallowQuakeCards.push(card.titleKo);
    }
  }

  const anyHit =
    countries.length >= 2 ||
    diplomacy.length > 0 ||
    cyberHit != null ||
    aiCyber != null ||
    genericCyber ||
    sanctions ||
    choke != null ||
    near.length > 0 ||
    shallowQuakeCards.length > 0;
  if (!anyHit) return null;
  // 한 나라만 언급한 평범한 기사에는 통합 블록을 달지 않는다(그 나라 특화 블록이 이미 맡는다).
  const crossCutting =
    countries.length >= 2 ||
    diplomacy.length > 0 ||
    cyberHit != null ||
    aiCyber != null ||
    (genericCyber && countries.length >= 1) ||
    (sanctions && countries.length >= 1) ||
    choke != null ||
    shallowQuakeCards.length > 0 ||
    near.some((n) => n.card.kind === "sabotage" || n.card.kind === "nuclear");
  if (!crossCutting) return null;

  const axes: CrinkUnifiedAxis[] = [];

  // 1) 4국 공조·균열
  if (countries.length >= 1 || diplomacy.length > 0) {
    const namesKo = countries.map((c) => c.labelKo).join("·");
    const namesEn = countries.map((c) => c.labelEn).join(", ");
    const dip = diplomacy[0];
    const state = countries.length >= 2 || diplomacy.length > 0 ? "hit" : "unknown";
    axes.push({
      id: "crinkBloc",
      state,
      detail: dip
        ? {
            ko: `${dip.tieKo} 채널(${dip.titleKo})과 맞물립니다. 공조·균열 어느 쪽인지는 상대 발표와 후속 조치로 확인합니다.`,
            en: `Lines up with the ${dip.tieEn} channel (${dip.titleEn}). Whether it is alignment or friction needs statements and follow-up.`,
          }
        : {
            ko: `4국 가운데 ${namesKo} 언급. 한 나라 단독인지 공동 발표·합동 훈련·정상회담인지 구분해서 봅니다.`,
            en: `${namesEn || "One state"} mentioned among the four. Check whether it is unilateral or a joint statement, drill or summit.`,
          },
      href: null,
      raw: countries.map((c) => c.id).join(",") || null,
      at: null,
    });
  }

  // 2) 사이버 — AI 악용 사이버 해킹 신호(AI-enabled cyber·LLM-assisted APT·AI 피싱·딥페이크)를 함께 잇는다
  if (cyberHit || aiCyber || genericCyber) {
    let detailKo: string;
    let detailEn: string;
    if (cyberHit) {
      detailKo = `${cyberHit.actor.nameKo} 별칭 "${cyberHit.phrase}" 감지. ${cyberHit.actor.attributionKo}, ${cyberHit.actor.targetsKo} 표적. 귀속은 공개 발표 기준이며 확정 판결이 아닙니다.`;
      detailEn = `Matched alias "${cyberHit.phrase}" for ${cyberHit.actor.nameEn}. ${cyberHit.actor.attributionEn}; targets: ${cyberHit.actor.targetsEn}. Attribution is from public advisories, not a final ruling.`;
      if (aiCyber) {
        detailKo += ` AI 악용 기법(${aiCyber.label.ko})도 함께 감지. ${AI_CYBER_ATTRIBUTION_NOTE.ko}`;
        detailEn += ` AI abuse technique (${aiCyber.label.en}) also matched. ${AI_CYBER_ATTRIBUTION_NOTE.en}`;
      }
    } else if (aiCyber) {
      detailKo = `AI 악용 사이버 해킹 신호(${aiCyber.label.ko}: "${aiCyber.phrase}") 감지. ${AI_CYBER_ATTRIBUTION_NOTE.ko}`;
      detailEn = `AI-enabled cyber signal (${aiCyber.label.en}: "${aiCyber.phrase}") matched. ${AI_CYBER_ATTRIBUTION_NOTE.en}`;
    } else {
      detailKo = "사이버 공격·권고 문구가 있습니다. CISA·FBI·NCSC 권고와 동일 사건인지 대조가 필요합니다.";
      detailEn = "Cyber attack or advisory wording appears. Cross-check against CISA, FBI or NCSC advisories.";
    }
    axes.push({
      id: "cyber",
      state: "hit",
      detail: { ko: detailKo, en: detailEn },
      href: cyberHit?.actor.sources[0]?.url ?? CISA_ADVISORIES.url,
      raw: cyberHit
        ? `${cyberHit.actor.id}: ${cyberHit.phrase}${aiCyber ? ` · ai-cyber: ${aiCyber.tactic}` : ""}`
        : aiCyber
          ? `ai-cyber: ${aiCyber.tactic}: ${aiCyber.phrase}`
          : null,
      at: null,
    });
  }

  // 3) 제재·수출통제
  if (sanctions) {
    axes.push({
      id: "sanctions",
      state: "hit",
      detail: {
        ko: "제재·수출통제 지정 문구가 있습니다. OFAC SDN·UN 통합 목록과 실제 등재 여부를 직접 대조합니다.",
        en: "Sanctions or export-control wording appears. Check actual listing against the OFAC SDN and UN consolidated lists.",
      },
      href: OFAC_SEARCH,
      raw: "OFAC SDN · UN Consolidated · BIS Entity List",
      at: null,
    });
  }

  // 4) 물동량
  if (choke) {
    axes.push({
      id: "shipping",
      state: "hit",
      detail: {
        ko: `${choke.ko} 통과 문구가 있습니다. IMF PortWatch 항만·해협 일별 입항량과 평시 대비를 대조합니다.`,
        en: `${choke.en} mentioned. Compare against IMF PortWatch daily port and chokepoint arrivals.`,
      },
      href: PORTWATCH,
      raw: choke.id,
      at: null,
    });
  }

  if (shallowQuakeCards.length > 0) {
    axes.push({
      id: "crinkQuake",
      state: "hit",
      detail: {
        ko: `${shallowQuakeCards.join(", ")} 반경에서 0~5km 천층 지진이 잡혔습니다. 인공 지진인지는 USGS 값만으로 판정하지 않습니다.`,
        en: `A 0–5 km shallow quake was detected within the watch radius of ${shallowQuakeCards.join(", ")}. Whether it is artificial is not judged from USGS values alone.`,
      },
      href: "https://earthquake.usgs.gov/",
      raw: shallowQuakeCards.join(","),
      at: null,
    });
  }

  // 사건 문장 키워드·감시 반경 안 카드·외교 채널 카드에 붙은 영상을 모은다.
  const low = text.toLowerCase();
  const textMatchedCards = CRINK_WATCH_CARDS.filter((card) =>
    card.keywords.some((k) => k.length >= 3 && low.includes(k.toLowerCase())),
  );
  const matchedCardIds = new Set<string>([
    ...near.map((n) => n.card.id),
    ...textMatchedCards.map((c) => c.id),
    ...diplomacy.map((d) => d.id),
  ]);
  const videos: IntelVideo[] = [];
  const seenVideos = new Set<string>();
  for (const cardId of matchedCardIds) {
    for (const v of intelVideosForSituationCard(cardId)) {
      if (seenVideos.has(v.id)) continue;
      seenVideos.add(v.id);
      videos.push(v);
    }
  }

  const hitCount = axes.filter((a) => a.state === "hit").length;
  const tone: CrinkUnifiedWatch["tone"] = hitCount >= 2 ? "alert" : hitCount === 1 ? "steady" : "muted";
  const headlineKo =
    hitCount >= 2
      ? `CRINK 통합 감시 ${hitCount}축이 함께 걸렸습니다`
      : cyberHit
        ? `${cyberHit.actor.nameKo} 사이버 신호`
        : aiCyber
          ? `${aiCyber.label.ko} 신호`
          : diplomacy.length > 0
            ? `${diplomacy[0]!.tieKo} 외교 채널`
            : `4국 통합 감시 ${axes.length}축`;
  const headlineEn =
    hitCount >= 2
      ? `${hitCount} CRINK unified watch axes matched`
      : cyberHit
        ? `${cyberHit.actor.nameEn} cyber signal`
        : aiCyber
          ? `${aiCyber.label.en} signal`
          : diplomacy.length > 0
            ? `${diplomacy[0]!.tieEn} diplomatic channel`
            : `${axes.length} unified watch axes`;

  return {
    label: { ko: "CRINK 통합\n교차감시", en: "CRINK unified\nwatch" },
    headline: { ko: headlineKo, en: headlineEn },
    detail: {
      ko: "4국 거점·사이버 공개 귀속·제재 목록·PortWatch 물동량을 한 줄에 놓은 것입니다. 걸렸다는 것이 원인이나 귀속을 뜻하지 않습니다.",
      en: "Four-state sites, public cyber attribution, sanctions lists and PortWatch traffic placed side by side. A match is not causation or attribution.",
    },
    tone,
    axes,
    cyber: cyberHit,
    aiCyber,
    quakeCards: shallowQuakeCards,
    videos,
  };
}

/** `dossierCrossVerify`의 CrossBlock 모양으로 옮긴다 */
export function toCrossBlock(watch: CrinkUnifiedWatch): CrossBlock {
  return {
    id: "crink",
    label: watch.label,
    headline: watch.headline,
    detail: watch.detail,
    axes: watch.axes.map((a) => ({
      id: a.id,
      state: a.state,
      detail: a.detail,
      href: a.href,
      raw: a.raw,
      at: a.at,
    })),
    tone: watch.tone,
    videos: watch.videos.map((v) => ({
      id: v.id,
      title: v.title,
      org: v.org,
      sourceUrl: v.sourceUrl,
      kind: v.kind,
    })),
  };
}

/** 언어별 짧은 라벨 */
export function crinkUnifiedAxisLabel(id: CrinkUnifiedAxisId, lang: CrossLang): string {
  const map: Record<CrinkUnifiedAxisId, { ko: string; en: string }> = {
    crinkBloc: { ko: "4국 공조·균열", en: "Four-state bloc" },
    cyber: { ko: "CRINK 사이버", en: "CRINK cyber" },
    sanctions: { ko: "OFAC·UN 제재", en: "OFAC / UN sanctions" },
    shipping: { ko: "PortWatch 물동량", en: "PortWatch traffic" },
    crinkQuake: { ko: "천층 지진", en: "Shallow quake" },
  };
  return map[id][lang];
}
