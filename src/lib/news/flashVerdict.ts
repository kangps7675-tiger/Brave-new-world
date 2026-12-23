import type { MediaTrustTier, NewsStreamItem } from "@/lib/news/types";
import { flashPhysicalSentence, type FlashPhysicalBasis } from "@/lib/news/flashPhysicalText";
import { isVettedOutlet } from "@/lib/news/mediaTiers";

/**
 * 속보 한 건에 붙이는 확인 상태. 랜딩이 약속한 세 칸과 같은 말을 쓴다.
 * - confirmed: 서로 다른 독립 매체 둘 이상이 같은 일을 보도했고, 그 중 하나는 1등급(와이어·주요 언론)
 * - likely:    1등급 매체(편집 데스크가 분명한 와이어·주요 언론) 한 곳이 보도했거나,
 *              2등급 독립 매체 둘 이상이 따로 보도했다. 아직 확인 조건은 못 채웠다
 * - solo:      단독 보도. 2등급 매체 한 곳만 보도했다. 데스크가 분명한 곳이 받으면 유력으로 올라간다
 * - nodata:    독립 보도가 없다. 국영·당사자 발표·텔레그램 같은 전언뿐이다
 *
 * 단독과 유력의 차이는 "몇 곳"보다 "어느 급의 데스크가 냈나"다. 2등급 한 곳의 단독을
 * 1등급 한 곳과 같은 칸에 두면 등급이 의미를 잃으므로 칸을 나눈다.
 *
 * "맞다/틀리다"를 가르는 판정이 아니라 "누가 몇 곳이 말했나"를 센 것이다.
 * 다만 같은 자리·시각에 위성 열점·공습 위협·공습경보·UKMTO 경보가 잡히면 한 칸까지 올린다
 * (`flashPhysical.ts`, 사건 파일과 같은 근거 규칙). 올렸을 때는 `physical`에 무엇이 근거였는지 남는다.
 * 3등급(국영·당사자)은 아무리 많아도 서로를 받쳐 주지 못하므로 센 수에 넣지 않는다.
 *
 * 편집 데스크가 확인되지 않은 곳(목록 밖 블로그·소셜 게시물·뉴스 모음 서비스)은 독립 매체로 세지 않는다
 * (`isVettedOutlet`). 그런 곳만 보도했으면 단독 보도까지이고, 유력·확인을 만들지 못한다(2026-12-20 점검).
 *
 * 같은 통신사 기사를 받아 쓴 매체들은 독립 보도가 아니다. 본문·요약에 통신사 표기(예: "(Reuters)",
 * "according to AP")가 있으면 그 통신사 한 곳으로 합쳐 센다. 합치는 쪽이 항상 보수적이다
 * (확인이 유력으로 내려갈 수는 있어도, 유력이 확인으로 올라가지는 않는다).
 */
export type FlashVerdict = "confirmed" | "likely" | "solo" | "nodata";

export type FlashVerdictInfo = {
  verdict: FlashVerdict;
  /** 독립 보도 매체 수 (1·2등급, 같은 매체·같은 통신사 기사 중복 제거) */
  independentCount: number;
  /** 근거가 된 매체 이름 (최대 4곳) */
  sources: string[];
  /** 당사자·국영 발표만 있는 경우 true */
  partyOnly: boolean;
  /**
   * 클러스터에 Tier 1 매체(또는 검증된 1차 원문)가 있는가.
   * 단독 Tier 3를 Flash에서 구제할 수 있는 유일한 기준이다(`breakingFlash.shouldOpenBreakingFlash`).
   * 옛 스냅샷에는 없을 수 있다.
   */
  tier1Confirmed?: boolean;
  /** 통신사 기사를 받아 쓴 탓에 그 통신사 한 곳으로 합친 매체 수. 없으면 0이거나 빠져 있다 */
  wireMerged?: number;
  /** 데스크가 확인되지 않아 독립 보도로 세지 않은 곳의 수. 없으면 0이거나 빠져 있다 */
  unvettedCount?: number;
  /** 물리 근거를 대조했을 때만 있다. 무엇이 잡혔고, 판정을 어디서 올렸는지 */
  physical?: FlashPhysicalBasis;
};

