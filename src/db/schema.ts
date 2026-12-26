import { sql } from "drizzle-orm";
import {
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

/**
 * D1 schema (Drizzle) — CrossCheckGlobe
 *
 * - firms_fires: Cron ingest 라이브 산불/열원 (NASA FIRMS)
 * - ukraine_control_paths: 점령/주장 테두리·빗금 사전계산 path
 * - ukraine_control_builds: 사전계산 빌드 메타
 * - gdelt_points / ingest_runs: Cron ingest 호환
 * - news_stream_snapshots / news_stream_items: RSS 티어 뉴스 D1 캐시
 * - ais_vessels / adsb_aircraft: MarineTraffic·ADS-B 클라우드 로그
 * - submarine_tunnels: 해저터널 인프라 (온디맨드)
 * - dispute_hatch_*: 분쟁·중동(이란) 전선 빗금 스냅샷
 */

/** NASA FIRMS 라이브 포인트 (workers/cron-ingest 와 동일 테이블) */
export const firmsFires = sqliteTable(
  "firms_fires",
  {
    id: text("id").primaryKey(),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    frp: real("frp"),
    brightness: real("brightness"),
    confidence: text("confidence"),
    acqDate: text("acq_date"),
    acqTime: text("acq_time"),
    satellite: text("satellite"),
    daynight: text("daynight"),
    source: text("source").notNull().default("VIIRS_SNPP_NRT"),
    theater: text("theater"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    ingestedIdx: index("idx_firms_ingested").on(t.ingestedAt),
    theaterIdx: index("idx_firms_theater").on(t.theater),
    geoIdx: index("idx_firms_geo").on(t.lat, t.lng),
  }),
);

/**
 * 우크라이나 점령/주장 빗금·테두리 사전계산 결과.
 * 클라이언트 `buildUkraineFrontRender` 대신 D1에서 path를 읽어 그린다.
 *
 * kind 예:
 *  ukraine-ru-occupied | ukraine-ua-occupied
 *  ukraine-ru-occupied-hatch | ukraine-ua-occupied-hatch
 *  ukraine-ru-claim | ukraine-ua-claim
 *  ukraine-ru-claim-hatch | ukraine-ua-claim-hatch
 */
export const ukraineControlPaths = sqliteTable(
  "ukraine_control_paths",
  {
    id: text("id").primaryKey(),
    /** VIINA zone id */
    zoneId: text("zone_id").notNull(),
    kind: text("kind").notNull(),
    name: text("name"),
    accentColor: text("accent_color"),
    /** overview | detail — LOD별 사전계산 세트 */
    lodTier: text("lod_tier").notNull(),
    /** VIINA 기준일 YYYYMMDD */
    controlDate: text("control_date").notNull(),
    /** JSON: Array<{ lat: number; lng: number }> */
    pointsJson: text("points_json").notNull(),
    pointCount: integer("point_count").notNull().default(0),
    minLat: real("min_lat"),
    minLng: real("min_lng"),
    maxLat: real("max_lat"),
    maxLng: real("max_lng"),
    builtAt: text("built_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    zoneIdx: index("idx_ua_paths_zone").on(t.zoneId),
    kindIdx: index("idx_ua_paths_kind").on(t.kind),
    lodDateIdx: index("idx_ua_paths_lod_date").on(t.lodTier, t.controlDate),
    geoIdx: index("idx_ua_paths_geo").on(t.minLat, t.maxLat, t.minLng, t.maxLng),
  }),
);

/** 우크라 사전계산 빌드 이력 */
export const ukraineControlBuilds = sqliteTable(
  "ukraine_control_builds",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    controlDate: text("control_date").notNull(),
    lodTier: text("lod_tier").notNull(),
    pathCount: integer("path_count").notNull().default(0),
    zoneCount: integer("zone_count").notNull().default(0),
    source: text("source").default("viina-build"),
    builtAt: text("built_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    note: text("note"),
  },
  (t) => ({
    dateLodIdx: index("idx_ua_builds_date_lod").on(t.controlDate, t.lodTier),
  }),
);

/** GDELT Geo 스냅샷 (Cron ingest 호환) */
export const gdeltPoints = sqliteTable(
  "gdelt_points",
  {
    id: text("id").primaryKey(),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    name: text("name"),
    url: text("url"),
    mentionCount: integer("mention_count"),
    shareImage: text("share_image"),
    queryTag: text("query_tag"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    ingestedIdx: index("idx_gdelt_ingested").on(t.ingestedAt),
    tagIdx: index("idx_gdelt_tag").on(t.queryTag),
    geoIdx: index("idx_gdelt_geo").on(t.lat, t.lng),
  }),
);

/**
 * 뉴스 스트림 전체 페이로드 스냅샷 (패키지·언어별).
 * `/api/news-stream` 이 RSS 재수집 대신 D1을 우선 읽어 렌더를 빠르게 한다.
 */
export const newsStreamSnapshots = sqliteTable(
  "news_stream_snapshots",
  {
    /** e.g. conflict-watch:ko | default:en */
    cacheKey: text("cache_key").primaryKey(),
    packages: text("packages"),
    /** 브리핑 언어 — `ko`(KR 브리핑)·`en`(글로벌 영어) 또는 번역 언어(ja·de·fr·es·pt·it·zh-TW·zh-CN·ar·tr·vi·th·id·pl·uk·nl·sv·ru·he·fa). `src/lib/emailGeo.ts` */
    lang: text("lang").notNull().default("ko"),
    /** JSON: NewsStreamPayload */
    payloadJson: text("payload_json").notNull(),
    itemCount: integer("item_count").notNull().default(0),
    tier1Count: integer("tier1_count").notNull().default(0),
    tier2Count: integer("tier2_count").notNull().default(0),
    tier3Count: integer("tier3_count").notNull().default(0),
    fetchedAt: text("fetched_at").notNull(),
    ingestedAt: text("ingested_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    fetchedIdx: index("idx_news_snap_fetched").on(t.fetchedAt),
    langIdx: index("idx_news_snap_lang").on(t.lang),
  }),
);

/**
 * 뉴스 티어별 개별 아이템 (스냅샷에서 펼친 행).
 * trust_tier = 1|2|3 (매체 신뢰도).
 */
export const newsStreamItems = sqliteTable(
  "news_stream_items",
  {
    /** `${cacheKey}:${itemId}:${role}` */
    id: text("id").primaryKey(),
    cacheKey: text("cache_key").notNull(),
    itemId: text("item_id").notNull(),
    trustTier: integer("trust_tier").notNull(),
    theater: text("theater"),
    title: text("title").notNull(),
    link: text("link").notNull(),
    source: text("source"),
    publisher: text("publisher"),
    pubDate: text("pub_date"),
    feedTopic: text("feed_topic"),
    econGenre: text("econ_genre"),
    category: text("category"),
    imageUrl: text("image_url"),
    summary: text("summary"),
    /** verified | stateMedia | hero */
    role: text("role").notNull().default("verified"),
    ingestedAt: text("ingested_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    cacheIdx: index("idx_news_items_cache").on(t.cacheKey),
    tierIdx: index("idx_news_items_tier").on(t.trustTier),
    theaterIdx: index("idx_news_items_theater").on(t.theater),
    ingestedIdx: index("idx_news_items_ingested").on(t.ingestedAt),
  }),
);

/** MarineTraffic / aisstream AIS 스냅샷 (Cron warm → D1) */
export const aisVessels = sqliteTable(
  "ais_vessels",
  {
    id: text("id").primaryKey(),
    mmsi: text("mmsi").notNull(),
    shipName: text("ship_name"),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    sog: real("sog"),
    cog: real("cog"),
    trueHeading: real("true_heading"),
    shipType: integer("ship_type"),
    shipTypeLabel: text("ship_type_label"),
    category: text("category").notNull().default("other"),
    provider: text("provider"),
    timestamp: text("timestamp"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    ingestedIdx: index("idx_ais_ingested").on(t.ingestedAt),
    categoryIdx: index("idx_ais_category").on(t.category),
    geoIdx: index("idx_ais_geo").on(t.lat, t.lng),
  }),
);

/** ADS-B 군용·민간 스냅샷 (Cron warm → D1) */
export const adsbAircraft = sqliteTable(
  "adsb_aircraft",
  {
    id: text("id").primaryKey(),
    hex: text("hex").notNull(),
    /** mil | civ */
    mode: text("mode").notNull(),
    callsign: text("callsign"),
    registration: text("registration"),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    altitude: real("altitude"),
    altitudeGeom: real("altitude_geom"),
    groundSpeed: real("ground_speed"),
    track: real("track"),
    type: text("type"),
    category: text("category"),
    dbFlags: integer("db_flags"),
    squawk: text("squawk"),
    emergency: text("emergency"),
    /** JSON: 나머지 MilitaryAircraft 필드 */
    payloadJson: text("payload_json"),
    hub: text("hub"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    ingestedIdx: index("idx_adsb_ingested").on(t.ingestedAt),
    modeIdx: index("idx_adsb_mode").on(t.mode),
    geoIdx: index("idx_adsb_geo").on(t.lat, t.lng),
    hexIdx: index("idx_adsb_hex").on(t.hex),
  }),
);

/** 사건 조사용 AIS 위치 이력 — 30분 버킷당 선박 1행 (migration 0031) */
export const aisPositionHistory = sqliteTable(
  "ais_position_history",
  {
    id: text("id").primaryKey(),
    mmsi: text("mmsi").notNull(),
    shipName: text("ship_name"),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    sog: real("sog"),
    cog: real("cog"),
    category: text("category"),
    sampledAt: text("sampled_at").notNull(),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    geoAtIdx: index("idx_ais_hist_geo_at").on(t.lat, t.lng, t.sampledAt),
    mmsiAtIdx: index("idx_ais_hist_mmsi_at").on(t.mmsi, t.sampledAt),
    ingestedIdx: index("idx_ais_hist_ingested").on(t.ingestedAt),
  }),
);

/** 해역 대표 지점별 현재 해상·기상 — Datalastic /weather, Worker 가 6시간 간격으로 적재 (migration 0040). */
export const seaWeatherNow = sqliteTable("sea_weather_now", {
  pointId: text("point_id").primaryKey(),
  region: text("region").notNull(),
  checkedAt: text("checked_at").notNull(),
  error: text("error"),
  fetchedAt: text("fetched_at"),
  at: text("at"),
  waveHeightM: real("wave_height_m"),
  wavePeriodS: real("wave_period_s"),
  swellHeightM: real("swell_height_m"),
  windKn: real("wind_kn"),
  windDirDeg: real("wind_dir_deg"),
  visibilityKm: real("visibility_km"),
  pressureHpa: real("pressure_hpa"),
  seaTempC: real("sea_temp_c"),
});

