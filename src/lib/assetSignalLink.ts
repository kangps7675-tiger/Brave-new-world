/**
 * 개별 자산 ↔ 실물·공식·거시 선행신호 연결 — 순수 계산.
 *
 * 자산마다 «어느 종류의 신호가 바로 닿는지»를 정해 두고, 받아 온 신호 가운데 그것만 고른다.
 * 예: 원유는 호르무즈·홍해 통항과 산유국 제재, 천연가스는 EU 가스 저장고와 영국·독일 전력 도매가,
 * 방산은 국방부 계약·무기 판매(DSCA)·유엔·IAEA 문서와 전선 속보, 환율·금리는 연준 유동성과 국채 입찰.
 *
 * 자산 인사이트 문장도 신호의 사실과 그날 등락률을 나란히 놓는 데서 끝난다. 원인을 단정하지 않는다.
 * 심층 보고서는 자산에 걸린 신호의 지역을 장기 사안(이란·호르무즈, 러·우크라, 대만해협 …)에 이어 연다.
 * 순수 함수만 둔다(React·네트워크 없음).
 */

import { ESCALATION_ACTIONS, type LeadLagLang, type LeadLagSignal } from "@/lib/marketLeadLag";
import { isSubjectId, matchKeywordIds } from "@/lib/polymarket/keywords";
import { formatTickerPrice, tickerDisplayName, type StockTickerItem } from "@/lib/stockTickers";

export type AssetClassId =
  | "oil"
  | "gas"
  | "metals"
  | "copper"
  | "grains"
  | "index"
  | "rates"
  | "fx-usd"
  | "fx-eur"
  | "fx-gbp"
  | "fx-krw"
  | "fx-china"
  | "fx-ils"
  | "vol-oil"
  | "vol-broad"
  | "vol-gold"
  | "defense"
  | "semis"
  | "other";

export type AssetProfile = {
  id: AssetClassId;
  /** 「…에 바로 닿는」에 들어가는 짧은 말 */
  whyKo: string;
  whyEn: string;
  /** 맞는 해협 신호의 주체 id */
  chokepoints?: readonly string[];
  /** EU 가스 저장고 신호 */
  gas?: boolean;
  /** 영국·독일 전력 도매가 */
  power?: boolean;
  /** 연준 순유동성·MOVE·하이일드 OAS */
  macro?: boolean;
  /** 미 국채 입찰 */
  treasury?: boolean;
  /** 공식 문서 배지 */
  dispatchBadges?: readonly string[];
  /** 공식 문서의 주체 id — 배지가 안 맞아도 이 지역이면 붙는다 */
  dispatchRegions?: readonly string[];
  /** 전선 속보 주체 id — ["*"]면 모든 격화 속보 */
  frontlineSubjects?: readonly string[];
  /** 마지막에 여는 장기 사안 id(없으면 null) */
  defaultIssueId?: string | null;
};

const OIL_CHOKES = ["hormuz", "iran", "bab-el-mandeb", "yemen", "houthi", "red-sea", "suez", "egypt", "malacca", "panama-canal", "bosporus", "russia", "ukraine"];
const GAS_CHOKES = ["hormuz", "iran", "bosporus", "bab-el-mandeb", "suez", "russia", "ukraine", "malacca"];
const MIDEAST_SUBJECTS = ["iran", "israel", "yemen", "houthi", "saudi", "qatar", "uae", "iraq", "oman", "kuwait", "bahrain"];
const OIL_SUBJECTS = [...MIDEAST_SUBJECTS, "russia", "ukraine"];

const DEFENSE_SYMBOLS = new Set(["ITA", "LMT", "RTX", "NOC", "GD", "012450.KS", "047810.KS"]);

