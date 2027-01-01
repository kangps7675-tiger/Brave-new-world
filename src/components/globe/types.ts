import type {
  AisVessel,
  ConflictEvent,
  ConflictZoneFeature,
  CountryFeature,
  DisputeArea,
  FirmsFire,
  MilitaryAircraft,
  MilitaryBaseArea,
  ResourceDepositArea,
  MissileSiloFieldArea,
  SearchPlace,
  StaticPoint,
  UkraineControlZone,
  UkraineSettlement,
  UsCarrier,
  ViinaRenderMeta,
} from "@/data/geoTypes";
import type { ScoredEvent } from "@/data/eventTiers";
import type { ChinaTheaterIncident } from "@/data/chinaTheaterIncidentsSeed";
import type { KoreaMissileIncident } from "@/data/koreaMissileIncidentsSeed";
import type { RussiaStrikeIncident } from "@/data/russiaStrikeIncidentsSeed";
import type { EuropeDroneIncident } from "@/data/europeDroneIncursionSeed";
import type { ProvenanceFields } from "@/lib/eventProvenance";
import type { ConflictEventHtmlMarker } from "@/lib/conflictEvents/buildLayer";
import type { EnergyAnomalyHtmlMarker } from "@/lib/energyAnomalyMarker";
import type { SituationCallout } from "@/data/situationCalloutTypes";
import type { MissileBeltArea } from "@/data/koreaMissileBeltSeed";
import type { FirmsSoundKind } from "@/lib/firmsSoundClassify";
import type { GdeltTagHtmlMarker } from "@/lib/gdeltLocationTagMarker";
import type { UkraineGdeltNeonMarker } from "@/lib/ukraineGdeltNeonMarker";
import type { NewfeedsAttackPoint } from "@/lib/newfeeds";
import type { NeptunLiveThreat } from "@/lib/neptun";
import type { NeptunImpactFlash } from "@/lib/neptunImpactFlash";
import type { TzevaAdomAlert } from "@/lib/tzevaAdom";
import type { MergedViewConfig } from "@/lib/viewPackages";
import type { PlaceLabelTier } from "@/lib/placeLabelColors";
import type { NewsTheater } from "@/lib/news/types";
import type { NewsStreamItem } from "@/lib/news/types";
import type { NewsInsightSelectionItem } from "@/lib/news/newsInsightTypes";
import type { GpsJamPolygonFeature } from "@/hooks/useGpsJamLayer";
import type { ReconSatelliteMarker } from "@/lib/reconSatellitePropagate";
import type { PublicShipObservation } from "@/lib/shipMovements/types";
import type { ShipMovementHtmlMarker } from "@/lib/shipMovements/globeOverlay";
import type { MilitaryExerciseHtmlMarker } from "@/lib/militaryExerciseMarkers";
import type { NavalActivityHtmlMarker } from "@/lib/maritime/navalActivityMarkers";
import type { LandActivityHtmlMarker } from "@/lib/land/landActivityMarkers";
import type { FinancialHubHtmlMarker } from "@/lib/financialMarketHubMarkers";
import type { StrategicPostureHtmlMarker } from "@/lib/strategicFormationMarkers";
import type {
  ReefWatchFeatureHtmlMarker,
  ReefWatchTrafficHtmlMarker,
} from "@/lib/reefWatchMarkers";

export type Selection =
  | { kind: "event"; item: ConflictEvent }
  | { kind: "dispute"; item: DisputeArea }
  | { kind: "conflict-zone"; item: ConflictZoneFeature }
  | { kind: "country"; item: CountryFeature }
  | { kind: "ais"; item: AisVessel }
  | {
      kind: "mil";
      item: MilitaryAircraft;
      /** 지경학 민간 운항 vs 지정학 군용 */
      traffic?: "military" | "civil";
    }
  | { kind: "ukraine-control"; item: UkraineControlZone }
  | { kind: "us-carrier"; item: UsCarrier }
  | { kind: "ship-movement"; item: PublicShipObservation }
  | { kind: "recon-sat"; item: ReconSatelliteMarker }
  | { kind: "neptun-threat"; item: NeptunLiveThreat }
  | { kind: "firms-fire"; item: FirmsFire }
  | { kind: "chokepoint"; item: StaticPoint }
  | { kind: "static-infra"; item: StaticPoint }
  | { kind: "war-event"; item: import("@/lib/warEventDetail").WarEventDetail }
  | { kind: "news-insight"; item: NewsInsightSelectionItem };

