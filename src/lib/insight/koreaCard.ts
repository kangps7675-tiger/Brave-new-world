import { isStale, isUsableForCard, linkEntry, type LinkEntry } from "@/data/koreaLinkMap";

/**
 * 「한국 시점」 인사이트 카드. 요약이 아니라 "그래서 한국에는 무엇이 달라지나"를 쓴다.
 *
 * 지키는 규칙
 * - 사실 문장은 한국 연결 지도의 항목 id를 달고, 그 항목이 카드에 쓸 수 있는 상태(값·출처 있음, 미확인 아님)여야 한다.
 *   문장 속 숫자는 달아 둔 항목 값에 실제로 있어야 한다(koreaCard.test.ts가 검사).
 * - 우리의 판단은 확신도(높음·중간·낮음)를 달고, 근거 중에 보도로만 확인된 것이 있으면 「높음」을 쓸 수 없다.
 * - 가정은 가정이라고 적는다. 근거 없는 단정을 사실 칸에 넣지 않는다.
 * - 정책 처방(「~해야 한다」)은 쓰지 않는다. 대신 얻는 것과 잃는 것을 쌍으로, 지켜볼 신호를 관측 가능한 형태로 적는다.
 */

export type Confidence = "높음" | "중간" | "낮음";

export type FactSentence = { tag: "사실"; text: string; refs: string[] };
export type JudgmentSentence = { tag: "판단"; text: string; refs: string[]; confidence: Confidence };
export type AssumptionSentence = { tag: "가정"; text: string };
export type Sentence = FactSentence | JudgmentSentence | AssumptionSentence;

export type TradeOff = { title: string; gain: JudgmentSentence; risk: JudgmentSentence };
export type Signal = { text: string; where: string };

export type KoreaCard = {
  id: string;
  title: string;
  lens: "한국";
  lead: string;
  exposure: FactSentence[];
  recent: FactSentence[];
  tradeoffs: TradeOff[];
  assumptions: AssumptionSentence[];
  signals: Signal[];
  /** 이 카드를 보여 줄 문서 글(제목·요약)을 알아보는 규칙 */
  topic: RegExp;
};