const PROFILES: Record<string, AssetProfile> = {
  // 에너지 선물 — 해협 통항·산유국 제재·전선 속보
  "CL=F": {
    id: "oil",
    whyKo: "원유 수송로",
    whyEn: "crude supply routes",
    chokepoints: OIL_CHOKES,
    dispatchBadges: ["OFAC", "UN"],
    dispatchRegions: OIL_SUBJECTS,
    frontlineSubjects: OIL_SUBJECTS,
    defaultIssueId: "iran-hormuz",
  },
  "BZ=F": {
    id: "oil",
    whyKo: "원유 수송로",
    whyEn: "crude supply routes",
    chokepoints: OIL_CHOKES,
    dispatchBadges: ["OFAC", "UN"],
    dispatchRegions: OIL_SUBJECTS,
    frontlineSubjects: OIL_SUBJECTS,
    defaultIssueId: "iran-hormuz",
  },
  "HO=F": {
    id: "oil",
    whyKo: "원유 수송로",
    whyEn: "crude supply routes",
    chokepoints: OIL_CHOKES,
    dispatchBadges: ["OFAC", "UN"],
    dispatchRegions: OIL_SUBJECTS,
    frontlineSubjects: OIL_SUBJECTS,
    defaultIssueId: "iran-hormuz",
  },
  "RB=F": {
    id: "oil",
    whyKo: "원유 수송로",
    whyEn: "crude supply routes",
    chokepoints: OIL_CHOKES,
    dispatchBadges: ["OFAC", "UN"],
    dispatchRegions: OIL_SUBJECTS,
    frontlineSubjects: OIL_SUBJECTS,
    defaultIssueId: "iran-hormuz",
  },
  // 천연가스 — EU 가스 저장고·영국·독일 전력 도매가
  "NG=F": {
    id: "gas",
    whyKo: "유럽 가스·전력",
    whyEn: "European gas and power",
    chokepoints: GAS_CHOKES,
    gas: true,
    power: true,
    dispatchBadges: ["OFAC", "UN"],
    dispatchRegions: ["russia", "ukraine", "iran", "qatar"],
    frontlineSubjects: ["russia", "ukraine", "iran", "israel", "qatar"],
    defaultIssueId: "russia-ukraine",
  },
  // 원유 옵션 변동성 — 원유와 같은 신호 + 변동성
  "^OVX": {
    id: "vol-oil",
    whyKo: "원유 수송로·유가 변동성",
    whyEn: "crude supply routes and oil volatility",
    chokepoints: OIL_CHOKES,
    dispatchBadges: ["OFAC", "UN"],
    dispatchRegions: OIL_SUBJECTS,
    frontlineSubjects: OIL_SUBJECTS,
    defaultIssueId: "iran-hormuz",
  },
  // 금속 — 제재·안전자산·금리
  "GC=F": {
    id: "metals",
    whyKo: "안전자산·제재",
    whyEn: "safe-haven demand and sanctions",
    dispatchBadges: ["OFAC", "UN"],
    macro: true,
    frontlineSubjects: ["*"],
    defaultIssueId: "iran-hormuz",
  },
  "SI=F": {
    id: "metals",
    whyKo: "안전자산·제재",
    whyEn: "safe-haven demand and sanctions",
    dispatchBadges: ["OFAC", "UN"],
    macro: true,
    frontlineSubjects: ["*"],
    defaultIssueId: "iran-hormuz",
  },
  "PL=F": {
    id: "metals",
    whyKo: "안전자산·제재",
    whyEn: "safe-haven demand and sanctions",
    dispatchBadges: ["OFAC", "UN"],
    macro: true,
    frontlineSubjects: ["*"],
    defaultIssueId: "iran-hormuz",
  },
  "PA=F": {
    id: "metals",
    whyKo: "안전자산·제재",
    whyEn: "safe-haven demand and sanctions",
    dispatchBadges: ["OFAC", "UN"],
    macro: true,
    frontlineSubjects: ["*"],
    defaultIssueId: "iran-hormuz",
  },
  "^GVZ": {
    id: "vol-gold",
    whyKo: "안전자산·제재",
    whyEn: "safe-haven demand and sanctions",
    dispatchBadges: ["OFAC", "UN"],
    macro: true,
    frontlineSubjects: ["*"],
    defaultIssueId: "iran-hormuz",
  },
  // 구리 — 수출통제·중국
  "HG=F": {
    id: "copper",
    whyKo: "중국 수요·수출통제",
    whyEn: "Chinese demand and export controls",
    chokepoints: ["taiwan-strait", "taiwan", "china"],
    dispatchBadges: ["BIS"],
    dispatchRegions: ["china", "taiwan"],
    macro: true,
    frontlineSubjects: ["china", "taiwan"],
    defaultIssueId: "taiwan-strait",
  },
  // 곡물 — 흑해·우크라이나
  "ZW=F": {
    id: "grains",
    whyKo: "흑해 곡물 수송",
    whyEn: "Black Sea grain shipping",
    chokepoints: ["bosporus", "bab-el-mandeb", "suez"],
    dispatchBadges: ["UN"],
    dispatchRegions: ["russia", "ukraine"],
    frontlineSubjects: ["russia", "ukraine", "black-sea"],
    defaultIssueId: "russia-ukraine",
  },
  "ZC=F": {
    id: "grains",
    whyKo: "흑해 곡물 수송",
    whyEn: "Black Sea grain shipping",
    chokepoints: ["bosporus", "bab-el-mandeb", "suez"],
    dispatchBadges: ["UN"],
    dispatchRegions: ["russia", "ukraine"],
    frontlineSubjects: ["russia", "ukraine", "black-sea"],
    defaultIssueId: "russia-ukraine",
  },
  "ZS=F": {
    id: "grains",
    whyKo: "흑해 곡물 수송",
    whyEn: "Black Sea grain shipping",
    chokepoints: ["bosporus", "bab-el-mandeb", "suez"],
    dispatchBadges: ["UN"],
    dispatchRegions: ["russia", "ukraine"],
    frontlineSubjects: ["russia", "ukraine", "black-sea"],
    defaultIssueId: "russia-ukraine",
  },
  // 지수 선물 — 금리·유동성
  "ES=F": { id: "index", whyKo: "금리·유동성", whyEn: "rates and liquidity", macro: true, treasury: true, defaultIssueId: null },
  "NQ=F": { id: "index", whyKo: "금리·유동성", whyEn: "rates and liquidity", macro: true, treasury: true, defaultIssueId: null },
  "YM=F": { id: "index", whyKo: "금리·유동성", whyEn: "rates and liquidity", macro: true, treasury: true, defaultIssueId: null },
  "RTY=F": { id: "index", whyKo: "금리·유동성", whyEn: "rates and liquidity", macro: true, treasury: true, defaultIssueId: null },
  // 국채 선물
  "ZB=F": { id: "rates", whyKo: "금리·유동성", whyEn: "rates and liquidity", macro: true, treasury: true, defaultIssueId: null },
  "ZN=F": { id: "rates", whyKo: "금리·유동성", whyEn: "rates and liquidity", macro: true, treasury: true, defaultIssueId: null },
  // 변동성 지수
  "^VIX": { id: "vol-broad", whyKo: "시장 변동성", whyEn: "market volatility", macro: true, treasury: true, frontlineSubjects: ["*"], defaultIssueId: null },
  "^VXN": { id: "vol-broad", whyKo: "시장 변동성", whyEn: "market volatility", macro: true, treasury: true, frontlineSubjects: ["*"], defaultIssueId: null },
  "^SKEW": { id: "vol-broad", whyKo: "꼬리위험·변동성", whyEn: "tail risk and volatility", macro: true, treasury: true, frontlineSubjects: ["*"], defaultIssueId: null },
  // 환율
  "DX-Y.NYB": { id: "fx-usd", whyKo: "달러 유동성·금리", whyEn: "dollar liquidity and rates", macro: true, treasury: true, dispatchBadges: ["OFAC", "UN"], defaultIssueId: null },
  "JPY=X": { id: "fx-usd", whyKo: "달러 유동성·금리", whyEn: "dollar liquidity and rates", macro: true, treasury: true, dispatchBadges: ["OFAC", "UN"], defaultIssueId: null },
  "CHF=X": { id: "fx-usd", whyKo: "안전자산·금리", whyEn: "safe-haven flows and rates", macro: true, treasury: true, dispatchBadges: ["OFAC", "UN"], defaultIssueId: null },
  "TRY=X": { id: "fx-usd", whyKo: "달러 유동성·금리", whyEn: "dollar liquidity and rates", macro: true, treasury: true, defaultIssueId: null },
  "KRW=X": {
    id: "fx-krw",
    whyKo: "한반도 리스크·달러",
    whyEn: "Korean Peninsula risk and the dollar",
    macro: true,
    treasury: true,
    dispatchBadges: ["UN", "OFAC", "BIS"],
    dispatchRegions: ["north-korea", "south-korea"],
    frontlineSubjects: ["north-korea", "south-korea"],
    defaultIssueId: "dprk-nuclear",
  },
  "CNY=X": {
    id: "fx-china",
    whyKo: "중국·대만 리스크",
    whyEn: "China and Taiwan risk",
    chokepoints: ["taiwan-strait", "taiwan", "china"],
    macro: true,
    dispatchBadges: ["BIS", "OFAC"],
    dispatchRegions: ["china", "taiwan"],
    frontlineSubjects: ["china", "taiwan"],
    defaultIssueId: "taiwan-strait",
  },
  "TWD=X": {
    id: "fx-china",
    whyKo: "대만·중국 리스크",
    whyEn: "Taiwan and China risk",
    chokepoints: ["taiwan-strait", "taiwan", "china"],
    macro: true,
    dispatchBadges: ["BIS", "OFAC"],
    dispatchRegions: ["china", "taiwan"],
    frontlineSubjects: ["china", "taiwan"],
    defaultIssueId: "taiwan-strait",
  },
  "AUDUSD=X": {
    id: "fx-china",
    whyKo: "중국 수요·대만 리스크",
    whyEn: "China demand and Taiwan risk",
    chokepoints: ["taiwan-strait", "taiwan", "china"],
    macro: true,
    dispatchBadges: ["BIS", "OFAC"],
    dispatchRegions: ["china", "taiwan"],
    frontlineSubjects: ["china", "taiwan"],
    defaultIssueId: "taiwan-strait",
  },
  "EURUSD=X": {
    id: "fx-eur",
    whyKo: "유럽 가스·전력·달러",
    whyEn: "European gas, power and the dollar",
    gas: true,
    power: true,
    macro: true,
    dispatchBadges: ["OFAC", "UN"],
    dispatchRegions: ["russia", "ukraine", "europe", "germany", "france", "italy", "netherlands"],
    frontlineSubjects: ["russia", "ukraine", "europe"],
    defaultIssueId: "russia-ukraine",
  },
  "GBPUSD=X": {
    id: "fx-gbp",
    whyKo: "영국 전력·달러",
    whyEn: "UK power and the dollar",
    power: true,
    macro: true,
    dispatchBadges: ["OFAC", "UN"],
    defaultIssueId: null,
  },
  "ILS=X": {
    id: "fx-ils",
    whyKo: "중동 전선·제재",
    whyEn: "Middle East front lines and sanctions",
    chokepoints: ["hormuz", "iran", "bab-el-mandeb", "yemen", "houthi", "red-sea"],
    macro: true,
    dispatchBadges: ["OFAC", "UN", "DoD"],
    dispatchRegions: ["israel", "iran", "lebanon", "yemen", "houthi", "gaza", "palestine"],
    frontlineSubjects: ["israel", "iran", "gaza", "palestine", "hamas", "lebanon", "hezbollah", "yemen", "houthi"],
    defaultIssueId: "iran-hormuz",
  },
};