/** 판정에 넣는 기사 한 건. 제목·요약은 통신사 표기를 찾는 데만 쓴다 */
export type VerdictClusterItem = Pick<NewsStreamItem, "publisher" | "source" | "trustTier"> & {
  title?: string;
  summary?: string;
  /** 기사 주소 — 소셜·블로그 주소를 가려내는 데 쓴다 */
  link?: string;
  /** 수집할 때 이미 가린 결과(`NewsStreamItem.outletVetted`). 없으면 이름·주소로 다시 가린다 */
  outletVetted?: boolean;
};

function itemIsVetted(item: VerdictClusterItem): boolean {
  if (typeof item.outletVetted === "boolean") return item.outletVetted;
  return isVettedOutlet(item.publisher || item.source || "", item.link ?? "");
}

function publisherKey(item: Pick<NewsStreamItem, "publisher" | "source">): string {
  const raw = (item.publisher || item.source || "").toLowerCase();
  return raw
    .replace(/\b(news|the|world|international|online|co\.?|ltd\.?)\b/g, " ")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim();
}

function isIndependent(tier: MediaTrustTier): boolean {
  return tier === 1 || tier === 2;
}

/** 통신사. 모두 1등급 와이어다 (mediaRegistry 기준) */
const WIRES: ReadonlyArray<{ key: string; name: string; own: RegExp }> = [
  { key: "reuters", name: "Reuters", own: /^reuters\b/ },
  { key: "ap", name: "Associated Press", own: /^(associated press|ap)$/ },
  { key: "afp", name: "AFP", own: /^(afp|agence france presse)\b/ },
  { key: "dpa", name: "dpa", own: /^dpa\b/ },
  { key: "efe", name: "EFE", own: /^efe$/ },
  { key: "ansa", name: "ANSA", own: /^ansa$/ },
  { key: "pti", name: "PTI", own: /^pti$/ },
  { key: "kyodo", name: "Kyodo", own: /^kyodo\b/ },
  { key: "jiji", name: "Jiji", own: /^jiji\b/ },
  { key: "yonhap", name: "Yonhap", own: /^yonhap\b/ },
];

const WIRE_BY_KEY = new Map(WIRES.map((w) => [w.key, w]));

/** 기사 첫머리의 발신지 표기: "KYIV (Reuters) -", "BEIRUT (AP) —". "(AP)"만으로는 안트라프라데시(AP) 같은 약어와 섞이므로 줄표까지 본다 */
const DATELINE_RE = /^[^()]{0,60}\(\s*(Reuters|AP|AFP|dpa|EFE|ANSA|PTI|Kyodo|Yonhap|Jiji)\s*\)\s*[-–—]/;
/** 괄호 속 통신사 표기: "... (Reuters)". 약어가 겹치기 쉬운 AP·PTI·EFE·ANSA는 뺀다 */
const PAREN_RE = /\((Reuters|AFP|Kyodo|Yonhap|dpa)\)/;
/** 본문 속 인용: "according to Reuters", "told AP", "via AFP" */
const CITE_RE =
  /\b(?:[Aa]ccording to|[Pp]er|[Vv]ia|[Cc]iting|[Rr]eported by|[Rr]eports? by|[Tt]old|[Ff]rom)\s+(?:the\s+)?(Reuters|Associated Press|Agence France-Presse|AFP|AP|dpa|EFE|ANSA|PTI|Kyodo|Jiji|Yonhap)\b/;

function wireKeyFromName(name: string): string | null {
  const n = name.toLowerCase();
  if (n === "associated press") return "ap";
  if (n === "agence france-presse") return "afp";
  return WIRE_BY_KEY.has(n) ? n : null;
}

