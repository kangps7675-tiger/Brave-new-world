/**
 * 「PRIMARY RECORD · VERIFIED OSINT」 스탬프를 달 자리인지 주소(호스트)만 보고 가린다.
 *
 * - 정부·군·국제기구·싱크탱크가 직접 낸 공개 원문 주소면 부른다.
 * - 일반 언론·통신·커뮤니티(Wikipedia·Wikimedia)·기업 사이트·SNS는 null이다.
 * - 확실하지 않으면 null — 정부가 아닌 곳을 공식 원문으로 표시하지 않는다.
 * - 나라별 정부·군 도메인 규칙은 `officialSites.ts`를 그대로 쓴다.
 *
 * 스탬프의 문구는 한 곳에 둔다. 모달·사건 파일·상황실·첩보전이 같은 말을 쓴다.
 */

import { officialSiteFromHost } from "@/lib/officialSites";

export type PrimaryRecordAuthority = "government" | "military" | "organization" | "think-tank";

/** 스탬프 첫 줄(영문) — 어느 언어 화면에서도 그대로 찍는다 */
export const PRIMARY_RECORD_STAMP_EN = "PRIMARY RECORD · VERIFIED OSINT";
/** 스탬프 둘째 줄(한국어) — 한국어 화면에서만 찍는다 */
export const PRIMARY_RECORD_STAMP_KO = "1차 공식 원문 · 검증 출처";
/** 보조 메타의 공개 원문 표기 */
export const PRIMARY_RECORD_PUBLIC_LABEL = { ko: "공개 원문", en: "PUBLIC RECORD" } as const;

export type PrimaryRecordMatch = {
  authority: PrimaryRecordAuthority;
  /** 호스트를 화면에 읽을 이름으로 바꾼 것. 모르는 도메인은 호스트 그대로다. */
  issuer: string;
  host: string;
};

type HostRule = { re: RegExp; authority: PrimaryRecordAuthority };

/**
 * officialSites 규칙이 못 잡는 국제기구·해사·핵 감시 기구, 정부 검찰·경찰, 싱크탱크 호스트.
 * 소문자, www를 뗀 호스트 끝에 맞춘다.
 */
const EXTRA_HOST_RULES: readonly HostRule[] = [
  // 국제기구·감시 기구
  { re: /(?:^|\.)ctbto\.org$/, authority: "organization" },
  { re: /(?:^|\.)opcw\.org$/, authority: "organization" },
  { re: /(?:^|\.)imf\.org$/, authority: "organization" },
  { re: /(?:^|\.)worldbank\.org$/, authority: "organization" },
  { re: /(?:^|\.)wto\.org$/, authority: "organization" },
  { re: /(?:^|\.)oecd\.org$/, authority: "organization" },
  { re: /(?:^|\.)who\.int$/, authority: "organization" },
  { re: /(?:^|\.)imo\.org$/, authority: "organization" },
  { re: /(?:^|\.)icao\.int$/, authority: "organization" },
  { re: /(?:^|\.)interpol\.int$/, authority: "organization" },
  { re: /(?:^|\.)bis\.org$/, authority: "organization" },
  { re: /(?:^|\.)ukmto\.org$/, authority: "military" },
  // 미 국방부 공식 배포 허브 DVIDS (각 사령부·기지가 직접 올리는 공식 기록)
  { re: /(?:^|\.)dvidshub\.net$/, authority: "military" },
  // 국제기구(무역·개발·결제·화학무기) — officialSites.ORGANIZATIONS와 같은 호스트
  { re: /(?:^|\.)wto\.org$/, authority: "organization" },
  { re: /(?:^|\.)oecd\.org$/, authority: "organization" },
  { re: /(?:^|\.)bis\.org$/, authority: "organization" },
  { re: /(?:^|\.)opcw\.org$/, authority: "organization" },
  // 정부 검찰·경찰 (ccTLD 규칙 밖)
  { re: /(?:^|\.)police\.uk$/, authority: "government" },
  { re: /(?:^|\.)generalbundesanwalt\.de$/, authority: "government" },
  { re: /(?:^|\.)bundeswahlleiterin\.de$/, authority: "government" },
  { re: /(?:^|\.)bka\.de$/, authority: "government" },
  { re: /(?:^|\.)verfassungsschutz\.de$/, authority: "government" },
  // 싱크탱크 공식 발표
  { re: /(?:^|\.)csis\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)38north\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)stimson\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)chathamhouse\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)rusi\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)crisisgroup\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)carnegieendowment\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)agsi\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)rand\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)brookings\.edu$/, authority: "think-tank" },
  { re: /(?:^|\.)cfr\.org$/, authority: "think-tank" },
  { re: /(?:^|\.)piie\.com$/, authority: "think-tank" },
];