for (const symbol of DEFENSE_SYMBOLS) {
  PROFILES[symbol] = {
    id: "defense",
    whyKo: "방산 수주·지정학",
    whyEn: "defense orders and geopolitics",
    dispatchBadges: ["DoD", "DSCA", "UN", "IAEA"],
    // 미 동맹국 핵 임계 감시 대상(한국·일본·폴란드·독일·사우디·대만)과 북한·이란 문서도 방산 자산에 닿는다
    dispatchRegions: ["south-korea", "japan", "poland", "germany", "saudi", "taiwan", "north-korea", "iran"],
    frontlineSubjects: ["*"],
    // 한국 방산(한화에어로·KAI)은 북핵 사안, 미국·글로벌 방산은 동맹국 핵 임계 사안으로 이어 연다
    defaultIssueId:
      symbol === "012450.KS" || symbol === "047810.KS" ? "dprk-nuclear" : "allied-nuclear",
  };
}

/**
 * 반도체 — 대만해협·수출통제에 바로 닿는 자산.
 * 기존 PROFILES는 원자재·환율·방산만 덮어서 TSM·NVDA가 «other»(전방위 거시)로 떨어졌다.
 * 개별 자산 Flash·물리 신호 자산 연결에서 대만해협 이상이 TSMC·반도체로 바로 이어지게 표를 채운다.
 * (사실 경계: 반도체 공급망의 구조적 노출이지, 어떤 사건이 주가를 움직였다는 인과는 아니다.)
 */
