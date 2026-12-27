/**
 * 기계 번역이 반복해서 틀리는 낱말을 원문과 대조해 바로잡는다.
 *
 * 번역기에 낱말 하나만 넘기면 문맥을 잃는다. "9 outlets compared"(9개 매체가 같은 사건을
 * 다뤘다)가 "9개 매장 비교"가 되고, "Kingdom of the Netherlands"가 "네트워크 왕국"이 되는 식이다.
 * 그래서 원문(영어)에 그 낱말이 실제로 있는지 확인한 뒤에만, 그리고 그 낱말이 이 문맥에서
 * 뜻하는 쪽으로만 고친다(원문에 retail·store가 같이 있으면 매장은 매장이다).
 *
 * 고치는 일만 한다 — 없던 내용을 더하지 않고, 원문과 어긋나는 낱말은 그대로 둔다.
 */

type Rule = {
  /** 원문(영어)에 이 표현이 있을 때만 */
  source: RegExp;
  /** 원문이 이 표현도 갖고 있으면 손대지 않는다(다른 뜻으로 쓰인 경우) */
  unless?: RegExp;
  /** 번역문에 이미 이 표현이 있으면 손대지 않는다(약어를 한 번만 풀어 쓸 때) */
  skipIfTranslated?: RegExp;
  from: RegExp;
  to: string;
};

/** 법안을 뜻하는 bill — 「Until the bill is paid」(청구서)는 걸리지 않는다 */
const LEGISLATION_BILL_RE =
  /\b(?:chips?|export|semiconductor|AI|spending|appropriations?|sanctions?|tariff|defen[cs]e|farm|budget|crypto|stablecoin|immigration|tax|energy|special|control|omnibus|infrastructure)\s+bill\b|\bbill\s+(?:passes|passed|would|to (?:ban|curb|restrict|limit|bar))\b/i;
/** 시세 기사의 drops — 「European Gas Drops」 */
const MARKET_DROPS_RE =
  /\b(?:gas|oil|crude|brent|wti|stocks?|shares?|yields?|prices?|bonds?|futures|index|dollar|yen|euro|gold|silver|copper|bitcoin|won|rupee|yuan)\s+drops?\b/i;

/** 항공 맥락의 tanker — 공중급유기(18·29차 점검: 「Air Force Tankers Land in Florida」→「공군 유조선」) */
const AIR_TANKER_SOURCE_RE =
  /\b(?:Il-78\w*|KC-\d+\w*|A330\s?MRTT|MRTT|KC-46|tanker (?:aircraft|planes?|jets?)|aerial (?:refuel\w*|tankers?)|refuel(?:ing|ling) (?:aircraft|planes?|tankers?)|air force tankers?|(?:usaf|raf|military|refueling|refuelling) tankers?|tankers? (?:land|landed|landing|fly|flew|flying|deploy\w*|take off|took off|arrive\w*)\b[^.]{0,40}\b(?:base|airport|air field|airfield|afb|florida|guam|qatar|diego garcia|mildenhall|ramstein))\b/i;