/** 피격 사건마다 한 번 찍는 Datalastic 스냅샷 + 후보 선박(날씨 포함) (migration 0038). */
export const strikeSnapshot = sqliteTable("strike_snapshot", {
  incidentId: text("incident_id").primaryKey(),
  stage: integer("stage").notNull().default(1),
  snapshotAt: text("snapshot_at").notNull(),
  radiusNm: integer("radius_nm").notNull(),
  vesselCount: integer("vessel_count").notNull().default(0),
  credits: integer("credits").notNull().default(0),
  candidates: text("candidates").notNull().default("[]"),
  historyAt: text("history_at"),
  historyCredits: integer("history_credits").notNull().default(0),
  historyTries: integer("history_tries").notNull().default(0),
  note: text("note"),
});

/** 뉴스에서 뽑은 피격선 이름 후보 + AIS 위치 검증 결과 (migration 0039). verified 만 선명 일치("확인")에 쓴다. */
export const strikeNamed = sqliteTable(
  "strike_named",
  {
    incidentId: text("incident_id").notNull(),
    nameKey: text("name_key").notNull(),
    name: text("name").notNull(),
    imo: text("imo"),
    outlets: integer("outlets").notNull().default(1),
    sources: text("sources").notNull().default("[]"),
    status: text("status").notNull().default("new"),
    mmsi: text("mmsi"),
    distKm: real("dist_km"),
    offsetMin: integer("offset_min"),
    tries: integer("tries").notNull().default(0),
    checkedAt: text("checked_at"),
    note: text("note"),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.incidentId, t.nameKey] }),
  }),
);

/** 사건 조사용 군용기 항적 이력 — 30분 버킷당 기체 1행 (migration 0031) */
export const adsbTrackHistory = sqliteTable(
  "adsb_track_history",
  {
    id: text("id").primaryKey(),
    hex: text("hex").notNull(),
    callsign: text("callsign"),
    registration: text("registration"),
    type: text("type"),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    altitude: real("altitude"),
    groundSpeed: real("ground_speed"),
    track: real("track"),
    squawk: text("squawk"),
    sampledAt: text("sampled_at").notNull(),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    geoAtIdx: index("idx_adsb_hist_geo_at").on(t.lat, t.lng, t.sampledAt),
    hexAtIdx: index("idx_adsb_hist_hex_at").on(t.hex, t.sampledAt),
    ingestedIdx: index("idx_adsb_hist_ingested").on(t.ingestedAt),
  }),
);

/** 해저터널 정적 인프라 (시드 + 온디맨드 API) */
export const submarineTunnels = sqliteTable(
  "submarine_tunnels",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    nameEn: text("name_en"),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    startLat: real("start_lat"),
    startLng: real("start_lng"),
    endLat: real("end_lat"),
    endLng: real("end_lng"),
    country: text("country"),
    lengthKm: real("length_km"),
    riskNote: text("risk_note"),
    relatedTickers: text("related_tickers"),
    tier: integer("tier").notNull().default(1),
    ingestedAt: text("ingested_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    geoIdx: index("idx_tunnels_geo").on(t.lat, t.lng),
  }),
);

/**
 * 분쟁·중동(이란 등) 전선 빗금 사전계산.
 * disputes.json 기반 — 이란/이스라엘 IRONSIGHT 시드 포함.
 */
export const disputeHatchPaths = sqliteTable(
  "dispute_hatch_paths",
  {
    id: text("id").primaryKey(),
    disputeId: text("dispute_id").notNull(),
    kind: text("kind").notNull(),
    name: text("name"),
    accentColor: text("accent_color"),
    lodTier: text("lod_tier").notNull(),
    pointsJson: text("points_json").notNull(),
    pointCount: integer("point_count").notNull().default(0),
    minLat: real("min_lat"),
    minLng: real("min_lng"),
    maxLat: real("max_lat"),
    maxLng: real("max_lng"),
    builtAt: text("built_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    disputeIdx: index("idx_dispute_hatch_dispute").on(t.disputeId),
    lodIdx: index("idx_dispute_hatch_lod").on(t.lodTier),
    geoIdx: index("idx_dispute_hatch_geo").on(t.minLat, t.maxLat, t.minLng, t.maxLng),
  }),
);

export const disputeHatchBuilds = sqliteTable(
  "dispute_hatch_builds",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    lodTier: text("lod_tier").notNull(),
    pathCount: integer("path_count").notNull().default(0),
    disputeCount: integer("dispute_count").notNull().default(0),
    pathDisputeIdsJson: text("path_dispute_ids_json"),
    source: text("source").default("dispute-hatch-precompute"),
    builtAt: text("built_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    note: text("note"),
  },
  (t) => ({
    lodIdx: index("idx_dispute_hatch_builds_lod").on(t.lodTier),
  }),
);

/**
 * 동영상 뉴스 메타 스냅샷 (YouTube Atom → 제목·썸네일·URL만).
 * 본 `news_stream_*` 와 분리 — 클릭 재생용.
 */
export const videoNewsSnapshots = sqliteTable(
  "video_news_snapshots",
  {
    /** e.g. video:defense:ko | video:economy:en */
    cacheKey: text("cache_key").primaryKey(),
    topic: text("topic").notNull(),
    /** 브리핑 언어 — `ko`(KR 브리핑)·`en`(글로벌 영어) 또는 번역 언어(ja·de·fr·es·pt·it·zh-TW·zh-CN·ar·tr·vi·th·id·pl·uk·nl·sv·ru·he·fa). `src/lib/emailGeo.ts` */
    lang: text("lang").notNull().default("ko"),
    packages: text("packages"),
    /** JSON: VideoNewsPayload */
    payloadJson: text("payload_json").notNull(),
    itemCount: integer("item_count").notNull().default(0),
    fetchedAt: text("fetched_at").notNull(),
    ingestedAt: text("ingested_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    fetchedIdx: index("idx_video_news_fetched").on(t.fetchedAt),
    topicIdx: index("idx_video_news_topic").on(t.topic),
  }),
);

/**
 * 텔레그램 OSINT 라이브 속보 (Cloudflare cron 워커가 t.me 공개 채널 스크레이프 → D1).
 * 서버리스(Vercel/CF) 어디에 배포해도 방문자 모두 같은 피드를 본다.
 */
export const telegramAlerts = sqliteTable(
  "telegram_alerts",
  {
    /** `${channelUsername}/${postId}` */
    id: text("id").primaryKey(),
    channelUsername: text("channel_username").notNull(),
    channelTitle: text("channel_title"),
    /** ukraine | middle-east | global */
    region: text("region").notNull().default("global"),
    text: text("text").notNull(),
    messageUrl: text("message_url"),
    receivedAt: text("received_at").notNull(),
    ingestedAt: text("ingested_at").notNull(),
    /** video | photo | none — 영상 임베드 목록용 (이전 행은 null) */
    mediaKind: text("media_kind"),
  },
  (t) => ({
    receivedIdx: index("idx_tg_received").on(t.receivedAt),
    ingestedIdx: index("idx_tg_ingested").on(t.ingestedAt),
    regionIdx: index("idx_tg_region").on(t.region),
  }),
);

/**
 * 일간/주간/월간 회고 브리핑용 집계 (LLM 없음).
 * Cron이 매일 daily-* 스냅샷을 쌓고, weekly/monthly는 daily 합산.
 */
export const briefingPeriodStats = sqliteTable(
  "briefing_period_stats",
  {
    /** daily-YYYY-MM-DD | weekly-YYYY-Www | monthly-YYYY-MM */
    periodKey: text("period_key").primaryKey(),
    tier: text("tier").notNull(),
    gdeltCount: integer("gdelt_count").notNull().default(0),
    firmsCount: integer("firms_count").notNull().default(0),
    telegramCount: integer("telegram_count").notNull().default(0),
    newsItemCount: integer("news_item_count").notNull().default(0),
    topGdeltTag: text("top_gdelt_tag"),
    topTelegramRegion: text("top_telegram_region"),
    detailJson: text("detail_json"),
    windowStart: text("window_start"),
    windowEnd: text("window_end"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    tierIdx: index("idx_briefing_tier").on(t.tier),
    updatedIdx: index("idx_briefing_updated").on(t.updatedAt),
  }),
);

/**
 * 일일 전장 긴장도 / 초크포인트 공급망 스트레스 / 세계 긴장도 랭킹.
 * Cron이 UTC 날짜별로 upsert — 전장 점수는 7일 베이스라인 z-score,
 * kind=world entity=global 은 전장 점수 평균·최고치 혼합 간판 숫자.
 * 전일 rank와 비교해 delta_rank / delta_score 채움.
 */
export const dailyEntityRanks = sqliteTable(
  "daily_entity_ranks",
  {
    rankDate: text("rank_date").notNull(),
    /** theater | chokepoint */
    kind: text("kind").notNull(),
    entityId: text("entity_id").notNull(),
    labelKo: text("label_ko").notNull(),
    labelEn: text("label_en").notNull(),
    score: real("score").notNull().default(0),
    rank: integer("rank").notNull(),
    prevRank: integer("prev_rank"),
    deltaRank: integer("delta_rank"),
    deltaScore: real("delta_score"),
    detailJson: text("detail_json"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.rankDate, t.kind, t.entityId] }),
    dateKindRankIdx: index("idx_daily_ranks_date_kind_rank").on(t.rankDate, t.kind, t.rank),
    updatedIdx: index("idx_daily_ranks_updated").on(t.updatedAt),
  }),
);

/**
 * SITREP 변화 로그 — 상태 전환(검증등급 변경·유의미한 점수 델타)을 append-only로 기록.
 * cron-ingest가 매 실행마다 daily_entity_ranks 전일 대비 diff를 감지해서 쓴다.
 * 원시 사건(뉴스)이 아니라 "우리 시스템 판단이 바뀐 순간"만 기록 — 상황실 로그 컨셉.
 */