const SEMIS_SYMBOLS = ["TSM", "NVDA", "SMH", "ASML"] as const;
const KOREA_SEMIS_SYMBOLS = ["005930.KS", "000660.KS"] as const;

for (const symbol of SEMIS_SYMBOLS) {
  PROFILES[symbol] = {
    id: "semis",
    whyKo: "대만해협·반도체 공급망",
    whyEn: "Taiwan Strait and semiconductor supply chain",
    chokepoints: ["taiwan-strait", "taiwan", "china"],
    dispatchBadges: ["BIS"],
    dispatchRegions: ["china", "taiwan"],
    frontlineSubjects: ["china", "taiwan"],
    defaultIssueId: "taiwan-strait",
  };
}

for (const symbol of KOREA_SEMIS_SYMBOLS) {
  PROFILES[symbol] = {
    id: "semis",
    whyKo: "반도체 공급망·수출통제",
    whyEn: "semiconductor supply chain and export controls",
    chokepoints: ["taiwan-strait", "taiwan", "china"],
    dispatchBadges: ["BIS"],
    dispatchRegions: ["china", "taiwan", "south-korea", "north-korea"],
    frontlineSubjects: ["china", "taiwan", "north-korea", "south-korea"],
    defaultIssueId: "taiwan-strait",
  };
}