export type AnalysisSelection = Exclude<
  Selection,
  { kind: "neptun-threat" } | { kind: "news-insight" } | { kind: "firms-fire" }
>;

/** 뉴스 인사이트 「지도에서 보기」 콜아웃 — 전쟁 빨간 점과 다른 앰버 스타일 */
export type NewsInsightCalloutMarker = {
  markerId: string;
  displayKind: "news-insight-callout";
  id: string;
  lat: number;
  lng: number;
  title: string;
  /** 원문 링크(선택) */
  link?: string;
  article?: NewsStreamItem;
};

export type PolygonLayerFeature =
  | (CountryFeature & { polygonLayer: "country" })
  | (MilitaryBaseArea & { polygonLayer: "military-base" })
  | (ResourceDepositArea & { polygonLayer: "resource-deposit" })
  | (MissileSiloFieldArea & { polygonLayer: "missile-silo-field" })
  | (MissileBeltArea & { polygonLayer: "missile-belt" })
  | (ConflictZoneFeature & { polygonLayer: "conflict-zone" })
  | (UkraineControlZone & {
      polygonLayer: "ukraine-ru" | "ukraine-ua" | "ukraine-contested";
    })
  | GpsJamPolygonFeature
  | {
      polygonLayer: "allied-bloc";
      name: string;
      iso: string;
      bloc: import("@/lib/alliedBlocCountryPolygons").AlliedBloc;
      disputed?: boolean;
    }
  | {
      polygonLayer: "axis-hub";
      name: string;
      iso: string;
    }
  | {
      polygonLayer: "axis-satellite";
      name: string;
      iso: string;
    }
  | {
      /** 스윙 · BRICS+ 핵심국 국토 음영(앰버·골드) — 서방/반서방 대항 블록과 다른 「실리 한 묶음」 모드 */
      polygonLayer: "swing-bloc";
      name: string;
      iso: string;
    };

export type GlobePoint = ScoredEvent & { markerId: string; displayKind: "event" };

export type StaticGlobePoint = StaticPoint & {
  markerId: string;
  displayKind: "static";
  /** 저줌 라벨 겹침 정리에서 밀린 라벨 — 마커·아이콘은 두고 이름만 숨긴다 */
  hideLabel?: boolean;
};

export type MilGlobePoint = MilitaryAircraft & { markerId: string; displayKind: "mil" };

export type MilHtmlMarker = MilitaryAircraft & {
  markerId: string;
  displayKind: "mil-html" | "civ-html";
};

export type AisGlobePoint = AisVessel & { markerId: string; displayKind: "ais" };
export type AisHtmlMarker = AisVessel & { markerId: string; displayKind: "ais-html" };

export type FirmsFireGlobePoint = FirmsFire & {
  markerId: string;
  displayKind: "firms-fire";
  soundKind: FirmsSoundKind;
};

export type ConflictClusterPoint = ConflictZoneFeature & {
  markerId: string;
  displayKind: "conflict-cluster";
  lat: number;
  lng: number;
};

/** 지도 펄스 링 — AI 클러스터 · FIRMS · 축 주장 지역 */
export type PulseRingPoint =
  | (ConflictClusterPoint & { pulseKind: "ai-zone" })
  | {
      pulseKind: "firms-bomb";
      id: string;
      lat: number;
      lng: number;
      frp: number | null;
      markerId: string;
    }
  | {
      pulseKind: "claim";
      id: string;
      lat: number;
      lng: number;
      radiusScale: number;
      color: string;
      markerId: string;
      label: string;
    }
  | {
      pulseKind: "friction";
      id: string;
      lat: number;
      lng: number;
      radiusScale: number;
      color: string;
      markerId: string;
      label: string;
    }
  | {
      pulseKind: "ship-movement";
      id: string;
      lat: number;
      lng: number;
      radiusScale: number;
      color: string;
      markerId: string;
      label: string;
    }
  | {
      pulseKind: "choke-glow";
      id: string;
      lat: number;
      lng: number;
      glow: number;
      /** 해역 폭에 맞춘 링 반경(deg) */
      radiusScale: number;
      markerId: string;
      /** 물류 스트레스 등급색 (없으면 기본 주황) */
      color?: string;
    }
  | {
      /** 정찰위성 이론상 지평선 가시권 — 촬영 영역 아님 */
      pulseKind: "recon-horizon";
      id: string;
      lat: number;
      lng: number;
      /** ringMaxRadius에 넣을 값 (= horizonDeg / 0.35) */
      radiusScale: number;
      color: string;
      markerId: string;
    };

