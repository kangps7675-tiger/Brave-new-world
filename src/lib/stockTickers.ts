import {
  theaterAssetNote,
  theaterAssetSymbols,
  type TheaterMarketFilter,
} from "@/lib/theaterAssets";
import type { LabelLanguage } from "@/lib/layerPrefs";

export type { TheaterMarketFilter } from "@/lib/theaterAssets";
export {
  THEATER_ASSETS,
  theaterAssetNote,
  theaterAssetSymbols,
  theaterPrimarySymbols,
  yahooQuoteUrl,
  tradingViewSymbolUrl,
} from "@/lib/theaterAssets";

export type StockTickerSymbol = {
  symbol: string;
  label: string;
};

export type StockTickerItem = {
  symbol: string;
  label: string;
  price: number | null;
  /**
   * 실제 시가총액(달러) — Yahoo `quote.marketCap`을 그대로 옮긴 값. 주식이 아니거나
   * 응답에 없으면 null(0으로 채우지 않는다 — 「시총 미확인」).
   */
  marketCap?: number | null;
  /**
   * 전 영업일(또는 직전 관측) 대비 등락 %.
   * Yahoo·FRED·해운 프록시 모두 같은 기준 — 장중 순간 변동이 아님.
   */
  changePercent: number | null;
  /** 등락 기준 — 항상 전일(직전 관측) 대비 */
  changeBasis?: "prev-day";
  /** 마지막 값의 날짜 YYYY-MM-DD (Yahoo 시세 시각·Databento 봉·FRED 관측일). 모르면 null */
  asOf?: string | null;
  /** 이 값을 어디서 받았나 — 화면 출처 표기와 묵은 값 판정에 쓴다 */
  quoteSource?: "yahoo" | "databento" | "fred";
  /** Yahoo `marketState` 원문 — REGULAR · PRE · POST · CLOSED. 모르면 없음 */
  marketState?: string | null;
  /** Yahoo `exchangeDataDelayedBy` — 지연 분(0 = 지연 없음). 모르면 없음 */
  exchangeDataDelayedBy?: number | null;
  /** 마지막 체결(프리·애프터마켓이면 그 체결) 시각 ISO 8601. 모르면 null */
  quoteTime?: string | null;
  /**
   * 마지막 값이 너무 오래돼 「전일 대비」로 보일 수 없다(`quoteFreshness.ts`).
   * true면 서버가 `changePercent`를 비워 보낸다. 화면은 등락률 대신 `asOf` 기준일을 적는다.
   */
  stale?: boolean;
  /** 최근 일봉 종가 — 전일대비 추세 스파크라인 */
  sparkline: number[];
  /**
   * 1개월 전 종가 대비 % — 일봉 이력에서 계산(핵심 기업 주식 장기 추세 필터).
   * 이력이 1개월까지 닿지 않으면 null — 숫자를 지어내지 않는다.
   */
  change1mPercent?: number | null;
  /** 3개월 전 종가 대비 % — 일봉 이력에서 계산. 이력이 모자라면 null */
  change3mPercent?: number | null;
  /**
   * 스파크라인 점의 시각(epoch ms) — `sparkline`과 같은 순서·길이.
   * 소스가 시각을 주지 않으면 없거나 빈 배열이다. 속보 시점 핀은 이 값이 있어야만 찍는다.
   */
  sparklineAt?: number[];
};

/** 특정 사건(뉴스) 발생 시점 대비 지금까지의 가격 변동 — "사건-종목 연결" 카드용 */
export type MarketReactionItem = {
  symbol: string;
  priceAt: number | null;
  priceNow: number | null;
  changePercentSinceEvent: number | null;
  /** 벤치마크(S&P500) 동일구간 변동을 뺀 초과 변동 — 시장 전체 흐름과 사건 반응을 분리 */
  excessChangePercent?: number | null;
  /** 평소 일간 변동폭(σ) 대비 몇 배로 움직였나 — 판정의 핵심 수치 */
  sigma?: number | null;
};

/**
 * 사건이 시장에 영향을 줬는지에 대한 판정.
 * - impact: 2σ 이상 — 뚜렷한 반응
 * - mild: 1~2σ — 약한 반응
 * - none: 1σ 미만 — 평소 변동 범위(= 영향 없음)
 * - pending: 장 마감·데이터 부족으로 아직 판정 불가
 */
export type MarketReactionVerdict = "impact" | "mild" | "none" | "pending";

/** 이 값 이상이면 "뚜렷한 반응" — 알림 푸시 임계값이기도 하다 */
export const REACTION_IMPACT_SIGMA = 2;
export const REACTION_MILD_SIGMA = 1;

export function verdictFromSigma(
  sigma: number | null | undefined,
  marketOpen: boolean,
): MarketReactionVerdict {
  if (sigma == null || !Number.isFinite(sigma)) return "pending";
  // 장이 닫혀 있는데 거의 안 움직인 건 "영향 없음"이 아니라 "아직 모름"
  if (!marketOpen && Math.abs(sigma) < REACTION_MILD_SIGMA) return "pending";
  const abs = Math.abs(sigma);
  if (abs >= REACTION_IMPACT_SIGMA) return "impact";
  if (abs >= REACTION_MILD_SIGMA) return "mild";
  return "none";
}