PROFILES["^TWII"] = {
  id: "semis",
  whyKo: "대만해협·반도체",
  whyEn: "Taiwan Strait and semiconductors",
  chokepoints: ["taiwan-strait", "taiwan", "china"],
  dispatchBadges: ["BIS"],
  dispatchRegions: ["china", "taiwan"],
  frontlineSubjects: ["china", "taiwan"],
  defaultIssueId: "taiwan-strait",
};

PROFILES["^KS11"] = {
  id: "index",
  whyKo: "한반도 리스크·수출통제",
  whyEn: "Korean Peninsula risk and export controls",
  chokepoints: ["taiwan-strait", "taiwan", "china"],
  dispatchBadges: ["BIS", "UN", "OFAC"],
  dispatchRegions: ["north-korea", "south-korea", "china", "taiwan"],
  frontlineSubjects: ["north-korea", "south-korea", "china", "taiwan"],
  defaultIssueId: "dprk-nuclear",
};

/**
 * 개별 자산 Flash와 물리 신호의 «참고 노출 자산»이 보는 심볼 목록.
 * 모두 `/api/stock-tickers`가 이미 받아 오는 무료 시세다(추가 유료 API 0원).
 */
export const ASSET_LINK_WATCHLIST: readonly string[] = [
  "CL=F",
  "BZ=F",
  "HO=F",
  "RB=F",
  "NG=F",
  "^OVX",
  "GC=F",
  "SI=F",
  "HG=F",
  "PL=F",
  "PA=F",
  "^GVZ",
  "ZW=F",
  "ZC=F",
  "ZS=F",
  ...SEMIS_SYMBOLS,
  ...KOREA_SEMIS_SYMBOLS,
  ...DEFENSE_SYMBOLS,
  "DX-Y.NYB",
  "JPY=X",
  "CHF=X",
  "KRW=X",
  "CNY=X",
  "TWD=X",
  "AUDUSD=X",
  "EURUSD=X",
  "GBPUSD=X",
  "ILS=X",
  "^TWII",
  "^KS11",
  "^VIX",
];

