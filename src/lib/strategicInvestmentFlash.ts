/**
 * 국책·전략 인프라 대형 투자(캐펙스) 속보 판별 — 금색 배너로 올릴 글.
 *
 * 위쪽 가운데 속보 배너는 지금까지 «무력 충돌»과 «거시 충격»만 큰 경보로 올렸다.
 * 그런데 세계 시장을 먼저 움직이는 것은 반도체 보조금 법안 집행, AI 데이터센터 착공,
 * 국부펀드의 전력·해저케이블 계약처럼 «확정된 대형 투자»인 경우가 많다.
 * 이 판별기는 그런 글만 골라 금색(gold)으로 띄우려고 있다.
 *
 * 고르는 기준은 세 겹이다. 셋 다 통과해야 한다.
 *  1. **분야** — 아래 다섯 갈래 중 하나에 걸려야 한다.
 *       - 데이터센터·소버린 AI: 하이퍼스케일/AI 데이터센터, 스타게이트, AI 기가팩토리, 소버린 AI 클라우드
 *       - 반도체·산업 정책: CHIPS Act, EU Chips Act, 인플레이션감축법(IRA), 핵심원자재법, 반도체·배터리 보조금
 *       - 국부펀드·국가 투자: PIF, ADIA, 무바달라, GIC, 테마섹, 국책은행
 *       - 에너지·전력망: SMR·원전, 전력망·송전망, 해저케이블, HVDC
 *       - 방산 산업: 방산 수주·함정/잠수함/전투기 계약
 *  2. **확정된 움직임** — 승인·체결·착공·수주·보조금처럼 이미 벌어진 일이거나,
 *     투자·건설처럼 진행형이라도 규모($10 billion · 10조원 · €5bn …)가 제목에 드러나야 한다.
 *     «검토 중»·«전망»처럼 아직 아닌 글과, 주가 등락만 말하는 시황 기사는 여기서 빠진다.
 *  3. **루머·전망 제외** — rumor, could, may consider, 검토 중, 전망, 법안 발의, 철회·중단은 버린다.
 *
 * 판정은 제목이 먼저다. 본문은 제목이 비었을 때만 보고, 금액만 본문에서 한 번 더 본다
 * (제목에 «착공»처럼 확실한 동사가 있고 금액은 본문 첫 줄에 있는 경우가 흔하다).
 * 부르는 곳은 두 군데다 — `bannerSeverity`(심각도 3)와 `arrivalWatch`(분류를 capex로 바꿔 금색 톤).
 */

export type StrategicInvestmentKind =
  | "data_center"
  | "semiconductor"
  | "sovereign_fund"
  | "energy_grid"
  | "defense_industrial";

export type StrategicInvestmentMatch = {
  /** 가장 두드러진 갈래 — 여러 갈래가 걸리면 아래 DOMAIN_RE 순서에서 앞의 것 */
  kind: StrategicInvestmentKind;
  /** 걸린 갈래 전부 */
  kinds: StrategicInvestmentKind[];
  /** 규모(10조원 · $10 billion …)가 글에 드러났는가 */
  scale: boolean;
};