/** 호스트 → 화면에 적을 기관 이름. 여기 없는 호스트는 호스트를 그대로 쓴다. */
const ISSUER_BY_HOST: Readonly<Record<string, string>> = {
  // 국제기구·동맹
  "un.org": "UN",
  "iaea.org": "IAEA",
  "nato.int": "NATO",
  "europa.eu": "European Union",
  "consilium.europa.eu": "Council of the European Union",
  "commission.europa.eu": "European Commission",
  "ec.europa.eu": "European Commission",
  "europarl.europa.eu": "European Parliament",
  "policy.trade.ec.europa.eu": "European Commission · Trade",
  "imf.org": "IMF",
  "portwatch.imf.org": "IMF PortWatch",
  "ctbto.org": "CTBTO",
  "ukmto.org": "UKMTO",
  "wto.org": "World Trade Organization",
  "oecd.org": "OECD",
  "bis.org": "Bank for International Settlements",
  "opcw.org": "OPCW",
  "eur-lex.europa.eu": "EUR-Lex",
  "bills.parliament.uk": "UK Parliament Bills",
  "commonslibrary.parliament.uk": "House of Commons Library",
  "parliament.uk": "UK Parliament",
  "assembly.go.kr": "National Assembly of the Republic of Korea",
  "nabo.go.kr": "National Assembly Budget Office (NABO)",
  "cbo.gov": "Congressional Budget Office",
  "gao.gov": "U.S. Government Accountability Office",
  "ndl.go.jp": "National Diet Library of Japan",
  "shugiin.go.jp": "House of Representatives of Japan",
  "sangiin.go.jp": "House of Councillors of Japan",
  "mod.go.jp": "Japan Ministry of Defense",
  "exteriores.gob.es": "Spanish Ministry of Foreign Affairs",
  "lamoncloa.gob.es": "Government of Spain (La Moncloa)",
  "governo.it": "Italian Presidency of the Council of Ministers",
  "assemblee-nationale.fr": "French National Assembly",
  "regeringen.se": "Government of Sweden",
  "regjeringen.no": "Government of Norway",
  "admin.ch": "Swiss Federal Government",
  // 미국 연방
  "whitehouse.gov": "The White House",
  "state.gov": "U.S. Department of State",
  "justice.gov": "U.S. Department of Justice",
  "cisa.gov": "CISA",
  "ic3.gov": "FBI IC3",
  "nsa.gov": "NSA",
  "cia.gov": "CIA",
  "treasury.gov": "U.S. Department of the Treasury",
  "home.treasury.gov": "U.S. Department of the Treasury",
  "ofac.treasury.gov": "U.S. Treasury OFAC",
  "congress.gov": "U.S. Congress",
  "eia.gov": "U.S. Energy Information Administration",
  "ustr.gov": "U.S. Trade Representative",
  "federalregister.gov": "Federal Register",
  "sec.gov": "U.S. Securities and Exchange Commission",
  "war.gov": "U.S. Department of War",
  "defense.gov": "U.S. Department of Defense",
  "usaspending.gov": "USAspending.gov · U.S. Treasury",
  "sam.gov": "SAM.gov · GSA",
  "pacom.mil": "U.S. Indo-Pacific Command",
  // 주요국 국방부·군·정부 대변인·국영통신 (2026-12-21)
  "mnd.go.kr": "Ministry of National Defense of the Republic of Korea",
  "jcs.mil.kr": "Joint Chiefs of Staff of the Republic of Korea",
  "mofa.go.kr": "Ministry of Foreign Affairs of the Republic of Korea",
  "kantei.go.jp": "Prime Minister's Office of Japan",
  "mofa.go.jp": "Ministry of Foreign Affairs of Japan",
  "mofa.gov.tw": "Ministry of Foreign Affairs, Republic of China (Taiwan)",
  "defense.gouv.fr": "French Ministry of the Armed Forces",
  "bmvg.de": "German Federal Ministry of Defence",
  "bundeswehr.de": "German Armed Forces (Bundeswehr)",
  "defensa.gob.es": "Spanish Ministry of Defence",
  "kaitseministeerium.ee": "Estonian Ministry of Defence",
  "mil.ee": "Estonian Defence Forces",
  "mod.gov.lv": "Ministry of Defence of the Republic of Latvia",
  "mod.gov.in": "Ministry of Defence of India",
  "difesa.it": "Italian Ministry of Defence",
  "defensie.nl": "Ministry of Defence of the Netherlands",
  "forsvarsmakten.se": "Swedish Armed Forces",
  "defmin.fi": "Finnish Ministry of Defence",
  "puolustusvoimat.fi": "Finnish Defence Forces",
  "kam.lt": "Lithuanian Ministry of National Defence",
  "mapn.ro": "Romanian Ministry of National Defence",
  "mod.mil.gr": "Hellenic Ministry of National Defence",
  "kcna.kp": "Korean Central News Agency (KCNA)",
  "mod.gov.cn": "Ministry of National Defense of the PRC",
  "mfa.gov.cn": "Ministry of Foreign Affairs of the PRC",
  "mfa.ir": "Ministry of Foreign Affairs of Iran",
  "eucom.mil": "U.S. European Command",
  "africom.mil": "U.S. Africa Command",
  "southcom.mil": "U.S. Southern Command",
  "stratcom.mil": "U.S. Strategic Command",
  "spacecom.mil": "U.S. Space Command",
  "cybercom.mil": "U.S. Cyber Command",
  "northcom.mil": "U.S. Northern Command",
  "socom.mil": "U.S. Special Operations Command",
  "usfk.mil": "U.S. Forces Korea",
  "usfj.mil": "U.S. Forces Japan",
  "europeafrica.army.mil": "U.S. Army Europe and Africa",
  "centcom.mil": "U.S. Central Command",
  "spaceforce.mil": "U.S. Space Force",
  "navy.mil": "U.S. Navy",
  "dvidshub.net": "U.S. Department of Defense (DVIDS)",
  "c7f.navy.mil": "U.S. 7th Fleet",
  "c6f.navy.mil": "U.S. 6th Fleet",
  "cusnc.navy.mil": "U.S. Naval Forces Central Command / 5th Fleet",
  "pacaf.af.mil": "Pacific Air Forces",
  "usafe.af.mil": "U.S. Air Forces in Europe – Air Forces Africa",
  "afcent.af.mil": "U.S. Air Forces Central",
  "iiimef.marines.mil": "III Marine Expeditionary Force",
  "vcorps.army.mil": "U.S. Army V Corps",
  "hoa.africom.mil": "Combined Joint Task Force – Horn of Africa",
  "af.mil": "U.S. Air Force",
  "marines.mil": "U.S. Marine Corps",
  "uscg.mil": "U.S. Coast Guard",
  // 다른 나라 정부·군
  "gov.uk": "GOV.UK",
  "cps.gov.uk": "Crown Prosecution Service",
  "mi5.gov.uk": "MI5",
  "sis.gov.uk": "SIS",
  "news.met.police.uk": "Metropolitan Police",
  "bnd.bund.de": "BND",
  "generalbundesanwalt.de": "German Federal Prosecutor",
  "bundestag.de": "German Bundestag",
  "bundeswahlleiterin.de": "Federal Returning Officer (Germany)",
  "dgse.gouv.fr": "DGSE",
  "bmeia.gv.at": "Austria BMEIA",
  "kremlin.ru": "Kremlin",
  "mil.ru": "Russian Ministry of Defence",
  "svr.gov.ru": "SVR",
  "fmprc.gov.cn": "China Ministry of Foreign Affairs",
  "gov.tw": "Taiwan Government",
  "mnd.gov.tw": "Taiwan Ministry of National Defense",
  "mofa.gov.ae": "UAE Ministry of Foreign Affairs",
  "mofa.gov.qa": "Qatar Ministry of Foreign Affairs",
  "mit.gov.tr": "Türkiye MİT",
  "mindef.gov.sg": "Singapore Ministry of Defence",
  "government.nl": "Government of the Netherlands",
  "unikorea.go.kr": "Ministry of Unification (South Korea)",
  "nkinfo.unikorea.go.kr": "Ministry of Unification (South Korea)",
  // 싱크탱크
  "csis.org": "CSIS",
  "missilethreat.csis.org": "CSIS Missile Threat",
  "amti.csis.org": "CSIS AMTI",
  "chinapower.csis.org": "CSIS ChinaPower",
  "beyondparallel.csis.org": "CSIS Beyond Parallel",
  "38north.org": "38 North",
  "stimson.org": "Stimson Center",
  "chathamhouse.org": "Chatham House",
  "rusi.org": "RUSI",
  "crisisgroup.org": "International Crisis Group",
  "carnegieendowment.org": "Carnegie Endowment for International Peace",
  "agsi.org": "AGSI",
};