export const sitrepEvents = sqliteTable(
  "sitrep_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    rankDate: text("rank_date").notNull(),
    entityId: text("entity_id").notNull(),
    labelKo: text("label_ko").notNull(),
    labelEn: text("label_en").notNull(),
    /** verification-change | score-delta */
    eventType: text("event_type").notNull(),
    messageKo: text("message_ko").notNull(),
    messageEn: text("message_en").notNull(),
    deltaScore: real("delta_score"),
    prevVerification: text("prev_verification"),
    nextVerification: text("next_verification"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    createdIdx: index("idx_sitrep_created").on(t.createdAt),
  }),
);

/**
 * UKMTO(Royal Navy) 상선 피습·나포·의심활동 경보 — 홍해·호르무즈 등.
 * 비공식(리버스 엔지니어링) 엔드포인트 — README「비공식 엔드포인트 사용 원칙」참고.
 * id = 소스 sitecoreId (dedupe 기준, 값 갱신 시 upsert).
 */
export const ukmtoIncidents = sqliteTable(
  "ukmto_incidents",
  {
    id: text("id").primaryKey(),
    incidentNumber: integer("incident_number"),
    /** Attack | Suspicious Activity | Advisory | Boarding | Hijack 등 */
    incidentTypeName: text("incident_type_name").notNull(),
    incidentTypeLevel: integer("incident_type_level"),
    /** Yellow | Red — 소스 표기 그대로 */
    pinColour: text("pin_colour"),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    region: text("region"),
    place: text("place"),
    vesselName: text("vessel_name"),
    vesselType: text("vessel_type"),
    vesselUnderPirateControl: integer("vessel_under_pirate_control").notNull().default(0),
    crewHeld: integer("crew_held"),
    detail: text("detail"),
    utcDateOfIncident: text("utc_date_of_incident"),
    utcDateCreated: text("utc_date_created"),
    ingestedAt: text("ingested_at").notNull(),
    /** 우리가 처음 확인한 시각 — 새 사건에만 채워진다 (이전 행은 null) */
    firstSeenAt: text("first_seen_at"),
  },
  (t) => ({
    geoIdx: index("idx_ukmto_geo").on(t.lat, t.lng),
    dateIdx: index("idx_ukmto_date").on(t.utcDateOfIncident),
  }),
);

/**
 * 레퍼런스 감시 — CSIS Beyond Parallel RSS · NTI WordPress REST 폴링.
 *
 * 속보 스트림(news_stream_*)과 분리한다. 이쪽은 분석·리포트라 수명이 길고,
 * 발행 후 조용히 갱신되는 일이 잦아 published_at 대신 updated_at으로 변경을 잡는다.
 * id = `{source}:{url 해시}` — 같은 글이 재발행돼도 한 행.
 */
export const referenceMonitorItems = sqliteTable(
  "reference_monitor_items",
  {
    id: text("id").primaryKey(),
    /** csis-beyond-parallel | nti | 38-north | amti | … */
    source: text("source").notNull(),
    sourceLabel: text("source_label").notNull(),
    /** rss | article | atomic-pulse | news | google-rss — 소스 내 구획 */
    channel: text("channel").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    summary: text("summary"),
    author: text("author"),
    categoriesJson: text("categories_json").notNull().default("[]"),
    /** 우리 도메인 매칭 태그 — dprk | plarf-silo | missile-test | nuclear | hub:PRK … */
    topicsJson: text("topics_json").notNull().default("[]"),
    relevance: integer("relevance").notNull().default(0),
    publishedAt: text("published_at"),
    updatedAt: text("updated_at"),
    firstSeenAt: text("first_seen_at").notNull(),
    ingestedAt: text("ingested_at").notNull(),
    /** CRINK hub — CHN | RUS | PRK | IRN */
    hub: text("hub"),
    placeId: text("place_id"),
    lat: real("lat"),
    lng: real("lng"),
    imageUrl: text("image_url"),
    thumbCredit: text("thumb_credit"),
  },
  (t) => ({
    sourceIdx: index("idx_reference_monitor_source").on(t.source, t.publishedAt),
    updatedIdx: index("idx_reference_monitor_updated").on(t.updatedAt),
    relevanceIdx: index("idx_reference_monitor_relevance").on(t.relevance, t.publishedAt),
    firstSeenIdx: index("idx_reference_monitor_first_seen").on(t.firstSeenAt),
    hubIdx: index("idx_reference_monitor_hub").on(t.hub, t.publishedAt),
  }),
);

/**
 * USNI·JSO 주간 함선 이동 보고서 (원문 메타).
 * 공개 API는 파생 사실만 — 원문 전문은 보관용.
 */
export const shipMovementReports = sqliteTable(
  "ship_movement_reports",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    sourceLabel: text("source_label").notNull(),
    url: text("url").notNull(),
    title: text("title").notNull(),
    titleKo: text("title_ko").notNull(),
    titleEn: text("title_en").notNull(),
    summaryKo: text("summary_ko"),
    summaryEn: text("summary_en"),
    publishedAt: text("published_at"),
    weekStart: text("week_start"),
    contentHash: text("content_hash").notNull(),
    rawExcerpt: text("raw_excerpt"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    sourceIdx: index("idx_ship_move_reports_source").on(t.source, t.publishedAt),
    weekIdx: index("idx_ship_move_reports_week").on(t.weekStart),
  }),
);

/**
 * 주간 함선 관측 — 승인 전에는 공개 지도에 올리지 않음.
 */
export const shipMovementObservations = sqliteTable(
  "ship_movement_observations",
  {
    id: text("id").primaryKey(),
    reportId: text("report_id").notNull(),
    vesselKey: text("vessel_key").notNull(),
    vesselName: text("vessel_name"),
    hullNumber: text("hull_number"),
    navyCode: text("navy_code"),
    navyLabelKo: text("navy_label_ko"),
    navyLabelEn: text("navy_label_en"),
    titleKo: text("title_ko").notNull(),
    titleEn: text("title_en").notNull(),
    summaryKo: text("summary_ko"),
    summaryEn: text("summary_en"),
    locationLabelKo: text("location_label_ko"),
    locationLabelEn: text("location_label_en"),
    missingLocationNoteKo: text("missing_location_note_ko"),
    missingLocationNoteEn: text("missing_location_note_en"),
    observedAt: text("observed_at"),
    locationStatus: text("location_status").notNull(),
    confidence: text("confidence").notNull(),
    vesselConfidence: text("vessel_confidence").notNull().default("low"),
    method: text("method").notNull().default("none"),
    mapEligible: integer("map_eligible").notNull().default(0),
    lat: real("lat"),
    lng: real("lng"),
    precisionKm: real("precision_km"),
    placeId: text("place_id"),
    evidenceJson: text("evidence_json").notNull().default("[]"),
    reviewStatus: text("review_status").notNull().default("pending"),
    reviewNote: text("review_note"),
    reviewedAt: text("reviewed_at"),
    weekStart: text("week_start"),
    source: text("source").notNull(),
    sourceUrl: text("source_url").notNull(),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    reviewIdx: index("idx_ship_move_obs_review").on(t.reviewStatus, t.updatedAt),
    weekIdx: index("idx_ship_move_obs_week").on(t.weekStart),
    vesselIdx: index("idx_ship_move_obs_vessel").on(t.vesselKey),
    geoIdx: index("idx_ship_move_obs_geo").on(t.lat, t.lng),
    reportIdx: index("idx_ship_move_obs_report").on(t.reportId),
  }),
);

/**
 * DeepState 우크라 점령 좌표 스냅샷 (LIVEUAMAP 전 임시).
 * 3일마다 좌표만 갱신 — 유저 GET에서 원본 API를 치지 않는다.
 */
