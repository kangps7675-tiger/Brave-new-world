/**
 * 교차근거 «출처별 뜯어보기» — 규칙만으로 만든다 (LLM·유료 호출 0건).
 *
 * 속보 판정(`flashVerdict.computeFlashVerdict`)이 붙은 확인 상태를, 독자가 2초 안에
 * «왜 그렇게 붙었나» 확인할 수 있게 출처 한 줄씩으로 풀어 놓는다.
 *
 *  - 각 출처: 매체 · 발행 시각 · 원문 제목(주장) · 상태 배지(일치 / 차이·충돌 / 미확인·단독) · 원문 링크
 *  - 독립 출처 수와 통신사 전재·중복 제목 수를 따로 센다
 *  - 숫자(사망·부상·발사 수 등)가 어긋나거나 한쪽에만 부인·반박 표현이 있을 때만 «차이·충돌»로 표시한다
 *  - 당사자·국영 매체, 편집 데스크 미확인 매체, 독립 1곳뿐인 단독 보도는 «미확인·단독»으로 남긴다
 *
 * 여기서 문장의 참·거짓을 판정하지 않는다. 적힌 그대로를 나란히 놓을 뿐이다.
 */

import type { RelatedArticle } from "@/lib/officialDocs/match";
import type { FlashVerdict, FlashVerdictInfo } from "@/lib/news/flashVerdict";
import { tokenizeNewsText } from "@/lib/relatedBreakingNews";

export type EvidenceStatus = "match" | "conflict" | "unconfirmed";

export const EVIDENCE_STATUS_LABEL: Record<EvidenceStatus, { ko: string; en: string }> = {
  match: { ko: "일치", en: "Matches" },
  conflict: { ko: "차이·충돌", en: "Differs" },
  unconfirmed: { ko: "미확인·단독", en: "Unconfirmed" },
};

export type EvidenceSourceKind = "wire" | "syndicated" | "duplicate" | "party" | "unvetted" | "independent";

export const EVIDENCE_KIND_LABEL: Record<EvidenceSourceKind, { ko: string; en: string }> = {
  wire: { ko: "통신사 원문", en: "Wire original" },
  syndicated: { ko: "통신사 전재", en: "Syndicated copy" },
  duplicate: { ko: "중복 제목", en: "Duplicate headline" },
  party: { ko: "당사자·국영", en: "Party / state media" },
  unvetted: { ko: "데스크 미확인", en: "Unvetted outlet" },
  independent: { ko: "독립 매체", en: "Independent outlet" },
};

export type EvidenceBreakdownRow = {
  id: string;
  publisher: string;
  url: string;
  at: number | null;
  /** 이 출처가 말한 제목(원문 그대로) */
  claim: string;
  tier: 1 | 2 | 3;
  tierLabel: string;
  kind: EvidenceSourceKind;
  kindLabel: string;
  status: EvidenceStatus;
  statusLabel: string;
  /** 왜 이 상태인지 한 줄 */
  note: string;
  /** 독립 출처 수에 세는가 */
  independent: boolean;
  /** 통신사 전재이거나 제목이 겹쳐 중복으로 센 출처인가 */
  syndicated: boolean;
};

export type EvidenceBreakdown = {
  rows: EvidenceBreakdownRow[];
  counts: {
    sources: number;
    independentOrigins: number;
    syndicatedCopies: number;
    duplicateTitles: number;
    unvetted: number;
    partyMedia: number;
    matches: number;
    conflicts: number;
    unconfirmed: number;
  };
  verdict: FlashVerdict;
  verdictLabel: string;
  verdictRule: string;
  verdictRuleHolds: boolean;
  footnote: string;
};

export type BuildEvidenceBreakdownArgs = {
  anchorTitle: string;
  anchorTitleKo?: string | null;
  anchorDetail?: string | null;
  info: Pick<FlashVerdictInfo, "verdict" | "independentCount" | "wireMerged" | "unvettedCount" | "partyOnly">;
  articles: readonly RelatedArticle[];
  en?: boolean;
};