const DOMAIN_RE: Record<StrategicInvestmentKind, RegExp> = {
  data_center:
    /\b(?:data\s?cent(?:er|re)s?|hyperscale|stargate|ai\s+(?:factory|factories|gigafactor(?:y|ies)|cloud|infrastructure|supercluster\w*|comput\w+\s+cluster)|sovereign\s+(?:ai|cloud|compute)|national\s+ai\s+(?:cloud|infrastructure|compute))\b|데이터\s?센터|하이퍼스케일|스타게이트|AI\s?(?:공장|팩토리|기가팩토리|클라우드|인프라|컴퓨팅)|소버린\s?AI|국가\s?AI\s?(?:클라우드|인프라|컴퓨팅)/i,
  semiconductor:
    /\b(?:chips\s+act|chips\s+and\s+science\s+act|eu\s+chips\s+act|european\s+chips\s+act|inflation\s+reduction\s+act|critical\s+raw\s+materials\s+act|semiconductors?|chipmakers?|microchips?|chip\s+(?:plant|factory|fab|facility|manufacturing|production|subsid\w*|funding)|(?:wafer\s?)?fabs?|foundr(?:y|ies)|lithography|(?:battery|batteries)\s+(?:plant|factory|gigafactory|manufacturing|cell)|gigafactor(?:y|ies))\b|반도체|칩\s?법|칩스\s?법|CHIPS\s?(?:Act|법)|인플레이션\s?감축법|핵심\s?원자재법|배터리\s?(?:공장|증설|생산)|파운드리|팹|(?:반도체|배터리|AI)\s?(?:보조금|세액\s?공제|지원금)/i,
  sovereign_fund:
    /\b(?:pif|public\s+investment\s+fund|adia|mubadala|gic|temasek|sovereign\s+wealth\s+fund\w*|state\s+(?:development|investment)\s+bank|development\s+bank|kexim|jbic|jica|export[-\s]?import\s+bank|norfund|aiib)\b|국부\s?펀드|국가\s?(?:투자|개발)\s?(?:은행|펀드)|국책\s?(?:은행|펀드|금융)|정책\s?금융|산업은행|수출입은행|국민연금/i,
  energy_grid:
    /\b(?:smrs?|small\s+modular\s+reactor\w*|nuclear\s+(?:reactor\w*|plant\w*|power|energy|capacity|new[-\s]?build)|reactor\w*|nuclear\s+(?:deal|contract|project)|power\s+grid|grid\s+(?:capacity|expansion|upgrade|investment|connection|infrastructure)|transmission\s+(?:line\w*|network|grid|capacity)|subsea\s+cable\w*|undersea\s+cable\w*|interconnector\w*|high[-\s]?voltage|hvdc|pumped\s+storage|grid[-\s]?scale\s+(?:battery|storage))\b|원전|원자로|소형\s?모듈\s?원자로|SMR|전력망|송전망|배전망|변전소|해저\s?케이블|초고압|HVDC|계통\s?연계|양수\s?발전|에너지\s?저장/i,
  defense_industrial:
    /\b(?:defen[cs]e\s+(?:industrial|contract\w*|order\w*|production|procurement|deal)|arms?\s+(?:deal|contract\w*|order\w*|package|sale)|military\s+(?:contract\w*|order\w*|procurement)|frigate\w*|submarine\w*|warship\w*|fighter\s?jet\s+(?:deal|contract|order)|missile\s+(?:production|plant|factory))\b|방산.{0,10}(?:계약|수주|수출|투자|공장)|무기.{0,10}(?:수출|계약|발주)|함정.{0,14}(?:수주|계약)|잠수함.{0,14}(?:수주|계약)|전투기.{0,14}(?:수주|계약)|방위산업/i,
};

/** 이미 벌어진 움직임 — 규모가 없어도 확정으로 본다 */
const STRONG_ACTION_RE =
  /\b(?:approv(?:es?|ed|al)|signs?|signed|signing|enacts?|enacted|pass(?:es|ed)|award(?:s|ed)?|grants?|granted|subsid(?:y|ies|ized|ised|ize|ise)|tax\s+credit\w*|breaks?\s+ground|broke\s+ground|groundbreaking|inaugurat\w*|commenc\w*|begins?\s+(?:construction|building|work|production|operations)|starts?\s+(?:construction|building|work|production)|(?:construction|building)\s+(?:begins?|starts?|underway)|under\s+construction|commits?|committed|committing|commitment|announc(?:es?|ed)|unveils?|unveiled|contracts?|contracted|wins?|won|finaliz(?:es?|ed)|puts?\s+in(?:to)?\s+service|secures?|secured)\b|승인|인가|허가|확정|착공|기공|준공|체결|계약\s?체결|수주|발주|보조금|세액\s?공제|선정|공식\s?발표|확정\s?발표/i;

