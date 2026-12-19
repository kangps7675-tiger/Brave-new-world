import type { DeepReportCategoryId } from "@/lib/deepReportCategories";
import { alliedNuclearIssueBasis } from "@/lib/alliedNuclear";

/**
 * 장기 사안 — 몇 달에서 몇 해 이어지는 사안 하나. 심층 보고서는 속보 한 건이 아니라 이 사안에 쌓인 자료를 읽는다.
 *
 * 여기 적는 것은 "무엇을 이 사안의 자료로 볼지" 고르는 규칙뿐이다. 사실 주장(누가 언제 무엇을 했다)은 적지 않는다.
 * 사실은 모두 수집한 공식 문서·연구기관 글에서 온다(`issue_materials`).
 *
 * 고르는 규칙(정밀도 우선 — 놓치는 쪽이 낫고 엉뚱한 글이 붙는 쪽은 안 된다)
 *  - 문서에 이 사안의 희귀 지명 태그(`rareTagsOf`)가 붙어 있으면 이 사안이다.
 *  - 아니면 `terms`(강한 표지) 중 하나가 제목에 나와야 한다.
 *  - 제목에 없으면 제목·요약을 합쳐 강한 표지 하나와, 그와 다른 표지(`terms`든 `support`든) 하나가 더 나와야 한다.
 *    `support`는 혼자서는 이 사안이라고 볼 수 없는 말(우라늄·ICBM·인민해방군처럼 다른 사안에도 흔한 말)이다.
 *  - `exclude`에 걸리면 위 조건을 채워도 버린다(동명이인·다른 사안의 흔한 겹침).
 */
export type IssueDef = {
  id: string;
  ko: string;
  en: string;
  /** 이 사안이 무엇을 다루는지 한 줄. 사실 주장 없이 범위만 적는다 */
  scopeKo: string;
  scopeEn: string;
  /** `rareTagsOf`의 id(hormuz·gaza…) */
  rareTags: readonly string[];
  terms: readonly RegExp[];
  support?: readonly RegExp[];
  exclude?: readonly RegExp[];
  /**
   * 사람이 확인해 올린 갈래(사안 안의 하위 사안). 자료가 여기 표지에 걸리면 그 갈래로 묶인다.
   * 새 갈래는 화면의 「새 갈래 후보」(자동 묶음)를 보고 사람이 확인한 뒤에만 여기에 올린다.
   */
  threads?: readonly IssueThreadDef[];
  /**
   * 왜 이 사안을 장기 사안으로 보는가 — 전문가가 꾸준히 추적하는 주제라는 공개 근거(조사·평가 보고서).
   * 근거가 없으면 비워 두고, 화면은 「근거 출처 없음」으로 밝힌다.
   */
  basis?: readonly IssueBasis[];
  /** 심층 보고서 분야(요일별 메일 분야와 같은 id). 화면에서 분야 표시에만 쓴다 */
  categories: readonly DeepReportCategoryId[];
};

export type IssueBasis = {
  /** 근거 문서 이름(예: CFR Preventive Priorities Survey 2026) */
  label: string;
  url: string;
  /** 그 문서가 이 사안을 어떻게 다뤘는지 한 줄. 문서에 적힌 등급·문구 그대로 옮긴다 */
  noteKo: string;
  noteEn: string;
};

export type IssueThreadDef = {
  id: string;
  ko: string;
  en: string;
  /** 하나라도 제목·요약에 나오면 이 갈래 */
  terms: readonly RegExp[];
  /** 언제 올렸는지(YYYY-MM-DD) — 「지난번 이후」에 새 갈래로 표시하는 데 쓴다 */
  addedOn: string;
};

/** 근거 보고서(이름·항목·등급과 링크만 적는다. 본문은 옮기지 않는다) — 새 판이 나오면 목록과 함께 다시 맞춘다 */
const ATA_URL = "https://www.odni.gov/12654/2026-annual-threat-assessment-of-the-u-s-intelligence-community/";
const CFR_URL = "https://www.cfr.org/articles/five-takeaways-cfrs-2026-conflict-risk-assessment";