/** 서브도메인을 묶어 부를 이름 — 정확한 호스트 표에 없을 때만 본다 */
const ISSUER_SUFFIX_RULES: ReadonlyArray<readonly [RegExp, string]> = [
  [/(?:^|\.)csis\.org$/, "CSIS"],
  [/(?:^|\.)un\.org$/, "UN"],
  [/(?:^|\.)europa\.eu$/, "European Union"],
  [/(?:^|\.)imf\.org$/, "IMF"],
  [/(?:^|\.)police\.uk$/, "UK Police"],
  [/(?:^|\.)kremlin\.ru$/, "Kremlin"],
  [/(?:^|\.)mil\.ru$/, "Russian Ministry of Defence"],
  [/(?:^|\.)oecd\.org$/, "OECD"],
  [/(?:^|\.)bis\.org$/, "Bank for International Settlements"],
  [/(?:^|\.)parliament\.uk$/, "UK Parliament"],
  [/(?:^|\.)admin\.ch$/, "Swiss Federal Government"],
];

function issuerNameForHost(host: string): string {
  const exact = ISSUER_BY_HOST[host];
  if (exact) return exact;
  for (const [re, name] of ISSUER_SUFFIX_RULES) if (re.test(host)) return name;
  return host;
}

/**
 * 주소 하나를 공식 1차 원문으로 볼 수 있는지 판별한다.
 * http(s)가 아니거나, 정부·군·국제기구·싱크탱크 호스트가 아니면 null.
 */
export function classifyPrimaryRecordUrl(url: string | null | undefined): PrimaryRecordMatch | null {
  const raw = (url ?? "").trim();
  if (!/^https?:\/\//i.test(raw)) return null;
  let host: string;
  try {
    host = new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
  if (!host) return null;

  const site = officialSiteFromHost(host);
  let authority: PrimaryRecordAuthority | null = null;
  if (site) {
    authority = site.kind === "organization" ? "organization" : site.kind === "military" ? "military" : "government";
  } else {
    for (const rule of EXTRA_HOST_RULES) {
      if (rule.re.test(host)) {
        authority = rule.authority;
        break;
      }
    }
  }
  if (!authority) return null;

  return { authority, host, issuer: issuerNameForHost(host) };
}

export function isPrimaryRecordUrl(url: string | null | undefined): boolean {
  return classifyPrimaryRecordUrl(url) != null;
}
