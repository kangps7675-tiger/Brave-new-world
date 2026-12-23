/**
 * 싱크탱크·정보기관 발표 알아보기.
 *
 * 왜 필요한가: 연구소 보고서와 의회 정보위·국방위 청문, 정보기관 발표는 국내 매체가 며칠 늦게 따라오는
 * 사안(주한미군 태세, 중국 군 개혁, 북러 이동, 대만 해협)을 먼저 짚는다. 그런데 뉴스 파이프라인은
 * 이 기관들을 `isCrinkAnalysisUrl`(분석 글 차단)로 속보 후보에서 빼 왔고, 목록에서도 다른 기사에 묻혔다.
 *
 * 원칙:
 * - 주소의 호스트가 등록된 기관과 맞을 때만 그 기관 이름을 단다. 이름이 비슷한 다른 사이트는 잡지 않는다.
 * - 구글 뉴스처럼 주소가 원 발행처를 감추는 경우에만 발행처 이름을 본다. 그때도 등록된 이름과 정확히 같을 때만.
 * - 안보 사안인지는 제목·요약의 낱말로 따로 본다. 무역·문화 보고서까지 속보로 올리지 않는다.
 * - 화면에 쓰는 이름·설명은 한국어와 영어를 따로 둔다. 영어 화면에 한국어를 섞지 않는다.
 */

export type IntelBriefKind = "think-tank" | "hearing" | "intel-agency" | "official";

export type IntelBriefOrg = {
  id: string;
  kind: IntelBriefKind;
  /** 화면에 그대로 쓰는 이름 */
  nameEn: string;
  nameKo: string;
  /** 약어를 풀어 쓴 정식 이름 */
  longNameEn?: string;
  longNameKo?: string;
  /** 기관 도메인 뿌리. 하위 도메인(amti.csis.org 등)도 같은 기관으로 본다. */
  hosts: string[];
  /** gov.uk처럼 여러 부처가 한 도메인을 쓸 때 부서 경로로 가른다. */
  pathPrefixes?: string[];
  /** 같은 도메인이지만 이 기관 문서가 아닌 경로 */
  pathExcludes?: string[];
  /** 구글 뉴스 발행처 표기와 맞춰 볼 이름(정확히 일치할 때만) */
  publisherAliases?: string[];
};

/**
 * 등록 기관. 여기 없는 곳은 이름을 지어내지 않고 그냥 넘긴다.
 * 호스트는 실제로 쓰는 뿌리 도메인만 적는다.
 */
