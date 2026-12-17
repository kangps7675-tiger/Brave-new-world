import type { NewsStreamItem, NewsTheater } from "@/lib/news/types";
import { rareTagsOf } from "@/lib/news/eventScenarios";
import type { PolledDoc } from "@/lib/officialDocs/matchPolled";
import { evidenceForRefs, type CardEvidence, type FactSentence, type JudgmentSentence } from "./koreaCard";
import { isBriefWorthyDoc, keepsInBrief } from "./koreaBriefScope";
import { fixKoreanTranslation } from "@/lib/news/translationKoPostEdit";
import { outletName } from "@/lib/news/outletDisplay";
import { docIssuerName } from "@/lib/officialDocs/issuerDisplay";

/**
 * 「한국 시사점 브리핑」 — 각 전선·국제분쟁 뉴스와 외교 문서를 한 화면에 모아, 한국에 미치는 지정학적 시사점을 같이 읽게 한다.
 *
 * 지키는 규칙
 * - 최신성: 뉴스는 72시간 안의 것만 보인다. 그보다 오래된 기사는 빼고, 새 소식이 없는 전선은 "없다"고 적는다(옛 기사로 채우지 않는다).
 *   공식 문서(관보·성명·조약)는 연관 근거라서 과거 사례도 보인다. 다만 14일보다 오래된 것은 「과거 근거」로 표시하고 날짜를 적으며, 최근 것이 먼저 나온다.
 *   몇 해 전 조약·협정도 오늘 기사와 드문 지명이 겹치면 전선마다 한두 자리를 얻는다(최근 문서에만 밀리지 않게).
 *   항목마다 몇 시간·며칠 전인지를 단다.
 * - 확인처: 링크(원문 주소)가 없는 기사·문서는 싣지 않는다. 화면은 모든 항목에 「원문 보기」 링크를 단다.
 * - 주제: 전선은 피드가 정하지만, 그 전선 안에서 지정학·안보·공급망과 무관한 기사(미국 국내 행정, 관광, 소비재,
 *   지방 정치, 스포츠 단신)는 빼고 보여 준다 — 판단은 `koreaBriefScope`가 한다. 같은 기준을 화면·모바일·메일이 같이 쓴다.
 * - 시사점은 한국 연결 지도의 항목을 근거로 한 우리의 판단이다. 얻는 것과 잃는 것을 쌍으로 쓰고, 정책을 권하지 않는다.
 *   시사점은 그 전선에 최근 소식이 있을 때만 보인다.
 */

/** 내부 검색용 글자(haystack)를 떼고 화면에 줄 문서만 남긴다 */
function stripHaystack<T extends { haystack: string }>(d: T): Omit<T, "haystack"> {
  const out: Partial<T> = { ...d };
  delete out.haystack;
  return out as Omit<T, "haystack">;
}

export const FRESH_NEWS_MS = 72 * 3_600_000;
/** 이보다 오래된 공식 문서는 「과거 근거」로 표시한다(빼지는 않는다) */
export const RECENT_DOC_MS = 14 * 86_400_000;
/** 한 전선에 보여 주는 새 소식 수 — 화면·메일이 같은 재료를 쓴다(메일은 그중 더 좁게 골라 싣는다) */
export const NEWS_PER_SECTION = 10;
/** 한 전선에 보여 주는 공식 문서 수와, 그중 오래된 「과거 근거」에 내주는 자리 */
export const DOCS_PER_SECTION = 5;
export const PAST_DOC_SLOTS = 2;
/** 외교·공식 문서 칸에 모아 보이는 문서 수 */
export const DIPLOMACY_DOCS = 12;

export type BriefSectionId = "ukraine" | "middle-east" | "china-taiwan" | "korea-japan";

type SectionDef = { id: BriefSectionId; title: string; subtitle: string; theaters: NewsTheater[]; docTopic: RegExp };