export const deepstateOccupiedSnapshots = sqliteTable("deepstate_occupied_snapshots", {
  cacheKey: text("cache_key").primaryKey(),
  payloadJson: text("payload_json").notNull(),
  featureCount: integer("feature_count").notNull().default(0),
  fetchedAt: text("fetched_at").notNull(),
  source: text("source"),
  deepstateId: integer("deepstate_id"),
  ingestedAt: text("ingested_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

/**
 * 미 항모 위치 스냅샷 — USNI Fleet Tracker 등 공개 보도로 자동 갱신.
 * `/api/us-carriers`가 정적 seed보다 D1을 우선 읽는다.
 */
export const usCarrierSnapshots = sqliteTable("us_carrier_snapshots", {
  /** 단일 행 키: latest */
  cacheKey: text("cache_key").primaryKey(),
  /** JSON: UsCarrierSnapshotPayload */
  payloadJson: text("payload_json").notNull(),
  carrierCount: integer("carrier_count").notNull().default(0),
  updatedCount: integer("updated_count").notNull().default(0),
  fetchedAt: text("fetched_at").notNull(),
  source: text("source"),
  reportUrl: text("report_url"),
  ingestedAt: text("ingested_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

/**
 * 외국 항모·러시아 키로프급 기함 공개 위치 D1 오버라이드 (`drizzle/0069`).
 * `foreignCarriers.ts` 시드가 기본값이고, 3요소(HTTPS 출처 URL · 유효 as_of · 유효 좌표)와
 * 출처 등급(tier1~3, unverified 제외)을 통과한 행만 읽을 때 시드에 병합된다.
 */
export const navalPositionOverrides = sqliteTable("naval_position_overrides", {
  /** `FOREIGN_CARRIERS_SEED`의 id (예: cn-cv-16, ru-080, gb-r08) */
  shipId: text("ship_id").primaryKey(),
  status: text("status").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  locationKo: text("location_ko").notNull().default(""),
  locationEn: text("location_en").notNull().default(""),
  statusLabelKo: text("status_label_ko").notNull().default(""),
  statusLabelEn: text("status_label_en").notNull().default(""),
  noteKo: text("note_ko").notNull().default(""),
  asOf: text("as_of").notNull(),
  evidenceUrl: text("evidence_url").notNull(),
  sourceTier: text("source_tier").notNull(),
  updatedBy: text("updated_by").notNull().default(""),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

/**
 * NAVAREA in-force 경고 (JHOD / NGA TXT → cron 스냅샷 교체).
 * id = `{region}-{yy}-{num}` (예: XI-26-0330, IV-26-0695).
 */
export const navareaFeatures = sqliteTable(
  "navarea_features",
  {
    id: text("id").primaryKey(),
    region: text("region").notNull(),
    source: text("source").notNull(),
    warningDate: text("warning_date").notNull(),
    areaHint: text("area_hint"),
    description: text("description").notNull(),
    geometryType: text("geometry_type").notNull(),
    geojson: text("geojson").notNull(),
    radiusNm: real("radius_nm"),
    lat: real("lat"),
    lng: real("lng"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    regionIdx: index("idx_navarea_region").on(t.region),
    dateIdx: index("idx_navarea_date").on(t.warningDate),
    geoIdx: index("idx_navarea_geo").on(t.lat, t.lng),
  }),
);

/**
 * 군사 훈련 경보 — 공시·OSINT·(보너스) RF 다층.
 * 항적만으로 북·중·러·이란을 “정확”히 보는 용도가 아님.
 */
export const militaryExercises = sqliteTable(
  "military_exercises",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    summary: text("summary"),
    actorsJson: text("actors_json").notNull().default("[]"),
    coalition: text("coalition"),
    theater: text("theater"),
    lat: real("lat"),
    lng: real("lng"),
    geojson: text("geojson"),
    startsAt: text("starts_at"),
    endsAt: text("ends_at"),
    announcedAt: text("announced_at"),
    /** announced | announced_rf | announced_osint | unverified */
    confidence: text("confidence").notNull().default("announced"),
    sourcesJson: text("sources_json").notNull().default("[]"),
    rfGapNote: text("rf_gap_note"),
    active: integer("active").notNull().default(1),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    activeIdx: index("idx_military_exercises_active").on(t.active, t.announcedAt),
    theaterIdx: index("idx_military_exercises_theater").on(t.theater),
    geoIdx: index("idx_military_exercises_geo").on(t.lat, t.lng),
  }),
);

/**
 * 게스트 일일 예측 — 내일 긴장도 1위 전장 고르기 / 긴장도 UP·DOWN.
 * PK (target_date, kind, device_id) — 하루 1표 upsert.
 */
export const dailyRankPredictions = sqliteTable(
  "daily_rank_predictions",
  {
    targetDate: text("target_date").notNull(),
    /** theater | tension-dir */
    kind: text("kind").notNull(),
    deviceId: text("device_id").notNull(),
    /** theater id 또는 up|down */
    pickEntityId: text("pick_entity_id").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.targetDate, t.kind, t.deviceId] }),
    dateKindIdx: index("idx_daily_pred_date_kind").on(t.targetDate, t.kind),
  }),
);

/**
 * 매일 동일 문제 — 「내일 이 지표 긴장도는 오를까/내릴까」
 * target_date = 정산일(UTC). 전날 유저가 투표.
 */
export const dailyPrompts = sqliteTable("daily_prompts", {
  targetDate: text("target_date").primaryKey(),
  /** theater | chokepoint | world */
  subjectKind: text("subject_kind").notNull(),
  subjectId: text("subject_id").notNull(),
  labelKo: text("label_ko").notNull(),
  labelEn: text("label_en").notNull(),
  baselineScore: real("baseline_score").notNull().default(0),
  questionKo: text("question_ko").notNull(),
  questionEn: text("question_en").notNull(),
  createdAt: text("created_at").notNull(),
});

/** 예측 정산 집계 — 「어제 맞춘 N%」 */
export const dailyPredictionStats = sqliteTable(
  "daily_prediction_stats",
  {
    targetDate: text("target_date").notNull(),
    kind: text("kind").notNull(),
    total: integer("total").notNull().default(0),
    correct: integer("correct").notNull().default(0),
    correctPct: real("correct_pct").notNull().default(0),
    winnerEntityId: text("winner_entity_id"),
    resolvedAt: text("resolved_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.targetDate, t.kind] }),
  }),
);

/**
 * 벙커 감성지수 — UTC 날짜·device당 STABLE | BUNKER 1표.
 * 집계: bunker / total = 패닉 %.
 */
/**
 * 하단 기사 반응. 사람·기사·이모지당 한 표.
 * 놀람·흥미·더 보기는 등급이 아니다.
 */
export const newsArticleReactions = sqliteTable(
  "news_article_reactions",
  {
    articleId: text("article_id").notNull(),
    deviceId: text("device_id").notNull(),
    /** surprised | interested | more */
    reaction: text("reaction").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.articleId, t.deviceId, t.reaction] }),
    articleIdx: index("idx_news_article_reactions_article").on(t.articleId),
  }),
);

export const bunkerSentimentVotes = sqliteTable(
  "bunker_sentiment_votes",
  {
    voteDate: text("vote_date").notNull(),
    deviceId: text("device_id").notNull(),
    /** stable | bunker */
    pick: text("pick").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.voteDate, t.deviceId] }),
    dateIdx: index("idx_bunker_sentiment_date").on(t.voteDate),
  }),
);

/** Tzeva Adom / NEPTUN 공습경보 스냅샷 — soft rank 신호 */
export const airRaidAlerts = sqliteTable(
  "air_raid_alerts",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    theaterId: text("theater_id").notNull(),
    region: text("region"),
    title: text("title"),
    severity: integer("severity").notNull().default(3),
    alertAt: text("alert_at").notNull(),
    active: integer("active").notNull().default(0),
    detailJson: text("detail_json"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    theaterAtIdx: index("idx_air_raid_theater_at").on(t.theaterId, t.alertAt),
    sourceAtIdx: index("idx_air_raid_source_at").on(t.source, t.alertAt),
    ingestedIdx: index("idx_air_raid_ingested").on(t.ingestedAt),
  }),
);

/** 조사 사건 파일 — 현재 스냅샷 캐시 */
export const cases = sqliteTable(
  "cases",
  {
    id: text("id").primaryKey(),
    title: text("title"),
    eventType: text("event_type").notNull(),
    verdict: text("verdict").notNull(),
    rev: integer("rev").notNull().default(1),
    snapshotJson: text("snapshot_json").notNull(),
    /** 1이면 검색에 나온다. 편집자만 켠다(기본 0) */
    isPublic: integer("is_public").notNull().default(0),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    updatedIdx: index("idx_cases_updated").on(t.updatedAt),
    verdictIdx: index("idx_cases_verdict").on(t.verdict, t.updatedAt),
    publicIdx: index("idx_cases_public").on(t.isPublic, t.updatedAt),
  }),
);

/** 사건 파일 수정 이력 — 추가만, 덮어쓰기 없음 */
export const caseRevisions = sqliteTable(
  "case_revisions",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id").notNull(),
    rev: integer("rev").notNull(),
    at: text("at").notNull(),
    op: text("op").notNull(),
    payloadJson: text("payload_json").notNull(),
    reason: text("reason"),
  },
  (t) => ({
    caseRevIdx: index("idx_case_revisions_case_rev").on(t.caseId, t.rev),
  }),
);

/** NEPTUN 위협 좌표 샘플 — 조사 도구용 이력 (덮어쓰지 않음) */
export const neptunThreatSamples = sqliteTable(
  "neptun_threat_samples",
  {
    id: text("id").primaryKey(),
    threatId: text("threat_id").notNull(),
    threatType: text("threat_type"),
    lat: real("lat").notNull(),
    lon: real("lon").notNull(),
    heading: real("heading"),
    speedKmh: real("speed_kmh"),
    confidence: text("confidence"),
    sourceCount: integer("source_count"),
    uncertaintyKm: real("uncertainty_km"),
    sampledAt: text("sampled_at").notNull(),
    trailJson: text("trail_json"),
    detailJson: text("detail_json"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    threatAtIdx: index("idx_neptun_threat_samples_threat_at").on(t.threatId, t.sampledAt),
    atIdx: index("idx_neptun_threat_samples_at").on(t.sampledAt),
    geoAtIdx: index("idx_neptun_threat_samples_geo_at").on(t.lat, t.lon, t.sampledAt),
  }),
);

/** 공습 경보 시작·해제 구간 — Tzeva / NEPTUN 구역 경보 */
export const airRaidAlertIntervals = sqliteTable(
  "air_raid_alert_intervals",
  {
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    theaterId: text("theater_id").notNull(),
    regionKey: text("region_key").notNull(),
    regionName: text("region_name"),
    title: text("title"),
    category: integer("category"),
    startedAt: text("started_at").notNull(),
    endedAt: text("ended_at"),
    lastSeenAt: text("last_seen_at").notNull(),
    detailJson: text("detail_json"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    sourceRegionIdx: index("idx_air_raid_intervals_source_region").on(
      t.source,
      t.regionKey,
      t.startedAt,
    ),
    openIdx: index("idx_air_raid_intervals_open").on(t.source, t.endedAt, t.lastSeenAt),
    theaterAtIdx: index("idx_air_raid_intervals_theater_at").on(t.theaterId, t.startedAt),
  }),
);

/** 전장 일별 신호 집계 — FIRMS/GDELT prune 후에도 90일 기준선 유지 */
export const theaterSignalDaily = sqliteTable(
  "theater_signal_daily",
  {
    signalDate: text("signal_date").notNull(),
    theaterId: text("theater_id").notNull(),
    mentions: real("mentions").notNull().default(0),
    points: real("points").notNull().default(0),
    fireCount: real("fire_count").notNull().default(0),
    telegramCount: real("telegram_count").notNull().default(0),
    airRaidScore: real("air_raid_score").notNull().default(0),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.signalDate, t.theaterId] }),
    theaterIdx: index("idx_theater_signal_daily_theater").on(
      t.theaterId,
      t.signalDate,
    ),
  }),
);

/**
 * 경량 UI 이벤트 로그 — 공유 버튼 등 바이럴 기능이 실제로 눌리는지 확인용.
 * 개인식별 정보 없음(세션/유저 식별자 저장 안 함). 순수 append-only 카운팅 목적.
 */
export const uiEvents = sqliteTable(
  "ui_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** e.g. share_view_click | friction_card_share_success | mobile_home_view_toggle */
    event: text("event").notNull(),
    /** JSON: 부가 메타(예: {"to":"globe"}) — 없으면 null */
    metaJson: text("meta_json"),
    viewerMode: text("viewer_mode"),
    lang: text("lang"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    eventIdx: index("idx_ui_events_event").on(t.event),
    createdIdx: index("idx_ui_events_created").on(t.createdAt),
  }),
);

/**
 * 진행형 분쟁 타임라인 — cron이 GDELT(taiwan-tension 등)에서 휴리스틱 큐레이션.
 * PK (conflict_id, entry_date, id) — 날짜당 1~3행 상한은 앱/큐레이터가 강제.
 */