/** 진행형 — 규모(10조원 · $10 billion …)가 함께 드러나야 확정으로 본다 */
const SCALE_ACTION_RE =
  /\b(?:invest(?:s|ed|ing|ment\w*)?|builds?|building|buildup|develop(?:s|ed|ing|ment)?|expands?|expansion|funds?|funding|financ(?:es?|ed|ing)|backs?|backed|launch(?:es|ed)?|creates?|adds?\s+capacity|deploys?|opens?|selects?\s+site|to\s+(?:build|invest|construct))\b|투자|출자|건설|신설|증설|조성|유치|지원|확대|구축|설립/i;

/** 규모 — 10조원, $10 billion, €5bn, 50억 달러 … */
const SCALE_RE =
  /[$€£¥]\s?\d[\d.,]*\s?(?:t|tn|trillion|b|bn|billion|m|mn|million)\b|\b\d+(?:\.\d+)?\s?(?:billion|trillion)\b|\b(?:billion|trillion)[-\s]?(?:dollars?|euros?|won|yen|pounds?)\b|\b\d+(?:\.\d+)?\s?million\s?(?:dollars?|euros?|won|yen|pounds?)\b|\d[\d,.]*\s?조\s?(?:원|달러|유로|엔)?|\d[\d,.]*\s?(?:억|천)\s?(?:달러|유로|원|엔)/i;

/**
 * 아직 아닌 말 — 루머·검토·전망·법안 발의·철회.
 * «may»는 5월(May)과 겹치므로 뒤에 동사가 올 때만 잡는다.
 */
const RUMOR_RE =
  /\b(?:rumou?rs?|reportedly|speculat\w*|could|might|would|weighs?|weighing|mulls?|mulling|consider(?:s|ing)?|explor(?:es?|ing)|in\s+(?:early\s+|preliminary\s+)?talks|preliminary|feasibility\s+study|proposals?|proposes?|proposed|drafts?|drafted|prepares?|preparing|applications?|apply|applying|sign[-\s]?ups?|expected\s+to|set\s+to|forecast\w*|outlook|preview|what\s+to\s+watch|what\s+if|analysis|explainer|explained|opinion|editorial|petition|lobby\w*|seeks?|seeking|urges?|urged|calls?\s+on|bills?\b|legislation|scraps?|scrapped|cancels?|cancel(?:ed|led)|halts?|halted|suspends?|suspended|delays?|delayed|shelves?|shelved|blocks?|blocked|rejects?|rejected|den(?:ies|ied)|protest\w*|oppos\w*|lawsuits?|sues?)\b|\bmay\s+(?:consider|build|invest|approve|fund|award|launch|expand|create|open|start|unveil|sign|get|win|take|face|see|be)\b|루머|설\s?가설|가능성|전망|예상|예정|검토|논의\s?(?:중|중인|하고|해|된다)|추진\s?(?:중|중인)|고려|계획\s?(?:중|중인)|구상|예고|우려|분석|관측|초안|제안|발의|입법|법안|기대감|수혜|테마주|설명|가이드|신청|접수|모집|철회|취소|중단|보류|반대|무산|불발|규제|소송|시위|갈등/i;

/** 원전 재가동·가동 재개 — 새 투자가 아니라 설비 재가동 정책이다 */
const NUCLEAR_RESTART_RE =
  /\b(?:restart(?:s|ed|ing)?|resume[sd]?|re-?start(?:s|ed|ing)?|reopen(?:s|ed|ing)?|returns?\s+to\s+(?:service|operation|operations)|back\s+online|comes?\s+back\s+online)\b[^.]{0,40}\b(?:nuclear|reactor|plant|unit)\b|\b(?:nuclear|reactor|plant|unit)\b[^.]{0,40}\b(?:restart(?:s|ed|ing)?|resume[sd]?|reopen(?:s|ed|ing)?|back\s+online)\b|원전\s?(?:재가동|재운영)|원자로\s?(?:재가동|재운영)|가동\s?재개/i;