/** 이 기사가 통신사 자신의 기사인가 */
function ownWireKey(pubKey: string): string | null {
  return WIRES.find((w) => w.own.test(pubKey))?.key ?? null;
}

/** 이 기사가 다른 통신사의 기사를 받아 쓴 것으로 읽히는가 */
function creditedWireKey(item: VerdictClusterItem): string | null {
  const title = (item.title ?? "").trim();
  const summary = (item.summary ?? "").trim();
  if (!title && !summary) return null;
  for (const part of [title, summary]) {
    const dateline = part.match(DATELINE_RE);
    if (dateline?.[1]) return wireKeyFromName(dateline[1]);
  }
  const text = `${title} ${summary}`;
  const paren = text.match(PAREN_RE);
  if (paren?.[1]) return wireKeyFromName(paren[1]);
  const cite = text.match(CITE_RE);
  if (cite?.[1]) return wireKeyFromName(cite[1]);
  return null;
}

type Origin = { key: string; name: string; tier: MediaTrustTier; viaWire: boolean; pubKey: string };

function originOf(item: VerdictClusterItem): Origin | null {
  const pubKey = publisherKey(item);
  const own = ownWireKey(pubKey);
  if (own) {
    return { key: `wire:${own}`, name: WIRE_BY_KEY.get(own)!.name, tier: 1, viaWire: false, pubKey };
  }
  const credited = creditedWireKey(item);
  if (credited) {
    return { key: `wire:${credited}`, name: WIRE_BY_KEY.get(credited)!.name, tier: 1, viaWire: true, pubKey };
  }
  if (!pubKey) return null;
  return {
    key: pubKey,
    name: item.publisher || item.source,
    tier: item.trustTier,
    viaWire: false,
    pubKey,
  };
}

export function computeFlashVerdict(cluster: VerdictClusterItem[]): FlashVerdictInfo {
  const byKey = new Map<string, { name: string; tier: MediaTrustTier }>();
  const mergedOutlets = new Set<string>();
  const unvetted = new Map<string, string>();
  let partyOnly = false;
  for (const item of cluster) {
    if (!isIndependent(item.trustTier)) {
      partyOnly = true;
      continue;
    }
    const origin = originOf(item);
    if (!origin) continue;
    // 통신사 자신의 기사는 늘 센다. 남의 통신사 기사를 받아 썼다는 표기는 데스크가 확인된 곳의 것만 믿는다
    const ownWire = origin.key.startsWith("wire:") && !origin.viaWire;
    if (!ownWire && !itemIsVetted(item)) {
      const key = origin.pubKey || origin.key;
      if (!unvetted.has(key)) unvetted.set(key, item.publisher || item.source);
      continue;
    }
    if (origin.viaWire && origin.pubKey) mergedOutlets.add(origin.pubKey);
    const prev = byKey.get(origin.key);
    // 같은 곳이 두 번 나오면 더 높은 등급으로 남긴다
    if (!prev || origin.tier < prev.tier) {
      byKey.set(origin.key, { name: origin.name, tier: origin.tier });
    }
  }
  const independent = [...byKey.values()].sort((a, b) => a.tier - b.tier);
  const independentCount = independent.length;
  const hasTier1 = independent.some((s) => s.tier === 1);
  const sources = independent.slice(0, 4).map((s) => s.name);
  const wireMerged = mergedOutlets.size;
  const unvettedCount = unvetted.size;

  if (independentCount >= 2 && hasTier1) {
    return { verdict: "confirmed", independentCount, sources, partyOnly: false, tier1Confirmed: true, wireMerged, unvettedCount };
  }
  if (hasTier1 || independentCount >= 2) {
    return { verdict: "likely", independentCount, sources, partyOnly, tier1Confirmed: hasTier1, wireMerged, unvettedCount };
  }
  if (independentCount === 1) {
    return { verdict: "solo", independentCount, sources, partyOnly, tier1Confirmed: false, wireMerged, unvettedCount };
  }
  if (unvettedCount > 0) {
    // 데스크가 확인되지 않은 곳만 보도했다 — 한 건이 있다는 사실까지만, 독립 매체 수는 0이다
    return {
      verdict: "solo",
      independentCount: 0,
      sources: [...unvetted.values()].slice(0, 4),
      partyOnly,
      tier1Confirmed: false,
      wireMerged: 0,
      unvettedCount,
    };
  }
  return { verdict: "nodata", independentCount: 0, sources: [], partyOnly, tier1Confirmed: false, wireMerged: 0 };
}