export type DirectAssetLink = {
  symbol: string;
  whyKo: string;
  whyEn: string;
  /** 어느 규칙으로 걸렸나 — 테스트·화면이 근거를 밝히는 데 쓴다 */
  via: "power" | "gas" | "chokepoint" | "region" | "frontline";
};

/**
 * 지역·주체 id에 «구조적으로 직접 닿는» 자산만 고른다 — 물리 신호 Flash의 참고 노출 자산.
 *
 * assetSignalLink의 자산 프로필(chokepoints·dispatchRegions·frontlineSubjects·power·gas)만 본다.
 * `frontlineSubjects: ["*"]`(금·변동성·방산처럼 어떤 전선에도 걸리는 묶음)는 지역 매칭에서 제외한다 —
 * 아무 지역에나 금·방산을 갖다 붙이면 팩트가 왜곡된다.
 * 전력망 신호처럼 `kinds: ["power"]`를 넘기면 profile.power가 참인 자산(천연가스·유로·파운드)만 본다.
 * 뚜렷한 연결이 없으면 빈 배열이다 — 자산 칩을 지어내지 않는다.
 */
export function assetsLinkedToSubjects(
  subjects: readonly string[],
  options: {
    kinds?: readonly string[];
    classes?: readonly AssetClassId[];
    symbols?: readonly string[];
    max?: number;
  } = {},
): DirectAssetLink[] {
  const wanted = new Set(subjects.map((s) => s.trim()).filter(Boolean));
  if (wanted.size === 0) return [];
  const symbols = options.symbols ?? ASSET_LINK_WATCHLIST;
  const kinds = options.kinds ? new Set(options.kinds) : null;
  const classes = options.classes ? new Set(options.classes) : null;
  const byClass = new Map<AssetClassId, DirectAssetLink[]>();
  for (const symbol of symbols) {
    const profile = assetProfileFor(symbol);
    if (classes && !classes.has(profile.id)) continue;
    let via: DirectAssetLink["via"] | null = null;
    if (kinds?.has("power") && profile.power) via = "power";
    else if (kinds?.has("energy") && profile.gas) via = "gas";
    else if (profile.chokepoints?.some((id) => wanted.has(id))) via = "chokepoint";
    else if (profile.dispatchRegions?.some((id) => wanted.has(id))) via = "region";
    else if (
      profile.frontlineSubjects &&
      !profile.frontlineSubjects.includes("*") &&
      profile.frontlineSubjects.some((id) => wanted.has(id))
    ) {
      via = "frontline";
    }
    if (!via) continue;
    const bucket = byClass.get(profile.id) ?? [];
    bucket.push({ symbol, whyKo: profile.whyKo, whyEn: profile.whyEn, via });
    byClass.set(profile.id, bucket);
  }
  // 자산 묶음(class)을 번갈아 내보낸다 — 반도체 지역이면 반도체만, 산유국이면 원유만 쏠리지 않게.
  const classOrder: AssetClassId[] = [
    "oil",
    "gas",
    "semis",
    "defense",
    "grains",
    "metals",
    "copper",
    "fx-krw",
    "fx-china",
    "fx-eur",
    "fx-gbp",
    "fx-usd",
    "fx-ils",
    "index",
    "vol-oil",
    "vol-gold",
    "vol-broad",
    "rates",
    "other",
  ];
  const buckets = classOrder.map((id) => byClass.get(id) ?? []).filter((list) => list.length > 0);
  const out: DirectAssetLink[] = [];
  for (let round = 0; out.length < (options.max ?? Number.POSITIVE_INFINITY); round += 1) {
    let added = false;
    for (const bucket of buckets) {
      const link = bucket[round];
      if (!link) continue;
      out.push(link);
      added = true;
      if (out.length >= (options.max ?? Number.POSITIVE_INFINITY)) break;
    }
    if (!added) break;
  }
  return out;
}

export function assetProfileFor(symbol: string): AssetProfile {
  const hit = PROFILES[symbol];
  if (hit) return hit;
  return { id: "other", whyKo: "지정학·거시", whyEn: "geopolitics and macro", macro: true, frontlineSubjects: ["*"], defaultIssueId: null };
}