export function verdictLabel(verdict: MarketReactionVerdict, ko: boolean): string {
  if (verdict === "impact") return ko ? "시장 반응 확인됨" : "Market reacted";
  if (verdict === "mild") return ko ? "약한 반응" : "Mild reaction";
  if (verdict === "none") return ko ? "시장은 반응하지 않음" : "No market reaction";
  return ko ? "판정 대기 (장 마감)" : "Pending (market closed)";
}

/**
 * Yahoo 심볼 → 사람이 읽는 이름 (CL=F → WTI 원유 등).
 * UI는 심볼 대신 이 이름을 쓰고, 심볼은 title/링크에만 둡니다.
 */
export const TICKER_DISPLAY_NAMES: Record<string, { ko: string; en: string }> = {
  "^VIX": { ko: "VIX 공포지수", en: "VIX Fear Index" },
  "^VXN": { ko: "나스닥100 옵션 변동성", en: "Nasdaq 100 Volatility (VXN)" },
  "^OVX": { ko: "원유 옵션 변동성", en: "Crude Oil Volatility (OVX)" },
  "^GVZ": { ko: "금 옵션 변동성", en: "Gold Volatility (GVZ)" },
  "^SKEW": { ko: "CBOE 꼬리위험 스큐", en: "CBOE SKEW Index" },
  "^VIX3M": { ko: "3개월 변동성 지수 (VIX3M)", en: "CBOE 3-Month Volatility (VIX3M)" },
  "CL=F": { ko: "WTI 원유", en: "WTI crude" },
  "BZ=F": { ko: "브렌트유 선물", en: "Brent Crude" },
  "NG=F": { ko: "천연가스 선물", en: "Natural Gas" },
  "HO=F": { ko: "난방유 선물", en: "Heating Oil Futures" },
  "RB=F": { ko: "가솔린 선물", en: "Gasoline (RBOB) Futures" },
  "ZW=F": { ko: "밀 선물", en: "Wheat Futures" },
  "ZC=F": { ko: "옥수수 선물", en: "Corn Futures" },
  "ZS=F": { ko: "대두 선물", en: "Soybean Futures" },
  "GC=F": { ko: "금 선물", en: "Gold Futures" },
  "SI=F": { ko: "은 선물", en: "Silver Futures" },
  "HG=F": { ko: "구리 선물", en: "Copper Futures" },
  "PL=F": { ko: "백금 선물", en: "Platinum Futures" },
  "PA=F": { ko: "팔라듐 선물", en: "Palladium Futures" },
  "ES=F": { ko: "S&P 500 선물", en: "S&P 500 Futures" },
  "NQ=F": { ko: "나스닥 100 선물", en: "Nasdaq 100 Futures" },
  "YM=F": { ko: "다우 선물", en: "Dow Futures" },
  "RTY=F": { ko: "러셀 2000 선물", en: "Russell 2000 Futures" },
  "ZB=F": { ko: "미 국채 30년 선물", en: "US 30Y Treasury Futures" },
  "ZN=F": { ko: "미 국채 10년 선물", en: "US 10Y Treasury Futures" },
  SMH: { ko: "반도체 ETF (SMH)", en: "Semiconductor ETF (SMH)" },
  "^SOX": { ko: "필라델피아 반도체지수", en: "PHLX Semiconductor Index" },
  TSM: { ko: "TSMC ADR", en: "TSMC ADR" },
  NVDA: { ko: "엔비디아", en: "NVIDIA" },
  ASML: { ko: "ASML", en: "ASML" },
  XLE: { ko: "에너지 섹터 ETF", en: "Energy Select ETF" },
  ITA: { ko: "방산 ETF (ITA)", en: "Aerospace & Defense ETF" },
  AAPL: { ko: "애플", en: "Apple" },
  MSFT: { ko: "마이크로소프트", en: "Microsoft" },
  GOOGL: { ko: "알파벳", en: "Alphabet" },
  AMZN: { ko: "아마존", en: "Amazon" },
  META: { ko: "메타", en: "Meta" },
  JPM: { ko: "JP모건", en: "JPMorgan" },
  XOM: { ko: "엑슨모빌", en: "ExxonMobil" },
  CVX: { ko: "셰브론", en: "Chevron" },
  SHEL: { ko: "셸", en: "Shell" },
  TTE: { ko: "토탈에너지스", en: "TotalEnergies" },
  SLB: { ko: "SLB (유전 서비스)", en: "SLB (oilfield services)" },
  HAL: { ko: "핼리버튼 (유전 서비스)", en: "Halliburton (oilfield services)" },
  FRO: { ko: "프론트라인 (탱커)", en: "Frontline (tankers)" },
  ZIM: { ko: "짐 통합해운", en: "ZIM Integrated" },
  STNG: { ko: "스콜피오 탱커스", en: "Scorpio Tankers" },
  "MAERSK-B.CO": { ko: "머스크 (컨테이너)", en: "A.P. Moller-Maersk (containers)" },
  "HLAG.DE": { ko: "하팍로이드 (컨테이너)", en: "Hapag-Lloyd (containers)" },
  DAL: { ko: "델타항공", en: "Delta Air Lines" },
  UAL: { ko: "유나이티드항공", en: "United Airlines" },
  LUV: { ko: "사우스웨스트항공", en: "Southwest Airlines" },
  JETS: { ko: "항공 ETF (JETS)", en: "Airlines ETF (JETS)" },
  LMT: { ko: "록히드마틴", en: "Lockheed Martin" },
  RTX: { ko: "RTX", en: "RTX" },
  NOC: { ko: "노스럽 그러먼", en: "Northrop Grumman" },
  GD: { ko: "제너럴 다이내믹스", en: "General Dynamics" },
  LHX: { ko: "L3해리스", en: "L3Harris" },
  AVAV: { ko: "에어로바이런먼트", en: "AeroVironment" },
  KTOS: { ko: "크라토스 디펜스", en: "Kratos Defense" },
  PLTR: { ko: "팔란티어", en: "Palantir" },
  RKLB: { ko: "로켓랩", en: "Rocket Lab" },
  CRWD: { ko: "크라우드스트라이크", en: "CrowdStrike" },
  PANW: { ko: "팔로알토 네트웍스", en: "Palo Alto Networks" },
  CCJ: { ko: "카메코", en: "Cameco" },
  URA: { ko: "Global X 우라늄 ETF", en: "Global X Uranium ETF" },
  MP: { ko: "MP 머티리얼즈", en: "MP Materials" },
  REMX: { ko: "희토류·전략금속 ETF (REMX)", en: "VanEck Rare Earth & Strategic Metals ETF (REMX)" },
  MOS: { ko: "모자이크 (비료)", en: "Mosaic (fertilizer)" },
  NTR: { ko: "뉴트리엔 (비료)", en: "Nutrien (fertilizer)" },
  BA: { ko: "보잉", en: "Boeing" },
  ESLT: { ko: "엘빗 시스템즈", en: "Elbit Systems" },
  "7011.T": { ko: "미쓰비시중공업", en: "Mitsubishi Heavy Industries" },
  "HO.PA": { ko: "탈레스", en: "Thales" },
  "SAAB-B.ST": { ko: "사브", en: "Saab" },
  "LDO.MI": { ko: "레오나르도", en: "Leonardo" },
  "079550.KS": { ko: "LIG넥스원", en: "LIG Nex1" },
  "064350.KS": { ko: "현대로템", en: "Hyundai Rotem" },
  "012450.KS": { ko: "한화에어로스페이스", en: "Hanwha Aerospace" },
  "047810.KS": { ko: "한국항공우주", en: "Korea Aerospace (KAI)" },
  "005930.KS": { ko: "삼성전자", en: "Samsung Electronics" },
  "000660.KS": { ko: "SK하이닉스", en: "SK hynix" },
  // 국책·전략 투자 동일 산업군 참고 상장사 — 반도체 (나머지 참고 종목은 아래 카탈로그에 이미 있다)
  INTC: { ko: "인텔", en: "Intel" },
  "BTC-USD": { ko: "비트코인", en: "Bitcoin" },
  "ETH-USD": { ko: "이더리움", en: "Ethereum" },
  "DX-Y.NYB": { ko: "달러 인덱스", en: "US Dollar Index" },
  "KRW=X": { ko: "원/달러 환율", en: "USD/KRW" },
  "JPY=X": { ko: "엔/달러 환율", en: "USD/JPY" },
  "CNY=X": { ko: "위안/달러 환율", en: "USD/CNY" },
  "EURUSD=X": { ko: "유로/달러", en: "EUR/USD" },
  "GBPUSD=X": { ko: "파운드/달러", en: "GBP/USD" },
  "CHF=X": { ko: "달러/스위스프랑", en: "USD/CHF" },
  "AUDUSD=X": { ko: "호주달러/달러", en: "AUD/USD" },
  "TWD=X": { ko: "달러/대만달러", en: "USD/TWD" },
  "ILS=X": { ko: "달러/셰켈", en: "USD/ILS" },
  "TRY=X": { ko: "달러/리라", en: "USD/TRY" },
  "INR=X": { ko: "달러/인도 루피", en: "USD/INR" },
  "SAR=X": { ko: "달러/사우디 리얄", en: "USD/SAR" },
  "MXN=X": { ko: "달러/멕시코 페소", en: "USD/MXN" },
  TLT: { ko: "미 국채 20년+ ETF (TLT)", en: "iShares 20+ Year Treasury Bond ETF" },
  TIP: { ko: "미 물가연동채 ETF (TIP)", en: "iShares TIPS Bond ETF" },
  HYG: { ko: "미 하이일드 회사채 ETF (HYG)", en: "iShares iBoxx High Yield Corporate Bond ETF" },
  LQD: { ko: "미 투자등급 회사채 ETF (LQD)", en: "iShares iBoxx Investment Grade Corporate Bond ETF (LQD)" },
  EMB: { ko: "신흥국 달러채 ETF (EMB)", en: "iShares JPM USD Emerging Markets Bond ETF (EMB)" },
  KRE: { ko: "미 지역은행 ETF (KRE)", en: "SPDR S&P Regional Banking ETF" },
  GS: { ko: "골드만삭스", en: "Goldman Sachs" },
  BABA: { ko: "알리바바", en: "Alibaba" },
  BIDU: { ko: "바이두", en: "Baidu" },
  "0700.HK": { ko: "텐센트", en: "Tencent" },
  "0981.HK": { ko: "SMIC (반도체 파운드리)", en: "SMIC (semiconductor foundry)" },
  "1211.HK": { ko: "BYD (전기차·배터리)", en: "BYD (EV & battery)" },
  "0883.HK": { ko: "CNOOC (중국해양석유)", en: "CNOOC" },
  FXI: { ko: "중국 대형주 ETF (FXI)", en: "iShares China Large-Cap ETF" },
  CEG: { ko: "컨스텔레이션 에너지", en: "Constellation Energy" },
  VST: { ko: "비스트라", en: "Vistra" },
  SMR: { ko: "뉴스케일 파워", en: "NuScale Power" },
  BWXT: { ko: "BWX 테크놀로지스", en: "BWX Technologies" },
  HII: { ko: "헌팅턴 잉걸스", en: "Huntington Ingalls" },
  "329180.KS": { ko: "HD현대중공업", en: "HD Hyundai Heavy Industries" },
  "042660.KS": { ko: "한화오션", en: "Hanwha Ocean" },
  GEV: { ko: "GE 버노바", en: "GE Vernova" },
  ETN: { ko: "이튼", en: "Eaton" },
  PWR: { ko: "콴타 서비스", en: "Quanta Services" },
  VRT: { ko: "버티브", en: "Vertiv" },
  "RHM.DE": { ko: "라인메탈", en: "Rheinmetall" },
  "BA.L": { ko: "BAE 시스템스", en: "BAE Systems" },
  LRCX: { ko: "램 리서치", en: "Lam Research" },
  AMAT: { ko: "어플라이드 머티어리얼즈", en: "Applied Materials" },
  KLAC: { ko: "KLA (반도체 장비)", en: "KLA (semiconductor equipment)" },
  "8035.T": { ko: "도쿄일렉트론", en: "Tokyo Electron" },
  LNG: { ko: "셰니어 에너지", en: "Cheniere Energy" },
  ALB: { ko: "앨버말", en: "Albemarle" },
  FCX: { ko: "프리포트 맥모란", en: "Freeport-McMoRan" },
  IRDM: { ko: "이리듐 커뮤니케이션스", en: "Iridium Communications" },
  CIEN: { ko: "시에나", en: "Ciena" },
  "^IRX": { ko: "미 단기금리 (13주)", en: "US 13W T-bill" },
  "2YY=F": { ko: "미 2년물 금리(선물)", en: "US 2Y Yield (futures)" },
  "^FVX": { ko: "미 5년물 금리", en: "US 5Y Yield" },
  "^TNX": { ko: "미 10년물 금리", en: "US 10Y Yield" },
  "^TYX": { ko: "미 30년물 금리", en: "US 30Y Yield" },
  FEDFUNDS: { ko: "미 연준 기준금리(실효)", en: "Fed funds (effective)" },
  "^GSPC": { ko: "S&P 500", en: "S&P 500" },
  "^IXIC": { ko: "나스닥", en: "Nasdaq Composite" },
  "^DJI": { ko: "다우존스", en: "Dow Jones" },
  "^RUT": { ko: "러셀 2000", en: "Russell 2000" },
  "^N225": { ko: "니케이 225", en: "Nikkei 225" },
  "^KS11": { ko: "코스피", en: "KOSPI" },
  "^KQ11": { ko: "코스닥", en: "KOSDAQ" },
  "^HSI": { ko: "항셍지수", en: "Hang Seng" },
  "000001.SS": { ko: "상하이종합", en: "Shanghai Composite" },
  "^TWII": { ko: "대만 가권", en: "Taiwan Weighted" },
  "^NSEI": { ko: "니프티 50", en: "Nifty 50" },
  "^AXJO": { ko: "호주 ASX 200", en: "ASX 200" },
  "^FTSE": { ko: "FTSE 100", en: "FTSE 100" },
  "^GDAXI": { ko: "DAX", en: "DAX" },
  "^FCHI": { ko: "CAC 40", en: "CAC 40" },
  "^STOXX50E": { ko: "유로 STOXX 50", en: "Euro Stoxx 50" },
  "^BVSP": { ko: "브라질 보베스파", en: "Bovespa" },
  BDRY: { ko: "건화물 운임 ETF", en: "Dry Bulk Shipping ETF" },
  /** LME·COMEX 모두 야후에서 직접 조회 가능한 니켈 선물(=F) 심볼이 없다 — Sprott 니켈 광산주 ETF를 대리지표로 사용. 인도네시아 니켈 채굴사(PT Antam·Nickel Industries·PT Merdeka Battery Materials)를 상당 비중 보유. */
  NIKL: { ko: "니켈 광산주 ETF (NIKL)", en: "Nickel Miners ETF (NIKL)" },
};