export const INTEL_BRIEF_ORGS: readonly IntelBriefOrg[] = [
  // ── 연구소 ────────────────────────────────────────────
  {
    id: "csis",
    kind: "think-tank",
    nameEn: "CSIS",
    nameKo: "CSIS",
    longNameEn: "Center for Strategic and International Studies",
    longNameKo: "전략국제문제연구소",
    // Beyond Parallel·AMTI·ChinaPower는 csis.org 하위 도메인이라 함께 잡힌다
    hosts: ["csis.org"],
    publisherAliases: ["csis"],
  },
  {
    id: "isw",
    kind: "think-tank",
    nameEn: "ISW",
    nameKo: "ISW",
    longNameEn: "Institute for the Study of War",
    longNameKo: "전쟁연구소",
    hosts: ["understandingwar.org"],
    publisherAliases: ["isw", "institute for the study of war"],
  },
  {
    id: "brookings",
    kind: "think-tank",
    nameEn: "Brookings",
    nameKo: "브루킹스",
    longNameEn: "Brookings Institution",
    longNameKo: "브루킹스연구소",
    hosts: ["brookings.edu"],
    publisherAliases: ["brookings", "brookings institution"],
  },
  {
    id: "atlantic-council",
    kind: "think-tank",
    nameEn: "Atlantic Council",
    nameKo: "애틀랜틱카운슬",
    hosts: ["atlanticcouncil.org"],
    publisherAliases: ["atlantic council"],
  },
  {
    id: "chatham-house",
    kind: "think-tank",
    nameEn: "Chatham House",
    nameKo: "채텀하우스",
    longNameEn: "Royal Institute of International Affairs",
    longNameKo: "영국왕립국제문제연구소",
    hosts: ["chathamhouse.org"],
    publisherAliases: ["chatham house"],
  },
  {
    id: "rand",
    kind: "think-tank",
    nameEn: "RAND",
    nameKo: "RAND",
    longNameEn: "RAND Corporation",
    longNameKo: "랜드연구소",
    hosts: ["rand.org"],
    publisherAliases: ["rand", "rand corporation"],
  },
  {
    id: "iiss",
    kind: "think-tank",
    nameEn: "IISS",
    nameKo: "IISS",
    longNameEn: "International Institute for Strategic Studies",
    longNameKo: "국제전략문제연구소",
    hosts: ["iiss.org"],
    publisherAliases: ["iiss"],
  },
  {
    id: "scsp",
    kind: "think-tank",
    nameEn: "SCSP",
    nameKo: "SCSP",
    longNameEn: "Special Competitive Studies Project",
    longNameKo: "특별경쟁연구프로젝트",
    hosts: ["scsp.ai"],
    publisherAliases: ["scsp", "special competitive studies project"],
  },
  {
    id: "carnegie",
    kind: "think-tank",
    nameEn: "Carnegie",
    nameKo: "카네기",
    longNameEn: "Carnegie Endowment for International Peace",
    longNameKo: "카네기국제평화재단",
    hosts: ["carnegieendowment.org"],
    publisherAliases: ["carnegie endowment", "carnegie endowment for international peace"],
  },
  {
    id: "38-north",
    kind: "think-tank",
    nameEn: "38 North",
    nameKo: "38노스",
    longNameEn: "38 North (Stimson Center)",
    longNameKo: "38노스(스팀슨센터)",
    hosts: ["38north.org"],
    publisherAliases: ["38 north"],
  },
  {
    id: "jamestown",
    kind: "think-tank",
    nameEn: "Jamestown",
    nameKo: "제임스타운",
    longNameEn: "Jamestown Foundation",
    longNameKo: "제임스타운재단",
    hosts: ["jamestown.org"],
    publisherAliases: ["jamestown foundation", "jamestown"],
  },
  {
    id: "aspi",
    kind: "think-tank",
    nameEn: "ASPI",
    nameKo: "ASPI",
    longNameEn: "Australian Strategic Policy Institute",
    longNameKo: "호주전략정책연구소",
    hosts: ["aspi.org.au"],
    publisherAliases: ["aspi", "australian strategic policy institute"],
  },
  {
    id: "critical-threats",
    kind: "think-tank",
    nameEn: "Critical Threats",
    nameKo: "크리티컬 스레츠",
    longNameEn: "AEI Critical Threats Project",
    longNameKo: "AEI 크리티컬 스레츠 프로젝트",
    hosts: ["criticalthreats.org"],
    publisherAliases: ["critical threats", "critical threats project"],
  },
  // ── 대이란 OSINT — 핵 사찰·제재·사이버·해외 공작 공시 ──────────────
  {
    id: "isis-wisconsin",
    kind: "think-tank",
    nameEn: "ISIS",
    nameKo: "ISIS(위스콘신 프로젝트)",
    longNameEn: "Institute for Science and International Security",
    longNameKo: "과학·국제안보연구소(위스콘신 프로젝트)",
    hosts: ["isis-online.org"],
    publisherAliases: ["isis", "institute for science and international security"],
  },
  {
    id: "iaea",
    kind: "official",
    nameEn: "IAEA",
    nameKo: "국제원자력기구(IAEA)",
    longNameEn: "International Atomic Energy Agency",
    longNameKo: "국제원자력기구",
    hosts: ["iaea.org"],
    publisherAliases: ["iaea", "international atomic energy agency"],
  },
  {
    id: "centcom",
    kind: "official",
    nameEn: "CENTCOM",
    nameKo: "미 중부사령부",
    longNameEn: "US Central Command",
    longNameKo: "미국 중부사령부",
    hosts: ["centcom.mil"],
    publisherAliases: ["centcom", "u.s. central command", "us central command"],
  },
  {
    id: "ofac",
    kind: "official",
    nameEn: "OFAC",
    nameKo: "미 재무부 해외자산통제국(OFAC)",
    longNameEn: "Office of Foreign Assets Control",
    longNameKo: "미 재무부 해외자산통제국",
    hosts: ["ofac.treasury.gov"],
    publisherAliases: ["ofac", "office of foreign assets control"],
  },
  {
    id: "cisa",
    kind: "official",
    nameEn: "CISA",
    nameKo: "미 CISA",
    longNameEn: "Cybersecurity and Infrastructure Security Agency",
    longNameKo: "미국 사이버보안·인프라보안청",
    hosts: ["cisa.gov"],
    publisherAliases: ["cisa", "cybersecurity and infrastructure security agency"],
  },
  {
    id: "fbi",
    kind: "official",
    nameEn: "FBI",
    nameKo: "미 연방수사국(FBI)",
    longNameEn: "Federal Bureau of Investigation",
    longNameKo: "미국 연방수사국",
    hosts: ["fbi.gov"],
    publisherAliases: ["fbi", "federal bureau of investigation"],
  },
  {
    id: "europol",
    kind: "official",
    nameEn: "Europol",
    nameKo: "유로폴",
    longNameEn: "European Union Agency for Law Enforcement Cooperation",
    longNameKo: "유럽연합 형사사법기관",
    hosts: ["europol.europa.eu"],
    publisherAliases: ["europol"],
  },
  {
    id: "washington-institute",
    kind: "think-tank",
    nameEn: "Washington Institute",
    nameKo: "워싱턴연구소",
    longNameEn: "Washington Institute for Near East Policy",
    longNameKo: "워싱턴 중동정책연구소",
    hosts: ["washingtoninstitute.org"],
    publisherAliases: ["washington institute", "the washington institute"],
  },
  {
    id: "crisis-group",
    kind: "think-tank",
    nameEn: "Crisis Group",
    nameKo: "국제위기그룹",
    longNameEn: "International Crisis Group",
    hosts: ["crisisgroup.org"],
    publisherAliases: ["crisis group", "international crisis group"],
  },
  {
    id: "cnas",
    kind: "think-tank",
    nameEn: "CNAS",
    nameKo: "CNAS",
    longNameEn: "Center for a New American Security",
    longNameKo: "신미국안보센터",
    hosts: ["cnas.org"],
    publisherAliases: ["cnas", "center for a new american security"],
  },
  {
    id: "rusi",
    kind: "think-tank",
    nameEn: "RUSI",
    nameKo: "RUSI",
    longNameEn: "Royal United Services Institute",
    longNameKo: "영국왕립합동군사연구소",
    hosts: ["rusi.org"],
    publisherAliases: ["rusi", "royal united services institute"],
  },
  {
    id: "hudson",
    kind: "think-tank",
    nameEn: "Hudson Institute",
    nameKo: "허드슨연구소",
    hosts: ["hudson.org"],
    publisherAliases: ["hudson institute"],
  },
  {
    id: "kida",
    kind: "think-tank",
    nameEn: "KIDA",
    nameKo: "한국국방연구원",
    longNameEn: "Korea Institute for Defense Analyses",
    hosts: ["kida.re.kr"],
    publisherAliases: ["kida", "korea institute for defense analyses"],
  },
  {
    id: "sejong",
    kind: "think-tank",
    nameEn: "Sejong Institute",
    nameKo: "세종연구소",
    hosts: ["sejong.org"],
    publisherAliases: ["sejong institute", "the sejong institute"],
  },
  {
    id: "kinu",
    kind: "think-tank",
    nameEn: "KINU",
    nameKo: "통일연구원",
    longNameEn: "Korea Institute for National Unification",
    hosts: ["kinu.or.kr"],
    publisherAliases: ["kinu", "korea institute for national unification"],
  },
  // ── 의회 정보·국방 청문 ───────────────────────────────
  {
    id: "us-senate-intel",
    kind: "hearing",
    nameEn: "Senate Intelligence",
    nameKo: "미 상원 정보위",
    longNameEn: "Senate Select Committee on Intelligence",
    longNameKo: "미국 상원 정보위원회",
    hosts: ["intelligence.senate.gov"],
    publisherAliases: ["senate select committee on intelligence", "senate intelligence committee"],
  },
  {
    id: "us-house-intel",
    kind: "hearing",
    nameEn: "House Intelligence",
    nameKo: "미 하원 정보위",
    longNameEn: "House Permanent Select Committee on Intelligence",
    longNameKo: "미국 하원 정보위원회",
    hosts: ["intelligence.house.gov"],
    publisherAliases: ["house permanent select committee on intelligence", "house intelligence committee"],
  },
  {
    id: "us-senate-armed-services",
    kind: "hearing",
    nameEn: "Senate Armed Services",
    nameKo: "미 상원 군사위",
    longNameEn: "Senate Committee on Armed Services",
    longNameKo: "미국 상원 군사위원회",
    hosts: ["armed-services.senate.gov"],
    publisherAliases: ["senate armed services committee", "senate committee on armed services"],
  },
  {
    id: "us-house-armed-services",
    kind: "hearing",
    nameEn: "House Armed Services",
    nameKo: "미 하원 군사위",
    longNameEn: "House Armed Services Committee",
    longNameKo: "미국 하원 군사위원회",
    hosts: ["armedservices.house.gov"],
    publisherAliases: ["house armed services committee"],
  },
  // ── 정보기관 ──────────────────────────────────────────
  {
    id: "odni",
    kind: "intel-agency",
    nameEn: "ODNI",
    nameKo: "미 국가정보국",
    longNameEn: "Office of the Director of National Intelligence",
    longNameKo: "미국 국가정보국장실",
    hosts: ["dni.gov"],
    publisherAliases: ["odni", "office of the director of national intelligence"],
  },
  {
    id: "cia",
    kind: "intel-agency",
    nameEn: "CIA",
    nameKo: "미 중앙정보국",
    longNameEn: "Central Intelligence Agency",
    hosts: ["cia.gov"],
    publisherAliases: ["cia", "central intelligence agency"],
  },
  {
    id: "dia",
    kind: "intel-agency",
    nameEn: "DIA",
    nameKo: "미 국방정보국",
    longNameEn: "Defense Intelligence Agency",
    hosts: ["dia.mil"],
    publisherAliases: ["dia", "defense intelligence agency"],
  },
  {
    id: "nsa",
    kind: "intel-agency",
    nameEn: "NSA",
    nameKo: "미 국가안보국",
    longNameEn: "National Security Agency",
    hosts: ["nsa.gov"],
    publisherAliases: ["nsa", "national security agency"],
  },
  {
    id: "mi6",
    kind: "intel-agency",
    nameEn: "MI6",
    nameKo: "영국 비밀정보부",
    longNameEn: "Secret Intelligence Service (MI6)",
    longNameKo: "영국 비밀정보부(MI6)",
    hosts: ["sis.gov.uk"],
    publisherAliases: ["mi6", "secret intelligence service"],
  },
  {
    id: "mi5",
    kind: "intel-agency",
    nameEn: "MI5",
    nameKo: "영국 보안부",
    longNameEn: "Security Service (MI5)",
    longNameKo: "영국 보안부(MI5)",
    hosts: ["mi5.gov.uk"],
    publisherAliases: ["mi5", "security service"],
  },
  {
    id: "uk-mod",
    kind: "intel-agency",
    nameEn: "UK MOD",
    nameKo: "영국 국방부",
    longNameEn: "UK Ministry of Defence",
    // gov.uk는 모든 부처가 같이 쓰는 도메인이라 국방부 경로만 잡는다
    hosts: ["gov.uk", "mod.uk"],
    pathPrefixes: ["/government/organisations/ministry-of-defence", "/government/people/"],
    publisherAliases: ["ministry of defence", "uk mod", "mod"],
  },
  // ── 외국 정부·군 공개 발표 (대중국 OSINT) ──────────────
  {
    id: "taiwan-mnd",
    kind: "official",
    nameEn: "Taiwan MND",
    nameKo: "대만 국방부",
    longNameEn: "Republic of China (Taiwan) Ministry of National Defense",
    longNameKo: "대만 국방부",
    hosts: ["mnd.gov.tw"],
    publisherAliases: ["ministry of national defense", "taiwan mnd", "國防部"],
  },
  {
    id: "japan-mod",
    kind: "official",
    nameEn: "Japan MoD",
    nameKo: "일본 방위성",
    longNameEn: "Japan Ministry of Defense / Joint Staff",
    longNameKo: "일본 방위성·통합막료감부",
    hosts: ["mod.go.jp"],
    publisherAliases: ["ministry of defense", "joint staff", "統合幕僚監部", "防衛省"],
  },
  {
    id: "indopacom",
    kind: "official",
    nameEn: "INDOPACOM",
    nameKo: "미 인도태평양사령부",
    longNameEn: "US Indo-Pacific Command",
    longNameKo: "미국 인도태평양사령부",
    hosts: ["pacom.mil"],
    publisherAliases: ["indopacom", "u.s. indo-pacific command", "pacific command"],
  },
  {
    id: "casi-usaf",
    kind: "think-tank",
    nameEn: "CASI",
    nameKo: "CASI(미 공군 중국항공우주연구소)",
    longNameEn: "China Aerospace Studies Institute (US Air Force)",
    longNameKo: "미 공군 중국항공우주연구소",
    hosts: ["airuniversity.af.edu"],
    pathPrefixes: ["/casi"],
    publisherAliases: ["casi", "china aerospace studies institute"],
  },
  {
    id: "china-mnd",
    kind: "official",
    nameEn: "China MND",
    nameKo: "중국 국방부",
    longNameEn: "Ministry of National Defense of the PRC",
    longNameKo: "중화인민공화국 국방부",
    hosts: ["eng.mod.gov.cn", "mod.gov.cn"],
    publisherAliases: ["ministry of national defense", "china military online", "中国国防部"],
  },
  {
    id: "nis",
    kind: "intel-agency",
    nameEn: "NIS",
    nameKo: "국가정보원",
    longNameEn: "National Intelligence Service (South Korea)",
    hosts: ["nis.go.kr"],
    publisherAliases: ["national intelligence service"],
  },
];