/**
 * 「당사자/교전국 성명 · 독립 교차확인 대기」(`partyOnly` / `unverified_claim`) 문.
 *
 * 러시아 국방부·중국 국방부·IRGC·후티·북한·헤즈볼라·하마스·우크라이나·쿠바·베네수엘라처럼 교전·분쟁의 당사자가 낸
 * 성명만으로는 독립 Tier 1 매체의 교차 보도나 물리 센서(위성 열점·공습경보·UKMTO 등)의 교차확인이 붙기 전까지
 * 판정 배지를 `confirmed`(확인)로 올리지 않는다.
 *
 * `computeFlashVerdict`는 3등급(국영·당사자) 기사만으로 확인을 만들지 않는다. 여기서는 다른 경로가 `partyOnly`를 채워
 * 넣더라도 같은 문을 지나게 다시 확인한다(이미 확인된 독립 교차나 물리 근거가 붙으면 `partyOnly`가 false다).
 */
export function applyPartyOnlyGate(info: FlashVerdictInfo): FlashVerdictInfo {
  if (!info.partyOnly || info.verdict !== "confirmed") return info;
  return { ...info, verdict: "likely", tier1Confirmed: false };
}

const LABELS: Record<FlashVerdict, { ko: string; en: string }> = {
  confirmed: { ko: "확인", en: "Confirmed" },
  likely: { ko: "유력", en: "Likely" },
  solo: { ko: "단독 보도", en: "Single report" },
  nodata: { ko: "자료 없음", en: "No data" },
};

/**
 * 네 칸을 한자리에 둔다. 화면은 언제나 이 순서(확인 → 유력 → 단독 보도 → 자료 없음)로 늘어놓는다.
 * 범례·필터·툴팁이 이 배열을 돌면 네 칸을 빠뜨리지 않는다.
 */
export const FLASH_VERDICTS: readonly FlashVerdict[] = ["confirmed", "likely", "solo", "nodata"] as const;

/**
 * 판정의 결 — 색을 고를 때 쓰는 이름.
 * 확인은 초록(ok), 유력은 호박(warn), 단독 보도는 옅은 갈색(solo), 자료 없음은 회색(muted).
 * 배지·양피지 칩·범례가 모두 이 대응을 따른다 (색만 보고 판정을 읽지 않게, 색과 단어를 함께 쓴다).
 */
export type FlashVerdictTone = "ok" | "warn" | "solo" | "muted";

export const FLASH_VERDICT_TONE: Record<FlashVerdict, FlashVerdictTone> = {
  confirmed: "ok",
  likely: "warn",
  solo: "solo",
  nodata: "muted",
};

/** 양피지 칩 잉크 — 사건 파일·지도 콜아웃이 같은 색을 쓴다 */
export const FLASH_VERDICT_INK: Record<
  FlashVerdict,
  { bg: string; fg: string; dot: string }
> = {
  confirmed: { bg: "#1F4630", fg: "#F2EFE6", dot: "#2F7A50" },
  likely: { bg: "#8A5A12", fg: "#FBF3E2", dot: "#B87A1E" },
  solo: { bg: "#5E4E3A", fg: "#F2EFE6", dot: "#8C7556" },
  nodata: { bg: "#6B6459", fg: "#F2EFE6", dot: "#8A8275" },
};

export function flashVerdictLabel(verdict: FlashVerdict, lang: "ko" | "en"): string {
  return LABELS[verdict][lang];
}