/**
 * Yahoo Finance — 가격 폴링 소스 (API 키 없음).
 * 등락%는 전 영업일 종가 대비로 통일. 원자재·달러는 FRED가 있으면 일간 관측으로 보완.
 * label은 영문 짧은 표기(API 기본값). UI는 tickerDisplayName() 사용.
 * @see `/api/stock-tickers` · `yahoo-finance2` · `fred.ts`
 */
export const STOCK_TICKER_SYMBOLS: StockTickerSymbol[] = [
  { symbol: "^VIX", label: "VIX Fear Index" },
  { symbol: "^VXN", label: "Nasdaq 100 Volatility (VXN)" },
  { symbol: "^OVX", label: "Crude Oil Volatility (OVX)" },
  { symbol: "^GVZ", label: "Gold Volatility (GVZ)" },
  { symbol: "^SKEW", label: "CBOE SKEW Index" },
  { symbol: "^VIX3M", label: "CBOE 3-Month Volatility (VIX3M)" },
  { symbol: "CL=F", label: "WTI crude" },
  { symbol: "BZ=F", label: "Brent Crude" },
  { symbol: "NG=F", label: "Natural Gas" },
  { symbol: "HO=F", label: "Heating Oil Futures" },
  { symbol: "RB=F", label: "Gasoline (RBOB) Futures" },
  { symbol: "ZW=F", label: "Wheat Futures" },
  { symbol: "ZC=F", label: "Corn Futures" },
  { symbol: "ZS=F", label: "Soybean Futures" },
  { symbol: "GC=F", label: "Gold Futures" },
  { symbol: "SI=F", label: "Silver Futures" },
  { symbol: "HG=F", label: "Copper Futures" },
  { symbol: "PL=F", label: "Platinum Futures" },
  { symbol: "PA=F", label: "Palladium Futures" },
  { symbol: "ES=F", label: "S&P 500 Futures" },
  { symbol: "NQ=F", label: "Nasdaq 100 Futures" },
  { symbol: "YM=F", label: "Dow Futures" },
  { symbol: "RTY=F", label: "Russell 2000 Futures" },
  { symbol: "ZB=F", label: "US 30Y Treasury Futures" },
  { symbol: "ZN=F", label: "US 10Y Treasury Futures" },
  { symbol: "SMH", label: "VanEck Semiconductor ETF" },
  { symbol: "^SOX", label: "PHLX Semiconductor Index" },
  { symbol: "TSM", label: "TSMC ADR" },
  { symbol: "NVDA", label: "NVIDIA" },
  { symbol: "ASML", label: "ASML" },
  { symbol: "XLE", label: "Energy Select Sector ETF" },
  { symbol: "ITA", label: "iShares U.S. Aerospace & Defense ETF" },
  { symbol: "AAPL", label: "Apple" },
  { symbol: "MSFT", label: "Microsoft" },
  { symbol: "GOOGL", label: "Alphabet" },
  { symbol: "AMZN", label: "Amazon" },
  { symbol: "META", label: "Meta" },
  { symbol: "JPM", label: "JPMorgan" },
  { symbol: "XOM", label: "ExxonMobil" },
  { symbol: "CVX", label: "Chevron" },
  { symbol: "SHEL", label: "Shell plc" },
  { symbol: "TTE", label: "TotalEnergies SE" },
  { symbol: "SLB", label: "SLB" },
  { symbol: "HAL", label: "Halliburton" },
  { symbol: "FRO", label: "Frontline" },
  { symbol: "ZIM", label: "ZIM Integrated Shipping" },
  { symbol: "STNG", label: "Scorpio Tankers" },
  { symbol: "MAERSK-B.CO", label: "A.P. Moller-Maersk" },
  { symbol: "HLAG.DE", label: "Hapag-Lloyd" },
  { symbol: "DAL", label: "Delta Air Lines" },
  { symbol: "UAL", label: "United Airlines" },
  { symbol: "LUV", label: "Southwest Airlines" },
  { symbol: "JETS", label: "U.S. Global Jets ETF" },
  { symbol: "LMT", label: "Lockheed Martin" },
  { symbol: "RTX", label: "RTX" },
  { symbol: "NOC", label: "Northrop Grumman" },
  { symbol: "GD", label: "General Dynamics" },
  { symbol: "LHX", label: "L3Harris Technologies" },
  { symbol: "AVAV", label: "AeroVironment" },
  { symbol: "KTOS", label: "Kratos Defense & Security" },
  { symbol: "PLTR", label: "Palantir Technologies" },
  { symbol: "RKLB", label: "Rocket Lab" },
  { symbol: "CRWD", label: "CrowdStrike Holdings" },
  { symbol: "PANW", label: "Palo Alto Networks" },
  { symbol: "CCJ", label: "Cameco" },
  { symbol: "URA", label: "Global X Uranium ETF" },
  { symbol: "MP", label: "MP Materials" },
  { symbol: "REMX", label: "VanEck Rare Earth & Strategic Metals ETF" },
  { symbol: "MOS", label: "Mosaic (fertilizer)" },
  { symbol: "NTR", label: "Nutrien" },
  { symbol: "012450.KS", label: "Hanwha Aerospace" },
  { symbol: "047810.KS", label: "Korea Aerospace Industries" },
  { symbol: "005930.KS", label: "Samsung Electronics" },
  { symbol: "000660.KS", label: "SK hynix" },
  { symbol: "INTC", label: "Intel" },
  { symbol: "BTC-USD", label: "Bitcoin" },
  { symbol: "ETH-USD", label: "Ethereum" },
  { symbol: "DX-Y.NYB", label: "US Dollar Index" },
  { symbol: "KRW=X", label: "USD/KRW" },
  { symbol: "JPY=X", label: "USD/JPY" },
  { symbol: "CNY=X", label: "USD/CNY" },
  { symbol: "EURUSD=X", label: "EUR/USD" },
  { symbol: "GBPUSD=X", label: "GBP/USD" },
  { symbol: "CHF=X", label: "USD/CHF" },
  { symbol: "AUDUSD=X", label: "AUD/USD" },
  { symbol: "TWD=X", label: "USD/TWD" },
  { symbol: "ILS=X", label: "USD/ILS" },
  { symbol: "TRY=X", label: "USD/TRY" },
  { symbol: "INR=X", label: "USD/INR" },
  { symbol: "SAR=X", label: "USD/SAR" },
  { symbol: "MXN=X", label: "USD/MXN" },
  { symbol: "TLT", label: "iShares 20+ Year Treasury Bond ETF" },
  { symbol: "TIP", label: "iShares TIPS Bond ETF" },
  { symbol: "HYG", label: "iShares iBoxx $ High Yield Corp Bond ETF" },
  { symbol: "LQD", label: "iShares iBoxx $ Investment Grade Corporate Bond ETF" },
  { symbol: "EMB", label: "iShares JPM USD Emerging Markets Bond ETF" },
  { symbol: "KRE", label: "SPDR S&P Regional Banking ETF" },
  { symbol: "GS", label: "Goldman Sachs" },
  { symbol: "BABA", label: "Alibaba Group (ADR)" },
  { symbol: "BIDU", label: "Baidu (ADR)" },
  { symbol: "0700.HK", label: "Tencent Holdings" },
  { symbol: "0981.HK", label: "SMIC" },
  { symbol: "1211.HK", label: "BYD Company" },
  { symbol: "0883.HK", label: "CNOOC" },
  { symbol: "FXI", label: "iShares China Large-Cap ETF" },
  { symbol: "CEG", label: "Constellation Energy" },
  { symbol: "VST", label: "Vistra" },
  { symbol: "SMR", label: "NuScale Power" },
  { symbol: "BWXT", label: "BWX Technologies" },
  { symbol: "HII", label: "Huntington Ingalls Industries" },
  { symbol: "329180.KS", label: "HD Hyundai Heavy Industries" },
  { symbol: "042660.KS", label: "Hanwha Ocean" },
  { symbol: "GEV", label: "GE Vernova" },
  { symbol: "ETN", label: "Eaton" },
  { symbol: "PWR", label: "Quanta Services" },
  { symbol: "VRT", label: "Vertiv" },
  { symbol: "RHM.DE", label: "Rheinmetall" },
  { symbol: "BA.L", label: "BAE Systems" },
  { symbol: "BA", label: "Boeing" },
  { symbol: "ESLT", label: "Elbit Systems" },
  { symbol: "7011.T", label: "Mitsubishi Heavy Industries" },
  { symbol: "HO.PA", label: "Thales" },
  { symbol: "SAAB-B.ST", label: "Saab" },
  { symbol: "LDO.MI", label: "Leonardo" },
  { symbol: "079550.KS", label: "LIG Nex1" },
  { symbol: "064350.KS", label: "Hyundai Rotem" },
  { symbol: "LRCX", label: "Lam Research" },
  { symbol: "AMAT", label: "Applied Materials" },
  { symbol: "KLAC", label: "KLA" },
  { symbol: "8035.T", label: "Tokyo Electron" },
  { symbol: "LNG", label: "Cheniere Energy" },
  { symbol: "ALB", label: "Albemarle" },
  { symbol: "FCX", label: "Freeport-McMoRan" },
  { symbol: "IRDM", label: "Iridium Communications" },
  { symbol: "CIEN", label: "Ciena" },
  { symbol: "^IRX", label: "US 13W T-bill" },
  { symbol: "2YY=F", label: "US 2Y Yield (futures)" },
  { symbol: "^FVX", label: "US 5Y Yield" },
  { symbol: "^TNX", label: "US 10Y Yield" },
  { symbol: "^TYX", label: "US 30Y Yield" },
  { symbol: "^GSPC", label: "S&P 500" },
  { symbol: "^IXIC", label: "Nasdaq" },
  { symbol: "^DJI", label: "Dow Jones" },
  { symbol: "^RUT", label: "Russell 2000" },
  { symbol: "^N225", label: "Nikkei 225" },
  { symbol: "^KS11", label: "KOSPI" },
  { symbol: "^KQ11", label: "KOSDAQ" },
  { symbol: "^HSI", label: "Hang Seng" },
  { symbol: "000001.SS", label: "Shanghai Composite" },
  { symbol: "^TWII", label: "Taiwan Weighted" },
  { symbol: "^NSEI", label: "Nifty 50" },
  { symbol: "^AXJO", label: "ASX 200" },
  { symbol: "^FTSE", label: "FTSE 100" },
  { symbol: "^GDAXI", label: "DAX" },
  { symbol: "^FCHI", label: "CAC 40" },
  { symbol: "^STOXX50E", label: "Euro Stoxx 50" },
  { symbol: "^BVSP", label: "Bovespa" },
  { symbol: "BDRY", label: "Dry Bulk Shipping ETF" },
  { symbol: "NIKL", label: "Sprott Nickel Miners ETF" },
];

