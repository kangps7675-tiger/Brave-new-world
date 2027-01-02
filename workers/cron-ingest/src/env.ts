/// <reference types="@cloudflare/workers-types" />
/** Cloudflare Worker bindings for conflict-view-ingest */

export type IngestEnv = {
  DB: D1Database;
  /** 공식 문서 원본 파일(PDF) 보관용 R2. 웹앱과 같은 버킷(conflict-view-data)의 official-docs/ 아래에 둔다. 없으면 파일 보관만 건너뛴다. */
  DATA_BUCKET?: R2Bucket;
  /** Cloudflare Browser Rendering. 공식 문서의 웹페이지를 PDF로 찍을 때만 쓴다(미·영 문서). 없으면 그 단계만 건너뛴다. */
  BROWSER?: Fetcher;
  /** NASA FIRMS map key ??set via `wrangler secret put NASA_FIRMS_API_KEY` */
  NASA_FIRMS_API_KEY?: string;
  /** 미 의회 API(api.congress.gov) 열쇠 — 공식 문서 수집의 의회 법안(/v3/bill)에만 쓴다. 없으면 법안 수집만 건너뛴다 */
  CONGRESS_API_KEY?: string;
  FIRMS_MAP_KEY?: string;
  /**
   * ?ë HTTP ?¸ë¦¬ê±°ì© bearer ?í¬ë¦?
   * **?ë¡?ì ?ì** ??ë¯¸ì¤????/runÂ·/push/sendÂ·/trackÂ·/backfill-baseline ???ë? 401.
   * `npx wrangler secret put INGEST_CRON_SECRET -c wrangler.ingest.toml`
   */
  INGEST_CRON_SECRET?: string;
  /**
   * ë¡ì»¬ ê°ë° ?ì© ?ì¶êµ? `.dev.vars` ??"true" ë¡??ë©´ ?í¬ë¦??ì´???ë ?¸ë¦¬ê±??ì©.
   * **?ë¡?ì?ë ?ë? ?¤ì ?ì? ë§?ê²?**
   */
  ALLOW_UNAUTHENTICATED_INGEST?: string;
  /**
   * Next ?±ì ?´ì¤ ?ë° URL.
   * ?? https://your-app.example/api/news-stream/warm
   * ?¤ì  ??Cron??FIRMS/GDELT ì§í POSTë¡?D1 ?´ì¤ ?¤ë?·ì ì±ì´??
   */
  NEWS_WARM_URL?: string;
  /**
   * Next ?ì???´ì¤ ?ë° URL (YouTube Atom ë©í? ??D1)
   * ?? https://your-app.example/api/video-news/warm
   */
  VIDEO_NEWS_WARM_URL?: string;
  /**
   * Next AIS ?ë° URL (MarineTraffic ??D1)
   * ?? https://your-app.example/api/ais/warm
   */
  AIS_WARM_URL?: string;
  /**
   * Next ADS-B ?ë° URL (mil + civ hubs ??D1)
   * ?? https://your-app.example/api/adsb/warm
   */
  ADSB_WARM_URL?: string;
  /**
   * Next ?´ì??°ë ?ë ?ë°
   * ?? https://your-app.example/api/submarine-tunnels/warm
   */
  TUNNELS_WARM_URL?: string;
  /**
   * ë¶ìÂ·ì¤ë(?´ë?) ?ì  hatch ?¬ë¹??   * ?? https://your-app.example/api/render/dispute-paths?lod=overview
   * (POST ??overview/detail ê°ê° ?ë Cron????ë²??¸ì¶)
   */
  DISPUTE_HATCH_WARM_URL?: string;
  /**
   * ?°í¬???ì  hatch ?¬ë¹??(VIINA ìºìê° ???ë²???ì ?ë§)
   * ?? https://your-app.example/api/render/ukraine-control-paths?lod=overview
   */
  UKRAINE_HATCH_WARM_URL?: string;
  FIRMS_DAY_RANGE?: string;
  FIRMS_MAX_PER_THEATER?: string;
  GDELT_MAX_POINTS?: string;
  RETENTION_HOURS?: string;
  /** ?ë ê·¸ë¨ ?¤í¬?ì´??ìµë? ?ë³´ ??(ê¸°ë³¸ 200) */
  TELEGRAM_MAX_ALERTS?: string;
  /** "false"/"0" ?´ë©´ ?ë ê·¸ë¨ ?¤í¬?ì´??ë¹í??*/
  TELEGRAM_INGEST_ENABLED?: string;
  /** MarineTraffic exportvessels API key */
  MARINETRAFFIC_API_KEY?: string;
  /** 1일 때만 MarineTraffic을 부른다(사용 허락을 받은 경우) */
  MARINETRAFFIC_ENABLED?: string;
  MarineTraffic_API_KEY?: string;
  /** ADS-B Exchange gateway key (?ì¼ë©?adsb.fi ?¤í?°ì´?? */
  ADSBEXCHANGE_API_KEY?: string;
  ADSB_API_KEY?: string;
  ADSBX_API_KEY?: string;
  /** RapidAPI 전 세계 군용기 크론의 월 호출 상한(기본 9,000) */
  ADSBX_RAPID_MONTHLY_CAP?: string;
  /**
   * OpenSky OAuth2 — 전 세계 민항 스냅숏(`/states/all`) 한 번으로 지구를 채운다.
   * `npx wrangler secret put OPENSKY_CLIENT_ID -c wrangler.ingest.toml`
   * (없으면 전 세계 층이 비고 adsb.lol 허브만 남는다)
   */
  OPENSKY_CLIENT_ID?: string;
  OPENSKY_CLIENT_SECRET?: string;
  /** adsb.lol API 키(선택). 무료는 IP당 하루 500회 — 키가 있으면 허브를 매 실행 돌 수 있다 */
  ADSB_LOL_API_KEY?: string;
  /** adsb.lol 하루 요청 한도(기본 500, 키 없음) — 한 틱에 몇 허브를 부를지 정한다 */
  ADSB_LOL_DAILY_REQUESTS?: string;
  /**
   * adsb.lol 원 조회 사이 간격(ms, 기본 1100).
   * 몰아 부르면 429 로 틱 전체가 날아간다. 테스트·시운전에서 0 으로 줄 때만 쓴다.
   */
  ADSB_LOL_MIN_INTERVAL_MS?: string;
  /** AISstream WebSocket (MarineTraffic 보조 — 2026-12-31 서비스 종료). 레거시 폴백으로만 쓴다 */
  AISSTREAM_API_KEY?: string;
  /**
   * AIS 원천 선택 — "openwaters"(기본) | "aisstream"(레거시) | "auto"(Open Waters 우선, 실패하면 aisstream).
   * aisstream.io 가 2026-12-31 UTC 에 문을 닫아 기본은 Open Waters 다.
   */
  AIS_PROVIDER?: string;
  /**
   * Open Waters AIS 토큰 — `npx wrangler secret put OPENWATERS_AIS_API_KEY -c wrangler.ingest.toml`.
   * 없으면 익명(100 제곱도·주소당 분 20회)으로 돈다. Worker 는 다른 고객과 IP 를 공유해 429 가 잦다.
   * 무료 개인 토큰은 비상업용 — 상업 이용은 Region($99/월)·World($199/월) 플랜. docs/ais-openwaters.md
   */
  OPENWATERS_AIS_API_KEY?: string;
  /** 같은 토큰의 다른 이름 */
  OPENWATERS_AIS_TOKEN?: string;
  /** Open Waters API 주소(기본 https://ais.openwaters.io) */
  OPENWATERS_AIS_BASE_URL?: string;
  /** 한 요청이 담을 수 있는 면적(제곱도). 익명 100 · 개인 400 · Region 2500 · World 는 "unlimited" */
  OPENWATERS_AIS_AREA_DEG2?: string;
  /** 마지막 보고가 이보다 오래된 배는 뺀다(기본 30m). "all" 이면 오래된 정박 배까지 */
  OPENWATERS_AIS_MAX_AGE?: string;
  /** 한 회차에 부를 bbox 요청 수(기본 8, 최대 60). 면적 상한이 작으면 회차를 나눠 한 바퀴 돈다 */
  OPENWATERS_AIS_REQUESTS_PER_RUN?: string;
  /** 이 원천은 빼고 받는다(쉼표 목록, 기본 aishub — 재배포 금지 조항) */
  OPENWATERS_AIS_EXCLUDE_SOURCES?: string;
  /** User-Agent 에 넣는 연락처(URL 또는 메일). Open Waters 가 앱 이름·버전·연락처를 요구한다 */
  OPENWATERS_AIS_CONTACT?: string;
  /** Datalastic — 홍해 등 AISstream 공백 해역 보강 (없으면 건너뜀). 크레딧 월 예산·폴링 주기는 아래 */
  DATALASTIC_API_KEY?: string;
  DATALASTIC_MONTHLY_CREDITS?: string;
  DATALASTIC_POLL_HOURS?: string;
  /** 핵심 해역(호르무즈·바브엘만데브·대만해협) 폴링 간격(시간), 기본 3 */
  DATALASTIC_CORE_POLL_HOURS?: string;
  /** "core" 면 핵심 해역 세 곳만 부른다. 비우면 전 구역(핵심 해역 먼저) */
  DATALASTIC_ZONE_SET?: string;

  /**
   * FRED API key â ì»¨ë²ì ì¤ ë°í ì´í ìì¥ ë°ì ì¸¡ì ì©.
   * ë¯¸ ì¸ì¸í¸ë£¨ì´ì¤ ì°ì. ë°ì´í°ë í¼ë¸ë¦­ ëë©ì¸ì´ë¼ ììì  ì¬ë°°í¬ ì ì½ ìì.
   * `wrangler secret put FRED_API_KEY`
   */
  FRED_API_KEY?: string;
  AIS_MAX_VESSELS?: string;
  ADSB_MIL_MAX?: string;
  ADSB_CIV_PER_HUB?: string;
  ADSB_CIV_MAX?: string;
  /**
   * ? ë£ ?°ì´ ?´ì ?¬ë?.
   *
   * "true" ë©?**ë¹ì???ì© ?ì¤ë¥??´ë°±?ì ?ì¸**?ë¤.
   *   Â· adsb.fi        "for personal, non-commercial use only"
   *   Â· airplanes.live ?ì  ?¼ì´? ì¤ ???ì ì¡°ê±´ ë¯¸í??   * ?¨ë ê²? adsb.lol(ODbL, ?ì ê°?? Â· ADSBexchange(?ì ?°ì´, ???ì)
   *
   * ? ï¸ ?ê¸?ë? ì¼ë©´ ??ê°ë ë°ë??ì¼?ê²? ??ì¼ë©´ ì¡°ì©???½ê? ?ë°??ê³ì?ë¤.
   */
  COMMERCIAL_TIER_ENABLED?: string;
  /** Web Push VAPID ??`wrangler secret put VAPID_PRIVATE_KEY` */
  VAPID_PRIVATE_KEY?: string;
  /** Public key (base64url) ??wrangler [vars] ?ë secret */
  VAPID_PUBLIC_KEY?: string;
  /** mailto: or https: contact for VAPID JWT */
  VAPID_SUBJECT?: string;
  /**
   * 앱 푸시(FCM HTTP v1) 서비스 계정 JSON 전체. `wrangler secret put FCM_SERVICE_ACCOUNT_JSON`
   * 비어 있으면 앱 푸시는 건너뛰고 웹 푸시만 보낸다.
   */
  FCM_SERVICE_ACCOUNT_JSON?: string;
  /**
   * OREF(?´ì¤?¼ì ê³µìµê²½ë³´) ?ë¡????CF Workerê° 403?´ë©´ ?´ì¤?¼ì IP ê²½ì  URL.
   * ?? https://your-proxy.example/oref/history.json
   */
  OREF_HISTORY_URL?: string;
  OREF_ACTIVE_URL?: string;
  /** "false"/"0" ?´ë©´ ê³µìµê²½ë³´ ?¸ì ?¤í¸ ë¹í??*/
  AIR_RAID_INGEST_ENABLED?: string;
  /** NEPTUN ë² ì´??(ê¸°ë³¸ https://neptun.in.ua) */
  NEPTUN_API_BASE?: string;
  /**
   * UKMTO ?ì  ê²½ë³´ ??ë¹ê³µ??ë¦¬ë²???ì??ì´ë§? ?ë?¬ì¸??
   * ê¸°ë³¸ https://sccd.royalnavy.mod.uk/api/ukmto/all
   */
  UKMTO_API_URL?: string;
  /** "false"/"0" ?´ë©´ UKMTO ?¸ì ?¤í¸ ë¹í??*/
  UKMTO_INGEST_ENABLED?: string;
  /** ìµì ?¬í´ë§?ê°ê²©(ë¶? ???ì???¬ì  ?ê², ê¸°ë³¸ 30 */
  UKMTO_POLL_MIN_INTERVAL_MINUTES?: string;
  /** "false"/"0"/"off"면 새 피습 푸시 알림 끔. 기본 켜짐 */
  UKMTO_PUSH_ENABLED?: string;
  /**
   * JHOD NAVAREA XI ê³µê° TXT.
   * ê¸°ë³¸ https://www1.kaiho.mlit.go.jp/TUHO/freetext/NavareaXI.txt
   * "off" ?´ë©´ JHOD ?¼ë ?¤íµ
   */
  NAVAREA_JHOD_XI_URL?: string;
  /**
   * NGA NAVAREA TXT URL ëª©ë¡ (ì½¤ë§ êµ¬ë¶).
   * ?? https://.../navarea_iv.txt,https://.../navarea_xii.txt
   */
  NAVAREA_NGA_TXT_URLS?: string;
  /** NGA MSI 활성 경보 JSON. 비우면 기본 URL, "off"면 끔. NAVAREA_NGA_TXT_URLS가 있으면 쓰지 않는다. */
  NAVAREA_NGA_JSON_URL?: string;
  /** "false"/"0" ?´ë©´ NAVAREA ?¸ì ?¤í¸ ë¹í??*/
  NAVAREA_INGEST_ENABLED?: string;
  /** ìµì ?¬í´ë§?ê°ê²©(ë¶? ???ë? TXT ?ì??15~30, ê¸°ë³¸ 30 */
  NAVAREA_POLL_MIN_INTERVAL_MINUTES?: string;
  /**
   * 중국 해사국(MSA) 하이난 해사국 항행경고 목록(HTML) 주소. 비우면 기본 URL,
   * "off"면 중국 MSA 수집을 끈다. 목록에서 발사체·로켓 공고만 골라 본문을 받는다.
   */
  NAVAREA_CHINA_MSA_URL?: string;
  /** "false"/"0" ?´ë©´ ?í¼?°ì¤ ê°ì(CSIS Beyond Parallel Â· NTI) ë¹í??*/
  REFERENCE_MONITOR_ENABLED?: string;
  /** ìµì ?¬í´ë§?ê°ê²©(ë¶? ??ë¶ìë¬¼ì´???¬ì  ?ê², ê¸°ë³¸ 360(6?ê°) */
  REFERENCE_MONITOR_POLL_MIN_INTERVAL_MINUTES?: string;
  /** ì±ë??ê°?¸ì¬ ìµë? ??ª© ??(ê¸°ë³¸ 20) */
  REFERENCE_MONITOR_MAX_PER_CHANNEL?: string;
  /** ???ì ë¯¸ë§? ?????????ëª¨ê¸Â·?ì¬ ê¸ ì»?(ê¸°ë³¸ 2) */
  REFERENCE_MONITOR_MIN_RELEVANCE?: string;
  /**
   * CSIS Beyond Parallel RSS.
   * ê¸°ë³¸ https://beyondparallel.csis.org/feed/ ??"off" ?´ë©´ ?¤íµ
   */
  CSIS_BEYOND_PARALLEL_FEED_URL?: string;
  /**
   * NTI WordPress REST ë² ì´??(/feed/ ??ë¹?ì±ë?´ë¼ REST ?¬ì©).
   * ê¸°ë³¸ https://www.nti.org/wp-json/wp/v2 ??"off" ?´ë©´ ?¤íµ
   */
  NTI_REST_BASE_URL?: string;
  /**
   * NTI REST ê° Cloudflare ì±ë¦°ì§ë¡?ë§í?????´ë°±??sitemap ?¸ë±??
   * ê¸°ë³¸ https://www.nti.org/sitemap_index.xml ??"off" ?´ë©´ ?´ë°± ?ì
   */
  NTI_SITEMAP_INDEX_URL?: string;
  /**
   * Next ì£¼ê° ?¨ì  ?´ëê¸??ë° URL
   * ?? https://your-app.example/api/ship-movements/warm
   */
  SHIP_MOVEMENTS_WARM_URL?: string;
  /**
   * Next US carrier warm URL (USNI Fleet Tracker → D1 snapshot)
   * e.g. https://your-app.example/api/us-carriers/warm
   */
  US_CARRIERS_WARM_URL?: string;
  /**
   * Next 주요국 항모·키로프급 기함 위치 D1 자동 갱신 URL(공식 문서 피드 엄격 매칭 → D1)
   * e.g. https://your-app.example/api/naval-positions/warm
   * 비우면 호출하지 않는다.
   */
  NAVAL_POSITIONS_WARM_URL?: string;
  /**
   * Next DeepState occupied-coordinate sync (폴백).
   * LiveUA 우크라 통제면이 있으면 sync가 skipped — URL을 비우면 warm 자체를 끌 수 있음.
   */
  DEEPSTATE_SYNC_URL?: string;
  /**
   * 장기 사안 자료 모으기(Next `/api/issues/collect`). 예: https://your-app.example/api/issues/collect
   * 비우면 NEWS_WARM_URL(없으면 VIDEO_NEWS_WARM_URL·SHIP_MOVEMENTS_WARM_URL)의 앱 주소로 만든다. "off"면 끈다.
   * 사이트 쪽이 90분 간격으로 스스로 건너뛰므로 매 수집 주기마다 불러도 된다.
   */
  ISSUE_COLLECT_URL?: string;
  /**
   * Next LIVEUAMAP mpts sync (budgeted resid rotation)
   * e.g. https://your-app.example/api/liveuamap/sync
   */
  LIVEUAMAP_SYNC_URL?: string;
  /**
   * Next NewFeeds Iran sync (attacks.json + feeds/iran.json → D1)
   * e.g. https://your-app.example/api/newfeeds/sync
   */
  NEWFEEDS_SYNC_URL?: string;
  /**
   * Resend API 키. `npx wrangler secret put RESEND_API_KEY -c wrangler.ingest.toml`
   * 비어 있으면 구독 접수·발송을 하지 않는다.
   */
  RESEND_API_KEY?: string;
  /** 예: CrossCheckGlobe <digest@example.com> — secret 또는 vars */
  EMAIL_FROM?: string;
  /**
   * 베타 얼리버드 예약이 들어오면 운영자에게 한 통 보낸다. `npx wrangler secret put EARLYBIRD_NOTIFY_EMAIL -c wrangler.ingest.toml`
   * 비어 있으면 알림만 건너뛴다(예약 저장과 확인 메일은 그대로).
   */
  EARLYBIRD_NOTIFY_EMAIL?: string;
  /**
   * 확인·해지 링크의 공개 주소 (끝 슬래시 없이).
   * 예: https://www.crosscheckglobe.com
   * 비우면 구독 접수 시점의 워커 주소를 쓰고, 하루 발송은 건너뛴다.
   */
  EMAIL_PUBLIC_BASE?: string;
  /**
   * 교차 조건 경보가 판정에 쓰는 시세·통계·공고를 받아 올 사이트 주소.
   * 비우면 EMAIL_BRIEF_FEED_BASE, 그것도 비면 EMAIL_PUBLIC_BASE를 쓴다.
   * 부르는 곳은 사이트가 이미 화면에 뿌리는 읽기 전용 API(같은 캐시)라 추가 유료 호출이 없다.
   */
  CONDITIONAL_ALERT_FEED_BASE?: string;
  /** "false"/"0"/"off"면 하루 다이제스트를 보내지 않는다. 구독 접수·확인은 그대로다. */
  EMAIL_DIGEST_ENABLED?: string;
  /**
   * 매일 아침 브리핑의 재료(뉴스·공식 문서)를 받아 올 사이트 주소. 비우면 EMAIL_PUBLIC_BASE를 쓴다.
   * 예: https://www.crosscheckglobe.com — `/api/news-stream`, `/api/official-docs` 두 주소만 부른다.
   */
  EMAIL_BRIEF_FEED_BASE?: string;
  /** "false"/"0"/"off"면 브리핑 본문을 만들지 않고 해상 요약만 보낸다(원천 장애 때의 비상 스위치). */
  EMAIL_BRIEF_ENABLED?: string;
  /**
   * "false"/"0"/"off"면 요일별 정기 심층 보고서 발송을 멈춘다(신청·해지·확인 직후 1통은 그대로).
   * 원천이 오래 죽어 있을 때 빈 메일이 나가는 것을 막는 스위치다.
   */
  EMAIL_DEEP_REPORT_ENABLED?: string;
  /**
   * 언어별 브리핑 번역에 쓰는 서버 Anthropic 키 — `npx wrangler secret put ANTHROPIC_API_KEY -c wrangler.ingest.toml`.
   * 비어 있으면 비영어 구독자는 글로벌 영어 판을 그대로 받는다(발송은 그대로 나간다).
   * 심층 보고서 메일의 자동 해설도 이 키를 쓴다(같은 키, 같은 모델).
   */
  ANTHROPIC_API_KEY?: string;
  /** 긴 서사(심층 보고서 등) 모델 — 비우면 claude-sonnet-4-6. 번역 백업에는 쓰지 않는다 */
  ANTHROPIC_MODEL?: string;
  /** 번역·요약 같은 경량 작업 모델 — 비우면 claude-haiku-4-5-20251001. 공식문서 제목 번역 백업도 이 모델 */
  ANTHROPIC_LIGHT_MODEL?: string;
  /**
   * "false"/"0"/"off"면 심층 보고서 메일의 자동 해설(모델 글)을 끈다. 규칙 조립으로 내려간다.
   * 키가 없거나 호출이 실패해도 같은 자리로 내려가고, 메일 5번 절에 그 사실을 적는다.
   */
  EMAIL_DEEP_REPORT_AI_ENABLED?: string;
  /**
   * 개장 전 트레이더 노트의 AI 1줄 교차 인사이트(플랜·언어별 공용 캐시 1회) — 기본 켬.
   * `false`/`0`/`off` 이면 모델을 부르지 않고 규칙 1줄로 내려간다(과금 0원).
   */
  EMAIL_TRADER_SUMMARY_AI_ENABLED?: string;
  /**
   * "false"/"0"/"off"면 언어별 번역을 끈다(비용 점검용). 구독자가 있는 언어만 하루 한 번 부르는 것이 기본이다.
   */
  EMAIL_LOCALE_TRANSLATION_ENABLED?: string;
  /** "false"/"0"/"off"면 NOAA GFS-Wave 해상 기상 수집 끔. 기본 켜짐 */
  MARINE_WEATHER_INGEST_ENABLED?: string;
  /** 한 틱(10분)에 처리할 GFS-Wave 파일 수 (기본 2, 최대 13). 사이클 하나 = 13개 파일 */
  MARINE_WEATHER_MAX_FILES_PER_RUN?: string;
  /** 분석값(f000) 보관 일수 (기본 365) */
  MARINE_WEATHER_HISTORY_DAYS?: string;
  /** NOAA NODD 버킷 주소 (기본 https://noaa-gfs-bdp-pds.s3.amazonaws.com) */
  GFS_S3_BASE?: string;
  /** GFS-Wave 격자 이름 (기본 global.0p25) */
  GFS_WAVE_GRID?: string;
};