const TIER_LABEL: Record<1 | 2 | 3, { ko: string; en: string }> = {
  1: { ko: "1등급 · 와이어·주요 언론", en: "Tier 1 · wire / major outlet" },
  2: { ko: "2등급 · 확인된 매체", en: "Tier 2 · vetted outlet" },
  3: { ko: "3등급 · 당사자·국영", en: "Tier 3 · party / state media" },
};

const VERDICT_LABEL: Record<FlashVerdict, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  likely: { ko: "유력", en: "Likely" },
  solo: { ko: "단독", en: "Solo" },
  nodata: { ko: "자료 없음", en: "No data" },
};

const VERDICT_RULE: Record<FlashVerdict, { ko: string; en: string }> = {
  confirmed: {
    ko: "독립 매체 2곳 이상 + 그중 1등급 매체 1곳 이상",
    en: "2+ independent outlets, including at least one tier-1 outlet",
  },
  likely: {
    ko: "1등급 매체 1곳, 또는 독립 2곳 이상",
    en: "One tier-1 outlet, or 2+ independent outlets",
  },
  solo: { ko: "독립 매체 1곳뿐", en: "Only one independent outlet" },
  nodata: { ko: "독립 보도 없음", en: "No independent reporting" },
};

/* ── 통신사 표기 — 속보 판정(flashVerdict)과 같은 규칙 ─────────────────── */

const WIRE_ALIAS: Record<string, string> = {
  reuters: "Reuters",
  "associated press": "AP",
  ap: "AP",
  "agence france-presse": "AFP",
  afp: "AFP",
  dpa: "dpa",
  efe: "EFE",
  ansa: "ANSA",
  pti: "PTI",
  kyodo: "Kyodo",
  jiji: "Jiji",
  yonhap: "Yonhap",
};

const DATELINE_RE =
  /^[^()]{0,60}\(\s*(Reuters|AP|AFP|dpa|EFE|ANSA|PTI|Kyodo|Yonhap|Jiji)\s*\)\s*[-–—]/;
const PAREN_RE = /\((Reuters|AFP|Kyodo|Yonhap|dpa)\)/;
const CITE_RE =
  /\b(?:[Aa]ccording to|[Pp]er|[Vv]ia|[Cc]iting|[Rr]eported by|[Rr]eports? by|[Tt]old|[Ff]rom)\s+(?:the\s+)?(Reuters|Associated Press|Agence France-Presse|AFP|AP|dpa|EFE|ANSA|PTI|Kyodo|Jiji|Yonhap)\b/;

function publisherKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(news|the|world|international|online|co\.?|ltd\.?)\b/g, " ")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim();
}

function ownWire(publisher: string): string | null {
  const key = publisherKey(publisher);
  if (!key) return null;
  if (/^reuters\b/.test(key)) return "Reuters";
  if (key === "associated press" || key === "ap") return "AP";
  if (/^(afp|agence france presse)\b/.test(key)) return "AFP";
  if (/^dpa\b/.test(key)) return "dpa";
  if (key === "efe") return "EFE";
  if (key === "ansa") return "ANSA";
  if (key === "pti") return "PTI";
  if (/^kyodo\b/.test(key)) return "Kyodo";
  if (/^jiji\b/.test(key)) return "Jiji";
  if (/^yonhap\b/.test(key)) return "Yonhap";
  return null;
}

function wireAlias(raw: string): string {
  const key = raw.trim().toLowerCase();
  return WIRE_ALIAS[key] ?? raw.trim();
}

/** 이 기사가 다른 통신사 기사를 받아 쓴 것으로 읽히면 그 통신사 이름 */
function creditedWire(article: RelatedArticle): string | null {
  for (const part of [article.title ?? "", article.summary ?? ""]) {
    const text = part.trim();
    if (!text) continue;
    const dateline = text.match(DATELINE_RE);
    if (dateline?.[1]) return wireAlias(dateline[1]);
  }
  const text = `${article.title ?? ""} ${article.summary ?? ""}`;
  const paren = text.match(PAREN_RE);
  if (paren?.[1]) return wireAlias(paren[1]);
  const cite = text.match(CITE_RE);
  if (cite?.[1]) return wireAlias(cite[1]);
  return null;
}