/** Yahoo 심볼을 한글/영문 표시명으로. 없으면 기존 label·심볼 정제. */
export function tickerDisplayName(
  symbol: string,
  lang: LabelLanguage = "ko",
): string {
  const named = TICKER_DISPLAY_NAMES[symbol];
  if (named) return lang === "en" ? named.en : named.ko;
  const fallback = STOCK_TICKER_SYMBOLS.find((entry) => entry.symbol === symbol)?.label;
  if (fallback) return fallback;
  return symbol.replace(/^\^/, "").replace(/=F$/, "");
}

/** @deprecated Prefer ECONOMY_TICKER_STRIP_CORE — 하위 호환 alias */
export const TICKER_STRIP_SYMBOLS: string[] = [
  "^VIX",
  "KRW=X",
  "EURUSD=X",
  "^TNX",
  "^IRX",
  "CL=F",
  "BZ=F",
  "NG=F",
  "GC=F",
  "BTC-USD",
  "DX-Y.NYB",
  "^GSPC",
  "^IXIC",
];

/**
 * 두 렌즈에 동시에 걸치는 심볼 — 반도체(SMH·TSM·삼성전자).
 * 대만해협 침공 리스크로는 지정학, 수출규제·공급망 재편으로는 지경학 —
 * 어느 한쪽에만 넣으면 왜 거기 있는지 설명이 안 돼서 양쪽 스트립에 모두 노출한다.
 */
