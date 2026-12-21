import { issuerNameEn, issuerNameKo } from "@/lib/countryName";

/**
 * 공식 문서의 발행처를 독자가 읽는 이름으로 적는다.
 *
 * 문서 행의 `agency`는 연방관보·중앙은행 문서에만 차 있고, 나머지는 비어 있다. 그 자리에 `issuerId`(ISO 국가 코드)를
 * 그대로 넣었더니 메일에 "ir가 12월 16일에 낸 보도자료", "[11] gb"처럼 코드가 찍혔다(2026-12-17 심층 보고서).
 * 같은 나라라도 이란 국영 IRNA 통신과 이란 대통령실은 다른 발행처이므로, 나라 이름보다 원문 주소의 기관을 먼저 본다.
 *
 * 순서: 기관 이름(agency) → 원문 주소로 아는 기관 → 국제기구 이름 → "○○ 정부" → 코드 대문자.
 */

type Name = { ko: string; en: string };

/** `src/data/officialFeeds.json`과 워커 내장 피드가 쓰는 원문 주소. 하위 도메인까지 맞춘다. */
const HOSTS: ReadonlyArray<readonly [string, Name]> = [
  // 주요국 군·국방부·정부 대변인·국영통신 (2026-12-21 추가)
  ["mnd.go.kr", { ko: "대한민국 국방부", en: "Ministry of National Defense of the Republic of Korea" }],
  ["jcs.mil.kr", { ko: "대한민국 합동참모본부", en: "Joint Chiefs of Staff of the Republic of Korea" }],
  ["mofa.go.kr", { ko: "대한민국 외교부", en: "Ministry of Foreign Affairs of the Republic of Korea" }],
  ["unikorea.go.kr", { ko: "대한민국 통일부", en: "Ministry of Unification of the Republic of Korea" }],
  ["kantei.go.jp", { ko: "일본 총리관저·내각관방", en: "Prime Minister's Office of Japan" }],
  ["mofa.go.jp", { ko: "일본 외무성", en: "Ministry of Foreign Affairs of Japan" }],
  ["mofa.gov.tw", { ko: "대만 외교부", en: "Ministry of Foreign Affairs, Republic of China (Taiwan)" }],
  ["defense.gouv.fr", { ko: "프랑스 국방부", en: "French Ministry of the Armed Forces" }],
  ["bmvg.de", { ko: "독일 연방 국방부", en: "German Federal Ministry of Defence" }],
  ["bundeswehr.de", { ko: "독일 연방군(Bundeswehr)", en: "German Armed Forces (Bundeswehr)" }],
  ["defensa.gob.es", { ko: "스페인 국방부", en: "Spanish Ministry of Defence" }],
  ["kaitseministeerium.ee", { ko: "에스토니아 국방부", en: "Estonian Ministry of Defence" }],
  ["mil.ee", { ko: "에스토니아 방위군", en: "Estonian Defence Forces" }],
  ["mod.gov.lv", { ko: "라트비아 국방부", en: "Ministry of Defence of the Republic of Latvia" }],
  ["mod.gov.in", { ko: "인도 국방부", en: "Ministry of Defence of India" }],
  ["difesa.it", { ko: "이탈리아 국방부", en: "Italian Ministry of Defence" }],
  ["defensie.nl", { ko: "네덜란드 국방부", en: "Ministry of Defence of the Netherlands" }],
  ["forsvarsmakten.se", { ko: "스웨덴 방위군", en: "Swedish Armed Forces" }],
  ["defmin.fi", { ko: "핀란드 국방부", en: "Finnish Ministry of Defence" }],
  ["puolustusvoimat.fi", { ko: "핀란드 방위군", en: "Finnish Defence Forces" }],
  ["kam.lt", { ko: "리투아니아 국방부", en: "Lithuanian Ministry of National Defence" }],
  ["mapn.ro", { ko: "루마니아 국방부", en: "Romanian Ministry of National Defence" }],
  ["mod.mil.gr", { ko: "그리스 국방부", en: "Hellenic Ministry of National Defence" }],
  ["mfa.ir", { ko: "이란 외무부", en: "Ministry of Foreign Affairs of Iran" }],
  ["en.irna.ir", { ko: "이란 국영 IRNA 통신", en: "IRNA (Iranian state news agency)" }],
  ["irna.ir", { ko: "이란 국영 IRNA 통신", en: "IRNA (Iranian state news agency)" }],
  ["president.ir", { ko: "이란 대통령실", en: "Office of the President of Iran" }],
  ["state.gov", { ko: "미국 국무부", en: "U.S. Department of State" }],
  ["whitehouse.gov", { ko: "백악관", en: "The White House" }],
  ["defense.gov", { ko: "미국 국방부", en: "U.S. Department of Defense" }],
  ["war.gov", { ko: "미국 국방부", en: "U.S. Department of Defense" }],
  ["federalregister.gov", { ko: "미국 연방관보", en: "U.S. Federal Register" }],
  ["federalreserve.gov", { ko: "미국 연방준비제도", en: "Federal Reserve" }],
  ["eia.gov", { ko: "미국 에너지정보청(EIA)", en: "U.S. Energy Information Administration" }],
  ["kremlin.ru", { ko: "크렘린(러시아 대통령실)", en: "The Kremlin" }],
  ["mid.ru", { ko: "러시아 외무부", en: "Russian Ministry of Foreign Affairs" }],
  ["mfa.gov.tr", { ko: "튀르키예 외교부", en: "Turkish Ministry of Foreign Affairs" }],
  ["auswaertiges-amt.de", { ko: "독일 외무부", en: "German Federal Foreign Office" }],
  ["bundesregierung.de", { ko: "독일 연방정부", en: "German Federal Government" }],
  ["esteri.it", { ko: "이탈리아 외무부", en: "Italian Ministry of Foreign Affairs" }],
  ["pib.gov.in", { ko: "인도 정부 공보국(PIB)", en: "Press Information Bureau of India" }],
  ["gov.uk", { ko: "영국 정부", en: "UK Government" }],
  ["europarl.europa.eu", { ko: "유럽의회", en: "European Parliament" }],
  ["ecb.europa.eu", { ko: "유럽중앙은행", en: "European Central Bank" }],
  ["ec.europa.eu", { ko: "유럽연합 집행위원회", en: "European Commission" }],
  ["news.un.org", { ko: "유엔 뉴스", en: "UN News" }],
  ["press.un.org", { ko: "유엔", en: "United Nations" }],
  ["iaea.org", { ko: "국제원자력기구(IAEA)", en: "IAEA" }],
  ["nato.int", { ko: "나토", en: "NATO" }],
  ["president.gov.ua", { ko: "우크라이나 대통령실", en: "Office of the President of Ukraine" }],
  ["foreignminister.gov.au", { ko: "호주 외교장관실", en: "Australian Minister for Foreign Affairs" }],
  ["mfa.gov.lv", { ko: "라트비아 외교부", en: "Latvian Ministry of Foreign Affairs" }],
  ["um.fi", { ko: "핀란드 외교부", en: "Finnish Ministry for Foreign Affairs" }],
  ["mfa.gov.md", { ko: "몰도바 외교부", en: "Moldovan Ministry of Foreign Affairs" }],
  ["boj.or.jp", { ko: "일본은행", en: "Bank of Japan" }],
  ["mnd.gov.tw", { ko: "대만 국방부", en: "Taiwan Ministry of National Defense" }],
  ["mod.go.jp", { ko: "일본 방위성·통합막료감부", en: "Japan Ministry of Defense / Joint Staff" }],
  ["pacom.mil", { ko: "미 인도태평양사령부", en: "US Indo-Pacific Command" }],
  ["hoa.africom.mil", { ko: "아프리카의 뿔 합동전력사령부", en: "Combined Joint Task Force – Horn of Africa" }],
  ["eucom.mil", { ko: "미 유럽사령부", en: "US European Command" }],
  ["africom.mil", { ko: "미 아프리카사령부", en: "US Africa Command" }],
  ["southcom.mil", { ko: "미 남부사령부", en: "US Southern Command" }],
  ["stratcom.mil", { ko: "미 전략사령부", en: "US Strategic Command" }],
  ["spacecom.mil", { ko: "미 우주사령부", en: "US Space Command" }],
  ["cybercom.mil", { ko: "미 사이버사령부", en: "US Cyber Command" }],
  ["northcom.mil", { ko: "미 북부사령부", en: "US Northern Command" }],
  ["socom.mil", { ko: "미 특수작전사령부", en: "U.S. Special Operations Command" }],
  ["usfk.mil", { ko: "주한미군", en: "U.S. Forces Korea" }],
  ["usfj.mil", { ko: "주일미군", en: "U.S. Forces Japan" }],
  ["europeafrica.army.mil", { ko: "미 유럽·아프리카 육군", en: "U.S. Army Europe and Africa" }],
  ["dvidshub.net", { ko: "미 국방부 DVIDS(공식 배포 허브)", en: "DVIDS (U.S. DoD distribution hub)" }],
  ["spaceforce.mil", { ko: "미 우주군", en: "US Space Force" }],
  ["c7f.navy.mil", { ko: "미 제7함대", en: "U.S. 7th Fleet" }],
  ["c6f.navy.mil", { ko: "미 제6함대", en: "U.S. 6th Fleet" }],
  ["cusnc.navy.mil", { ko: "미 중부해군·제5함대", en: "U.S. Naval Forces Central Command / 5th Fleet" }],
  ["navy.mil", { ko: "미 해군", en: "US Navy" }],
  ["pacaf.af.mil", { ko: "미 태평양공군", en: "Pacific Air Forces" }],
  ["usafe.af.mil", { ko: "미 유럽·아프리카공군", en: "U.S. Air Forces in Europe – Air Forces Africa" }],
  ["afcent.af.mil", { ko: "미 중부공군", en: "U.S. Air Forces Central" }],
  ["iiimef.marines.mil", { ko: "미 제3해병원정군", en: "III Marine Expeditionary Force" }],
  ["vcorps.army.mil", { ko: "미 육군 제5군단", en: "U.S. Army V Corps" }],
  ["af.mil", { ko: "미 공군", en: "US Air Force" }],
  ["marines.mil", { ko: "미 해병대", en: "US Marine Corps" }],
  ["uscg.mil", { ko: "미 해안경비대", en: "US Coast Guard" }],
  ["airuniversity.af.edu", { ko: "미 공군대학 CASI", en: "US Air Force CASI" }],
  ["mofcom.gov.cn", { ko: "중국 상무부", en: "China Ministry of Commerce" }],
  ["msa.gov.cn", { ko: "중국 해사국", en: "China Maritime Safety Administration" }],
  ["iranintl.com", { ko: "이란 인터내셔널", en: "Iran International" }],
  ["tasnimnews.com", { ko: "타스님 통신", en: "Tasnim News Agency" }],
  ["centcom.mil", { ko: "미 중부사령부", en: "US Central Command" }],
  ["ofac.treasury.gov", { ko: "미 재무부 해외자산통제국(OFAC)", en: "OFAC" }],
  ["cisa.gov", { ko: "미 CISA", en: "CISA" }],
  ["fbi.gov", { ko: "미 연방수사국(FBI)", en: "FBI" }],
  ["europol.europa.eu", { ko: "유로폴", en: "Europol" }],
  ["criticalthreats.org", { ko: "AEI 크리티컬 스레츠", en: "AEI Critical Threats" }],
  ["isis-online.org", { ko: "ISIS(위스콘신 프로젝트)", en: "Institute for Science and International Security" }],
  ["understandingwar.org", { ko: "전쟁연구소(ISW)", en: "Institute for the Study of War" }],
  // 의회·조사기관·국제기구 (2026-12-21 추가)
  ["bills.parliament.uk", { ko: "영국 의회 법안", en: "UK Parliament Bills" }],
  ["commonslibrary.parliament.uk", { ko: "영국 하원 도서관", en: "House of Commons Library" }],
  ["parliament.uk", { ko: "영국 의회", en: "UK Parliament" }],
  ["bundestag.de", { ko: "독일 연방의회", en: "German Bundestag" }],
  ["assembly.go.kr", { ko: "대한민국 국회", en: "National Assembly of the Republic of Korea" }],
  ["nabo.go.kr", { ko: "국회예산정책처(NABO)", en: "National Assembly Budget Office (NABO)" }],
  ["shugiin.go.jp", { ko: "일본 중의원", en: "House of Representatives of Japan" }],
  ["sangiin.go.jp", { ko: "일본 참의원", en: "House of Councillors of Japan" }],
  ["ndl.go.jp", { ko: "일본 국립국회도서관", en: "National Diet Library of Japan" }],
  ["cbo.gov", { ko: "미 의회예산처(CBO)", en: "Congressional Budget Office" }],
  ["gao.gov", { ko: "미 회계감사원(GAO)", en: "U.S. Government Accountability Office" }],
  ["consilium.europa.eu", { ko: "유럽연합 이사회", en: "Council of the European Union" }],
  ["commission.europa.eu", { ko: "유럽연합 집행위원회", en: "European Commission" }],
  ["eur-lex.europa.eu", { ko: "EUR-Lex(유럽연합 법령)", en: "EUR-Lex (European Union law)" }],
  ["wto.org", { ko: "세계무역기구(WTO)", en: "World Trade Organization" }],
  ["oecd.org", { ko: "경제협력개발기구(OECD)", en: "OECD" }],
  ["bis.org", { ko: "국제결제은행(BIS)", en: "Bank for International Settlements" }],
  ["opcw.org", { ko: "화학무기금지기구(OPCW)", en: "Organisation for the Prohibition of Chemical Weapons" }],
  ["exteriores.gob.es", { ko: "스페인 외교부", en: "Spanish Ministry of Foreign Affairs" }],
  ["lamoncloa.gob.es", { ko: "스페인 정부(라 몽클로아)", en: "Government of Spain (La Moncloa)" }],
  ["governo.it", { ko: "이탈리아 총리실", en: "Italian Presidency of the Council of Ministers" }],
  ["assemblee-nationale.fr", { ko: "프랑스 국민의회", en: "French National Assembly" }],
  ["regeringen.se", { ko: "스웨덴 정부", en: "Government of Sweden" }],
  ["regjeringen.no", { ko: "노르웨이 정부", en: "Government of Norway" }],
  ["newsd.admin.ch", { ko: "스위스 연방정부", en: "Swiss Federal Government" }],
  ["admin.ch", { ko: "스위스 연방정부", en: "Swiss Federal Government" }],
  // —— 교전국·당사자 발원(러시아·중국·이란·후티·북한·이스라엘·헤즈볼라·하마스·우크라이나·쿠바·베네수엘라) ——
  ["mil.ru", { ko: "러시아 국방부", en: "Russian Ministry of Defence" }],
  ["tass.com", { ko: "타스 통신(국영)", en: "TASS (Russian state news agency)" }],
  ["tass.ru", { ko: "타스 통신(국영)", en: "TASS (Russian state news agency)" }],
  ["ria.ru", { ko: "리아노보시티(국영)", en: "RIA Novosti (state-owned)" }],
  ["sputnikglobe.com", { ko: "스푸트니크(국영)", en: "Sputnik (state-owned)" }],
  ["tvzvezda.ru", { ko: "즈베즈다 TV(국방부 채널)", en: "Zvezda TV (Russian Defence Ministry channel)" }],
  ["rg.ru", { ko: "로시스카야 가제타(정부 기관지)", en: "Rossiyskaya Gazeta (Russian government newspaper)" }],
  ["ecns.cn", { ko: "중국신문사(中新社·국영)", en: "China News Service (state-owned)" }],
  ["chinanews.com.cn", { ko: "중국신문망(中新网)", en: "China News Service (Chinanews)" }],
  ["81.cn", { ko: "중국군망(81.cn)", en: "China Military Online (81.cn)" }],
  ["sepahnews.ir", { ko: "세파 뉴스(IRGC 공식)", en: "Sepah News (IRGC official)" }],
  ["t.me", { ko: "텔레그램 공식 채널", en: "Telegram official channel" }],
  ["mod.gov.cn", { ko: "중국 국방부", en: "China Ministry of National Defense" }],
  ["mfa.gov.cn", { ko: "중국 외교부", en: "China Ministry of Foreign Affairs" }],
  ["fmprc.gov.cn", { ko: "중국 외교부", en: "China Ministry of Foreign Affairs" }],
  ["globaltimes.cn", { ko: "글로벌타임스(당 관영)", en: "Global Times (CCP-affiliated)" }],
  ["cgtn.com", { ko: "CGTN(중국 국영방송)", en: "CGTN (Chinese state broadcaster)" }],
  ["isna.ir", { ko: "이란 학생통신 ISNA", en: "ISNA (Iranian Students' News Agency)" }],
  ["saba.ye", { ko: "예멘 사바 통신(후티 측)", en: "SABA (Houthi-run Yemeni news agency)" }],
  ["26sepnews.net", { ko: "예멘 정부군 26 September", en: "26 September (Yemeni government forces)" }],
  ["kcna.kp", { ko: "조선중앙통신(KCNA)", en: "KCNA (Korean Central News Agency)" }],
  ["idf.il", { ko: "이스라엘 방위군(IDF)", en: "Israel Defense Forces (IDF)" }],
  ["almanar.com.lb", { ko: "알마나르(헤즈볼라 계열)", en: "Al-Manar (Hezbollah-affiliated)" }],
  ["palinfo.com", { ko: "팔레스타인 인포메이션 센터(하마스 계열)", en: "Palestine Information Center (Hamas-affiliated)" }],
  ["mod.gov.ua", { ko: "우크라이나 국방부", en: "Ministry of Defence of Ukraine" }],
  ["armyinform.com.ua", { ko: "아미인폼(국방부 통신)", en: "ArmyInform (Ukrainian MoD news agency)" }],
  ["plenglish.com", { ko: "프렌사 라티나(국영 통신)", en: "Prensa Latina (Cuban state news agency)" }],
  ["cubadebate.cu", { ko: "쿠바데바테(국영 매체)", en: "Cubadebate (Cuban state media)" }],
  ["radiohc.cu", { ko: "라디오 아바나 쿠바(국영)", en: "Radio Havana Cuba (state radio)" }],
  ["mppre.gob.ve", { ko: "베네수엘라 외무부", en: "Venezuela Ministry of Foreign Affairs" }],
];