const RULES: readonly Rule[] = [
  {
    // mines(기뢰)가 「광산」으로(26차 점검: 「Mines or a Bluff?」). 채굴·광물 단서가 있으면 광산이 맞다
    source: /\b(?:sea|naval|limpet|underwater)\s+mines?\b|\bmines?\b[^.]{0,60}\b(?:tankers?|ships?|vessels?|strait|hormuz|navy|naval|shipping|maritime|bluff|minesweep\w*|gulf|red sea|black sea|port)\b|\b(?:tankers?|ships?|vessels?|strait|hormuz|navy|naval|shipping|maritime|minesweep\w*|gulf|red sea|black sea)\b[^.]{0,60}\bmines?\b|^\s*mines\b/i,
    unless: /\b(?:mining|miners?|minerals?|coal|gold|copper|lithium|iron ore|nickel|cobalt|rare earths?|quarr\w*|landmines?)\b/i,
    from: /광산/g,
    to: "기뢰",
  },
  {
    // 「Major Houthi Offensive」(대규모)가 「Houthi 소령의 공세」로(26차 점검). Major 뒤에 사람 이름이 오면 소령이 맞다
    source: /\bMajor\s+(?:[A-Z][\w-]+\s+)?(?:offensive|attack|assault|operation|strike|push|escalation|breakthrough|blow|setback|fire|explosion|blast|incursion)s?\b/i,
    from: /(\S+)\s*소령의\s*/g,
    to: "대규모 $1 ",
  },
  {
    source: /\bMajor\s+(?:offensive|attack|assault|operation|strike|push|escalation|breakthrough|blow|setback|fire|explosion|blast|incursion)s?\b/i,
    from: /소령(?:의)?/g,
    to: "대규모",
  },
  {
    // 「Denies It Is Receiving S-400」(부인)이 「인수 거부」로(26차 점검)
    source: /\bden(?:y|ies|ied|ying)\b/i,
    unless: /\b(?:refus\w*|reject\w*|veto\w*|deny(?:ing)? (?:entry|access|visas?|permission|request))\b/i,
    from: /거부(?!권)/g,
    to: "부인",
  },
  {
    // 재고 draw(인출·감소)가 「무승부」로(25차 점검)
    source: /\bdraws?\b/i,
    from: /무승부/g,
    to: "감소",
  },
  {
    // accused(혐의·의혹)가 「기소」로(25·28차 점검). charged·indicted면 기소가 맞다
    source: /\baccus(?:ed|es|ing)\b/i,
    unless: /\b(?:charg\w*|indict\w*|prosecut\w*|arraign\w*)\b/i,
    from: /혐의로\s*기소(?:됐|되었|된|돼|되어|됩니다|당했|당한)?/g,
    to: "혐의를 받아",
  },
  {
    source: /\baccus(?:ed|es|ing)\b/i,
    unless: /\b(?:charg\w*|indict\w*|prosecut\w*|arraign\w*)\b/i,
    from: /기소(?=했|하였|한다|해|당|됐|되)/g,
    to: "의혹 제기",
  },
  {
    // glut(공급 과잉)이 「과잉 생산」으로(25차 점검)
    source: /\bglut\b/i,
    from: /과잉\s*생산(?:됩니다|되고|된다|되었다|됐다)?/g,
    to: "공급 과잉",
  },
  {
    // 「consumer staples」 필수소비재
    source: /\bconsumer staples\b/i,
    from: /소비재\s*필수품|필수\s*소비재/g,
    to: "필수소비재",
  },
  {
    // Archer 자주포가 「궁수 곡사포」로(26차 점검)
    source: /\bArcher\b/,
    from: /궁수\s*(?:곡사포|자주포|포)?/g,
    to: "아처 자주포",
  },
  {
    // curbs(규제)가 「연석」으로(26차 점검)
    source: /\bcurbs?\b/i,
    from: /연석/g,
    to: "규제",
  },
  {
    // 「Hammers Kyiv」(맹폭)가 「망치다」로(26차 점검)
    source: /\bhammer(?:s|ed|ing)?\s+[A-Z]/,
    from: /(?:을|를)?\s*망치(?:다|고|며|었다|었습니다|ㅂ니다|는)/g,
    to: " 맹폭",
  },
  {
    // oligarchs(올리가르히)가 「과두제」로(26차 점검)
    source: /\boligarchs?\b/i,
    from: /과두\s*(?:제|정치인|정치가|세력)?(?:들)?/g,
    to: "올리가르히",
  },
  {
    // 정부 Ministry(부처)가 「사역」으로(27차 점검)
    source: /\bMinistry\b/,
    from: /사역/g,
    to: "부처",
  },
  {
    // 희토류 refiners(정제업체)가 「정유업체」로(25차 점검)
    source: /\brefiners?\b/i,
    unless: /\b(?:oil|crude|fuel|gasoline|diesel|petrol\w*|refinery margins?)\b/i,
    from: /정유\s*(?:업체|회사|사)/g,
    to: "정제업체",
  },
  {
    // 히브리어 「הפקרה」(방치)가 「무법」으로(28차 점검). 「הפקרות」(무법천지)은 무법이 맞다
    source: /הפקר(?:ה|ת|תם|תו)(?!ו)|הופקר|מפקיר/,
    unless: /הפקרות/,
    from: /무법(?:\s?상태)?/g,
    to: "방치",
  },
  {
    // 의원 이름 שלו가 기사마다 「샬레브」「샬루」로 갈림(28차 점검) — 한 이름으로 맞춘다
    source: /שלו/,
    from: /샬루/g,
    to: "샬레브",
  },
  {
    // 「attributed … to」(원인·소행으로 봄)가 「생각했습니다」로(28차 점검)
    source: /\battribut(?:ed|es|ing)\b/i,
    unless: /\b(?:think|thinks|thought|believes?|believed)\b/i,
    from: /생각했습니다/g,
    to: "봤습니다",
  },
  {
    // 「Groundhog winters」(되풀이되는 겨울)가 「성촉의 겨울」로(27차 점검)
    source: /\bgroundhog\b/i,
    from: /성촉(?:절)?의/g,
    to: "되풀이되는",
  },
  {
    // 「diplomatic housing」(외교관 숙소)이 「외교관」으로만(27차 점검)
    source: /\bdiplomatic\s+(?:housing|residences?|compounds?|quarters)\b/i,
    from: /외교관(?!\s?(?:숙소|주택|관저|거처|단지|공관))/,
    to: "외교관 숙소",
  },
  // 31차 점검: 「물대포이」 — 받침 없는 말 뒤 조사
  { source: /מכת["״]?זית|\bwater ?cannons?\b/i, from: /물대포이(?=[\s,.!?]|$)/g, to: "물대포가" },
  { source: /מכת["״]?זית|\bwater ?cannons?\b/i, from: /물대포을(?=[\s,.!?]|$)/g, to: "물대포를" },
  { source: /מכת["״]?זית|\bwater ?cannons?\b/i, from: /물대포은(?=[\s,.!?]|$)/g, to: "물대포는" },
  {
    // 31차 점검: 「Ben Gvir가」「Itamar 벤그비르」 — 한글 표기로 맞춘다
    source: /בן[- ]?גביר|\bBen[- ]?Gvir\b/i,
    from: /(?:Itamar|이타마르)\s+(?:Ben[- ]?Gvir|벤\s?그비르|벤그비르)(?![^()]*\))|\bBen[- ]?Gvir\b(?![^()]*\))|벤\s그비르/g,
    to: "벤그비르",
  },
  {
    // 32차 점검: 앞선 규칙이 괄호 안 원문 표기까지 덮어 「벤그비르(벤그비르)」「(Otzma Yehudit 벤그비르)」가 된 캐시를 되돌린다
    source: /בן[- ]?גביר|\bBen[- ]?Gvir\b/i,
    from: /벤그비르\s*\(벤그비르\)/g,
    to: "벤그비르",
  },
  {
    source: /בן[- ]?גביר|\bBen[- ]?Gvir\b/i,
    from: /\(([^()]*?)벤그비르\)/g,
    to: "($1Ben Gvir)",
  },
  {
    // 31차 점검: 「called to block the road」(촉구)가 「전화했습니다」로
    source: /\bcall(?:s|ed|ing)?\s+(?:on|for|to)\b|קרא(?:ו|ה)? ל/i,
    unless: /\b(?:phone|phoned|telephone|rang|hotline|call(?:ed)? (?:him|her|them|me|us)\b)/i,
    from: /전화(?:를\s*걸었|했)습니다/g,
    to: "촉구했습니다",
  },
  {
    // 31차 점검: 「Dnipro lost power」(전력이 끊김)가 「권력을 잃었고」로
    source: /\b(?:lost|loses|losing|without|cut(?:s)?|knock(?:ed|s)? out)\s+(?:its\s+)?power\b|\bpower (?:outages?|cuts?|blackouts?)\b/i,
    unless: /\b(?:political|grip on power|in power|seize power|power struggle)\b/i,
    from: /권력을\s*잃었/g,
    to: "전력이 끊겼",
  },
  {
    source: /\b(?:lost|loses|losing|without|cut(?:s)?|knock(?:ed|s)? out)\s+(?:its\s+)?power\b|\bpower (?:outages?|cuts?|blackouts?)\b/i,
    unless: /\b(?:political|grip on power|in power|seize power|power struggle)\b/i,
    from: /권력을\s*잃고/g,
    to: "전력이 끊기고",
  },
  {
    // 31차 점검: 외무장관 약어 FM이 그대로 남음
    source: /\bFMs?\b/,
    from: /(?<![A-Za-z])FMs?(?![A-Za-z])/g,
    to: "외무장관",
  },
  {
    // 31차 점검: LNG 본문이 「액화천연가스(LPG)」로
    source: /\bLNG\b|liquefied natural gas/i,
    unless: /\bLPG\b|liquefied petroleum/i,
    from: /\(LPG\)/g,
    to: "(LNG)",
  },
  {
    // 31차 점검: 「money printing」→「돈 인쇄」, 「state payroll」→「주정부 급여」
    source: /\bmoney[- ]printing\b|\bprint(?:ing)? money\b/i,
    from: /돈\s*인쇄를/g,
    to: "통화 발행을",
  },
  { source: /\bmoney[- ]printing\b|\bprint(?:ing)? money\b/i, from: /돈\s*인쇄가/g, to: "통화 발행이" },
  { source: /\bmoney[- ]printing\b|\bprint(?:ing)? money\b/i, from: /돈\s*인쇄는/g, to: "통화 발행은" },
  { source: /\bmoney[- ]printing\b|\bprint(?:ing)? money\b/i, from: /돈\s*인쇄/g, to: "통화 발행" },
  {
    // 32차 점검: 29차 attributed 규칙이 「때문이원인으로 봤습니다」처럼 깨 놓은 캐시를 되돌린다
    source: /\battribut(?:ed|es|ing)\b/i,
    from: /(?<=[가-힣])원인으로 봤습니다/g,
    to: "라고 봤습니다",
  },
  // 32차 점검: 이미 번역돼 저장된 제목에는 용어집(번역 전 치환)이 먹지 않는다 — 번역 뒤에도 고친다
  { source: /\bscreaming buy\b/i, from: /비명을\s*지르는\s*매수(?:입니다)?/g, to: "강력 매수입니다" },
  { source: /\bnew position\b/i, from: /새로운\s*(?:위치|포지션|직책)[을를]\s*구축(?:하고)?/g, to: "새 지분을 사들이고" },
  { source: /\bwound up with\b/i, from: /상처를\s*입었/g, to: "지분을 갖게 됐" },
  { source: /\bFed(?:eral Reserve)? Minutes\b/, from: /(?:Fed|연준)\s*분(?![가-힣])/g, to: "연준 의사록" },
  { source: /\b(?:Economists?|Analysts?) projects?\b/, from: /(이코노미스트|애널리스트|분석가)\s*프로젝트는\s*/g, to: "$1 전망: " },
  { source: /\bstate payroll\b/i, from: /주정부\s*급여/g, to: "공무원 급여" },
  { source: /\bowns? the bottleneck\b/i, from: /병목\s*현상을\s*겪고/g, to: "병목을 쥐고" },
  { source: /\btakes? on (?:its|their) own customers\b/i, from: /자체\s*고객을\s*확보했/g, to: "자사 고객과 경쟁에 나섰" },
  // 33차 점검: 저장된 번역 — 「I'm Staying Long」→「오랫동안 머물고」, 의원 이름 「Shalu」
  { source: /\bstay(?:s|ing)?\s+long\b/i, from: /오랫동안\s*머물(고|며|러)?/g, to: "매수 포지션을 유지하$1" },
  { source: /שלו|\bShalev\b/i, from: /\bShalu\b/g, to: "샬레브" },
  {
    // 제목 끝 「– military」(군 당국 발표)가 「– 군사」로(28차 점검)
    source: /[–—-]\s*military\s*$/i,
    from: /\s*[–—-]\s*군사\s*$/,
    to: " – 군 당국",
  },
  {
    source: /[–—-]\s*officials?\s*$/i,
    from: /\s*[–—-]\s*(?:공식|관리|관계자)(?:들)?\s*$/,
    to: " – 당국자",
  },
  {
    // 주식(stock)이 「재고」로(24차 점검: 「Rare-earth stocks surge」→「희토류 재고가 급등」, 「ASML stock concerns」)
    // 원유·가스·곡물 저장량(inventories)은 재고가 맞아 손대지 않는다
    source: /\b(?:[A-Z][\w&.-]*|rare[- ]earths?|chip|tech|bank|mining|defen[cs]e|ai|memory|growth|value|dividend|penny|meme|small[- ]cap|large[- ]cap)\s+stocks?\b|\bstocks? (?:market|price|surge|rall(?:y|ies)|jump|soar|sink|slump|could|concerns?|picks?|split|buyback)\b|\b(?:staples|consumer|unloved|undervalued|beaten-down|dividend|cheap|this|that)\s+stocks?\b/i,
    unless: /\b(?:crude|oil|gas(?:oline)?|distillates?|diesel|inventor(?:y|ies)|stockpiles?|grains?|wheat|corn|soybeans?|eia|api|warehouses?|draws?|builds?|barrels?|bcf|storage|in stock|out of stock)\b/i,
    from: /(?<!(?:칩|반도체|기술|AI|방산|방위|은행|에너지|석유)\s?)재고가/g,
    to: "주식이",
  },
  {
    // 주식(stock)이 「재고」로(24차 점검: 「Rare-earth stocks surge」→「희토류 재고가 급등」, 「ASML stock concerns」)
    // 원유·가스·곡물 저장량(inventories)은 재고가 맞아 손대지 않는다
    source: /\b(?:[A-Z][\w&.-]*|rare[- ]earths?|chip|tech|bank|mining|defen[cs]e|ai|memory|growth|value|dividend|penny|meme|small[- ]cap|large[- ]cap)\s+stocks?\b|\bstocks? (?:market|price|surge|rall(?:y|ies)|jump|soar|sink|slump|could|concerns?|picks?|split|buyback)\b|\b(?:staples|consumer|unloved|undervalued|beaten-down|dividend|cheap|this|that)\s+stocks?\b/i,
    unless: /\b(?:crude|oil|gas(?:oline)?|distillates?|diesel|inventor(?:y|ies)|stockpiles?|grains?|wheat|corn|soybeans?|eia|api|warehouses?|draws?|builds?|barrels?|bcf|storage|in stock|out of stock)\b/i,
    from: /(?<!(?:칩|반도체|기술|AI|방산|방위|은행|에너지|석유)\s?)재고는/g,
    to: "주식은",
  },
  {
    // 주식(stock)이 「재고」로(24차 점검: 「Rare-earth stocks surge」→「희토류 재고가 급등」, 「ASML stock concerns」)
    // 원유·가스·곡물 저장량(inventories)은 재고가 맞아 손대지 않는다
    source: /\b(?:[A-Z][\w&.-]*|rare[- ]earths?|chip|tech|bank|mining|defen[cs]e|ai|memory|growth|value|dividend|penny|meme|small[- ]cap|large[- ]cap)\s+stocks?\b|\bstocks? (?:market|price|surge|rall(?:y|ies)|jump|soar|sink|slump|could|concerns?|picks?|split|buyback)\b|\b(?:staples|consumer|unloved|undervalued|beaten-down|dividend|cheap|this|that)\s+stocks?\b/i,
    unless: /\b(?:crude|oil|gas(?:oline)?|distillates?|diesel|inventor(?:y|ies)|stockpiles?|grains?|wheat|corn|soybeans?|eia|api|warehouses?|draws?|builds?|barrels?|bcf|storage|in stock|out of stock)\b/i,
    from: /(?<!(?:칩|반도체|기술|AI|방산|방위|은행|에너지|석유)\s?)재고를/g,
    to: "주식을",
  },
  {
    // 주식(stock)이 「재고」로(24차 점검: 「Rare-earth stocks surge」→「희토류 재고가 급등」, 「ASML stock concerns」)
    // 원유·가스·곡물 저장량(inventories)은 재고가 맞아 손대지 않는다
    source: /\b(?:[A-Z][\w&.-]*|rare[- ]earths?|chip|tech|bank|mining|defen[cs]e|ai|memory|growth|value|dividend|penny|meme|small[- ]cap|large[- ]cap)\s+stocks?\b|\bstocks? (?:market|price|surge|rall(?:y|ies)|jump|soar|sink|slump|could|concerns?|picks?|split|buyback)\b|\b(?:staples|consumer|unloved|undervalued|beaten-down|dividend|cheap|this|that)\s+stocks?\b/i,
    unless: /\b(?:crude|oil|gas(?:oline)?|distillates?|diesel|inventor(?:y|ies)|stockpiles?|grains?|wheat|corn|soybeans?|eia|api|warehouses?|draws?|builds?|barrels?|bcf|storage|in stock|out of stock)\b/i,
    from: /(?<!(?:칩|반도체|기술|AI|방산|방위|은행|에너지|석유)\s?)재고/g,
    to: "주식",
  },
  {
    // 우크라이나 여당 「Servant of the People」(국민의 종)이 「인민의 종파」로(24차 점검)
    source: /\bServant of the People\b/i,
    from: /인민의\s*(?:종파|종|하인|봉사자|머슴)|국민의\s*(?:종파|하인|봉사자)/g,
    to: "국민의 종",
  },
  {
    // 러시아 내전이 미국 「남북 전쟁」으로(24차 점검)
    source: /\bRussian Civil War\b|\bCivil War\b[^.]{0,60}\b(?:Russia|Russian|Bolshevik|Soviet|Red Army|White Army|Tsar)|\b(?:Russia|Russian|Bolshevik|Soviet|Red Army|White Army)\b[^.]{0,60}\bCivil War\b/i,
    from: /남북\s*전쟁/g,
    to: "러시아 내전",
  },
  {
    // 「indigenous」(국산) 무기·사업이 「원주민」으로(23차 점검: Project 77)
    source: /\bindigenous(?:ly)?\b[^.]{0,60}\b(?:project|submarines?|frigates?|destroyers?|carriers?|fighters?|missiles?|jets?|aircraft|warships?|systems?|reactors?|engines?|drones?|tanks?|weapons?|production|built|developed|designed)\b/i,
    from: /원주민(?:의)?/g,
    to: "국산",
  },
  {
    // 미 국채(Treasury yields)가 「재무부」로(23차 점검)
    source: /\bTreasur(?:y|ies)\b[^.]{0,40}\byields?\b/i,
    from: /(?:미국\s*)?재무부(?=\s*(?:와|과|,|및|채권|수익률|금리))/g,
    to: "미 국채",
  },
  {
    // 주식(stocks·shares)이 「공유」로(23차 점검)
    source: /\b(?:stocks|shares|equities)\b/i,
    unless: /\bshar(?:e|es|ed|ing) (?:with|the|a|an|data|information|intelligence|knowledge|border|power)\b/i,
    from: /(칩|반도체|기술|주식)\s*공유/g,
    to: "$1주",
  },
  {
    // 「ahead of」가 「in the run-up to」를 거쳐 「준비 기간에」·「준비하는 동안」으로 남은 번역(22차 점검)
    source: /\bahead of\b/i,
    from: /(?:[을를의])?\s*준비\s*(?:기간(?:에|에는|동안)?|하는\s*동안(?:에)?)/g,
    to: " 앞두고",
  },
  {
    // 「ahead of inflation data」(앞두고)가 「데이터보다 앞서」로 남은 본문(21차 점검)
    source: /\bahead of\b/i,
    from: /\s*보다\s*앞서(?:서)?/g,
    to: " 앞두고",
  },
  {
    // 사람 이름 — 「Odd Rune」(노르웨이 이름)→「홀수 룬」(21차 점검)
    source: /\bOdd Rune\b/,
    from: /홀수\s*룬은/g,
    to: "오드 루네는",
  },
  {
    // 사람 이름 — 「Odd Rune」(노르웨이 이름)→「홀수 룬」(21차 점검)
    source: /\bOdd Rune\b/,
    from: /홀수\s*룬이(?![가-힣])/g,
    to: "오드 루네가",
  },
  {
    // 사람 이름 — 「Odd Rune」(노르웨이 이름)→「홀수 룬」(21차 점검)
    source: /\bOdd Rune\b/,
    from: /홀수\s*룬을/g,
    to: "오드 루네를",
  },
  {
    // 사람 이름 — 「Odd Rune」(노르웨이 이름)→「홀수 룬」(21차 점검)
    source: /\bOdd Rune\b/,
    from: /홀수\s*룬/g,
    to: "오드 루네",
  },
  {
    // 20차 점검: 「chip stocks」→「칩 재고」 — 주식(종목)이다
    source: /\b(?:chip|chipmaker|semiconductor|tech|ai|defen[cs]e|bank|energy|oil)\s+stocks\b/i,
    from: /(칩|반도체|기술|AI|방산|방위|은행|에너지|석유)\s*재고/g,
    to: "$1주",
  },
  {
    // 「inflation print」→「인플레이션 인쇄」 — 발표 수치다
    source: /\b(?:inflation|cpi|pce|ppi|jobs|payrolls?|gdp)\s+prints?\b/i,
    from: /인쇄(?:물)?/g,
    to: "발표치",
  },
  {
    // 「corporate raider」→「기업 침입자」 — 기업 사냥꾼
    source: /\bcorporate raiders?\b/i,
    from: /기업\s*(?:침입자|약탈자|습격자)/g,
    to: "기업 사냥꾼",
  },
  {
    // Starship 부스터 「catch」→「포획」 — 발사대 팔로 받아 내는 회수다
    source: /\b(?:starship|super heavy|booster)\b[^.]{0,60}\bcatch\w*|\bcatch\w*\b[^.]{0,40}\b(?:booster|starship)\b/i,
    from: /포획/g,
    to: "회수",
  },
  {
    // 「first three quarters」→「1분기」 — 1~3분기(누적)다
    source: /\bfirst (?:three|3) quarters\b|\bfirst nine months\b/i,
    from: /(?<![~\d])1\s?분기/g,
    to: "1~3분기",
  },
  {
    // 러시아 중앙은행 지표 이름은 고유명이다 — 「Ставка RUONIA」→「루오니아 평가하기」, 「Ставки группы MIACR」→「MIACR 단체 요금」(19차 점검)
    source: /\b(?:RUONIA|MIACR|RUSFAR|ROISfix)\b/,
    from: /루오니아/g,
    to: "RUONIA",
  },
  {
    source: /\b(?:RUONIA|MIACR)\b/,
    from: /(?:단체\s*)?(?:요금|평가하기|평가|입찰)(?=$|\s|[.,])/g,
    to: "금리",
  },
  {
    // 「Индекс и срочная версия RUONIA」→「색인 및 긴급 버전」 — 지수와 기간물이다
    source: /срочн[а-яё]* верси[а-яё]* RUONIA/i,
    from: /색인\s*및\s*긴급\s*버전/g,
    to: "지수 및 기간물",
  },
  {
    // in absentia = 궐석(피고인 없이) — 「부재중에」「결석으로」(19차 점검)
    source: /\bin absentia\b|заочн[а-яё]*/i,
    from: /부재\s?중(?:에|으로)?|결석(?:으로)?|부재\s?상태(?:로|에서)?/g,
    to: "궐석으로",
  },
  {
    // 법안의 bill은 비용·청구서가 아니다 — 「New US chip bill」「Chip Export Bill」→「칩 수출 비용」(18차 점검)
    source: LEGISLATION_BILL_RE,
    from: /(칩|반도체|수출|지출|예산|제재|관세|국방|방위|농업|암호화폐|스테이블코인|이민|세금|세제|에너지|특별|통제|AI|인공지능)\s*(?:비용|청구서|계산서|지폐)/g,
    to: "$1 법안",
  },
  {
    // 시세 기사의 drops는 하락이다 — 「European Gas Drops as US Rules Out…」→「유럽 가스 투하」(18차 점검)
    source: MARKET_DROPS_RE,
    from: /투하/g,
    to: "하락",
  },
  {
    // 「IMF Clears $1.6 Billion for Ukraine」 — 돈을 내준다는 뜻이다(18차 점검: 「16억 달러 청산」)
    source: /\bclear(?:s|ed)?\s+(?:about\s+)?(?:US)?\$\s?[\d.,]+/i,
    from: /청산/g,
    to: "승인",
  },
  {
    // 공중급유기 — 「China orders Russian Il-78MK-90A tankers」→「유조선」(18차 점검)
    source: AIR_TANKER_SOURCE_RE,
    from: /유조선(이|을|은|과)(?=[\s,.!?]|$)/g,
    to: "유조선$1",
  },
  {
    source: AIR_TANKER_SOURCE_RE,
    from: /유조선/g,
    to: "공중급유기",
  },
  {
    // 29차 점검: 「공중급유 공중급유기이」 — 낱말이 겹치고 조사가 받침 없는 말에 맞지 않음
    source: AIR_TANKER_SOURCE_RE,
    from: /공중\s?급유\s+공중급유기/g,
    to: "공중급유기",
  },
  { source: AIR_TANKER_SOURCE_RE, from: /공중급유기이(?=[\s,.!?]|$)/g, to: "공중급유기가" },
  { source: AIR_TANKER_SOURCE_RE, from: /공중급유기을(?=[\s,.!?]|$)/g, to: "공중급유기를" },
  { source: AIR_TANKER_SOURCE_RE, from: /공중급유기은(?=[\s,.!?]|$)/g, to: "공중급유기는" },
  { source: AIR_TANKER_SOURCE_RE, from: /공중급유기과(?=[\s,.!?]|$)/g, to: "공중급유기와" },
  {
    // 29차 점검: 히브리어 물대포(מכת"זית)가 「Makhatz Zeit」「올리브 가지」로
    source: /מכת["״]?זית/,
    from: /Makh?at[sz]\s*Zeit|마크하츠\s*제이트|올리브\s*가지/gi,
    to: "물대포",
  },
  {
    // 29차 점검: 벤그비르(בן גביר)가 「Ben Gabir」로
    source: /בן[- ]?גביר|\bBen[- ]?Gvir\b/i,
    from: /\bBen[- ]?Gabir\b|벤\s?가비르/g,
    to: "벤그비르",
  },
  {
    // 「heavy price」는 큰 대가다(18차 점검: 「Eisenkot threatened "heavy price"」→「비싼 가격」)
    source: /\b(?:heavy|high|steep|terrible)\s+price\b/i,
    from: /비싼\s*가격|높은\s*가격/g,
    to: "큰 대가",
  },
  {
    // 「mutual settlements」는 결제다(18차 점검: 러시아·인도 「상호 합의 진전」)
    source: /\b(?:mutual|national[- ]currency|cross-border)\s+settlements?\b/i,
    from: /상호\s*합의/g,
    to: "상호 결제",
  },
  {
    // 바다·배 기사의 mine은 기뢰다. 「hits mine」「hitting mines in Strait of Hormuz」가 「지뢰」로 옮겨졌다(17차 점검)
    source: /^(?=[\s\S]*\bmines?\b)(?=[\s\S]*\b(?:tankers?|ships?|vessels?|strait|hormuz|ports?|seas?|naval|navy|maritime|freighters?|warships?|gulf|shipping)\b)/i,
    from: /지뢰/g,
    to: "기뢰",
  },
  {
    // 「cut power to thousands」의 power는 전기다(17차 점검: 「권력이 수천 명으로 줄어들면서」)
    source: /\b(?:cuts?|cutting|knock(?:s|ed)?\s+out|restor(?:es|ed|ing)?|without)\s+power\b|\bpower\s+(?:to\s+(?:thousands|millions|homes|households|residents)|cuts?|outages?|restored|supply|blackouts?)\b/i,
    from: /권력/g,
    to: "전력",
  },
  {
    // 회사 이름을 낱말로 옮기지 않는다 — 「MP Materials」→「MP 재료」(17차 점검)
    source: /\bMP Materials\b/,
    from: /MP\s*(?:재료|소재|자료)/g,
    to: "MP머티리얼즈",
  },
  {
    // 「No Heat, No Hot Water and Rodents」 — 쥐는 없었던 게 아니라 들끓었다(17차 점검: BYD 헝가리 공장 「설치류도 없다」)
    source: /\bno\b[^.]{0,60}\band\s+(?:rodents?|rats?|mice|pests|mou?ld|cockroaches)\b/i,
    from: /(설치류|쥐|해충|곰팡이|바퀴벌레)(?:도|까지)?\s*없(?=다|고|었)/g,
    to: "$1까지 나왔",
  },
  {
    // holds (its) ground = 버티다·보합. 「Gold holds ground」가 「금은 앞서 나가고 있습니다」로 옮겨졌다(2026-12-23 6차 점검).
    source: /\bholds?\s+(?:its\s+|their\s+)?ground\b|\bholding\s+(?:its\s+|their\s+)?ground\b/i,
    from: /앞서\s*나가고\s*있(습니다|다|어요)/g,
    to: "보합세를 지키고 있$1",
  },
  {
    source: /\bholds?\s+(?:its\s+|their\s+)?ground\b|\bholding\s+(?:its\s+|their\s+)?ground\b/i,
    from: /앞서\s*나간다/g,
    to: "보합세를 지킨다",
  },
  {
    // 연합뉴스 영문판 제목 머리의 「Lee」는 이재명 대통령이다. 「Lee visits frontline unit」이 「이 최전방부대 방문」으로
    // 옮겨져 「이」가 지시어처럼 읽혔다(2026-12-23 12차 점검). 다른 이씨 성명(Lee Jae-…·Lee Sang-…)은 건드리지 않는다
    source: /^\s*Lee\s+(?!Jae|Hae|Sang|Jun|Joon|Jong|Hyun|Ho|Min|Seung|Kyung|Young|Chang|In|Dong|Sung|Su|Soo)[a-z]/,
    from: /^(\s*)이\s+(?!재명|대통령)/,
    to: "$1이 대통령 ",
  },
  {
    // 제목 끝 「: Ministry」(출처 표기)가 「: 교육부」로 옮겨졌다(14차 점검: 대만 반도체 수출 통제 기사)
    source: /:\s*Ministry\s*$/i,
    from: /:\s*교육부\s*$/,
    to: ": 주무 부처",
  },
  {
    // 용어집이 「: Ministry」를 「the ministry said」로 바꿔 넣자 번역기가 부처를 지어냈다(15차 점검: 「…국방부가 밝혔습니다」).
    // 원문은 어느 부처인지 말하지 않으니 「당국」으로 둔다
    source: /:\s*Ministry\s*$/i,
    from: /(?<![가-힣])(?:국방부|교육부|외교부|재무부|재정부|내무부|보건부|법무부|통상부|경제부|산업부|경제부처|부처|해당 부처|장관)(?:가|이|는|은)\s*(밝혔|말했|전했)(습니다|다)(\.?)\s*$/,
    to: "당국이 $1$2$3",
  },
  {
    // 「Supply Risks Return」(위험이 되살아남)이 「공급 위험이 회복됨에 따라」로 뒤집혔다(15차 점검: MP Materials 기사)
    source: /\b(?:risks?|fears?|concerns?|worries|tensions?|volatility|threats?|jitters)\s+(?:returns?|resurfaces?)\b/i,
    from: /(위험|우려|불안|긴장|변동성|위협)(이|가)\s*회복(됨에 따라|되면서|되자|되어|됐다|되었다|된)/g,
    to: "$1$2 다시 커지면서",
  },
  {
    // API 「surprise build」(재고 깜짝 증가)가 「놀라운 상승세」로 옮겨졌다(14차 점검: 유가 전망)
    source: /\bsurprise (?:inventory )?build\b/i,
    from: /놀라운 상승세(?:를 보여주면서|를 보이면서|를 보이며)?|깜짝 빌드/g,
    to: "예상 밖 재고 증가를 발표하면서",
  },
  {
    // 「decapitated in … crash」가 「목을 베자」로 옮겨졌다(14차 점검: 테슬라 오토파일럿 소송)
    source: /\bdecapitated\b/i,
    from: /목을 베자|목이 잘린 후|목이 잘려/g,
    to: "숨지자",
  },
  {
    // 「1764 Days of … War」의 일수가 「1764년」으로 옮겨졌다(2026-12-23 13차 점검: Defense Express)
    source: /^\s*\d{2,5}\s+days?\b/i,
    from: /^(\s*)(\d{2,5})년(?=\s)/,
    to: "$1$2일째",
  },
  {
    // BOK = 한국은행. 「BOK 이전 계획」으로 줄임말이 그대로 남았다(2026-12-23 9차 점검)
    source: /\bBOK\b/,
    from: /\bBOK\b/g,
    to: "한국은행",
  },
  {
    // head-shaving protest = 삭발 시위. 「머리를 깎는 항의를 촉발한다」로 옮겨졌다(2026-12-23 9차 점검)
    source: /\bhead-?shaving\b/i,
    from: /머리를\s*깎는\s*(?:항의|시위|저항)/g,
    to: "삭발 시위",
  },
  {
    // Pak = 파키스탄(인도·파키스탄 매체 제목 줄임말). 「New Pak Strikes In Afghanistan」이 「박세리의 공습」으로 옮겨졌다(2026-12-23 7차 점검).
    source: /\bPak\b/,
    from: /박세리(?:의)?/g,
    to: "파키스탄",
  },
  {
    // outlets = 보도 매체. 유통·소매 기사(retail·store)가 아니면 매장이 아니다.
    source: /\boutlets?\b/i,
    unless: /\b(retail(?:er)?s?|stores?|shops?|malls?|restaurants?|branches)\b/i,
    from: /매장/g,
    to: "매체",
  },
  {
    // the Netherlands = 네덜란드. 네트워크(network) 기사가 아니면 네트워크 왕국이 아니다.
    source: /\bthe\s+Netherlands\b|\bNetherlands\b/,
    unless: /\bnetwork/i,
    from: /네트워크\s*왕국/g,
    to: "네덜란드 왕국",
  },
  {
    source: /\bthe\s+Netherlands\b|\bNetherlands\b/,
    unless: /\bnetwork/i,
    from: /네트워크(?!\s*왕국)/g,
    to: "네덜란드",
  },
  {
    // Turkey(국가) = 튀르키예. 칠면조(turkey, 새)와 구분한다.
    source: /\bTurkey\b/,
    from: /칠면조/g,
    to: "튀르키예",
  },
  {
    // Jordan(국가·인명 아닌 국가) = 요르단
    source: /\bJordan\b/,
    unless: /\bMichael\s+Jordan\b|\bJordan\s+(?:Peterson|Belfort)\b/i,
    from: /조던/g,
    to: "요르단",
  },
  {
    // 구글 번역은 러시아식 표기를 쓴다. 한국 표기는 우크라이나어 발음을 따른다(국립국어원 2022).
    source: /Київ|Киев|\bKyiv\b|\bKiev\b/i,
    from: /키예프/g,
    to: "키이우",
  },
  {
    source: /Чернігів|Чернигов|\bChernihiv\b|\bChernigov\b/i,
    from: /체르니히프|체르니고프/g,
    to: "체르니히우",
  },
  {
    source: /Харків|Харьков|\bKharkiv\b|\bKharkov\b/i,
    from: /하르키프|하리코프|하르코프/g,
    to: "하르키우",
  },
  {
    // DPR = 도네츠크인민공화국(러시아가 세운 점령지 행정 단위). 번역기가 DPRK(북한)로 읽어
    // "조선민주주의인민공화국(DPR)"으로 옮겼다(2026-12-17 심층 보고서, TASS 기사). 원문이 북한 기사이면 손대지 않는다.
    source: /\bDPR\b|Donetsk\s+People'?s\s+Republic|ДНР/,
    unless: /\bDPRK\b|\bKorea|Pyongyang|Democratic\s+People'?s\s+Republic/i,
    from: /(?:조선\s*)?민주주의\s*인민\s*공화국|북한/g,
    to: "도네츠크인민공화국",
  },
  {
    // 번역문에 DPR만 남았으면 처음 한 번 풀어 쓴다(약어는 처음 나올 때 뜻을 단다)
    source: /\bDPR\b/,
    unless: /\bDPRK\b|\bKorea|Pyongyang|Democratic\s+People'?s\s+Republic/i,
    skipIfTranslated: /도네츠크/,
    from: /(?<![A-Za-z(])DPR(?![A-Za-z)])/,
    to: "도네츠크인민공화국(DPR)",
  },
  {
    // LPR = 루한스크인민공화국. 라오스(Lao PDR)로 옮기는 일을 막는다.
    source: /\bLPR\b|Lu[hg]ansk\s+People'?s\s+Republic|ЛНР/,
    unless: /\bLaos?\b|\bLao\s+PDR\b/i,
    from: /라오스?\s*인민\s*(?:민주\s*)?공화국|라오스/g,
    to: "루한스크인민공화국",
  },
  {
    source: /\bLPR\b/,
    unless: /\bLaos?\b|\bLao\s+PDR\b/i,
    skipIfTranslated: /루한스크|루간스크/,
    from: /(?<![A-Za-z(])LPR(?![A-Za-z)])/,
    to: "루한스크인민공화국(LPR)",
  },
  {
    // 루간스크는 러시아어 발음. 한국 표기는 우크라이나어 발음을 따른다(키이우와 같은 원칙).
    source: /Луганськ|Луганск|\bLuhansk\b|\bLugansk\b|\bLPR\b/i,
    from: /루간스크/g,
    to: "루한스크",
  },
  {
    // 반응성 = 제트. 「реактивний БпЛА」(제트 드론)를 화학 용어처럼 옮긴다.
    source: /реактивн|\bjet[- ]powered\b/i,
    from: /반응성/g,
    to: "제트",
  },
  {
    // airstrike·missile strike = 공습. 노동자 파업(strike)과 구분한다.
    source: /\b(?:air\s?strikes?|missile\s+strikes?|drone\s+strikes?)\b/i,
    unless: /\b(?:workers?|union|labor|labour|wage)\b/i,
    from: /파업/g,
    to: "공습",
  },
  {
    // 군사 맥락의 그냥 strike(s)도 공습이다. "Russian strikes hit Odesa", "Israeli strike kills 12"를 파업으로 옮기는 오역.
    // 노동 쟁의 낱말이 하나라도 있으면 건드리지 않는다(2026-12-23 점검).
    source:
      /^(?=[\s\S]*\b(?:strikes?|struck)\b)(?=[\s\S]*\b(?:killed?|kills|wounded|injured|dead|casualties|military|army|troops|soldiers|drones?|missiles?|bombs?|bombing|attacks?|Russian?|Ukrain\w*|Israel\w*|Gaza|Iran\w*|Hezbollah|Houthis?|Kyiv|Kharkiv|Odesa|Lebanon|Syria|Yemen|Hamas|IDF|NATO|Pentagon)\b)/i,
    unless: /\b(?:workers?|unions?|labou?r|wages?|walk-?outs?|general strike|hunger strike|pickets?|teachers?|nurses?|doctors?|pilots?|dockers?|dockworkers?|rail(?:way)? workers?|collective bargaining|strikers?)\b/i,
    from: /파업/g,
    to: "공습",
  },
  {
    // midterms = 미국 중간선거. 번역기가 학교 시험(중간고사)으로 옮겼다(2026-12-23 5차 점검, 로이터 데이터센터 기사).
    source: /\bmid-?terms?\b/i,
    unless: /\b(?:exams?|students?|school|class(?:es)?|universit(?:y|ies)|college|grades?|semester)\b/i,
    from: /중간\s?고사/g,
    to: "중간선거",
  },
  {
    // chastened = 혼쭐이 난·쓴맛을 본. 징계(disciplined)가 아니다("Chastened by the US midterms, …").
    source: /\bchastened\b/i,
    unless: /\b(?:disciplin\w*|suspended|reprimand\w*|punish\w*)\b/i,
    from: /징계를\s*받은/g,
    to: "쓴맛을 본",
  },
  {
    // 핵·군 증강(buildup)을 「추가 건설」로 옮긴다("Kim Jong Un rejects nuclear freeze, vows further buildup").
    source: /\b(?:nuclear|military|arms|troops?|forces?|missiles?|naval)\b[\s\S]{0,60}\bbuild-?up\b|\bbuild-?up\b[\s\S]{0,40}\b(?:nuclear|military|arms|troops?|forces?|missiles?|naval)\b/i,
    unless: /\b(?:construction|housing|homes?|infrastructure|roads?|plants?)\b/i,
    from: /건설/g,
    to: "증강",
  },
  {
    // "urges X to …" → "…할 것을 촉구한다" 직역투를 "…하도록 촉구한다"로
    source: /[A-Za-z]/,
    from: /할 것을\s*(촉구|요구|권고|주문)/g,
    to: "하도록 $1",
  },
  {
    // "on/about …" → "…에 관한" 번역체를 "…에 대한"으로
    source: /[A-Za-z]/,
    from: /에 관한/g,
    to: "에 대한",
  },
  {
    // "in/for …" → "…에 있어서" 번역체를 "…에서"로
    source: /[A-Za-z]/,
    from: /에 있어서/g,
    to: "에서",
  },
  {
    // 과도한 피동 "~되어졌다" → "~되었다"
    source: /[A-Za-z]/,
    from: /되어졌(다|고|으며|어|습니다)/g,
    to: "되었$1",
  },
  {
    source: /[A-Za-z]/,
    from: /되어집니다/g,
    to: "됩니다",
  },
  {
    source: /[A-Za-z]/,
    from: /되어진/g,
    to: "된",
  },
  {
    // "need to verify" → "확인할 필요가 있습니다" 직역투를 "확인해야 합니다"로
    source: /[A-Za-z]/,
    from: /([가-힣]{1,8}?)할\s*필요가\s*있습니다/g,
    to: "$1해야 합니다",
  },
  {
    source: /[A-Za-z]/,
    from: /([가-힣]{1,8}?)할\s*필요가\s*있다/g,
    to: "$1해야 한다",
  },
  {
    source: /[A-Za-z]/,
    from: /([가-힣]{1,8}?)할\s*필요가\s*있어/g,
    to: "$1해야 해",
  },
  {
    // "is located in" → "~에 위치해 있습니다"를 "~에 있습니다"로
    source: /[A-Za-z]/,
    from: /([가-힣A-Za-z0-9]+)에\s*(?:위치해|위치하고)\s*(있습니다|있다|있는)/g,
    to: "$1에 $2",
  },
  {
    source: /[A-Za-z]/,
    from: /([가-힣A-Za-z0-9]+)에\s*위치한/g,
    to: "$1에 있는",
  },
  {
    // "~되어 있는"은 군더더기 피동 — "~된"으로 줄인다 ("되어 있는지" 같은 의문형은 건드리지 않는다)
    source: /[A-Za-z]/,
    from: /([가-힣]{2,})되어\s*있는(?=\s|[.,)]|$)/g,
    to: "$1된",
  },
  {
    // "due to" → "~로 인해"를 "~ 때문에"로
    source: /[A-Za-z]/,
    from: /([가-힣]+?)(?:으로|로)\s*인해/g,
    to: "$1 때문에",
  },
  {
    // 문장 첫머리의 군더더기 주어 "그것은"을 덜어 낸다
    source: /[A-Za-z]/,
    from: /(^|[.!?]\s+)그것은\s+/gm,
    to: "$1",
  },
  {
    // "through/by" 직역투 "~을 통해"는 받침에 맞춰 "~으로", "~를 통해"는 "~로"
    source: /[A-Za-z]/,
    from: /([가-힣]+?)을\s+통해/g,
    to: "$1으로",
  },
  {
    source: /[A-Za-z]/,
    from: /([가-힣]+?)를\s+통해/g,
    to: "$1로",
  },
  {
    // strike(공격)이 「파업」으로(26~28차 점검: Qatar 「LNG ship strike」, 「fears of strike」). 노조·근로자 단서가 있으면 파업이 맞다
    source: /\bstrikes?\b/i,
    unless: /\b(?:unions?|workers?|walkouts?|labou?r|wages?|pay (?:dispute|deal)|picket\w*|employees|staff|nurses|teachers|drivers|dockworkers|strikers|industrial action)\b/i,
    from: /파업/g,
    to: "공격",
  },
];

/** 조사 '로/으로' 고르기 — 받침이 있고 ㄹ이 아니면 '으로' */
function roJosa(word: string): string {
  const chars = [...word.trim()].reverse();
  const ch = chars.find((c) => /[가-힣]/.test(c));
  if (!ch) return "로";
  const jong = (ch.charCodeAt(0) - 0xac00) % 28;
  return jong !== 0 && jong !== 8 ? "으로" : "로";
}

/** 행위 주체를 사람·기관으로 받을 때는 "정부로 발표되었다"처럼 어색해지므로 건드리지 않는다 */
const AGENTIVE_PASSIVE_SKIP_RE = /(정부|당국|의회|대통령|위원회|연합|동맹|군|경찰|검찰|법원|회사|기업|은행|당|부대|병력|관리|당사자|매체|기자|전문가|연구진|소식통|관계자|관리들|사람들|사람|이들|그들)$/;

/**
 * "~에 의해 ~되었다" 번역투 피동을 "~로 ~되었다"로 바꾼다.
 * 공습·폭격·미사일처럼 행위·사건 명사가 앞에 올 때만 바꾸고, 기관·사람이 앞에 오면 그대로 둔다.
 */
function fixAgentivePassive(out: string): string {
  return out.replace(/([가-힣A-Za-z0-9]+)에\s*의해\s+(?=[가-힣]*(?:되|졌|당하|받))/g, (match, noun: string) => {
    if (AGENTIVE_PASSIVE_SKIP_RE.test(noun)) return match;
    return `${noun}${roJosa(noun)} `;
  });
}

/**
 * 번역기에 넘기기 전에 영어 원문에서 뜻이 갈리는 동사만 바꿔 둔다(한국어로 번역할 때만).
 *
 * 2026-12-20 점검에서 나온 오역 두 꼴:
 *  - "two oil tankers struck naval mines" → "유조선 2척이 해군 기뢰를 공격". 배가 기뢰에 걸린 것이다.
 *  - "Iran courts uranium-rich Niger" → "니제르 법원". courts는 「공을 들인다」는 동사다.
 * 바꾼 문장도 원문과 같은 사실만 담는다. 화면에 보이는 원문은 그대로 두고 번역기 입력만 바꾼다.
 */
const MINE_HIT_RE =
  /\b(struck|hit|hits|strikes|striking|hitting)\s+((?:a|an|one|two|three|several|multiple|\d+)\s+)?((?:naval|sea|land|limpet)\s+)?(mines?)\b/gi;

/** 나라·조직 이름 바로 뒤의 courts는 동사다. 형용사꼴(Iranian·Israeli)·복수 소유(Courts')는 법원이다 */
const COURTS_VERB_RE =
  /\b([A-Z][A-Za-z.'-]+)\s+(courts|courted|courting)\s+(?!(?:rule|ruled|rules|ruling|order|orders|ordered|reject|rejects|rejected|sentence|sentences|sentenced|convict|convicts|convicted|block|blocks|blocked|uphold|upholds|upheld|hear|hears|heard|say|says|said|have|has|had|are|were|will|would|can|could|to|of|in|on|for|and|or|as|that|which|who)\b)/g;
const COURTS_ADJECTIVE_RE = /(?:ian|ean|ese|ish|i|ic|an|'s|s')$/i;

/**
 * 무료 번역기에 넣기 전에 바꿔 두는 고정 표현(용어집) — 무료 번역을 그대로 쓰면서 자주 틀리는 말만 미리 푼다
 * (2026-12-23 14차 점검: 「surprise build」→「놀라운 상승세」, 「: Ministry」→「: 교육부」, 「decapitated」→「목을 베자」).
 * 이미 옮겨 둔 캐시 번역은 아래 사후 교정(`FIXES`)이 고친다.
 */
const MT_GLOSSARY: Array<[RegExp, string]> = [
  // 33차 점검
  [/\b(?:pretty |quite |very )?far along\b/gi, "well advanced"],
  [/\bnothing else matters\b/gi, "it is the only thing that matters"],
  // 32차 점검
  [/\bowns? the bottleneck\b/gi, "controls the bottleneck"],
  [/\btakes? on (its|their) own customers\b/gi, "competes with $1 own customers"],
  [/\b(?:IDR|Rp\.?)\s?(\d+(?:[.,]\d+)?)\s?million\b/gi, "$1 million rupiah"],
  // 31차 점검: 트레이더판 관용구
  [/\bscreaming buy\b/gi, "strong buy"],
  [/\b(?:building|build|builds|built|opening|opens|opened|taking|took|takes) (?:a |his |her |their )?new position\b/gi, "buying a new stake"],
  [/\bFed(?:eral Reserve)? Minutes\b/g, "Federal Reserve meeting minutes"],
  [/\b(Economists?|Analysts?|Forecasters?) projects?\b/g, "$1 forecasts"],
  [/\bstate payroll\b/gi, "public-sector salaries"],
  [/\bmoney[- ]printing\b/gi, "printing of new money"],
  [/\bwound up with\b/gi, "ended up holding"],
  // 28차 점검: 「attributed X to Y」가 「생각했습니다」로 — 원인을 Y로 지목한다는 뜻을 살린다
  [/\b(was|were|is|are|been)\s+attributed\s+to\b/gi, "$1 blamed on"],
  [/\battributed\s+(the|its|this|that|their|his|her|it)\s+([^.,;:]{1,40}?)\s+to\b/gi, "blamed $1 $2 on"],
  // 27차 점검: 「Groundhog winters」→「성촉의 겨울」, 「diplomatic housing」→「외교관」
  [/\bGroundhog(?:\s+Day)?(?:-like|-style)?\s+(winters?|years?|cycles?|loops?)\b/gi, "endlessly repeating $1"],
  [/\bdiplomatic\s+housing\b/gi, "housing for diplomats"],
  [/\bsurprise (?:inventory )?build\b/gi, "unexpected inventory increase"],
  [/:\s*Ministry\s*$/i, ": the ministry said"],
  [/\bdecapitated\b/gi, "killed"],
  // 15차 점검: 뜻이 뒤집히던 표현 — 「Supply Risks Return」→「공급 위험이 회복」, 배제·후퇴가 반대로 옮겨짐
  [/\b(risks?|fears?|concerns?|worries|tensions?|volatility|threats?|jitters)\s+returns?\b/gi, "$1 resurface"],
  [/\brules?\s+out\b/gi, "excludes"],
  [/\bruled\s+out\b/gi, "excluded"],
  [/\bplays?\s+down\b/gi, "downplays"],
  [/\bretreats?\s+from\b/gi, "falls back from"],
  // 17차 점검: 「Oil Holds Surge」→「석유 공급 급증으로 석유 공급 급증」, 「Hormuz Jolt」→「호르무즈 충격」,
  // 「cut power to thousands」→「권력이 수천 명으로」, 「bring … under export controls」→「… 허용」
  [/\bholds?\s+(?:onto\s+|on\s+to\s+)?(?:its\s+|their\s+)?(surge|gains?|rally|jump|advance)\b/gi, "keeps its $1"],
  [/\bpick-?up\s+in\b/gi, "rise in"],
  [/\bjolts\b/gi, "shake"],
  [/\bjolted\b/gi, "shook"],
  [/\bjolt\b(?=\s+(?:the\s+)?[A-Za-z]+\s+(?:market|markets|stocks|prices|gas|oil|bonds))/gi, "shake"],
  [/\b(cuts?|cutting|knock(?:s|ed)?\s+out|restor(?:es|ed|ing)?)\s+power\s+to\b/gi, "$1 electricity to"],
  [/\bpower\s+(cuts?|outages?|restored|supply|supplies|blackouts?)\b/gi, "electricity $1"],
  [/\bwithout\s+power\b/gi, "without electricity"],
  [/\bbring(s|ing)?\s+((?:(?!\bunder\b)[^.;:]){1,80}?)\s+under\s+((?:export|tighter|strict|new)\s+)?controls?\b/gi, "subject$1 $2 to $3controls"],
  // 18차 점검: 「drones over Russia-annexed Crimea」→「크림 반도를 합병했다」, 「Chip Export Bill」→「칩 수출 비용」,
  // 「European Gas Drops」→「가스 투하」, 「year on from protests」→「시위 때문에」, 「IMF Clears $1.6 Billion」→「청산」
  [/\b(Russian?|Chinese|China|Israeli?|Moroccan?|Indian?)-annexed\s+((?:the\s+)?[A-Z][\w-]+(?:\s+[A-Z][\w-]+)?)/g, "$2 (annexed by $1)"],
  [/\b(chips?|export|semiconductor|AI|spending|appropriations?|sanctions?|tariff|defen[cs]e|farm|budget|crypto|stablecoin|immigration|tax|energy|control)\s+bill\b/gi, "$1 legislation"],
  [/\b(gas|oil|crude|brent|wti|stocks?|shares?|yields?|prices?|bonds?|futures|gold|silver|copper|dollar|yen|euro)\s+drops\b/gi, "$1 falls"],
  [/\b(?:a\s+)?year\s+on\s+from\b/gi, "one year after"],
  [/\bclears\s+(?=(?:about\s+)?(?:US)?\$\s?[\d.,]+)/gi, "approves "],
  [/\b(?:mutual|national[- ]currency)\s+settlements\b/gi, "mutual payments"],
  // 19차 점검: 「analyst calls」(전망)가 「분석가 전화」로, 「ahead of」(앞두고)가 「…보다」로 옮겨졌다
  [/\banalysts?['’]?\s+calls\b(?=\s*(?:[:\-–—|]|for\b|on\b|after\b|$))/gi, "analyst forecasts"],
  // 26~28차 점검: 군사·시장 용어를 일상어로 옮기던 꼴
  [/\b(tankers?|ships?|vessels?|carriers?|freighters?|boats?|destroyers?|frigates?|bulkers?|containerships?)\s+(hit|struck|attacked|targeted|damaged)\s+(off|near|in)\b/gi, "$1 was $2 $3"],
  [/\bstay(?:s|ing)?\s+long\b/gi, "keeping a long (buy) position"],
  [/\bgo(?:es|ing)?\s+long\b/gi, "taking a long (buy) position"],
  [/\bpost(?:s|ed)?\s+(?:a\s+)?(\d[\d.,]*\s*(?:bcf|million barrels?|mb)\s+)?(weekly\s+)?draw\b/gi, "show a $1$2decline"],
  [/\bthe draw\b(?=[^.]{0,60}\binventor)/gi, "the decline"],
  [/\bglut of\b/gi, "oversupply of"],
  [/\b[Hh]ammers?\s+(?=[A-Z])/g, "heavily bombards "],
  // 24차 점검: 「Torches $86 Billion of … Fortune」→「재산이 860억 달러에 달했다」, 「Slip on Supply Gains」→「공급 감소」,
  // 「Is Short the Equivalent of」→「맞먹는」, 「Braces for」→「교정기」, 「Supplies Post Weekly Increase」
  [/\b(torch(?:es|ed)?|incinerat(?:es|ed)|vaporiz(?:es|ed))\s+(\$[\d.,]+\s*(?:billion|million|bn|b|m|trillion|tn)?)\s+of\b/gi, "wipes out $2 from"],
  [/\bslip(?:s|ped)? on supply gains\b/gi, "fall as supply rises"],
  [/\bsupply gains\b/gi, "rising supply"],
  [/\bis short (?:by )?the equivalent of\b/gi, "lacks capacity equal to"],
  [/\bbraces? for\b/gi, "prepares for"],
  [/\b(supplies|inventories|stockpiles|stocks)\s+post\s+(?:a\s+)?((?:weekly|monthly|surprise|first|second|third)\s+)?(increase|gain|rise|build|decline|drop|draw)\b/gi, "$1 show a $2$3"],
  // 22차 점검: 「in the run-up to」가 「준비 기간에」·「준비하는 동안」으로 옮겨져 「before」로 바꾼다
  [/\bahead of\b/gi, "before"],
  // 「Oil Returns Gains」(오른 폭을 반납)이 「석유 수익이 상승」으로
  [/\b(returns?|returned|returning|gives? back|gave back|giving back|pares?|pared|paring)\s+((?:its|some|all|most|earlier|early|recent|the)\s+)*gains\b/gi, "erases $2gains"],
  // 20차 점검: 「chip stocks」→「칩 재고」, 「inflation print」→「인쇄」, 「corporate raider」→「침입자」, 「first three quarters」→「1분기」
  // 23차 점검: 「Hit Chip Stocks Harder」의 Hit을 이름으로, shares를 「공유」로 읽었다 — 주식으로 못 박는다
  [/\bhit\s+((?:\w+\s+){0,2}(?:stocks|shares))\s+harder\b/gi, "hurt $1 more"],
  [/\b(chip|chipmaker|semiconductor|tech|AI|defen[cs]e|bank|energy|oil)\s+stocks\b/gi, "$1 equities"],
  // 「reportedly」가 번역에서 빠져 사실처럼 읽혔다(「이란, … 엔비디아 칩 사용」) — 「Reports say」로 앞에 세운다
  [/^([^.?!]{0,120}?)\breportedly\s+/i, "Reports say $1"],
  [/\b(inflation|CPI|PCE|PPI|jobs|payrolls?|GDP)\s+prints?\b/gi, "$1 reading"],
  [/\bcorporate raiders?\b/gi, "activist investor"],
  [/\bfirst (?:three|3) quarters\b/gi, "first nine months"],
  // 21차 점검: 「Banks Are Cashing In on」→「돈을 쓰고 있다」, 「Oil Exports Hold Up」→「수출은 정체」
  [/\bcash(?:ing|es|ed)?\s+in\s+on\b/gi, "profiting from"],
  [/\b(exports?|output|demand|supply|supplies|sales|prices?|shares|stocks)\s+(hold|holds|held|holding)\s+up\b/gi, "$1 remain resilient"],
];

export function prepareEnglishForKoreanMt(source: string): string {
  if (!source || !/[A-Za-z]/.test(source)) return source;
  const glossed = MT_GLOSSARY.reduce((text, [re, to]) => text.replace(re, to), source);
  let out = glossed.replace(MINE_HIT_RE, (_m, _verb: string, count: string | undefined, kind: string | undefined, mine: string) => {
    const plural = /s$/i.test(mine);
    return `${plural ? "were damaged by" : "was damaged by"} ${count ?? (plural ? "" : "a ")}${kind ?? ""}${mine}`.replace(/\s+/g, " ");
  });
  out = out.replace(COURTS_VERB_RE, (match, subject: string, verb: string) => {
    if (COURTS_ADJECTIVE_RE.test(subject) && !/^(?:Iran|Oman|Japan|Sudan|Taiwan|Pakistan|Afghanistan|Kazakhstan|Uzbekistan|Turkmenistan|Tajikistan|Kyrgyzstan|Azerbaijan|Bhutan|Yemen|Lebanon|Gabon|Chad|Niger|Mali|Haiti|Brunei|Kuwait|Bahrain|Qatar|Fiji|Hamas|Iraq|Israel)$/.test(subject)) {
      return match;
    }
    const woo = verb === "courts" ? "woos" : verb === "courted" ? "wooed" : "wooing";
    return `${subject} ${woo} `;
  });
  return out;
}

/**
 * 예전에 D1 캐시에 들어간 번역 가운데, 위 두 꼴로 틀린 것은 캐시를 쓰지 않고 다시 번역한다.
 * 후처리로 고칠 수 있는 기뢰 문장은 여기서 다시 번역하지 않는다(`fixKoreanTranslation`이 고친다).
 */
export function isKnownMistranslation(source: string, translated: string): boolean {
  if (!source || !translated) return false;
  if (isMeaningFlip(source, translated)) return true;
  // 32차 점검: 「denies abandoning Syrian Druze」가 「드루즈파를 버리고」로 — 부인이 빠지면 뜻이 뒤집힌다
  if (/\bden(?:y|ies|ied|ying)\s+(?:[a-z]+\s+)?[a-z]+ing\b/i.test(source) && !/부인|부정|아니|않|없|사실무근|반박/.test(translated)) return true;
  // 33차 점검: 「denies claims of media censorship, abandoning Syrian Druze」 — 부인이 앞 항목에만 붙고 「드루즈파를 버리고」가 남음
  if (/\bden(?:y|ies|ied|ying)\b[^.]{0,80},\s*(?:and\s+)?abandon(?:ing|ed)\b/i.test(source) && /버리고|버렸(?!다는)|저버리/.test(translated) && !/버렸다는|버린 적|저버렸다는/.test(translated)) return true;
  // 33차 점검: 「pretty far along」(꽤 진척됐다)이 「꽤 거리가 멀다」로 — 뜻이 반대
  if (/\bfar along\b/i.test(source) && /거리가\s*멀|멀리\s*떨어/.test(translated)) return true;
  // 33차 점검: 「Why Nothing Else Matters」가 「다른 것이 중요한 이유」로 — 뜻이 반대
  if (/\bnothing else matters\b/i.test(source) && !/만|외에|뿐|유일/.test(translated)) return true;
  // 32차 점검: 「IDR 2.479 million」이 「IDR 2479백만」으로 — 자릿수가 깨진 캐시는 다시 번역한다
  if (/\bmillion\b/i.test(source) && /\d\s?백만/.test(translated)) return true;
  // 「ahead of」(앞두고)가 비교 「…보다」로 남은 캐시 번역은 다시 번역한다(용어집을 거친 새 번역을 쓴다)
  if (/\bahead of\b/i.test(source) && !/\b(?:than|more|less|higher|lower|bigger|smaller)\b/i.test(source) && /[가-힣]보다\s/.test(translated)) return true;
  if (/\bahead of\b/i.test(source) && /준비\s*기간|준비하는\s*동안/.test(translated)) return true;
  // 「reportedly」·「chip stocks」 오역 캐시는 새 용어집으로 다시 번역한다(23차 점검)
  if (/\breportedly\b/i.test(source) && source.length <= 160 && !/보도|알려|전해|따르면|것으로|듯|의혹|주장/.test(translated)) return true;
  if (/\b(?:chip|semiconductor) stocks\b/i.test(source) && /공유/.test(translated)) return true;
  if (/\banalysts?['’]?\s+calls?\b/i.test(source) && /전화|통화/.test(translated)) return true;
  const courtsVerb = !/\bwoo/i.test(source) && /\bwoo(?:s|ed|ing)\b/.test(prepareEnglishForKoreanMt(source));
  return courtsVerb && /법원|재판소|궁정/.test(translated);
}

/*
 * 뜻이 뒤집힌 번역 — 무료 번역기가 부정·배제(「rules out」「no plan」)를 빼먹거나 오르내림을 거꾸로 옮긴 꼴
 * (2026-12-23 15차 점검: 「트럼프가 이란 공격을 배제하자 유가가 고점에서 내려옴」이 「공격을 명령해 최고치 경신」으로).
 * 잘못된 뜻을 보여 주느니 원문을 두는 편이 낫다 — 편집 데스크가 이 번역을 버리고, 공용 캐시도 다시 쓰지 않는다.
 */
const SRC_NEGATION_RE =
  /\b(?:no|not|never|none|nor|without|rules?\s+out|ruled\s+out|excludes?|excluded|denies|denied|deny|rejects?|rejected|refuses?|refused|downplays?|plays?\s+down|dismiss(?:es|ed)?|halts?|halted|suspends?|suspended|cancels?|cancell?ed|scraps?|scrapped|unlikely)\b|n['’]t\b/i;
const KO_NEGATION_RE =
  /않|없|아니|안\s|배제|제외|부인|거부|거절|못|말라|말 것|무시|일축|반대|불가|중단|중지|취소|철회|보류|폐기|낮게|희박|부정|축소|경시|과소|기각|반려|불허|부결|외면|퇴짜|차단|막아|막았|막는|금지|멈춰|멈췄|멈춘|끊|끝내|정지|아직/;
const SRC_DOWN_RE =
  /\b(?:falls?|fell|drops?|dropped|declines?|declined|slips?|slipped|retreats?|retreated|eases?|eased|tumbles?|tumbled|sinks?|sank|slides?|slid|plunges?|plunged|slumps?|slumped|dips?|dipped|sags?|sagged|lower|falls?\s+back)\b/i;
const SRC_UP_RE =
  /\b(?:rises?|rose|climbs?|climbed|gains?|gained|jumps?|jumped|surges?|surged|soars?|soared|rall(?:y|ies|ied)|higher|record\s+high|hits?\s+(?:a\s+)?(?:high|record)|spikes?|spiked|advances?|advanced|rebounds?|rebounded)\b/i;
const KO_DOWN_RE = /하락|내려|내린|내림|떨어|후퇴|약세|급락|하회|낮아|낮춰|감소|둔화|밀려|빠져|빠지|주춤|반락|떨어|약보합|미끄러/;
const KO_UP_RE = /상승|오름|오른|올라|올랐|최고치|최고가|급등|랠리|강세|반등|치솟|뛰어|뛰었|높아|증가|경신/;

/** 규제·통제·금지를 말하는 원문 — 번역에 「허용」만 남고 원문에 허락하는 말이 없으면 뜻이 뒤집힌 것이다(17차 점검: 일본 해외 클라우드 수출 통제 편입이 「허용」으로) */
const SRC_RESTRICT_RE =
  /\b(?:curbs?|curbed|restricts?|restricted|restrictions?|bans?|banned|controls?|tighten(?:s|ed|ing)?|clamps?\s+down|crack(?:s|ed)?\s+down|blocks?|blocked|limits?|limited|subject(?:s|ed)?\s+to)\b/i;
const SRC_PERMIT_RE = /\b(?:allow\w*|permit\w*|approv\w*|lets?|authori[sz]\w*|clears?|cleared|green[\s-]?light\w*|grants?|granted|lifts?|lifted|eases?|eased|relax\w*|exempt\w*|waive\w*)\b/i;
const KO_PERMIT_RE = /허용|허가|승인|풀어|풀었|해제|완화/;

/** 공급을 위협·차단·교란하는 원문 — 「Vessel Attacks Endangers Supplies」 */
const SRC_SUPPLY_THREAT_RE =
  /\b(?:endanger\w*|threat\w*|disrupt\w*|imperil\w*|jeopardi[sz]\w*|squeez\w*|chok\w*|cut(?:s|ting)?|hit(?:s|ting)?|halt\w*|block\w*)\b[^.]{0,30}\bsuppl(?:y|ies)\b|\bsuppl(?:y|ies)\s+(?:risks?|fears?|threats?|disruptions?|shock|crunch|squeeze|outage)\b/i;
const SRC_SUPPLY_UP_RE = /\b(?:supply|supplies|output|production)\s+(?:surge|jump|rise|rises|glut|increase|boost)\w*\b|\b(?:boost|raise|increase|lift)\w*\s+(?:supply|supplies|output|production)\b/i;

/** 같은 6자 이상 한글 구절이 두 번 나오는 꼴 — 「석유 공급 급증으로 석유 공급 급증」처럼 번역기가 말을 되풀이했다 */
function hasRepeatedPhrase(ko: string): boolean {
  const compact = ko.replace(/[\s"'“”‘’(),.·…:;!?-]+/g, "");
  if (compact.length < 12) return false;
  for (let i = 0; i + 6 <= compact.length; i += 1) {
    const chunk = compact.slice(i, i + 6);
    if (!/^[가-힣]{6}$/.test(chunk)) continue;
    if (compact.indexOf(chunk, i + 6) >= 0) return true;
  }
  return false;
}

export function isMeaningFlip(source: string, translated: string): boolean {
  const src = source.trim();
  const ko = translated.trim();
  if (!src || !ko || !/[가-힣]/.test(ko)) return false;
  // 28차 점검: 히브리어 「…לא להשתתף」(참여하지 말라)가 「참여할 것을 촉구」로 — 부정어가 동사 바로 앞에 있는데 번역에 부정이 없다
  if (/[\u0590-\u05FF]/.test(src) && /(?:^|[\s"'״׳(])(?:לא|שלא|אל)\s+[ליתנ][\u0590-\u05FF]{2,}/.test(src) && /촉구|하라고|할 것을|하도록/.test(ko) && !KO_NEGATION_RE.test(ko)) return true;
  if (!/[A-Za-z]/.test(src)) return false;
  if (SRC_NEGATION_RE.test(src) && !KO_NEGATION_RE.test(ko)) return true;
  if (SRC_RESTRICT_RE.test(src) && !SRC_PERMIT_RE.test(src) && KO_PERMIT_RE.test(ko)) return true;
  // 제목 길이(70자 이하)에서만 본다 — 긴 본문은 같은 이름·기관을 되풀이해 쓰는 게 자연스럽다
  if (ko.length <= 70 && hasRepeatedPhrase(ko)) return true;
  // 18차 점검: 「Russia-annexed Crimea」(병합된 크림) → 「크림 반도를 합병했다」 — 원문에는 누가 병합했다는 동사가 없다
  if (/\w-annexed\b/i.test(src) && !/(?<![-\w])annex(?:es|ed|ing)\b/i.test(src) && /(?:합병|병합)(?:했|하였|한다|하다|해)/.test(ko)) return true;
  // 「left open how long」(정하지 않았다)가 「공개했다」로(20차 점검) — 원문은 열어 두었다(미정)는 뜻이다
  if (/\bleft open\b|\bleaves? open\b/i.test(src) && /공개(?:했|하였|한다|함)/.test(ko) && !/미정|열어|정하지|밝히지/.test(ko)) return true;
  // 27차 점검: 「Tanker Hit Off Jubail」(유조선이 피격)이 「유조선이 Jubail을 공격」으로 — 피해자와 가해자가 뒤바뀌었다
  if (/\b(?:tankers?|ships?|vessels?|carriers?|freighters?|boats?|destroyers?|frigates?|bulkers?)\s+(?:was\s+|is\s+)?(?:hit|struck|attacked|targeted)\s+(?:off|near|in)\b/i.test(src) && /[을를]\s*(?:공격|타격|강타)(?:했|하였|합니다|한다|해)/.test(ko) && !/피격|공격(?:을|받)|당했|받았/.test(ko)) return true;
  // 25차 점검: 재고 「draw」(인출·감소)가 「증가」로
  if (/\bdraws?\b/i.test(src) && /\b(?:inventor\w*|stocks|storage|stockpiles?|bcf|barrels?|crude|gas)\b/i.test(src) && !/\b(?:builds?|rise|rises|increase\w*|injection)\b/i.test(src) && /증가|늘|무승부/.test(ko) && !/감소|인출|줄/.test(ko)) return true;
  // 24차 점검: 재산·시총이 날아갔는데(torches·wipes out) 「달했다·늘었다」, 공급이 느는데(supply gains) 「공급 감소」,
  // 전력이 모자라는데(is short) 「맞먹는다」
  if (/\b(?:torch(?:es|ed)?|wipes? out|wiped out|erases?|erased|incinerat\w*|vaporiz\w*)\b[^.]{0,40}\$[\d.,]+/i.test(src) && /(?:달했|늘었|증가|불어|도달|많아)/.test(ko) && !/(?:날|사라|잃|감소|증발|줄|손실|타격|떨어)/.test(ko)) return true;
  if (/\b(?:supply gains|supplies (?:rise|rising|grow|increase)|rising supply|supply (?:rises|grows|increases))\b/i.test(src) && /공급(?:량)?[이가은는]?\s*(?:감소|줄|축소|부족)/.test(ko)) return true;
  if (/\bis short (?:by )?(?:the equivalent of|\d)/i.test(src) && !/(?:부족|모자|못 미|달리|모잘)/.test(ko)) return true;
  // 「returns/gives back/pares gains」(오른 폭 반납)가 「수익 상승」으로(22차 점검)
  if (/\b(?:returns?|returned|gives? back|gave back|pares?|pared)\s+(?:(?:its|some|all|most|earlier|early|recent|the)\s+)*gains\b/i.test(src) && /(?:수익|이익|상승분?)[이가은는을를]?\s*(?:상승|증가|늘|올|돌아)/.test(ko) && !/반납|하락|축소|내주|되돌|줄/.test(ko)) return true;
  // 「cashing in」(이득을 봄)이 「돈을 쓴다」로, 「hold up」(버팀)이 「정체·지연」으로(21차 점검)
  if (/\bcash(?:ing|es|ed)?\s+in\b/i.test(src) && /(?:돈|현금)[을를]?\s*(?:쓰|지출|소비|쏟)/.test(ko)) return true;
  if (/\b(?:hold|holds|held|holding)\s+up\b/i.test(src) && /정체|지연|강도|멈춰|막혀|보류/.test(ko) && !/견조|버티|유지|선방/.test(ko)) return true;
  // 「attacks endanger supplies」(공급 위협)가 「석유 공급 급증」으로 — 원문이 공급을 위협·차단하는데 번역은 공급이 늘었다
  if (SRC_SUPPLY_THREAT_RE.test(src) && !SRC_SUPPLY_UP_RE.test(src) && /공급\s*(?:급증|증가|확대|늘)/.test(ko)) return true;
  // 법안(bill)이 「비용·청구서」로 남은 꼴(사후 교정이 못 고친 낱말)
  if (LEGISLATION_BILL_RE.test(src) && /(?:비용|청구서)/.test(ko) && !/법안|법률|입법/.test(ko)) return true;
  const down = SRC_DOWN_RE.test(src);
  const up = SRC_UP_RE.test(src);
  if (down && !up && KO_UP_RE.test(ko) && !KO_DOWN_RE.test(ko)) return true;
  if (up && !down && KO_DOWN_RE.test(ko) && !KO_UP_RE.test(ko)) return true;
  return false;
}

/** "기뢰를 공격했다" → "기뢰에 피격됐다" — 받침 꼴만 맞춰 바꾼다 */
function fixMineHit(out: string): string {
  const ending: Record<string, string> = { 했: "됐", 한: "된", 하: "되", 해: "돼" };
  const fixed = out.replace(/(기뢰|지뢰)를\s*(?:공격|타격|강타)(했|한|하|해)?/g, (_m, mine: string, end: string | undefined) => {
    return `${mine}에 피격${end ? ending[end] ?? "" : ""}`;
  });
  // "after striking naval mine" → "기뢰 공격으로 … 화재"(2026-12-23 5차 점검, Anadolu). 배가 기뢰에 걸린 것이라 피격이다.
  return fixed.replace(/(기뢰|지뢰)\s*공격(?=으로|에\s|[,.\s]|$)/g, "$1 피격");
}

/*
 * 무료 번역기가 짧은 성씨 하나를 유명인 이름으로 채운 꼴 — 「Kim」이 「김연아」로, 「Pak」이 「박세리」로 나왔다
 * (2026-12-26 점검). 원문에 그 사람의 이름이 없는데 번역에만 있으면 지어낸 이름이다. 북한 맥락의 맨 「Kim」은
 * 김정은으로, 그 밖에는 성씨만 남긴다. 원문에 그 사람이 실제로 나오면(「Kim Yuna」) 건드리지 않는다.
 */
const NK_CONTEXT_RE =
  /\b(?:north\s+korea\w*|n\.?\s?korea\w*|pyongyang|dprk|kcna|kim\s+jong[\s-]?un|workers['’]?\s+party)\b|북한|평양|조선중앙/i;
const HALLUCINATED_NAMES: ReadonlyArray<{ ko: string; real: RegExp; surname: RegExp; surnameKo: string }> = [
  { ko: "김연아", real: /\byu-?na\b/i, surname: /\bKim\b/, surnameKo: "김" },
  { ko: "박세리", real: /\bse-?ri\b/i, surname: /\b(?:Park|Pak)\b/, surnameKo: "박" },
  { ko: "박지성", real: /\bji-?sung\b/i, surname: /\b(?:Park|Pak)\b/, surnameKo: "박" },
  { ko: "손흥민", real: /\bheung-?min\b/i, surname: /\bSon\b/, surnameKo: "손" },
];

function fixHallucinatedNames(source: string, translated: string): string {
  let out = translated;
  for (const n of HALLUCINATED_NAMES) {
    if (!out.includes(n.ko) || n.real.test(source)) continue;
    // 맨 「Kim」이 북한 기사에 나오면 김정은이다(「Kim oversees missile test」)
    const to =
      n.surnameKo === "김" && n.surname.test(source) && NK_CONTEXT_RE.test(source) ? "김정은" : n.surnameKo;
    out = out.split(n.ko).join(to);
  }
  return out;
}

/** 한국어 번역문에서 흔한 오역만 원문과 대조해 바로잡는다. 고칠 것이 없으면 받은 글을 그대로 돌려준다. */
export function fixKoreanTranslation(source: string, translated: string): string {
  const src = source ?? "";
  const ko = translated ?? "";
  if (!src.trim() || !ko.trim() || !/[가-힣]/.test(ko)) return translated;
  let out = ko;
  for (const rule of RULES) {
    if (!rule.source.test(src)) continue;
    if (rule.unless?.test(src)) continue;
    if (rule.skipIfTranslated?.test(out)) continue;
    out = out.replace(rule.from, rule.to);
  }
  if (/[A-Za-z]/.test(src)) out = fixAgentivePassive(out);
  if (/[A-Za-z]/.test(src)) out = fixHallucinatedNames(src, out);
  MINE_HIT_RE.lastIndex = 0;
  if (MINE_HIT_RE.test(src)) out = fixMineHit(out);
  MINE_HIT_RE.lastIndex = 0;
  return out;
}
