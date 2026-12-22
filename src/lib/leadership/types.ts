/**
 * 주요국 안보·외교 조직도 자료 구조.
 *
 * 인물 한 명이 카드 한 장이다. `tier`는 조직도에서 놓이는 줄이고,
 * `reportsTo`는 위에 있는 사람이다. 화면은 이 두 값만 보고 나무를 그린다.
 *
 * 날짜는 모두 `YYYY-MM-DD`다. 취임일(`since`)과 전임자가 물러난 날(`predecessor.endedAt`)을
 * 같이 두어야 "언제 누구에서 누구로 바뀌었는지"를 화면이 그대로 쓸 수 있다.
 */

export type CountryId =
  | "us"
  | "kr"
  | "kp"
  | "jp"
  | "cn"
  | "ru"
  | "ir"
  | "il"
  | "sa"
  | "ae"
  | "tr"
  | "in"
  | "uk"
  | "fr"
  | "de"
  | "nato"
  | "tw"
  | "br"
  | "ar"
  | "ve"
  | "co"
  | "pk"
  | "bd"
  | "lk"
  | "id"
  | "vn"
  | "ph"
  | "th"
  | "by"
  | "kz"
  | "uz"
  | "az"
  | "am"
  | "ua"
  | "pl"
  | "ro"
  | "cz"
  | "hu"
  | "sk"
  | "bg"
  | "ee"
  | "lv"
  | "lt"
  | "rs"
  | "it"
  | "es"
  | "pt"
  | "gr"
  | "fi"
  | "se"
  | "no"
  | "dk"
  | "is"
  | "nl"
  | "be"
  | "ch"
  | "at"
  | "ie"
  | "lu"
  | "hr"
  | "si"
  | "md"
  | "al"
  | "ba"
  | "mk"
  | "me"
  /** 국제기구: 유엔·IAEA·EU·OPEC·IMF·IMO */
  | "un"
  | "iaea"
  | "eu"
  | "opec"
  | "imf"
  | "imo";

/** 지도 탭에서 나라를 묶는 단위. 국제기구는 `intl`로 따로 묶는다 */
export type RegionId = "americas" | "east-asia" | "eurasia" | "europe" | "middle-east" | "south-asia" | "southeast-asia" | "intl";

export type RegionProfile = {
  id: RegionId;
  nameKo: string;
  nameEn: string;
};

/** 0 국가원수 · 1 직속 지도부 · 2 부처·기관장 */
export type LeaderTier = 0 | 1 | 2;

export type LeaderRole =
  | "state"
  | "deputy"
  | "foreign"
  | "defense"
  | "intel"
  | "security"
  | "economy";

export type Predecessor = {
  nameKo: string;
  nameEn: string;
  endedAt: string;
  /** 전임자가 자리를 떠난 이유. 확인된 것만 적는다 */
  reasonKo?: string;
  reasonEn?: string;
};

/** 인사청문회를 기다리는 후임자. 아직 취임하지 않았으므로 카드에는 현재 인물만 올린다 */
export type PendingNominee = {
  nameKo: string;
  nameEn: string;
  noteKo: string;
  noteEn: string;
  /** 청문회·표결 예정일 — 아직 오지 않은 날짜일 수 있다 */
  hearingAt?: string;
  /**
   * 지명·내정일. 「인물 교체 동향」의 날짜는 이 값을 쓴다 — hearingAt은 앞으로 올 날짜라
   * 그대로 적으면 오늘보다 미래 날짜가 목록 맨 위에 뜬다(2026-12-13 확인).
   * 지명일을 모르면 비우고, 목록은 청문회 날짜나 현직 취임일로 물러선다.
   */
  nominatedAt?: string;
};

/** 취임과 별개로 최근에 맡은 자리나 역할 변화 */
export type LeaderUpdate = {
  date: string;
  ko: string;
  en: string;
};

