import type { NewsTheater } from "@/lib/news/types";

/**
 * 「내 나라에 닿는 것」 — 지구본 위에서 나라 하나를 고르면, 지금 들어온 속보와 공식 문서 중
 * 그 나라에 실제로 닿는 것만 골라 보여 주는 칸.
 *
 * 지키는 규칙
 * - 나라는 아홉 개 모두 같은 자리에 둔다. 한국(KR)도 그중 하나다. 어느 나라도 다른 나라의 기준이 되지 않는다.
 *   각 나라는 `CountryBriefProfile` 하나로 정의하고, 고르는 낱말·전선·문서 발행처도 그 나라 실황에서 나온다.
 * - 사람이 쓴 판단 문장은 나라마다 미리 적어 둔다. 지금 들어온 소식으로 새로 지어내지 않는다.
 * - 없는 문서는 지어내지 않는다. 자국 발표가 없으면 없다고 적는다.
 */

/** 지원하는 나라 — 국제 표기 두 글자 */
export const COUNTRY_CODES = ["KR", "US", "JP", "CN", "RU", "DE", "GB", "TW", "IN"] as const;

export type CountryCode = (typeof COUNTRY_CODES)[number];

export type CountryBriefLang = "ko" | "en";

/** 글 한 쌍 — 화면 언어에 따라 고른다 */
export type Bilingual = { ko: string; en: string };

/** 한 나라에서 따로 봐야 하는 갈래 하나 */
export type CountryAxisDef = {
  id: string;
  title: Bilingual;
  /** 왜 이 나라에 이 갈래가 중요한가 — 한 줄 */
  why: Bilingual;
  /** 이 갈래로 끌어올 속보의 전선 */
  theaters: readonly NewsTheater[];
  /** 제목·요약에서 찾을 낱말. 하나도 안 걸리면 이 갈래로 오지 않는다 */
  words: readonly string[];
  /** 이 갈래에 붙일 공식 문서를 고르는 규칙 */
  doc: { issuers: readonly string[]; words: readonly string[] };
  /** 이 갈래에서 볼 신호 */
  watch: Bilingual;
  /** 이 갈래가 흔들릴 때 이 나라가 먼저 잃는 것 — 한 줄 */
  risk: Bilingual;
};

/** 나라 하나의 실황 프로파일 */
export type CountryBriefProfile = {
  code: CountryCode;
  name: Bilingual;
  /** 이 나라 정부 문서의 발행처 코드(문서를 내지 않는 나라는 null) */
  ownIssuer: string | null;
  /** 이 나라 얘기인지 가늠할 때 쓰는 대표 낱말 */
  selfWords: readonly string[];
  axes: readonly CountryAxisDef[];
  /** 나라를 고를 때 지구본을 옮길 자리 — altitude는 지구 반지름 배수(작을수록 가깝다) */
  focus: { lat: number; lng: number; altitude: number };
  /**
   * `korea-brief`: 이 나라 몫의 엔진이 이미 따로 있다(한국). 같은 재료를 두 번 만들지 않으려고 그 엔진을 부른다.
   * `profile`: 위의 갈래·낱말 규칙으로 고른다.
   */
  engine: "korea-brief" | "profile";
  /** 같은 재료를 더 깊게 보는 화면이 있으면 그 주소 */
  fullPage?: string;
};

export type CountryBriefNews = {
  id: string;
  title: string;
  source: string;
  link: string;
  at: number;
  age: string;
  /** 이 소식이 왜 이 나라 갈래에 걸렸는지 — 화면에 그대로 적는다 */
  why: string;
};

export type CountryBriefDoc = {
  id: string;
  title: string;
  issuer: string;
  issuerId: string;
  kind: string;
  link: string;
  at: number;
  age: string;
  /** 발행일(YYYY-MM-DD) */
  date: string;
  /** 14일보다 오래된 과거 근거인가 */
  past: boolean;
  /** 이 나라 정부가 낸 문서인가 */
  own: boolean;
};

/** 한국 엔진이 이미 갖고 있는 깊은 판단 — 그 나라 화면에서만 채워진다 */
export type CountryAxisDeep = {
  facts: { tag: string; text: string }[];
  gain: string;
  risk: string;
};

export type CountryAxisResult = {
  id: string;
  title: string;
  why: string;
  watch: string;
  risk: string;
  news: CountryBriefNews[];
  docs: CountryBriefDoc[];
  /** 이 갈래에 걸린 전체 소식 수(화면에 싣는 수보다 많을 수 있다) */
  newsCount: number;
  docCount: number;
  active: boolean;
  deep?: CountryAxisDeep;
};

export type CountryBrief = {
  country: CountryCode;
  countryName: string;
  lang: CountryBriefLang;
  generatedAt: number;
  /** 화면에 싣는 것 중 가장 새 시각 */
  newestAt: number | null;
  axes: CountryAxisResult[];
  /** 자국 정부 발표가 이번 칸에 몇 건 실렸나 */
  ownDocs: { shown: number; available: number; note: string | null };
  /** 한 줄 요약 */
  headline: string;
  focus: { lat: number; lng: number; altitude: number };
  fullPage?: string;
  /** 오래돼서 뺀 소식·문서 수 */
  droppedStale: number;
  engine: "korea-brief" | "profile";
};

export type CountryBriefInput = {
  news: readonly import("@/lib/news/types").NewsStreamItem[];
  docs: readonly import("@/lib/officialDocs/matchPolled").PolledDoc[];
  now: number;
  lang?: CountryBriefLang;
};