/** 신호 하나가 이 자산에 바로 닿는가 */
export function signalMatchesAsset(profile: AssetProfile, sig: LeadLagSignal): boolean {
  switch (sig.kind) {
    case "chokepoint":
      return Boolean(profile.chokepoints && sig.subjects.some((id) => profile.chokepoints!.includes(id)));
    case "energy":
      return Boolean(profile.gas);
    case "power":
      return Boolean(profile.power);
    case "macro":
      return Boolean(profile.macro);
    case "treasury":
      return Boolean(profile.treasury);
    case "dispatch": {
      if (sig.badge && profile.dispatchBadges?.includes(sig.badge)) return true;
      const regions = profile.dispatchRegions ?? [];
      return sig.subjects.some((id) => regions.includes(id));
    }
    case "frontline": {
      const subjects = profile.frontlineSubjects;
      if (!subjects) return false;
      if (subjects.includes("*")) return true;
      return sig.subjects.some((id) => subjects.includes(id));
    }
    default:
      return false;
  }
}

/** 공식 문서 한 건이 이 자산에 바로 닿는가 — 차트 촉발 마커가 같은 규칙을 쓴다 */
export function recordMatchesAsset(
  symbol: string,
  record: { badge: string; subjects: readonly string[] },
): boolean {
  const profile = assetProfileFor(symbol);
  if (record.badge && profile.dispatchBadges?.includes(record.badge)) return true;
  const regions = profile.dispatchRegions ?? [];
  return record.subjects.some((id) => regions.includes(id));
}

/** 속보 글 하나가 이 자산에 닿는 격화 사안인가 — 차트 촉발 마커가 같은 규칙을 쓴다 */
export function newsMatchesAsset(symbol: string, text: string): boolean {
  if (!text.trim()) return false;
  const ids = matchKeywordIds(text);
  const subjects = ids.filter((id) => isSubjectId(id));
  const actions = ids.filter((id) => ESCALATION_ACTIONS.has(id));
  if (actions.length === 0) return false;
  const profile = assetProfileFor(symbol);
  if (!profile.frontlineSubjects) return false;
  if (profile.frontlineSubjects.includes("*")) return true;
  return subjects.some((id) => profile.frontlineSubjects!.includes(id));
}

export function signalsForAsset(
  symbol: string,
  signals: readonly LeadLagSignal[],
  max = 3,
): LeadLagSignal[] {
  if (max <= 0) return [];
  const profile = assetProfileFor(symbol);
  return signals
    .filter((sig) => signalMatchesAsset(profile, sig))
    .slice()
    .sort((a, b) => b.weight - a.weight || (b.at ?? 0) - (a.at ?? 0))
    .slice(0, max);
}

/* ───────────────────────── 심층 보고서 장기 사안 연결 ───────────────────────── */

/** 장기 사안(issues/registry.ts) id별로 이어 볼 핵심어 */
export const ISSUE_TAGS: Readonly<Record<string, readonly string[]>> = {
  "russia-ukraine": ["russia", "ukraine", "black-sea", "donbas", "crimea", "putin", "zelensky", "belarus"],
  "iran-hormuz": ["iran", "hormuz", "khamenei", "pezeshkian", "araghchi", "tehran"],
  "taiwan-strait": ["taiwan", "taiwan-strait", "china", "xi-jinping"],
  "dprk-nuclear": ["north-korea", "south-korea"],
  "red-sea": ["red-sea", "yemen", "houthi", "bab-el-mandeb", "suez"],
  gaza: ["gaza", "israel", "hamas", "palestine", "lebanon", "hezbollah", "netanyahu"],
  "south-china-sea": ["south-china-sea", "philippines"],
  "india-pakistan": ["india", "pakistan", "kashmir"],
  venezuela: ["venezuela", "maduro", "guyana"],
};

export type AssetDeepReportTarget = { kind: "issue"; id: string } | null;