export const BRIEF_SECTIONS: readonly SectionDef[] = [
  {
    id: "ukraine",
    title: "러시아·우크라이나 전선",
    subtitle: "전선 상황과 유럽의 재무장",
    theaters: ["russia-ukraine"],
    docTopic: /ukrain|russia|kremlin|nato|우크라|러시아|나토/i,
  },
  {
    id: "middle-east",
    title: "중동",
    subtitle: "호르무즈·홍해와 에너지",
    theaters: ["middle-east"],
    docTopic: /iran|israel|gaza|hormuz|red sea|houthi|yemen|이란|이스라엘|가자|호르무즈|홍해|예멘/i,
  },
  {
    id: "china-taiwan",
    title: "대만해협·중국",
    subtitle: "미중 경쟁과 반도체 공급망",
    theaters: ["china-taiwan"],
    docTopic: /taiwan|china|beijing|chinese|대만|중국|베이징/i,
  },
  {
    id: "korea-japan",
    title: "한반도·일본",
    subtitle: "북한·북러 밀착과 한미일",
    theaters: ["korea", "japan"],
    docTopic: /korea|dprk|pyongyang|japan|tokyo|한국|북한|평양|일본|도쿄/i,
  },
];

export type BriefNews = {
  id: string;
  title: string;
  source: string;
  link: string;
  at: number;
  age: string;
  imageUrl?: string;
  summary?: string;
};

export type BriefDoc = {
  id: string;
  title: string;
  issuer: string;
  kind: string;
  link: string;
  at: number;
  age: string;
  /** 발행일(YYYY-MM-DD) */
  date: string;
  /** 14일보다 오래된 과거 근거인가 */
  past: boolean;
  /** 오늘 이 전선 기사와 겹친 드문 지명 수 — 과거 문서를 고를 때 쓴 값(0이면 단서가 없다) */
  tie?: number;
  /** 원문성 요약(관보 SUMMARY 등). 메일에서 링크를 누르기 전에 한두 문장으로 맥락을 준다 */
  summaryExcerpt?: string;
  /** 우리가 찍어 둔 원문 첫 화면(웹페이지로 된 문서, 보여 줘도 되는 발행처) */
  photoUrl?: string;
  /** 우리가 보관한 원본 파일 */
  fileUrl?: string;
};

export type Implication = {
  id: string;
  title: string;
  facts: FactSentence[];
  gain: JudgmentSentence;
  risk: JudgmentSentence;
  /** 관측할 수 있는 신호와 확인처 */
  watch: string;
};

export type BriefSection = {
  id: BriefSectionId;
  title: string;
  subtitle: string;
  news: BriefNews[];
  docs: BriefDoc[];
  /** 최근 72시간 뉴스나 문서가 있는가(과거 근거 문서만 있어도 시사점의 근거로 보인다) */
  active: boolean;
  /** 새 소식이 있을 때만 */
  implication: Implication | null;
  evidence: CardEvidence | null;
};

export type KoreaBrief = {
  generatedAt: number;
  sections: BriefSection[];
  diplomacy: { docs: BriefDoc[]; implication: Implication | null; evidence: CardEvidence | null };
  cross: { implication: Implication; evidence: CardEvidence } | null;
  /** 보여 주는 것 중 가장 새로운 시각(없으면 null) */
  newestAt: number | null;
  /** 오래돼서 뺀 기사·문서 수 */
  droppedStale: number;
};

