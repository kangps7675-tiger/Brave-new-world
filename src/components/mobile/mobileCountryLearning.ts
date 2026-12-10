import { isUsableForCard, linkEntry, type LinkEntry } from "@/data/koreaLinkMap";

/**
 * 내 나라 탭의 학습 재료.
 *
 * 이 파일이 지키는 것
 * - 해설은 지정학을 처음 보는 사람 기준으로 쓴다. 약어는 그대로 두지 않고 `terms`에 풀어 쓴 문장을 같이 둔다
 *   (`mobileCountryTab.test.ts`가 본문에 남은 대문자 약어에 해설이 있는지 검사한다).
 * - 숫자는 새로 만들지 않는다. `figures`의 값은 한국 연결 지도(`src/data/koreaLinkMap`) 항목에서만 가져오고,
 *   항목이 미확인·값 없음이면 화면에서 숨긴다. 테스트가 글 속 숫자가 항목 값에 실제로 있는지 대조한다.
 * - 문장은 우리 해석이 아니라 재료 설명이다. 해석은 브리핑의 `시사점` 칸이 따로 맡는다.
 */

export type LearningLang = "ko" | "en";

export type LessonCopy = {
  /** 접힌 카드에서도 보이는 한 줄 — 왜 내 생활에 닿는가 */
  line: string;
  /** 이 칸이 무엇을 보여 주는가 */
  what: string;
  /** 왜 한국에 닿는가 */
  why: string;
  /** 스스로 확인 질문 */
  ask: string;
  /** 질문의 답 */
  answer: string;
};

export type LessonTerm = { term: string; ko: string; en: string };
export type LessonFigure = { ref: string; ko: string; en: string };

export type KoreaLesson = {
  /** 브리핑 행 id와 같다(economy는 수출통제 카드, 나머지는 전선·외교 칸) */
  id: string;
  copy: Record<LearningLang, LessonCopy>;
  terms: readonly LessonTerm[];
  figures: readonly LessonFigure[];
};