/** 구글 뉴스처럼 발행처 주소를 감추는 중계 호스트 */
const AGGREGATOR_HOSTS = ["news.google.com", "news.google.co.kr"];

function normalizeHost(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

function hostMatches(host: string, domain: string): boolean {
  return host === domain || host.endsWith(`.${domain}`);
}

/**
 * 주소가 등록된 기관의 것인지 본다. 같은 호스트를 여러 기관이 쓰면(예: gov.uk) 더 긴 도메인,
 * 곧 더 좁은 쪽을 고른다.
 */
export function intelOrgForUrl(url: string | null | undefined): IntelBriefOrg | null {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  const host = normalizeHost(parsed.hostname);
  const path = parsed.pathname.toLowerCase();
  let best: IntelBriefOrg | null = null;
  let bestLen = -1;
  for (const org of INTEL_BRIEF_ORGS) {
    for (const domain of org.hosts) {
      if (!hostMatches(host, domain)) continue;
      if (org.pathPrefixes && !org.pathPrefixes.some((prefix) => path.startsWith(prefix))) continue;
      if (org.pathExcludes?.some((prefix) => path.startsWith(prefix))) continue;
      if (domain.length > bestLen) {
        best = org;
        bestLen = domain.length;
      }
    }
  }
  return best;
}

/** 발행처 표기를 비교할 수 있게 다듬는다. 구글 뉴스는 " - 이름 | (.gov)" 꼴로 준다. */
function normalizePublisherName(value: string): string {
  return value
    .split("|")[0]
    // 끝에 붙는 사이트 꼬리표 "(.gov)" "(CSIS)"를 범위를 떼고 이름만 남긴다
    .replace(/\s*\([^)]*\)\s*$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** 발행처 이름이 등록된 기관과 정확히 같을 때만 그 기관을 돌려준다. */
export function intelOrgForPublisher(publisher: string | null | undefined): IntelBriefOrg | null {
  if (!publisher) return null;
  const key = normalizePublisherName(publisher);
  if (!key) return null;
  for (const org of INTEL_BRIEF_ORGS) {
    const names = [org.nameEn, ...(org.publisherAliases ?? [])];
    if (names.some((name) => normalizePublisherName(name) === key)) return org;
  }
  return null;
}

function isAggregatorUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const host = normalizeHost(new URL(url).hostname);
    return AGGREGATOR_HOSTS.some((a) => host === a || host.endsWith(`.${a}`));
  } catch {
    return false;
  }
}

