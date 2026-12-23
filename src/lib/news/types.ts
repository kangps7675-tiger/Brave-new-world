import type { EconomyNewsGenre } from "@/lib/news/economyGenres";
import type { FlashVerdictInfo } from "@/lib/news/flashVerdict";

export type NewsTheater =
  | "middle-east"
  | "russia-ukraine"
  | "china-taiwan"
  | "korea"
  | "japan"
  | "south-asia"
  | "southeast-asia"
  | "south-america"
  | "africa"
  | "arctic"
  | "atlantic"
  | "global";

export type MediaTrustTier = 1 | 2 | 3;

export type HeroStatus = "confirmed" | "breaking" | "unverified";

/** 내부 1~10 눈금 → 유저 S/A/B */
export type BreakingUiRank = "S" | "A" | "B";

export type NewsFeedTopic = "defense" | "economy";

export type { EconomyNewsGenre, EconomyGenreFilter } from "@/lib/news/economyGenres";

export type NewsStreamItem = {
  id: string;
  /** 국내 접속 차단 북한 매체 글 — 본문·사진 없이 제목·원문 링크만 싣는다(`dprkMedia.ts`) */
  krBlocked?: boolean;
  /** 원문 제목 (EN 또는 소스 언어) */
  title: string;
  /** 한국어 번역 제목 — KO UI에서 우선 */
  titleKo?: string;
  /** 무료 번역이 뜻을 뒤집어 버린 글 — 한국어 판은 원문 제목 옆에 「번역 보류」를 달고 다시 번역하지 않는다(`newsDesk.ts`) */
  translationHeld?: boolean;
  /** 편집 데스크가 같은 사건으로 접은 다른 매체 이름(`newsDesk.ts`의 `foldSameEvent`) */
  alsoBy?: string[];
  link: string;
  source: string;
  publisher?: string;
  pubDate: string;
  theater: NewsTheater;
  trustTier: MediaTrustTier;
  /**
   * 편집 데스크가 확인된 매체인가 — 판정이 독립 보도로 셀지 정한다(`isVettedOutlet`).
   * 정해 둔 피드(발행처 자기 도메인)에서 받은 글도 true다. 옛 스냅샷엔 없을 수 있고, 그러면 판정이 이름·주소로 다시 가린다.
   */
  outletVetted?: boolean;
  /** RSS 카테고리 */
  category?: string;
  /** feedCatalog defense | economy */
  feedTopic?: NewsFeedTopic;
  /** 경제 뉴스 장르 (geo-trader) */
  econGenre?: EconomyNewsGenre;
  imageUrl?: string;
  /** 사진이 여러 장인 속보(Liveuamap 인용 게시물)의 전체 사진 — 첫 장이 imageUrl */
  imageUrls?: string[];
  /** 사진 설명 — 「위치로 가기」 지명 추출 전용 (화면에 싣지 않음) */
  imageCaption?: string;
  /** 원문 요약 */
  summary?: string;
  /** 한국어 요약 — KO UI에서 우선 */
  bodyKo?: string;
};

export type HeroBreakingItem = NewsStreamItem & {
  heroStatus: HeroStatus;
  /** grade × 10 — 정렬·하위 호환 */
  urgencyScore: number;
  /** 내부 1~10 */
  breakingGrade: number;
  /** S=SOS · A=배너 · B=시트만 */
  breakingRank: BreakingUiRank;
  ageMinutes: number;
  clusterId?: string;
  /** 확인·유력·자료 없음 — 같은 사건을 보도한 독립 매체 수로 센다 (옛 스냅샷엔 없을 수 있다) */
  verdict?: FlashVerdictInfo;
  /** LIVEUAMAP 등 원문 타전 소스 */
  flashSource?: "rss" | "liveuamap";
  /** LIVEUAMAP 핀이 인용한 원래 출처명 (Reuters, 텔레그램 채널 등) */
  viaSource?: string;
  /** 원문 그대로 양피지 (재작성 금지) */
  verbatim?: boolean;
  videoUrl?: string;
  lat?: number;
  lng?: number;
};

export type NewsStreamPayload = {
  fetchedAt: string;
  hero: HeroBreakingItem | null;
  /**
   * 양피지 타전 보조 후보 — 전역 hero가 한 전장에 잡혀도
   * 다른 전선(중동·대만·한반도 등) 급보를 따로 올릴 수 있게 함.
   */
  flashHeroes?: HeroBreakingItem[];
  verified: NewsStreamItem[];
  stateMedia: NewsStreamItem[];
  stats: {
    total: number;
    tier1: number;
    tier2: number;
    tier3: number;
    economy?: number;
    theaters: Record<NewsTheater, number>;
    genres?: Partial<Record<EconomyNewsGenre, number>>;
  };
  error?: string;
  /**
   * 아직 모으는 중 — 캐시가 비었고 새 RSS를 긁는 데 응답 시간을 다 쓰지 않았을 때.
   * 화면은 빈 목록이 아니라 뼈대(스켈레톤)를 세우고 곧 다시 묻는다.
   */
  pending?: boolean;
  /** 편집 데스크가 같은 사건으로 접어 목록에서 뺀 기사 — 속보 판정의 교차확인 풀에만 쓴다 */
  folded?: NewsStreamItem[];
  /**
   * 다른 판으로 넘길 기사 — 안보 판에서 경제 갈래로 빠졌지만 트레이더 판 섹터에 맞는 글(`boardHandoff.ts`).
   * 사본에만 싣고 응답에서는 뺀다.
   */
  handoff?: { economy?: NewsStreamItem[]; defense?: NewsStreamItem[] };
  /** 편집 데스크(`newsDesk.ts`)가 나가기 직전에 뺀·고친 수, 이유별 */
  /** 번역 결과 집계 — 이 인스턴스가 뜬 뒤 캐시·번역·하루 상한·공급자 실패 수와 오늘 쓴 글자 수(`translateGuardStats`) */
  translation?: {
    cache: number;
    translated: number;
    budgetDenied: number;
    providerFailed: number;
    since: string;
    day: string;
    usedChars: number;
    cap: number;
    paid: boolean;
  };
  desk?: Partial<Record<"off-topic" | "duplicate" | "same-event" | "bad-source" | "translation-fixed" | "not-breaking" | "bad-pin", number>>;
};