export const EXPORT_CONTROL_CARD: KoreaCard = {
  id: "kr.export-control",
  title: "수출통제·제재, 한국에는 무엇이 달라지나",
  lens: "한국",
  lead:
    "이 문서 한 장이 아니라 같은 주제(미국·중국의 반도체·광물 통제)를 한국 쪽에서 본 정리입니다. 한국이 이 싸움에 얼마나 걸려 있는지, 최근 한국 기업에 직접 닿은 일, 한국이 얻는 것과 잃는 것, 앞으로 지켜볼 신호 순서로 적었습니다.",
  exposure: [
    {
      tag: "사실",
      text: "2025년 한국 수출은 $709.7B이었고, 이 가운데 반도체가 $173.39B로 24.4%를 차지했다.",
      refs: ["trade.total.2025", "trade.semi.export.2025"],
    },
    {
      tag: "사실",
      text: "수출 상대로는 중국이 $130.81B(18.4%), 미국이 $122.87B(17.3%)였다.",
      refs: ["trade.export.china.2025", "trade.export.us.2025"],
    },
    {
      tag: "사실",
      text: "반도체 수출만 보면 2025년 1월 1일~12월 25일 중국 향이 $46.57B로, 표에 오른 지역 가운데 가장 컸다(대만·홍콩은 그 표에 없다).",
      refs: ["trade.semi.export.destinations.2025ytd"],
    },
    {
      tag: "사실",
      text: "중국 공장은 각 사의 해당 제품 생산에서 큰 몫을 차지하는 것으로 보도된다. 삼성 시안 낸드 약 40%, SK하이닉스 우시 D램 30% 넘게(자료에 따라 40%), 다롄 낸드 29%이며, 회사 공시로 확인한 값이 아니라 보도마다 다르다.",
      refs: ["industry.china.memory.footprint"],
    },
  ],
  recent: [
    {
      tag: "사실",
      text: "미국 상무부 산업보안국(BIS)은 2025년 9월 2일 최종 규칙으로 삼성 중국 반도체 법인, SK하이닉스 중국 법인, 인텔 다롄 법인 3곳의 VEU(검증된 최종사용자: 미국산 장비를 건건이 허가받지 않고 들여오게 해 주던 예외 지위)를 2025년 12월 31일부로 철회했다.",
      refs: ["sanctions.veu.revocation"],
    },
    {
      tag: "사실",
      text: "2025년 12월 30일, 2026년 한 해 장비를 들여오는 연간 허가가 났다고 보도됐다. 공장 유지·운영용이고 증설은 아니며 EUV급 장비는 계속 막혀 있다고 전해진다.",
      refs: ["sanctions.veu.annual_license_2026"],
    },
    {
      tag: "사실",
      text: "2026년 11월 4일 보도 기준으로 SK하이닉스(솔리다임)는 다롄 낸드 공장의 2027년 별도 허가를 미국과 협의 중이고, 미국 상무부 차관은 증설·고도화용 장비는 허용하지 않겠다는 입장이라고 전해진다. 상무부가 허가를 공식 거절한 것은 아니며, 삼성의 2027년 상황은 보도되지 않았고 11월 4일 이후는 확인하지 못했다.",
      refs: ["sanctions.veu.status_2027"],
    },
    {
      tag: "사실",
      text: "미국 칩스법 보조금에는 받은 뒤 10년 동안 우려국에서 반도체 생산능력을 크게 늘리는 거래를 금지하는 조건이 붙고, 어기면 보조금 전액을 환수할 수 있다.",
      refs: ["sanctions.chips.guardrails"],
    },
    {
      tag: "사실",
      text: "미국 안에 공장을 짓는 대가로, 삼성은 최대 $4.745B(2024년 12월 20일 발표), SK하이닉스는 최대 $458M 보조금과 $500M 대출(2024년 12월 19일 발표)을 칩스법에서 받기로 했다. 둘 다 '최대' 금액이고 공사 단계에 따라 나뉘어 지급된다.",
      refs: ["sanctions.chips.samsung_award", "sanctions.chips.skhynix_award"],
    },
    {
      tag: "사실",
      text: "중국은 2025년 10월 14일 한화오션 미국 자회사 5곳과의 거래를 금지했고, 2025년 11월 10일부터 1년간 유예했다. 유예 만료 뒤 상황은 확인하지 못했다.",
      refs: ["sanctions.china.hanwha_countermeasures"],
    },
    {
      tag: "사실",
      text: "중국의 희토류·핵심광물 수출통제는 2026년 11월 11일부터 2027년 1월 10일까지 다시 유예된 것으로 보도된다.",
      refs: ["sanctions.china.rare_earth_suspension"],
    },
  ],
  tradeoffs: [
    {
      title: "중국 안 공장 vs 미국의 통제",
      gain: {
        tag: "판단",
        text: "미국이 중국의 첨단 메모리 추격을 늦추는 동안은, HBM(AI 가속기에 붙는 고성능 D램)에서 SK하이닉스 50%·삼성 33%(2026년 2분기)인 지금의 우위가 길게 유지될 여지가 있다.",
        refs: ["industry.semi.hbm.share"],
        confidence: "낮음",
      },
      risk: {
        tag: "판단",
        text: "중국 공장은 허가가 해마다 갱신되는 구조가 되어, 설비 교체·증설을 몇 해 앞서 계획하기 어렵고 갱신이 막히는 해에는 가동에 차질이 생길 수 있다.",
        refs: ["sanctions.veu.revocation", "sanctions.veu.annual_license_2026", "sanctions.veu.status_2027"],
        confidence: "중간",
      },
    },
    {
      title: "미국 현지 투자와 보조금",
      gain: {
        tag: "판단",
        text: "삼성 테일러·SK 인디애나처럼 미국 안 생산에 보조금이 걸려 있어, 미국 쪽 규제 부담을 한쪽에서는 덜 수 있다.",
        refs: ["sanctions.chips.samsung_award", "sanctions.chips.skhynix_award"],
        confidence: "중간",
      },
      risk: {
        tag: "판단",
        text: "보조금은 '최대' 금액을 단계별로 받고 중국 증설 금지 조건이 10년 붙는 구조라서, 규칙이 바뀌거나 재협상(2025년 8월 지분 요구 논의 보도)이 현실이 되면 받는 몫이 줄 수 있다.",
        refs: ["sanctions.chips.samsung_award", "sanctions.chips.guardrails", "sanctions.chips.renegotiation"],
        confidence: "낮음",
      },
    },
    {
      title: "중국의 맞불과 원료",
      gain: {
        tag: "판단",
        text: "중국이 통제를 유예하는 동안에는 희토류·흑연 같은 원료 수급이 막힐 위험이 당장은 낮다.",
        refs: ["sanctions.china.rare_earth_suspension"],
        confidence: "중간",
      },
      risk: {
        tag: "판단",
        text: "흑연 98%·망간 84%·리튬 81%·희토류 80%를 중국에 기댄다는 보도(기관·기준 연도 미상)가 맞다면, 유예가 끝나는 날 배터리·자석 업체가 곧바로 영향권에 든다. 한화 사례처럼 한국 기업의 미국 자회사가 표적이 될 수도 있다.",
        refs: ["trade.minerals.china_dependence.news1", "sanctions.china.hanwha_countermeasures"],
        confidence: "낮음",
      },
    },
  ],
  assumptions: [
    { tag: "가정", text: "미국이 중국 공장에 연간 허가 방식을 2027년에도 이어 간다고 가정한다. 2027년분 허가는 아직 확인되지 않았다." },
    { tag: "가정", text: "중국의 유예 연장이 2027년 1월 10일 이후 어떻게 될지는 알 수 없다. 이어진다고도 끊긴다고도 가정하지 않고, 두 경우를 신호로 나눠 둔다." },
  ],
  signals: [
    {
      text: "BIS가 삼성·SK하이닉스에 2027년분 허가를 내주는지, 내준다면 유지용에 한정되는지. 2026년분이 12월 30일에 났다는 보도에 비추면 올해 말이 첫 갈림길이다.",
      where: "로이터 등 보도, 미국 상무부 공지",
    },
    { text: "중국 상무부가 2027년 1월 10일 전에 희토류·핵심광물 통제 유예를 또 늘리는지.", where: "중국 상무부 공고" },
    { text: "한화오션 미국 자회사에 대한 중국의 거래 금지 유예(2025년 11월 10일부터 1년)가 2026년 11월 뒤에도 이어졌는지.", where: "중국 상무부 공고" },
    { text: "반도체의 대중국 수출이 달마다 꺾이는지, 대미·아세안 쪽으로 옮겨 가는지.", where: "산업통상부 월간 수출입 보도자료" },
  ],
  topic:
    /export control|entity list|\bBIS\b|\bVEU\b|semiconductor|advanced chip|ai chip|chips act|rare earth|critical mineral|수출\s?통제|반도체|희토류|핵심광물|칩스법/i,
};