/**
 * 안보·정보 사안인지 보는 낱말. 연구소가 내는 무역·문화·기후 보고서까지 속보로 올리지 않으려고
 * 기관 확인과 따로 둔다.
 */
const SECURITY_RE = new RegExp(
  [
    // 한반도
    "north korea",
    "dprk",
    "pyongyang",
    "kim jong",
    "kaesong",
    "dmz",
    "japan sea|east sea|yellow sea",
    "south korea|rok|seoul",
    "usfk|combined forces|opia|washington declaration|extended deterrence",
    // 중국·대만
    "china|chinese|beijing|pla\\b|people's liberation army",
    "xi jinping|mss\\b|ministry of state security",
    "taiwan|taipei|strait|kinmen|matsu",
    "south china sea|east china sea|scarborough|spratly|paracel|nine[\\s-]?dash",
    "indo[\\s-]?pacific",
    // 무기·핵
    "nuclear|warhead|enrichment|reprocessing|plutonium|uranium",
    "icbm|slbm|irbm|ballistic missile|cruise missile|hypersonic|missile",
    "satellite launch|space launch|reconnaissance satellite",
    "air defense|thaad|patriot|aegis|sam\\b",
    // 러시아·중동·기타
    "russia|ukraine|kremlin|putin",
    "iran|hezbollah|houthi|hamas|syria",
    "nato|alliance|deterrence|posture|deployment|garrison|rotation",
    "arms control|new start|sanctions|export control",
    "intelligence|espionage|covert|sabotage|hybrid|disinformation|influence operation",
    "cyber|malware|ransomware|critical infrastructure",
    "hearing|testimony|briefing|assessment|threat",
    "military|defen[cs]e|armed forces|troops|exercise|drill",
    // 국문 제목·요약
    "북한|조선|평양|김정은",
    "한국|한반도|한미|주한미군|동맹|억제|전작권|한미연합",
    "중국|대만|대만해협|남중국해|인도태평양|인민해방군",
    "핵|핵무기|미사일|탄도|순항|극초음속|포사격|군사",
    "러시아|우크라이나|이란|나토|국방|안보|정보기관|사이버|청문|발표",
  ].join("|"),
  "i",
);