/** `agency` 칸에 영어로 들어오는 기관 이름 가운데 한국어 표기가 정해진 것 */
const AGENCY_KO: Record<string, string> = {
  "Federal Reserve": "미국 연방준비제도",
  "Energy Information Administration": "미국 에너지정보청(EIA)",
  "European Central Bank": "유럽중앙은행",
  "Bank of Japan": "일본은행",
  "U.S. Coast Guard": "미 해안경비대",
  "U.S. Southern Command": "미 남부사령부",
  "U.S. Strategic Command": "미 전략사령부",
  "U.S. Forces Korea": "주한미군",
  "U.S. Forces Japan": "주일미군",
  "U.S. Special Operations Command": "미 특수작전사령부",
  "U.S. 7th Fleet": "미 제7함대",
  "U.S. Naval Forces Central Command / U.S. 5th Fleet": "미 중부해군·제5함대",
  "U.S. Naval Forces Europe-Africa / U.S. Sixth Fleet": "미 유럽·아프리카해군·제6함대",
  "III Marine Expeditionary Force": "미 제3해병원정군",
  "Joint Region Marianas": "괌 합동지역사령부",
  "U.S. Naval Base Guam": "미 해군 괌기지",
  "U.S. Army V Corps": "미 육군 제5군단",
  "Combined Joint Task Force – Horn of Africa": "아프리카의 뿔 합동전력사령부",
  "Pacific Air Forces": "미 태평양공군",
  "U.S. Air Forces in Europe – Air Forces Africa": "미 유럽·아프리카공군",
  "U.S. Air Forces Central": "미 중부공군",
  "Alaskan NORAD Region / Alaskan Command / 11th Air Force": "미 알래스카 NORAD지역·알래스카사령부·제11공군",
  "U.S. Northern Command": "미 북부사령부",
  "U.S. Space Command": "미 우주사령부",
  "U.S. Transportation Command": "미 수송사령부",
  "U.S. European Command": "미 유럽사령부",
  "U.S. Africa Command": "미 아프리카사령부",
  "U.S. Navy Support Facility Diego Garcia": "미 해군 디에고가르시아 지원기지",
  "Naval Station Guantanamo Bay": "관타나모만 해군기지",
  "Naval Air Station Sigonella": "시고넬라 해군항공기지",
  "AFN Rota": "로타 해군기지(AFN Rota)",
  "Commander, Naval Forces Japan": "미 해군 일본지역사령부(CNFJ)",
  "8th Army": "미 제8군",
  "Seventh Air Force": "미 제7공군",
};