/** 제목이 사실상 같은지 견줄 열쇠 — 발신지 표기·문장부호·대소문자를 걷어낸다 */
function titleKey(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKC")
    .replace(/^[^()]{0,60}\(\s*[a-z .-]+\s*\)\s*[-–—]/, "")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim();
}

/* ── 숫자·부인 표현 대조 ───────────────────────────────────────────────── */

type NumberClaim = { category: string; value: string };

const NUMBER_CLAIM_RE =
  /(\d[\d,]*(?:\.\d+)?)\s*(killed|dead|died|deaths?|injured|wounded|missing|arrested|detained|missiles?|drones?|rockets?|ships?|vessels?|troops?|soldiers?|people|사망|숨진|숨졌|부상자?|구금|체포|미사일|드론|로켓|명|발|척|대)/gi;
const LEAD_NUMBER_RE =
  /\b(killed|kills|dead|died|deaths?|injured|injures|wounded|arrested|detained|missing|사망|숨진|부상|구금|체포)\D{0,12}?(\d[\d,]*(?:\.\d+)?)/gi;

function categoryOfUnit(unit: string): string {
  const u = unit.toLowerCase();
  if (/killed|dead|died|deaths?|사망|숨진|숨졌/.test(u)) return "killed";
  if (/injured|wounded|부상/.test(u)) return "injured";
  if (/arrested|detained|구금|체포/.test(u)) return "detained";
  if (/missiles?|rockets?|미사일|로켓/.test(u)) return "missiles";
  if (/drones?|드론/.test(u)) return "drones";
  if (/ships?|vessels?|척/.test(u)) return "vessels";
  if (/troops?|soldiers?/.test(u)) return "troops";
  return "count";
}

export function extractNumberClaims(text: string | null | undefined): NumberClaim[] {
  if (!text) return [];
  const out: NumberClaim[] = [];
  NUMBER_CLAIM_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = NUMBER_CLAIM_RE.exec(text)) !== null) {
    const value = m[1]!.replace(/,/g, "");
    out.push({ category: categoryOfUnit(m[2]!), value });
  }
  // «kills 12»·«부상 30»처럼 동사·명사 뒤에 숫자가 오는 형태도 읽는다
  LEAD_NUMBER_RE.lastIndex = 0;
  while ((m = LEAD_NUMBER_RE.exec(text)) !== null) {
    const value = m[2]!.replace(/,/g, "");
    out.push({ category: categoryOfUnit(m[1]!), value });
  }
  return out;
}

const DENIAL_RE =
  /\b(?:deny|denies|denied|denial|rejects|rejected|refutes|refuted|disputes|disputed|no evidence|not true|false)\b|부인|부정|반박|사실무근|사실이\s*아니/i;

function findNumberConflict(
  anchorText: string,
  rowText: string,
): { category: string; a: string; b: string } | null {
  const a = extractNumberClaims(anchorText);
  const b = extractNumberClaims(rowText);
  if (a.length === 0 || b.length === 0) return null;
  const aByCat = new Map<string, Set<string>>();
  for (const c of a) {
    if (!aByCat.has(c.category)) aByCat.set(c.category, new Set());
    aByCat.get(c.category)!.add(c.value);
  }
  for (const c of b) {
    const set = aByCat.get(c.category);
    if (!set || set.size === 0) continue;
    // 같은 분류의 숫자가 서로 겹치지 않으면 어긋난 것 — 단, 한쪽이 여러 값을 나열했을 수 있어 교집합이 있으면 넘긴다
    const bValues = b.filter((x) => x.category === c.category).map((x) => x.value);
    const overlap = bValues.some((v) => set.has(v));
    if (!overlap) {
      const aList = [...set].join("/");
      const bList = [...new Set(bValues)].join("/");
      return { category: c.category, a: aList, b: bList };
    }
  }
  return null;
}