/**
 * 자산 상세 카드의 「심층 보고서 열기 →」가 여는 장기 사안.
 * 자산에 걸린 신호의 주체를 먼저 보고, 없으면 자산 묶음의 기본 사안을 연다. 어느 쪽도 없으면 null(목록).
 */
export function deepReportTargetForAsset(
  symbol: string,
  signals: readonly LeadLagSignal[],
): AssetDeepReportTarget {
  for (const sig of signalsForAsset(symbol, signals, 4)) {
    const ids = [...sig.subjects, ...sig.tags];
    for (const [issueId, tags] of Object.entries(ISSUE_TAGS)) {
      if (ids.some((id) => tags.includes(id))) return { kind: "issue", id: issueId };
    }
  }
  const fallback = assetProfileFor(symbol).defaultIssueId;
  return fallback ? { kind: "issue", id: fallback } : null;
}

/* ───────────────────────── 자산 인사이트 ───────────────────────── */

export type AssetLeadLag = {
  symbol: string;
  signals: LeadLagSignal[];
  count: number;
  /** 신호의 사실과 그날 등락률을 나란히 놓은 문장 */
  insight: string;
  /** 짧은 배지 — 「선행신호 2건 · -0.85%」 */
  badge: string;
};

const HANGUL_FIRST = 0xac00;
const HANGUL_LAST = 0xd7a3;

/** 받침이 있으면 은, 없으면 는 — 마지막 글자가 한글이 아니면 은으로 둔다 */
export function topicParticleKo(word: string): string {
  const text = word.trim();
  if (!text) return "은";
  const code = text.charCodeAt(text.length - 1);
  if (code < HANGUL_FIRST || code > HANGUL_LAST) return "은";
  return (code - HANGUL_FIRST) % 28 > 0 ? "은" : "는";
}

function signedPercent(value: number): string {
  const body = Math.abs(value).toFixed(2);
  if (value > 0) return `+${body}%`;
  if (value < 0) return `−${body}%`;
  return "0.00%";
}

export function evaluateAssetLeadLag(
  symbol: string,
  ticker: Pick<StockTickerItem, "price" | "changePercent"> | null | undefined,
  signals: readonly LeadLagSignal[],
  lang: LeadLagLang,
): AssetLeadLag | null {
  const matched = signalsForAsset(symbol, signals, 3);
  if (matched.length === 0) return null;
  const en = lang === "en";
  const profile = assetProfileFor(symbol);
  const name = tickerDisplayName(symbol, lang === "en" ? "en" : "ko");
  const primary = matched[0]!;
  const more =
    matched.length > 1
      ? en
        ? `${matched.length - 1} more matched signal${matched.length - 1 === 1 ? "" : "s"}. `
        : `걸린 선행신호는 모두 ${matched.length}건입니다. `
      : "";
  const change = ticker && typeof ticker.changePercent === "number" && Number.isFinite(ticker.changePercent)
    ? ticker.changePercent
    : null;
  const quantity = formatTickerPrice(
    ticker && typeof ticker.price === "number" && Number.isFinite(ticker.price) ? ticker.price : null,
  );

  let moveSentence: string;
  if (change === null) {
    moveSentence = en
      ? `No prior-close change is available for ${name}.`
      : `${name}${topicParticleKo(name)} 전일 등락률 자료가 없습니다.`;
  } else if (en) {
    moveSentence = `${name}, directly exposed to ${profile.whyEn}, is ${signedPercent(change)} versus the prior close${quantity === "—" ? "" : ` at ${quantity}`}.`;
  } else {
    moveSentence = `${profile.whyKo}에 바로 닿는 ${name}${topicParticleKo(name)} 전일 대비 ${signedPercent(change)}${quantity === "—" ? "" : `(${quantity})`}입니다.`;
  }

  return {
    symbol,
    signals: matched,
    count: matched.length,
    insight: `${primary.statement} ${more}${moveSentence}`,
    badge: en
      ? `${matched.length} lead signal${matched.length === 1 ? "" : "s"}${change === null ? "" : ` · ${signedPercent(change)}`}`
      : `선행신호 ${matched.length}건${change === null ? "" : ` · ${signedPercent(change)}`}`,
  };
}
