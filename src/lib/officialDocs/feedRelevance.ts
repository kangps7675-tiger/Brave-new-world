import { decodeHtmlEntities } from "@/lib/htmlEntities";

/**
 * 의회·정부·국제기구의 일반 피드(법안·보도자료·발간물)에서 국방·외교·안보·제재·수출통제·관세·통상·대외원조·
 * 핵·에너지 안보·거시경제와 닿는 항목만 남긴다.
 *
 * 의회 법안 피드는 우편시설 지정·기념일 결의처럼 민생·지역 잡무가 대부분이고, 독일 연방의회·일본 방위성·
 * 국회도서관 같은 곳의 피드도 조직 개편·행사 안내가 섞인다. `officialFeeds.json`에서 `filter: "security"`로
 * 표시한 피드에만 건다(기존 피드는 손대지 않는다).
 *
 * 낱말은 영어·한국어·일본어·독일어·프랑스어·스페인어·이탈리아어·스웨덴어·노르웨이어를 두른다.
 * 국가·지역 이름과 에너지·거시 낱말까지 넓게 보므로, 남은 항목이 모두 안보 사안이라는 뜻은 아니다
 * (단서일 뿐이고 최종 근거 판단은 다른 단계가 한다).
 */
const RELEVANCE = new RegExp(
  [
    // 영어 — 국방·외교·안보·분쟁
    String.raw`\b(defen[cs]e|military|armed forces|army|navy|air force|missile|nuclear|proliferation|nonproliferation|weapons?|munitions?|NATO|troops?|national security|homeland security|intelligence|cyber\w*|espionage|sabotage|terror\w*|ceasefire|conflict|wartime|war\b|sanctions?|embargo(?:es)?|restrictive measures|export controls?|export restrictions?|export administration|diplomat\w*|foreign (?:affairs|policy|minister|ministry|relations)|embassy|consulate|treaty|treaties|alliance|summit|bilateral|multilateral|sovereignty|annexation|occupation|human rights|United Nations|Security Council|General Assembly|enlargement|accession)\b`,
    // 영어 — 통상·에너지·기술·거시
    String.raw`\b(tariffs?|customs|trade (?:agreement|deal|policy|negotiations|war|relations|barriers?|remedy)|free trade|fisheries|fishing|WTO|World Trade Organization|supply chains?|critical minerals?|rare earths?|semiconductors?|advanced computing|artificial intelligence|quantum|inflation|interest rates?|monetary policy|central bank|fiscal|budget|debt|GDP|econom(?:y|ic|ics)|recession|energy security|energy|oil|petroleum|LNG|liquefied natural gas|pipeline|power grid|electricity grid|grid security|greenhouse|emissions?|decarbon\w*|investment|exports?|imports?)\b`,
    // 영어 — 국가·지역·행위자
    String.raw`\b(Russia\w*|Ukraine\w*|Moldova|China|Chinese|Taiwan\w*|Iran\w*|North Korea\w*|DPRK|Israel\w*|Gaza|Hamas|Hezbollah|Houthi\w*|Syria\w*|Venezuela\w*|Cuba\w*|Belarus\w*|Red Sea|Hormuz|South China Sea|Indo-Pacific|Middle East|Baltic\w*|Arctic|Sahel|Sudan|Yemen\w*|Lebanon|Pakistan\w*|Afghan\w*|Myanmar|Korea\w*|Japan\w*|Türkiye|Turkey)\b`,
    // 한국어
    String.raw`국방|군사|병력|무기|미사일|핵무기|비핵|원자력|원전|핵확산|방산|방위|합참|국군|전쟁|휴전|분쟁|테러|사이버|안보|외교|외무|영사|정상회담|정상회의|조약|협정|동맹|수교|유엔|나토|유럽연합|북한|중국|미국|일본|러시아|우크라이나|대만|이스라엘|이란|중동|홍해|호르무즈|남중국해|인도태평양|제재|수출통제|수출 규제|관세|통상|무역|공급망|핵심광물|희토류|반도체|첨단|인공지능|에너지|유가|파이프라인|전력망|예산|재정|경제|금리|물가|환율|성장률|고용|부채|세제|세입|세출|추경|국제`,
    // 일본어
    String.raw`防衛|国防|自衛隊|軍事|安全保障|安保|兵器|ミサイル|核兵器|非核|原子力|原発|サイバー|テロ|戦争|紛争|平和|同盟|条約|協定|外交|外務|大使|領事|首脳|会談|北朝鮮|中国|米国|アメリカ|ロシア|ウクライナ|台湾|イスラエル|イラン|中東|紅海|ホルムズ|南シナ海|インド太平洋|制裁|輸出管理|輸出規制|関税|通商|貿易|輸入|輸出|供給網|サプライチェーン|半導体|希少|鉱物|エネルギー|石油|ガス|電力|予算|財政|経済|金融|物価|金利|成長|雇用|税制`,
    // 독일어
    String.raw`Verteidigung|Bundeswehr|Militär|Streitkräfte|Sicherheit|Außenpolitik|Außenminister|Diplomat\w*|Botschaft|Konsulat|Gipfel|Vertrag|Krieg|Konflikt|\bWaffen\b|Munition|Rakete|Cyber|Terror|Sanktion\w*|Embargo|Exportkontrolle|Ausfuhr\w*|Einfuhr\w*|\bZoll\b|\bHandel\b|Wirtschaft|Haushalt|Finanzen|Inflation|Zins\w*|Energie|Kernkraft|Atom\w*|Öl\b|Gas\b|Stromnetz|Lieferkette\w*|Halbleiter\w*|Rohstoff\w*|künstliche Intelligenz|Russland|Ukraine|China|Taiwan|Nordkorea|Iran|Israel|Nahost|Syrien|Venezuela|Belarus|Indopazifik`,
    // 프랑스어
    String.raw`défense|armées|militaire|sécurité|affaires étrangères|diplomatie|diplomatique|ambassade|traité|traités|alliance|sommet|guerre|conflit|\barmes?\b|missile|dissuasion|nucléaire|cyber|terror\w*|sanction\w*|embargo|contrôle des exportations|exportation\w*|importation\w*|douane\w*|tarif\w*|commerce|économi\w*|budget|finances|inflation|taux d'intérêt|énergie|pétrole|\bgaz\b|électricité|approvisionnement|semi-conducteur\w*|matériaux critiques|intelligence artificielle|Russie|Ukraine|Chine|Taïwan|Corée du Nord|Iran|Israël|Proche-Orient|Syrie|Venezuela|Biélorussie|Indo-Pacifique|ratification|convention`,
    // 스페인어
    String.raw`defensa|ejército|militar|seguridad|exteriores|asuntos exteriores|diplomac\w*|embajada|tratado|alianza|guerra|conflicto|\barmas?\b|misil|nuclear|\bOTAN\b|\bONU\b|Naciones Unidas|sanciones|embargo|control de exportaciones|arancel\w*|aduanas|comercio|economía|presupuestos|inflación|energía|petróleo|\bgas\b|electricidad|cadena de suministro|semiconductores|inteligencia artificial|Rusia|Ucrania|China|Taiwán|Corea del Norte|Irán|Israel|Gaza|Oriente Medio|Siria|Venezuela|Bielorrusia`,
    // 이탈리아어
    String.raw`difesa|militare|sicurezza|esteri|affari esteri|diplomazia|ambasciata|trattato|alleanza|guerra|conflitto|\barmi\b|missile|nucleare|\bNATO\b|\bONU\b|sanzioni|embargo|controllo delle esportazioni|dazi|dogana|commercio|economia|bilancio|inflazione|energia|petrolio|\bgas\b|elettricità|semiconduttori|intelligenza artificiale|Russia|Ucraina|Cina|Taiwan|Corea del Nord|Iran|Israele|Gaza|Medio Oriente|Siria|Venezuela|Bielorussia`,
    // 스웨덴어
    String.raw`försvar|militär|säkerhet|utrikes|diplomat\w*|ambassad|fördrag|allians|krig|konflikt|vapen|missil|kärnvapen|\bNATO\b|\bFN\b|sanktioner|exportkontroll|tull|handel|ekonomi|budget|finans|inflation|energi|olja|\bgas\b|\bel\b|halvledare|konstgjord intelligens|Ryssland|Ukraina|Kina|Taiwan|Nordkorea|Iran|Israel|Gaza|Mellanöstern|Syrien|Venezuela|Belarus|EU-medlemskap`,
    // 노르웨이어
    String.raw`forsvar|militær|sikkerhet|utenriks|diplomati|ambassade|traktat|allianse|krig|konflikt|våpen|missil|atomvåpen|\bNATO\b|\bFN\b|sanksjoner|eksportkontroll|toll|handel|økonomi|budsjett|finans|inflasjon|energi|olje|gass|strøm|halvledere|kunstig intelligens|Russland|Ukraina|Kina|Taiwan|Nord-Korea|Iran|Israel|Gaza|Midtøsten|Syria|Venezuela|Belarus`,
  ].join("|"),
  "i",
);

/** 제목·요약이 국방·외교·안보·제재·통상·거시와 닿는가 */
export function securityRelevant(title: string, summary = ""): boolean {
  const text = decodeHtmlEntities(`${title ?? ""} ${summary ?? ""}`)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return false;
  return RELEVANCE.test(text);
}
