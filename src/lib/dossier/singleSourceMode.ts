/**
 * 단독 보도 1건짜리 속보를 슬림 「단신 뷰」로 축소할지 판정한다.
 *
 * 속보 카드 한 건에서 붙는 근거는 대개 그 기사 하나뿐이다. 그런데 카니우식 쟁점 표(01~06)와
 * 다음 확인 지점은 교차 보도·공식 문서가 있어야 채워진다. 근거가 한 건인데 그 틀을 그대로
 * 씌우면 02행·03행처럼 비어 있는 칸만 늘어나 초라해 보인다(2026-12-23 강필성 님 피드백).
 *
 * 그래서 실제로 붙은 교차 근거를 세어
 *  - 보도 매체: `verdict.articles`의 서로 다른 매체 + 이 사건 자체의 매체
 *  - 공식 원문: `verdict.docs` + `polledMatches` + 매칭된 공식 문서(주소 기준 중복 제거)
 * 합이 1건 이하이면 `isSingleSourceFlash = true` — 화면은 슬림 단신 뷰만 그린다.
 * 2건 이상(다른 매체 보도가 붙거나 공식 문서가 1건이라도 붙으면)이면 `false` —
 * 기존 풀 카니우 보고서를 그대로 연다. 후속 보도·공식 원문이 붙는 순간 자동으로 승격된다.
 *
 * 같은 매체가 두 번 보도해도 한 곳으로 센다 — 교차 확인은 매체 수로 한다.
 * 이 파일은 순수 함수만 둔다(React·네트워크 없음).
 */

export type SingleSourceArticle = {
  source?: string | null;
  url?: string | null;
};

export type SingleSourceOfficialDoc = {
  id?: string | null;
  sourceUrl?: string | null;
  url?: string | null;
};

export type SingleSourcePolledMatch = {
  doc?: {
    id?: string | null;
    url?: string | null;
  } | null;
};

export type SingleSourceModeArgs = {
  /** 이 사건 자체의 매체 이름 — `stackSourceName(item)` */
  ownOutlet?: string | null;
  /** 같은 사건을 다룬 기사 — `verdict.articles` */
  articles?: readonly SingleSourceArticle[] | null;
  /** 이 사건에 맞는 정부 1차 문서 — `verdict.docs` */
  officialDocs?: readonly SingleSourceOfficialDoc[] | null;
  /** 워커가 자동 수집해 붙인 공식 문서 — `polledMatches` */
  polledDocs?: readonly SingleSourcePolledMatch[] | null;
  /** 그 밖에 매칭된 공식 원문 주소(비좌표 1차 신호 등) */
  extraOfficialDocs?: readonly (string | null | undefined)[] | null;
};

export type SingleSourceMode = {
  /** true면 풀 카니우 보고서 대신 슬림 단신 뷰로 그린다 */
  isSingleSourceFlash: boolean;
  /** 서로 다른 매체 수 — 이 사건 자체 매체 포함 */
  pressCount: number;
  /** 서로 다른 공식 원문 수 */
  officialCount: number;
  /** pressCount + officialCount */
  totalCount: number;
  /** 한 줄 정직 배지 — 화면에 그대로 쓴다 */
  badge: { ko: string; en: string };
};

/** 슬림 단신 뷰의 정직 배지 — 화면과 테스트가 같은 문장을 쓴다 */
export const SINGLE_SOURCE_BADGE = {
  ko: "단독 보도(1건) — 추가 교차 근거·공식 발표 대기 중",
  en: "Single report (1) — awaiting corroboration or official notice",
} as const;

/** 매체 이름에서 흔한 관사·일반어를 걷어내 같은 매체를 한 키로 묶는다 */
const GENERIC_OUTLET_WORDS = /\b(news|the|world|international|online|co\.?|ltd\.?)\b/g;

/** 매체 이름 정규화 키 — 주소로 들어온 피드는 호스트만 남긴다 */
export function outletKey(name: string | null | undefined): string {
  const raw = (name ?? "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) {
    try {
      return new URL(raw).host.replace(/^www\./i, "").toLowerCase();
    } catch {
      return raw.toLowerCase();
    }
  }
  return raw
    .toLowerCase()
    .replace(GENERIC_OUTLET_WORDS, " ")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim();
}

/** 같은 문서를 두 번 세지 않기 위한 주소 키 — www·끝슬래시·대소문자 무시 */
function urlKey(href: string | null | undefined): string {
  const raw = (href ?? "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    const path = url.pathname.replace(/\/+$/, "");
    return `${url.host.replace(/^www\./i, "").toLowerCase()}${path}${url.search}`;
  } catch {
    return raw.replace(/\/+$/, "").toLowerCase();
  }
}

/** 이 사건의 실제 교차 근거 수를 세어 슬림 단신 뷰로 축소할지 정한다 */
export function assessSingleSourceMode(args: SingleSourceModeArgs): SingleSourceMode {
  const press = new Set<string>();
  const ownKey = outletKey(args.ownOutlet);
  if (ownKey) press.add(ownKey);

  const articles = args.articles ?? [];
  for (let i = 0; i < articles.length; i += 1) {
    const article = articles[i];
    if (!article) continue;
    const key = outletKey(article.source) || urlKey(article.url) || `article:${i}`;
    if (key) press.add(key);
  }

  const official = new Set<string>();
  const officialDocs = args.officialDocs ?? [];
  for (let i = 0; i < officialDocs.length; i += 1) {
    const doc = officialDocs[i];
    if (!doc) continue;
    const key = urlKey(doc.sourceUrl ?? doc.url) || (doc.id ? `doc:${doc.id}` : `official:${i}`);
    if (key) official.add(key);
  }
  const polled = args.polledDocs ?? [];
  for (let i = 0; i < polled.length; i += 1) {
    const match = polled[i];
    if (!match?.doc) continue;
    const key = urlKey(match.doc.url) || (match.doc.id ? `polled:${match.doc.id}` : `polled:${i}`);
    if (key) official.add(key);
  }
  for (const href of args.extraOfficialDocs ?? []) {
    const key = urlKey(href);
    if (key) official.add(key);
  }

  const pressCount = press.size;
  const officialCount = official.size;
  const totalCount = pressCount + officialCount;
  return {
    isSingleSourceFlash: totalCount <= 1,
    pressCount,
    officialCount,
    totalCount,
    badge: SINGLE_SOURCE_BADGE,
  };
}
