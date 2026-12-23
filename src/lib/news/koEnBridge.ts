/**
 * 한국어 단신 한-영 매칭 브릿지.
 *
 * 화면에 뜨는 한국어 속보 가운데 원문 영어 제목·본문이 없는 글은 매칭 글에 라틴 낱말이
 * 거의 없다. 핵심어 겹침을 세는 쪽(`strictMatch.coreTerms`)은 영어 낱말만 보므로,
 * 그런 글은 핵심어가 비어 공식 문서·수집 문서·같은 사건 기사와 맞물리지 못한다.
 *
 * 그래서 한국어 핵심 지명·기관명·제재·에너지·해협·무기·거시·사이버 용어가 보이면
 * 그 자리에 맞는 영문 정규 토큰을 매칭 글 끝에 덧붙인다. 기존 문장은 그대로 두고
 * 토큰만 보태므로, `regionMismatch`·`talksOnly`·`macroDocFlashMatch` 같은 가드가 읽는
 * 앞선 낱말과 규칙은 바꾸지 않는다. 오히려 한국어 글에 지역·전선 낱말이 생겨
 * 다른 전선 문서를 막는 쪽으로 더 엄격해진다.
 *
 * 규칙
 *  - 한글이 없으면 그대로 돌려준다(영어 글은 결과가 달라지지 않는다).
 *  - 이미 본문에 있는 영문 낱말은 다시 붙이지 않는다(같은 글을 두 번 거쳐도 결과가 같다).
 *  - 한 낱말이 다른 낱말 안에 들어가면 읽지 않는다(인도네시아 ≠ 인도, 이란성 ≠ 이란).
 *  - 추측해서 낱말을 만들지 않는다. 아래 표에 적은 낱말만 잇는다.
 *
 * 이 파일은 순수 함수만 둔다(React·네트워크·저장소 없음).
 */

type BridgeRow = readonly [RegExp, string];

/**
 * 한국어 낱말 → 영문 정규 토큰.
 *
 * 토큰은 문서 제목·요약에 실제로 자주 쓰는 꼴로 적는다. 지명은 문서 태그·지역 전선
 * (`regionMismatch`)이 알아보는 꼴이어야 하고, 사안 낱말은 `coreTerms`가 세는 네 글자 이상
 * 낱말이어야 한다(US·EU·UN처럼 짧은 약어는 배우·기관 인식용으로만 붙는다).
 */