export const KOREA_CARDS: readonly KoreaCard[] = [EXPORT_CONTROL_CARD];

/** 문서 제목·요약에 맞는 카드. 없으면 null — 카드는 맞는 주제에서만 보인다 */
export function koreaCardFor(text: string): KoreaCard | null {
  for (const c of KOREA_CARDS) if (c.topic.test(text)) return c;
  return null;
}

export function cardSentences(card: KoreaCard): Sentence[] {
  return [
    ...card.exposure,
    ...card.recent,
    ...card.tradeoffs.flatMap((t) => [t.gain, t.risk]),
    ...card.assumptions,
  ];
}

export function cardRefs(card: KoreaCard): string[] {
  const ids = new Set<string>();
  for (const s of cardSentences(card)) if ("refs" in s) for (const r of s.refs) ids.add(r);
  return [...ids];
}

export type CardEvidence = {
  entries: LinkEntry[];
  verified: number;
  secondary: number;
  /** 근거 중 가장 오래된 확인일(YYYY-MM-DD) */
  oldestRetrievedAt: string | null;
  /** 확인 주기를 넘긴 근거 */
  stale: LinkEntry[];
};

/** 근거 id 묶음의 현황(확인 등급 개수·가장 오래된 확인일·확인 주기를 넘긴 것) */
export function evidenceForRefs(refs: readonly string[], now: number): CardEvidence {
  const entries = [...new Set(refs)]
    .map((id) => linkEntry(id))
    .filter((e): e is LinkEntry => Boolean(e) && isUsableForCard(e as LinkEntry));
  const dates = entries.flatMap((e) => e.sources.map((s) => s.retrievedAt)).sort();
  return {
    entries,
    verified: entries.filter((e) => e.confidence === "verified").length,
    secondary: entries.filter((e) => e.confidence === "secondary").length,
    oldestRetrievedAt: dates[0] ?? null,
    stale: entries.filter((e) => isStale(e, now)),
  };
}

/** 카드가 기댄 근거의 현황. 카드 아래에 그대로 보여 준다 */
export function cardEvidence(card: KoreaCard, now: number): CardEvidence {
  return evidenceForRefs(cardRefs(card), now);
}

/** 정책 처방처럼 읽히는 어미. 카드 문장에 쓰지 않는다 */
export const PRESCRIPTIVE = /(해야 한다|해야 합니다|하라\.|바람직|권고한다|촉구한다|서둘러야)/;