/** 제목·요약이 안보·정보 사안을 다루는가. 기관 이름만 보고 판단하지 않는다. */
export function isSecurityIntelText(text: string): boolean {
  return SECURITY_RE.test(text);
}

export type IntelBriefInput = {
  link?: string | null;
  publisher?: string | null;
  source?: string | null;
  title?: string | null;
  titleKo?: string | null;
  summary?: string | null;
  bodyKo?: string | null;
};

export type IntelBriefMatchedBy = "url" | "publisher";

export type IntelBriefSignal = {
  org: IntelBriefOrg;
  /** 주소로 확인했는지, 중계 주소라 발행처 이름으로 확인했는지 */
  matchedBy: IntelBriefMatchedBy;
  /** 안보·정보 사안인가. 속보 등급을 올릴지는 이 값으로 가른다. */
  securityRelevant: boolean;
};

/**
 * 한 건이 어느 기관의 브리핑인지 알아본다.
 * 주소가 기관 도메인이면 그걸로 끝내고, 구글 뉴스 중계 주소일 때만 발행처 이름을 본다.
 */
export function intelBriefFor(input: IntelBriefInput): IntelBriefSignal | null {
  const text = `${input.title ?? ""} ${input.titleKo ?? ""} ${input.summary ?? ""} ${input.bodyKo ?? ""}`;
  const byUrl = intelOrgForUrl(input.link);
  if (byUrl) {
    return { org: byUrl, matchedBy: "url", securityRelevant: isSecurityIntelText(text) };
  }
  if (!isAggregatorUrl(input.link)) return null;
  const byPublisher = intelOrgForPublisher(input.publisher);
  if (!byPublisher) return null;
  return { org: byPublisher, matchedBy: "publisher", securityRelevant: isSecurityIntelText(text) };
}