export const livingTimelineEntries = sqliteTable(
  "living_timeline_entries",
  {
    id: text("id").primaryKey(),
    conflictId: text("conflict_id").notNull(),
    entryDate: text("entry_date").notNull(),
    headlineKo: text("headline_ko").notNull(),
    headlineEn: text("headline_en").notNull(),
    sourceUrlsJson: text("source_urls_json"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    conflictDateIdx: index("idx_living_timeline_conflict_date").on(
      t.conflictId,
      t.entryDate,
    ),
    dateIdx: index("idx_living_timeline_date").on(t.entryDate),
  }),
);

/**
 * 웹 푸시 구독 — endpoint 단위. 개인정보 최소(UA·lang만 선택).
 */
export const pushSubscriptions = sqliteTable(
  "push_subscriptions",
  {
    endpoint: text("endpoint").primaryKey(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent"),
    lang: text("lang"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    updatedIdx: index("idx_push_subscriptions_updated").on(t.updatedAt),
  }),
);

/**
 * 앱 푸시 토큰 — FCM 등록 토큰 단위. 기기 식별 정보는 두지 않는다.
 */
export const nativePushTokens = sqliteTable(
  "native_push_tokens",
  {
    token: text("token").primaryKey(),
    platform: text("platform").notNull(),
    lang: text("lang"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    updatedIdx: index("idx_native_push_tokens_updated").on(t.updatedAt),
  }),
);

/** Cron / 빌드 실행 로그 */
export const ingestRuns = sqliteTable("ingest_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at"),
  firmsCount: integer("firms_count").default(0),
  gdeltCount: integer("gdelt_count").default(0),
  ok: integer("ok").notNull().default(0),
  error: text("error"),
  detailJson: text("detail_json"),
});

/**
 * 해협 사건 이력 — 사람 큐레이션(+선택 GDELT 후보).
 * 리플레이 UI·outcome 계산의 기준 사건. source_urls 없는 insert는 앱/스크립트에서 거부.
 */
export const straitEventHistory = sqliteTable(
  "strait_event_history",
  {
    id: text("id").primaryKey(),
    /** hormuz | red_sea_suez | malacca */
    straitId: text("strait_id").notNull(),
    occurredOn: text("occurred_on").notNull(),
    lat: real("lat").notNull(),
    lng: real("lng").notNull(),
    titleKo: text("title_ko").notNull(),
    titleEn: text("title_en").notNull(),
    /** attack | seizure | closure | accident | sanction | drill */
    kind: text("kind").notNull(),
    /** JSON: Array<{ label, url, publisher }> — 최소 1개 */
    sourceUrls: text("source_urls").notNull(),
    curatedBy: text("curated_by").notNull().default("human"),
    reviewed: integer("reviewed").notNull().default(0),
    isSynthetic: integer("is_synthetic").notNull().default(0),
    baselineWindowDays: integer("baseline_window_days").notNull().default(28),
    ingestedAt: text("ingested_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    straitDateIdx: index("idx_strait_event_strait_date").on(
      t.straitId,
      t.occurredOn,
    ),
    kindIdx: index("idx_strait_event_kind").on(t.straitId, t.kind),
    reviewedIdx: index("idx_strait_event_reviewed").on(t.reviewed),
  }),
);

/** IMF PortWatch 해협 일별 통행 — 리플레이 읽기 전용 적재분 */
export const straitTrafficDaily = sqliteTable(
  "strait_traffic_daily",
  {
    straitId: text("strait_id").notNull(),
    date: text("date").notNull(),
    vesselCount: real("vessel_count").notNull(),
    tankerCount: real("tanker_count"),
    capacityDwt: real("capacity_dwt"),
    sourceVintage: text("source_vintage").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.straitId, t.date] }),
    dateIdx: index("idx_strait_traffic_date").on(t.date),
  }),
);

/**
 * 사건별 결과(outcome) 캐시 — 통행·FRED 가격.
 * EvidenceBundle.observations 에 넣지 않음 (gate 입력 금지).
 */
export const eventOutcome = sqliteTable(
  "event_outcome",
  {
    eventId: text("event_id").notNull(),
    metric: text("metric").notNull(),
    horizon: text("horizon").notNull(),
    baselineValue: real("baseline_value"),
    observedValue: real("observed_value"),
    deltaPct: real("delta_pct"),
    sampleNote: text("sample_note"),
    computedAt: text("computed_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.eventId, t.metric, t.horizon] }),
    metricIdx: index("idx_event_outcome_metric").on(t.metric, t.horizon),
  }),
);

/** FRED 일별 시리즈 캐시 — 백필 전용 (Yahoo/CME 금지) */
export const fredDaily = sqliteTable(
  "fred_daily",
  {
    seriesId: text("series_id").notNull(),
    date: text("date").notNull(),
    value: real("value").notNull(),
    sourceVintage: text("source_vintage").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.seriesId, t.date] }),
  }),
);

export type FirmsFireRow = typeof firmsFires.$inferSelect;
export type NewFirmsFireRow = typeof firmsFires.$inferInsert;
export type UkraineControlPathRow = typeof ukraineControlPaths.$inferSelect;
export type NewUkraineControlPathRow = typeof ukraineControlPaths.$inferInsert;
export type UkraineControlBuildRow = typeof ukraineControlBuilds.$inferSelect;
export type NewsStreamSnapshotRow = typeof newsStreamSnapshots.$inferSelect;
export type NewsStreamItemRow = typeof newsStreamItems.$inferSelect;
export type VideoNewsSnapshotRow = typeof videoNewsSnapshots.$inferSelect;
export type AisVesselRow = typeof aisVessels.$inferSelect;
export type AdsbAircraftRow = typeof adsbAircraft.$inferSelect;
export type SubmarineTunnelRow = typeof submarineTunnels.$inferSelect;
export type DisputeHatchPathRow = typeof disputeHatchPaths.$inferSelect;
export type NewDisputeHatchPathRow = typeof disputeHatchPaths.$inferInsert;
export type TelegramAlertRow = typeof telegramAlerts.$inferSelect;
export type NewTelegramAlertRow = typeof telegramAlerts.$inferInsert;
export type BriefingPeriodStatsRow = typeof briefingPeriodStats.$inferSelect;
export type NewBriefingPeriodStatsRow = typeof briefingPeriodStats.$inferInsert;
export type DailyEntityRankRow = typeof dailyEntityRanks.$inferSelect;
export type NewDailyEntityRankRow = typeof dailyEntityRanks.$inferInsert;
export type SitrepEventRow = typeof sitrepEvents.$inferSelect;
export type NewSitrepEventRow = typeof sitrepEvents.$inferInsert;
export type DailyRankPredictionRow = typeof dailyRankPredictions.$inferSelect;
export type NewDailyRankPredictionRow = typeof dailyRankPredictions.$inferInsert;
export type DailyPredictionStatsRow = typeof dailyPredictionStats.$inferSelect;
export type NewDailyPredictionStatsRow = typeof dailyPredictionStats.$inferInsert;
export type DailyPromptRow = typeof dailyPrompts.$inferSelect;
export type NewDailyPromptRow = typeof dailyPrompts.$inferInsert;
export type BunkerSentimentVoteRow = typeof bunkerSentimentVotes.$inferSelect;
export type NewBunkerSentimentVoteRow = typeof bunkerSentimentVotes.$inferInsert;
export type UiEventRow = typeof uiEvents.$inferSelect;
export type NewUiEventRow = typeof uiEvents.$inferInsert;
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
export type NewPushSubscriptionRow = typeof pushSubscriptions.$inferInsert;
export type LivingTimelineEntryRow = typeof livingTimelineEntries.$inferSelect;
export type NewLivingTimelineEntryRow = typeof livingTimelineEntries.$inferInsert;
export type UkmtoIncidentRow = typeof ukmtoIncidents.$inferSelect;
export type NewUkmtoIncidentRow = typeof ukmtoIncidents.$inferInsert;
export type NavareaFeatureRow = typeof navareaFeatures.$inferSelect;
export type NewNavareaFeatureRow = typeof navareaFeatures.$inferInsert;
export type ReferenceMonitorItemRow = typeof referenceMonitorItems.$inferSelect;
export type NewReferenceMonitorItemRow = typeof referenceMonitorItems.$inferInsert;
export type ShipMovementReportRow = typeof shipMovementReports.$inferSelect;
export type NewShipMovementReportRow = typeof shipMovementReports.$inferInsert;
export type ShipMovementObservationRow = typeof shipMovementObservations.$inferSelect;
export type NewShipMovementObservationRow = typeof shipMovementObservations.$inferInsert;
export type DeepstateOccupiedSnapshotRow = typeof deepstateOccupiedSnapshots.$inferSelect;
export type UsCarrierSnapshotRow = typeof usCarrierSnapshots.$inferSelect;
export type NavalPositionOverrideDbRow = typeof navalPositionOverrides.$inferSelect;
export type MilitaryExerciseRow = typeof militaryExercises.$inferSelect;
export type NewMilitaryExerciseRow = typeof militaryExercises.$inferInsert;
export type StraitEventHistoryRow = typeof straitEventHistory.$inferSelect;
export type NewStraitEventHistoryRow = typeof straitEventHistory.$inferInsert;
export type StraitTrafficDailyRow = typeof straitTrafficDaily.$inferSelect;
export type NewStraitTrafficDailyRow = typeof straitTrafficDaily.$inferInsert;
export type EventOutcomeRow = typeof eventOutcome.$inferSelect;
export type NewEventOutcomeRow = typeof eventOutcome.$inferInsert;
export type FredDailyRow = typeof fredDaily.$inferSelect;
export type NewFredDailyRow = typeof fredDaily.$inferInsert;

/**
 * 보도 기준 전쟁위험(war risk) 보험료 — 기사 1건 = 1행 (`drizzle/0032_war_risk_quotes.sql`).
 * 공개 시세가 아니라 언론이 보도한 수치. 원문은 저장하지 않고 근거 구절 + 링크만.
 * 적재: workers/cron-ingest/src/warRisk.ts
 */