const BRIDGE_ROWS: readonly BridgeRow[] = [
  // ── 해협·해역·핵심 지명 ─────────────────────────────────────
  [/호르무즈/, "hormuz"],
  [/홍해/, "red sea"],
  [/바브\s?엘\s?만데브/, "bab el mandeb"],
  [/수에즈/, "suez"],
  [/페르시아\s?만/, "persian gulf"],
  [/아덴만/, "gulf of aden"],
  [/오만만/, "gulf of oman"],
  [/대만\s?해협/, "taiwan strait"],
  [/대만(?!족)/, "taiwan"],
  [/가자(?!미)/, "gaza"],
  [/라파(?!엘)/, "rafah"],
  [/하르키우/, "kharkiv"],
  [/헤르손/, "kherson"],
  [/자포리자/, "zaporizhzhia"],
  [/돈바스/, "donbas"],
  [/바흐무트/, "bakhmut"],
  [/키이우|키예프/, "kyiv"],
  [/크림\s?반도|크림/, "crimea"],
  [/쿠르스크/, "kursk"],
  [/벨고로드/, "belgorod"],
  [/오데사/, "odesa"],
  [/마리우폴/, "mariupol"],
  [/세바스토폴/, "sevastopol"],
  [/흑해/, "black sea"],
  [/발트해/, "baltic sea"],
  [/지중해/, "mediterranean"],
  [/남중국해/, "south china sea"],
  [/동중국해/, "east china sea"],
  [/말라카/, "malacca"],
  [/한반도/, "korean peninsula"],
  [/판문점/, "panmunjom"],
  [/비무장지대/, "dmz"],
  [/진먼/, "kinmen"],
  [/나탄즈/, "natanz"],
  [/포르도/, "fordow"],
  [/이스파한/, "isfahan"],
  [/부셰흐르/, "bushehr"],
  [/하르그/, "kharg"],
  [/반다르\s?압바스/, "bandar abbas"],

  // ── 나라·행위자 ─────────────────────────────────────────────
  [/이란(?!성)/, "iran"],
  [/이스라엘/, "israel"],
  [/러시아/, "russia"],
  [/우크라이나/, "ukraine"],
  [/중국/, "china"],
  [/북한|평양/, "north korea dprk"],
  [/한국(?!은행)|서울/, "south korea"],
  [/미국|워싱턴/, "united states"],
  [/일본|도쿄/, "japan"],
  [/영국|런던/, "britain uk"],
  [/프랑스|파리/, "france"],
  [/독일|베를린/, "germany"],
  [/튀르키예|터키|앙카라/, "turkey"],
  [/사우디(?:아라비아)?|리야드/, "saudi arabia"],
  [/예멘/, "yemen"],
  [/후티/, "houthi"],
  [/헤즈볼라/, "hezbollah"],
  [/하마스/, "hamas"],
  [/레바논|베이루트/, "lebanon"],
  [/시리아|다마스쿠스/, "syria"],
  [/이라크|바그다드/, "iraq"],
  [/카타르|도하/, "qatar"],
  [/아랍에미리트|UAE/i, "united arab emirates"],
  [/쿠웨이트/, "kuwait"],
  [/바레인/, "bahrain"],
  [/오만(?!만|한|할|하|함|해|했)/, "oman"],
  [/인도(?!네시아|양|적|주의)|뉴델리/, "india"],
  [/파키스탄|이슬라마바드/, "pakistan"],
  [/아프가니스탄/, "afghanistan"],
  [/이집트|카이로/, "egypt"],
  [/이탈리아/, "italy"],
  [/스페인/, "spain"],
  [/폴란드/, "poland"],
  [/네덜란드/, "netherlands"],
  [/벨기에/, "belgium"],
  [/덴마크/, "denmark"],
  [/노르웨이/, "norway"],
  [/스웨덴/, "sweden"],
  [/핀란드/, "finland"],
  [/스위스/, "switzerland"],
  [/오스트리아/, "austria"],
  [/그리스/, "greece"],
  [/헝가리/, "hungary"],
  [/루마니아/, "romania"],
  [/불가리아/, "bulgaria"],
  [/벨라루스/, "belarus"],
  [/몰도바/, "moldova"],
  [/아르메니아/, "armenia"],
  [/아제르바이잔/, "azerbaijan"],
  [/카자흐스탄/, "kazakhstan"],
  [/베네수엘라|카라카스/, "venezuela"],
  [/쿠바/, "cuba"],
  [/콜롬비아/, "colombia"],
  [/아이티/, "haiti"],
  [/에티오피아/, "ethiopia"],
  [/소말리아/, "somalia"],
  [/나이지리아/, "nigeria"],
  [/니제르/, "niger"],
  [/차드/, "chad"],
  [/리비아/, "libya"],
  [/알제리/, "algeria"],
  [/모로코/, "morocco"],
  [/튀니지/, "tunisia"],
  [/팔레스타인/, "palestine"],
  [/캐나다/, "canada"],
  [/멕시코/, "mexico"],
  [/브라질/, "brazil"],
  [/아르헨티나/, "argentina"],
  [/호주|오스트레일리아/, "australia"],
  [/뉴질랜드/, "new zealand"],
  [/인도네시아/, "indonesia"],
  [/말레이시아/, "malaysia"],
  [/태국/, "thailand"],
  [/베트남/, "vietnam"],
  [/필리핀/, "philippines"],
  [/미얀마/, "myanmar"],
  [/캄보디아/, "cambodia"],
  [/몽골/, "mongolia"],
  [/그린란드/, "greenland"],
  [/파나마/, "panama"],
  [/대한민국/, "south korea"],
  [/조선민주주의인민공화국/, "north korea dprk"],
  [/키르기스스탄/, "kyrgyzstan"],
  [/우즈베키스탄/, "uzbekistan"],
  [/타지키스탄/, "tajikistan"],
  [/투르크메니스탄/, "turkmenistan"],
  [/세르비아/, "serbia"],
  [/크로아티아/, "croatia"],
  [/슬로바키아/, "slovakia"],
  [/체코/, "czechia"],
  [/포르투갈/, "portugal"],
  [/아일랜드/, "ireland"],
  [/리투아니아/, "lithuania"],
  [/라트비아/, "latvia"],
  [/에스토니아/, "estonia"],
  [/이란\s?혁명수비대/, "irgc"],
  [/혁명수비대|IRGC/i, "irgc"],
  [/탈레반/, "taliban"],
  [/와그너/, "wagner"],

  // ── 기관·정부 부처 ─────────────────────────────────────────
  [/백악관/, "white house"],
  [/국무부/, "state department"],
  [/국방부/, "defense ministry"],
  [/펜타곤/, "pentagon"],
  [/재무부/, "treasury department"],
  [/상무부/, "commerce department"],
  [/국토안보부/, "homeland security"],
  [/해외자산통제국|OFAC/i, "ofac"],
  [/유엔\s?안전보장이사회|안보리/, "security council"],
  [/유엔|국제연합/, "united nations"],
  [/나토|북대서양조약기구/, "nato"],
  [/유럽연합|EU(?![a-z])/, "european union"],
  [/유럽\s?집행위원회|유럽위원회/, "european commission"],
  [/국제원자력기구|IAEA/i, "iaea"],
  [/석유수출국기구|OPEC/i, "opec"],
  [/연방준비제도|연준|파월/, "federal reserve"],
  [/유럽중앙은행|라가르드/, "european central bank"],
  [/일본은행|우에다/, "bank of japan"],
  [/한국은행/, "bank of korea"],
  [/중앙은행/, "central bank"],
  [/세계은행/, "world bank"],
  [/국제통화기금|IMF/i, "international monetary fund"],
  [/외교부|외무부|외무성/, "foreign ministry"],
  [/외무장관|외교장관/, "foreign minister"],
  [/유엔사무총장/, "secretary general"],

  // ── 제재·수출통제·무역 ─────────────────────────────────────
  [/제재/, "sanctions"],
  [/수출\s?통제|수출\s?규제/, "export control"],
  [/엠바고|금수/, "embargo"],
  [/블랙리스트/, "blacklist"],
  [/엔티티\s?리스트|실체\s?목록|개체\s?목록/, "entity list"],
  [/제네바/, "geneva"],
  [/무역/, "trade"],
  [/관세/, "tariffs"],
  [/무역\s?전쟁/, "trade war"],
  [/특별지정제재/, "specially designated"],
  [/그림자\s?선단|섀도\s?플릿/, "shadow fleet"],
  [/자산\s?동결/, "blocking property"],
  [/강제노동/, "forced labor"],
  [/제재\s?회피/, "sanctions evasion"],
  [/불법\s?환적/, "transshipment"],

  // ── 에너지·핵 ─────────────────────────────────────────────
  [/석유/, "petroleum"],
  [/원유/, "crude oil"],
  [/천연가스/, "natural gas"],
  [/에너지/, "energy"],
  [/정유/, "refinery"],
  [/송유관|파이프라인/, "pipeline"],
  [/발전소/, "power plant"],
  [/전력망|전력\s?공급|정전|블랙아웃/, "power grid"],
  [/전력(?!투구|망|공급)/, "electricity"],
  [/원전/, "nuclear power"],
  [/우라늄/, "uranium"],
  [/농축/, "enrichment"],
  [/핵실험/, "nuclear test"],
  [/핵무기/, "nuclear weapon"],
  [/핵시설/, "nuclear facility"],
  [/핵개발|핵프로그램/, "nuclear program"],
  [/비핵화/, "denuclearization"],
  [/핵(?!심|가족)/, "nuclear"],
  [/원자력/, "nuclear"],

  // ── 해협·해운·선박 ─────────────────────────────────────────
  [/해협/, "strait"],
  [/통항|항행/, "transit passage"],
  [/항로/, "shipping lane"],
  [/봉쇄/, "blockade"],
  [/나포/, "seizure"],
  [/억류/, "detained"],
  [/피랍/, "hijacked"],
  [/유조선/, "tanker"],
  [/화물선/, "freighter"],
  [/선박/, "vessel ship"],
  [/항공모함/, "aircraft carrier"],
  [/구축함/, "destroyer"],
  [/호위함/, "frigate"],
  [/잠수함/, "submarine"],
  [/군함/, "warship"],
  [/해군/, "navy"],
  [/영해/, "territorial waters"],
  [/배타적\s?경제수역|EEZ/i, "exclusive economic zone"],
  [/공역|영공/, "airspace"],
  [/항공기/, "aircraft"],
  [/NOTAM/i, "notam"],

  // ── 무기·군사 ─────────────────────────────────────────────
  [/탄도\s?미사일/, "ballistic missile"],
  [/순항\s?미사일/, "cruise missile"],
  [/미사일/, "missile"],
  [/극초음속/, "hypersonic"],
  [/드론|무인기/, "drone"],
  [/방공/, "air defense"],
  [/전투기/, "fighter aircraft"],
  [/폭격기/, "bomber"],
  [/폭격/, "bombing"],
  [/공습/, "airstrike"],
  [/포격/, "shelling"],
  [/무기(?!한|력|형|징)/, "weapons"],
  [/방산/, "defense industry"],
  [/군수품|군수/, "munitions"],
  [/탄약/, "ammunition"],
  [/요격/, "intercepted"],
  [/격추/, "shot down"],
  [/시험\s?발사/, "test launch"],
  [/핵잠수함/, "nuclear submarine"],

  // ── 사이버·통신 ───────────────────────────────────────────
  [/사이버/, "cyber"],
  [/랜섬웨어/, "ransomware"],
  [/악성코드/, "malware"],
  [/피싱/, "phishing"],
  [/딥페이크/, "deepfake"],
  [/디도스|DDoS/i, "ddos"],
  [/해킹|해커/, "hacking"],
  [/공급망/, "supply chain"],
  [/인터넷\s?차단|인터넷\s?중단|통신\s?장애/, "internet outage"],
  [/데이터\s?유출|정보\s?유출/, "data breach"],

  // ── 거시·금융 ─────────────────────────────────────────────
  [/기준금리/, "policy rate"],
  [/금리/, "interest rates"],
  [/통화정책/, "monetary policy"],
  [/양적\s?완화/, "quantitative easing"],
  [/양적\s?긴축/, "quantitative tightening"],
  [/인플레이션/, "inflation"],
  [/디플레이션/, "deflation"],
  [/물가/, "inflation"],
  [/소비자물가|CPI/i, "consumer prices"],
  [/생산자물가|PPI/i, "producer prices"],
  [/국내총생산|GDP/i, "gross domestic product"],
  [/실업/, "unemployment"],
  [/고용지표/, "payrolls employment"],
  [/경기\s?침체|불황/, "recession"],
  [/경제\s?성장|성장률/, "economic growth"],
  [/국채/, "treasury"],
  [/부채\s?한도/, "debt ceiling"],
  [/환율/, "exchange rate"],
  [/달러/, "dollar"],
  [/위안화|위안/, "yuan"],
  [/유로존/, "euro area"],
  [/유로화/, "euro"],
  [/재정/, "fiscal"],

  // ── 외교·회담 ─────────────────────────────────────────────
  [/정상회담|정상회의/, "summit"],
  [/회담/, "talks"],
  [/협상/, "negotiations"],
  [/휴전|정전/, "ceasefire"],
  [/평화\s?협정/, "peace agreement"],
  [/공동\s?성명/, "joint statement"],
  [/외교/, "diplomatic"],
  [/동맹/, "alliance"],
  [/뉴스타트|신\s?전략무기감축조약/, "new start"],
];