/** 몇 분·시간·일 전인지 */
export function ageLabel(at: number, now: number): string {
  const ms = Math.max(0, now - at);
  const min = Math.floor(ms / 60_000);
  if (min < 2) return "방금";
  if (min < 60) return `${min}분 전`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h}시간 전`;
  const d = Math.floor(h / 24);
  if (d < 60) return `${d}일 전`;
  if (d < 730) return `${Math.floor(d / 30)}개월 전`;
  return `${Math.floor(d / 365)}년 전`;
}

function httpUrl(u: unknown): u is string {
  return typeof u === "string" && /^https?:\/\//i.test(u);
}

function normTitle(t: string): string {
  return t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "").slice(0, 40);
}

/** 오늘 이 전선 기사와 겹치는 드문 지명(호르무즈·가자 등) 수 — 과거 문서를 고를 때 쓴다 */
export function placeTie(text: string, newsText: string): number {
  if (!newsText) return 0;
  const mine = rareTagsOf(text);
  if (mine.length === 0) return 0;
  const theirs = new Set(rareTagsOf(newsText));
  return mine.filter((tag) => theirs.has(tag)).length;
}

export const IMPLICATIONS: Record<BriefSectionId | "diplomacy" | "cross", Implication> = {
  ukraine: {
    id: "ukraine",
    title: "유럽의 재무장과 한국 방산",
    facts: [
      {
        tag: "사실",
        text: "한국은 SIPRI 집계(2020~24년)로 세계 10위 무기 수출국(세계 점유율 2.2%)이고, 같은 기간 수출의 46%가 폴란드로 갔다.",
        refs: ["industry.defense.sipri.rank", "industry.defense.buyers.poland"],
      },
      {
        tag: "사실",
        text: "한국은 2021~25년 유럽 NATO 회원국 무기 수입의 8.6%를 공급해, 미국(58%)에 이어 2위다.",
        refs: ["industry.defense.sipri.europe_nato"],
      },
      {
        tag: "사실",
        text: "대러시아 수출은 2025년 1월 1일~12월 25일 $3.99B로 전체 수출의 0.6%였고, 전년보다 10.4% 줄었다(발표 기준).",
        refs: ["trade.export.russia.2025ytd"],
      },
    ],
    gain: {
      tag: "판단",
      text: "전선이 이어지는 동안 유럽 NATO의 재무장 수요가 유지되면, 한국 방산 수주에도 유리한 편이다.",
      refs: ["industry.defense.sipri.europe_nato", "industry.defense.buyers.poland"],
      confidence: "중간",
    },
    risk: {
      tag: "판단",
      text: "휴전·종전 협상이 진전되면 그 수요가 둔화될 수 있고, 수출의 46%를 한 나라(폴란드)가 차지하는 구조라 그 나라의 정책 변화에 한꺼번에 흔들린다.",
      refs: ["industry.defense.buyers.poland"],
      confidence: "중간",
    },
    watch: "휴전·종전 협상 보도, 폴란드의 추가 계약·인도 일정 변화(국방부·방위사업청 발표)",
  },
  "middle-east": {
    id: "middle-east",
    title: "호르무즈와 한국의 에너지",
    facts: [
      {
        tag: "사실",
        text: "한국이 들여오는 원유 중 중동산 비중은 2025년 69%(물량 기준 69.1%)이고, 2026년 1~8월 누적은 61.8%다.",
        refs: ["energy.crude.me_share.annual", "energy.crude.me_share.2025_volume", "energy.crude.me_share.2026_ytd"],
      },
      {
        tag: "사실",
        text: "국방부는 한국 원유의 70% 넘게가 호르무즈를 지난다고 밝혔다고 보도됐다(통계가 아닌 발언).",
        refs: ["energy.crude.hormuz_share"],
      },
      {
        tag: "사실",
        text: "2026년 3월 2일 기준 호르무즈 통항량이 평소보다 80% 줄었고, 선박 전쟁위험 보험료는 200~1000% 올랐다는 보도가 있었다.",
        refs: ["energy.hormuz.traffic_drop.2026-03", "energy.insurance.war_risk_premium.2026"],
      },
    ],
    gain: {
      tag: "판단",
      text: "미국산 원유 비중이 2026년 1~8월 20.12%까지 올라, 중동 의존을 일부 덜어 주고 있다.",
      refs: ["energy.crude.by_origin.2026_ytd"],
      confidence: "중간",
    },
    risk: {
      tag: "판단",
      text: "호르무즈가 막히면 원유 수급과 해상 보험료가 동시에 흔들린다. 중동 비중이 2026년 1~8월에도 61.8%라, 대체선이 충분히 자리 잡았다고 보기 어렵다.",
      refs: ["energy.crude.me_share.2026_ytd", "energy.insurance.war_risk_premium.2026"],
      confidence: "중간",
    },
    watch: "호르무즈 통항량, 전쟁위험 보험료 보도, 해양수산부 운항 권고·청해부대 작전구역 확대 여부",
  },
  "china-taiwan": {
    id: "china-taiwan",
    title: "대만해협과 한국의 반도체·수출",
    facts: [
      {
        tag: "사실",
        text: "중국은 한국 수출의 18.4%($130.81B, 2025년)를 차지하는 최대 수출 시장이다.",
        refs: ["trade.export.china.2025"],
      },
      {
        tag: "사실",
        text: "반도체 수출만 보면 2025년 1월 1일~12월 25일 중국 향이 $46.57B로, 표에 오른 지역 가운데 가장 컸다(대만·홍콩은 그 표에 없다).",
        refs: ["trade.semi.export.destinations.2025ytd"],
      },
      {
        tag: "사실",
        text: "순수 파운드리(위탁생산) 시장 점유율은 2026년 3분기 기준 TSMC 75%, 삼성 6%, SMIC 5%다(민간 조사기관 집계).",
        refs: ["industry.semi.foundry.share"],
      },
    ],
    gain: {
      tag: "판단",
      text: "대만해협이 불안해질수록 첨단 파운드리가 TSMC 한 곳(75%)에 쏠린 위험이 부각돼, 삼성(6%)에 분산 수요가 생길 여지가 있다.",
      refs: ["industry.semi.foundry.share"],
      confidence: "낮음",
    },
    risk: {
      tag: "판단",
      text: "해협 봉쇄나 제재가 현실이 되면, 최대 수출 시장인 중국(18.4%)과 반도체 대중 수출($46.57B)이 한꺼번에 흔들린다.",
      refs: ["trade.export.china.2025", "trade.semi.export.destinations.2025ytd"],
      confidence: "중간",
    },
    watch: "중국의 군사 훈련·해협 통항 제한 공고, 미국의 대중 수출통제 개정, 반도체 대중국 수출의 월별 변화(산업통상부 보도자료)",
  },
  "korea-japan": {
    id: "korea-japan",
    title: "북러 밀착과 한국의 안보 비용",
    facts: [
      {
        tag: "사실",
        text: "보도 집계로 북한 탄도미사일 발사는 2025년 6건, 2026년 10월 12일까지 16건이다(발사 건수 기준, 합참 확인 아님).",
        refs: ["security.nk.missiles.events"],
      },
      {
        tag: "사실",
        text: "북한군은 러시아 쿠르스크 전투에 약 10,000명(공병 1,000명 별도)이 투입된 것으로 한국 정보당국 인용 보도에서 전해진다.",
        refs: ["security.nkru.troops"],
      },
      {
        tag: "사실",
        text: "2027년 국방예산은 72.6조 원(전년 대비 7.3% 증가)으로 국회를 통과한 것으로 보도됐다.",
        refs: ["security.kr.defense.budget.2027"],
      },
      {
        tag: "사실",
        text: "전시작전통제권 전환은 최종 결정 없이 58차 한미안보협의회(SCM)가 2027년 초로 미뤄졌고, 주한미군 감축은 공식 발표가 없다.",
        refs: ["security.opcon.status", "security.usfk.changes"],
      },
    ],
    gain: {
      tag: "판단",
      text: "북러 밀착으로 위협이 커진 만큼 국방비 증액(7.3%)과 방산 협력 논의가 힘을 얻어, 한국이 자체 억지 능력을 키울 명분이 된다.",
      refs: ["security.kr.defense.budget.2027", "security.nkru.troops"],
      confidence: "낮음",
    },
    risk: {
      tag: "판단",
      text: "미국이 동맹 '현대화'를 내세워 주한미군·전작권 문제를 협상 카드로 삼을 가능성이 남아 있고, 이것이 한미 투자·관세 협상과 엮일 수 있다.",
      refs: ["security.usfk.changes", "security.opcon.status"],
      confidence: "낮음",
    },
    watch: "북한의 발사·핵 관련 동향(합참 발표), 12월 한미 국방장관 회담 결과, 2027년 초 한미안보협의회",
  },
  diplomacy: {
    id: "diplomacy",
    title: "여러 축 외교와 한국의 선택지",
    facts: [
      {
        tag: "사실",
        text: "한국은 한일(2026년 11월 17일 마닐라)·한중(2026년 11월 18일 선전) 정상회담과 한미일 외교장관회의(2026년 10월 30일 애틀랜타)를 잇따라 열었다.",
        refs: ["diplomacy.jp.latest_summit", "diplomacy.cn.latest_summit", "diplomacy.tri.kus_japan_fm"],
      },
      {
        tag: "사실",
        text: "한일은 공급망·에너지 안보 협력에 뜻을 모았고 다음 셔틀 회담은 2027년 1월 일본에서 열린다. 한중은 서비스·투자 FTA 협상 타결을 근거로 언급했지만, 한류 제한이 공식으로 풀린 것은 아니다.",
        refs: ["diplomacy.jp.latest_summit", "diplomacy.cn.latest_summit", "diplomacy.cn.hallyu_ban_status"],
      },
    ],
    gain: {
      tag: "판단",
      text: "미중 사이에서 한미일·한중·한일 대화 창구를 동시에 열어 둔 것은 한국의 선택지를 넓히는 방향이다.",
      refs: ["diplomacy.jp.latest_summit", "diplomacy.cn.latest_summit", "diplomacy.tri.kus_japan_fm"],
      confidence: "중간",
    },
    risk: {
      tag: "판단",
      text: "한 축의 진전이 다른 축의 반발을 부를 수 있고, 한류 제한처럼 공식 문서가 없는 조치는 풀렸는지 확인하기도 어렵다.",
      refs: ["diplomacy.cn.hallyu_ban_status"],
      confidence: "낮음",
    },
    watch: "정상회담·외교장관회의 공동문서 유무, 한중 FTA 후속 발표, 2027년 1월 한일 셔틀 회담",
  },
  cross: {
    id: "cross",
    title: "중동과 대만해협이 동시에 흔들릴 때",
    facts: [
      {
        tag: "사실",
        text: "정부 비축유는 120일분(민간 포함 206일분)이다(2026년 2월 말 기준).",
        refs: ["energy.spr.days_cover"],
      },
    ],
    gain: {
      tag: "판단",
      text: "정부 비축유가 120일분이라, 단기 충격은 버틸 여유가 있다.",
      refs: ["energy.spr.days_cover"],
      confidence: "중간",
    },
    risk: {
      tag: "판단",
      text: "두 곳이 동시에 불안하면 에너지(중동산 원유 61.8%, 2026년 1~8월)와 반도체 수출(대중 $46.57B)이라는 두 약점이 같이 드러난다.",
      refs: ["energy.crude.me_share.2026_ytd", "trade.semi.export.destinations.2025ytd"],
      confidence: "중간",
    },
    watch: "중동·대만해협 두 곳의 긴장 보도가 같은 주에 겹치는지, 유가·운임·반도체 수출 지표의 동시 변화",
  },
};

function implicationRefs(i: Implication): string[] {
  return [...i.facts.flatMap((f) => f.refs), ...i.gain.refs, ...i.risk.refs];
}

export function buildKoreaBrief(input: {
  news: readonly NewsStreamItem[];
  docs: readonly PolledDoc[];
  now: number;
  /**
   * 제목·요약을 어느 언어로 고를까. 기본 `ko`(화면·한국 판 메일).
   * `en`은 글로벌 영어 판 메일이 쓴다 — 원문 제목(`title`)과 영문 번역(`titleEn`·`summaryEn`)을 먼저 쓴다.
   * 분야 이름·시사점 같은 우리 문장은 번역하지 않는다(글로벌 판은 영어 라벨을 따로 갖는다).
   */
  lang?: "ko" | "en";
}): KoreaBrief {
  const { now } = input;
  const en = input.lang === "en";
  let dropped = 0;

  const freshNews = (n: NewsStreamItem): BriefNews | null => {
    if (!n.title?.trim() || !httpUrl(n.link)) return null;
    const at = Date.parse(n.pubDate);
    if (!Number.isFinite(at)) return null;
    if (now - at > FRESH_NEWS_MS) {
      dropped += 1;
      return null;
    }
    if (at - now > 3_600_000) return null;
    // 전선 안에서 잡다한 기사(관광·소비재·지방 정치·다른 나라 국내 사정)는 이 브리핑의 재료가 아니다
    if (!keepsInBrief({ title: n.title, titleKo: n.titleKo, summary: n.summary, bodyKo: n.bodyKo, source: n.publisher || n.source }, n.theater)) return null;
    const title = en
      ? n.title.trim() || n.titleKo?.trim() || ""
      : fixKoreanTranslation(n.title, n.titleKo?.trim() || n.title.trim());
    const summaryRaw = en ? n.summary?.trim() || n.bodyKo?.trim() : n.bodyKo?.trim() || n.summary?.trim();
    const summary = summaryRaw && !en ? fixKoreanTranslation(n.summary ?? n.title, summaryRaw) : summaryRaw;
    return {
      id: n.id,
      title,
      source: outletName(n.publisher || n.source, en ? "en" : "ko"),
      link: n.link,
      at,
      age: ageLabel(at, now),
      imageUrl: httpUrl(n.imageUrl) ? n.imageUrl : undefined,
      summary: summary || undefined,
    };
  };

  const freshDoc = (d: PolledDoc): (BriefDoc & { haystack: string }) | null => {
    if (!httpUrl(d.url) || !(d.titleKo || d.titleEn || d.title)?.trim() || !d.publishedAt) return null;
    // 스포츠·문화·관광 단신은 성명·보도자료 형식으로 올라와도 싣지 않는다(이란 국영통신 역도 단신 등)
    if (!isBriefWorthyDoc(d)) return null;
    const at = Date.parse(d.publishedAt);
    if (!Number.isFinite(at)) return null;
    if (at - now > 86_400_000) return null;
    const title = en ? d.titleEn?.trim() || d.title.trim() : fixKoreanTranslation(d.title, d.titleKo?.trim() || d.title.trim());
    const excerptRaw = en ? d.summaryEn?.trim() || d.summary?.trim() : d.summary?.trim();
    const excerpt = excerptRaw && !en ? fixKoreanTranslation(d.summary, excerptRaw) : excerptRaw;
    return {
      id: d.id,
      title,
      issuer: docIssuerName(d, en ? "en" : "ko"),
      kind: d.kind,
      link: d.url,
      at,
      age: ageLabel(at, now),
      date: new Date(at).toISOString().slice(0, 10),
      past: now - at > RECENT_DOC_MS,
      summaryExcerpt: excerpt ? excerpt.slice(0, 400) : undefined,
      photoUrl: d.fileAvailable && d.fileRendered ? `/api/official-docs/image/${d.id}` : undefined,
      fileUrl: d.fileAvailable ? `/api/official-docs/file/${d.id}` : undefined,
      haystack: `${d.title} ${d.titleEn ?? ""} ${d.summary} ${d.tags ?? ""}`,
    };
  };

  const allNews = input.news.map(freshNews).filter((n): n is BriefNews => n !== null);
  const newsById = new Map(allNews.map((n) => [n.id, n]));
  // 같은 문서가 http·https 두 주소로 두 번 들어오는 경우가 있다 — 화면에 두 줄로 보이지 않게 한 번만 남긴다
  const seenDocUrls = new Set<string>();
  const allDocs = input.docs
    .map(freshDoc)
    .filter((d): d is BriefDoc & { haystack: string } => d !== null)
    .filter((d) => {
      const key = d.link.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
      if (seenDocUrls.has(key)) return false;
      seenDocUrls.add(key);
      return true;
    });
  const usedDocs = new Set<string>();

  /**
   * 한 전선의 공식 문서 고르기 — 최근 것 먼저, 그 뒤에 오늘 이 전선 기사와 드문 지명이 겹치는 과거 문서.
   * 최근 문서가 많은 날 몇 해 전 조약이 영이 밀려나지 않도록 과거 자리를 따로 띄어 둔다.
   */
  const pickDocs = (
    candidates: Array<BriefDoc & { haystack: string }>,
    newsText: string,
  ): Array<BriefDoc & { haystack: string }> => {
    const tied = candidates.map((d) => ({ ...d, tie: placeTie(d.haystack, newsText) }));
    const past = tied
      .filter((d) => d.past)
      .sort((a, b) => b.tie - a.tie || b.at - a.at)
      .slice(0, PAST_DOC_SLOTS);
    const recent = tied
      .filter((d) => !d.past)
      .sort((a, b) => b.at - a.at)
      .slice(0, Math.max(0, DOCS_PER_SECTION - past.length));
    return [...recent, ...past].sort((a, b) => b.at - a.at);
  };

  const sections: BriefSection[] = BRIEF_SECTIONS.map((def) => {
    const seen = new Set<string>();
    const news: BriefNews[] = [];
    for (const raw of input.news
      .filter((n) => def.theaters.includes(n.theater))
      .sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate))) {
      const n = newsById.get(raw.id);
      if (!n) continue;
      const key = normTitle(n.title);
      if (seen.has(key) || seen.has(n.link)) continue;
      seen.add(key);
      seen.add(n.link);
      news.push(n);
      if (news.length >= NEWS_PER_SECTION) break;
    }
    const newsText = news.map((n) => `${n.title} ${n.summary ?? ""}`).join(" ");
    const docs = pickDocs(
      allDocs.filter((d) => !usedDocs.has(d.id) && def.docTopic.test(d.haystack)),
      newsText,
    );
    for (const d of docs) usedDocs.add(d.id);
    const active = news.length > 0 || docs.length > 0;
    const implication = active ? IMPLICATIONS[def.id] : null;
    return {
      id: def.id,
      title: def.title,
      subtitle: def.subtitle,
      news,
      docs: docs.map(stripHaystack),
      active,
      implication,
      evidence: implication ? evidenceForRefs(implicationRefs(implication), now) : null,
    };
  });

  // 외교·공식 문서 칸은 최근 문서를 전부 모아 보인다(전선 칸에 이미 올라간 문서도 여기서 다시 찾을 수 있게)
  const diplomacyDocs = allDocs
    .sort((a, b) => b.at - a.at)
    .slice(0, DIPLOMACY_DOCS)
    .map(stripHaystack);
  const dipImpl = diplomacyDocs.length > 0 ? IMPLICATIONS.diplomacy : null;

  const activeIds = new Set(sections.filter((s) => s.active).map((s) => s.id));
  const crossOn = activeIds.has("middle-east") && activeIds.has("china-taiwan");

  const times = [
    ...sections.flatMap((s) => [...s.news.map((n) => n.at), ...s.docs.map((d) => d.at)]),
    ...diplomacyDocs.map((d) => d.at),
  ];

  return {
    generatedAt: now,
    sections,
    diplomacy: {
      docs: diplomacyDocs,
      implication: dipImpl,
      evidence: dipImpl ? evidenceForRefs(implicationRefs(dipImpl), now) : null,
    },
    cross: crossOn
      ? { implication: IMPLICATIONS.cross, evidence: evidenceForRefs(implicationRefs(IMPLICATIONS.cross), now) }
      : null,
    newestAt: times.length ? Math.max(...times) : null,
    droppedStale: dropped,
  };
}

export { implicationRefs };