export const DUAL_LENS_TICKER_SYMBOLS: string[] = ["SMH", "TSM", "005930.KS"];

const DUAL_LENS_TICKER_NOTE: { ko: string; en: string } = {
  ko: "반도체는 지정학(대만해협 리스크)과 지경학(수출규제·공급망) 양쪽에 걸쳐 있어 두 스트립에 모두 표시됩니다.",
  en: "Semiconductor names sit in both lenses — Taiwan Strait risk (geopolitics) and export controls/supply chain (geoeconomics) — so they appear in both strips.",
};

/** 이 심볼이 지정학/지경학 두 렌즈에 걸쳐 있는지 */
export function isDualLensTickerSymbol(symbol: string): boolean {
  return DUAL_LENS_TICKER_SYMBOLS.includes(symbol);
}

/** 두 렌즈 겹침 이유 — UI 툴팁/뱃지용 */
export function dualLensTickerNote(lang: LabelLanguage = "ko"): string {
  return lang === "en" ? DUAL_LENS_TICKER_NOTE.en : DUAL_LENS_TICKER_NOTE.ko;
}

/** 지정학 스트립 코어 — 방산 equity + 반도체(양쪽 겹침) */
export const CONFLICT_TICKER_STRIP_CORE: string[] = [
  "ITA",
  "LMT",
  "RTX",
  ...DUAL_LENS_TICKER_SYMBOLS,
  "012450.KS",
];