function conflictSentence(
  anchorText: string,
  rowText: string,
  en: boolean,
): string | null {
  const num = findNumberConflict(anchorText, rowText);
  if (num) {
    return en
      ? `Numbers differ (${num.category}): ${num.a} vs ${num.b}`
      : `숫자가 다름(${num.category}): ${num.a} ↔ ${num.b}`;
  }
  const aDenial = DENIAL_RE.test(anchorText);
  const bDenial = DENIAL_RE.test(rowText);
  if (aDenial !== bDenial) {
    return en ? "One side carries a denial / refutation wording" : "한쪽에 부인·반박 표현이 있음";
  }
  return null;
}

function sharedAnchorTokens(anchorText: string, rowText: string): string[] {
  const a = new Set(tokenizeNewsText(anchorText));
  const out: string[] = [];
  for (const token of new Set(tokenizeNewsText(rowText))) {
    if (a.has(token) && token.length >= 2) out.push(token);
  }
  return out.slice(0, 3);
}

/**
 * 출처별 근거를 뜯어 만든다. 기사가 없어도 판정 규칙·빈 목록을 돌려준다.
 */
export function buildEvidenceBreakdown(args: BuildEvidenceBreakdownArgs): EvidenceBreakdown {
  const en = args.en === true;
  const anchorText = [args.anchorTitle, args.anchorTitleKo, args.anchorDetail].filter(Boolean).join(" ");
  const rowsPre = [...args.articles];

  // 1차: 출처 분류(통신사 원문 / 전재 / 중복 / 당사자 / 미확인 / 독립)
  type Draft = {
    row: EvidenceBreakdownRow;
    originKey: string | null;
  };
  const seenTitle = new Set<string>();
  const titleOriginKey = new Map<string, string>();
  const drafts: Draft[] = [];
  const originKeys = new Set<string>();

  rowsPre.forEach((article, index) => {
    const publisher = (article.source || "").trim() || (en ? "Unknown source" : "출처 미상");
    const title = (article.title || "").trim() || (en ? "(no headline)" : "(제목 없음)");
    const tier: 1 | 2 | 3 = article.tier === 1 || article.tier === 3 ? article.tier : 2;
    const own = ownWire(publisher);
    const credit = creditedWire(article);
    const tKey = titleKey(title);
    const duplicate = tKey.length > 0 && seenTitle.has(tKey);
    if (tKey.length > 0) seenTitle.add(tKey);

    let kind: EvidenceSourceKind;
    let independent = false;
    let syndicated = false;
    let originKey: string | null = null;

    if (tier === 3) {
      kind = "party";
    } else if (article.outletVetted === false) {
      kind = "unvetted";
    } else if (duplicate) {
      kind = "duplicate";
      syndicated = true;
      // 제목이 같은 기사는 처음 나온 출처의 묶음으로 합친다 — 독립 출처를 늘리지 않는다
      originKey = titleOriginKey.get(tKey) ?? (credit ? `wire:${credit}` : `pub:${publisherKey(publisher)}`);
    } else if (credit && own !== credit) {
      kind = "syndicated";
      syndicated = true;
      originKey = `wire:${credit}`;
    } else if (own) {
      kind = "wire";
      originKey = `wire:${own}`;
    } else {
      kind = "independent";
      originKey = `pub:${publisherKey(publisher)}`;
    }
    if (tKey.length > 0 && originKey && !titleOriginKey.has(tKey)) {
      titleOriginKey.set(tKey, originKey);
    }

    if (tier !== 3 && article.outletVetted !== false && originKey) {
      independent = true;
      originKeys.add(originKey);
    }

    // 상태 — 숫자·부인 어긋남 > 당사자/미확인 > 독립 1곳뿐(단독) > 일치
    const conflict = conflictSentence(anchorText, [title, article.summary ?? ""].join(" "), en);
    const row: EvidenceBreakdownRow = {
      id: `${article.url || publisher}-${index}`,
      publisher,
      url: article.url || "",
      at: Number.isFinite(article.at) ? article.at : null,
      claim: title,
      tier,
      tierLabel: TIER_LABEL[tier][en ? "en" : "ko"],
      kind,
      kindLabel: EVIDENCE_KIND_LABEL[kind][en ? "en" : "ko"],
      status: "match",
      statusLabel: "",
      note: "",
      independent,
      syndicated,
    };

    if (conflict) {
      row.status = "conflict";
      row.note = conflict;
    } else if (tier === 3) {
      row.status = "unconfirmed";
      row.note = article.label
        ? en
          ? `Party / state media (${article.labelEn || article.label}) — not independent corroboration`
          : `당사자·국영 매체(${article.label}) — 독립 교차 아님`
        : en
          ? "Party / state media — not independent corroboration"
          : "당사자·국영 매체 — 독립 교차 아님";
    } else if (article.outletVetted === false) {
      row.status = "unconfirmed";
      row.note = en
        ? "Outlet not vetted by the desk — not counted as independent reporting"
        : "편집 데스크가 확인하지 않은 매체 — 독립 보도로 세지 않음";
    } else {
      // 독립 출처 수를 먼저 센 뒤에 단독 여부를 판단한다
      row.status = "match";
      row.note = "";
    }
    drafts.push({ row, originKey });
  });

  const independentOrigins = originKeys.size;
  for (const { row } of drafts) {
    if (row.status !== "match") continue;
    if (independentOrigins <= 1 && row.independent) {
      row.status = "unconfirmed";
      row.note = en
        ? "Only one independent outlet — solo report, awaiting a second source"
        : "독립 보도 1곳뿐 — 단독 보도, 두 번째 출처 대기";
      continue;
    }
    if (row.syndicated) {
      row.note = en
        ? "Same wire / duplicate headline — counted once, not as an extra independent outlet"
        : "통신사 전재·같은 제목 — 한 곳으로 세며 독립 출처를 늘리지 않음";
      continue;
    }
    const shared = sharedAnchorTokens(anchorText, [row.claim].join(" "));
    row.note = shared.length > 0
      ? en
        ? `Shares key terms: ${shared.join(", ")} — no conflicting numbers or denials found`
        : `핵심 낱말 일치: ${shared.join(", ")} — 어긋나는 숫자·부인 표현 없음`
      : en
        ? "Grouped as the same event — no conflicting numbers or denials found"
        : "같은 사건으로 묶인 보도 — 어긋나는 숫자·부인 표현 없음";
  }

  const rows: EvidenceBreakdownRow[] = drafts.map((d) => ({
    ...d.row,
    statusLabel: EVIDENCE_STATUS_LABEL[d.row.status][en ? "en" : "ko"],
  }));

  const verdict = args.info.verdict;
  const counts = {
    sources: rows.length,
    independentOrigins,
    syndicatedCopies: rows.filter((r) => r.syndicated).length,
    duplicateTitles: rows.filter((r) => r.kind === "duplicate").length,
    unvetted: rows.filter((r) => r.kind === "unvetted").length,
    partyMedia: rows.filter((r) => r.kind === "party").length,
    matches: rows.filter((r) => r.status === "match").length,
    conflicts: rows.filter((r) => r.status === "conflict").length,
    unconfirmed: rows.filter((r) => r.status === "unconfirmed").length,
  };

  const verdictRuleHolds =
    verdict === "confirmed"
      ? counts.independentOrigins >= 2
      : verdict === "likely"
        ? counts.independentOrigins >= 1
        : verdict === "solo"
          ? counts.independentOrigins <= 1
          : counts.independentOrigins === 0;

  return {
    rows,
    counts,
    verdict,
    verdictLabel: VERDICT_LABEL[verdict][en ? "en" : "ko"],
    verdictRule: VERDICT_RULE[verdict][en ? "en" : "ko"],
    verdictRuleHolds,
    footnote: en
      ? "Headlines, outlets and timestamps are listed as stored. A source is marked “Differs” only when numbers or a denial wording conflict; the claim itself is not judged true or false."
      : "받아 둔 제목·매체·발행 시각을 그대로 나열했습니다. 숫자가 어긋나거나 부인·반박 표현이 한쪽에만 있을 때만 「차이·충돌」로 적고, 문장의 참·거짓을 판정하지 않습니다.",
  };
}