export const warRiskQuotes = sqliteTable(
  "war_risk_quotes",
  {
    id: text("id").primaryKey(),
    /** red-sea | hormuz | black-sea | taiwan-strait | malacca | other */
    region: text("region").notNull(),
    /** 선박 가치 대비 % (0.7 = 0.7%) */
    ratePct: real("rate_pct"),
    /** 범위 보도("7.5%-10%")의 상단 */
    rateHighPct: real("rate_high_pct"),
    ratePrevPct: real("rate_prev_pct"),
    usdPerVoyage: real("usd_per_voyage"),
    /** up | down | flat | null */
    direction: text("direction"),
    /** strong(hull value 명시) | medium */
    confidence: text("confidence").notNull(),
    quote: text("quote").notNull(),
    headline: text("headline").notNull(),
    url: text("url").notNull(),
    outlet: text("outlet"),
    feed: text("feed").notNull(),
    publishedAt: text("published_at"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    regionPubIdx: index("idx_war_risk_region_pub").on(t.region, t.publishedAt),
  }),
);

export type WarRiskQuoteDbRow = typeof warRiskQuotes.$inferSelect;

/**
 * 공식 문서 자동 수집 목록 (`drizzle/0042_official_doc_feed.sql`).
 * 각국 정부·기구 피드의 성명·공동성명·팩트시트·회담 요약 제목+링크+요약. 원문은 저장하지 않는다.
 * 적재: workers/cron-ingest/src/officialDocsIngest.ts
 */
export const officialDocFeed = sqliteTable(
  "official_doc_feed",
  {
    id: text("id").primaryKey(),
    issuerId: text("issuer_id").notNull(),
    kind: text("kind").notNull(),
    weight: text("weight").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    publishedAt: text("published_at"),
    summary: text("summary").notNull().default(""),
    /** 쉼표로 이은 희귀 지명 태그(hormuz,gaza…) */
    tags: text("tags").notNull().default(""),
    feed: text("feed").notNull(),
    /** 문서를 낸 기관(`drizzle/0043`). 한 목록에 여러 기관이 섞인 소스(연방관보)용. */
    agency: text("agency").notNull().default(""),
    /** 제목·요약의 한국어/영어 번역(`drizzle/0044`). 빈 문자열이면 아직 없음. 번역 시도는 translate_tries로 3번까지만. */
    titleKo: text("title_ko").notNull().default(""),
    titleEn: text("title_en").notNull().default(""),
    summaryKo: text("summary_ko").notNull().default(""),
    summaryEn: text("summary_en").notNull().default(""),
    translateTries: integer("translate_tries").notNull().default(0),
    /** 원본 파일(PDF) 보관(`drizzle/0045`): R2 객체 키·받은 시각·SHA-256. 빈 문자열이면 아직 없음. */
    fileKey: text("file_key").notNull().default(""),
    fileType: text("file_type").notNull().default(""),
    fileBytes: integer("file_bytes").notNull().default(0),
    fileSha256: text("file_sha256").notNull().default(""),
    fileFetchedAt: text("file_fetched_at").notNull().default(""),
    fileSourceUrl: text("file_source_url").notNull().default(""),
    fileTries: integer("file_tries").notNull().default(0),
    /** 웹 아카이브(archive.org) 보관본 주소 — 시각이 찍힌 제3자 사본 */
    archiveUrl: text("archive_url").notNull().default(""),
    archiveTries: integer("archive_tries").notNull().default(0),
    /**
     * 발행 기관이 올린 원문 PDF 주소(`drizzle/0047`). `url`(원문 페이지)과 다른 칸이다. 빈 문자열이면 PDF가 없다.
     * 0045의 file_source_url은 우리가 R2에 보관한 파일의 출처라 뜻이 다르다.
     */
    pdfUrl: text("pdf_url").notNull().default(""),
    /**
     * 발행처 피드가 직접 싣는 공식 사진·영상 주소(`drizzle/0067`). https 주소만 저장하고, 없으면 빈 문자열이다.
     * media_type은 "image" | "video" | "" 이고 media_thumb_url은 영상의 대표 이미지(있을 때만)다.
     */
    mediaUrl: text("media_url").notNull().default(""),
    mediaType: text("media_type").notNull().default(""),
    mediaThumbUrl: text("media_thumb_url").notNull().default(""),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    pubIdx: index("idx_official_doc_feed_pub").on(t.publishedAt),
    issuerIdx: index("idx_official_doc_feed_issuer").on(t.issuerId, t.publishedAt),
  }),
);

export type OfficialDocFeedRow = typeof officialDocFeed.$inferSelect;

/** 공식 문서 수집 피드별 마지막 결과(`drizzle/0042`). 어느 사이트가 워커에서 막히는지 보려고 남긴다. */
export const officialDocPoll = sqliteTable("official_doc_poll", {
  feed: text("feed").primaryKey(),
  checkedAt: text("checked_at").notNull(),
  ok: integer("ok").notNull().default(0),
  items: integer("items").notNull().default(0),
  error: text("error"),
});

/**
 * 선박 신원 — aisstream 정적 메시지의 IMO·호출부호 (`drizzle/0033_vessel_identity.sql`).
 * MMSI 당 1행. 적재: workers/cron-ingest/src/vesselIdentity.ts
 */
export const vesselIdentity = sqliteTable(
  "vessel_identity",
  {
    mmsi: text("mmsi").primaryKey(),
    imo: text("imo"),
    callSign: text("call_sign"),
    shipName: text("ship_name"),
    shipType: integer("ship_type"),
    source: text("source").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    imoIdx: index("idx_vessel_identity_imo").on(t.imo),
  }),
);

/**
 * 이메일 다이제스트 구독 — 확인 메일 전 pending (`drizzle/0034_email_subscribers.sql`).
 * 발송: workers/cron-ingest/src/emailSub.ts. 주소는 소문자.
 * 국가·언어는 브리핑 판(kr | global-en)과 발송 언어를 가른다 — `src/lib/emailGeo.ts`.
 * 글로벌 판은 영어 원문이고, `en`이 아닌 언어 구독자에게는 언어당 하루 한 번 번역해 보낸다(`src/lib/insight/briefLocale.ts`).
 */
export const emailSubscribers = sqliteTable(
  "email_subscribers",
  {
    email: text("email").primaryKey(),
    /** 브리핑 언어 — `ko`(KR 브리핑)·`en`(글로벌 영어) 또는 번역 언어(ja·de·fr·es·pt·it·zh-TW·zh-CN·ar·tr·vi·th·id·pl·uk·nl·sv·ru·he·fa). `src/lib/emailGeo.ts` */
    lang: text("lang").notNull().default("ko"),
    /** 접속 국가 ISO 3166-1 alpha-2 대문자 두 글자. 모르면 빈 문자열(`drizzle/0046`) */
    country: text("country").notNull().default(""),
    /** pending | active | unsubscribed */
    status: text("status").notNull().default("pending"),
    confirmToken: text("confirm_token"),
    unsubToken: text("unsub_token").notNull(),
    createdAt: text("created_at").notNull(),
    confirmedAt: text("confirmed_at"),
    unsubscribedAt: text("unsubscribed_at"),
    confirmSentAt: text("confirm_sent_at"),
    /** 수집·이용 동의를 체크하고 신청한 시각 */
    consentAt: text("consent_at"),
    /** 아침 트레이더 노트에서 어느 절까지 싣는지 — free | signal | pro | desk (`drizzle/0063_trader_mail`) */
    plan: text("plan").notNull().default("free"),
    /** Desk — 찍어둔 자산·거점 토큰(쉼표 구분) */
    deskWatchlist: text("desk_watchlist").notNull().default(""),
  },
  (t) => ({
    statusIdx: index("idx_email_sub_status").on(t.status),
  }),
);

/** 아침 트레이더 노트의 공용 AI 1줄 캐시 — (날짜, 플랜, 언어) 하나에 한 줄 (`drizzle/0063_trader_mail`) */
export const traderMailSummaries = sqliteTable(
  "trader_mail_summaries",
  {
    dateKey: text("date_key").notNull(),
    plan: text("plan").notNull(),
    lang: text("lang").notNull(),
    summaryText: text("summary_text").notNull(),
    source: text("source").notNull().default("ai"),
    model: text("model"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    keyIdx: uniqueIndex("idx_trader_mail_summaries_key").on(t.dateKey, t.plan, t.lang),
  }),
);

/** 정기 심층 보고서가 남기는 아침용 요약 — 모닝 메일 한 통이 이 절을 싣는다 (`drizzle/0063_trader_mail`) */
export const traderMailDeepDigests = sqliteTable(
  "trader_mail_deep_digests",
  {
    dateKey: text("date_key").notNull(),
    category: text("category").notNull(),
    lang: text("lang").notNull(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    sections: integer("sections").notNull().default(6),
    source: text("source").notNull().default("rules"),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    keyIdx: uniqueIndex("idx_trader_mail_deep_digests_key").on(t.dateKey, t.category, t.lang),
  }),
);

/** 한국시간 날짜당 다이제스트 1회 */
export const emailDigestRuns = sqliteTable("email_digest_runs", {
  windowDate: text("window_date").primaryKey(),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at"),
  incidentCount: integer("incident_count").notNull().default(0),
  quoteCount: integer("quote_count").notNull().default(0),
  recipientCount: integer("recipient_count").notNull().default(0),
  sent: integer("sent").notNull().default(0),
  error: text("error"),
});

/**
 * 해상 기상 — NOAA GFS-Wave 해역 대표 지점별 예보 (`drizzle/0036_marine_weather.sql`).
 * 적재: workers/cron-ingest/src/marineWeather.ts · 지점: src/lib/marineWeather/zones.ts
 */
export const marineWeather = sqliteTable(
  "marine_weather",
  {
    cycle: text("cycle").notNull(),
    fhour: integer("fhour").notNull(),
    validTime: text("valid_time").notNull(),
    pointId: text("point_id").notNull(),
    region: text("region").notNull(),
    gridLat: real("grid_lat").notNull(),
    gridLng: real("grid_lng").notNull(),
    offsetCells: real("offset_cells").notNull(),
    hsM: real("hs_m"),
    periodS: real("period_s"),
    dirDeg: real("dir_deg"),
    windMs: real("wind_ms"),
    windDirDeg: real("wind_dir_deg"),
    swellM: real("swell_m"),
    windWaveM: real("wind_wave_m"),
    ingestedAt: text("ingested_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.cycle, t.fhour, t.pointId] }),
    regionValidIdx: index("idx_marine_weather_region_valid").on(t.region, t.validTime),
  }),
);

export type MarineWeatherDbRow = typeof marineWeather.$inferSelect;