/** 지경학 스트립 코어 — 선물·매크로 + 반도체(양쪽 겹침) */
export const ECONOMY_TICKER_STRIP_CORE: string[] = [
  ...TICKER_STRIP_SYMBOLS,
  ...DUAL_LENS_TICKER_SYMBOLS,
];

/**
 * 전역 코어 스트립 + 전장 primary를 merge.
 * highlight에만 있는 심볼도 앞에 넣어 화면에 보이게 한다.
 */
export function mergeTickerStripSymbols(
  highlightSymbols: string[] = [],
  mode: "conflict" | "economy" | "live" = "conflict",
): string[] {
  const core =
    mode === "economy" ? ECONOMY_TICKER_STRIP_CORE : CONFLICT_TICKER_STRIP_CORE;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const symbol of highlightSymbols) {
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    out.push(symbol);
  }
  for (const symbol of core) {
    if (seen.has(symbol)) continue;
    seen.add(symbol);
    out.push(symbol);
  }
  return out;
}

export type MarketGroupId =
  | "fx-rates"
  | "risk"
  | "commodities"
  | "crypto"
  | "us-equities"
  | "asia"
  | "europe"
  | "geopolitics"
  | "china"
  | "strategic"
  | "semis"
  | "macro-finance";

export const MARKET_GROUPS: Array<{
  id: MarketGroupId;
  label: string;
  labelEn: string;
  symbols: string[];
}> = [
  {
    id: "commodities",
    label: "에너지 · 곡물 · 금속",
    labelEn: "Energy · Grains · Metals",
    symbols: ["CL=F", "BZ=F", "NG=F", "ZW=F", "ZC=F", "GC=F", "SI=F", "HG=F"],
  },
  {
    id: "fx-rates",
    label: "환율 · 금리",
    labelEn: "FX · Rates",
    symbols: [
      "KRW=X",
      "EURUSD=X",
      "JPY=X",
      "CNY=X",
      "CHF=X",
      "INR=X",
      "SAR=X",
      "MXN=X",
      "^IRX",
      "^FVX",
      "^TNX",
      "^TYX",
      "FEDFUNDS",
    ],
  },
  {
    id: "risk",
    label: "리스크 · 달러",
    labelEn: "Risk · Dollar",
    symbols: ["^VIX", "^VIX3M", "DX-Y.NYB"],
  },
  {
    id: "crypto",
    label: "암호화폐",
    labelEn: "Crypto",
    symbols: ["BTC-USD", "ETH-USD"],
  },
  {
    id: "us-equities",
    label: "미국 · 미주",
    labelEn: "US · Americas",
    symbols: ["^GSPC", "^IXIC", "^DJI", "^RUT", "^BVSP", "XLE", "SLB", "HAL"],
  },
  {
    id: "asia",
    label: "아시아 · 태평양",
    labelEn: "Asia · Pacific",
    symbols: [
      "^N225",
      "^KS11",
      "^KQ11",
      "^HSI",
      "000001.SS",
      "^TWII",
      "^NSEI",
      "^AXJO",
    ],
  },
  {
    id: "europe",
    label: "유럽 · 해운",
    labelEn: "Europe · Shipping",
    symbols: ["^FTSE", "^GDAXI", "^FCHI", "^STOXX50E", "BDRY", "MAERSK-B.CO", "HLAG.DE"],
  },
  {
    id: "geopolitics",
    label: "지정학 · 공급망",
    labelEn: "Geopolitics · Supply",
    symbols: [
      "LMT",
      "RTX",
      "NOC",
      "GD",
      "LHX",
      "AVAV",
      "KTOS",
      "PLTR",
      "RKLB",
      "CRWD",
      "PANW",
      "CCJ",
      "URA",
      "MP",
      "REMX",
      "MOS",
      "NTR",
      "FCX",
      "ALB",
      "LNG",
      "IRDM",
      "CIEN",
      "RHM.DE",
      "BA.L",
      "BA",
      "ESLT",
      "7011.T",
      "HO.PA",
      "SAAB-B.ST",
      "LDO.MI",
      "079550.KS",
      "064350.KS",
    ],
  },
  {
    id: "china",
    label: "중국 · 전략기업",
    labelEn: "China · Strategic",
    symbols: ["BABA", "BIDU", "0700.HK", "0981.HK", "1211.HK", "0883.HK", "FXI"],
  },
  {
    id: "strategic",
    label: "원전 · 조선 · 전력망",
    labelEn: "Nuclear · Shipbuilding · Grid",
    symbols: [
      "CEG",
      "VST",
      "SMR",
      "BWXT",
      "HII",
      "329180.KS",
      "042660.KS",
      "GEV",
      "ETN",
      "PWR",
      "VRT",
    ],
  },
  {
    id: "semis",
    label: "AI 메모리 · 반도체",
    labelEn: "AI Memory · Semis",
    symbols: ["005930.KS", "000660.KS", "LRCX", "AMAT", "KLAC", "8035.T", "TSM", "SMH", "NVDA", "ASML"],
  },
  {
    id: "macro-finance",
    label: "채권 · 신용 · 금융",
    labelEn: "Rates · Credit · Banks",
    symbols: ["TLT", "TIP", "HYG", "LQD", "EMB", "KRE", "GS"],
  },
];