export const KOREA_LESSONS: readonly KoreaLesson[] = [
  {
    id: "economy",
    copy: {
      ko: {
        line: "반도체가 수출 넷 중 하나 — 규칙이 바뀌면 환율과 물가가 같이 흔들립니다.",
        what: "미국은 '이 장비와 기술은 어디로 보내지 마라'를 정하고, 중국은 '이 원료는 안 준다'로 맞섭니다. 이 칸은 그 규칙이 한국 기업에 실제로 닿은 일만 모았습니다. 한국은 반도체를 많이 파는데, 그 반도체를 중국 안 공장에서 만드는 몫이 있어서 양쪽 규칙에 함께 걸립니다.",
        why: "반도체는 한국이 파는 물건 넷 중 하나입니다. 규칙이 한 줄 바뀌면 공장 가동과 수출이 먼저 흔들리고, 그다음에 원화 값(환율)과 수입 물가가 따라 움직입니다. 삼성·SK하이닉스 이야기가 남의 회사 이야기로 안 들리는 이유입니다.",
        ask: "반도체가 한국 수출에서 차지하는 몫은?",
        answer: "2025년 24.4%, 넷 중 하나입니다. 그래서 반도체 규칙 변화가 환율과 물가에 크게 보입니다.",
      },
      en: {
        line: "Chips are one in four export dollars, so a rule change moves the won and prices.",
        what: "Washington decides where certain tools and technology may go. Beijing answers by holding back raw materials. This card collects only the changes that actually reached Korean firms. Korea sells a lot of chips and makes part of them in plants inside China, so both sets of rules catch it.",
        why: "Chips are about one in every four dollars Korea exports. One rule change moves plant output and exports first, and then the won and import prices. That is why a Samsung or SK hynix headline is not just company news.",
        ask: "How big are chips in Korea's exports?",
        answer: "24.4% in 2025, about one dollar in four. That is why chip rules show up in the exchange rate and prices.",
      },
    },
    terms: [
      {
        term: "수출통제",
        ko: "어떤 물건·기술을 어느 나라, 어느 회사에 못 팔게 정하는 것. 미국은 반도체 장비와 설계 기술에서 이 힘을 가장 크게 씁니다.",
        en: "Rules on who may receive certain goods or technology. The United States uses this most heavily on chipmaking tools and design software.",
      },
      {
        term: "VEU",
        ko: "미국산 장비를 건건이 허가받지 않고 들여오게 해 주던 예외 지위. 2025년 12월 31일부로 삼성·SK하이닉스의 중국 공장 것은 철회됐습니다.",
        en: "A standing exception that let a plant import US tools without a permit for each shipment. It was withdrawn for Samsung's and SK hynix's China plants from 31 December 2025.",
      },
      {
        term: "HBM",
        ko: "AI 학습에 쓰는 고성능 D램. 일반 D램보다 비싸게 팔립니다.",
        en: "High-bandwidth memory, the fast DRAM used to train AI. It sells for more than ordinary DRAM.",
      },
    ],
    figures: [
      { ref: "trade.semi.export.2025", ko: "반도체 수출 1733.9억 달러 · 전체 수출의 24.4% (2025)", en: "Chip exports $173.39B, 24.4% of all exports (2025)" },
      { ref: "trade.export.china.2025", ko: "중국에 판 수출 1308.1억 달러 · 전체의 18.4% (2025)", en: "Exports to China $130.81B, 18.4% of the total (2025)" },
    ],
  },
  {
    id: "ukraine",
    copy: {
      ko: {
        line: "유럽이 무기를 다시 사 모이면 한국 방산 공장이 돌아갑니다.",
        what: "러시아·우크라이나 전쟁 뒤로 유럽 나라들이 국방비를 늘리고 무기를 사 모읍니다. 이 칸 기사는 전투 장면보다 '누가 무엇을 얼마에 사 가는지'로 읽으면 한국과 이어집니다.",
        why: "한국은 세계에서 무기를 많이 파는 열 나라 안에 들고, 유럽에는 미국 다음으로 많이 팝니다. 유럽 주문이 이어지면 공장이 돌고 일자리가 생깁니다. 반대로 휴전 이야기가 커지면 그 주문이 줄 수 있습니다.",
        ask: "한국 무기 수출이 가장 많이 몰려 있는 나라는?",
        answer: "폴란드입니다. 2020~24년 수출의 46%가 폴란드로 갔습니다. 그 나라 계약이 멈추면 전체가 크게 흔들립니다.",
      },
      en: {
        line: "When Europe rearms, Korean defense plants keep running.",
        what: "Since Russia's full invasion of Ukraine, European states have raised defense budgets and gone shopping for weapons. Read this card for who is buying what, rather than for the battlefield.",
        why: "Korea is among the ten largest arms exporters and is the second biggest supplier to Europe after the United States. Continued European orders keep plants and jobs running. A ceasefire that sticks would shrink that demand.",
        ask: "Which single country takes the largest share of Korean arms exports?",
        answer: "Poland, 46% of exports in 2020-24. If Polish orders stop, the whole book shakes.",
      },
    },
    terms: [
      {
        term: "NATO",
        ko: "북대서양조약기구. 미국과 유럽 30여 나라가 묶인 군사 동맹으로, 한 나라가 공격받으면 함께 대응하는 것이 원칙입니다.",
        en: "The North Atlantic Treaty Organization, a military alliance of the United States and some 30 European states that treats an attack on one as an attack on all.",
      },
      {
        term: "SIPRI",
        ko: "스톡홀름국제평화연구소. 나라별 무기 거래를 집계해 매년 발표하는 곳이라, 무기 수출 순위의 기준으로 자주 인용됩니다.",
        en: "The Stockholm International Peace Research Institute, which tracks arms transfers and publishes the rankings usually cited for arms exports.",
      },
    ],
    figures: [
      { ref: "industry.defense.sipri.rank", ko: "세계 무기 수출 10위 · 점유율 2.2% (2020~24 집계)", en: "10th largest arms exporter, 2.2% of world sales (2020-24)" },
      { ref: "industry.defense.buyers.poland", ko: "폴란드로 간 비중 46% (2020~24)", en: "46% of those exports went to Poland (2020-24)" },
    ],
  },
  {
    id: "middle-east",
    copy: {
      ko: {
        line: "호르무즈가 막히면 기름값 → 배 삯 → 물가 순서로 내 지갑에 옵니다.",
        what: "호르무즈 해협은 사우디·이라크·쿠웨이트 기름이 좁은 바다를 지나 세계로 나가는 길목입니다. 이 칸은 그 길목이 막히는 소식, 유조선을 노린 공격, 배 보험료와 기름값을 함께 봅니다.",
        why: "한국이 사 오는 원유의 절반 넘게가 중동에서 오고, 그 대부분이 이 길목을 지납니다. 길목이 막히면 배가 돌아가느라 시간이 늘고 운임과 보험료가 오릅니다. 원유 도착이 늦어지면 기름값과 물가가 오르고, 원화 값도 약해지는 쪽으로 밀립니다.",
        ask: "호르무즈가 막히면 한국에서 가장 먼저 오르는 것은?",
        answer: "배 삯과 전쟁위험 보험료입니다. 그다음에 기름값과 물가로 번지고, 오래가면 환율에도 옵니다.",
      },
      en: {
        line: "If Hormuz closes, it reaches your wallet as fuel, then freight, then prices.",
        what: "The Strait of Hormuz is the narrow sea lane that carries Saudi, Iraqi and Kuwaiti oil to the world. This card follows closures and attacks on tankers, together with shipping insurance and oil prices.",
        why: "More than half of Korea's imported crude comes from the Middle East, and most of it passes this lane. When the lane is blocked, ships take longer routes and freight and insurance rise. Late crude lifts fuel and consumer prices and tends to weaken the won.",
        ask: "What rises first in Korea when Hormuz is blocked?",
        answer: "Freight and war-risk insurance, then fuel and consumer prices, then the exchange rate if it drags on.",
      },
    },
    terms: [
      {
        term: "호르무즈 해협",
        ko: "이란과 오만 사이 폭 30~40km 남짓의 물길. 걸프 지역 기름이 나가는 사실상 하나뿐인 큰 길입니다.",
        en: "The strait between Iran and Oman, about 30-40 km wide at its narrowest. It is effectively the only sea outlet for Gulf oil.",
      },
      {
        term: "전쟁위험 보험료",
        ko: "전쟁 위험이 있는 바다를 지나는 배에 더 붙는 보험료. 위험이 커지면 몇 배로 뛰기도 합니다.",
        en: "An extra insurance charge for ships sailing through a war-risk area. It can multiply when the risk rises.",
      },
      {
        term: "비축유",
        ko: "나라가 비상용으로 모아 둔 기름. 정부 것과 민간 회사 것을 합쳐 며칠치 쓸 수 있는지 셉니다.",
        en: "Oil held in reserve for emergencies. Days of cover count government and private stocks together.",
      },
    ],
    figures: [
      { ref: "energy.crude.me_share.2026_ytd", ko: "중동산 원유 비중 61.8% (2026년 1~8월)", en: "Middle East share of crude imports 61.8% (Jan-Aug 2026)" },
      { ref: "energy.crude.hormuz_share", ko: "원유의 70% 넘게가 호르무즈를 지남 (2026 국방부 발언 보도)", en: "Over 70% of crude passes Hormuz (2026 defense ministry statement, as reported)" },
      { ref: "energy.spr.days_cover", ko: "비축유 120일분 · 민간 것까지 206일분 (2026년 2월 기준)", en: "120 days of reserve crude, 206 including private stocks (end of Feb 2026)" },
    ],
  },
  {
    id: "china-taiwan",
    copy: {
      ko: {
        line: "중국이 제일 큰 손님이고, 반도체 위탁생산은 대만에 몰려 있습니다.",
        what: "대만해협은 중국 본토와 대만 사이의 물길입니다. 이 칸은 중국의 군사 훈련·봉쇄 위협과, 대만에 몰려 있는 반도체 위탁생산 소식을 함께 봅니다.",
        why: "중국은 한국이 물건을 가장 많이 파는 나라이고, 반도체는 그중에서도 큰 몫입니다. 해협이 흔들리면 중국으로 가는 수출길과 동아시아 배 길이 같이 좁아집니다. 반대로 대만 쪽 생산이 위태로워지면 다른 공장에 주문이 나뉠 여지도 생깁니다.",
        ask: "대만해협이 흔들릴 때 삼성에 기회가 생길 수 있는 까닭은?",
        answer: "반도체 위탁생산이 TSMC 한 곳에 75% 몰려 있어서, 주문을 나눠 받을 곳이 필요해질 수 있습니다. 다만 확신도는 낮게 봅니다.",
      },
      en: {
        line: "China is the biggest customer, and chip foundries sit in Taiwan.",
        what: "The Taiwan Strait separates the Chinese mainland from Taiwan. This card follows Chinese military drills and blockade threats alongside the chip foundries concentrated on the island.",
        why: "China is the market Korea sells to most, and chips are a large part of it. A shaky strait narrows both the export route to China and East Asian shipping lanes. If production in Taiwan looks unsafe, orders may also split toward other plants.",
        ask: "Why could a shaky Taiwan Strait be an opening for Samsung?",
        answer: "Chip foundry work is 75% concentrated at TSMC, so buyers may want a second source. Confidence in that is low.",
      },
    },
    terms: [
      {
        term: "파운드리",
        ko: "설계만 하는 회사 대신 실제로 반도체를 찍어 주는 공장. 대만의 TSMC가 세계 1위입니다.",
        en: "A plant that manufactures chips designed by others. Taiwan's TSMC is the world leader.",
      },
      {
        term: "TSMC",
        ko: "대만의 반도체 위탁생산 회사. 애플·엔비디아 같은 회사 설계를 대신 만들어 줍니다.",
        en: "Taiwan Semiconductor Manufacturing Company, which builds chips designed by firms such as Apple and Nvidia.",
      },
      {
        term: "대만해협",
        ko: "중국 본토와 대만 사이 폭 130~180km 물길. 세계 물동량이 많이 지나갑니다.",
        en: "The 130-180 km wide water between mainland China and Taiwan, carrying a large share of world shipping.",
      },
    ],
    figures: [
      { ref: "industry.semi.foundry.share", ko: "반도체 위탁생산 점유율 TSMC 75% · 삼성 6% (2026년 3분기)", en: "Foundry share: TSMC 75%, Samsung 6% (Q3 2026)" },
      { ref: "trade.semi.export.destinations.2025ytd", ko: "중국으로 간 반도체 수출 465.7억 달러 (2025)", en: "Chip exports to China $46.57B (2025)" },
    ],
  },
  {
    id: "korea-japan",
    copy: {
      ko: {
        line: "안보 비용은 결국 세금과 환율로 돌아옵니다.",
        what: "한반도·일본 칸은 북한의 미사일 발사, 북한과 러시아의 밀착, 한미일 공조, 국방비를 함께 봅니다.",
        why: "군사 긴장이 높아지면 나라 밖 돈이 안전한 곳으로 빠져나가며 원화가 약해지고, 방어 비용(국방비)이 늘면 세금과 재정 부담이 커집니다. 안보 뉴스가 경제 뉴스처럼 읽히는 이유입니다.",
        ask: "북한이 미사일을 쏘면 한국 경제에는 어떤 길로 오나?",
        answer: "두 길입니다. 하나는 긴장이 커져 외국인 자금이 빠지고 원화가 약해지는 길, 다른 하나는 국방비가 늘어 재정 부담이 커지는 길입니다.",
      },
      en: {
        line: "Security costs come back as taxes and the exchange rate.",
        what: "This card covers North Korean missile launches, North Korea's ties with Russia, trilateral coordination with Washington and Tokyo, and the defense budget.",
        why: "Higher military tension pushes foreign money toward safer places and weakens the won. A bigger defense bill means more taxes and borrowing. That is why security news reads like economic news.",
        ask: "How does a North Korean launch reach Korea's economy?",
        answer: "Two ways: tension pushes foreign money out and weakens the won, and a higher defense budget raises the tax and spending burden.",
      },
    },
    terms: [
      {
        term: "전시작전통제권",
        ko: "전쟁이 났을 때 한국군을 누가 지휘하느냐의 권한. 지금은 한미연합사령관이 맡고 있고, 한국이 넘겨받는 시점을 두 나라가 계속 미뤄 왔습니다.",
        en: "Wartime operational control, meaning who commands Korean forces in a war. A US general holds it now, and the handover date has repeatedly slipped.",
      },
      {
        term: "SCM",
        ko: "한미안보협의회의. 두 나라 국방장관이 매년 모여 군사 현안을 정하는 회의입니다.",
        en: "The Security Consultative Meeting, where the two defense ministers meet yearly on military issues.",
      },
    ],
    figures: [
      { ref: "security.nk.missiles.events", ko: "북한 탄도미사일 발사 16건 (2026년 10월 12일까지, 보도 집계)", en: "16 North Korean ballistic launches (to 12 Oct 2026, press tally)" },
      { ref: "security.kr.defense.budget.2027", ko: "2027년 국방예산 72.6조 원 · 전년보다 7.3% 늘어남", en: "2027 defense budget 72.6 trillion won, up 7.3% on the year" },
    ],
  },
  {
    id: "diplomacy",
    copy: {
      ko: {
        line: "회담은 사진이 아니라 남은 문서로 확인합니다.",
        what: "정상회담·외교장관회의에서 실제로 서명된 문서와 발표를 모읍니다. 같은 회담이라도 공동문서가 남았는지, 후속 일정이 잡혔는지에 따라 무게가 다릅니다.",
        why: "한일·한중·한미일 대화 창구가 열려 있으면 여행·문화·공급망 협력이 움직이고, 그 결과가 소비와 기업 매출로 내 생활에 닿습니다. 반대로 창구가 닫히면 수출 규제나 여행 제한이 다시 나올 수 있습니다.",
        ask: "회담이 실제 성과인지 어떻게 확인하나?",
        answer: "공동문서·서명·후속 일정이 남았는지 봅니다. 말로만 오간 것은 '확인되지 않음'으로 적습니다.",
      },
      en: {
        line: "A summit is judged by the document it leaves, not the handshake.",
        what: "This card collects the documents and statements actually signed at summits and foreign ministers' meetings. The same meeting weighs differently depending on whether a joint document or a follow-up date came out of it.",
        why: "Open channels with Japan, China and the trilateral format move travel, culture and supply chains, which reach daily life through spending and company sales. Closed channels can bring export curbs or travel limits back.",
        ask: "How do you tell whether a summit produced anything?",
        answer: "Check whether a joint document, signature or follow-up date exists. Talk alone is recorded as unconfirmed.",
      },
    },
    terms: [
      {
        term: "셔틀 회담",
        ko: "두 나라 정상이 서로 오가며 정기적으로 만나는 것. 한일은 다음 회담을 2027년 1월 일본에서 열기로 했습니다.",
        en: "A regular summit that two leaders take turns hosting. Korea and Japan set the next one for January 2027 in Japan.",
      },
      {
        term: "공동문서",
        ko: "회담이 끝난 뒤 두 나라가 함께 내놓는 합의문. 문장 한 줄이 실제 약속이 되므로, 회담 성과를 가늠하는 기준이 됩니다.",
        en: "A joint document issued by both sides after a meeting. Its wording is the actual commitment, so it is the yardstick for results.",
      },
    ],
    figures: [
      { ref: "diplomacy.cn.latest_summit", ko: "한중 정상회담 2026년 11월 18일 · 함께 발표한 서명 문서 없음", en: "Korea-China summit 18 Nov 2026, no signed document reported" },
      { ref: "diplomacy.jp.latest_summit", ko: "한일 정상회담 2026년 11월 17일 · 다음 셔틀 회담은 2027년 1월 일본", en: "Korea-Japan summit 17 Nov 2026, next shuttle meeting in Japan, January 2027" },
    ],
  },
];