export type TzevaAdomGlobePoint = Omit<TzevaAdomAlert, "lat" | "lng"> & {
  lat: number;
  lng: number;
  markerId: string;
  displayKind: "tzeva-adom";
};

export type NewfeedsAttackGlobePoint = NewfeedsAttackPoint & {
  markerId: string;
  displayKind: "newfeeds-attack";
};

/** 우크라 전장 — 이란 NewFeeds와 동일 강도 원 스택 (시안) */
export type UkraineTheaterIntensityGlobePoint = {
  id: string;
  lat: number;
  lng: number;
  markerId: string;
  displayKind: "ukraine-theater-intensity";
  severity: import("@/lib/newfeeds").NewfeedsSeverity;
  title: string;
};

export type ChinaTheaterIncidentHtmlMarker = ChinaTheaterIncident &
  ProvenanceFields & {
  markerId: string;
  displayKind: "china-theater-incident";
};

export type KoreaMissileIncidentHtmlMarker = KoreaMissileIncident &
  ProvenanceFields & {
  markerId: string;
  displayKind: "korea-missile-incident";
};

export type RussiaStrikeIncidentHtmlMarker = RussiaStrikeIncident &
  ProvenanceFields & {
  markerId: string;
  displayKind: "russia-strike-incident";
};

export type EuropeDroneIncidentHtmlMarker = EuropeDroneIncident &
  ProvenanceFields & {
  markerId: string;
  displayKind: "europe-drone-incident";
};

/**
 * 교차확인 링 — FIRMS 위성 열감지와 보도 사건이 실제로 25km · 24시간 안에 겹친 지점.
 * 얇은 아이보리/금색 링 하나만 그리고, 겹침이 없으면 아예 만들지 않는다(가짜 0건).
 */
export type FirmsCrossCheckHtmlMarker = {
  markerId: string;
  displayKind: "firms-crosscheck";
  lat: number;
  lng: number;
  fireId: string;
  eventId: string;
  headingKo: string;
  headingEn: string;
  title: string;
  sourceName: string | null;
  sourceUrl: string | null;
  distanceKm: number;
  hoursApart: number;
  acqDate: string | null;
  acqTime: string | null;
  eventAt: string | null;
};

export type { ConflictEventHtmlMarker };

export type NeptunImpactHtmlMarker = NeptunImpactFlash & {
  markerId: string;
  displayKind: "neptun-impact";
  lat: number;
  lng: number;
};

export type NeptunHtmlMarker = NeptunLiveThreat & {
  markerId: string;
  displayKind: "neptun-html";
  lat: number;
  lng: number;
};

export type UsCarrierHtmlMarker = UsCarrier & {
  markerId: string;
  displayKind: "us-carrier-html";
  lat: number;
  lng: number;
};

export type CasualtySkullHtmlMarker = {
  markerId: string;
  displayKind: "casualty-skull";
  id: string;
  theaterId: string;
  locationCode?: string;
  lat: number;
  lng: number;
      killed: number;
  wounded: number;
  /** 부상 숫자 대신 표시 (UCDP 미집계 등) */
  woundedDisplay?: string;
  killedLabel: string;
  woundedLabel: string;
  asOf: string;
  sourceHint: string;
  elegyLines: readonly [string, string];
  woundedNote?: string;
  hideWounded?: boolean;
  territorySpanDeg: number;
  /** 마커에 항상 보이는 출처 한 줄 */
  sourceAttribution?: string;
  admin1Name?: string;
};

export type NuclearStockpileHtmlMarker = {
  markerId: string;
  displayKind: "nuclear-icbm";
  code: string;
  nameKo: string;
  nameEn: string;
  lat: number;
  lng: number;
  warheads: number;
  year: number;
};