/** 속보 등급의 충격 축에 얹는 바닥값. 확인된 기관의 안보 브리핑일 때만 3. */
export const INTEL_BRIEF_IMPACT_FLOOR = 3;

export function intelBriefImpactFloor(input: IntelBriefInput): 0 | typeof INTEL_BRIEF_IMPACT_FLOOR {
  const signal = intelBriefFor(input);
  return signal?.securityRelevant ? INTEL_BRIEF_IMPACT_FLOOR : 0;
}

const KIND_LABEL: Record<IntelBriefKind, { ko: string; en: string }> = {
  "think-tank": { ko: "싱크탱크", en: "Think tank" },
  hearing: { ko: "의회 청문", en: "Congressional hearing" },
  "intel-agency": { ko: "정보기관 발표", en: "Intel agency" },
  official: { ko: "정부·기구 발표", en: "Official release" },
};

export function intelOrgName(org: IntelBriefOrg, lang: "ko" | "en"): string {
  return lang === "en" ? org.nameEn : org.nameKo;
}

export function intelOrgLongName(org: IntelBriefOrg, lang: "ko" | "en"): string {
  if (lang === "en") return org.longNameEn ?? org.nameEn;
  return org.longNameKo ?? org.nameKo;
}

export function intelBriefKindLabel(kind: IntelBriefKind, lang: "ko" | "en"): string {
  return KIND_LABEL[kind][lang];
}