/**
 * 사안 하단 토론 — 댓글·답글 (`drizzle/0048_case_comments.sql`).
 * 답글은 parent_id 한 단계만. 지운 글은 행을 지우지 않고 deleted_at만 채운다.
 * 브라우저 토큰·접속 IP는 원문 대신 해시만 남긴다.
 */
export const caseComments = sqliteTable(
  "case_comments",
  {
    id: text("id").primaryKey(),
    caseId: text("case_id").notNull(),
    parentId: text("parent_id"),
    nickname: text("nickname").notNull(),
    body: text("body").notNull(),
    clientTokenHash: text("client_token_hash").notNull(),
    clientIpHash: text("client_ip_hash").notNull(),
    createdAt: text("created_at").notNull(),
    deletedAt: text("deleted_at"),
  },
  (t) => ({
    caseIdx: index("idx_case_comments_case").on(t.caseId, t.createdAt),
    parentIdx: index("idx_case_comments_parent").on(t.parentId, t.createdAt),
    tokenIdx: index("idx_case_comments_token").on(t.clientTokenHash, t.createdAt),
    ipIdx: index("idx_case_comments_ip").on(t.clientIpHash, t.createdAt),
  }),
);

export type CaseCommentDbRow = typeof caseComments.$inferSelect;
export type NewCaseCommentDbRow = typeof caseComments.$inferInsert;

/**
 * 드론 공격 자동기록 — 개전일 기준 하루 한 줄 (`drizzle/0049_drone_war_stats.sql`).
 * uav_kills 는 총참모부 일일 UAV 격추, launched 는 공군 발표(또는 mapa.ua) 기준
 * 장거리 공격 드론 발사 수. 값이 없는 칸은 0이 아니라 NULL 로 둔다.
 */
export const droneDailyStats = sqliteTable(
  "drone_daily_stats",
  {
    day: text("day").primaryKey(),
    warDay: integer("war_day"),
    uavKills: integer("uav_kills"),
    uavTotal: integer("uav_total"),
    launched: integer("launched"),
    launchedDestroyed: integer("launched_destroyed"),
    hitLocations: integer("hit_locations"),
    mapaLaunched: integer("mapa_launched"),
    mapaShotDown: integer("mapa_shot_down"),
    mapaDrones: integer("mapa_drones"),
    source: text("source"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    dayIdx: index("idx_drone_daily_stats_day").on(t.day),
  }),
);

export type DroneDailyStatsRow = typeof droneDailyStats.$inferSelect;

/** 시간별 자동기록 — 10분 크론이 그 시간 칸에 늘어난 격추 누계와 시작된 공습을 더한다. */
export const droneHourlyLogs = sqliteTable(
  "drone_hourly_logs",
  {
    hourBucket: text("hour_bucket").primaryKey(),
    startedAttacks: integer("started_attacks").notNull().default(0),
    launched: integer("launched"),
    launchedDestroyed: integer("launched_destroyed"),
    hitLocations: integer("hit_locations"),
    uavKills: integer("uav_kills"),
    uavTotal: integer("uav_total"),
    mapaDrones: integer("mapa_drones"),
    source: text("source"),
    recordedAt: text("recorded_at").notNull(),
  },
  (t) => ({
    hourIdx: index("idx_drone_hourly_logs_hour").on(t.hourBucket),
  }),
);

export type DroneHourlyLogRow = typeof droneHourlyLogs.$inferSelect;

/**
 * 장기 사안에 쌓이는 자료(`drizzle/0052_issue_materials.sql`). 추가만 하고 지우지 않는다.
 * 원본(official_doc_feed 180일, 연구기관 피드 60일)이 지워져도 사안의 기록은 남는다. 적재: `/api/issues/collect`.
 */
export const issueMaterials = sqliteTable(
  "issue_materials",
  {
    id: text("id").primaryKey(),
    issueId: text("issue_id").notNull(),
    kind: text("kind").notNull(),
    sourceId: text("source_id").notNull(),
    source: text("source").notNull(),
    title: text("title").notNull(),
    titleKo: text("title_ko").notNull().default(""),
    url: text("url").notNull(),
    publishedAt: text("published_at").notNull().default(""),
    firstSeenAt: text("first_seen_at").notNull(),
    quote: text("quote").notNull().default(""),
    docKind: text("doc_kind").notNull().default(""),
  },
  (t) => ({
    issuePubIdx: index("idx_issue_materials_issue_pub").on(t.issueId, t.publishedAt),
    issueSeenIdx: index("idx_issue_materials_issue_seen").on(t.issueId, t.firstSeenAt),
  }),
);

/** 장기 사안 자료 모으기 실행 기록 — 너무 자주 돌지 않게 마지막 실행 시각을 본다 */
export const issueCollectRuns = sqliteTable("issue_collect_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  startedAt: text("started_at").notNull(),
  officialSeen: integer("official_seen").notNull().default(0),
  researchSeen: integer("research_seen").notNull().default(0),
  inserted: integer("inserted").notNull().default(0),
  error: text("error"),
});

/**
 * 장기 사안 짧은 요약(AI) — 사안·언어마다 한 줄. 읽은 자료 묶음(basis_key)이 바뀌어도 6시간 안에는 다시 쓰지 않는다.
 * sentences는 [{text, refs}] JSON, sources는 읽은 자료 목록 JSON.
 */
export const issueSummaries = sqliteTable(
  "issue_summaries",
  {
    issueId: text("issue_id").notNull(),
    lang: text("lang").notNull(),
    basisKey: text("basis_key").notNull(),
    sentences: text("sentences").notNull(),
    sources: text("sources").notNull(),
    model: text("model").notNull().default(""),
    generatedAt: text("generated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.issueId, t.lang] }),
  }),
);

/**
 * LLM 결과 캐시 (D1) — 웹에서 클릭할 때 서버 키로 만든 짧은 글을 인스턴스 사이에서 재사용한다.
 * 프로세스 메모리 캐시는 워커 인스턴스마다 따로라서, 같은 사건·문서를 다시 열면
 * 다른 인스턴스가 같은 글을 또 사 오는 일이 있었다. 그 중복 과금을 막는 표다.
 * payload_json 은 응답 본문(JSON), expires_at 은 epoch 밀리초.
 */
export const llmResultCache = sqliteTable(
  "llm_result_cache",
  {
    cacheKey: text("cache_key").primaryKey(),
    /** 어느 경로가 쓴 값인지 — deep-report-brief, official-doc-brief, dossier-claims, lamp-narrative */
    kind: text("kind").notNull(),
    model: text("model"),
    payloadJson: text("payload_json").notNull(),
    createdAt: text("created_at").notNull(),
    /** epoch ms. 지나면 읽지 않고 지운다 */
    expiresAt: integer("expires_at").notNull(),
  },
  (t) => ({
    expiresIdx: index("idx_llm_result_cache_expires").on(t.expiresAt),
    kindIdx: index("idx_llm_result_cache_kind").on(t.kind),
  }),
);

/**
 * 유료 API 원천별 UTC 일자 호출 수 (drizzle/0058).
 * 트래픽 폭증 때 유료 원천 호출이 방문자 수만큼 늘지 않게, upstream 요청 직전에
 * src/lib/paidApiGuard.ts 가 calls 를 1 늘리고 상한(cap)에 닿으면 호출을 멈춘다.
 * 인메모리가 아니라 D1 이라 서버리스 인스턴스가 함께 쓴다.
 */
export const paidApiDailyUsage = sqliteTable(
  "paid_api_daily_usage",
  {
    /** adsb | marinetraffic | datalastic | opensky */
    source: text("source").notNull(),
    /** UTC YYYY-MM-DD */
    day: text("day").notNull(),
    calls: integer("calls").notNull().default(0),
    /** 처음 상한에 닿은 시각 (UTC ISO). 안 닿았으면 null */
    cappedAt: text("capped_at"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.source, t.day] }),
    dayIdx: index("idx_paid_api_daily_usage_day").on(t.day),
  }),
);

/**
 * 유료 번역 API의 UTC 일자 글자 수 사용량 (drizzle/0059).
 * src/lib/translateGuard.ts 가 유료 공급자(DeepL·Google Cloud)를 부르기 직전에 used_chars 를
 * 원자적으로 늘리고, 하루 상한(TRANSLATE_DAILY_CHAR_BUDGET)에 닿으면 번역하지 않는다.
 * 인메모리가 아니라 D1 이라 서버리스·워커 인스턴스가 여럿이어도 한도를 함께 센다.
 */
export const translateDailyUsage = sqliteTable("translate_daily_usage", {
  /** UTC YYYY-MM-DD */
  day: text("day").primaryKey().notNull(),
  /** 그날 예약한 글자 수 합 */
  usedChars: integer("used_chars").notNull().default(0),
  /** 처음 상한에 닿은 시각 (UTC ISO). 안 닿았으면 null */
  cappedAt: text("capped_at"),
  updatedAt: text("updated_at").notNull(),
});

/**
 * 서버 키 Claude 호출의 UTC 일자 사용량 (drizzle/0060).
 * src/lib/llm/llmCallGuard.ts 가 Anthropic 을 부르기 직전에 calls 를 원자적으로 1 늘리고,
 * 하루 상한(LLM_DAILY_CAP)에 닿으면 호출하지 않고 규칙 폴백을 돌려준다.
 * 인메모리가 아니라 D1 이라 서버리스 인스턴스가 여럿이어도 한도를 함께 센다.
 */
export const llmDailyUsage = sqliteTable("llm_daily_usage", {
  /** UTC YYYY-MM-DD */
  day: text("day").primaryKey().notNull(),
  /** 그날 예약한 Claude 호출 수 */
  calls: integer("calls").notNull().default(0),
  /** 처음 상한에 닿은 시각 (UTC ISO). 안 닿았으면 null */
  cappedAt: text("capped_at"),
  updatedAt: text("updated_at").notNull(),
});

/**
 * 속보·급변 판정 적중 기록표 — 알림이 울린 순간의 판정과 그때의 확률 (drizzle/0056).
 *
 * append-only. 고치지 않고, 채점 결과는 `verdict_track_checkpoint`에 따로 쌓는다.
 * 판정 글자만이 아니라 판정의 입력(보도·큰손 사실)을 함께 두어, 규칙이 바뀌어도 다시 채점할 수 있다.
 */