/** @deprecated HTML Marker 제거 — MapLibre symbol/circle(safecastRadiationMarker)로 이전 */
export type SafecastGaugeHtmlMarker = {
  markerId: string;
  displayKind: "safecast-gauge";
  siteId: string;
  siteName: string;
  lat: number;
  lng: number;
  usvPerH: number | null;
  level: "normal" | "elevated" | "high" | "extreme" | "unknown";
  capturedAt: string | null;
};

export type SituationCalloutMarker = SituationCallout & {
  markerId: string;
  displayKind: "situation-callout";
};

export type UkraineSettlementHtmlMarker = UkraineSettlement & {
  markerId: string;
  displayKind: "ua-settlement-html";
  tier: PlaceLabelTier;
};

export type FrictionPinHtmlMarker = {
  markerId: string;
  displayKind: "friction-pin";
  id: string;
  lat: number;
  lng: number;
  label: string;
  color: string;
};

export type FrictionStageHtmlMarker = {
  markerId: string;
  displayKind: "friction-stage";
  id: string;
  lat: number;
  lng: number;
  label: string;
  order: number;
  active: boolean;
  /** violet=CRINK · rose=영토분쟁 */
  tone?: "violet" | "rose";
};

export type NewsStreamNeonMarker = {
  markerId: string;
  displayKind: "news-stream-neon";
  id: string;
  lat: number;
  lng: number;
  title: string;
  link: string;
  kind: "war" | "tension" | "diplomatic" | "market";
  accent: "red" | "orange" | "blue" | "cyan" | "white" | "green";
  intensity: number;
  /** 전장 — 관점 패널 시장 반응 카드용 */
  theater?: NewsTheater;
  placeLabel?: string;
  /** 기사 경과 분 — 시장 반응 */
  ageMinutes?: number;
  /** 같은 사건을 보도한 여러 매체 관점 (한 사건, 여러 시각) */
  perspectives?: {
    title: string;
    link: string;
    source: string;
    trustTier: number;
  }[];
};

export type TelegramNeonMarker = {
  markerId: string;
  displayKind: "telegram-neon";
  id: string;
  lat: number;
  lng: number;
  label: string;
  title: string;
  accent: "white";
  intensity: number;
  /** 텔레그램 전언은 기본 unverified — 점선·저불투명 */
  evidenceTier?: "unverified";
};

export type GlobeDisplayPoint =
  | GlobePoint
  | GdeltTagHtmlMarker
  | UkraineGdeltNeonMarker
  | StaticGlobePoint
  | MilGlobePoint
  | AisGlobePoint
  | FirmsFireGlobePoint
  | ConflictClusterPoint
  | TzevaAdomGlobePoint
  | NewfeedsAttackGlobePoint
  | UkraineTheaterIntensityGlobePoint
  | CasualtySkullHtmlMarker
  | ChinaTheaterIncidentHtmlMarker
  | KoreaMissileIncidentHtmlMarker
  | RussiaStrikeIncidentHtmlMarker
  | EuropeDroneIncidentHtmlMarker
  | ConflictEventHtmlMarker
  | FirmsCrossCheckHtmlMarker
  | ReconSatelliteMarker
  | TelegramNeonMarker;

export type GlobeLabel = SearchPlace & { labelKind: "place" };

export type HtmlOverlayMarker =
  | StaticGlobePoint
  | GlobePoint
  | UsCarrierHtmlMarker
  | MilHtmlMarker
  | AisHtmlMarker
  | GdeltTagHtmlMarker
  | UkraineGdeltNeonMarker
  | SituationCalloutMarker
  | UkraineSettlementHtmlMarker
  | NeptunHtmlMarker
  | NeptunImpactHtmlMarker
  | FrictionPinHtmlMarker
  | FrictionStageHtmlMarker
  | ShipMovementHtmlMarker
  | MilitaryExerciseHtmlMarker
  | NavalActivityHtmlMarker
  | LandActivityHtmlMarker
  | FinancialHubHtmlMarker
  | StrategicPostureHtmlMarker
  | ReefWatchFeatureHtmlMarker
  | ReefWatchTrafficHtmlMarker
  | CasualtySkullHtmlMarker
  | NuclearStockpileHtmlMarker
  | ChinaTheaterIncidentHtmlMarker
  | KoreaMissileIncidentHtmlMarker
  | RussiaStrikeIncidentHtmlMarker
  | EuropeDroneIncidentHtmlMarker
  | ConflictEventHtmlMarker
  | FirmsCrossCheckHtmlMarker
  | NewfeedsAttackGlobePoint
  | UkraineTheaterIntensityGlobePoint
  | NewsStreamNeonMarker
  | TelegramNeonMarker
  | NewsInsightCalloutMarker
  | ReconSatelliteMarker
  | EnergyAnomalyHtmlMarker;