export type Leader = {
  id: string;
  country: CountryId;
  nameKo: string;
  nameEn: string;
  titleKo: string;
  titleEn: string;
  tier: LeaderTier;
  /** 위에 있는 사람의 id. 국가원수는 null */
  reportsTo: string | null;
  role: LeaderRole;
  /** 지금 자리에 오른 날 */
  since: string;
  /** 날짜를 하루까지 확인하지 못했을 때 화면에 적는 말. 없으면 `since`를 그대로 쓴다 */
  sinceDisplayKo?: string;
  sinceDisplayEn?: string;
  predecessor?: Predecessor;
  /** 한두 문장. 하는 일만 적고 평가는 붙이지 않는다 */
  summaryKo: string;
  summaryEn: string;
  /** 속보·공식문서에서 이 사람을 찾을 때 쓰는 이름. 한국어·영어·다른 표기를 모두 넣는다 */
  aliases: string[];
  /** 이름 없이 직책만 나온 기사를 이 사람 자리에 붙일 때 쓰는 말. 기관 이름처럼 좁은 것만 넣는다 */
  postKeywords?: string[];
  /** 위키미디어 공용 사진 주소. 없거나 깨지면 화면이 이니셜로 대신한다 */
  photo?: string;
  /** 후임자가 지명만 되고 아직 취임하지 않은 상태 */
  pending?: PendingNominee;
  /** 직무대행 */
  acting?: boolean;
  /** 사람이 없는 자리. 이름 대신 빈 카드로 그린다 */
  vacant?: boolean;
  update?: LeaderUpdate;
  /** 교체는 아니지만 지켜볼 움직임. 날짜를 반드시 붙인다 */
  watch?: LeaderUpdate;
  wikiUrl?: string;
};

export type CountryProfile = {
  id: CountryId;
  region: RegionId;
  nameKo: string;
  nameEn: string;
  /** 이 나라 조직도를 읽을 때 먼저 알아야 하는 한 줄 */
  lineKo: string;
  lineEn: string;
  /** 자료를 대조한 곳 */
  sources: { label: string; url: string }[];
};

/** 속보·공식문서 한 건 */
export type LeadershipFeedItem = {
  id: string;
  kind: "news" | "doc" | "report";
  title: string;
  /** 화면 언어로 옮기기 전 원문 제목. 비공식 특사 이름·별칭 매칭이 번역 제목 밖의 원문 이름도 보게 쓴다 */
  originalTitle?: string;
  url: string;
  source: string;
  /** ISO 시각. 날짜만 있으면 그날 0시로 둔다 */
  at: string;
  /** 이름·직책을 찾을 때만 쓰는 본문(요약·원제). 화면에는 싣지 않는다 */
  text?: string;
  /** 화면에 싣는 발췌. 출처가 준 요약만 넣고, 없으면 비운다 */
  summary?: string;
  /** 공식 문서일 때 발행처(나라·기구 id). 그 나라 인물의 문서인지 가리는 데 쓴다 */
  issuerId?: string;
  /** 공식 문서일 때 종류(성명·팩트시트·발언 기록 등) */
  docKind?: string;
  /** 연구기관 보고서일 때 그 기관 카드의 id */
  sourceId?: string;
  /** 연구기관(싱크탱크) 글이면 "think-tank". 분석·논평이 섞여 있어 공식 조사기관(CRS)과 구분해 표시한다 */
  origin?: "think-tank";
};

/** 이 사람을 왜 붙였는지. 이름으로 찾았으면 name, 직책으로 찾았으면 post */
export type MentionVia = "name" | "post";

export type LeaderMention = {
  item: LeadershipFeedItem;
  via: MentionVia;
};

export type LeaderMentions = {
  leaderId: string;
  mentions: LeaderMention[];
  newsCount: number;
  docCount: number;
  /** 연구기관 보고서 수. 기관 카드에서만 센다 */
  reportCount: number;
  /** 최근성 가중치 합. 순위를 매기는 데만 쓴다 */
  score: number;
  latestAt: string | null;
};

/**
 * 조직도 밖에서 말하는 사람들. 싱크탱크와 군사·안보 전문가를 따로 묶는다.
 * 이 사람들은 관직이 없으므로 카드에 '전문가'로 표시하고, 발언이 잡힌 기사·문서만 보여 준다.
 */
export type ExpertVoice = {
  id: string;
  nameKo: string;
  nameEn: string;
  orgKo: string;
  orgEn: string;
  /** 이 기관·사람을 찾는 말. 제목·요약·출처 어디에 나와도 잡는다 */
  keywords: string[];
  focusKo: string;
  focusEn: string;
};