/**
 * 한 줄 뜻 — 이 칸이 무엇을 세었는지 말한다. 툴팁·범례가 쓴다.
 * '얼마나 진실인가'가 아니라 '독립 매체 몇 곳이 받쳐 주나'라는 것을 문장 안에서 다시 말한다.
 */
export function flashVerdictHint(verdict: FlashVerdict, lang: "ko" | "en"): string {
  if (lang === "en") {
    switch (verdict) {
      case "confirmed":
        return "Two or more independent outlets reported it, at least one tier-1.";
      case "likely":
        return "One tier-1 outlet with a clear editorial desk, or two or more other independent outlets.";
      case "solo":
        return "A single report from one outlet outside tier 1. It moves up once an outlet with a clear editorial desk reports it.";
      case "nodata":
        return "No independent report. State or party statements only.";
    }
  }
  switch (verdict) {
    case "confirmed":
      return "서로 다른 독립 매체 2곳 이상이 보도했고, 그중 하나는 1등급입니다.";
    case "likely":
      return "편집 데스크가 분명한 1등급 매체 1곳, 또는 다른 독립 매체 2곳 이상이 보도했습니다.";
    case "solo":
      return "1등급이 아닌 매체 1곳의 단독 보도입니다. 데스크가 분명한 매체가 보도하면 유력으로 올라갑니다.";
    case "nodata":
      return "독립 보도가 없습니다. 국영·당사자 발표뿐입니다.";
  }
}

/**
 * 범례에 한 줄로 늘어놓는 짧은 규칙 — "몇 곳이 받쳐 주나"만 남긴다.
 * 자세한 문장은 flashVerdictHint(툴팁)가 맡는다.
 */
export function flashVerdictRule(verdict: FlashVerdict, lang: "ko" | "en"): string {
  if (lang === "en") {
    switch (verdict) {
      case "confirmed":
        return "2+ independent outlets, one tier-1";
      case "likely":
        return "1 tier-1 outlet, or 2+ others";
      case "solo":
        return "1 outlet outside tier 1";
      case "nodata":
        return "no independent report";
    }
  }
  switch (verdict) {
    case "confirmed":
      return "독립 2곳 이상(1등급 포함)";
    case "likely":
      return "1등급 1곳 또는 독립 2곳 이상";
    case "solo":
      return "1등급 아닌 1곳";
    case "nodata":
      return "독립 보도 없음";
  }
}

/**
 * 범례 한 벌 — 네 칸의 이름·짧은 규칙·결을 같은 순서로 돌려준다.
 * 화면은 이 배열을 그대로 그려서, 판정 이름과 설명이 화면마다 달라지지 않게 한다.
 */
export function flashVerdictLegend(
  lang: "ko" | "en",
): ReadonlyArray<{
  verdict: FlashVerdict;
  label: string;
  rule: string;
  hint: string;
  tone: FlashVerdictTone;
}> {
  return FLASH_VERDICTS.map((verdict) => ({
    verdict,
    label: flashVerdictLabel(verdict, lang),
    rule: flashVerdictRule(verdict, lang),
    hint: flashVerdictHint(verdict, lang),
    tone: FLASH_VERDICT_TONE[verdict],
  }));
}

/** 배지 툴팁 — 이름과 뜻, 그리고 지금 근거(매체 수·이름). */
export function flashVerdictTitle(info: FlashVerdictInfo, lang: "ko" | "en"): string {
  // 물리 근거가 올린 칸은 매체 수 규칙(hint)과 맞지 않으므로 근거 줄만 붙인다
  if (info.physical?.raisedFrom) {
    return `${flashVerdictLabel(info.verdict, lang)} · ${flashVerdictBasis(info, lang)}`;
  }
  return `${flashVerdictLabel(info.verdict, lang)} · ${flashVerdictHint(info.verdict, lang)} ${flashVerdictBasis(info, lang)}`;
}