/** 상단 줄에 올릴 때 쓰는 제목 */
export const INTEL_BRIEF_STRIP_LABEL = {
  ko: "싱크탱크·정보 브리핑",
  en: "Think tank & intel briefs",
} as const;

export type IntelBriefListItem<T> = {
  item: T;
  signal: IntelBriefSignal;
};

export type PickIntelBriefsOpts = {
  limit?: number;
  now?: number;
  /** 이 시간보다 오래된 글은 위 줄에서 뺀다. 기본 48시간. */
  maxAgeHours?: number;
};

/**
 * 목록 위 줄에 올릴 최신 브리핑. 기관 하나가 여러 건을 차지하지 않게 기관별로 가장 최근 한 건만 남긴다.
 * 기관·성격은 확인된 것만 쓰고, 오래된 글은 뺀다.
 */
export function pickLatestIntelBriefs<T extends IntelBriefInput & { pubDate?: string | null }>(
  items: readonly T[],
  opts: PickIntelBriefsOpts = {},
): Array<IntelBriefListItem<T>> {
  const limit = opts.limit ?? 4;
  const now = opts.now ?? Date.now();
  const maxAgeMs = (opts.maxAgeHours ?? 48) * 3_600_000;
  const best = new Map<string, IntelBriefListItem<T>>();

  for (const item of items) {
    const signal = intelBriefFor(item);
    if (!signal?.securityRelevant) continue;
    const at = item.pubDate ? Date.parse(item.pubDate) : Number.NaN;
    if (!Number.isFinite(at) || at > now + 3_600_000) continue;
    if (now - at > maxAgeMs) continue;
    const prev = best.get(signal.org.id);
    if (prev) {
      const prevAt = prev.item.pubDate ? Date.parse(prev.item.pubDate) : 0;
      if (at <= prevAt) continue;
    }
    best.set(signal.org.id, { item, signal });
  }

  return [...best.values()]
    .sort((a, b) => Date.parse(b.item.pubDate ?? "") - Date.parse(a.item.pubDate ?? ""))
    .slice(0, limit);
}