export type HoverCard =
  | {
      kind: "event";
      title: string;
      detail: string;
      badge?: string;
      meta?: string;
      body?: string;
      hint?: string;
    }
  | {
      kind: "static";
      title: string;
      detail: string;
      badge?: string;
      meta?: string;
      body?: string;
      hint?: string;
    }
  | { kind: "polygon"; title: string; detail: string; badge?: string; meta?: string; body?: string; hint?: string }
  /**
   * 군사훈련·실사격 통제구역 — 국가·경보 번호·내용·발효를 행으로 보여 준다.
   * `body` 상자("의미 · What this is")에 밀어 넣으면 라벨이 사실과 안 맞아서
   * 행 목록을 따로 실어 보낸다.
   */
  | {
      kind: "military-zone";
      title: string;
      badge?: string;
      rows: { label: string; value: string }[];
      meta?: string;
      hint?: string;
      /** 구분 색 — 항행경보 구역은 앰버, 훈련 구역은 해상/육상/합동 색, 낙하 위험구역은 택티컬 적색 */
      tone?: "amber" | "maritime" | "land" | "joint" | "tactical";
    }
  /**
   * 주요국 항모·러시아 키로프급 기함 호버 카드 — 라벨 없이 아이콘만 있는 마커라
   * 호버할 때 이 카드에서 함번·함급·소속·상태·확인 해역·기준 시각·근거 출처를 보여 준다.
   */
  | {
      kind: "carrier";
      title: string;
      detail?: string;
      badge?: string;
      rows: { label: string; value: string }[];
      meta?: string;
      hint?: string;
      body?: string;
      /** 근거 출처 URL — 카드 아래 링크 텍스트로 표시 */
      sourceUrl?: string;
      /** 국가 테두리 색(FOREIGN_CARRIER_PALETTES.stroke) */
      accent?: string;
      /** 출처 등급 배지 — 1차 공식 / 검증 매체 / 위성 OSINT / 미검증 */
      evidenceBadge?: string;
      /** 30일 초과 노후 경고 — "n일 전 확인 · 최신 변동 가능" */
      staleNote?: string;
    }
  | { kind: "path"; title: string; detail: string; meta?: string; body?: string; hint?: string }
  | { kind: "ocean"; title: string; detail: string; meta?: string; body?: string; hint?: string };

export type GlobeSize = {
  width: number;
  height: number;
};

export type ViewState = {
  lat: number;
  lng: number;
  altitude: number;
};

/** 로딩→환영→도메인→확 줌아웃→세부. 입·출구(1회), 로테이션 아님. */
export type EntryGate =
  | "caution"
  | "welcome"
  | "sources"
  | "domain"
  | "overview"
  | "mode"
  | null;

export type GlobeDashboardProps = {
  viinaMeta?: ViinaRenderMeta | null;
  initialViewConfig?: MergedViewConfig | null;
  onBootProgress?: (progress: number) => void;
  onBootReady?: () => void;
  /**
   * 첫 방문 랜딩 막(LandingCurtain)이 아직 지구본을 덮고 있다.
   * 켜져 있는 동안 등불 사진 뉴스·월요일 회고를 띄우지 않는다 — 막이 다 걷힌 뒤에 시작한다.
   */
  introCurtainActive?: boolean;
  /**
   * 부팅 로딩 화면(스플래시·랜딩 막·검은 바탕)이 아직 화면을 덮고 있다.
   * 이게 꺼지는 순간이 "로딩이 끝났다"는 뜻이다 — 지구본 첫 프레임(globeReady)이나 자료 로딩
   * (isLoading)은 느린 기기·CI처럼 엔진이 늦게 뜨는 곳에서 영영 안 올 수 있어, 화면을 덮고
   * 있는지를 직접 받는다. 속보 수신함은 이 값이 꺼진 뒤에만 선다.
   */
  bootOverlayUp?: boolean;
};