export function lessonFor(id: string): KoreaLesson | undefined {
  return KOREA_LESSONS.find((l) => l.id === id);
}

/** 항목이 실제 값·출처를 갖고 있을 때만 화면에 내보낸다(미확인이면 조용히 빠진다) */
export type LearningFigureRow = {
  id: string;
  text: string;
  when: string;
  source: string;
  verified: boolean;
};

/** 출처 이름이 길어 모바일에서 두 줄을 넘기므로 앞부분만 남긴다 */
export function shortSource(name: string): string {
  return name.split(/[(（]/)[0]!.trim().slice(0, 44);
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** 한국 연결 지도의 asOf 표기를 사람이 읽는 기준 시점으로 바꾼다 */
export function asOfLabel(asOf: string, lang: LearningLang): string {
  const a = asOf.trim();
  let m = /^(\d{4})-(\d{2}) to (\d{4})-(\d{2})$/.exec(a);
  if (m) {
    const [y1, m1, y2, m2] = [m[1]!, m[2]!, m[3]!, m[4]!];
    if (lang === "ko") return y1 === y2 ? `${y1}년 ${Number(m1)}~${Number(m2)}월` : `${y1}년 ${Number(m1)}월~${y2}년 ${Number(m2)}월`;
    return y1 === y2 ? `${MONTHS_EN[Number(m1) - 1]}~${MONTHS_EN[Number(m2) - 1]} ${y1}` : `${MONTHS_EN[Number(m1) - 1]} ${y1}~${MONTHS_EN[Number(m2) - 1]} ${y2}`;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})[~-](\d{4})-(\d{2})-(\d{2})$/.exec(a);
  if (m) {
    if (lang === "ko") return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일~${m[4] === m[1] ? "" : `${m[4]}년 `}${Number(m[5])}월 ${Number(m[6])}일`;
    return `${Number(m[3])} ${MONTHS_EN[Number(m[2]) - 1]} ${m[1]}~${Number(m[6])} ${MONTHS_EN[Number(m[5]) - 1]} ${m[4]}`;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a);
  if (m) {
    if (lang === "ko") return `${m[1]}년 ${Number(m[2])}월 ${Number(m[3])}일`;
    return `${Number(m[3])} ${MONTHS_EN[Number(m[2]) - 1]} ${m[1]}`;
  }
  m = /^(\d{4})-Q(\d)$/.exec(a);
  if (m) return lang === "ko" ? `${m[1]}년 ${m[2]}분기` : `Q${m[2]} ${m[1]}`;
  m = /^(\d{4})-(\d{2})$/.exec(a);
  if (m) return lang === "ko" ? `${m[1]}년 ${Number(m[2])}월` : `${MONTHS_EN[Number(m[2]) - 1]} ${m[1]}`;
  if (/^\d{4}$/.test(a)) return lang === "ko" ? `${a}년` : a;
  return a;
}

export function entryForFigure(fig: LessonFigure): LinkEntry | undefined {
  const entry = linkEntry(fig.ref);
  return entry && isUsableForCard(entry) ? entry : undefined;
}

/** 이 교재의 숫자 칸 — 실제 항목이 살아 있는 것만 */
export function learningFigures(lesson: KoreaLesson, lang: LearningLang): LearningFigureRow[] {
  const rows: LearningFigureRow[] = [];
  for (const fig of lesson.figures) {
    const entry = entryForFigure(fig);
    if (!entry) continue;
    rows.push({
      id: `${lesson.id}:${fig.ref}`,
      text: fig[lang],
      when: asOfLabel(entry.asOf, lang),
      source: shortSource(entry.sources[0]?.name ?? ""),
      verified: entry.confidence === "verified",
    });
  }
  return rows;
}

/** 출처 등급을 화면 말로 */
export function sourceGrade(verified: boolean, lang: LearningLang): string {
  if (verified) return lang === "ko" ? "공식 자료" : "official";
  return lang === "ko" ? "보도 기준" : "reported";
}

// ── 오늘 학습 진도 (localStorage) ────────────────────────────────────────────
// 하루 단위로만 남긴다. 날짜가 바뀌면 어제 기록은 버리고 새로 센다.

export const LEARNING_STORAGE_KEY = "cv.mobile.country.learning.v1";

export type LearningProgress = { day: string; done: string[] };

/** 기기 시간대 기준 YYYY-MM-DD */
export function learningDayKey(at: Date): string {
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

export function parseLearningProgress(raw: string | null | undefined, day: string): LearningProgress {
  if (!raw) return { day, done: [] };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { day, done: [] };
    const { day: savedDay, done } = parsed as { day?: unknown; done?: unknown };
    if (savedDay !== day || !Array.isArray(done)) return { day, done: [] };
    const ids = done.filter((v): v is string => typeof v === "string" && v.length > 0);
    return { day, done: [...new Set(ids)] };
  } catch {
    return { day, done: [] };
  }
}

export function toggleLearning(progress: LearningProgress, id: string, day: string): LearningProgress {
  const base = progress.day === day ? progress.done : [];
  const next = base.includes(id) ? base.filter((x) => x !== id) : [...base, id];
  return { day, done: next };
}

export function learningDoneCount(progress: LearningProgress, day: string, ids: readonly string[]): number {
  if (progress.day !== day) return 0;
  const known = new Set(ids);
  return progress.done.filter((id) => known.has(id)).length;
}

export function readLearningProgress(day: string): LearningProgress {
  if (typeof window === "undefined") return { day, done: [] };
  try {
    return parseLearningProgress(window.localStorage.getItem(LEARNING_STORAGE_KEY), day);
  } catch {
    return { day, done: [] };
  }
}

export function writeLearningProgress(progress: LearningProgress): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LEARNING_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // 저장 공간이 막혀 있어도 화면은 계속 쓸 수 있게 둔다
  }
}