/**
 * 후보 사안. 수집은 후보 전체에 대해 한다(목록에서 빠졌다가 돌아와도 기록이 이어지게).
 * 화면 목록은 `lineup.ts`가 고른다.
 */
export const ISSUE_CANDIDATES: readonly IssueDef[] = [
  {
    id: "russia-ukraine",
    ko: "러시아-우크라이나 전쟁",
    en: "Russia-Ukraine war",
    scopeKo: "전선, 공습, 휴전·협상, 대러 제재와 지원",
    scopeEn: "Front lines, strikes, ceasefire talks, sanctions and aid",
    rareTags: ["zaporizhzhia", "kharkiv", "donbas", "bakhmut", "kherson"],
    terms: [
      /\bukrain\w*|\bkyiv\b|\bkiev\b|우크라이나|키이우/i,
      /\bdonetsk\b|\bluhansk\b|\bcrimea\b|도네츠크|루한스크|크림/i,
      /\bzelensk\w*|젤렌스키/i,
    ],
    support: [/\bkursk\b|쿠르스크/i, /\bkremlin\b|크렘린/i, /\bmoscow\b|모스크바/i],
    basis: [
      { label: "ODNI Annual Threat Assessment 2026", url: ATA_URL, noteKo: "「Russia–Ukraine」 항목", noteEn: "“Russia–Ukraine” section" },
      { label: "CFR Preventive Priorities Survey 2026", url: CFR_URL, noteKo: "최상위 등급(가능성 높음·파장 큼)", noteEn: "top tier (highly likely, high impact)" },
    ],
    categories: ["battlefield", "diplomacy", "sanctions"],
  },
  {
    id: "iran-hormuz",
    ko: "이란 핵·호르무즈 해협",
    en: "Iran nuclear program and the Strait of Hormuz",
    scopeKo: "이란 핵 활동과 사찰, 대이란 제재, 호르무즈 해협 통항",
    scopeEn: "Iran's nuclear activity and inspections, sanctions, Hormuz shipping",
    rareTags: ["hormuz"],
    terms: [
      /\biran\w*\b|\btehran\b|이란|테헤란/i,
      /\bnatanz\b|\bfordow\b|\bisfahan\b|나탄즈|포르도|이스파한/i,
      /\bjcpoa\b|\bsnapback\b/i,
      /\birgc\b|혁명수비대/i,
    ],
    support: [/enrichment|uranium|농축|우라늄/i, /\biaea\b|국제원자력기구/i, /persian gulf|페르시아만/i],
    exclude: [/\biraq\b|이라크/i],
    basis: [
      { label: "ODNI Annual Threat Assessment 2026", url: ATA_URL, noteKo: "「Iran Strategic Overview」 항목", noteEn: "“Iran Strategic Overview” section" },
    ],
    categories: ["nuclear", "sanctions", "domains"],
  },
  {
    id: "taiwan-strait",
    ko: "대만해협 긴장",
    en: "Taiwan Strait tensions",
    scopeKo: "대만 주변 군사 활동, 양안 관계, 미국·일본의 대응",
    scopeEn: "Military activity around Taiwan, cross-strait ties, US and Japan responses",
    rareTags: ["taiwan-strait", "kinmen"],
    terms: [
      /\btaiwan\w*\b|\btaipei\b|대만|타이완|타이베이/i,
      /cross-strait|양안/i,
      /\blai ching-te\b|라이칭더/i,
    ],
    support: [/\bpla\b|people's liberation army|인민해방군/i, /china coast guard|중국 해경/i, /\bfujian\b|푸젠/i],
    basis: [
      { label: "ODNI Annual Threat Assessment 2026", url: ATA_URL, noteKo: "「China–Taiwan」 항목", noteEn: "“China–Taiwan” section" },
      { label: "CFR Preventive Priorities Survey 2026", url: CFR_URL, noteKo: "가능성 50% 이상·파장 큼", noteEn: "50% or higher likelihood, high impact" },
    ],
    categories: ["military", "diplomacy", "domains"],
  },
  {
    id: "dprk-nuclear",
    ko: "북한 핵·미사일",
    en: "North Korea's nuclear and missile programs",
    scopeKo: "북한 핵·미사일 시험과 개발, 대북 제재, 한반도 군사 대치",
    scopeEn: "North Korean nuclear and missile tests, sanctions, the military standoff on the peninsula",
    rareTags: ["dmz"],
    terms: [
      /north korea\w*|\bdprk\b|\bpyongyang\b|북한|평양|조선민주주의인민공화국/i,
      /\bkim jong[- ]un\b|김정은/i,
      /\byongbyon\b|영변/i,
    ],
    support: [/\bicbm\b|ballistic missile|대륙간탄도|탄도미사일/i, /korean peninsula|한반도/i],
    basis: [
      { label: "ODNI Annual Threat Assessment 2026", url: ATA_URL, noteKo: "「North Korea Strategic Overview」 항목", noteEn: "“North Korea Strategic Overview” section" },
    ],
    categories: ["nuclear", "military", "sanctions"],
  },
  {
    id: "red-sea",
    ko: "홍해 후티 해운 공격",
    en: "Houthi attacks on Red Sea shipping",
    scopeKo: "후티의 선박 공격, 홍해·바브엘만데브 통항, 해상 호위 작전",
    scopeEn: "Houthi attacks on ships, Red Sea and Bab el-Mandeb transit, naval escort missions",
    rareTags: ["red-sea", "bab"],
    terms: [/houthis?|후티/i],
    support: [/\byemen\w*\b|예멘/i, /gulf of aden|아덴만/i, /\bhodeidah\b|호데이다/i, /\bshipping\b|\bvessels?\b|선박/i],
    categories: ["domains", "military"],
  },
  {
    id: "gaza",
    ko: "가자 전쟁",
    en: "Gaza war",
    scopeKo: "가자지구 전투와 휴전, 인질·구호, 주변국 중재",
    scopeEn: "Fighting and ceasefires in Gaza, hostages and aid, regional mediation",
    rareTags: ["gaza", "rafah"],
    terms: [/\bhamas\b|하마스/i, /\bgaza\b|가자/i],
    support: [/\bhostages?\b|인질/i, /west bank|서안/i, /\brafah\b|라파/i],
    basis: [
      { label: "CFR Preventive Priorities Survey 2026", url: CFR_URL, noteKo: "최상위 등급(가능성 높음·파장 큼)", noteEn: "top tier (highly likely, high impact)" },
    ],
    categories: ["battlefield", "diplomacy"],
  },
  {
    id: "south-china-sea",
    ko: "남중국해 분쟁",
    en: "South China Sea disputes",
    scopeKo: "남중국해 암초·섬 영유권 대치, 해경·해군 충돌, 필리핀 등 연안국과 미국의 대응",
    scopeEn: "Standoffs over reefs and islands, coast guard and naval clashes, responses by the Philippines, other coastal states and the US",
    rareTags: [],
    terms: [
      /south china sea|남중국해/i,
      /west philippine sea|서필리핀해/i,
      /\bscarborough\b|second thomas shoal|\bayungin\b|\bspratly\b|\bparacel\b|스카버러|아융인|스프래틀리|파라셀/i,
    ],
    support: [/philippin\w*|필리핀/i, /china coast guard|중국 해경/i, /\bvietnam\w*|베트남/i, /\breefs?\b|\bshoals?\b|암초/i],
    basis: [
      { label: "CFR Preventive Priorities Survey 2026", url: CFR_URL, noteKo: "가능성 낮음·파장 큼", noteEn: "low likelihood, high impact" },
    ],
    categories: ["domains", "military", "diplomacy"],
  },
  {
    id: "india-pakistan",
    ko: "인도-파키스탄 대치",
    en: "India-Pakistan confrontation",
    scopeKo: "카슈미르와 통제선(LoC) 충돌, 양국 군사 대응과 핵 억지",
    scopeEn: "Kashmir and Line of Control clashes, military responses and nuclear deterrence",
    rareTags: [],
    terms: [
      /\bkashmir\w*|카슈미르/i,
      /line of control/i,
      /\bindia\b[^.]{0,40}\bpakistan|\bpakistan\b[^.]{0,40}\bindia\b|인도[^.]{0,20}파키스탄|파키스탄[^.]{0,20}인도/i,
      /indo-pak\w*/i,
    ],
    support: [/\bpakistan\w*|파키스탄/i, /\bindian?\b|인도군|인도 정부/i, /new delhi|islamabad|뉴델리|이슬라마바드/i],
    basis: [
      { label: "CFR Preventive Priorities Survey 2026", url: CFR_URL, noteKo: "다시 번질 가능성 중간", noteEn: "moderate chance of resurging" },
    ],
    categories: ["military", "nuclear", "diplomacy"],
  },
  {
    id: "crink-bloc",
    ko: "중·러·이·북 공조·균열과 외교 채널",
    en: "China, Russia, Iran and North Korea: alignment and diplomacy",
    scopeKo:
      "중국·러시아·이란·북한 사이의 공조와 균열, 서방과의 협상·정상회담 채널, 관련 제재와 자산 영향",
    scopeEn:
      "Alignment and friction among China, Russia, Iran and North Korea, their negotiation and summit channels with the West, related sanctions and asset effects",
    rareTags: [],
    terms: [
      /\bcrink\b|크링크/i,
      /중러|북러|북중|중이\s*축|이합집산|중국[^.]{0,15}러시아|러시아[^.]{0,15}중국|북한[^.]{0,15}러시아|이란[^.]{0,15}(러시아|중국|사우디)/i,
      /\b(china|chinese)\b[^.]{0,40}\b(russia|russian)\b|\b(russia|russian)\b[^.]{0,40}\b(china|chinese)\b/i,
      /\b(north korea|dprk|pyongyang|kim jong[- ]un)\b[^.]{0,40}\b(russia|russian|china|chinese|putin|xi jinping)\b/i,
      /\b(iran|irgc)\b[^.]{0,40}\b(russia|russian|china|chinese|saudi|israel)\b/i,
      /\bbrics\b|브릭스/i,
    ],
    support: [
      /\b(sanctions?|summit|talks?|ceasefire|treaty|partnership|dialogue|normalization)\b|제재|정상회담|협상|종전|조약|동반자|정상화|대화/i,
      /\b(oil|gas|crude|tanker|pipelines?|chips?|semiconductors?)\b|원유|가스|유조선|가스관|반도체/i,
    ],
    categories: ["diplomacy", "sanctions", "military"],
  },
  {
    id: "venezuela",
    ko: "베네수엘라와 미국",
    en: "Venezuela and the United States",
    scopeKo: "베네수엘라 정세, 카리브해 미군 작전, 대베네수엘라 제재",
    scopeEn: "Venezuela's political situation, US military operations in the Caribbean, sanctions",
    rareTags: [],
    terms: [/venezuel\w*|베네수엘라/i, /\bcaracas\b|카라카스/i, /\bmaduro\b|마두로/i],
    support: [/\bcaribbean\b|카리브/i, /\bcolombia\w*|콜롬비아/i, /cartels?|카르텔/i],
    basis: [
      { label: "CFR Preventive Priorities Survey 2026", url: CFR_URL, noteKo: "최상위 등급(가능성 높음·파장 큼)", noteEn: "top tier (highly likely, high impact)" },
    ],
    categories: ["military", "sanctions", "diplomacy"],
  },
  {
    id: "allied-nuclear",
    ko: "미 동맹국 핵 임계·핵확산 도미노",
    en: "Allied nuclear threshold and proliferation dominoes",
    scopeKo: "한국·일본·폴란드·독일/EU·사우디·대만의 핵무장·핵공유·핵연료주기 논의와 확장억제 신뢰 균열",
    scopeEn: "Nuclear armament, sharing and fuel-cycle debates in South Korea, Japan, Poland, Germany/EU, Saudi Arabia and Taiwan, and strains in extended deterrence",
    rareTags: [],
    terms: [
      /\b(?:nuclear sharing|extended deterrence|nuclear umbrella|nuclear latency|nuclear cascade|nuclear hedging|nuclear armament|forward deterrence|three non-nuclear principles|non-nuclear principles|nuclear consultative group|ncg|dual-capable aircraft|rokkasho|nuclear-powered submarine|123 agreement)\b/i,
      /(?:south korea|republic of korea|rok|seoul|japan|tokyo|poland|warsaw|germany|berlin|saudi arabia|riyadh|taiwan|taipei)[^.\n]{0,80}(?:nuclear weapon|nuclear bomb|nuclear deterrence|nuclear umbrella|nuclear sharing|enrichment|reprocessing|plutonium|extended deterrence)/i,
      /(?:한국|일본|폴란드|독일|사우디|대만)[^.\n!?]{0,50}(?:핵무장|핵무기|핵공유|핵우산|확장억제|농축|재처리|플루토늄|핵잠재력)/i,
      /(?:핵공유|확장억제|핵우산|핵무장론|핵잠재력|비핵\s*3원칙|핵협의그룹|전방\s*억지|롯카쇼|분리\s*플루토늄)/i,
    ],
    support: [
      /\b(?:south korea|japan|poland|germany|saudi arabia|taiwan|nato|iaea|sipri|fas|csis|rokkasho|ncg)\b|한국|일본|폴란드|독일|사우디|대만|나토|국제원자력기구/i,
      /\b(?:nuclear|plutonium|enrichment|reprocessing|deterrence|missile)\b|핵|플루토늄|농축|재처리|억제|미사일/i,
    ],
    basis: alliedNuclearIssueBasis(),
    categories: ["nuclear", "diplomacy", "military"],
  },
];

/**
 * 고정 자리. 연례 평가 보고서(`basis`)가 받쳐 주는 사안이라 달마다 바꾸지 않는다. 순서가 곧 화면의 차례다.
 * 새 판이 나오면 사람이 다시 맞춘다(2026-12-11 필성 결정: 고정 4개 + 달마다 바뀌는 1자리).
 */
export const FIXED_ISSUE_IDS: readonly string[] = ["russia-ukraine", "iran-hormuz", "taiwan-strait", "dprk-nuclear"];

/** 달마다 바뀌는 자리 수. 지난달 서로 다른 연구기관이 가장 많이 다룬 후보로 채운다(`lineup.ts`) */
export const ROTATING_SLOTS = 1;

/** 지난달 자료가 온전하지 않을 때 바뀌는 자리를 채우는 순서. CFR 최상위 등급을 앞에 둔다 */
export const ROTATING_FALLBACK_IDS: readonly string[] = ["gaza", "venezuela", "red-sea", "south-china-sea", "india-pakistan"];

function pick(ids: readonly string[]): IssueDef[] {
  return ids.map((id) => {
    const def = ISSUE_CANDIDATES.find((row) => row.id === id);
    if (!def) throw new Error(`unknown issue id: ${id}`);
    return def;
  });
}

export const FIXED_ISSUES: readonly IssueDef[] = pick(FIXED_ISSUE_IDS);
/** 목록을 아직 못 받았을 때 화면이 쓰는 기본 목록(고정 + 대체 첫 순서) */
export const DEFAULT_LINEUP: readonly IssueDef[] = pick([...FIXED_ISSUE_IDS, ...ROTATING_FALLBACK_IDS.slice(0, ROTATING_SLOTS)]);

/** 목록에서 빠진 사안도 자료는 계속 쌓이므로, 찾을 때는 후보 전체를 본다 */
export function issueById(id: string): IssueDef | null {
  return ISSUE_CANDIDATES.find((row) => row.id === id) ?? null;
}