export type FirmsFireRow = {
  id: string;
  lat: number;
  lng: number;
  frp: number | null;
  brightness: number | null;
  confidence: string | null;
  acq_date: string | null;
  acq_time: string | null;
  satellite: string | null;
  daynight: string | null;
  source: string;
  theater: string;
};

export type GdeltPointRow = {
  id: string;
  lat: number;
  lng: number;
  name: string | null;
  url: string | null;
  mention_count: number | null;
  share_image: string | null;
  query_tag: string;
};

export type TelegramAlertRow = {
  id: string;
  channel_username: string;
  channel_title: string | null;
  region: string;
  text: string;
  message_url: string | null;
  received_at: string;
  /** video | photo | none */
  media_kind?: string | null;
};

export type AisVesselRow = {
  id: string;
  mmsi: string;
  ship_name: string | null;
  lat: number;
  lng: number;
  sog: number | null;
  cog: number | null;
  true_heading: number | null;
  ship_type: number | null;
  ship_type_label: string | null;
  category: string;
  provider: string;
  timestamp: string | null;
  // ShipStaticData 기반 — DWT 가중 물동량·목적지 변경률 지표용 (draught는 흘수 실측이 아니라
  // 만재 시 설계 흘수 상한이라 정확한 DWT는 아니지만, 선형 대비 크기 프록시로는 쓸 수 있다)
  draught: number | null;
  destination: string | null;
  length_m: number | null;
  beam_m: number | null;
};

export type AdsbAircraftRow = {
  id: string;
  hex: string;
  mode: string;
  callsign: string | null;
  registration: string | null;
  lat: number;
  lng: number;
  altitude: number | null;
  altitude_geom: number | null;
  ground_speed: number | null;
  track: number | null;
  type: string | null;
  category: string | null;
  db_flags: number | null;
  squawk: string | null;
  emergency: string | null;
  payload_json: string;
  hub: string | null;
};