/** 영문 낱말이 이미 글 안에 있는지(대소문자 무시, 낱말 경계) */
function hasWord(haystackLower: string, token: string): boolean {
  const t = token.toLowerCase();
  let from = 0;
  while (from < haystackLower.length) {
    const at = haystackLower.indexOf(t, from);
    if (at < 0) return false;
    const before = at === 0 ? "" : haystackLower[at - 1]!;
    const after = haystackLower[at + t.length] ?? "";
    const boundaryBefore = !/[a-z0-9]/.test(before);
    const boundaryAfter = !/[a-z0-9]/.test(after);
    if (boundaryBefore && boundaryAfter) return true;
    from = at + 1;
  }
  return false;
}

const HANGUL = /[\uac00-\ud7a3]/;
const cache = new Map<string, string>();
const CACHE_MAX = 6000;

/**
 * 한국어 낱말이 있으면 대응 영문 정규 토큰을 글 끝에 덧붙인다.
 * 한글이 없거나 표에 걸리는 낱말이 없으면 받은 글을 그대로 돌려준다.
 */
export function bridgeKoToEn(text: string): string {
  if (!text || !HANGUL.test(text)) return text;
  const cached = cache.get(text);
  if (cached !== undefined) return cached;

  const extra: string[] = [];
  let lower = text.toLowerCase();
  for (const [re, en] of BRIDGE_ROWS) {
    if (!re.test(text)) continue;
    for (const token of en.split(/\s+/)) {
      if (!token || hasWord(lower, token)) continue;
      extra.push(token);
      lower += ` ${token.toLowerCase()}`;
    }
  }
  const out = extra.length > 0 ? `${text} ${extra.join(" ")}` : text;
  if (cache.size >= CACHE_MAX) cache.clear();
  cache.set(text, out);
  return out;
}