const ORG_IDS = new Set(["nato", "eu", "un", "iaea", "imo", "opec", "imf", "icrc", "wto", "oecd", "bis", "opcw"]);

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

function byHost(url: string): Name | null {
  const host = hostOf(url);
  if (!host) return null;
  for (const [suffix, name] of HOSTS) {
    if (host === suffix || host.endsWith(`.${suffix}`)) return name;
  }
  return null;
}

/** 같은 호스트라도 부처별 경로가 갈리는 곳(폴란드 정부 포털 gov.pl)은 경로로 먼저 가린다 */
const PATH_RULES: ReadonlyArray<readonly [RegExp, Name]> = [
  [
    /^https?:\/\/(?:www\.)?gov\.pl\/web\/(?:obrona-narodowa|national-defence)\//i,
    { ko: "폴란드 국방부", en: "Polish Ministry of National Defence" },
  ],
];

function byPath(url: string): Name | null {
  for (const [re, name] of PATH_RULES) if (re.test(url)) return name;
  return null;
}

/** 두세 글자 소문자 코드처럼 보이는 값은 이름으로 쓰지 않는다 */
function looksLikeCode(value: string): boolean {
  return /^[a-z]{2,4}$/.test(value);
}

export function docIssuerName(
  doc: { agency?: string | null; issuerId?: string | null; url?: string | null },
  lang: "ko" | "en",
): string {
  const ko = lang === "ko";
  const agency = (doc.agency ?? "").trim();
  if (agency && !looksLikeCode(agency)) return ko ? AGENCY_KO[agency] ?? agency : agency;

  const path = byPath(doc.url ?? "");
  if (path) return ko ? path.ko : path.en;

  const host = byHost(doc.url ?? "");
  if (host) return ko ? host.ko : host.en;

  const id = (doc.issuerId || agency || "").trim().toLowerCase();
  if (!id) return "";
  const name = ko ? issuerNameKo(id) : issuerNameEn(id);
  // 국가 이름을 못 찾으면 코드 대문자가 돌아온다 — 거기에 "정부"를 붙이지 않는다
  if (ORG_IDS.has(id) || name === id.toUpperCase()) return name;
  return ko ? `${name} 정부` : `Government of ${name}`;
}