/** 도장 옆에 늘 붙이는 주의 문구. 이 칸이 무엇을 센 것인지 말한다. */
export function flashVerdictNote(lang: "ko" | "en"): string {
  return lang === "en"
    ? "This counts how many independent outlets reported it, and moves up one step when satellite heat, air-threat tracks, air-raid alerts or UKMTO alerts show up at the same place and time. It does not rule on whether it is true."
    : "보도한 독립 매체의 수를 세고, 같은 자리·시각에 위성 열점·공습 위협·공습경보·UKMTO 경보가 잡히면 한 칸 올립니다. 사실인지 아닌지를 가린 판정은 아닙니다.";
}

/** 라벨 옆에 붙이는 한 줄 근거. 매체 수와 이름, 그리고 물리 근거가 있으면 그것까지 말한다. */
export function flashVerdictBasis(info: FlashVerdictInfo, lang: "ko" | "en"): string {
  const physical = info.physical;
  if (!physical || physical.evidence.length === 0) return mediaBasis(info, lang);
  // 매체 문장은 물리 근거가 올리기 전 칸으로 쓴다. 그래야 "몇 곳이 보도했나"가 사실과 맞는다
  const media = mediaBasis({ ...info, verdict: physical.raisedFrom ?? info.verdict }, lang);
  return `${media}${flashPhysicalSentence(info.verdict, physical, lang)}`;
}

function mediaBasis(info: FlashVerdictInfo, lang: "ko" | "en"): string {
  if (info.verdict === "nodata") {
    // 당사자·국영 발표가 실제로 있을 때만 그렇게 말한다. 매칭된 기사가 하나도 없을 때
    // 「국영·당사자 발표뿐」이라고 쓰면 독립 매체의 단독 보도를 잘못 깎아내린다(2026-12-22).
    if (!info.partyOnly) {
      return lang === "en"
        ? "No independent report for this event has matched yet."
        : "같은 사건을 다룬 독립 매체 보도를 아직 찾지 못했습니다.";
    }
    return lang === "en"
      ? "Only state or party statements so far. No independent report."
      : "국영·당사자 발표뿐입니다. 독립 매체 보도는 아직 없습니다.";
  }
  const names = info.sources.join(", ");
  const merged = info.wireMerged ?? 0;
  const mergedKo = merged > 0 ? ` 통신사 기사를 받아 쓴 ${merged}곳은 그 통신사 한 곳으로 셌습니다.` : "";
  const mergedEn = merged > 0 ? ` ${merged} outlet${merged > 1 ? "s" : ""} that reran a wire story count as that wire once.` : "";
  if (info.verdict === "confirmed") {
    return lang === "en"
      ? `${info.independentCount} independent outlets reported it: ${names}.${mergedEn}`
      : `독립 매체 ${info.independentCount}곳이 보도했습니다: ${names}.${mergedKo}`;
  }
  if (info.verdict === "solo" && info.independentCount === 0) {
    return lang === "en"
      ? `Reported only by outlets without a verified editorial desk: ${names}. These are not counted as independent outlets.`
      : `편집 데스크가 확인되지 않은 곳만 보도했습니다: ${names}. 독립 매체로 세지 않았습니다.`;
  }
  if (info.verdict === "solo") {
    return lang === "en"
      ? `Single report: ${names}. No outlet with a clear editorial desk has reported it yet.${mergedEn}`
      : `단독 보도입니다: ${names}. 데스크가 분명한 매체는 아직 보도하지 않았습니다.${mergedKo}`;
  }
  if (info.independentCount >= 2) {
    return lang === "en"
      ? `${info.independentCount} independent outlets reported it, none tier-1 yet: ${names}.${mergedEn}`
      : `독립 매체 ${info.independentCount}곳이 보도했고, 1등급은 아직 없습니다: ${names}.${mergedKo}`;
  }
  return lang === "en"
    ? `One tier-1 outlet so far: ${names}. Not yet backed by another.${mergedEn}`
    : `1등급 매체 한 곳이 보도했습니다: ${names}. 다른 매체가 아직 받쳐 주지 않습니다.${mergedKo}`;
}