export const verdictTrackRecord = sqliteTable(
  "verdict_track_record",
  {
    /** `${marketId}:${spikeAt}:${algoVersion}` */
    id: text("id").primaryKey(),
    source: text("source").notNull(),
    marketId: text("market_id").notNull(),
    conditionId: text("condition_id"),
    tokenId: text("token_id").notNull(),
    question: text("question").notNull(),
    marketUrl: text("market_url"),
    endDate: text("end_date"),
    /** spike | drop */
    direction: text("direction").notNull(),
    pFrom: real("p_from").notNull(),
    pTo: real("p_to").notNull(),
    deltaPp: real("delta_pp").notNull(),
    windowSec: integer("window_sec").notNull(),
    spikeAt: integer("spike_at").notNull(),
    /** news | whale | unknown — 입력에서 서버가 다시 뽑은 글자 */
    verdictKind: text("verdict_kind").notNull(),
    /** JSON: { hasNews, newsAt, newsSource, pressEmpty, whaleUsd, whaleAt, whaleSide } */
    verdictInputs: text("verdict_inputs").notNull(),
    algoVersion: text("algo_version").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => ({
    spikeAtIdx: index("idx_vtr_spike_at").on(t.spikeAt),
    marketIdx: index("idx_vtr_market").on(t.marketId, t.spikeAt),
  }),
);

/**
 * 창 닫아도 울리는 교차 조건 경보 구독 (drizzle/0061).
 *
 * 규칙 하나 × 채널 하나(push | email) = 한 행. `rule_json`은 화면의 ConditionalRule JSON이고,
 * 서버 크론이 같은 판정 함수(evaluateConditionalRule)로 이 조건을 대신 본다.
 * `cooldown_until`은 UTC ISO 문자열 — 발송 뒤 6시간으로 갱신해 중복 발송을 막는다.
 */
export const conditionalAlertSubscriptions = sqliteTable(
  "conditional_alert_subscriptions",
  {
    id: text("id").primaryKey(),
    clientKey: text("client_key").notNull(),
    ruleId: text("rule_id").notNull(),
    ruleJson: text("rule_json").notNull(),
    /** push | email */
    channel: text("channel").notNull(),
    pushEndpoint: text("push_endpoint"),
    email: text("email"),
    lang: text("lang").notNull().default("ko"),
    unsubscribeToken: text("unsubscribe_token").notNull(),
    enabled: integer("enabled").notNull().default(1),
    lastTriggeredAt: text("last_triggered_at"),
    cooldownUntil: text("cooldown_until"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    uniqueIdx: uniqueIndex("idx_cond_alert_subs_unique").on(t.clientKey, t.ruleId, t.channel),
    activeIdx: index("idx_cond_alert_subs_active").on(t.enabled, t.cooldownUntil),
    tokenIdx: index("idx_cond_alert_subs_token").on(t.unsubscribeToken),
    endpointIdx: index("idx_cond_alert_subs_endpoint").on(t.pushEndpoint),
    emailIdx: index("idx_cond_alert_subs_email").on(t.email),
  }),
);

/**
 * 원인 미상 선행신호 → 후속 속보 교차확인 재알림 대기열 (drizzle/0062).
 *
 * 브라우저 localStorage의 대기열(`vg_retroactive_followup_v1`)이 원본이고, 아직 안 울린
 * 신호만 여기에 올라온다. 5분 크론이 사이트의 기존 읽기 API만 읽어 같은 순수 판정 함수로
 * 후속 속보를 찾고, 맞으면 `push_subscriptions`의 키로 웹 푸시를 한 통 보낸다.
 */
export const retroactiveFollowupWatches = sqliteTable(
  "retroactive_followup_watches",
  {
    id: text("id").primaryKey(),
    clientKey: text("client_key").notNull(),
    watchId: text("watch_id").notNull(),
    watchJson: text("watch_json").notNull(),
    pushEndpoint: text("push_endpoint").notNull(),
    lang: text("lang").notNull().default("ko"),
    enabled: integer("enabled").notNull().default(1),
    firedAt: text("fired_at"),
    firedNewsJson: text("fired_news_json"),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (t) => ({
    uniqueIdx: uniqueIndex("idx_retro_followup_unique").on(t.clientKey, t.watchId),
    dueIdx: index("idx_retro_followup_due").on(t.enabled, t.firedAt, t.expiresAt),
    endpointIdx: index("idx_retro_followup_endpoint").on(t.pushEndpoint),
  }),
);
/**
 * 5분 크론이 선행신호 대기열(`retroactive_followup_watches`)을 마지막으로 훑은 시각 (drizzle/0065).
 *
 * 대기열이 비어 있으면 크론이 아무것도 쓰지 않아 「지금 돌고 있는지」를 밖에서 볼 수 없었다.
 * 크론(`runRetroactiveFollowups`)이 실행 때마다 `id='retro_followup'` 한 줄의 `last_scan_at`을
 * 덮어쓴다. 표가 없으면(마이그레이션 전) 읽는 쪽은 null을 돌려주고 「스캔 시각 미기록」으로 적는다.
 */
export const leadTimeScanState = sqliteTable(
  "lead_time_scan_state",
  {
    id: text("id").primaryKey(),
    lastScanAt: text("last_scan_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
);


/** 체크포인트 채점 — 24시간·7일. 값이 없거나 때가 안 됐으면 행이 없다(0으로 채우지 않는다) */
export const verdictTrackCheckpoint = sqliteTable(
  "verdict_track_checkpoint",
  {
    recordId: text("record_id").notNull(),
    horizonHours: integer("horizon_hours").notNull(),
    checkpointAt: integer("checkpoint_at").notNull(),
    /** held | partial | reverted | resolved | unknown */
    status: text("status").notNull(),
    pAt: real("p_at"),
    priceAt: integer("price_at"),
    deltaPp: real("delta_pp"),
    retention: real("retention"),
    /** yes | no */
    resolvedOutcome: text("resolved_outcome"),
    /** data-api | gamma | none */
    source: text("source").notNull(),
    note: text("note"),
    evaluatedAt: text("evaluated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.recordId, t.horizonHours] }),
    statusIdx: index("idx_vtc_status").on(t.status, t.evaluatedAt),
  }),
);

/**
 * 신호별 일별 기준선 표본 (drizzle/0064) — 평시 대비 이상 배수(×N.N) 계산용.
 *
 * `metric` 예: `thermal_frp:zaporizhzhia-npp` (시설 반경 30km의 그날 최대 FRP, MW).
 * 크론 워커가 이미 수집한 무료 자료에서 하루 한 행씩 쌓고, API 라우트가 지난 날들만
 * 평균·표준편차로 읽어 현재 값과 비교한다. 표본이 모자라면 화면은 「기준선 수집 중」이다.
 */
export const signalBaselineDaily = sqliteTable(
  "signal_baseline_daily",
  {
    metric: text("metric").notNull(),
    /** YYYY-MM-DD (UTC) */
    day: text("day").notNull(),
    value: real("value").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.metric, t.day] }),
    dayIdx: index("idx_signal_baseline_daily_day").on(t.day),
  }),
);

/**
 * 전세계 10° 격자 · 시간별 평시 기준선 표본 (drizzle/0070) — 평시 대비 이상 배수(Nx) 판정용.
 *
 * 크론 워커가 이미 받아 둔 D1 자료(adsb_aircraft · ais_vessels · firms_fires · navarea_features)에서
 * 1시간에 한 번, 값이 0보다 큰 셀만 한 행씩 upsert 한다. 보관 35일.
 * `bucket_hour` 는 UTC `YYYY-MM-DDTHH`, `cell_id` 는 남서 모서리 기준 `g10:<lat>:<lng>`.
 * `metric` 은 adsb_mil | tanker | ais_vessel | firms_hotspot | navarea 이고,
 * `meta:rollup_hour` 행은 그 시간에 집계를 이미 했는지 표시하는 표식이다(응답에는 쓰지 않는다).
 */
export const signalBaselineHourly = sqliteTable(
  "signal_baseline_hourly",
  {
    bucketHour: text("bucket_hour").notNull(),
    cellId: text("cell_id").notNull(),
    metric: text("metric").notNull(),
    value: real("value").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.bucketHour, t.cellId, t.metric] }),
    cellIdx: index("idx_signal_baseline_hourly_cell").on(t.cellId, t.metric, t.bucketHour),
    metricIdx: index("idx_signal_baseline_hourly_metric").on(t.metric, t.bucketHour),
  }),
);

/**
 * 사건 배지 판정 적중률 (drizzle/0066).
 *
 * 속보에 처음 붙은 확인 배지(확인·유력·단독 보도·자료 없음)를 그 순간 저장하고, 나중에 같은
 * 사건의 배지가 유지·상향·하향했는지 또는 철회·정정·반박 기사가 나왔는지로 채점한다.
 * `outcome`이 NULL이면 채점 전(대기)이다 — 적중·오보 어느 분모에도 넣지 않는다.
 * 같은 사건·같은 규칙 판(algo_version)은 한 번만 쌓이고, 채점 값은 처음 한 번만 적는다.
 */
export const verdictAccuracyRecords = sqliteTable(
  "verdict_accuracy_records",
  {
    /** `${algo_version}:${cluster_id}` */
    id: text("id").primaryKey(),
    clusterId: text("cluster_id").notNull(),
    algoVersion: text("algo_version").notNull(),
    /** confirmed | likely | solo | nodata */
    verdict: text("verdict").notNull(),
    independentCount: integer("independent_count").notNull().default(0),
    /** JSON: string[] */
    sourcesJson: text("sources_json").notNull(),
    title: text("title").notNull(),
    link: text("link"),
    theater: text("theater"),
    firstSeenAt: integer("first_seen_at").notNull(),
    recordedAt: text("recorded_at").notNull(),
    /** held | upgraded | retracted | NULL(대기) */
    outcome: text("outcome"),
    outcomeReason: text("outcome_reason"),
    observedVerdict: text("observed_verdict"),
    observedAt: integer("observed_at"),
    evaluatedAt: text("evaluated_at"),
  },
  (t) => ({
    uniqueIdx: uniqueIndex("idx_var_cluster_algo").on(t.clusterId, t.algoVersion),
    outcomeIdx: index("idx_var_outcome").on(t.outcome, t.evaluatedAt),
    firstSeenIdx: index("idx_var_first_seen").on(t.firstSeenAt),
    algoIdx: index("idx_var_algo").on(t.algoVersion, t.firstSeenAt),
  }),
);