/**
 * Yahoo에 없는 FRED 전용 심볼 — 연준 실효금리 등.
 * Yahoo 배치에 넣으면 전체 quote가 깨질 수 있어 따로 합친다.
 * (한은 기준금리·국고채 3년은 ECOS 키 연동 전까지 보류)
 */
export const FRED_ONLY_TICKER_SYMBOLS: StockTickerSymbol[] = [
  { symbol: "FEDFUNDS", label: "Fed funds (effective)" },
];

export function formatTickerPrice(price: number | null): string {
  if (price === null) return "—";
  if (price >= 10_000) {
    return price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  if (price >= 100) return price.toFixed(2);
  return price.toFixed(2);
}

export function formatTickerChangePercent(
  changePercent: number | null,
  options?: { lang?: LabelLanguage; withBasis?: boolean },
): string {
  if (changePercent === null) return "—";
  const sign = changePercent > 0 ? "+" : "";
  const pct = `${sign}${changePercent.toFixed(1)}%`;
  if (!options?.withBasis) return pct;
  return options.lang === "en" ? `${pct} d/d` : `전일 ${pct}`;
}

export function tickerChangeTone(changePercent: number | null): "up" | "down" | "flat" {
  if (changePercent === null || Math.abs(changePercent) < 0.05) return "flat";
  return changePercent > 0 ? "up" : "down";
}

/** @deprecated Prefer theaterAssetSymbols(filter, mode) */
export const THEATER_RELATED_SYMBOLS: Record<TheaterMarketFilter, string[]> = {
  all: theaterAssetSymbols("all", "conflict"),
  "middle-east": theaterAssetSymbols("middle-east", "conflict"),
  "russia-ukraine": theaterAssetSymbols("russia-ukraine", "conflict"),
  "china-taiwan": theaterAssetSymbols("china-taiwan", "conflict"),
  korea: theaterAssetSymbols("korea", "conflict"),
  japan: theaterAssetSymbols("japan", "conflict"),
  "south-asia": theaterAssetSymbols("south-asia", "conflict"),
  "southeast-asia": theaterAssetSymbols("southeast-asia", "conflict"),
  "south-america": theaterAssetSymbols("south-america", "conflict"),
  africa: theaterAssetSymbols("africa", "conflict"),
  arctic: theaterAssetSymbols("arctic", "conflict"),
  atlantic: theaterAssetSymbols("atlantic", "conflict"),
  global: theaterAssetSymbols("global", "conflict"),
};

export function pickRelatedTickers(
  all: StockTickerItem[],
  filter: TheaterMarketFilter,
  mode: "conflict" | "economy" | "live" = "conflict",
): StockTickerItem[] {
  const order = theaterAssetSymbols(filter, mode);
  const bySymbol = new Map(all.map((t) => [t.symbol, t]));
  return order.map((symbol) => bySymbol.get(symbol)).filter((t): t is StockTickerItem => t != null);
}

export function theaterMarketBlurb(
  filter: TheaterMarketFilter,
  mode: "conflict" | "economy" | "live" = "conflict",
): string {
  return theaterAssetNote(filter, "ko", mode);
}