/** 주가·지수 등락만 말하는 기사 — 투자 확정 소식이 아니라 시황이다 */
const MARKET_REACTION_RE =
  /\b(?:shares?|stocks?|equities|index|indices|bourse\w*|nasdaq|s&p\s?500|dow\s+jones|kospi|kosdaq|nikkei|ftse|stoxx|wall\s+street|market\s+cap\w*|price\s+target\w*)\b|주가|증시|코스피|코스닥|나스닥|시가총액|목표주가|투자의견|반도체주|전력주|원전주|방산주|데이터\s?센터주|AI주|수혜주|대장주/i;
const MARKET_MOVE_RE =
  /\b(?:rises?|rose|rising|falls?|fell|falling|jumps?|jumped|surges?|surged|soars?|soared|slips?|slipped|drops?|dropped|gains?|gained|rall(?:y|ies|ied)|climbs?|climbed|plunges?|plunged|tumbles?|tumbled|slides?|slid|closes?|closed|higher|lower|record\s+(?:high|low)|rebounds?|rebounded)\b|상승|하락|급등|급락|폭등|폭락|반등|마감|강세|약세|혼조|들썩/i;
/** 시장 반응 기사라도 «승인·수주·착공»처럼 확정된 일이 제목에 있으면 캐펙스 소식으로 남긴다 */
const CONFIRMED_ACTION_RE =
  /\b(?:approv\w*|signs?|signed|award\w*|grants?|granted|breaks?\s+ground|broke\s+ground|groundbreaking|commit(?:s|ted|ting|ment)?|contracts?|contracted|finaliz\w*)\b|승인|인가|확정|착공|기공|체결|수주|발주|보조금\s?(?:지급|확정)/i;

function flatten(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/**
 * 국책·전략 인프라 대형 투자 속보인가. 맞으면 갈래와 규모 여부를 돌려주고 아니면 null.
 *
 * 제목(headline)이 기준이다. 제목이 비었을 때만 본문을 제목 자리로 쓴다.
 * 금액만 본문에서 한 번 더 본다 — «착공 확정» 같은 동사는 제목에 있고 금액은 첫 줄에 있는 경우.
 */
export function classifyStrategicInvestmentFlash(
  title: string | null | undefined,
  text?: string | null,
): StrategicInvestmentMatch | null {
  const head = flatten(title);
  const body = flatten(text);
  const headline = head || body;
  if (!headline) return null;

  // 주가 등락만 말하는 시황 기사는 확정된 수주·승인·착공이 함께 있을 때만 남긴다
  if (
    MARKET_REACTION_RE.test(headline) &&
    MARKET_MOVE_RE.test(headline) &&
    !CONFIRMED_ACTION_RE.test(headline)
  ) {
    return null;
  }
  // 루머·검토·전망·법안 발의·철회는 투자가 «된» 소식이 아니다
  if (RUMOR_RE.test(headline)) return null;
  // 원전 재가동·가동 재개는 민간 설비 운영 정책이지 대형 투자가 아니다
  if (NUCLEAR_RESTART_RE.test(headline)) return null;

  const kinds = (Object.keys(DOMAIN_RE) as StrategicInvestmentKind[]).filter((kind) =>
    DOMAIN_RE[kind].test(headline),
  );
  if (kinds.length === 0) return null;

  const scale = SCALE_RE.test(`${headline} ${body}`);
  const strong = STRONG_ACTION_RE.test(headline);
  const weak = SCALE_ACTION_RE.test(headline) && scale;
  if (!strong && !weak) return null;

  return { kind: kinds[0], kinds, scale };
}

/** 부르는 쪽이 읽기 쉽게 쓰는 이름 */
export function isStrategicInvestmentFlash(
  title: string | null | undefined,
  text?: string | null,
): boolean {
  return classifyStrategicInvestmentFlash(title, text) !== null;
}
